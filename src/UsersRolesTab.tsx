import React, { useMemo, useState } from 'react';
import {
  Check,
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Plus,
  Search,
  Shield,
  SlidersHorizontal,
  Trash2,
  UserCheck,
  UserX,
  Users,
  X,
} from 'lucide-react';
import { AppUser, CustomRoleDefinition, SecurityPolicy, UserRole } from '../../types';
import {
  CORE_ROLES,
  SYSTEM_MODULES,
  deriveAssignedModules,
  getDefaultModulePermissionsForRole,
  getRoleDisplayName,
  normalizeRoleLabel,
  resolveModulePermissions,
} from './rbacConfig';

interface UsersRolesTabProps {
  users: AppUser[];
  roles?: CustomRoleDefinition[];
  currentUserId: string;
  securityPolicy: SecurityPolicy;
  onCreateUser: (payload: {
    username: string;
    email: string;
    displayName: string;
    role: UserRole;
    status: 'active' | 'suspended';
    password: string;
    mustChangePassword?: boolean;
    modulePermissions?: AppUser['modulePermissions'];
  }) => Promise<void>;
  onUpdateUser: (userId: string, payload: Partial<AppUser>) => Promise<void>;
  onDeleteUser: (userId: string) => Promise<void>;
  onBulkAction: (payload: {
    userIds: string[];
    action: 'activate' | 'suspend' | 'setRole' | 'delete';
    role?: UserRole;
  }) => Promise<void>;
  onJumpToPermissions: (userId: string) => void;
  onJumpToPasswordReset: (userId: string) => void;
}

export function UsersRolesTab({
  users,
  roles = [],
  currentUserId,
  securityPolicy,
  onCreateUser,
  onUpdateUser,
  onDeleteUser,
  onBulkAction,
  onJumpToPermissions,
  onJumpToPasswordReset,
}: UsersRolesTabProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [showTestCreds, setShowTestCreds] = useState(false);

  const availableRoles = useMemo<CustomRoleDefinition[]>(() => {
    if (roles && roles.length > 0) return roles;
    return CORE_ROLES.map((r) => ({
      id: r.role,
      name: r.label,
      label: r.label,
      description: r.summary,
      isSystem: true,
      modulePermissions: getDefaultModulePermissionsForRole(r.role),
    }));
  }, [roles]);

  // Create/Edit Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<AppUser | null>(null);
  const [formUsername, setFormUsername] = useState('');
  const [formDisplayName, setFormDisplayName] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formRole, setFormRole] = useState<UserRole>('user');
  const [formStatus, setFormStatus] = useState<'active' | 'suspended'>('active');
  const [formPassword, setFormPassword] = useState('');
  const [formConfirmPassword, setFormConfirmPassword] = useState('');
  const [mustChangePwd, setMustChangePwd] = useState(false);
  const [showPwd, setShowPwd] = useState(false);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  // Delete Confirmation Modal
  const [confirmDeleteUser, setConfirmDeleteUser] = useState<AppUser | null>(null);

  const filteredUsers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return users.filter((u) => {
      const normalizedRole = normalizeRoleLabel(u.role);
      if (roleFilter !== 'all' && u.role !== roleFilter && normalizedRole !== roleFilter) return false;
      if (statusFilter !== 'all' && u.status !== statusFilter) return false;
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q)
        || (u.username || '').toLowerCase().includes(q)
        || u.email.toLowerCase().includes(q)
        || getRoleDisplayName(u.role, availableRoles).toLowerCase().includes(q)
      );
    });
  }, [users, searchTerm, roleFilter, statusFilter, availableRoles]);

  const stats = useMemo(() => {
    const active = users.filter((u) => u.status === 'active').length;
    const admins = users.filter((u) => u.role === 'admin').length;
    const managers = users.filter((u) => normalizeRoleLabel(u.role) === 'manager').length;
    const standardUsers = users.filter((u) => normalizeRoleLabel(u.role) === 'user').length;
    return { total: users.length, active, admins, managers, standardUsers };
  }, [users]);

  const openCreateModal = () => {
    setEditingUser(null);
    setFormUsername('');
    setFormDisplayName('');
    setFormEmail('');
    setFormRole('user');
    setFormStatus('active');
    setFormPassword('');
    setFormConfirmPassword('');
    setMustChangePwd(false);
    setShowPwd(false);
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (user: AppUser) => {
    setEditingUser(user);
    setFormUsername(user.username || '');
    setFormDisplayName(user.displayName);
    setFormEmail(user.email);
    const matchedRole = availableRoles.find((r) => r.id === user.role);
    setFormRole(matchedRole ? matchedRole.id : normalizeRoleLabel(user.role));
    setFormStatus(user.status);
    setFormPassword('');
    setFormConfirmPassword('');
    setMustChangePwd(Boolean(user.mustChangePassword));
    setShowPwd(false);
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const username = formUsername.trim();
    const displayName = formDisplayName.trim();
    const email = formEmail.trim();

    if (username.length < 3) {
      setFormError('Username must be at least 3 characters.');
      return;
    }
    if (!displayName) {
      setFormError('Display name is required.');
      return;
    }
    if (!email || !email.includes('@')) {
      setFormError('Enter a valid email address.');
      return;
    }

    if (!editingUser) {
      if (!formPassword) {
        setFormError('Password is required.');
        return;
      }
      if (formPassword !== formConfirmPassword) {
        setFormError('Password confirmation does not match.');
        return;
      }
    }

    setSaving(true);
    try {
      if (editingUser) {
        const nextRole: UserRole = formRole;
        const roleChanged = editingUser.role !== nextRole;
        const matrix = roleChanged
          ? getDefaultModulePermissionsForRole(nextRole, availableRoles)
          : resolveModulePermissions(editingUser, availableRoles);

        await onUpdateUser(editingUser.id, {
          username,
          displayName,
          email,
          role: nextRole,
          status: formStatus,
          modulePermissions: matrix,
          assignedModules: deriveAssignedModules(matrix, nextRole),
        });
      } else {
        const matrix = getDefaultModulePermissionsForRole(formRole, availableRoles);
        await onCreateUser({
          username,
          email,
          displayName,
          role: formRole,
          status: formStatus,
          password: formPassword,
          mustChangePassword: mustChangePwd,
          modulePermissions: matrix,
        });
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save user account.');
    } finally {
      setSaving(false);
    }
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === filteredUsers.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredUsers.map((u) => u.id));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const runBulk = async (action: 'activate' | 'suspend' | 'setRole' | 'delete', role?: UserRole) => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    try {
      await onBulkAction({ userIds: selectedIds, action, role });
      setSelectedIds([]);
    } finally {
      setBulkBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Metrics Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <div className="text-xs font-medium text-slate-500">Total Users</div>
          <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">{stats.total}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <div className="text-xs font-medium text-slate-500">Active Accounts</div>
          <div className="text-2xl font-bold text-emerald-700 font-mono tabular-nums mt-1">{stats.active}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <div className="text-xs font-medium text-slate-500">Admins</div>
          <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">{stats.admins}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <div className="text-xs font-medium text-slate-500">Managers</div>
          <div className="text-2xl font-bold text-blue-700 font-mono tabular-nums mt-1">{stats.managers}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] col-span-2 lg:col-span-1">
          <div className="text-xs font-medium text-slate-500">Standard Users</div>
          <div className="text-2xl font-bold text-slate-700 font-mono tabular-nums mt-1">{stats.standardUsers}</div>
        </div>
      </div>

      {/* Show Test Credentials Toggle Section (Admin Only) */}
      <div className="bg-emerald-50/80 border border-emerald-200/80 rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-emerald-700" />
            <h4 className="text-xs font-bold text-emerald-900 uppercase tracking-wider">Test Credentials Reference (Admin View)</h4>
          </div>
          <button
            type="button"
            onClick={() => setShowTestCreds((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors cursor-pointer"
          >
            {showTestCreds ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span>{showTestCreds ? 'Hide Test Credentials' : 'Show Test Credentials'}</span>
          </button>
        </div>

        {showTestCreds && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-emerald-200 text-xs animate-fadeIn">
            <div className="bg-white border border-emerald-200 rounded-lg p-3 shadow-xs space-y-1">
              <div className="font-bold text-slate-900 flex items-center justify-between">
                <span>Admin Account</span>
                <span className="text-[10px] bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded font-mono">admin</span>
              </div>
              <div className="text-slate-600 font-mono">Username: <span className="text-emerald-800 font-bold">SpogenTDS</span></div>
              <div className="text-slate-600 font-mono">Password: <span className="text-emerald-800 font-bold">1234</span></div>
            </div>
            <div className="bg-white border border-blue-200 rounded-lg p-3 shadow-xs space-y-1">
              <div className="font-bold text-slate-900 flex items-center justify-between">
                <span>Manager Account</span>
                <span className="text-[10px] bg-blue-100 text-blue-800 px-1.5 py-0.5 rounded font-mono">manager</span>
              </div>
              <div className="text-slate-600 font-mono">Username: <span className="text-blue-800 font-bold">manager</span></div>
              <div className="text-slate-600 font-mono">Password: <span className="text-blue-800 font-bold">manager123</span></div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-3 shadow-xs space-y-1">
              <div className="font-bold text-slate-900 flex items-center justify-between">
                <span>Operator Account</span>
                <span className="text-[10px] bg-slate-100 text-slate-800 px-1.5 py-0.5 rounded font-mono">user</span>
              </div>
              <div className="text-slate-600 font-mono">Username: <span className="text-slate-800 font-bold">operator</span></div>
              <div className="text-slate-600 font-mono">Password: <span className="text-slate-800 font-bold">operator123</span></div>
            </div>
          </div>
        )}
      </div>

      {/* Search, Filters & Create User */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search name, username, or email..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white text-slate-900"
            />
          </div>

          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            aria-label="Filter by role"
            className="px-3 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-600"
          >
            <option value="all">All Roles</option>
            {availableRoles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label || r.name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            aria-label="Filter by status"
            className="px-3 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-600"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
          </select>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Create User Account</span>
        </button>
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="bg-slate-900 text-white rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs font-semibold">
            <span className="font-mono tabular-nums">{selectedIds.length}</span> account(s) selected
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => runBulk('activate')}
              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              Activate
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => runBulk('suspend')}
              className="px-3 py-1.5 bg-amber-600 hover:bg-amber-500 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              Suspend
            </button>
            <select
              aria-label="Assign role to selected users"
              defaultValue=""
              disabled={bulkBusy}
              onChange={(e) => {
                if (e.target.value) {
                  void runBulk('setRole', e.target.value);
                  e.target.value = '';
                }
              }}
              className="px-3 py-1.5 bg-slate-700 hover:bg-slate-600 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50 text-white outline-none"
            >
              <option value="" disabled>
                Assign Role...
              </option>
              {availableRoles.map((r) => (
                <option key={r.id} value={r.id}>
                  Set {r.label || r.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => runBulk('delete')}
              className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              Delete Selected
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="px-2 py-1.5 text-slate-300 hover:text-white text-xs cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Users Table */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4 w-10">
                  <input
                    type="checkbox"
                    checked={filteredUsers.length > 0 && selectedIds.length === filteredUsers.length}
                    onChange={toggleSelectAll}
                    aria-label="Select all filtered users"
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                  />
                </th>
                <th className="py-3 px-4">User</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4">Module Access</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Last Login</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    No user accounts match the current search or filter criteria.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((user) => {
                  const isSelf = user.id === currentUserId;
                  const matrix = resolveModulePermissions(user, availableRoles);
                  const viewModules = SYSTEM_MODULES.filter((m) => matrix[m.id]?.view).length;
                  const createCount = SYSTEM_MODULES.filter((m) => matrix[m.id]?.create).length;
                  const editCount = SYSTEM_MODULES.filter((m) => matrix[m.id]?.edit).length;
                  const deleteCount = SYSTEM_MODULES.filter((m) => matrix[m.id]?.delete).length;
                  const normRole = normalizeRoleLabel(user.role);

                  return (
                    <tr key={user.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-4">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(user.id)}
                          onChange={() => toggleSelectOne(user.id)}
                          aria-label={`Select ${user.displayName}`}
                          className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                        />
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center font-bold text-slate-700 text-xs shrink-0">
                            {user.displayName.slice(0, 2).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 flex items-center gap-2">
                              <span className="truncate">{user.displayName}</span>
                              {isSelf && (
                                <span className="text-[10px] font-bold text-emerald-700">
                                  Current Session
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono truncate">
                              @{user.username || 'user'} · {user.email}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center gap-1.5 font-semibold ${
                            normRole === 'admin'
                              ? 'text-emerald-700'
                              : normRole === 'manager'
                                ? 'text-blue-700'
                                : 'text-slate-700'
                          }`}
                        >
                          <Shield className="w-3.5 h-3.5 shrink-0" />
                          {getRoleDisplayName(user.role, availableRoles)}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-mono tabular-nums text-[11px] text-slate-700">
                          {viewModules}/{SYSTEM_MODULES.length} modules
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                          C:{createCount} · E:{editCount} · D:{deleteCount}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center gap-1.5 font-semibold ${
                            user.status === 'active' ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              user.status === 'active' ? 'bg-emerald-600' : 'bg-rose-600'
                            }`}
                          />
                          {user.status === 'active' ? 'Active' : 'Suspended'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-[11px] text-slate-500">
                        {user.lastLogin && user.lastLogin !== 'Never'
                          ? new Date(user.lastLogin).toLocaleString()
                          : 'Never'}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onJumpToPermissions(user.id)}
                            title="Edit Module Permissions"
                            className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                          >
                            <SlidersHorizontal className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onJumpToPasswordReset(user.id)}
                            title="Reset Password"
                            className="p-1.5 text-slate-500 hover:text-amber-700 hover:bg-amber-50 rounded-lg transition-colors cursor-pointer"
                          >
                            <KeyRound className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(user)}
                            title="Edit User Details"
                            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          {!isSelf && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateUser(user.id, {
                                    status: user.status === 'active' ? 'suspended' : 'active',
                                  })
                                }
                                title={user.status === 'active' ? 'Suspend Account' : 'Activate Account'}
                                className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                              >
                                {user.status === 'active' ? (
                                  <UserX className="w-4 h-4 text-amber-600" />
                                ) : (
                                  <UserCheck className="w-4 h-4 text-emerald-600" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteUser(user)}
                                title="Delete User"
                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Role Hierarchy Definitions */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {CORE_ROLES.map((item) => (
          <div
            key={item.role}
            className="bg-white border border-slate-200 rounded-xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                {item.role === 'admin' ? (
                  <Shield className="w-4 h-4 text-emerald-700" />
                ) : item.role === 'manager' ? (
                  <Users className="w-4 h-4 text-blue-700" />
                ) : (
                  <Lock className="w-4 h-4 text-slate-600" />
                )}
                <span>{item.label} Role</span>
              </h3>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {users.filter((u) => normalizeRoleLabel(u.role) === item.role).length} assigned
              </span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">{item.summary}</p>
            <ul className="space-y-1.5 pt-2 border-t border-slate-100 text-xs text-slate-700">
              {item.capabilities.map((cap) => (
                <li key={cap} className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{cap}</span>
                </li>
              ))}
              {item.restrictions.map((res) => (
                <li key={res} className="flex items-start gap-2 text-slate-500">
                  <X className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                  <span>{res}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
        {availableRoles
          .filter((r) => !r.isSystem)
          .map((roleDef) => (
            <div
              key={roleDef.id}
              className="bg-white border border-violet-200 rounded-xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Shield className="w-4 h-4 text-violet-700" />
                  <span>{roleDef.name}</span>
                  <span className="text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded bg-violet-50 text-violet-700 border border-violet-200">
                    Custom
                  </span>
                </h3>
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {users.filter((u) => String(u.role || '').toLowerCase() === roleDef.id.toLowerCase()).length} assigned
                </span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                {roleDef.description || 'Custom enterprise role managed in Roles & Permissions.'}
              </p>
            </div>
          ))}
      </div>

      {/* Create / Edit User Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !saving) setModalOpen(false);
          }}
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold">
                  {editingUser ? `Edit User: ${editingUser.displayName}` : 'Create New User Account'}
                </h3>
                <p className="text-[11px] text-slate-300 mt-0.5">
                  Assign role and credentials. Customize per-module CRUD rights in Permission Matrix.
                </p>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => setModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="p-6 space-y-4 max-h-[82vh] overflow-y-auto">
              {formError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block text-xs font-semibold text-slate-700">
                  Display Name
                  <input
                    type="text"
                    required
                    value={formDisplayName}
                    onChange={(e) => setFormDisplayName(e.target.value)}
                    placeholder="e.g. Ayesha Khan"
                    className="mt-1.5 w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </label>

                <label className="block text-xs font-semibold text-slate-700">
                  Username
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={formUsername}
                    onChange={(e) => setFormUsername(e.target.value)}
                    placeholder="e.g. ayesha.rnd"
                    className="mt-1.5 w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </label>
              </div>

              <label className="block text-xs font-semibold text-slate-700">
                Email Address
                <input
                  type="email"
                  required
                  value={formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                  placeholder="user@spogen.com"
                  className="mt-1.5 w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block text-xs font-semibold text-slate-700">
                  Role
                  <select
                    value={formRole}
                    disabled={editingUser?.id === currentUserId}
                    onChange={(e) => setFormRole(e.target.value)}
                    className="mt-1.5 w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600 disabled:bg-slate-100"
                  >
                    {availableRoles.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.label || r.name}
                        {!r.isSystem ? ' (Custom Role)' : ''}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-xs font-semibold text-slate-700">
                  Account Status
                  <select
                    value={formStatus}
                    disabled={editingUser?.id === currentUserId}
                    onChange={(e) => setFormStatus(e.target.value as 'active' | 'suspended')}
                    className="mt-1.5 w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600 disabled:bg-slate-100"
                  >
                    <option value="active">Active</option>
                    <option value="suspended">Suspended</option>
                  </select>
                </label>
              </div>

              {!editingUser && (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800">Password</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="relative">
                      <input
                        type={showPwd ? 'text' : 'password'}
                        required
                        value={formPassword}
                        onChange={(e) => setFormPassword(e.target.value)}
                        placeholder="Enter password"
                        className="w-full pl-3 pr-9 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPwd((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                      >
                        {showPwd ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                    <input
                      type={showPwd ? 'text' : 'password'}
                      required
                      value={formConfirmPassword}
                      onChange={(e) => setFormConfirmPassword(e.target.value)}
                      placeholder="Confirm password"
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>

                  <label className="flex items-center gap-2 text-xs text-slate-700 pt-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={mustChangePwd}
                      onChange={(e) => setMustChangePwd(e.target.checked)}
                      className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                    />
                    <span>Require password update on next review</span>
                  </label>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editingUser ? 'Save Account Changes' : 'Create User'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete User Confirmation Modal */}
      {confirmDeleteUser && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900">Delete User Account</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Permanently remove <strong>{confirmDeleteUser.displayName}</strong> (@{confirmDeleteUser.username})?
              Their active session will be invalidated immediately and this action will be recorded in the audit log.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteUser(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const target = confirmDeleteUser;
                  setConfirmDeleteUser(null);
                  await onDeleteUser(target.id);
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg cursor-pointer"
              >
                Delete User
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
