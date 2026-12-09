import React, { useMemo, useState } from 'react';
import { Download, Lock, Search, Trash2, X } from 'lucide-react';
import { AuditLogEntry } from '../../types';

interface AuditLogTabProps {
  logs: AuditLogEntry[];
  onClearLogsWithApproval: (adminPassword: string) => Promise<void>;
}

type CategoryFilter = 'all' | 'auth' | 'passwords' | 'permissions' | 'deletions' | 'backups' | 'settings';

export function AuditLogTab({ logs, onClearLogsWithApproval }: AuditLogTabProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [severityFilter, setSeverityFilter] = useState<'all' | 'info' | 'warning' | 'danger'>('all');

  // Clear archive modal (requires Admin password)
  const [clearModalOpen, setClearModalOpen] = useState(false);
  const [adminPassword, setAdminPassword] = useState('');
  const [clearError, setClearError] = useState('');
  const [clearing, setClearing] = useState(false);

  const matchesCategory = (log: AuditLogEntry, cat: CategoryFilter): boolean => {
    if (cat === 'all') return true;
    const mod = (log.module || '').toLowerCase();
    const act = (log.action || '').toLowerCase();
    if (cat === 'auth') return mod === 'auth' || act.includes('login') || act.includes('logout');
    if (cat === 'passwords') return act.includes('password');
    if (cat === 'permissions') return mod === 'permissions' || mod === 'user' || act.includes('permission') || act.includes('role');
    if (cat === 'deletions') return act.includes('delete') || act.includes('trash');
    if (cat === 'backups') return mod === 'backup' || act.includes('backup');
    if (cat === 'settings') return mod === 'settings' || mod === 'security';
    return true;
  };

  const filteredLogs = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return logs.filter((log) => {
      if (!matchesCategory(log, categoryFilter)) return false;
      if (severityFilter !== 'all' && (log.severity || 'info') !== severityFilter) return false;
      if (!q) return true;
      return (
        log.userEmail.toLowerCase().includes(q)
        || log.action.toLowerCase().includes(q)
        || log.details.toLowerCase().includes(q)
        || log.module.toLowerCase().includes(q)
        || log.userRole.toLowerCase().includes(q)
      );
    });
  }, [logs, searchTerm, categoryFilter, severityFilter]);

  const counts = useMemo(() => {
    const logins = logs.filter((l) => matchesCategory(l, 'auth')).length;
    const security = logs.filter((l) => matchesCategory(l, 'passwords') || matchesCategory(l, 'permissions')).length;
    const deletions = logs.filter((l) => matchesCategory(l, 'deletions')).length;
    const backups = logs.filter((l) => matchesCategory(l, 'backups')).length;
    return { total: logs.length, logins, security, deletions, backups };
  }, [logs]);

  const handleExportCsv = () => {
    const escape = (val: string) => `"${String(val || '').replace(/"/g, '""')}"`;
    const rows = [
      ['Timestamp', 'User', 'Role', 'Module', 'Action', 'Severity', 'Details'].join(','),
      ...filteredLogs.map((l) =>
        [
          escape(l.timestamp),
          escape(l.userEmail),
          escape(l.userRole),
          escape(l.module),
          escape(l.action),
          escape(l.severity || 'info'),
          escape(l.details),
        ].join(','),
      ),
    ];
    const url = URL.createObjectURL(new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `Spogen_Audit_Log_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleConfirmClear = async (e: React.FormEvent) => {
    e.preventDefault();
    setClearError('');
    setClearing(true);
    try {
      await onClearLogsWithApproval(adminPassword);
      setAdminPassword('');
      setClearModalOpen(false);
    } catch (err) {
      setClearError(err instanceof Error ? err.message : 'Admin password verification failed.');
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Audit Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <div className="text-xs font-medium text-slate-500">Total Logged Events</div>
          <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">{counts.total}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <div className="text-xs font-medium text-slate-500">Login Activity</div>
          <div className="text-2xl font-bold text-blue-700 font-mono tabular-nums mt-1">{counts.logins}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <div className="text-xs font-medium text-slate-500">Passwords & RBAC</div>
          <div className="text-2xl font-bold text-emerald-700 font-mono tabular-nums mt-1">{counts.security}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <div className="text-xs font-medium text-slate-500">Data Deletions</div>
          <div className="text-2xl font-bold text-rose-700 font-mono tabular-nums mt-1">{counts.deletions}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] col-span-2 lg:col-span-1">
          <div className="text-xs font-medium text-slate-500">Backup Operations</div>
          <div className="text-2xl font-bold text-amber-700 font-mono tabular-nums mt-1">{counts.backups}</div>
        </div>
      </div>

      {/* Category Filter Bar */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: 'all', label: 'All Activity' },
            { id: 'auth', label: 'Login History' },
            { id: 'passwords', label: 'Password Changes' },
            { id: 'permissions', label: 'Permissions & Users' },
            { id: 'deletions', label: 'Data Deletions' },
            { id: 'backups', label: 'Backup Operations' },
            { id: 'settings', label: 'Settings & Policies' },
          ] as { id: CategoryFilter; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setCategoryFilter(tab.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              categoryFilter === tab.id
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Search & Export Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search user, action, module, or event details..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
            />
          </div>

          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value as any)}
            aria-label="Filter by severity"
            className="px-3 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
          >
            <option value="all">All Severities</option>
            <option value="info">Info</option>
            <option value="warning">Warning</option>
            <option value="danger">Critical / Danger</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setAdminPassword('');
              setClearError('');
              setClearModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear Archive</span>
          </button>
        </div>
      </div>

      {/* Audit Table */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="overflow-x-auto max-h-[540px] overflow-y-auto">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200">
              <tr className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">Actor</th>
                <th className="py-3 px-4">Module</th>
                <th className="py-3 px-4">Action</th>
                <th className="py-3 px-4">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-500">
                    No audit log entries match the current filter.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono tabular-nums text-[11px] text-slate-500 whitespace-nowrap">
                      {new Date(log.timestamp).toLocaleString()}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{log.userEmail}</div>
                      <div className="text-[10px] font-mono text-slate-500 uppercase">{log.userRole}</div>
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-700 whitespace-nowrap">{log.module}</td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`font-mono text-[11px] font-bold ${
                          log.severity === 'danger'
                            ? 'text-rose-700'
                            : log.severity === 'warning'
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                        }`}
                      >
                        {log.action}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-700">{log.details}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Clear Audit Log Admin Approval Modal */}
      {clearModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-amber-400" />
                <h3 className="text-sm font-bold">Verify Admin Password to Clear Audit Logs</h3>
              </div>
              <button type="button" onClick={() => setClearModalOpen(false)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmClear} className="p-6 space-y-4">
              <p className="text-xs text-slate-600">
                Clearing audit logs permanently erases historical records and creates a new audit entry noting the reset.
              </p>
              {clearError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800">
                  {clearError}
                </div>
              )}
              <label className="block text-xs font-semibold text-slate-700">
                Administrator Password
                <input
                  type="password"
                  required
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  className="mt-1.5 w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={clearing}
                  onClick={() => setClearModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 border border-slate-200 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={clearing}
                  className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {clearing ? 'Verifying...' : 'Clear Audit Archive'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
