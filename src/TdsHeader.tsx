import { useEffect, useState } from 'react';
import { TdsMetadataField } from '../../types';
import { Plus, Trash2, Settings2, Check, Edit2, FileSpreadsheet } from 'lucide-react';

interface TdsHeaderProps {
  title: string;
  sheetName?: string;
  metadata: TdsMetadataField[];
  onTitleChange: (newTitle: string) => void;
  onSheetNameChange?: (newSheetName: string) => void;
  onMetadataChange: (fields: TdsMetadataField[]) => void;
  readOnly?: boolean;
}

export function TdsHeader({
  title,
  sheetName,
  metadata,
  onTitleChange,
  onSheetNameChange,
  onMetadataChange,
  readOnly = false,
}: TdsHeaderProps) {
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [editingTitle, setEditingTitle] = useState(title);
  const [isEditingSheet, setIsEditingSheet] = useState(false);
  const [editingSheetName, setEditingSheetName] = useState(sheetName || '');
  const [showConfig, setShowConfig] = useState(false);
  const [newFieldLabel, setNewFieldLabel] = useState('');

  useEffect(() => {
    if (!isEditingTitle) setEditingTitle(title);
  }, [title, isEditingTitle]);

  useEffect(() => {
    if (!isEditingSheet) setEditingSheetName(sheetName || '');
  }, [sheetName, isEditingSheet]);

  const handleStartEditingTitle = () => {
    if (readOnly) return;
    setEditingTitle(title);
    setIsEditingTitle(true);
  };

  const handleSaveTitle = () => {
    const nextTitle = editingTitle.trim();
    if (nextTitle) onTitleChange(nextTitle);
    setIsEditingTitle(false);
  };

  const handleCancelTitle = () => {
    setEditingTitle(title);
    setIsEditingTitle(false);
  };

  const handleSaveSheet = () => {
    const next = editingSheetName.trim();
    if (next && onSheetNameChange) {
      onSheetNameChange(next);
    }
    setIsEditingSheet(false);
  };

  const handleFieldChange = (id: string, value: string) => {
    if (readOnly) return;
    const updated = metadata.map((field) => (field.id === id ? { ...field, value } : field));
    onMetadataChange(updated);
  };

  const handleAddField = () => {
    if (!newFieldLabel.trim()) return;
    const newField: TdsMetadataField = {
      id: `meta-${Math.random().toString(36).substring(2, 9)}`,
      label: newFieldLabel.toUpperCase().trim(),
      value: '',
      placeholder: newFieldLabel.toLowerCase().trim(),
    };
    onMetadataChange([...metadata, newField]);
    setNewFieldLabel('');
    setShowConfig(false);
  };

  const handleRemoveField = (id: string) => {
    if (metadata.length <= 1) return;
    onMetadataChange(metadata.filter((f) => f.id !== id));
  };

  return (
    <div className="w-full bg-white border-b-2 border-neutral-900">
      {/* Top Banner Title */}
      <div className="py-2 px-4 text-center border-b border-neutral-900 flex items-center justify-between relative group gap-3">
        {/* Spogen Logo Branding */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="w-7 h-7 rounded bg-emerald-800 text-white flex items-center justify-center font-black text-xs shadow-xs">
            SG
          </div>
          <div className="hidden sm:flex flex-col text-left leading-none">
            <span className="font-black tracking-tight text-neutral-900 text-[11px] uppercase italic">SPOGEN</span>
            <span className="text-[7.5px] font-bold text-emerald-700 uppercase tracking-widest">Tech Data</span>
          </div>
        </div>

        {/* Center: File/TDS Name and Independent Sheet Name */}
        <div className="flex-1 flex flex-col items-center justify-center max-w-2xl mx-auto gap-0.5">
          {isEditingTitle ? (
            <div className="flex items-center gap-1.5 w-full justify-center">
              <span className="text-[10px] font-bold uppercase text-neutral-400 shrink-0">File:</span>
              <input
                type="text"
                value={editingTitle}
                onChange={(e) => setEditingTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSaveTitle();
                  if (e.key === 'Escape') handleCancelTitle();
                }}
                autoFocus
                placeholder="File / TDS Name..."
                className="text-base sm:text-lg font-black tracking-tight text-center text-neutral-900 border-b-2 border-emerald-600 outline-none w-full max-w-md bg-neutral-50 px-2 py-0.5"
              />
              <button
                type="button"
                onClick={handleSaveTitle}
                title="Save File / TDS Name"
                className="p-1 text-emerald-700 hover:bg-emerald-50 rounded"
              >
                <Check className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleCancelTitle}
                title="Cancel renaming"
                className="p-1 text-neutral-500 hover:bg-neutral-100 rounded"
              >
                <span aria-hidden="true">×</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-center gap-1.5 group/title">
              <h1
                onClick={readOnly ? undefined : handleStartEditingTitle}
                onKeyDown={(event) => {
                  if (!readOnly && (event.key === 'Enter' || event.key === ' ')) handleStartEditingTitle();
                }}
                role={readOnly ? undefined : 'button'}
                tabIndex={readOnly ? undefined : 0}
                className={`text-sm sm:text-base md:text-lg font-black tracking-wider text-neutral-900 text-center select-none ${
                  readOnly ? '' : 'cursor-pointer hover:text-emerald-800 transition-colors'
                }`}
                title={readOnly ? undefined : 'Click to rename File / TDS Name'}
              >
                {title || 'TECHNICAL DATA SHEET (TDS)'}
              </h1>
              {!readOnly && (
                <button
                  type="button"
                  onClick={handleStartEditingTitle}
                  className="p-1 text-neutral-400 hover:text-emerald-700 opacity-60 group-hover/title:opacity-100 transition-opacity print:hidden"
                  title="Edit File / TDS Name"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {/* Independent Sheet Name Badge */}
          {sheetName && (
            <div className="flex items-center gap-1.5 text-[11px] text-neutral-500 print:text-[10px]">
              {isEditingSheet ? (
                <div className="flex items-center gap-1 bg-white border border-emerald-500 px-1.5 py-0.5 rounded shadow-xs print:hidden">
                  <span className="text-[10px] font-bold text-neutral-400">Sheet:</span>
                  <input
                    type="text"
                    value={editingSheetName}
                    onChange={(e) => setEditingSheetName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleSaveSheet();
                      if (e.key === 'Escape') setIsEditingSheet(false);
                    }}
                    autoFocus
                    className="text-xs font-bold text-neutral-900 outline-none w-32 bg-transparent"
                  />
                  <button
                    type="button"
                    onClick={handleSaveSheet}
                    className="p-0.5 text-emerald-700 hover:bg-emerald-50 rounded"
                    title="Save sheet name"
                  >
                    <Check className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsEditingSheet(false)}
                    className="p-0.5 text-neutral-400 hover:text-neutral-700 rounded"
                    title="Cancel"
                  >
                    <span aria-hidden="true">×</span>
                  </button>
                </div>
              ) : (
                <div
                  onClick={() => !readOnly && onSheetNameChange && setIsEditingSheet(true)}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-neutral-100 border border-neutral-200 text-neutral-700 font-semibold group/sheet ${
                    !readOnly && onSheetNameChange ? 'cursor-pointer hover:bg-emerald-50 hover:border-emerald-300 hover:text-emerald-900 transition-colors' : ''
                  }`}
                  title={!readOnly && onSheetNameChange ? 'Click to rename this specific sheet' : undefined}
                >
                  <FileSpreadsheet className="w-3 h-3 text-emerald-700" />
                  <span>Sheet: <strong className="font-bold">{sheetName}</strong></span>
                  {!readOnly && onSheetNameChange && (
                    <Edit2 className="w-2.5 h-2.5 text-neutral-400 group-hover/sheet:text-emerald-700 ml-0.5 opacity-60 group-hover/sheet:opacity-100 print:hidden" />
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {!readOnly ? (
          <button
            type="button"
            onClick={() => setShowConfig(!showConfig)}
            className="text-neutral-400 hover:text-neutral-700 p-1.5 rounded hover:bg-neutral-100 transition-colors print:hidden shrink-0"
            title="Configure header fields"
          >
            <Settings2 className="w-4 h-4" />
          </button>
        ) : (
          <div className="w-7 shrink-0" />
        )}
      </div>

      {/* Metadata Configuration Bar (if opened) */}
      {!readOnly && showConfig && (
        <div className="bg-neutral-50 border-b border-neutral-300 p-3 flex flex-wrap items-center justify-between gap-3 text-xs print:hidden animate-in slide-in-from-top-2">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-neutral-700">Add Header Field:</span>
            <input
              type="text"
              placeholder="e.g. SEASON, GENDER, FACTORY"
              value={newFieldLabel}
              onChange={(e) => setNewFieldLabel(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleAddField()}
              className="px-2.5 py-1 border border-neutral-300 rounded bg-white text-xs outline-none focus:border-emerald-600 uppercase"
            />
            <button
              type="button"
              onClick={handleAddField}
              className="px-3 py-1 bg-emerald-700 hover:bg-emerald-800 text-white rounded font-medium flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Add Field
            </button>
          </div>
          <span className="text-neutral-500 text-[11px]">Hover field headers to remove or re-order.</span>
        </div>
      )}

      {/* Metadata Grid (Exact table layout matching image) */}
      <div className="w-full overflow-x-auto">
        <table data-export-metadata="true" className="w-full border-collapse text-xs">
          <thead>
            <tr className="bg-[#171717] text-white">
              {metadata.map((field) => (
                <th
                  key={field.id}
                  className={`border-r border-neutral-700 px-3 py-2 text-center font-bold tracking-wider text-[11px] select-none relative group last:border-r-0 ${
                    field.sourceExact ? '' : 'uppercase'
                  }`}
                  style={{ minWidth: '130px' }}
                >
                  <div className="flex items-center justify-center gap-1">
                    <span>{field.label}</span>
                    {showConfig && metadata.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveField(field.id)}
                        className="text-neutral-400 hover:text-rose-400 ml-1 p-0.5"
                        title="Delete field"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr className="bg-white">
              {metadata.map((field) => (
                <td
                  key={field.id}
                  className="border-r border-neutral-300 px-2 py-1.5 text-center last:border-r-0 focus-within:bg-emerald-50/40"
                >
                  {field.type === 'date' || field.type === 'number' ? (
                    <input
                      type={field.type}
                      value={field.value}
                      readOnly={readOnly}
                      title={field.value || undefined}
                      placeholder={field.placeholder || field.label.toLowerCase()}
                      onChange={(e) => handleFieldChange(field.id, e.target.value)}
                      className="w-full text-center text-xs text-neutral-800 placeholder-neutral-400 outline-none bg-transparent py-1 font-medium"
                    />
                  ) : (
                    <textarea
                      rows={1}
                      value={field.value}
                      readOnly={readOnly}
                      title={field.value || undefined}
                      placeholder={field.placeholder || field.label.toLowerCase()}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) e.preventDefault();
                      }}
                      onChange={(e) => {
                        e.currentTarget.style.height = 'auto';
                        e.currentTarget.style.height = `${e.currentTarget.scrollHeight}px`;
                        handleFieldChange(field.id, e.target.value);
                      }}
                      ref={(element) => {
                        if (element) {
                          element.style.height = 'auto';
                          element.style.height = `${element.scrollHeight}px`;
                        }
                      }}
                      className="block min-w-0 w-full resize-none overflow-hidden whitespace-pre-wrap break-words text-center text-xs leading-5 text-neutral-800 placeholder-neutral-400 outline-none bg-transparent py-1 font-medium"
                    />
                  )}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
