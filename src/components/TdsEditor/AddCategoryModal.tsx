import React, { useState, FormEvent } from 'react';
import { TdsSection, TdsColumn } from '../../types';
import {
  X,
  Plus,
  Trash2,
  ChevronUp,
  ChevronDown,
  Sparkles,
  Layers,
  Check,
  Tag,
  FileSpreadsheet,
  Settings2,
} from 'lucide-react';

interface AddCategoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddSection: (newSection: TdsSection) => void;
}

interface ColumnDraft {
  id: string;
  title: string;
  key: string;
  type: 'text' | 'autocomplete_material' | 'autocomplete_part' | 'number' | 'process';
  width: string;
}

export function AddCategoryModal({ isOpen, onClose, onAddSection }: AddCategoryModalProps) {
  const [title, setTitle] = useState('');
  const [sectionType, setSectionType] = useState<'material' | 'process' | 'trim' | 'custom'>('custom');
  const [initialRowCount, setInitialRowCount] = useState<number>(1);
  const [columns, setColumns] = useState<ColumnDraft[]>([
    { id: 'c1', title: 'COMPONENTS', key: 'partName', type: 'autocomplete_part', width: '20%' },
    { id: 'c2', title: 'CODE', key: 'code', type: 'autocomplete_material', width: '20%' },
    { id: 'c3', title: 'DESCRIPTION', key: 'description', type: 'text', width: '60%' },
  ]);

  if (!isOpen) return null;

  const applyPreset = (presetName: string) => {
    const ts = Math.random().toString(36).substring(2, 9);
    if (presetName === 'PROCESS SPECIFICATIONS') {
      setTitle('PROCESS SPECIFICATIONS');
      setSectionType('process');
      setColumns([
        { id: `c1-${ts}`, title: 'PROCESS', key: 'processName', type: 'process', width: '35%' },
        { id: `c2-${ts}`, title: 'DESCRIPTION', key: 'description', type: 'text', width: '65%' },
      ]);
    } else if (presetName === 'TRIM COMPONENTS') {
      setTitle('TRIM COMPONENTS');
      setSectionType('trim');
      setColumns([
        { id: `c1-${ts}`, title: 'COMPONENTS', key: 'partName', type: 'autocomplete_part', width: '20%' },
        { id: `c2-${ts}`, title: 'CODE', key: 'code', type: 'autocomplete_material', width: '20%' },
        { id: `c3-${ts}`, title: 'DESCRIPTION', key: 'description', type: 'text', width: '60%' },
      ]);
    } else if (presetName === 'MATERIALS SPECIFICATION') {
      setTitle('MATERIALS SPECIFICATION');
      setSectionType('material');
      setColumns([
        { id: `c1-${ts}`, title: 'COMPONENTS', key: 'partName', type: 'autocomplete_part', width: '20%' },
        { id: `c2-${ts}`, title: 'CODE', key: 'code', type: 'autocomplete_material', width: '20%' },
        { id: `c3-${ts}`, title: 'DESCRIPTION', key: 'description', type: 'text', width: '60%' },
      ]);
    } else if (presetName === 'PACKAGING & LABELS') {
      setTitle('PACKAGING & LABELS');
      setSectionType('custom');
      setColumns([
        { id: `c1-${ts}`, title: 'ITEM', key: 'partName', type: 'text', width: '25%' },
        { id: `c2-${ts}`, title: 'CODE', key: 'code', type: 'autocomplete_material', width: '25%' },
        { id: `c3-${ts}`, title: 'SPECIFICATION', key: 'description', type: 'text', width: '35%' },
        { id: `c4-${ts}`, title: 'SUPPLIER', key: 'supplier', type: 'text', width: '15%' },
      ]);
    }
  };

  const handleAddColumn = () => {
    const id = `col-${Math.random().toString(36).substring(2, 9)}-${columns.length}`;
    setColumns([
      ...columns,
      {
        id,
        title: `COLUMN ${columns.length + 1}`,
        key: `custom_${Math.random().toString(36).substring(2, 9)}`,
        type: 'text',
        width: '15%',
      },
    ]);
  };

  const handleUpdateColumn = (idx: number, updates: Partial<ColumnDraft>) => {
    const updated = [...columns];
    updated[idx] = { ...updated[idx], ...updates };
    // If title changed and key was auto-generated, derive clean key
    if (updates.title && updated[idx].key.startsWith('custom_')) {
      const cleanKey = updates.title
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '_')
        .replace(/^_+|_+$/g, '');
      if (cleanKey) updated[idx].key = cleanKey;
    }
    setColumns(updated);
  };

  const handleDeleteColumn = (idx: number) => {
    if (columns.length <= 1) return;
    setColumns(columns.filter((_, i) => i !== idx));
  };

  const handleMoveColumn = (from: number, to: number) => {
    if (to < 0 || to >= columns.length) return;
    const updated = [...columns];
    const [moved] = updated.splice(from, 1);
    updated.splice(to, 0, moved);
    setColumns(updated);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const finalTitle = title.trim() || 'NEW CATEGORY';

    // Generate valid columns
    const finalColumns: TdsColumn[] = columns.map((col, idx) => {
      let key = col.key;
      const lTitle = col.title.toLowerCase();

      // Ensure key consistency for autofill
      if (lTitle.includes('code') && !key.includes('code')) key = 'code';
      if (lTitle.includes('desc') && !key.includes('desc') && !key.includes('material')) key = 'description';
      if (lTitle.includes('part') && !key.includes('part')) key = 'partName';
      if (lTitle.includes('color') && !key.includes('color')) key = 'color';
      if (lTitle.includes('uom') || lTitle.includes('unit')) key = 'unit';
      if (lTitle.includes('supp')) key = 'supplier';
      if (lTitle.includes('sr')) key = 'srNo';
      if (lTitle.includes('process')) key = 'processName';
      if (lTitle.includes('location')) key = 'location';

      return {
        id: col.id || `col-${Math.random().toString(36).substring(2, 9)}-${idx}`,
        key: key || `col_${idx}`,
        title: col.title.toUpperCase().trim() || `COL ${idx + 1}`,
        width: col.width || 'auto',
        type: col.type,
      };
    });

    // Generate initial rows
    const rows = [];
    for (let r = 0; r < initialRowCount; r++) {
      const rowObj: any = {
        id: `row-${Math.random().toString(36).substring(2, 9)}-${r + 1}`,
      };
      finalColumns.forEach((c) => {
        if (c.key === 'srNo') {
          rowObj.srNo = r + 1;
        } else {
          rowObj[c.key] = '';
        }
      });
      rows.push(rowObj);
    }

    const newSection: TdsSection = {
      id: `sec-${Math.random().toString(36).substring(2, 9)}`,
      title: finalTitle.toUpperCase(),
      columns: finalColumns,
      rows: rows,
      isCustom: true,
      sectionType: sectionType,
    };

    onAddSection(newSection);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-xl shadow-2xl border border-neutral-200 w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden text-neutral-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="p-4 border-b border-neutral-200 flex items-center justify-between bg-neutral-900 text-white">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-600 flex items-center justify-center text-white shadow-xs">
              <Layers className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-extrabold text-sm sm:text-base text-white">
                Create New Category / Section
              </h3>
              <p className="text-[11px] text-neutral-400">
                Design custom headers, rows, columns, and automated autofill rules
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-neutral-400 hover:text-white hover:bg-neutral-800 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Quick Preset Buttons */}
          <div>
            <label className="block text-xs font-bold text-neutral-700 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              Quick Category Presets:
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { name: 'PROCESS SPECIFICATIONS', color: 'border-blue-200 hover:border-blue-500 hover:bg-blue-50/50' },
                { name: 'TRIM COMPONENTS', color: 'border-emerald-200 hover:border-emerald-500 hover:bg-emerald-50/50' },
                { name: 'MATERIALS SPECIFICATION', color: 'border-amber-200 hover:border-amber-500 hover:bg-amber-50/50' },
              ].map((p) => (
                <button
                  key={p.name}
                  type="button"
                  onClick={() => applyPreset(p.name)}
                  className={`p-2.5 text-left rounded-lg border text-xs font-bold transition-all flex flex-col justify-between gap-1 shadow-2xs ${p.color}`}
                >
                  <span className="leading-tight text-neutral-900">{p.name}</span>
                  <span className="text-[10px] font-medium text-neutral-500">Click to apply</span>
                </button>
              ))}
            </div>
          </div>

          {/* Section Title Input */}
          <div className="bg-neutral-50 p-3.5 rounded-xl border border-neutral-200 space-y-3">
            <div>
              <label className="block text-xs font-bold text-neutral-800 uppercase tracking-wide mb-1">
                Category Title / Header:
              </label>
              <input
                type="text"
                placeholder="e.g. PROCESS SPECIFICATIONS, PACKAGING..."
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-neutral-300 rounded-lg text-xs sm:text-sm font-bold uppercase tracking-wide focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 outline-none"
                required
                autoFocus
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-neutral-200 text-xs text-neutral-600">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-neutral-700">Initial Empty Rows:</span>
                <select
                  value={initialRowCount}
                  onChange={(e) => setInitialRowCount(Number(e.target.value))}
                  className="px-2 py-1 bg-white border border-neutral-300 rounded font-bold text-neutral-800 text-xs outline-none"
                >
                  <option value={1}>1 Row (Ready to fill)</option>
                  <option value={2}>2 Rows</option>
                  <option value={3}>3 Rows</option>
                  <option value={0}>0 (Add later)</option>
                </select>
              </div>

              <div className="flex items-center gap-1.5 text-emerald-700 font-semibold bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-200 text-[11px]">
                <Check className="w-3.5 h-3.5" />
                <span>Auto-fill connected to Materials Library</span>
              </div>
            </div>
          </div>

          {/* Columns Builder */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold text-neutral-800 uppercase tracking-wide flex items-center gap-1.5">
                <Settings2 className="w-3.5 h-3.5 text-emerald-700" />
                Category Columns & Schema:
              </label>
              <button
                type="button"
                onClick={handleAddColumn}
                className="px-2.5 py-1 bg-emerald-700 hover:bg-emerald-800 text-white rounded-md text-xs font-bold flex items-center gap-1 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Column</span>
              </button>
            </div>

            <div className="border border-neutral-300 rounded-xl overflow-hidden bg-white shadow-2xs">
              <div className="bg-neutral-100 px-3 py-2 border-b border-neutral-200 flex items-center justify-between text-[11px] font-bold text-neutral-600 uppercase">
                <span className="w-8 text-center">#</span>
                <span className="flex-1 px-2">Column Title</span>
                <span className="w-36 px-2">Data Type</span>
                <span className="w-20 px-2 text-center">Width</span>
                <span className="w-16 text-center">Actions</span>
              </div>

              <div className="divide-y divide-neutral-100 max-h-60 overflow-y-auto">
                {columns.map((col, idx) => (
                  <div key={col.id} className="p-2 flex items-center gap-2 hover:bg-neutral-50 text-xs">
                    <span className="w-8 text-center font-bold text-neutral-400">{idx + 1}</span>

                    <input
                      type="text"
                      value={col.title}
                      onChange={(e) => handleUpdateColumn(idx, { title: e.target.value.toUpperCase() })}
                      placeholder="Column title..."
                      className="flex-1 px-2.5 py-1.5 border border-neutral-300 rounded font-semibold text-neutral-900 uppercase text-xs outline-none focus:border-emerald-600"
                    />

                    <select
                      value={col.type}
                      onChange={(e) => handleUpdateColumn(idx, { type: e.target.value as any })}
                      className="w-36 px-2 py-1.5 border border-neutral-300 rounded bg-white text-xs text-neutral-800 outline-none"
                    >
                      <option value="text">General Text</option>
                      <option value="autocomplete_part">Product Component (Body, Palm...)</option>
                      <option value="autocomplete_material">Material Code (Autofill)</option>
                      <option value="process">Process / Operation</option>
                      <option value="number">Number / Serial</option>
                    </select>

                    <input
                      type="text"
                      value={col.width}
                      onChange={(e) => handleUpdateColumn(idx, { width: e.target.value })}
                      placeholder="e.g. 25%"
                      className="w-20 px-2 py-1.5 border border-neutral-300 rounded text-center text-xs outline-none"
                    />

                    <div className="w-16 flex items-center justify-center gap-1">
                      {idx > 0 && (
                        <button
                          type="button"
                          onClick={() => handleMoveColumn(idx, idx - 1)}
                          className="p-1 text-neutral-400 hover:text-neutral-700 rounded"
                          title="Move column left"
                        >
                          <ChevronUp className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {idx < columns.length - 1 && (
                        <button
                          type="button"
                          onClick={() => handleMoveColumn(idx, idx + 1)}
                          className="p-1 text-neutral-400 hover:text-neutral-700 rounded"
                          title="Move column right"
                        >
                          <ChevronDown className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {columns.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleDeleteColumn(idx)}
                          className="p-1 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded"
                          title="Delete column"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Modal Footer */}
          <div className="pt-3 border-t border-neutral-200 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-neutral-600 hover:bg-neutral-100 rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Create Category Section</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
