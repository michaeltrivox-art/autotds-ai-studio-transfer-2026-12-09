import React, { useEffect, useRef, useState } from 'react';
import { TdsDocument, TdsDocumentRevision } from '../../types';
import { FolderOpen, Search, Copy, Trash2, FileSpreadsheet, RotateCcw, Clock, Check, History, X, Layers, FileText, Lock, Database, RefreshCw, Download, Upload, Printer, Sparkles } from 'lucide-react';
import { exportTdsToExcel } from '../../utils/excelHelper';
import { useAuth } from '../AuthContext';
import { addSystemSnapshot, getSavedDocumentHistory, getSystemSnapshots, importSavedDocumentBackup, loadSystemSnapshotsAsync, saveSavedDocuments, saveSystemSnapshots } from '../../utils/storage';
import { approveProtectedBackupAction } from '../../utils/rbacApi';
import { PredictiveSuggestionSearch } from '../PredictiveSuggestionSearch';

interface TdsLibraryViewProps {
  currentDocument: TdsDocument;
  savedDocuments: TdsDocument[];
  onLoadDocument: (doc: TdsDocument) => void;
  onSoftDelete: (doc: TdsDocument) => void;
  onRestore: (doc: TdsDocument) => void;
  onPermanentDelete: (id: string) => void;
  onRestoreRevision: (revisionId: string) => void;
  onDuplicateDocument: (doc: TdsDocument) => void;
  onOpenAiExcelImport?: () => void;
  onPrintDocument?: (doc: TdsDocument) => void;
  initialShowTrash?: boolean;

  // Real-time Backup Data dependencies passed from App context
  materials: any[];
  bodyParts: any[];
  processes: any[];
  customers: any[];
  categories: any[];
  banners: any[];
  settings: any;
  appUsers: any[];
  onUpdateSavedDocuments: (docs: TdsDocument[]) => void;
  onUpdateMaterials: (m: any[]) => void;
  onUpdateBodyParts: (bp: any[]) => void;
  onUpdateProcesses: (p: any[]) => void;
  onUpdateCustomers: (c: any[]) => void;
  onUpdateCategories: (cat: any[]) => void;
  onUpdateBanners: (b: any[]) => void;
  onUpdateSettings: (s: any) => void;
  onUpdateAppUsers: (u: any[]) => void;
}

export function TdsLibraryView({
  currentDocument,
  savedDocuments,
  onLoadDocument,
  onSoftDelete,
  onRestore,
  onPermanentDelete,
  onRestoreRevision,
  onDuplicateDocument,
  onOpenAiExcelImport,
  onPrintDocument,
  initialShowTrash = false,

  materials,
  bodyParts,
  processes,
  customers,
  categories,
  banners,
  settings,
  appUsers,
  onUpdateSavedDocuments,
  onUpdateMaterials,
  onUpdateBodyParts,
  onUpdateProcesses,
  onUpdateCustomers,
  onUpdateCategories,
  onUpdateBanners,
  onUpdateSettings,
  onUpdateAppUsers
}: TdsLibraryViewProps) {
  const { canPermanentDelete, isAdmin, userProfile, canAccessModule, hasModulePermission } = useAuth();
  const [searchTerm, setSearchTerm] = useState('');
  const showTrash = initialShowTrash && canAccessModule('trash');
  const canDuplicateLibraryDoc = hasModulePermission('library', 'create');
  const canDeleteLibraryDoc = hasModulePermission('library', 'delete');
  const canExportLibraryDoc = hasModulePermission('library', 'export');
  const canPrintLibraryDoc = hasModulePermission('library', 'print') || hasModulePermission('tds', 'print');
  const canApproveLibraryDoc = isAdmin || hasModulePermission('library', 'approve');
  const canRestoreTrashDoc = hasModulePermission('trash', 'edit');
  const canRecoverLibraryVersion = hasModulePermission('library', 'edit') || canApproveLibraryDoc;
  const canCreateBackup = isAdmin || hasModulePermission('library', 'create');
  const canImportBackup = isAdmin || hasModulePermission('library', 'create') || hasModulePermission('library', 'edit');

  const [snapshots, setSnapshots] = useState<any[]>(() => getSystemSnapshots());
  const [backupSuccessMsg, setBackupSuccessMsg] = useState<string | null>(null);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [auditLogDoc, setAuditLogDoc] = useState<TdsDocument | null>(null);
  const [documentHistory, setDocumentHistory] = useState<TdsDocumentRevision[]>([]);
  const [pendingBackupApproval, setPendingBackupApproval] = useState<
    | { kind: 'restore'; snapshot: any }
    | { kind: 'delete'; snapshot: any }
    | null
  >(null);
  const [approvalPassword, setApprovalPassword] = useState('');
  const [approvalError, setApprovalError] = useState('');
  const [approvingBackup, setApprovingBackup] = useState(false);
  const backupInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let isMounted = true;
    getSavedDocumentHistory()
      .then((history) => {
        if (isMounted) setDocumentHistory(history);
      })
      .catch((error) => {
        console.error('Could not load TDS record recovery history:', error);
      });
    loadSystemSnapshotsAsync()
      .then((snaps) => {
        if (isMounted) setSnapshots(snaps.length > 0 ? snaps : getSystemSnapshots());
      })
      .catch(() => {
        if (isMounted) setSnapshots(getSystemSnapshots());
      });
    return () => {
      isMounted = false;
    };
  }, [savedDocuments]);

  useEffect(() => {
    const onWorkspaceSync = () => {
      loadSystemSnapshotsAsync()
        .then((snaps) => setSnapshots(snaps.length > 0 ? snaps : getSystemSnapshots()))
        .catch(() => setSnapshots(getSystemSnapshots()));
      getSavedDocumentHistory().then(setDocumentHistory).catch(() => {});
    };
    window.addEventListener('autotds-workspace-synced', onWorkspaceSync);
    return () => window.removeEventListener('autotds-workspace-synced', onWorkspaceSync);
  }, []);

  const activeDocs = savedDocuments.filter(d => !d.isDeleted).sort((a,b) => new Date(b.lastModified).getTime() - new Date(a.lastModified).getTime());
  const trashDocs = savedDocuments.filter(d => d.isDeleted).sort((a,b) => new Date(b.lastModified).getTime() - new Date(a.lastModified).getTime());

  const handleDuplicate = (doc: TdsDocument) => {
    onDuplicateDocument(doc);
    setCopiedId(doc.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleCreateInstantBackup = () => {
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
      appUsers,
    };

    const updatedSnapshots = addSystemSnapshot({
      name: `TDS Library Backup - ${new Date().toLocaleDateString()} ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
      description: `Instant TDS Library Backup created by ${userProfile?.email || 'System User'}`,
      createdBy: userProfile?.email || 'Anonymous User',
      counts,
      data: snapshotData,
    });

    setSnapshots(updatedSnapshots);
    setBackupSuccessMsg('Instant TDS Library Backup created successfully!');
    setTimeout(() => setBackupSuccessMsg(null), 4000);
  };

  const handleRestoreFromSnapshot = (snapshot: any) => {
    if (!isAdmin) {
      alert('Permission Denied: Only Administrators can restore protected backup snapshots.');
      return;
    }
    setApprovalPassword('');
    setApprovalError('');
    setPendingBackupApproval({ kind: 'restore', snapshot });
  };

  const handleDeleteSnapshot = (snapshotId: string) => {
    if (!isAdmin) {
      alert('Permission Denied: Only Administrators are authorized to delete protected backup archives.');
      return;
    }
    const targetSnap = snapshots.find((s) => s.id === snapshotId);
    if (!targetSnap) return;
    setApprovalPassword('');
    setApprovalError('');
    setPendingBackupApproval({ kind: 'delete', snapshot: targetSnap });
  };

  const handleConfirmBackupApproval = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingBackupApproval) return;
    if (!approvalPassword) {
      setApprovalError('Administrator password is required to approve this backup operation.');
      return;
    }
    setApprovingBackup(true);
    setApprovalError('');
    try {
      const snap = pendingBackupApproval.snapshot;
      await approveProtectedBackupAction({
        action: pendingBackupApproval.kind,
        backupId: snap.id,
        backupName: snap.name,
        adminPassword: approvalPassword,
      });

      if (pendingBackupApproval.kind === 'restore') {
        if (snap.data.savedDocuments) {
          const mergedDocs = await saveSavedDocuments(snap.data.savedDocuments, {
            adminPassword: approvalPassword,
          });
          onUpdateSavedDocuments(mergedDocs);
        }
        if (snap.data.materials) onUpdateMaterials(snap.data.materials);
        if (snap.data.bodyParts) onUpdateBodyParts(snap.data.bodyParts);
        if (snap.data.processes) onUpdateProcesses(snap.data.processes);
        if (snap.data.customers) onUpdateCustomers(snap.data.customers);
        if (snap.data.categories) onUpdateCategories(snap.data.categories);
        if (snap.data.banners) onUpdateBanners(snap.data.banners);
        if (snap.data.settings) onUpdateSettings(snap.data.settings);
        if (snap.data.appUsers) onUpdateAppUsers(snap.data.appUsers);
        setBackupSuccessMsg(`Admin approval verified. Protected non-destructive restore completed for "${snap.name}".`);
      } else {
        const filtered = snapshots.filter((s) => s.id !== snap.id);
        saveSystemSnapshots(filtered);
        setSnapshots(filtered);
        setBackupSuccessMsg('Admin approval verified. Protected backup deleted.');
      }
      setTimeout(() => setBackupSuccessMsg(null), 4000);
      setPendingBackupApproval(null);
      setApprovalPassword('');
    } catch (err) {
      setApprovalError(err instanceof Error ? err.message : 'Administrator approval failed.');
    } finally {
      setApprovingBackup(false);
    }
  };

  const handleDownloadTdsBackup = () => {
    const backup = {
      format: 'autotds-library-backup',
      formatVersion: 1,
      exportedAt: new Date().toISOString(),
      savedDocuments,
      history: documentHistory,
    };
    const blobUrl = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }));
    const downloadLink = document.createElement('a');
    downloadLink.href = blobUrl;
    downloadLink.download = `AutoTDS_Library_Backup_${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
    downloadLink.click();
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
  };

  const handleImportTdsBackup = async (file: File) => {
    try {
      const backup: unknown = JSON.parse(await file.text());
      if (
        !backup ||
        typeof backup !== 'object' ||
        !('format' in backup) ||
        backup.format !== 'autotds-library-backup' ||
        !('formatVersion' in backup) ||
        backup.formatVersion !== 1 ||
        !('savedDocuments' in backup) ||
        !('history' in backup)
      ) {
        throw new Error('The selected file is not a supported AutoTDS Library backup.');
      }
      const restoredDocuments = await importSavedDocumentBackup(
        backup.savedDocuments as TdsDocument[],
        backup.history as TdsDocumentRevision[],
      );
      onUpdateSavedDocuments(restoredDocuments);
      setDocumentHistory(await getSavedDocumentHistory());
      setBackupSuccessMsg('TDS backup imported. Existing records were retained and merged by record ID.');
      setTimeout(() => setBackupSuccessMsg(null), 5000);
    } catch (error) {
      console.error('Could not import TDS Library backup:', error);
      alert(error instanceof Error ? error.message : 'The TDS backup could not be imported.');
    } finally {
      if (backupInputRef.current) backupInputRef.current.value = '';
    }
  };

  const filteredDocs = (showTrash ? trashDocs : activeDocs).filter((d) => {
    const term = searchTerm.toLowerCase();
    if (!term) return true;
    const sheetsToCheck = Array.isArray(d.workbookSheets) && d.workbookSheets.length > 0
      ? d.workbookSheets
      : [d];
    const docMatches =
      (d.title || '').toLowerCase().includes(term)
      || (d.sheetName || '').toLowerCase().includes(term)
      || (d.id || '').toLowerCase().includes(term)
      || ((d.metadata || []).find((m) => m.label.includes('CUSTOMER'))?.value || '').toLowerCase().includes(term)
      || ((d.metadata || []).find((m) => m.label.includes('ARTICLE'))?.value || '').toLowerCase().includes(term);
    if (docMatches) return true;
    return sheetsToCheck.some((sub) =>
      (sub.sheetName || '').toLowerCase().includes(term)
      || (sub.title || '').toLowerCase().includes(term)
      || ((sub.metadata || []).find((m) => m.label.includes('CUSTOMER'))?.value || '').toLowerCase().includes(term)
      || ((sub.metadata || []).find((m) => m.label.includes('ARTICLE'))?.value || '').toLowerCase().includes(term),
    );
  });

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-8 space-y-8 animate-in fade-in duration-300">
      {/* Modern Folder-Style Header & Modules / Metric Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Active Archive Folder Card */}
        {!showTrash && <div className="rounded-2xl p-5 border bg-gradient-to-br from-emerald-50 to-white border-emerald-300 shadow-md ring-2 ring-emerald-500/20 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl flex items-center justify-center font-bold bg-emerald-600 text-white shadow-sm">
              <FolderOpen className="w-6 h-6" />
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">Archive Module</span>
              <h3 className="text-base font-bold text-neutral-900">Active Library</h3>
              <p className="text-xs text-neutral-500 font-medium mt-0.5">
                {activeDocs.length} TDS {activeDocs.length === 1 ? 'record' : 'records'} stored
              </p>
            </div>
          </div>
          <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-600 text-white">
            {activeDocs.length}
          </span>
        </div>}

        {/* Trash Bin Folder Card */}
        {showTrash && (
          <div className="rounded-2xl p-5 border bg-gradient-to-br from-amber-50 to-white border-amber-300 shadow-md ring-2 ring-amber-500/20 flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl flex items-center justify-center font-bold bg-amber-600 text-white shadow-sm">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">Recovery Module</span>
                <h3 className="text-base font-bold text-neutral-900">Trash Bin</h3>
                <p className="text-xs text-neutral-500 font-medium mt-0.5">{trashDocs.length} deleted records</p>
              </div>
            </div>
            <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-amber-600 text-white">
              {trashDocs.length}
            </span>
          </div>
        )}

        {/* Quick Search & Filter Module with Smart Predictive Auto-Suggestions */}
        <div className="bg-white rounded-2xl p-5 border border-neutral-200 shadow-xs flex flex-col justify-center space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">Search Filter</span>
            <span className="text-xs font-semibold text-emerald-700">{filteredDocs.length} matching</span>
          </div>
          <PredictiveSuggestionSearch
            value={searchTerm}
            onChange={setSearchTerm}
            placeholder="Search title, customer, article, artwork, material..."
            savedDocuments={savedDocuments}
            currentDocument={currentDocument}
            materials={materials}
            bodyParts={bodyParts}
            processes={processes}
            customers={customers}
            categories={categories}
          />
        </div>
      </div>

      {/* Section Title & Status */}
      <div className="flex items-center justify-between border-b border-neutral-200 pb-4">
        <div>
          <h2 className="text-lg font-extrabold text-neutral-900 flex items-center gap-2">
            {showTrash ? (
              <>
                <Trash2 className="w-5 h-5 text-amber-600" />
                <span>Trash Bin Archive</span>
              </>
            ) : (
              <>
                <Layers className="w-5 h-5 text-emerald-600" />
                <span>Saved Technical Data Sheets</span>
              </>
            )}
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            {showTrash 
              ? 'Items in trash can be restored back to the active library or permanently deleted.' 
              : 'Permanent local and cloud-synced storage of all generated specification sheets.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {backupSuccessMsg && (
            <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-3 py-2 border border-emerald-200 rounded-xl animate-bounce">
              {backupSuccessMsg}
            </span>
          )}

          {canPrintLibraryDoc && (
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-2 bg-white hover:bg-neutral-50 text-neutral-800 border border-neutral-300 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-2xs print:hidden"
              title="Print TDS Library Catalog"
            >
              <Printer className="w-4 h-4 text-neutral-600" />
              <span>Print Catalog</span>
            </button>
          )}

          {!showTrash && onOpenAiExcelImport && (canDuplicateLibraryDoc || hasModulePermission('tds', 'create')) && (
            <button
              type="button"
              onClick={onOpenAiExcelImport}
              className="px-3.5 py-2 bg-violet-700 hover:bg-violet-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-sm"
              title="Upload Multi-Sheet Excel Workbook (.xlsx) via AI Import"
            >
              <Sparkles className="w-4 h-4 text-violet-200 shrink-0" />
              <span>AI Excel Import</span>
            </button>
          )}

          {!showTrash && canCreateBackup && (
            <button
              type="button"
              onClick={handleCreateInstantBackup}
              className="px-4 py-2 bg-neutral-900 hover:bg-neutral-800 text-white rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer shadow-md border border-neutral-800"
            >
              <Database className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Instant Backup</span>
            </button>
          )}
        </div>
      </div>

      {/* Grid of TDS Documents */}
      {filteredDocs.length === 0 ? (
        <div className="bg-white rounded-2xl border border-neutral-200 p-16 text-center text-neutral-400 space-y-3 shadow-xs">
          <div className="w-16 h-16 bg-neutral-100 text-neutral-400 rounded-2xl mx-auto flex items-center justify-center">
            <FileText className="w-8 h-8" />
          </div>
          <div>
            <p className="font-bold text-neutral-800 text-sm">No TDS documents found.</p>
            <p className="text-xs text-neutral-500 mt-1">
              {showTrash ? 'Your trash bin is currently empty.' : 'Any technical data sheet created or edited is automatically saved here.'}
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredDocs.map((docItem, idx) => {
            const isCurrent = docItem.id === currentDocument.id;
            const customer = (docItem.metadata || []).find((m) => m.label.includes('CUSTOMER'))?.value || 'General Customer';
            const article = (docItem.metadata || []).find((m) => m.label.includes('ARTICLE') || m.label.includes('STYLE'))?.value || 'Standard Article';

            return (
              <div
                key={docItem.id ? `${docItem.id}-${idx}` : `doc-${idx}`}
                className={`bg-white rounded-2xl border p-5 shadow-xs flex flex-col justify-between transition-all hover:shadow-lg ${
                  isCurrent ? 'border-emerald-500 ring-2 ring-emerald-500/20 bg-emerald-50/10' : 'border-neutral-200 hover:border-neutral-300'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 bg-emerald-100/80 px-2.5 py-0.5 rounded-md">
                          {docItem.sheetName || 'TDS Sheet'}
                        </span>
                        {Array.isArray(docItem.workbookSheets) && docItem.workbookSheets.length > 1 && (
                          <span className="text-[10px] font-bold uppercase tracking-wider text-sky-800 bg-sky-100/80 px-2 py-0.5 rounded-md">
                            {docItem.workbookSheets.length} Sheets
                          </span>
                        )}
                      </div>
                      <h3 className="font-bold text-sm text-neutral-900 mt-2 line-clamp-1">{docItem.title}</h3>
                    </div>
                    {isCurrent && !showTrash && (
                      <span className="shrink-0 bg-emerald-600 text-white text-[10px] font-extrabold px-2 py-0.5 rounded shadow-xs">
                        Active
                      </span>
                    )}
                  </div>

                  <div className="space-y-1.5 text-xs text-neutral-600 bg-neutral-50/70 p-3 rounded-xl border border-neutral-100">
                    <p className="flex items-center justify-between">
                      <span className="text-neutral-400">Customer:</span> <strong className="text-neutral-900">{customer}</strong>
                    </p>
                    <p className="flex items-center justify-between">
                      <span className="text-neutral-400">Article/Style:</span> <strong className="text-neutral-900">{article}</strong>
                    </p>
                    <p className="flex items-center gap-1.5 text-[11px] text-neutral-400 pt-1 border-t border-neutral-200/60">
                      <Clock className="w-3 h-3 text-neutral-400" />
                      Updated: {new Date(docItem.lastModified || docItem.createdAt).toLocaleString()}
                    </p>
                  </div>
                </div>

                {/* Card Actions */}
                <div className="pt-4 mt-4 border-t border-neutral-100 flex items-center justify-between gap-2">
                  {!showTrash && (
                    canAccessModule('tds') ? (
                      <button
                        type="button"
                        onClick={() => onLoadDocument(docItem)}
                        className="px-3.5 py-1.5 bg-neutral-900 hover:bg-neutral-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" /> Open TDS
                      </button>
                    ) : (
                      <span className="text-[11px] text-neutral-400 italic">View only</span>
                    )
                  )}
                  {showTrash && (
                    canRestoreTrashDoc ? (
                      <button
                        type="button"
                        onClick={() => onRestore(docItem)}
                        className="px-3.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Restore
                      </button>
                    ) : (
                      <span className="text-[11px] text-neutral-400 italic">Restore restricted</span>
                    )
                  )}

                  <div className="flex items-center gap-1">
                    {!showTrash && (
                      <>
                        <button
                          type="button"
                          onClick={() => setAuditLogDoc(docItem)}
                          className="p-2 text-neutral-500 hover:text-blue-700 hover:bg-blue-50 rounded-xl transition-colors cursor-pointer"
                          title="View Edit History / Audit Log"
                        >
                          <History className="w-4 h-4" />
                        </button>
                        {canDuplicateLibraryDoc && (
                          <button
                            type="button"
                            onClick={() => handleDuplicate(docItem)}
                            className="p-2 text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 rounded-xl transition-colors cursor-pointer"
                            title="Duplicate TDS"
                          >
                            {copiedId === docItem.id ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                          </button>
                        )}
                        {canExportLibraryDoc && (
                          <button
                            type="button"
                            onClick={() => exportTdsToExcel(docItem)}
                            className="p-2 text-neutral-500 hover:text-emerald-700 hover:bg-emerald-50 rounded-xl transition-colors cursor-pointer"
                            title="Export to Excel"
                          >
                            <FileSpreadsheet className="w-4 h-4" />
                          </button>
                        )}
                        {canPrintLibraryDoc && (
                          <button
                            type="button"
                            onClick={() => {
                              if (onPrintDocument) {
                                onPrintDocument(docItem);
                              } else {
                                onLoadDocument(docItem);
                                setTimeout(() => window.print(), 350);
                              }
                            }}
                            className="p-2 text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 rounded-xl transition-colors cursor-pointer"
                            title="Print TDS Document"
                          >
                            <Printer className="w-4 h-4 text-neutral-600" />
                          </button>
                        )}
                        {canDeleteLibraryDoc && (
                          <button
                            type="button"
                            onClick={() => onSoftDelete(docItem)}
                            className="p-2 text-neutral-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer"
                            title="Move to Trash"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </>
                    )}
                    {showTrash && (
                      canPermanentDelete ? (
                        <button
                          type="button"
                          onClick={() => onPermanentDelete(docItem.id)}
                          className="px-3 py-1.5 text-rose-600 hover:bg-rose-50 rounded-xl text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer"
                          title="Delete Permanently (Admin Only)"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Delete Forever
                        </button>
                      ) : (
                        <span className="text-[10px] text-neutral-400 flex items-center gap-1 px-2 py-1 bg-neutral-100 rounded-lg">
                          <Lock className="w-3 h-3 text-neutral-400" /> Admin Only
                        </span>
                      )
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}



      {!showTrash && (
        <section className="bg-white rounded-2xl border border-neutral-200 p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-neutral-200 pb-3">
            <div>
              <h3 className="font-extrabold text-sm text-neutral-900">TDS Record History & Recovery</h3>
              <p className="text-[11px] text-neutral-500">Prior versions are archived before updates or deletion. Export backups regularly; browser/device storage can still be cleared.</p>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] bg-neutral-100 text-neutral-700 font-bold px-2 py-0.5 rounded-md uppercase tracking-wider">
                {documentHistory.length} versions
              </span>
              {canExportLibraryDoc && (
                <button
                  type="button"
                  onClick={handleDownloadTdsBackup}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-neutral-900 hover:bg-neutral-800 text-white rounded-lg text-[11px] font-bold"
                >
                  <Download className="w-3.5 h-3.5" /> Export Backup
                </button>
              )}
              {canImportBackup && (
                <>
                  <input
                    ref={backupInputRef}
                    type="file"
                    accept="application/json,.json"
                    className="hidden"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file) void handleImportTdsBackup(file);
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => backupInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-neutral-50 text-neutral-800 border border-neutral-200 rounded-lg text-[11px] font-bold"
                  >
                    <Upload className="w-3.5 h-3.5" /> Import Backup
                  </button>
                </>
              )}
            </div>
          </div>
          {documentHistory.length === 0 ? (
            <p className="text-xs text-neutral-400 italic text-center py-4">Saved record changes will appear here as recoverable versions.</p>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {[...documentHistory]
                .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp))
                .map((revision) => (
                  <div key={revision.id} className="flex items-center justify-between gap-3 rounded-xl border border-neutral-100 bg-neutral-50 px-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-neutral-900">{revision.document.title || revision.documentId}</p>
                      <p className="text-[10px] text-neutral-500">
                        {revision.action} · {new Date(revision.timestamp).toLocaleString()}
                      </p>
                    </div>
                    {canRecoverLibraryVersion ? (
                      <button
                        type="button"
                        onClick={() => onRestoreRevision(revision.id)}
                        className="shrink-0 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-[11px] font-bold transition-colors"
                      >
                        Recover Version
                      </button>
                    ) : (
                      <span className="shrink-0 text-[10px] text-neutral-400 italic">Recovery restricted</span>
                    )}
                  </div>
                ))}
            </div>
          )}
        </section>
      )}

      {/* Audit Log Modal */}
      {auditLogDoc && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h3 className="font-bold text-base text-neutral-900">TDS Audit Log & History</h3>
                <p className="text-xs text-neutral-500 font-mono mt-0.5">Record ID: {auditLogDoc.id}</p>
              </div>
              <button
                type="button"
                onClick={() => setAuditLogDoc(null)}
                className="p-1.5 text-neutral-400 hover:text-neutral-700 rounded-lg hover:bg-neutral-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
              <div className="text-xs font-medium text-neutral-700 bg-neutral-50 p-3 rounded-xl border border-neutral-200">
                <p><strong>Title:</strong> {auditLogDoc.title}</p>
                <p className="mt-1"><strong>Created At:</strong> {auditLogDoc.createdAt ? new Date(auditLogDoc.createdAt).toLocaleString() : 'N/A'}</p>
                <p className="mt-1"><strong>Last Modified:</strong> {auditLogDoc.lastModified ? new Date(auditLogDoc.lastModified).toLocaleString() : 'N/A'}</p>
              </div>

              <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-500 pt-2">Edit History Events</h4>
              {(!auditLogDoc.auditLog || auditLogDoc.auditLog.length === 0) ? (
                <p className="text-xs text-neutral-400 italic py-4 text-center">No audit log entries recorded yet for this record.</p>
              ) : (
                <div className="space-y-2">
                  {auditLogDoc.auditLog.map((log, index) => (
                    <div key={index} className="bg-neutral-50 border border-neutral-200 rounded-xl p-3 text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-emerald-700">{log.action}</span>
                        <span className="text-[10px] text-neutral-400 font-mono">{new Date(log.timestamp).toLocaleString()}</span>
                      </div>
                      {log.details && <p className="text-neutral-600">{log.details}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-3 border-t flex justify-end">
              <button
                type="button"
                onClick={() => setAuditLogDoc(null)}
                className="px-4 py-2 bg-neutral-900 hover:bg-neutral-800 text-white rounded-xl text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Admin Backup Approval Modal */}
      {pendingBackupApproval && (
        <div
          className="fixed inset-0 z-[60] bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !approvingBackup) setPendingBackupApproval(null);
          }}
        >
          <div className="bg-white rounded-2xl max-w-md w-full overflow-hidden shadow-2xl border border-neutral-200">
            <div className="px-5 py-4 bg-neutral-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-amber-400" />
                <h3 className="text-sm font-bold">Admin Backup Approval Required</h3>
              </div>
              <button
                type="button"
                disabled={approvingBackup}
                onClick={() => setPendingBackupApproval(null)}
                className="p-1 text-neutral-400 hover:text-white rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmBackupApproval} className="p-5 space-y-4">
              <p className="text-xs text-neutral-600 leading-relaxed">
                {pendingBackupApproval.kind === 'restore'
                  ? `Enter Administrator password to restore library data from "${pendingBackupApproval.snapshot.name}". Active records will be replaced.`
                  : `Enter Administrator password to permanently delete protected backup "${pendingBackupApproval.snapshot.name}".`}
              </p>
              {approvalError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800">
                  {approvalError}
                </div>
              )}
              <label className="block text-xs font-semibold text-neutral-700">
                Administrator Password
                <input
                  type="password"
                  required
                  autoFocus
                  value={approvalPassword}
                  onChange={(e) => setApprovalPassword(e.target.value)}
                  placeholder="Verify Admin password"
                  className="mt-1.5 w-full px-3 py-2 text-xs border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </label>
              <div className="flex justify-end gap-2 pt-2 border-t border-neutral-100">
                <button
                  type="button"
                  disabled={approvingBackup}
                  onClick={() => setPendingBackupApproval(null)}
                  className="px-4 py-2 text-xs font-semibold text-neutral-700 border border-neutral-200 rounded-lg hover:bg-neutral-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={approvingBackup}
                  className={`px-4 py-2 text-xs font-bold text-white rounded-lg cursor-pointer disabled:opacity-50 ${
                    pendingBackupApproval.kind === 'delete'
                      ? 'bg-rose-600 hover:bg-rose-700'
                      : 'bg-emerald-700 hover:bg-emerald-800'
                  }`}
                >
                  {approvingBackup ? 'Verifying...' : 'Approve & Continue'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
