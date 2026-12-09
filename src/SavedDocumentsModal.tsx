import { useState } from 'react';
import { TdsDocument } from '../../types';
import { FolderOpen, Plus, Copy, Trash2, FileSpreadsheet, X, Clock, Check } from 'lucide-react';
import { exportTdsToExcel } from '../../utils/excelHelper';
import { useAuth } from '../AuthContext';

interface SavedDocumentsModalProps {
  currentDocument: TdsDocument;
  savedDocuments: TdsDocument[];
  onLoadDocument: (doc: TdsDocument) => void;
    onSaveCurrent: () => void;
  onSoftDelete: (doc: TdsDocument) => void;
  onRestore: (doc: TdsDocument) => void;
  onPermanentDelete: (id: string) => void;
  onDuplicateDocument: (doc: TdsDocument) => void;
  onClose: () => void;
}

export function SavedDocumentsModal({
  currentDocument,
  savedDocuments,
  onLoadDocument,
  onSaveCurrent,
  onSoftDelete,
  onRestore,
  onPermanentDelete,
  onDuplicateDocument,
  onClose,
}: SavedDocumentsModalProps) {
  const { isAdmin, hasModulePermission } = useAuth();
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showTrash, setShowTrash] = useState(false);

  const canSaveCurrent = hasModulePermission('tds', 'edit') || hasModulePermission('library', 'create') || hasModulePermission('library', 'edit');
  const canOpenDoc = hasModulePermission('tds', 'view');
  const canDuplicateDoc = hasModulePermission('library', 'create');
  const canExportDoc = hasModulePermission('library', 'export') || hasModulePermission('tds', 'export');
  const canDeleteDoc = hasModulePermission('library', 'delete');
  const canViewTrash = hasModulePermission('trash', 'view');
  const canRestoreDoc = hasModulePermission('trash', 'edit') || hasModulePermission('library', 'edit');

  const activeDocs = savedDocuments.filter(d => !d.isDeleted).sort((a,b) => new Date(b.lastModified).getTime() - new Date(a.lastModified).getTime());
  const trashDocs = savedDocuments.filter(d => d.isDeleted).sort((a,b) => new Date(b.lastModified).getTime() - new Date(a.lastModified).getTime());
  const currentList = showTrash && canViewTrash ? trashDocs : activeDocs;

  const handleDuplicate = (doc: TdsDocument) => {
    onDuplicateDocument(doc);
    setCopiedId(doc.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-xl shadow-2xl border border-neutral-200 w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden text-neutral-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 border-b border-neutral-200 flex items-center justify-between bg-neutral-50">
          <div className="flex items-center gap-2">
            <FolderOpen className="w-5 h-5 text-emerald-700" />
            <div>
              <h3 className="font-bold text-base text-neutral-900">Saved Technical Data Sheets</h3>
              <p className="text-xs text-neutral-500">Manage, load, duplicate, or export your saved TDS files.</p>
            </div>
          </div>
          <button onClick={onClose} className="text-neutral-400 hover:text-neutral-700 p-1">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* List of Documents */}
        <div className="p-4 overflow-y-auto flex-1 divide-y divide-neutral-100">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-semibold text-neutral-600">
              {currentList.length} Saved {currentList.length === 1 ? 'Sheet' : 'Sheets'} {showTrash ? 'in Trash' : ''}
            </span>
            {canSaveCurrent && (
              <button
                type="button"
                onClick={onSaveCurrent}
                className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-xs"
              >
                <Plus className="w-3.5 h-3.5" /> Save Current Active TDS
              </button>
            )}
          </div>

          {currentList.length === 0 ? (
            <div className="py-12 text-center text-neutral-400 text-xs">
              <p className="font-semibold text-neutral-600 mb-1">No saved TDS documents yet.</p>
              <p>Click "Save Current Active TDS" above to keep your current progress safe in your library.</p>
            </div>
          ) : (
            currentList.map((doc, idx) => {
              const isCurrent = doc.id === currentDocument.id;
              const customerField = (doc.metadata || []).find((m) => m.label.includes('CUSTOMER'))?.value || 'General';
              const articleField = (doc.metadata || []).find((m) => m.label.includes('ARTICLE') || m.label.includes('STYLE'))?.value || '';

              return (
                <div
                  key={doc.id ? `${doc.id}-${idx}` : `doc-${idx}`}
                  className={`py-3 px-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg hover:bg-neutral-50 transition-colors ${
                    isCurrent ? 'bg-emerald-50/60 border border-emerald-200' : ''
                  }`}
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-neutral-900 truncate">{doc.title}</span>
                      {isCurrent && (
                        <span className="bg-emerald-100 text-emerald-800 text-[10px] font-bold px-1.5 py-0.5 rounded">
                          Active Now
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-neutral-500 mt-1">
                      <span>Customer: <strong>{customerField}</strong></span>
                      {articleField && <span>• Article: <strong>{articleField}</strong></span>}
                      <span>• {doc.sections.length} Sections</span>
                      <span className="flex items-center gap-1 text-neutral-400">
                        <Clock className="w-3 h-3" />
                        {new Date(doc.lastModified || doc.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    {!showTrash ? (
                      <>
                        {!isCurrent && canOpenDoc && (
                          <button
                            type="button"
                            onClick={() => onLoadDocument(doc)}
                            className="px-2.5 py-1.5 bg-neutral-900 hover:bg-neutral-800 text-white rounded-md text-xs font-semibold"
                          >
                            Open
                          </button>
                        )}
                        {canDuplicateDoc && (
                          <button
                            type="button"
                            onClick={() => handleDuplicate(doc)}
                            className="p-1.5 text-neutral-500 hover:text-emerald-700 hover:bg-emerald-50 rounded-md transition-colors"
                            title="Duplicate"
                          >
                            {copiedId === doc.id ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                          </button>
                        )}
                        {canExportDoc && (
                          <button
                            type="button"
                            onClick={() => exportTdsToExcel(doc)}
                            className="p-1.5 text-neutral-500 hover:text-emerald-700 hover:bg-emerald-50 rounded-md transition-colors"
                            title="Export to Excel"
                          >
                            <FileSpreadsheet className="w-4 h-4" />
                          </button>
                        )}
                        {canDeleteDoc && (
                          <button
                            type="button"
                            onClick={() => onSoftDelete(doc)}
                            className="p-1.5 text-neutral-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors"
                            title="Move to Trash"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </>
                    ) : (
                      <>
                        {canRestoreDoc && (
                          <button
                            type="button"
                            onClick={() => onRestore(doc)}
                            className="px-2.5 py-1.5 bg-emerald-100 hover:bg-emerald-200 text-emerald-800 rounded-md text-xs font-semibold"
                          >
                            Restore
                          </button>
                        )}
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => onPermanentDelete(doc.id)}
                            className="p-1.5 text-rose-500 hover:text-white hover:bg-rose-500 rounded-md transition-colors"
                            title="Delete Forever"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="p-3 bg-neutral-50 border-t border-neutral-200 flex justify-end gap-2">
          {canViewTrash && (
            <button
              type="button"
              onClick={() => setShowTrash(!showTrash)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${showTrash ? 'bg-rose-100 text-rose-700' : 'bg-neutral-100 hover:bg-neutral-200 text-neutral-700'}`}
            >
              {showTrash ? 'View Active' : 'Trash'}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-semibold text-neutral-600 hover:bg-neutral-200 rounded-lg"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
