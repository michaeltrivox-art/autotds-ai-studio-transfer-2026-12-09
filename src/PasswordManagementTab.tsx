import React, { useMemo, useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, RefreshCw, Search, ShieldCheck } from 'lucide-react';
import { AppUser, CustomRoleDefinition, SecurityPolicy } from '../../types';
import { getRoleDisplayName } from './rbacConfig';

interface PasswordManagementTabProps {
  users: AppUser[];
  roles?: CustomRoleDefinition[];
  currentUsername: string;
  selectedResetUserId?: string;
  securityPolicy: SecurityPolicy;
  onChangeOwnPassword: (currentPassword: string, newPassword: string, username?: string) => Promise<void>;
  onAdminResetPassword: (userId: string, newPassword: string, mustChangePassword: boolean) => Promise<void>;
}

export function PasswordManagementTab({
  users,
  roles,
  currentUsername,
  selectedResetUserId,
  securityPolicy,
  onChangeOwnPassword,
  onAdminResetPassword,
}: PasswordManagementTabProps) {
  // Own Password Change Form (verifies current password)
  const [ownUsername, setOwnUsername] = useState(currentUsername);
  const [currentPassword, setCurrentPassword] = useState('');
  const [ownNewPassword, setOwnNewPassword] = useState('');
  const [ownConfirmPassword, setOwnConfirmPassword] = useState('');
  const [showOwnPwd, setShowOwnPwd] = useState(false);
  const [ownError, setOwnError] = useState('');
  const [ownSuccess, setOwnSuccess] = useState('');
  const [savingOwn, setSavingOwn] = useState(false);

  // Admin Reset User Password Modal
  const [searchTerm, setSearchTerm] = useState('');
  const [resetTarget, setResetTarget] = useState<AppUser | null>(() =>
    selectedResetUserId ? users.find((u) => u.id === selectedResetUserId) || null : null,
  );
  const [resetPassword, setResetPassword] = useState('');
  const [resetConfirm, setResetConfirm] = useState('');
  const [mustChangeNext, setMustChangeNext] = useState(false);
  const [showResetPwd, setShowResetPwd] = useState(false);
  const [resetError, setResetError] = useState('');
  const [savingReset, setSavingReset] = useState(false);

  const filteredUsers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.displayName.toLowerCase().includes(q)
        || (u.username || '').toLowerCase().includes(q)
        || u.email.toLowerCase().includes(q),
    );
  }, [users, searchTerm]);

  const handleSubmitOwn = async (e: React.FormEvent) => {
    e.preventDefault();
    setOwnError('');
    setOwnSuccess('');

    if (!currentPassword) {
      setOwnError('Current password verification is required.');
      return;
    }
    if (!ownNewPassword) {
      setOwnError('New password is required.');
      return;
    }
    if (ownNewPassword !== ownConfirmPassword) {
      setOwnError('New password and confirmation do not match.');
      return;
    }

    setSavingOwn(true);
    try {
      await onChangeOwnPassword(currentPassword, ownNewPassword, ownUsername.trim());
      setCurrentPassword('');
      setOwnNewPassword('');
      setOwnConfirmPassword('');
      setOwnSuccess('Current password verified and login credentials updated securely.');
    } catch (err) {
      setOwnError(err instanceof Error ? err.message : 'Failed to update password.');
    } finally {
      setSavingOwn(false);
    }
  };

  const handleOpenResetModal = (u: AppUser) => {
    setResetTarget(u);
    setResetPassword('');
    setResetConfirm('');
    setMustChangeNext(false);
    setShowResetPwd(false);
    setResetError('');
  };

  const handleSubmitReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setResetError('');

    if (!resetPassword) {
      setResetError('Password is required.');
      return;
    }
    if (resetPassword !== resetConfirm) {
      setResetError('Password confirmation does not match.');
      return;
    }

    setSavingReset(true);
    try {
      await onAdminResetPassword(resetTarget.id, resetPassword, mustChangeNext);
      setResetTarget(null);
    } catch (err) {
      setResetError(err instanceof Error ? err.message : 'Could not reset user password.');
    } finally {
      setSavingReset(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: Verified Current Password & Admin Credential Update */}
      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-4 h-fit">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">Change Administrator Password</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Requires current password verification before updating your password.
            </p>
          </div>
        </div>

        {ownError && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800">
            {ownError}
          </div>
        )}
        {ownSuccess && (
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800">
            {ownSuccess}
          </div>
        )}

        <form onSubmit={handleSubmitOwn} className="space-y-3.5">
          <label className="block text-xs font-semibold text-slate-700">
            Admin Username
            <input
              type="text"
              required
              minLength={3}
              value={ownUsername}
              onChange={(e) => setOwnUsername(e.target.value)}
              className="mt-1.5 w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </label>

          <label className="block text-xs font-semibold text-slate-700">
            Current Password (Verification Required)
            <div className="relative mt-1.5">
              <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type={showOwnPwd ? 'text' : 'password'}
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Enter current password"
                className="w-full pl-9 pr-9 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              <button
                type="button"
                onClick={() => setShowOwnPwd((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                {showOwnPwd ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
          </label>

          <div className="pt-1 space-y-2">
            <label className="block text-xs font-semibold text-slate-700">
              New Password
              <input
                type={showOwnPwd ? 'text' : 'password'}
                required
                value={ownNewPassword}
                onChange={(e) => setOwnNewPassword(e.target.value)}
                placeholder="Enter new password"
                className="mt-1.5 w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </label>
            <input
              type={showOwnPwd ? 'text' : 'password'}
              required
              value={ownConfirmPassword}
              onChange={(e) => setOwnConfirmPassword(e.target.value)}
              placeholder="Confirm new password"
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <button
            type="submit"
            disabled={savingOwn}
            className="w-full py-2.5 px-4 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
          >
            {savingOwn ? 'Verifying & Updating...' : 'Verify Current & Update Password'}
          </button>
        </form>
      </div>

      {/* Right: User Password Reset Directory */}
      <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Team Password Reset & Credential Control</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Only Administrators can reset user passwords. All resets are hashed with scrypt and logged.
            </p>
          </div>

          <div className="relative w-full sm:w-56">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search accounts..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">Account</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4">Last Password Change</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredUsers.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50/70">
                  <td className="py-3.5 px-4">
                    <div className="font-semibold text-slate-900">{u.displayName}</div>
                    <div className="text-[11px] text-slate-500 font-mono">
                      @{u.username || 'user'} · {u.email}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 font-semibold text-slate-700">
                    {getRoleDisplayName(u.role, roles)}
                  </td>
                  <td className="py-3.5 px-4 font-mono tabular-nums text-[11px] text-slate-500">
                    {u.lastPasswordChange
                      ? new Date(u.lastPasswordChange).toLocaleString()
                      : 'Pending Setup'}
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => handleOpenResetModal(u)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Reset Password</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Admin Reset Password Modal */}
      {resetTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !savingReset) setResetTarget(null);
          }}
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-emerald-400" />
                <h3 className="text-sm font-bold">Reset Password: {resetTarget.displayName}</h3>
              </div>
              <button
                type="button"
                disabled={savingReset}
                onClick={() => setResetTarget(null)}
                className="text-slate-400 hover:text-white text-xs cursor-pointer"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleSubmitReset} className="p-6 space-y-4">
              {resetError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800">
                  {resetError}
                </div>
              )}

              <label className="block text-xs font-semibold text-slate-700">
                New Password
                <div className="relative mt-1.5">
                  <input
                    type={showResetPwd ? 'text' : 'password'}
                    required
                    value={resetPassword}
                    onChange={(e) => setResetPassword(e.target.value)}
                    placeholder="Enter new password"
                    className="w-full pl-3 pr-9 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowResetPwd((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    {showResetPwd ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </label>

              <input
                type={showResetPwd ? 'text' : 'password'}
                required
                value={resetConfirm}
                onChange={(e) => setResetConfirm(e.target.value)}
                placeholder="Confirm new password"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />

              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={mustChangeNext}
                  onChange={(e) => setMustChangeNext(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                />
                <span>Flag account for mandatory password rotation</span>
              </label>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={savingReset}
                  onClick={() => setResetTarget(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingReset}
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {savingReset ? 'Resetting...' : 'Reset User Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
