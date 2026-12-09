import { FormEvent, useState } from 'react';
import { CheckCircle2, Eye, EyeOff, Lock, User, X } from 'lucide-react';
import { useAuth } from './AuthContext';

interface LoginSettingsModalProps {
  onClose: () => void;
}

export function LoginSettingsModal({ onClose }: LoginSettingsModalProps) {
  const { userProfile, isAdmin, changeLoginCredentials, changeOwnPassword } = useAuth();
  const [username, setUsername] = useState(userProfile?.username || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setSuccessMsg('');
    if (!newPassword) {
      setError('Please enter a new password.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('The new passwords do not match.');
      return;
    }
    setSaving(true);
    try {
      if (isAdmin) {
        await changeLoginCredentials(currentPassword, username, newPassword);
        onClose();
      } else {
        await changeOwnPassword(currentPassword, newPassword, userProfile?.username);
        setSuccessMsg('Password verified and updated successfully.');
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
        window.setTimeout(() => {
          onClose();
        }, 900);
      }
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not update password.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between bg-neutral-900 px-5 py-4 text-white">
          <div>
            <h2 className="text-sm font-bold">{isAdmin ? 'Login Settings' : 'Change Password'}</h2>
            <p className="mt-1 text-[11px] text-neutral-300">
              {isAdmin
                ? 'Update the username and password for this account.'
                : 'Verify your current password to set a new personal password.'}
            </p>
          </div>
          <button type="button" onClick={onClose} disabled={saving} className="rounded-lg p-1.5 text-neutral-300 hover:bg-neutral-800 hover:text-white cursor-pointer" aria-label="Close login settings">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {error && (
            <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
              {error}
            </div>
          )}

          {successMsg && (
            <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          <label className="block text-xs font-semibold text-neutral-700">
            Username
            <span className="relative mt-1.5 block">
              <User className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
              <input
                type="text"
                autoComplete="username"
                minLength={3}
                maxLength={64}
                required
                disabled={!isAdmin}
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                className="w-full rounded-lg border border-neutral-300 bg-white py-2.5 pl-9 pr-3 text-xs text-neutral-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 disabled:bg-neutral-100 disabled:text-neutral-500"
              />
            </span>
          </label>

          <label className="block text-xs font-semibold text-neutral-700">
            Current password
            <span className="relative mt-1.5 block">
              <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
              <input
                type={showPasswords ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={currentPassword}
                onChange={(event) => setCurrentPassword(event.target.value)}
                className="w-full rounded-lg border border-neutral-300 bg-white py-2.5 pl-9 pr-10 text-xs text-neutral-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
              />
              <button type="button" onClick={() => setShowPasswords((visible) => !visible)} className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700" aria-label={showPasswords ? 'Hide passwords' : 'Show passwords'}>
                {showPasswords ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </span>
          </label>

          <label className="block text-xs font-semibold text-neutral-700">
            New password
            <input
              type={showPasswords ? 'text' : 'password'}
              autoComplete="new-password"
              required
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              className="mt-1.5 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2.5 text-xs text-neutral-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
            />
          </label>

          <label className="block text-xs font-semibold text-neutral-700">
            Confirm new password
            <input
              type={showPasswords ? 'text' : 'password'}
              autoComplete="new-password"
              required
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              className="mt-1.5 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2.5 text-xs text-neutral-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
            />
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} disabled={saving} className="rounded-lg border border-neutral-300 px-4 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 disabled:opacity-50 cursor-pointer">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50 cursor-pointer">
              {saving ? 'Saving…' : isAdmin ? 'Save & Sign Out' : 'Update Password'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
