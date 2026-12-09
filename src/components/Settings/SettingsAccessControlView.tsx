import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Database,
  KeyRound,
  Lock,
  ShieldAlert,
  SlidersHorizontal,
  Users,
} from 'lucide-react';
import {
  AppSettings,
  AppUser,
  AuditLogEntry,
  BannerNotice,
  BodyPartItem,
  CategoryItem,
  CustomerItem,
  MaterialItem,
  ProcessItem,
  SecurityPolicy,
  TdsDocument,
} from '../../types';
import { useAuth } from '../AuthContext';
import {
  bulkRbacUsersAction,
  clearServerAuditLogs,
  createRbacRole,
  createRbacUser,
  deleteRbacRole,
  deleteRbacUser,
  fetchRbacBootstrap,
  resetRbacUserPassword,
  updateRbacRole,
  updateRbacSecurityPolicy,
  updateRbacUser,
} from '../../utils/rbacApi';
import { UsersRolesTab } from './UsersRolesTab';
import { PermissionMatrixTab } from './PermissionMatrixTab';
import { PasswordManagementTab } from './PasswordManagementTab';
import { BackupProtectionTab } from './BackupProtectionTab';

export type SettingsTabId =
  | 'users'
  | 'permissions'
  | 'passwords'
  | 'backups';

interface SettingsAccessControlViewProps {
  initialTab?: SettingsTabId;
  appUsers: AppUser[];
  securityPolicy: SecurityPolicy;
  settings: AppSettings;
  banners: BannerNotice[];
  auditLogs: AuditLogEntry[];
  savedDocuments: TdsDocument[];
  materials: MaterialItem[];
  bodyParts: BodyPartItem[];
  processes: ProcessItem[];
  customers: CustomerItem[];
  categories: CategoryItem[];
  onUpdateAppUsers: (users: AppUser[]) => Promise<void> | void;
  onUpdateSecurityPolicy: (policy: SecurityPolicy) => void;
  onUpdateSettings: (settings: AppSettings) => void;
  onUpdateBanners: (banners: BannerNotice[]) => void;
  onUpdateSavedDocuments: (docs: TdsDocument[]) => void;
  onUpdateMaterials: (m: MaterialItem[]) => void;
  onUpdateBodyParts: (bp: BodyPartItem[]) => void;
  onUpdateProcesses: (p: ProcessItem[]) => void;
  onUpdateCustomers: (c: CustomerItem[]) => void;
  onUpdateCategories: (cat: CategoryItem[]) => void;
  onAddAuditLog: (entry: Omit<AuditLogEntry, 'id' | 'timestamp'>) => void;
  onReplaceAuditLogs: (logs: AuditLogEntry[]) => void;
  onReturnToDashboard: () => void;
}

export function SettingsAccessControlView({
  initialTab = 'users',
  appUsers,
  securityPolicy,
  settings,
  banners,
  auditLogs,
  savedDocuments,
  materials,
  bodyParts,
  processes,
  customers,
  categories,
  onUpdateAppUsers,
  onUpdateSecurityPolicy,
  onUpdateSettings,
  onUpdateBanners,
  onUpdateSavedDocuments,
  onUpdateMaterials,
  onUpdateBodyParts,
  onUpdateProcesses,
  onUpdateCustomers,
  onUpdateCategories,
  onAddAuditLog,
  onReplaceAuditLogs,
  onReturnToDashboard,
}: SettingsAccessControlViewProps) {
  const { userProfile, isAdmin, roles, setRoles, setShowAuthModal, changeOwnPassword, refreshSessionProfile } = useAuth();
  const [activeTab, setActiveTab] = useState<SettingsTabId>(initialTab);
  const [selectedMatrixUserId, setSelectedMatrixUserId] = useState<string>(appUsers[0]?.id || 'user-admin-1');
  const [selectedResetUserId, setSelectedResetUserId] = useState<string | undefined>(undefined);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const showToast = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    setToast({ type, message });
    window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4500);
  }, []);

  const syncFromServer = useCallback(async () => {
    if (!isAdmin) return;
    setSyncing(true);
    try {
      const data = await fetchRbacBootstrap();
      if (Array.isArray(data.roles) && data.roles.length > 0) {
        setRoles(data.roles);
      }
      if (data.users?.length) {
        await onUpdateAppUsers(data.users);
      }
      if (data.securityPolicy) {
        onUpdateSecurityPolicy(data.securityPolicy);
      }
      if (Array.isArray(data.auditLogs)) {
        // Merge server logs with any local events cleanly by ID
        const byId = new Map<string, AuditLogEntry>();
        [...data.auditLogs, ...auditLogs].forEach((entry) => {
          if (entry?.id && !byId.has(entry.id)) byId.set(entry.id, entry);
        });
        const merged = Array.from(byId.values())
          .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp))
          .slice(0, 1000);
        onReplaceAuditLogs(merged);
      }
    } catch (err) {
      console.warn('Could not sync RBAC state from server:', err);
    } finally {
      setSyncing(false);
    }
  }, [isAdmin, auditLogs, onUpdateAppUsers, onUpdateSecurityPolicy, onReplaceAuditLogs]);

  useEffect(() => {
    if (isAdmin) {
      void syncFromServer();
    }
  }, [isAdmin]);

  const mergedAuditLogs = useMemo(
    () => [...auditLogs].sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp)),
    [auditLogs],
  );

  // Strict Admin-Only Gate
  if (!userProfile || !isAdmin) {
    return (
      <div className="max-w-xl mx-auto my-12 p-8 bg-white border border-rose-200 rounded-2xl shadow-sm text-center space-y-5">
        <div className="w-14 h-14 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto border border-rose-200">
          <ShieldAlert className="w-7 h-7" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-lg font-bold text-slate-900">Administrator Authorization Required</h2>
          <p className="text-xs text-slate-600 leading-relaxed max-w-md mx-auto">
            Signed in as <strong>{userProfile?.displayName || userProfile?.email || 'Guest'}</strong> (
            <span className="font-mono uppercase">{userProfile?.role || 'none'}</span>). Only Administrators can create,
            edit, or delete users, roles, permissions, passwords, backups, and system settings.
          </p>
        </div>
        <div className="flex items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={onReturnToDashboard}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-semibold cursor-pointer"
          >
            Return to Dashboard
          </button>
          <button
            type="button"
            onClick={() => setShowAuthModal(true)}
            className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Sign In as Admin</span>
          </button>
        </div>
      </div>
    );
  }

  const tabs: { id: SettingsTabId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'users', label: 'Users & Accounts', icon: Users },
    { id: 'permissions', label: 'Roles & Permissions', icon: SlidersHorizontal },
    { id: 'passwords', label: 'Passwords', icon: KeyRound },
    { id: 'backups', label: 'Backup Protection', icon: Database },
  ];

  const handleCreateUser = async (payload: Parameters<typeof createRbacUser>[0]) => {
    const res = await createRbacUser(payload);
    await onUpdateAppUsers(res.users);
    await syncFromServer();
    showToast(`Created user "${payload.displayName}" (${payload.role}).`);
  };

  const handleUpdateUser = async (userId: string, payload: Partial<AppUser>) => {
    const res = await updateRbacUser(userId, payload);
    await onUpdateAppUsers(res.users);
    await refreshSessionProfile();
    await syncFromServer();
    showToast('User account and permissions updated.');
  };

  const handleDeleteUser = async (userId: string) => {
    const res = await deleteRbacUser(userId);
    await onUpdateAppUsers(res.users);
    await syncFromServer();
    showToast('User account permanently removed.');
  };

  const handleBulkUserAction = async (payload: Parameters<typeof bulkRbacUsersAction>[0]) => {
    const res = await bulkRbacUsersAction(payload);
    await onUpdateAppUsers(res.users);
    await syncFromServer();
    showToast('Bulk user action completed.');
  };

  const handleAdminResetPassword = async (userId: string, newPassword: string, mustChange: boolean) => {
    const res = await resetRbacUserPassword(userId, newPassword, mustChange);
    await onUpdateAppUsers(res.users);
    await syncFromServer();
    showToast('User password reset successfully.');
  };

  const handleCreateRole = async (payload: Parameters<typeof createRbacRole>[0]) => {
    const res = await createRbacRole(payload);
    setRoles(res.roles);
    await syncFromServer();
    showToast(`Created custom role "${res.role.label}".`);
  };

  const handleUpdateRole = async (roleId: string, payload: Parameters<typeof updateRbacRole>[1]) => {
    const res = await updateRbacRole(roleId, payload);
    setRoles(res.roles);
    if (res.users) {
      await onUpdateAppUsers(res.users);
    }
    await refreshSessionProfile();
    await syncFromServer();
    showToast(`Saved permissions for role "${res.role.label}".`);
  };

  const handleDeleteRole = async (roleId: string) => {
    const res = await deleteRbacRole(roleId);
    setRoles(res.roles);
    await syncFromServer();
    showToast('Custom role removed.');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-6">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="w-11 h-11 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
            <Users className="w-5 h-5 text-emerald-400" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">
              Settings & Access Control
            </h1>
            <p className="text-xs text-slate-600 mt-0.5">
              Enterprise RBAC, per-module CRUD permission matrix, credential security, and protected backups.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {syncing && (
            <span className="text-[11px] font-medium text-slate-500">Syncing...</span>
          )}
          <button
            type="button"
            onClick={onReturnToDashboard}
            className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
          >
            Back to Dashboard
          </button>
        </div>
      </div>

      {/* Inline Toast Feedback */}
      {toast && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
            toast.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast.message}</span>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="border-b border-slate-200 overflow-x-auto">
        <nav className="flex items-center gap-1 min-w-max pb-px" aria-label="Settings sections">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'border-emerald-700 text-emerald-800 bg-emerald-50/40'
                    : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Active Tab Content */}
      {activeTab === 'users' && (
        <UsersRolesTab
          users={appUsers}
          roles={roles}
          currentUserId={userProfile.uid}
          securityPolicy={securityPolicy}
          onCreateUser={handleCreateUser}
          onUpdateUser={handleUpdateUser}
          onDeleteUser={handleDeleteUser}
          onBulkAction={handleBulkUserAction}
          onJumpToPermissions={(userId) => {
            setSelectedMatrixUserId(userId);
            setActiveTab('permissions');
          }}
          onJumpToPasswordReset={(userId) => {
            setSelectedResetUserId(userId);
            setActiveTab('passwords');
          }}
        />
      )}

      {activeTab === 'permissions' && (
        <PermissionMatrixTab
          users={appUsers}
          roles={roles}
          selectedUserId={selectedMatrixUserId}
          onSelectUserId={setSelectedMatrixUserId}
          onSaveMatrix={handleUpdateUser}
          onCreateRole={handleCreateRole}
          onUpdateRole={handleUpdateRole}
          onDeleteRole={handleDeleteRole}
        />
      )}

      {activeTab === 'passwords' && (
        <PasswordManagementTab
          users={appUsers}
          roles={roles}
          currentUsername={userProfile.username || 'SpogenTDS'}
          selectedResetUserId={selectedResetUserId}
          securityPolicy={securityPolicy}
          onChangeOwnPassword={async (cur, next, uname) => {
            await changeOwnPassword(cur, next, uname);
            await syncFromServer();
            showToast('Your password was verified and updated.');
          }}
          onAdminResetPassword={handleAdminResetPassword}
        />
      )}

      {activeTab === 'backups' && (
        <BackupProtectionTab
          currentUserEmail={userProfile.email}
          securityPolicy={securityPolicy}
          savedDocuments={savedDocuments}
          materials={materials}
          bodyParts={bodyParts}
          processes={processes}
          customers={customers}
          categories={categories}
          banners={banners}
          settings={settings}
          appUsers={appUsers}
          onRestoreWorkspace={(data) => {
            if (data.savedDocuments) onUpdateSavedDocuments(data.savedDocuments);
            if (data.materials) onUpdateMaterials(data.materials);
            if (data.bodyParts) onUpdateBodyParts(data.bodyParts);
            if (data.processes) onUpdateProcesses(data.processes);
            if (data.customers) onUpdateCustomers(data.customers);
            if (data.categories) onUpdateCategories(data.categories);
            if (data.banners) onUpdateBanners(data.banners);
            if (data.settings) onUpdateSettings(data.settings);
            void syncFromServer();
          }}
          onAuditEvent={(entry) => {
            onAddAuditLog({
              userEmail: userProfile.email,
              userRole: 'ADMIN',
              ...entry,
            });
          }}
          onNotify={(msg) => showToast(msg)}
        />
      )}
    </div>
  );
}
