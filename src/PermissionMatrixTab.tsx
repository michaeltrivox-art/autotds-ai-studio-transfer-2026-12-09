import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Lock,
  Plus,
  RotateCcw,
  Save,
  Search,
  Shield,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  AppModuleId,
  AppUser,
  CrudAction,
  CustomRoleDefinition,
  ModulePermissionMatrix,
} from '../../types';
import {
  SYSTEM_MODULES,
  deriveAssignedModules,
  deriveLegacyPermissions,
  getDefaultModulePermissionsForRole,
  getRoleDisplayName,
  normalizeRoleLabel,
  resolveModulePermissions,
  toggleMatrixAction,
} from './rbacConfig';

interface PermissionMatrixTabProps {
  users: AppUser[];
  roles: CustomRoleDefinition[];
  selectedUserId: string;
  onSelectUserId: (id: string) => void;
  onSaveMatrix: (userId: string, payload: Partial<AppUser>) => Promise<void>;
  onCreateRole: (payload: {
    name: string;
    label?: string;
    description?: string;
    cloneFromRoleId?: string;
    modulePermissions?: ModulePermissionMatrix;
  }) => Promise<void>;
  onUpdateRole: (
    roleId: string,
    payload: {
      name?: string;
      label?: string;
      description?: string;
      modulePermissions?: ModulePermissionMatrix;
      syncAssignedUsers?: boolean;
    },
  ) => Promise<void>;
  onDeleteRole: (roleId: string) => Promise<void>;
}

const CRUD_COLUMNS: { action: CrudAction; label: string }[] = [
  { action: 'view', label: 'View' },
  { action: 'create', label: 'Create' },
  { action: 'edit', label: 'Edit' },
  { action: 'delete', label: 'Delete' },
  { action: 'export', label: 'Export' },
  { action: 'print', label: 'Print' },
  { action: 'approve', label: 'Approve' },
];

const EMPTY_ACTION_ROW = {
  view: false,
  create: false,
  edit: false,
  delete: false,
  export: false,
  print: false,
  approve: false,
};

const FULL_ACTION_ROW = {
  view: true,
  create: true,
  edit: true,
  delete: true,
  export: true,
  print: true,
  approve: true,
};

const READ_ACTION_ROW = {
  view: true,
  create: false,
  edit: false,
  delete: false,
  export: false,
  print: false,
  approve: false,
};

export function PermissionMatrixTab({
  users,
  roles,
  selectedUserId,
  onSelectUserId,
  onSaveMatrix,
  onCreateRole,
  onUpdateRole,
  onDeleteRole,
}: PermissionMatrixTabProps) {
  const [subView, setSubView] = useState<'users' | 'roles'>('users');
  const [userSearch, setUserSearch] = useState('');
  const [saving, setSaving] = useState(false);

  // User Matrix State
  const selectedUser = useMemo(
    () => users.find((u) => u.id === selectedUserId) || users[0] || null,
    [users, selectedUserId],
  );

  const [draftMatrix, setDraftMatrix] = useState<ModulePermissionMatrix>(() =>
    resolveModulePermissions(selectedUser, roles),
  );

  useEffect(() => {
    setDraftMatrix(resolveModulePermissions(selectedUser, roles));
  }, [selectedUser, roles]);

  const savedMatrix = useMemo(
    () => resolveModulePermissions(selectedUser, roles),
    [selectedUser, roles],
  );
  const isDirty = useMemo(
    () => JSON.stringify(draftMatrix) !== JSON.stringify(savedMatrix),
    [draftMatrix, savedMatrix],
  );

  // Role Matrix State
  const roleList = useMemo<CustomRoleDefinition[]>(() => {
    if (roles && roles.length > 0) return roles;
    return [
      {
        id: 'admin',
        name: 'Admin',
        label: 'Admin',
        description: 'Full unrestricted system control.',
        isSystem: true,
        modulePermissions: getDefaultModulePermissionsForRole('admin'),
      },
      {
        id: 'manager',
        name: 'Manager',
        label: 'Manager',
        description: 'Operational lead permissions.',
        isSystem: true,
        modulePermissions: getDefaultModulePermissionsForRole('manager'),
      },
      {
        id: 'user',
        name: 'User',
        label: 'User',
        description: 'Standard operator permissions.',
        isSystem: true,
        modulePermissions: getDefaultModulePermissionsForRole('user'),
      },
    ];
  }, [roles]);

  const [selectedRoleId, setSelectedRoleId] = useState<string>('manager');
  const selectedRole = useMemo(
    () => roleList.find((r) => r.id === selectedRoleId) || roleList[0],
    [roleList, selectedRoleId],
  );

  const [roleDraftName, setRoleDraftName] = useState('');
  const [roleDraftDesc, setRoleDraftDesc] = useState('');
  const [roleDraftMatrix, setRoleDraftMatrix] = useState<ModulePermissionMatrix>(() =>
    selectedRole?.modulePermissions || getDefaultModulePermissionsForRole('user'),
  );
  const [syncAssignedUsers, setSyncAssignedUsers] = useState(true);
  const [roleSaving, setRoleSaving] = useState(false);
  const [roleError, setRoleError] = useState('');

  // Create Custom Role Modal
  const [createRoleOpen, setCreateRoleOpen] = useState(false);
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleDesc, setNewRoleDesc] = useState('');
  const [newRoleBase, setNewRoleBase] = useState('user');
  const [createRoleError, setCreateRoleError] = useState('');
  const [creatingRole, setCreatingRole] = useState(false);

  useEffect(() => {
    if (!selectedRole) return;
    setRoleDraftName(selectedRole.label || selectedRole.name);
    setRoleDraftDesc(selectedRole.description || '');
    setRoleDraftMatrix(
      resolveModulePermissions(
        {
          role: selectedRole.id === 'admin' ? 'admin' : 'user',
          modulePermissions: selectedRole.modulePermissions,
        },
        roleList,
      ),
    );
    setRoleError('');
  }, [selectedRole, roleList]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.displayName.toLowerCase().includes(q)
        || (u.username || '').toLowerCase().includes(q)
        || u.email.toLowerCase().includes(q),
    );
  }, [users, userSearch]);

  const isTargetAdmin = selectedUser?.role === 'admin';
  const isRoleAdmin = selectedRole?.id === 'admin';

  const handleToggleUserAction = (moduleId: AppModuleId, action: CrudAction, nextValue: boolean) => {
    if (!selectedUser || isTargetAdmin) return;
    setDraftMatrix((prev) => toggleMatrixAction(prev, moduleId, action, nextValue, selectedUser.role));
  };

  const handleSetUserRowPreset = (moduleId: AppModuleId, mode: 'full' | 'read' | 'none') => {
    if (!selectedUser || isTargetAdmin || moduleId === 'settings') return;
    setDraftMatrix((prev) => ({
      ...prev,
      [moduleId]:
        mode === 'full'
          ? { ...FULL_ACTION_ROW }
          : mode === 'read'
            ? { ...READ_ACTION_ROW }
            : { ...EMPTY_ACTION_ROW },
    }));
  };

  const handleBulkUserColumnToggle = (action: CrudAction) => {
    if (!selectedUser || isTargetAdmin) return;
    const operational = SYSTEM_MODULES.filter((m) => m.id !== 'settings');
    const allEnabled = operational.every((m) => draftMatrix[m.id]?.[action]);
    const targetVal = !allEnabled;

    setDraftMatrix((prev) => {
      let next = { ...prev };
      for (const mod of operational) {
        next = toggleMatrixAction(next, mod.id, action, targetVal, selectedUser.role);
      }
      return next;
    });
  };

  const handleApplyRoleDefaults = () => {
    if (!selectedUser) return;
    setDraftMatrix(getDefaultModulePermissionsForRole(selectedUser.role, roleList));
  };

  const handleSaveUserMatrix = async () => {
    if (!selectedUser) return;
    setSaving(true);
    try {
      await onSaveMatrix(selectedUser.id, {
        modulePermissions: draftMatrix,
        assignedModules: deriveAssignedModules(draftMatrix, selectedUser.role),
        permissions: deriveLegacyPermissions(draftMatrix, selectedUser.role),
      });
    } finally {
      setSaving(false);
    }
  };

  // Role editor handlers
  const handleToggleRoleAction = (moduleId: AppModuleId, action: CrudAction, nextValue: boolean) => {
    if (!selectedRole || isRoleAdmin) return;
    setRoleDraftMatrix((prev) => toggleMatrixAction(prev, moduleId, action, nextValue, selectedRole.id));
  };

  const handleSetRoleRowPreset = (moduleId: AppModuleId, mode: 'full' | 'read' | 'none') => {
    if (!selectedRole || isRoleAdmin || moduleId === 'settings') return;
    setRoleDraftMatrix((prev) => ({
      ...prev,
      [moduleId]:
        mode === 'full'
          ? { ...FULL_ACTION_ROW }
          : mode === 'read'
            ? { ...READ_ACTION_ROW }
            : { ...EMPTY_ACTION_ROW },
    }));
  };

  const handleBulkRoleColumnToggle = (action: CrudAction) => {
    if (!selectedRole || isRoleAdmin) return;
    const operational = SYSTEM_MODULES.filter((m) => m.id !== 'settings');
    const allEnabled = operational.every((m) => roleDraftMatrix[m.id]?.[action]);
    const targetVal = !allEnabled;

    setRoleDraftMatrix((prev) => {
      let next = { ...prev };
      for (const mod of operational) {
        next = toggleMatrixAction(next, mod.id, action, targetVal, selectedRole.id);
      }
      return next;
    });
  };

  const handleSaveRoleChanges = async () => {
    if (!selectedRole || isRoleAdmin) return;
    setRoleError('');
    setRoleSaving(true);
    try {
      await onUpdateRole(selectedRole.id, {
        name: selectedRole.isSystem ? selectedRole.name : roleDraftName.trim(),
        label: selectedRole.isSystem ? selectedRole.label : roleDraftName.trim(),
        description: roleDraftDesc.trim(),
        modulePermissions: roleDraftMatrix,
        syncAssignedUsers,
      });
    } catch (err) {
      setRoleError(err instanceof Error ? err.message : 'Could not update role permissions.');
    } finally {
      setRoleSaving(false);
    }
  };

  const handleCreateCustomRole = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateRoleError('');
    const trimmed = newRoleName.trim();
    if (trimmed.length < 2) {
      setCreateRoleError('Role name must be at least 2 characters.');
      return;
    }
    setCreatingRole(true);
    try {
      const baseMatrix = getDefaultModulePermissionsForRole(newRoleBase, roleList);
      await onCreateRole({
        name: trimmed,
        label: trimmed,
        description: newRoleDesc.trim(),
        cloneFromRoleId: newRoleBase,
        modulePermissions: baseMatrix,
      });
      setNewRoleName('');
      setNewRoleDesc('');
      setCreateRoleOpen(false);
    } catch (err) {
      setCreateRoleError(err instanceof Error ? err.message : 'Could not create custom role.');
    } finally {
      setCreatingRole(false);
    }
  };

  const handleDeleteSelectedRole = async () => {
    if (!selectedRole || selectedRole.isSystem) return;
    setRoleError('');
    setRoleSaving(true);
    try {
      await onDeleteRole(selectedRole.id);
      setSelectedRoleId('manager');
    } catch (err) {
      setRoleError(err instanceof Error ? err.message : 'Could not delete custom role.');
    } finally {
      setRoleSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Sub-navigation Switcher: User Permissions vs Roles & Custom Roles */}
      <div className="bg-white border border-slate-200 rounded-xl p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSubView('users')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              subView === 'users'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>User Permissions</span>
          </button>
          <button
            type="button"
            onClick={() => setSubView('roles')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              subView === 'roles'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            <span>Roles & Custom Roles ({roleList.length})</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            setCreateRoleError('');
            setNewRoleName('');
            setNewRoleDesc('');
            setNewRoleBase('user');
            setCreateRoleOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Create Custom Role</span>
        </button>
      </div>

      {/* MODE 1: USER PERMISSIONS MATRIX */}
      {subView === 'users' && (
        !selectedUser ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
            No user accounts available.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left User Selector */}
            <div className="lg:col-span-3 bg-white border border-slate-200 rounded-xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-col gap-3 h-fit">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Select Account</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Assign module View, Create, Edit, Delete, Export, Print, and Approval permissions.
                </p>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Filter users..."
                  className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                />
              </div>

              <div className="space-y-1.5 max-h-[460px] overflow-y-auto pr-0.5">
                {filteredUsers.map((u) => {
                  const active = u.id === selectedUser.id;
                  const norm = normalizeRoleLabel(u.role);
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => onSelectUserId(u.id)}
                      className={`w-full text-left px-3 py-2.5 rounded-lg border transition-all cursor-pointer flex items-center justify-between gap-2 ${
                        active
                          ? 'bg-emerald-50/70 border-emerald-500 text-slate-900'
                          : 'bg-white border-slate-200/80 hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">{u.displayName}</div>
                        <div className="text-[11px] text-slate-500 font-mono truncate">@{u.username || 'user'}</div>
                      </div>
                      <span
                        className={`text-[11px] font-semibold shrink-0 ${
                          norm === 'admin'
                            ? 'text-emerald-700'
                            : norm === 'manager'
                              ? 'text-blue-700'
                              : 'text-slate-600'
                        }`}
                      >
                        {getRoleDisplayName(u.role, roleList)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right Matrix Editor */}
            <div className="lg:col-span-9 space-y-4">
              <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-slate-900">{selectedUser.displayName}</h3>
                    <span className="text-xs font-semibold text-emerald-700">
                      {getRoleDisplayName(selectedUser.role, roleList)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5 font-mono">
                    @{selectedUser.username} · {selectedUser.email}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {!isTargetAdmin && (
                    <button
                      type="button"
                      onClick={handleApplyRoleDefaults}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Apply Role Defaults</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!isDirty || saving || isTargetAdmin}
                    onClick={handleSaveUserMatrix}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{saving ? 'Saving...' : 'Save Permissions'}</span>
                  </button>
                </div>
              </div>

              {isTargetAdmin && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 text-xs text-emerald-900 flex items-center gap-2.5">
                  <Shield className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>
                    Administrator accounts retain full permissions across all modules by security policy.
                  </span>
                </div>
              )}

              <div className="bg-white border border-slate-200 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        <th className="py-3 px-4 min-w-[200px]">Module</th>
                        {CRUD_COLUMNS.map((col) => (
                          <th key={col.action} className="py-3 px-2 text-center">
                            <button
                              type="button"
                              disabled={isTargetAdmin}
                              onClick={() => handleBulkUserColumnToggle(col.action)}
                              title={`Toggle ${col.label} for all operational modules`}
                              className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer disabled:cursor-default"
                            >
                              <span>{col.label}</span>
                            </button>
                          </th>
                        ))}
                        <th className="py-3 px-3 text-right">Quick Preset</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {SYSTEM_MODULES.map((mod) => {
                        const row = draftMatrix[mod.id] || { ...EMPTY_ACTION_ROW };
                        const isSettingsLocked = mod.id === 'settings' && !isTargetAdmin;

                        return (
                          <tr key={mod.id} className="hover:bg-slate-50/70 transition-colors">
                            <td className="py-3.5 px-4">
                              <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                                <span>{mod.label}</span>
                                {isSettingsLocked && <Lock className="w-3.5 h-3.5 text-slate-400" />}
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">{mod.description}</div>
                            </td>

                            {CRUD_COLUMNS.map((col) => {
                              const checked = Boolean(row[col.action]);
                              const disabled = isTargetAdmin || isSettingsLocked;
                              return (
                                <td key={col.action} className="py-3.5 px-2 text-center">
                                  <button
                                    type="button"
                                    role="switch"
                                    aria-checked={checked}
                                    aria-label={`${mod.label} ${col.label}`}
                                    disabled={disabled}
                                    onClick={() => handleToggleUserAction(mod.id, col.action, !checked)}
                                    className={`w-8 h-4.5 rounded-full transition-colors relative inline-flex items-center px-0.5 cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed ${
                                      checked ? 'bg-emerald-600' : 'bg-slate-200'
                                    }`}
                                  >
                                    <span
                                      className={`w-3.5 h-3.5 rounded-full bg-white shadow-xs transition-transform ${
                                        checked ? 'translate-x-3.5' : 'translate-x-0'
                                      }`}
                                    />
                                  </button>
                                </td>
                              );
                            })}

                            <td className="py-3.5 px-3 text-right whitespace-nowrap">
                              {isSettingsLocked ? (
                                <span className="text-[11px] font-medium text-slate-400">Admin Only</span>
                              ) : isTargetAdmin ? (
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                                  <Check className="w-3.5 h-3.5" /> Full
                                </span>
                              ) : (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleSetUserRowPreset(mod.id, 'full')}
                                    className="px-2 py-1 text-[11px] font-medium text-emerald-700 hover:bg-emerald-50 rounded cursor-pointer"
                                  >
                                    All
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleSetUserRowPreset(mod.id, 'read')}
                                    className="px-2 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-50 rounded cursor-pointer"
                                  >
                                    Read
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleSetUserRowPreset(mod.id, 'none')}
                                    className="px-2 py-1 text-[11px] font-medium text-slate-500 hover:bg-slate-100 rounded cursor-pointer"
                                  >
                                    None
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )
      )}

      {/* MODE 2: ROLES & CUSTOM ROLES TEMPLATES */}
      {subView === 'roles' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Role List */}
          <div className="lg:col-span-3 bg-white border border-slate-200 rounded-xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-col gap-3 h-fit">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Roles Directory</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Configure role templates and create custom roles.
              </p>
            </div>

            <div className="space-y-1.5 max-h-[460px] overflow-y-auto pr-0.5">
              {roleList.map((role) => {
                const active = role.id === selectedRole?.id;
                const assignedCount = users.filter((u) => u.role === role.id).length;
                return (
                  <button
                    key={role.id}
                    type="button"
                    onClick={() => setSelectedRoleId(role.id)}
                    className={`w-full text-left px-3 py-2.5 rounded-lg border transition-all cursor-pointer flex items-center justify-between gap-2 ${
                      active
                        ? 'bg-emerald-50/70 border-emerald-500 text-slate-900'
                        : 'bg-white border-slate-200/80 hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate flex items-center gap-1.5">
                        <span>{role.label || role.name}</span>
                        {!role.isSystem && (
                          <span className="text-[10px] font-bold text-blue-700 bg-blue-50 px-1.5 py-0.2 rounded">
                            Custom
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {assignedCount} {assignedCount === 1 ? 'user' : 'users'} assigned
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Role Template Matrix */}
          {selectedRole && (
            <div className="lg:col-span-9 space-y-4">
              <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-4">
                {roleError && (
                  <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800">
                    {roleError}
                  </div>
                )}

                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex-1 min-w-[240px] space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="block text-xs font-semibold text-slate-700">
                        Role Name
                        <input
                          type="text"
                          disabled={Boolean(selectedRole.isSystem)}
                          value={roleDraftName}
                          onChange={(e) => setRoleDraftName(e.target.value)}
                          className="mt-1 w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 disabled:bg-slate-100 disabled:text-slate-600"
                        />
                      </label>
                      <label className="block text-xs font-semibold text-slate-700">
                        Description
                        <input
                          type="text"
                          disabled={isRoleAdmin}
                          value={roleDraftDesc}
                          onChange={(e) => setRoleDraftDesc(e.target.value)}
                          className="mt-1 w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 disabled:bg-slate-100 disabled:text-slate-600"
                        />
                      </label>
                    </div>

                    {!isRoleAdmin && (
                      <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={syncAssignedUsers}
                          onChange={(e) => setSyncAssignedUsers(e.target.checked)}
                          className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                        />
                        <span>
                          Apply these permission updates to all existing users assigned to "{selectedRole.label}"
                        </span>
                      </label>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {!selectedRole.isSystem && (
                      <button
                        type="button"
                        disabled={roleSaving}
                        onClick={handleDeleteSelectedRole}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete Role</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={roleSaving || isRoleAdmin}
                      onClick={handleSaveRoleChanges}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{roleSaving ? 'Saving...' : 'Save Role Permissions'}</span>
                    </button>
                  </div>
                </div>
              </div>

              {isRoleAdmin && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 text-xs text-emerald-900 flex items-center gap-2.5">
                  <Shield className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>
                    The system Admin role always holds complete permissions across all modules and security settings.
                  </span>
                </div>
              )}

              <div className="bg-white border border-slate-200 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        <th className="py-3 px-4 min-w-[200px]">Module</th>
                        {CRUD_COLUMNS.map((col) => (
                          <th key={col.action} className="py-3 px-2 text-center">
                            <button
                              type="button"
                              disabled={isRoleAdmin}
                              onClick={() => handleBulkRoleColumnToggle(col.action)}
                              className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer disabled:cursor-default"
                            >
                              <span>{col.label}</span>
                            </button>
                          </th>
                        ))}
                        <th className="py-3 px-3 text-right">Quick Preset</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {SYSTEM_MODULES.map((mod) => {
                        const row = roleDraftMatrix[mod.id] || { ...EMPTY_ACTION_ROW };
                        const isSettingsLocked = mod.id === 'settings' && !isRoleAdmin;

                        return (
                          <tr key={mod.id} className="hover:bg-slate-50/70 transition-colors">
                            <td className="py-3.5 px-4">
                              <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                                <span>{mod.label}</span>
                                {isSettingsLocked && <Lock className="w-3.5 h-3.5 text-slate-400" />}
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">{mod.description}</div>
                            </td>

                            {CRUD_COLUMNS.map((col) => {
                              const checked = Boolean(row[col.action]);
                              const disabled = isRoleAdmin || isSettingsLocked;
                              return (
                                <td key={col.action} className="py-3.5 px-2 text-center">
                                  <button
                                    type="button"
                                    role="switch"
                                    aria-checked={checked}
                                    aria-label={`${selectedRole.label} ${mod.label} ${col.label}`}
                                    disabled={disabled}
                                    onClick={() => handleToggleRoleAction(mod.id, col.action, !checked)}
                                    className={`w-8 h-4.5 rounded-full transition-colors relative inline-flex items-center px-0.5 cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed ${
                                      checked ? 'bg-emerald-600' : 'bg-slate-200'
                                    }`}
                                  >
                                    <span
                                      className={`w-3.5 h-3.5 rounded-full bg-white shadow-xs transition-transform ${
                                        checked ? 'translate-x-3.5' : 'translate-x-0'
                                      }`}
                                    />
                                  </button>
                                </td>
                              );
                            })}

                            <td className="py-3.5 px-3 text-right whitespace-nowrap">
                              {isSettingsLocked ? (
                                <span className="text-[11px] font-medium text-slate-400">Admin Only</span>
                              ) : isRoleAdmin ? (
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                                  <Check className="w-3.5 h-3.5" /> Full
                                </span>
                              ) : (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleSetRoleRowPreset(mod.id, 'full')}
                                    className="px-2 py-1 text-[11px] font-medium text-emerald-700 hover:bg-emerald-50 rounded cursor-pointer"
                                  >
                                    All
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleSetRoleRowPreset(mod.id, 'read')}
                                    className="px-2 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-50 rounded cursor-pointer"
                                  >
                                    Read
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleSetRoleRowPreset(mod.id, 'none')}
                                    className="px-2 py-1 text-[11px] font-medium text-slate-500 hover:bg-slate-100 rounded cursor-pointer"
                                  >
                                    None
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Create Custom Role Modal */}
      {createRoleOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !creatingRole) setCreateRoleOpen(false);
          }}
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold">Create Custom Role</h3>
                <p className="text-[11px] text-slate-300 mt-0.5">
                  Define a new role template to assign module permissions and users.
                </p>
              </div>
              <button
                type="button"
                disabled={creatingRole}
                onClick={() => setCreateRoleOpen(false)}
                className="p-1 text-slate-400 hover:text-white rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateCustomRole} className="p-5 space-y-4">
              {createRoleError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800">
                  {createRoleError}
                </div>
              )}

              <label className="block text-xs font-semibold text-slate-700">
                Role Name
                <input
                  type="text"
                  required
                  value={newRoleName}
                  onChange={(e) => setNewRoleName(e.target.value)}
                  placeholder="e.g. QA Inspector, Merchandiser, Supervisor"
                  className="mt-1.5 w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </label>

              <label className="block text-xs font-semibold text-slate-700">
                Description
                <input
                  type="text"
                  value={newRoleDesc}
                  onChange={(e) => setNewRoleDesc(e.target.value)}
                  placeholder="Short description of responsibilities"
                  className="mt-1.5 w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </label>

              <label className="block text-xs font-semibold text-slate-700">
                Copy Initial Permissions From
                <select
                  value={newRoleBase}
                  onChange={(e) => setNewRoleBase(e.target.value)}
                  className="mt-1.5 w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  {roleList
                    .filter((r) => r.id !== 'admin')
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.label || r.name}
                      </option>
                    ))}
                </select>
              </label>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={creatingRole}
                  onClick={() => setCreateRoleOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingRole}
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {creatingRole ? 'Creating...' : 'Create Role'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
