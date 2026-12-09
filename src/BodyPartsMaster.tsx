import { useState, FormEvent } from 'react';
import { BodyPartItem } from '../../types';
import { Puzzle, Search, Plus, Trash2, Edit2, FileSpreadsheet, X, Check, Tag, Printer } from 'lucide-react';
import { exportBodyPartsToExcel } from '../../utils/excelHelper';
import { DEFAULT_BODY_PARTS } from '../../data/defaultData';
import { ConfirmModal } from '../ConfirmModal';
import { useAuth } from '../AuthContext';

interface BodyPartsMasterProps {
  bodyParts: BodyPartItem[];
  onUpdateBodyParts: (updated: BodyPartItem[]) => void;
}

export function BodyPartsMaster({ bodyParts, onUpdateBodyParts }: BodyPartsMasterProps) {
  const { hasModulePermission } = useAuth();
  const canCreatePart = hasModulePermission('bodyParts', 'create');
  const canEditPart = hasModulePermission('bodyParts', 'edit');
  const canDeletePart = hasModulePermission('bodyParts', 'delete');
  const canExportParts = hasModulePermission('bodyParts', 'export');
  const canPrintParts = hasModulePermission('bodyParts', 'print');

  const [searchTerm, setSearchTerm] = useState('');
  const [newPartName, setNewPartName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');

  // Unified confirmation state
  const [confirmConfig, setConfirmConfig] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
    isDanger?: boolean;
    confirmLabel?: string;
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {},
  });

  const filteredParts = bodyParts.filter((part) =>
    !searchTerm || part.name.toLowerCase().includes(searchTerm.toLowerCase().trim())
  );

  const handleAddPart = (e?: FormEvent, customName?: string) => {
    if (e) e.preventDefault();
    
    let nameToAdd = (customName || newPartName).trim();
    if (!nameToAdd) {
      nameToAdd = `New Component ${bodyParts.length + 1}`;
    }

    // Check duplicate
    const exists = bodyParts.some((p) => p.name.toLowerCase() === nameToAdd.toLowerCase());
    if (exists) {
      alert(`Product Component "${nameToAdd}" already exists in the list.`);
      return;
    }

    const newPart: BodyPartItem = {
      id: `bp-${Math.random().toString(36).substring(2, 9)}-${Math.random().toString(36).slice(2, 6)}`,
      name: nameToAdd,
    };

    onUpdateBodyParts([...bodyParts, newPart]);
    if (!customName) setNewPartName('');
    
    // Automatically enter edit mode for the new part
    setEditingId(newPart.id);
    setEditingName(newPart.name);
  };

  const handleStartEdit = (part: BodyPartItem) => {
    setEditingId(part.id);
    setEditingName(part.name);
  };

  const handleSaveEdit = (id: string) => {
    const trimmed = editingName.trim();
    if (!trimmed) {
      alert('Component name cannot be empty.');
      return;
    }

    const updated = bodyParts.map((p) => (p.id === id ? { ...p, name: trimmed } : p));
    onUpdateBodyParts(updated);
    setEditingId(null);
    setEditingName('');
  };

  const handleDeletePart = (id: string) => {
    onUpdateBodyParts(bodyParts.filter((p) => p.id !== id));
  };

  const handleResetDefaults = () => {
    setConfirmConfig({
      isOpen: true,
      title: 'Reset Product Components Defaults',
      message: 'Are you sure you want to reset all product components to the default standard names (Body, Palm, Backhand, Cuff, etc.)? This will clear any custom names you have added.',
      confirmLabel: 'Reset Defaults',
      isDanger: true,
      onConfirm: () => {
        onUpdateBodyParts(DEFAULT_BODY_PARTS);
      },
    });
  };

  // Quick suggestion chips
  const suggestedPresets = ['Body', 'Palm', 'Backhand', 'Cuff', 'Thumb', 'Index Finger', 'Wrist Strap', 'Vamp'];
  const missingSuggestions = suggestedPresets.filter(
    (s) => !bodyParts.some((p) => p.name.toLowerCase() === s.toLowerCase())
  );

  return (
    <div className="w-full max-w-5xl mx-auto p-4 sm:p-6 text-neutral-900">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl sm:text-2xl font-black text-neutral-900 tracking-tight flex items-center gap-2">
              <Puzzle className="w-6 h-6 text-emerald-700" />
              Product Components
            </h2>
            <span className="bg-emerald-100 text-emerald-800 text-xs font-bold px-2.5 py-0.5 rounded-full">
              {bodyParts.length} Components
            </span>
          </div>
          <p className="text-xs sm:text-sm text-neutral-500 mt-1">
            Manage product component names (Body, Palm, Backhand, etc.). These names autocomplete into TDS Part Name columns.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {canExportParts && (
            <button
              type="button"
              onClick={() => exportBodyPartsToExcel(bodyParts)}
              className="px-3.5 py-2 bg-white hover:bg-neutral-50 border border-neutral-300 text-neutral-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-2xs transition-colors"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
              <span>Export to Excel</span>
            </button>
          )}
          {canPrintParts && (
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-2 bg-white hover:bg-neutral-50 border border-neutral-300 text-neutral-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer print:hidden"
              title="Print Product Components List"
            >
              <Printer className="w-3.5 h-3.5 text-neutral-600" />
              <span>Print Report</span>
            </button>
          )}
        </div>
      </div>

      {/* Quick Add Bar */}
      {canCreatePart && (
        <div className="bg-white p-4 rounded-xl border border-neutral-200 shadow-xs mb-5 space-y-3">
          <form onSubmit={handleAddPart} className="flex gap-2">
            <div className="relative flex-1">
              <Tag className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={newPartName}
                onChange={(e) => setNewPartName(e.target.value)}
                placeholder="Enter component name (e.g. Body, Palm, Backhand, Cuff, Thumb)..."
                className="w-full pl-9 pr-4 py-2 text-xs sm:text-sm border border-neutral-300 rounded-lg outline-none focus:border-emerald-600 bg-neutral-50/50"
              />
            </div>
            <button
              type="submit"
              className="px-5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Add Component</span>
            </button>
          </form>

          {/* Quick Suggestion Chips */}
          {missingSuggestions.length > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap pt-1 text-xs">
              <span className="text-[11px] font-semibold text-neutral-400">Quick add:</span>
              {missingSuggestions.map((sug) => (
                <button
                  key={sug}
                  type="button"
                  onClick={() => handleAddPart(undefined, sug)}
                  className="px-2.5 py-1 bg-neutral-100 hover:bg-emerald-50 hover:text-emerald-800 hover:border-emerald-300 border border-neutral-200 rounded-full text-xs font-medium text-neutral-700 transition-colors flex items-center gap-1"
                >
                  <Plus className="w-3 h-3 text-emerald-600" />
                  <span>{sug}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Search Input */}
      <div className="bg-white p-3 rounded-xl border border-neutral-200 shadow-xs mb-4 flex items-center gap-2">
        <Search className="w-4 h-4 text-neutral-400 ml-1 shrink-0" />
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Filter components by name..."
          className="flex-1 text-xs outline-none bg-transparent"
        />
        {searchTerm && (
          <button
            onClick={() => setSearchTerm('')}
            className="p-1 text-neutral-400 hover:text-neutral-600"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Product Components Table */}
      <div className="bg-white rounded-xl border border-neutral-200 shadow-xs overflow-hidden">
        {filteredParts.length === 0 ? (
          <div className="py-12 text-center text-neutral-400 text-xs">
            <Puzzle className="w-8 h-8 text-neutral-300 mx-auto mb-2" />
            <p className="font-semibold text-neutral-600 mb-1">
              {searchTerm ? `No product components matching "${searchTerm}"` : 'No product components in library.'}
            </p>
            <p>Use the input above to add product components like Body, Palm, Backhand, etc.</p>
          </div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="bg-neutral-100 border-b border-neutral-200 text-neutral-600 font-bold uppercase text-[11px] select-none">
              <tr>
                <th className="w-16 px-4 py-2.5 text-center">SR #</th>
                <th className="px-4 py-2.5">Component Name</th>
                <th className="w-28 px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200">
              {filteredParts.map((part, idx) => {
                const isEditing = editingId === part.id;
                return (
                  <tr key={part.id} className="hover:bg-neutral-50/80 transition-colors group">
                    <td className="px-4 py-2 text-center font-mono font-semibold text-neutral-500">
                      {idx + 1}
                    </td>
                    <td className="px-4 py-2">
                      {isEditing ? (
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={editingName}
                            onChange={(e) => setEditingName(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && handleSaveEdit(part.id)}
                            className="flex-1 px-2 py-1 border border-emerald-600 rounded text-xs font-bold outline-none bg-white"
                            autoFocus
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveEdit(part.id)}
                            className="p-1 bg-emerald-700 text-white rounded hover:bg-emerald-800"
                            title="Save"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="p-1 text-neutral-500 hover:bg-neutral-200 rounded"
                            title="Cancel"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <span className="font-bold text-sm text-neutral-900 tracking-tight">
                          {part.name}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2 text-right">
                      {!isEditing && (canEditPart || canDeletePart) && (
                        <div className="flex items-center justify-end gap-1">
                          {canEditPart && (
                            <button
                              type="button"
                              onClick={() => handleStartEdit(part)}
                              className="p-1 text-neutral-400 hover:text-emerald-700 hover:bg-neutral-100 rounded transition-colors"
                              title="Rename component"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canDeletePart && (
                            <button
                              type="button"
                              onClick={() => handleDeletePart(part.id)}
                              className="p-1 text-neutral-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors"
                              title="Delete component"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Footer */}
      <div className="mt-4 flex justify-between items-center text-xs text-neutral-500">
        <span>Showing {filteredParts.length} of {bodyParts.length} components</span>
        {canEditPart && canDeletePart && (
          <button
            type="button"
            onClick={handleResetDefaults}
            className="text-neutral-400 hover:text-neutral-700 underline transition-colors"
          >
            Reset to Standard (Body, Palm, Backhand...)
          </button>
        )}
      </div>

      <ConfirmModal
        isOpen={confirmConfig.isOpen}
        title={confirmConfig.title}
        message={confirmConfig.message}
        confirmLabel={confirmConfig.confirmLabel}
        isDanger={confirmConfig.isDanger}
        onConfirm={confirmConfig.onConfirm}
        onCancel={() => setConfirmConfig((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
}
