import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Database,
  Download,
  Edit3,
  Lock,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  AppSettings,
  AppUser,
  BannerNotice,
  BodyPartItem,
  CategoryItem,
  CustomerItem,
  MaterialItem,
  ProcessItem,
  SecurityPolicy,
  SystemSnapshot,
  TdsDocument,
} from '../../types';
import { addSystemSnapshot, getSystemSnapshots, loadSystemSnapshotsAsync, saveSavedDocuments, saveSystemSnapshots } from '../../utils/storage';
import { approveProtectedBackupAction } from '../../utils/rbacApi';

interface BackupProtectionTabProps {
  currentUserEmail: string;
  securityPolicy: SecurityPolicy;
  savedDocuments: TdsDocument[];
  materials: MaterialItem[];
  bodyParts: BodyPartItem[];
  processes: ProcessItem[];
  customers: CustomerItem[];
  categories: CategoryItem[];
  banners: BannerNotice[];
  settings: AppSettings;
  appUsers: AppUser[];
  onRestoreWorkspace: (payload: {
    savedDocuments?: TdsDocument[];
    materials?: MaterialItem[];
    bodyParts?: BodyPartItem[];
    processes?: ProcessItem[];
    customers?: CustomerItem[];
    categories?: CategoryItem[];
    banners?: BannerNotice[];
    settings?: AppSettings;
  }) => void;
  onAuditEvent: (entry: {
    module: 'Backup';
    action: string;
    details: string;
    severity?: 'info' | 'warning' | 'danger';
  }) => void;
  onNotify: (message: string) => void;
}

async function computePayloadChecksum(data: unknown): Promise<string> {
  try {
    const encoded = new TextEncoder().encode(JSON.stringify(data));
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest))
      .slice(0, 8)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    return 'local-checksum';
  }
}

type PendingApprovalState =
  | { kind: 'restore'; snapshot: SystemSnapshot }
  | { kind: 'delete'; snapshot: SystemSnapshot }
  | { kind: 'bulkDelete'; snapshotIds: string[] }
  | { kind: 'modify'; snapshot: SystemSnapshot; nextName: string; nextDesc: string }
  | { kind: 'importRestore'; parsedData: any; fileName: string };

export function BackupProtectionTab({
  currentUserEmail,
  securityPolicy,
  savedDocuments,
  materials,
  bodyParts,
  processes,
  customers,
  categories,
  banners,
  settings,
  appUsers,
  onRestoreWorkspace,
  onAuditEvent,
  onNotify,
}: BackupProtectionTabProps) {
  const [snapshots, setSnapshots] = useState<SystemSnapshot[]>(() => getSystemSnapshots());
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);

  // Edit snapshot metadata modal (leads to Admin approval before saving)
  const [editingSnap, setEditingSnap] = useState<SystemSnapshot | null>(null);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');

  // Admin Password Approval Modal
  const [pendingApproval, setPendingApproval] = useState<PendingApprovalState | null>(null);
  const [adminPassword, setAdminPassword] = useState('');
  const [approvalError, setApprovalError] = useState('');
  const [approving, setApproving] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let mounted = true;
    const refreshSnapshots = () => {
      loadSystemSnapshotsAsync()
        .then((snaps) => {
          if (mounted) setSnapshots(snaps.length > 0 ? snaps : getSystemSnapshots());
        })
        .catch(() => {
          if (mounted) setSnapshots(getSystemSnapshots());
        });
    };
    refreshSnapshots();
    window.addEventListener('autotds-workspace-synced', refreshSnapshots);
    return () => {
      mounted = false;
      window.removeEventListener('autotds-workspace-synced', refreshSnapshots);
    };
  }, []);

  const filteredSnapshots = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return snapshots;
    return snapshots.filter(
      (s) =>
        s.name.toLowerCase().includes(q)
        || (s.description || '').toLowerCase().includes(q)
        || (s.createdBy || '').toLowerCase().includes(q),
    );
  }, [snapshots, searchTerm]);

  const handleCreateSnapshot = async () => {
    setCreating(true);
    try {
      const counts = {
        savedDocuments: savedDocuments.length,
        materials: materials.length,
        bodyParts: bodyParts.length,
        processes: processes.length,
        customers: customers.length,
        users: appUsers.length,
      };
      const snapshotData = {
        savedDocuments,
        materials,
        bodyParts,
        processes,
        customers,
        categories,
        banners,
        settings,
      };
      const checksum = await computePayloadChecksum(snapshotData);
      const updated = addSystemSnapshot({
        name: `Protected Snapshot - ${new Date().toLocaleDateString()} ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
        description: `Admin-protected full workspace snapshot (${counts.savedDocuments} TDS, ${counts.materials} materials)`,
        createdBy: currentUserEmail,
        isLocked: true,
        checksum,
        counts,
        data: snapshotData,
      });
      setSnapshots(updated);
      onAuditEvent({
        module: 'Backup',
        action: 'BACKUP_CREATED',
        details: `Created protected snapshot (${counts.savedDocuments} TDS, ${counts.materials} materials, SHA-256:${checksum})`,
        severity: 'info',
      });
      onNotify('Protected system backup snapshot created.');
    } finally {
      setCreating(false);
    }
  };

  const handleExportSnapshot = (snap: SystemSnapshot) => {
    const payload = {
      format: 'spogen-enterprise-backup',
      version: '2.0',
      exportedAt: new Date().toISOString(),
      exportedBy: currentUserEmail,
      snapshotId: snap.id,
      checksum: snap.checksum || '',
      counts: snap.counts,
      data: snap.data,
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `Spogen_Backup_${snap.id}.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);

    onAuditEvent({
      module: 'Backup',
      action: 'BACKUP_DOWNLOADED',
      details: `Exported backup JSON for "${snap.name}"`,
      severity: 'info',
    });
  };

  const handleUploadBackupFile = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text());
      if (!parsed || typeof parsed !== 'object' || !parsed.data) {
        throw new Error('Invalid backup archive format: missing data payload.');
      }
      setAdminPassword('');
      setApprovalError('');
      setPendingApproval({
        kind: 'importRestore',
        parsedData: parsed.data,
        fileName: file.name,
      });
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not parse backup JSON file.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const openApproval = (state: PendingApprovalState) => {
    setAdminPassword('');
    setApprovalError('');
    setPendingApproval(state);
  };

  const handleConfirmAdminApproval = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingApproval) return;
    if (!adminPassword) {
      setApprovalError('Administrator password is required to approve this backup operation.');
      return;
    }

    setApproving(true);
    setApprovalError('');

    try {
      const actionMap =
        pendingApproval.kind === 'restore' || pendingApproval.kind === 'importRestore'
          ? 'restore'
          : pendingApproval.kind === 'modify'
            ? 'modify'
            : 'delete';

      const backupId =
        pendingApproval.kind === 'bulkDelete'
          ? pendingApproval.snapshotIds.join(',')
          : pendingApproval.kind === 'importRestore'
            ? pendingApproval.fileName
            : pendingApproval.snapshot.id;

      const backupName =
        pendingApproval.kind === 'bulkDelete'
          ? `${pendingApproval.snapshotIds.length} snapshots`
          : pendingApproval.kind === 'importRestore'
            ? pendingApproval.fileName
            : pendingApproval.snapshot.name;

      await approveProtectedBackupAction({
        action: actionMap,
        backupId,
        backupName,
        adminPassword,
      });

      const now = new Date().toISOString();

      if (pendingApproval.kind === 'restore') {
        const snap = pendingApproval.snapshot;
        let restoredDocs = snap.data.savedDocuments;
        if (snap.data.savedDocuments) {
          restoredDocs = await saveSavedDocuments(snap.data.savedDocuments, { adminPassword });
        }
        onRestoreWorkspace({ ...snap.data, savedDocuments: restoredDocs });
        const updated = snapshots.map((s) =>
          s.id === snap.id ? { ...s, lastRestoredAt: now, lastRestoredBy: currentUserEmail } : s,
        );
        saveSystemSnapshots(updated);
        setSnapshots(updated);
        onNotify(`Admin approval verified. Protected restore completed from "${snap.name}".`);
      } else if (pendingApproval.kind === 'importRestore') {
        let restoredDocs = pendingApproval.parsedData?.savedDocuments;
        if (pendingApproval.parsedData?.savedDocuments) {
          restoredDocs = await saveSavedDocuments(pendingApproval.parsedData.savedDocuments, { adminPassword });
        }
        onRestoreWorkspace({ ...pendingApproval.parsedData, savedDocuments: restoredDocs });
        onNotify(`Admin approval verified. Imported backup "${pendingApproval.fileName}" safely merged & restored.`);
      } else if (pendingApproval.kind === 'modify') {
        const updated = snapshots.map((s) =>
          s.id === pendingApproval.snapshot.id
            ? {
                ...s,
                name: pendingApproval.nextName,
                description: pendingApproval.nextDesc,
                modifiedAt: now,
                modifiedBy: currentUserEmail,
              }
            : s,
        );
        saveSystemSnapshots(updated);
        setSnapshots(updated);
        setEditingSnap(null);
        onNotify('Admin approval verified. Backup metadata updated.');
      } else if (pendingApproval.kind === 'delete') {
        const updated = snapshots.filter((s) => s.id !== pendingApproval.snapshot.id);
        saveSystemSnapshots(updated);
        setSnapshots(updated);
        setSelectedIds((prev) => prev.filter((id) => id !== pendingApproval.snapshot.id));
        onNotify('Admin approval verified. Protected backup deleted.');
      } else if (pendingApproval.kind === 'bulkDelete') {
        const removeSet = new Set(pendingApproval.snapshotIds);
        const updated = snapshots.filter((s) => !removeSet.has(s.id));
        saveSystemSnapshots(updated);
        setSnapshots(updated);
        setSelectedIds([]);
        onNotify(`Admin approval verified. Deleted ${pendingApproval.snapshotIds.length} backup(s).`);
      }

      setPendingApproval(null);
      setAdminPassword('');
    } catch (err) {
      setApprovalError(err instanceof Error ? err.message : 'Admin verification failed.');
    } finally {
      setApproving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Protection Banner & Action Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">Admin-Protected Backup & Recovery</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Backups are integrity-hashed and protected. Restoring, modifying, or deleting any backup requires live Administrator password approval
              {securityPolicy.requireAdminApprovalForBackup === false ? ' (policy configurable).' : ' (enforced).'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleUploadBackupFile(f);
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import & Restore JSON</span>
          </button>
          <button
            type="button"
            disabled={creating}
            onClick={handleCreateSnapshot}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            <span>{creating ? 'Creating...' : 'Create Protected Snapshot'}</span>
          </button>
        </div>
      </div>

      {/* Search & Bulk Actions */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search backups by name, description, or creator..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
          />
        </div>

        <div className="flex items-center gap-3">
          {selectedIds.length > 0 && (
            <button
              type="button"
              onClick={() => openApproval({ kind: 'bulkDelete', snapshotIds: selectedIds })}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete Selected ({selectedIds.length})</span>
            </button>
          )}
          <span className="text-xs font-mono tabular-nums text-slate-500">
            {filteredSnapshots.length} snapshot(s)
          </span>
        </div>
      </div>

      {/* Snapshots Table */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
        {filteredSnapshots.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <Database className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-semibold text-slate-700">No backup snapshots stored</p>
            <p className="text-xs text-slate-500">
              Create a protected snapshot to safeguard TDS documents, materials, product components, processes, and settings.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4 w-10">
                    <input
                      type="checkbox"
                      checked={filteredSnapshots.length > 0 && selectedIds.length === filteredSnapshots.length}
                      onChange={() =>
                        setSelectedIds(
                          selectedIds.length === filteredSnapshots.length
                            ? []
                            : filteredSnapshots.map((s) => s.id),
                        )
                      }
                      className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                    />
                  </th>
                  <th className="py-3 px-4">Snapshot</th>
                  <th className="py-3 px-4">Contents</th>
                  <th className="py-3 px-4">Created</th>
                  <th className="py-3 px-4">Protection</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredSnapshots.map((snap) => (
                  <tr key={snap.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-4">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(snap.id)}
                        onChange={() =>
                          setSelectedIds((prev) =>
                            prev.includes(snap.id) ? prev.filter((id) => id !== snap.id) : [...prev, snap.id],
                          )
                        }
                        className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                      />
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-900">{snap.name}</div>
                      <div className="text-[11px] text-slate-500">{snap.description || 'Workspace snapshot'}</div>
                      {snap.checksum && (
                        <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                          SHA-256: {snap.checksum}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 font-mono tabular-nums text-[11px] text-slate-600">
                      <div>{snap.counts?.savedDocuments ?? 0} TDS Docs</div>
                      <div>{snap.counts?.materials ?? 0} Materials</div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-mono tabular-nums text-[11px] text-slate-700">
                        {new Date(snap.timestamp).toLocaleString()}
                      </div>
                      <div className="text-[11px] text-slate-500">By {snap.createdBy}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                        <Lock className="w-3.5 h-3.5" /> Admin Approval
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleExportSnapshot(snap)}
                          title="Export JSON"
                          className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingSnap(snap);
                            setEditName(snap.name);
                            setEditDescription(snap.description || '');
                          }}
                          title="Modify Metadata (Admin Approval Required)"
                          className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded-lg cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openApproval({ kind: 'restore', snapshot: snap })}
                          title="Restore Snapshot (Admin Approval Required)"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 rounded-lg text-[11px] font-semibold cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Restore</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openApproval({ kind: 'delete', snapshot: snap })}
                          title="Delete Backup (Admin Approval Required)"
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Edit Backup Metadata Modal */}
      {editingSnap && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <h3 className="text-sm font-bold">Modify Protected Backup</h3>
              <button type="button" onClick={() => setEditingSnap(null)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <label className="block text-xs font-semibold text-slate-700">
                Snapshot Name
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="mt-1.5 w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
              </label>
              <label className="block text-xs font-semibold text-slate-700">
                Description
                <textarea
                  rows={3}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="mt-1.5 w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingSnap(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 border border-slate-200 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() =>
                    openApproval({
                      kind: 'modify',
                      snapshot: editingSnap,
                      nextName: editName.trim() || editingSnap.name,
                      nextDesc: editDescription.trim(),
                    })
                  }
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                >
                  Continue to Admin Approval
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Admin Password Approval Modal for Protected Backup Operations */}
      {pendingApproval && (
        <div
          className="fixed inset-0 z-[60] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !approving) setPendingApproval(null);
          }}
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-amber-400" />
                <h3 className="text-sm font-bold">Administrator Backup Approval Required</h3>
              </div>
              <button
                type="button"
                disabled={approving}
                onClick={() => setPendingApproval(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmAdminApproval} className="p-6 space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                {pendingApproval.kind === 'restore' && (
                  <>
                    You are about to restore workspace records from <strong>{pendingApproval.snapshot.name}</strong>.
                    Active records will be overwritten.
                  </>
                )}
                {pendingApproval.kind === 'importRestore' && (
                  <>
                    You are about to restore workspace records from uploaded archive{' '}
                    <strong>{pendingApproval.fileName}</strong>.
                  </>
                )}
                {pendingApproval.kind === 'modify' && (
                  <>
                    Confirm modifying protected backup metadata for <strong>{pendingApproval.snapshot.name}</strong>.
                  </>
                )}
                {pendingApproval.kind === 'delete' && (
                  <>
                    Confirm permanently deleting protected backup <strong>{pendingApproval.snapshot.name}</strong>.
                    This cannot be undone.
                  </>
                )}
                {pendingApproval.kind === 'bulkDelete' && (
                  <>
                    Confirm permanently deleting <strong>{pendingApproval.snapshotIds.length}</strong> protected backup
                    snapshot(s). This cannot be undone.
                  </>
                )}
              </p>

              {approvalError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800">
                  {approvalError}
                </div>
              )}

              <label className="block text-xs font-semibold text-slate-700">
                Verify Administrator Password
                <input
                  type="password"
                  required
                  autoFocus
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  placeholder="Enter your Admin password to approve"
                  className="mt-1.5 w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </label>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={approving}
                  onClick={() => setPendingApproval(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={approving}
                  className={`px-4 py-2 text-xs font-semibold text-white rounded-lg cursor-pointer disabled:opacity-50 ${
                    pendingApproval.kind === 'delete' || pendingApproval.kind === 'bulkDelete'
                      ? 'bg-rose-600 hover:bg-rose-700'
                      : 'bg-emerald-700 hover:bg-emerald-800'
                  }`}
                >
                  {approving ? 'Verifying...' : 'Approve & Execute'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
