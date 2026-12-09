import React, { useEffect, useState } from 'react';
import { Lock, RotateCcw, Save, ShieldAlert } from 'lucide-react';
import { SecurityPolicy } from '../../types';
import { DEFAULT_SECURITY_POLICY } from '../../data/defaultData';

interface SecurityPoliciesTabProps {
  policy: SecurityPolicy;
  onSavePolicy: (policy: SecurityPolicy) => Promise<void>;
}

export function SecurityPoliciesTab({ policy, onSavePolicy }: SecurityPoliciesTabProps) {
  const [draft, setDraft] = useState<SecurityPolicy>(policy);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft(policy);
  }, [policy]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSavePolicy(draft);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Login Attempt Policy */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Login & Lockout Policy</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Configure login attempt throttling across workspace accounts. Users can set any password without complexity restrictions.
            </p>
          </div>

          <label className="block text-xs font-semibold text-slate-700">
            Max Failed Login Attempts
            <input
              type="number"
              min={3}
              max={20}
              value={draft.maxLoginAttempts ?? 5}
              onChange={(e) =>
                setDraft({ ...draft, maxLoginAttempts: Math.min(20, Math.max(3, Number(e.target.value) || 5)) })
              }
              className="mt-1.5 w-full px-3 py-2 text-xs font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </label>
        </div>

        {/* Session, Backup & Governance Policies */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Session, Backup & Access Governance</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Control session lifetimes, backup approval locks, and workspace operational safeguards.
            </p>
          </div>

          <label className="block text-xs font-semibold text-slate-700">
            Session Expiration Timeout (Minutes)
            <input
              type="number"
              min={5}
              max={1440}
              value={draft.sessionTimeoutMinutes}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  sessionTimeoutMinutes: Math.min(1440, Math.max(5, Number(e.target.value) || 60)),
                })
              }
              className="mt-1.5 w-full px-3 py-2 text-xs font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </label>

          <div className="space-y-3 pt-2 border-t border-slate-100">
            <label className="flex items-center justify-between gap-3 text-xs text-slate-700 cursor-pointer">
              <div>
                <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Require Admin Password Approval for Backups</span>
                </div>
                <div className="text-[11px] text-slate-500">
                  Backups cannot be restored, modified, or deleted without Administrator password verification.
                </div>
              </div>
              <input
                type="checkbox"
                checked={draft.requireAdminApprovalForBackup ?? true}
                onChange={(e) => setDraft({ ...draft, requireAdminApprovalForBackup: e.target.checked })}
                className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
              />
            </label>

            <label className="flex items-center justify-between gap-3 text-xs text-slate-700 cursor-pointer">
              <div>
                <div className="font-semibold text-slate-900">Enforce R&D Review Before Finalization</div>
                <div className="text-[11px] text-slate-500">
                  Track TDS approval status across R&D and Management workflows.
                </div>
              </div>
              <input
                type="checkbox"
                checked={draft.enforceRndApproval}
                onChange={(e) => setDraft({ ...draft, enforceRndApproval: e.target.checked })}
                className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
              />
            </label>

            <label className="flex items-center justify-between gap-3 text-xs text-slate-700 cursor-pointer">
              <div>
                <div className="font-semibold text-slate-900">Require Confirmation for Permanent Deletion</div>
                <div className="text-[11px] text-slate-500">
                  Enforce Admin-only permanent delete guards in Trash Bin.
                </div>
              </div>
              <input
                type="checkbox"
                checked={draft.requirePinForPermanentDelete}
                onChange={(e) => setDraft({ ...draft, requirePinForPermanentDelete: e.target.checked })}
                className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
              />
            </label>

            <label className="flex items-center justify-between gap-3 text-xs text-slate-700 cursor-pointer pt-1 border-t border-slate-100">
              <div>
                <div className="font-semibold text-rose-700 flex items-center gap-1.5">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>Maintenance Mode (Admin Only Sign-In)</span>
                </div>
                <div className="text-[11px] text-slate-500">
                  Blocks non-Admin logins while administrative updates or recovery run.
                </div>
              </div>
              <input
                type="checkbox"
                checked={draft.maintenanceMode}
                onChange={(e) => setDraft({ ...draft, maintenanceMode: e.target.checked })}
                className="rounded border-slate-300 text-rose-600 focus:ring-rose-600"
              />
            </label>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-3">
        <button
          type="button"
          onClick={() => setDraft(DEFAULT_SECURITY_POLICY)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset Recommended Defaults</span>
        </button>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer disabled:opacity-50"
        >
          <Save className="w-3.5 h-3.5" />
          <span>{saving ? 'Saving Policy...' : 'Save Security Policy'}</span>
        </button>
      </div>
    </form>
  );
}
