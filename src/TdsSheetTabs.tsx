import React, { useState, useRef, useEffect } from 'react';
import { TdsDocument } from '../../types';
import {
  Plus,
  Copy,
  Trash2,
  Edit2,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  Check,
  X,
  Layers,
  Download,
} from 'lucide-react';

interface TdsSheetTabsProps {
  sheets: TdsDocument[];
  activeSheetIndex: number;
  onSelectSheet: (id: string) => void;
  onAddSheet: () => void;
  onDuplicateSheet: (id: string) => void;
  onDeleteSheet: (id: string) => void;
  onRenameSheet: (id: string, newName: string) => void;
  onMoveSheet: (id: string, direction: 'left' | 'right') => void;
  onExportSheetPdf?: (id: string, name: string) => void;
  canCreate?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  canExport?: boolean;
}

export function TdsSheetTabs({
  sheets,
  activeSheetIndex,
  onSelectSheet,
  onAddSheet,
  onDuplicateSheet,
  onDeleteSheet,
  onRenameSheet,
  onMoveSheet,
  onExportSheetPdf,
  canCreate = true,
  canEdit = true,
  canDelete = true,
  canExport = true,
}: TdsSheetTabsProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editingId !== null && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editingId]);

  const handleStartRename = (id: string, name: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setEditingId(id);
    setEditingName(name);
  };

  const handleSaveRename = (id: string) => {
    const trimmed = editingName.trim();
    if (trimmed) {
      onRenameSheet(id, trimmed);
    }
    setEditingId(null);
  };

  return (
    <div className="w-full max-w-5xl bg-neutral-200/90 border border-neutral-300 rounded-t-lg p-1.5 flex items-center justify-between gap-2 print:hidden select-none">
      {/* Tabs List */}
      <div className="flex items-center gap-1 overflow-x-auto py-0.5 max-w-3xl">
        <div className="flex items-center gap-1.5 text-[11px] font-bold text-neutral-500 uppercase px-2 shrink-0">
          <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
          <span>Sheets:</span>
        </div>

        {sheets.map((sheet, idx) => {
          const isActive = sheet.id === sheets[activeSheetIndex]?.id;
          const isEditing = editingId === sheet.id;
          const name = sheet.sheetName || `Formate ${idx + 1}`;

          return (
            <div
              key={sheet.id}
              onClick={() => !isEditing && onSelectSheet(sheet.id)}
              className={`group relative flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition-all cursor-pointer shrink-0 border ${
                isActive
                  ? 'bg-white text-emerald-900 border-neutral-300 shadow-xs border-b-2 border-b-emerald-600'
                  : 'bg-neutral-100/80 hover:bg-white/80 text-neutral-700 border-transparent hover:border-neutral-300'
              }`}
            >
              {isEditing ? (
                <div
                  className="flex items-center gap-1"
                  onClick={(e) => e.stopPropagation()}
                >
                  <input
                    ref={inputRef}
                    type="text"
                    value={editingName}
                    onChange={(e) => setEditingName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleSaveRename(sheet.id);
                      }
                      if (e.key === 'Escape') setEditingId(null);
                    }}
                    className="w-48 max-w-[45vw] px-1 py-0.5 border border-emerald-600 rounded bg-white text-xs font-bold text-neutral-900 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleSaveRename(sheet.id)}
                    className="p-0.5 text-emerald-700 hover:bg-emerald-100 rounded"
                    title="Save name"
                  >
                    <Check className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingId(null)}
                    className="p-0.5 text-neutral-400 hover:text-neutral-700 rounded"
                    title="Cancel"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ) : (
                <>
                  <span
                    onDoubleClick={(e) => {
                      if (canEdit) handleStartRename(sheet.id, name, e);
                    }}
                    className="truncate max-w-[130px]"
                    title={name}
                  >
                    {name}
                  </span>

                  {/* Actions for this sheet */}
                  <div
                    className={`flex items-center gap-0.5 ${
                      isActive ? 'opacity-90' : 'opacity-0 group-hover:opacity-90'
                    } transition-opacity`}
                  >
                    {/* Move Left */}
                    {canEdit && idx > 0 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onMoveSheet(sheet.id, 'left');
                        }}
                        className="p-0.5 hover:bg-neutral-200 text-neutral-500 hover:text-neutral-800 rounded"
                        title="Move sheet left"
                      >
                        <ChevronLeft className="w-3 h-3" />
                      </button>
                    )}

                    {/* Move Right */}
                    {canEdit && idx < sheets.length - 1 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onMoveSheet(sheet.id, 'right');
                        }}
                        className="p-0.5 hover:bg-neutral-200 text-neutral-500 hover:text-neutral-800 rounded"
                        title="Move sheet right"
                      >
                        <ChevronRight className="w-3 h-3" />
                      </button>
                    )}

                    {/* Rename */}
                    {canEdit && (
                      <button
                        type="button"
                        onClick={(e) => handleStartRename(sheet.id, name, e)}
                        className="p-0.5 hover:bg-neutral-200 text-neutral-400 hover:text-emerald-700 rounded"
                        title="Rename sheet"
                      >
                        <Edit2 className="w-2.5 h-2.5" />
                      </button>
                    )}

                    {/* Export Sheet PDF */}
                    {canExport && onExportSheetPdf && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onExportSheetPdf(sheet.id, name);
                        }}
                        className="p-0.5 hover:bg-neutral-200 text-neutral-400 hover:text-emerald-700 rounded"
                        title="Export this sheet as separate PDF"
                      >
                        <Download className="w-2.5 h-2.5" />
                      </button>
                    )}

                    {/* Copy / Duplicate */}
                    {canCreate && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDuplicateSheet(sheet.id);
                        }}
                        className="p-0.5 hover:bg-neutral-200 text-neutral-400 hover:text-sky-700 rounded"
                        title="Duplicate this TDS sheet"
                      >
                        <Copy className="w-2.5 h-2.5" />
                      </button>
                    )}

                    {/* Delete Sheet */}
                    {canDelete && sheets.length > 1 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteSheet(sheet.id);
                        }}
                        className="p-0.5 hover:bg-rose-100 text-neutral-400 hover:text-rose-600 rounded"
                        title="Delete sheet"
                      >
                        <Trash2 className="w-2.5 h-2.5" />
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          );
        })}

        {/* Add New Sheet Button */}
        {canCreate && (
          <button
            type="button"
            onClick={onAddSheet}
            className="flex items-center gap-1 px-2.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-md text-xs font-bold shadow-2xs transition-colors shrink-0"
            title="Add New TDS Sheet (Identical structure to Formate 1)"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Sheet</span>
          </button>
        )}
      </div>

      {/* Sheet Counter Info */}
      <div className="flex items-center gap-2 text-[11px] text-neutral-500 font-medium shrink-0 pr-1">
        <span className="bg-white/80 border border-neutral-300 px-2 py-0.5 rounded text-neutral-700 font-bold">
          Sheet {activeSheetIndex + 1} of {sheets.length}
        </span>
      </div>
    </div>
  );
}
