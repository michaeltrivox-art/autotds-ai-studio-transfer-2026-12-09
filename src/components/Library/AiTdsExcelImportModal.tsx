import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileSpreadsheet,
  Image as ImageIcon,
  Layers,
  Loader2,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { SystemSnapshot, TdsDocument, TdsDocumentRevision } from '../../types';
import {
  analyzeExcelWorkbookToTdsDrafts,
  buildConsolidatedWorkbookTdsDocument,
  generateUniqueTdsCopyTitle,
  ImportReviewItem,
  ParseProgress,
  revalidateImportReviewItems,
} from '../../utils/aiTdsExcelImporter';
import {
  findGlobalTdsNameConflictSync,
  findTrashBinTdsNameConflictSync,
} from '../../utils/storage';

interface AiTdsExcelImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  savedDocuments: TdsDocument[];
  revisions: TdsDocumentRevision[];
  snapshots: SystemSnapshot[];
  themeColor: string;
  onApproveAndSave: (documents: TdsDocument[]) => Promise<void>;
}

const PAGE_SIZE = 40;

export function AiTdsExcelImportModal({
  isOpen,
  onClose,
  savedDocuments,
  revisions,
  snapshots,
  themeColor,
  onApproveAndSave,
}: AiTdsExcelImportModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageUploadRef = useRef<HTMLInputElement>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState<ParseProgress | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [workbookTitle, setWorkbookTitle] = useState('');
  const [rootRecordId, setRootRecordId] = useState('');
  const [items, setItems] = useState<ImportReviewItem[]>([]);
  const [filterMode, setFilterMode] = useState<'all' | 'ready' | 'conflicts' | 'images'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [previewKey, setPreviewKey] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const conflictSources = { savedDocuments, revisions, snapshots };

  const activeNameConflict = useMemo(() => {
    const trimmed = workbookTitle.trim();
    if (!trimmed) {
      return { source: 'Validation', existingTitle: '' };
    }
    return findGlobalTdsNameConflictSync(trimmed, rootRecordId || '__new_import__', conflictSources);
  }, [workbookTitle, rootRecordId, savedDocuments, revisions, snapshots]);

  const trashNameConflict = useMemo(() => {
    const trimmed = workbookTitle.trim();
    if (!trimmed) return null;
    return findTrashBinTdsNameConflictSync(trimmed, rootRecordId || '__new_import__', savedDocuments);
  }, [workbookTitle, rootRecordId, savedDocuments]);

  const stats = useMemo(() => {
    let ready = 0;
    let issues = 0;
    let withImages = 0;
    let selectedReady = 0;
    for (const item of items) {
      const hasIssue = Boolean(item.validationError);
      if (hasIssue) issues += 1;
      else ready += 1;
      if ((item.document.images || []).length > 0) withImages += 1;
      if (item.selected && !hasIssue) selectedReady += 1;
    }
    return { total: items.length, ready, issues, withImages, selectedReady };
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      const hasIssue = Boolean(item.validationError);
      if (filterMode === 'ready' && hasIssue) return false;
      if (filterMode === 'conflicts' && !hasIssue) return false;
      if (filterMode === 'images' && (item.document.images || []).length === 0) return false;
      if (!q) return true;
      return (
        item.sheetName.toLowerCase().includes(q)
        || item.document.title.toLowerCase().includes(q)
        || (item.document.customer || '').toLowerCase().includes(q)
        || (item.document.articleCode || '').toLowerCase().includes(q)
      );
    });
  }, [items, filterMode, searchQuery]);

  if (!isOpen) return null;

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filteredItems.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const previewItem = items.find((i) => i.localKey === previewKey) || null;

  const runAnalysis = async (file: File) => {
    setSelectedFile(file);
    setParsing(true);
    setParseError(null);
    setSaveError(null);
    setItems([]);
    setWorkbookTitle('');
    setRootRecordId('');
    setPreviewKey(null);
    setPage(1);

    try {
      const result = await analyzeExcelWorkbookToTdsDrafts(file, {
        themeColor,
        savedDocuments,
        revisions,
        snapshots,
        onProgress: setProgress,
      });
      setWorkbookTitle(result.workbookTitle);
      setRootRecordId(result.rootRecordId);
      setItems(result.items);
      if (result.items.length > 0) {
        setPreviewKey(result.items[0].localKey);
      }
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Failed to parse uploaded Excel file.');
    } finally {
      setParsing(false);
      setProgress(null);
    }
  };

  const handleSheetTabRename = (localKey: string, nextSheetName: string) => {
    setSaveError(null);
    const updated = items.map((item) =>
      item.localKey === localKey
        ? {
            ...item,
            sheetName: nextSheetName,
            document: {
              ...item.document,
              sheetName: nextSheetName,
            },
          }
        : item,
    );
    setItems(revalidateImportReviewItems(updated, conflictSources));
  };

  const handleMakeWorkbookNameUnique = () => {
    setSaveError(null);
    const uniqueName = generateUniqueTdsCopyTitle(workbookTitle || 'Imported_TDS', conflictSources);
    setWorkbookTitle(uniqueName);
  };

  const handleToggleItem = (localKey: string) => {
    setItems((prev) =>
      prev.map((item) => (item.localKey === localKey ? { ...item, selected: !item.selected } : item)),
    );
  };

  const handleSelectAllFiltered = (checked: boolean) => {
    const visibleSet = new Set(filteredItems.map((i) => i.localKey));
    setItems((prev) =>
      prev.map((item) => {
        if (!visibleSet.has(item.localKey)) return item;
        const canSelect = !item.validationError;
        return { ...item, selected: checked ? canSelect : false };
      }),
    );
  };

  const handleAttachExtraImage = async (file: File) => {
    if (!previewItem) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (!dataUrl) return;
      const newImage = {
        id: `img-manual-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        url: dataUrl,
        name: file.name,
        height: 220,
      };
      setItems((prev) =>
        revalidateImportReviewItems(
          prev.map((item) => {
            if (item.localKey !== previewItem.localKey) return item;
            const nextImages = [...(item.document.images || []), newImage];
            return {
              ...item,
              selected: true,
              document: {
                ...item.document,
                images: nextImages,
                artworkUrl: item.document.artworkUrl || newImage.url,
                artworkName: item.document.artworkName || newImage.name,
              },
            };
          }),
          conflictSources,
        ),
      );
    };
    reader.readAsDataURL(file);
  };

  const handleRemovePreviewImage = (imageId: string) => {
    if (!previewItem) return;
    setItems((prev) =>
      revalidateImportReviewItems(
        prev.map((item) => {
          if (item.localKey !== previewItem.localKey) return item;
          const nextImages = (item.document.images || []).filter((img) => img.id !== imageId);
          return {
            ...item,
            document: {
              ...item.document,
              images: nextImages,
              artworkUrl: nextImages[0]?.url || null,
              artworkName: nextImages[0]?.name || '',
            },
          };
        }),
        conflictSources,
      ),
    );
  };

  const canApproveConsolidated = Boolean(
    workbookTitle.trim()
    && !activeNameConflict
    && stats.selectedReady > 0
    && !parsing
    && !saving,
  );

  const handleApproveImport = async () => {
    const trimmedTitle = workbookTitle.trim();
    if (!trimmedTitle) {
      setSaveError('TDS / File Name is mandatory.');
      return;
    }
    if (activeNameConflict) {
      setSaveError(`Duplicate TDS / File Name "${trimmedTitle}" already exists in Active TDS Library.`);
      return;
    }
    if (stats.selectedReady === 0) {
      setSaveError('Include at least one worksheet with mapped content or artwork to import.');
      return;
    }

    setSaving(true);
    setSaveError(null);
    try {
      const consolidatedDoc = buildConsolidatedWorkbookTdsDocument({
        rootId: rootRecordId || `tds-imp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        workbookTitle: trimmedTitle,
        items,
        themeColor,
      });
      await onApproveAndSave([consolidatedDoc]);
      onClose();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save consolidated TDS document.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-300">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-extrabold tracking-tight">
                Multi-Sheet Excel TDS Importer & Approval Queue
              </h2>
              <p className="text-[11px] text-slate-300">
                Upload a .xlsx workbook to combine all sheets in exact order into 1 complete TDS Record with 1 ID, 1 TDS Name, and 1 combined PDF.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={parsing || saving}
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-white/10 cursor-pointer disabled:opacity-40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Upload Bar & Status */}
        <div className="px-6 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void runAnalysis(file);
                if (fileInputRef.current) fileInputRef.current.value = '';
              }}
            />
            <button
              type="button"
              disabled={parsing || saving}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50"
            >
              <Upload className="w-4 h-4" />
              <span>{selectedFile ? 'Choose Another .xlsx File' : 'Select Multi-Sheet .xlsx Workbook'}</span>
            </button>
            {selectedFile && (
              <div className="text-xs text-slate-700 font-medium flex items-center gap-1.5">
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                <span className="font-bold">{selectedFile.name}</span>
                <span className="text-slate-400">({Math.round(selectedFile.size / 1024)} KB)</span>
              </div>
            )}
          </div>

        </div>

        {/* Consolidated TDS Name & Single Record ID Bar */}
        {!parsing && items.length > 0 && (
          <div className="px-6 py-3 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="flex-1 min-w-[280px] flex flex-wrap items-center gap-2.5">
              <label className="text-[11px] font-extrabold uppercase tracking-wide text-slate-600 shrink-0">
                TDS / File Name (1 Workbook = 1 TDS):
              </label>
              <input
                type="text"
                value={workbookTitle}
                onChange={(e) => {
                  setSaveError(null);
                  setWorkbookTitle(e.target.value);
                }}
                placeholder="Enter unique TDS / File Name..."
                className={`flex-1 min-w-[220px] px-3 py-1.5 text-xs font-bold rounded-lg border ${
                  !workbookTitle.trim() || activeNameConflict
                    ? 'border-rose-300 bg-rose-50/60 text-rose-900'
                    : trashNameConflict
                      ? 'border-amber-300 bg-amber-50/50 text-amber-950'
                      : 'border-slate-300 bg-white text-slate-900'
                } focus:outline-none focus:ring-2 focus:ring-emerald-600`}
              />
              {activeNameConflict && (
                <button
                  type="button"
                  onClick={handleMakeWorkbookNameUnique}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-[11px] font-bold cursor-pointer shrink-0"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>Make Unique Name</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-mono">
                ID: {rootRecordId}
              </span>
              {!workbookTitle.trim() ? (
                <span className="px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-bold">
                  TDS Name Required
                </span>
              ) : activeNameConflict ? (
                <span className="px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-bold">
                  Exists in {activeNameConflict.source}
                </span>
              ) : trashNameConflict ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 font-bold">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                  A file with this name exists in Trash Bin.
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Unique Active Name · {stats.selectedReady} Sheet{stats.selectedReady === 1 ? '' : 's'}
                </span>
              )}
            </div>
          </div>
        )}

        {/* Import progress and errors */}
        {parsing && progress && (
          <div className="px-6 py-8 text-center space-y-3 bg-white flex-1 flex flex-col items-center justify-center">
            <Loader2 className="w-8 h-8 text-emerald-600 animate-spin" />
            <div className="space-y-1">
              <p className="text-sm font-bold text-slate-900">{progress.message}</p>
              <p className="text-xs text-slate-500">
                {progress.current} / {progress.total} ({Math.round((progress.current / Math.max(1, progress.total)) * 100)}%)
              </p>
            </div>
            <div className="w-full max-w-md h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-600 transition-all duration-200"
                style={{ width: `${Math.round((progress.current / Math.max(1, progress.total)) * 100)}%` }}
              />
            </div>
          </div>
        )}

        {parseError && (
          <div className="m-6 p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{parseError}</span>
          </div>
        )}

        {saveError && (
          <div className="mx-6 mt-3 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{saveError}</span>
          </div>
        )}

        {/* Main Workspace: Left Sheet List + Right Inspector */}
        {!parsing && items.length === 0 && !parseError && (
          <div className="flex-1 p-12 text-center flex flex-col items-center justify-center space-y-3 text-slate-500">
            <div className="w-16 h-16 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400">
              <FileSpreadsheet className="w-8 h-8" />
            </div>
            <p className="text-sm font-bold text-slate-800">Upload a Multi-Sheet TDS Workbook (.xlsx)</p>
            <p className="text-xs max-w-md leading-relaxed">
              All sheets in your uploaded Excel workbook are preserved in exact order as sections/pages inside 1 single TDS record with 1 unique Record ID and 1 combined PDF export.
            </p>
          </div>
        )}

        {!parsing && items.length > 0 && (
          <div className="flex-1 min-h-0 flex flex-col lg:flex-row divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
            {/* Left Queue Pane */}
            <div className="flex-1 min-w-0 flex flex-col min-h-0">
              {/* Filter & Bulk Tools */}
              <div className="p-3 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => { setFilterMode('all'); setPage(1); }}
                    className={`px-2.5 py-1 rounded-lg cursor-pointer ${filterMode === 'all' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'}`}
                  >
                    All ({stats.total})
                  </button>
                  <button
                    type="button"
                    onClick={() => { setFilterMode('ready'); setPage(1); }}
                    className={`px-2.5 py-1 rounded-lg cursor-pointer ${filterMode === 'ready' ? 'bg-emerald-700 text-white' : 'bg-emerald-50 text-emerald-800'}`}
                  >
                    Ready ({stats.ready})
                  </button>
                  {stats.issues > 0 && (
                    <button
                      type="button"
                      onClick={() => { setFilterMode('conflicts'); setPage(1); }}
                      className={`px-2.5 py-1 rounded-lg cursor-pointer ${filterMode === 'conflicts' ? 'bg-amber-700 text-white' : 'bg-amber-50 text-amber-800'}`}
                    >
                      Empty ({stats.issues})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => { setFilterMode('images'); setPage(1); }}
                    className={`px-2.5 py-1 rounded-lg cursor-pointer ${filterMode === 'images' ? 'bg-sky-700 text-white' : 'bg-sky-50 text-sky-800'}`}
                  >
                    With Images ({stats.withImages})
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }}
                    placeholder="Filter sheets or tabs..."
                    className="px-2.5 py-1 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>

              {/* Select All Row */}
              <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-[11px] text-slate-600">
                <label className="flex items-center gap-2 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={
                      filteredItems.length > 0
                      && filteredItems.filter((i) => !i.validationError).length > 0
                      && filteredItems
                        .filter((i) => !i.validationError)
                        .every((i) => i.selected)
                    }
                    onChange={(e) => handleSelectAllFiltered(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600"
                  />
                  <span>Include all mapped sheets in this TDS</span>
                </label>
                <span>
                  Page {safePage} of {totalPages}
                </span>
              </div>

              {/* Scrollable Sheet Table */}
              <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
                {pageItems.map((item) => {
                  const hasError = Boolean(item.validationError);
                  const isPreview = item.localKey === previewKey;
                  const totalRows = (item.document.sections || []).reduce(
                    (acc, s) => acc + (s.rows?.length || 0),
                    0,
                  );

                  return (
                    <div
                      key={item.localKey}
                      className={`p-3 flex items-start gap-3 transition-colors ${
                        isPreview ? 'bg-emerald-50/60' : 'hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        disabled={hasError}
                        checked={item.selected && !hasError}
                        onChange={() => handleToggleItem(item.localKey)}
                        className="mt-2 rounded border-slate-300 text-emerald-600 disabled:opacity-40"
                      />

                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                            Page / Sheet #{item.sheetIndex + 1}
                          </span>
                          <span className="text-[10px] font-semibold text-slate-500">
                            {item.document.sections.length} sections · {totalRows} rows
                          </span>
                          {(item.document.images || []).length > 0 && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-sky-700 bg-sky-50 px-1.5 py-0.5 rounded">
                              <ImageIcon className="w-3 h-3" /> {item.document.images!.length}
                            </span>
                          )}
                          {!hasError && item.selected && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                              <CheckCircle2 className="w-3 h-3" /> Included in TDS
                            </span>
                          )}
                          {item.validationError && (
                            <span className="text-[10px] font-bold text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded">
                              {item.validationError}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <label className="text-[10px] font-bold uppercase text-slate-400 shrink-0">
                            Sheet Tab:
                          </label>
                          <input
                            type="text"
                            value={item.sheetName}
                            onChange={(e) => handleSheetTabRename(item.localKey, e.target.value)}
                            placeholder="Enter sheet / page tab name..."
                            className={`flex-1 min-w-0 px-2.5 py-1 text-xs font-bold rounded-lg border ${
                              hasError
                                ? 'border-amber-300 bg-amber-50/40 text-amber-900'
                                : 'border-slate-200 bg-white text-slate-900'
                            } focus:outline-none focus:ring-2 focus:ring-emerald-600`}
                          />
                          <button
                            type="button"
                            onClick={() => setPreviewKey(item.localKey)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg text-[11px] font-semibold text-slate-700 cursor-pointer shrink-0"
                          >
                            <Eye className="w-3.5 h-3.5" /> Review
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="px-4 py-2 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-200 bg-white rounded-lg disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" /> Prev
                  </button>
                  <span className="text-slate-600 font-medium">
                    Showing {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filteredItems.length)} of {filteredItems.length}
                  </span>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-200 bg-white rounded-lg disabled:opacity-40 cursor-pointer"
                  >
                    Next <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            {/* Right Mapped TDS Preview Drawer */}
            <div className="w-full lg:w-[400px] bg-slate-50/70 flex flex-col min-h-0 overflow-y-auto p-4 space-y-4">
              {!previewItem ? (
                <div className="text-xs text-slate-400 text-center my-auto">
                  Click "Review" on any sheet to inspect its mapped TDS metadata, sections, and images.
                </div>
              ) : (
                <>
                  <div className="border-b border-slate-200 pb-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                      Mapped Sheet Preview ({previewItem.mappingMode})
                    </span>
                    <h3 className="text-sm font-extrabold text-slate-900 mt-0.5 break-words">
                      {workbookTitle || '(Untitled TDS)'} — {previewItem.sheetName}
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Sheet #{previewItem.sheetIndex + 1} of Consolidated Record <span className="font-mono">{rootRecordId}</span>
                    </p>
                  </div>

                  {/* Metadata Preview */}
                  <div className="bg-white rounded-xl border border-slate-200 p-3 space-y-1.5">
                    <p className="text-[10px] font-bold uppercase text-slate-400">Header Metadata</p>
                    <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                      {(previewItem.document.metadata || []).map((m) => (
                        <div key={m.id} className="bg-slate-50 px-2 py-1 rounded border border-slate-100">
                          <span className="text-[9px] font-bold text-slate-400 block">{m.label}</span>
                          <span className="font-semibold text-slate-800 truncate block">{m.value || '—'}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Extracted Images + Manual Attachment */}
                  <div className="bg-white rounded-xl border border-slate-200 p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase text-slate-400">
                        Images / Files ({(previewItem.document.images || []).length})
                      </span>
                      <input
                        ref={imageUploadRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const imgFile = e.target.files?.[0];
                          if (imgFile) void handleAttachExtraImage(imgFile);
                          if (imageUploadRef.current) imageUploadRef.current.value = '';
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => imageUploadRef.current?.click()}
                        className="text-[11px] font-bold text-emerald-700 hover:underline cursor-pointer"
                      >
                        + Add Image
                      </button>
                    </div>
                    {(previewItem.document.images || []).length === 0 ? (
                      <p className="text-[11px] text-slate-400 italic">No embedded artwork detected in this worksheet (optional).</p>
                    ) : (
                      <div className="grid grid-cols-2 gap-2">
                        {(previewItem.document.images || []).map((img) => (
                          <div key={img.id} className="relative group rounded-lg overflow-hidden border border-slate-200 bg-white">
                            <img src={img.url} alt={img.name || 'Artwork'} className="w-full h-24 object-contain" />
                            <button
                              type="button"
                              onClick={() => handleRemovePreviewImage(img.id)}
                              className="absolute top-1 right-1 p-1 bg-rose-600 text-white rounded opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                              title="Remove image"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Mapped Sections Summary */}
                  <div className="space-y-2">
                    <p className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1">
                      <Layers className="w-3 h-3" /> Mapped Sections ({previewItem.document.sections.length})
                    </p>
                    {previewItem.document.sections.length === 0 ? (
                      <p className="text-[11px] text-slate-400 italic">No table sections mapped.</p>
                    ) : (
                      previewItem.document.sections.map((sec) => (
                        <div key={sec.id} className="bg-white rounded-xl border border-slate-200 p-2.5 space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-extrabold text-emerald-800">{sec.title}</span>
                            <span className="text-[10px] text-slate-500">{sec.rows.length} rows</span>
                          </div>
                          <div className="text-[10px] text-slate-600 space-y-1 max-h-28 overflow-y-auto">
                            {sec.rows.slice(0, 6).map((row) => (
                              <div key={row.id} className="truncate bg-slate-50 px-2 py-0.5 rounded">
                                {row.isGroupHeader
                                  ? `[Category] ${row.groupTitle}`
                                  : sec.columns.map((c) => row[c.key]).filter(Boolean).join(' · ') || '—'}
                              </div>
                            ))}
                            {sec.rows.length > 6 && (
                              <div className="text-[10px] text-slate-400 italic">+{sec.rows.length - 6} more row(s)</div>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* Footer Approval Action */}
        <div className="px-6 py-4 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-slate-600">
            {items.length > 0 && (
              <span>
                Consolidating <strong>{stats.selectedReady}</strong> sheet(s) into <strong>1 TDS Record</strong>
                {activeNameConflict && (
                  <span className="text-rose-700 font-semibold ml-2">
                    · Rename required (matches Active Library)
                  </span>
                )}
                {!activeNameConflict && trashNameConflict && (
                  <span className="text-amber-700 font-semibold ml-2">
                    · A file with this name exists in Trash Bin (save allowed)
                  </span>
                )}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-700 border border-slate-200 rounded-xl hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!canApproveConsolidated}
              onClick={handleApproveImport}
              className="inline-flex items-center gap-1.5 px-5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold shadow-sm cursor-pointer disabled:opacity-40"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              <span>
                {saving
                  ? 'Saving to Library...'
                  : `Approve & Save 1 TDS (${stats.selectedReady} Sheet${stats.selectedReady === 1 ? '' : 's'})`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
