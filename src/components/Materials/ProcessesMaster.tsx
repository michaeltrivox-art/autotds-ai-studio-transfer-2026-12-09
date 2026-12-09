import { useState, FormEvent } from 'react';
import { ProcessItem } from '../../types';
import { Settings, Search, Plus, Trash2, Edit2, FileSpreadsheet, X, Check, Tag, Printer } from 'lucide-react';
import { DEFAULT_PROCESSES } from '../../data/defaultData';
import { ConfirmModal } from '../ConfirmModal';
import { useAuth } from '../AuthContext';

interface ProcessesMasterProps {
  processes: ProcessItem[];
  onUpdateProcesses: (updated: ProcessItem[]) => void;
}

export function ProcessesMaster({ processes, onUpdateProcesses }: ProcessesMasterProps) {
  const { hasModulePermission } = useAuth();
  const canCreateProc = hasModulePermission('processes', 'create');
  const canEditProc = hasModulePermission('processes', 'edit');
  const canDeleteProc = hasModulePermission('processes', 'delete');
  const canPrintProc = hasModulePermission('processes', 'print');

  const [searchTerm, setSearchTerm] = useState('');
  const [newProcessName, setNewProcessName] = useState('');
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

  const filteredProcesses = processes.filter((proc) =>
    !searchTerm || proc.name.toLowerCase().includes(searchTerm.toLowerCase().trim())
  );

  const handleAddProcess = (e?: FormEvent, customName?: string) => {
    if (e) e.preventDefault();
    
    let nameToAdd = (customName || newProcessName).trim();
    if (!nameToAdd) {
      nameToAdd = `New Process ${processes.length + 1}`;
    }

    // Check duplicate
    const exists = processes.some((p) => p.name.toLowerCase() === nameToAdd.toLowerCase());
    if (exists) {
      alert(`Process "${nameToAdd}" already exists in the list.`);
      return;
    }

    const newProcess: ProcessItem = {
      id: `proc-${Math.random().toString(36).substring(2, 9)}-${Math.random().toString(36).slice(2, 6)}`,
      name: nameToAdd,
    };

    onUpdateProcesses([...processes, newProcess]);
    if (!customName) setNewProcessName('');
    
    // Automatically enter edit mode for the new part
    setEditingId(newProcess.id);
    setEditingName(newProcess.name);
  };

  const handleStartEdit = (proc: ProcessItem) => {
    setEditingId(proc.id);
    setEditingName(proc.name);
  };

  const handleSaveEdit = (id: string) => {
    const trimmed = editingName.trim();
    if (!trimmed) {
      alert('Process name cannot be empty.');
      return;
    }

    const updated = processes.map((p) => (p.id === id ? { ...p, name: trimmed } : p));
    onUpdateProcesses(updated);
    setEditingId(null);
    setEditingName('');
  };

  const handleDeleteProcess = (id: string) => {
    onUpdateProcesses(processes.filter((p) => p.id !== id));
  };

  const handleResetDefaults = () => {
    setConfirmConfig({
      isOpen: true,
      title: 'Reset Processes Defaults',
      message: 'Are you sure you want to reset all processes to default standard names? This will clear any custom processes you have added.',
      confirmLabel: 'Reset Defaults',
      isDanger: true,
      onConfirm: () => {
        onUpdateProcesses(DEFAULT_PROCESSES);
      },
    });
  };

  // Quick suggestion chips
  const suggestedPresets = ['Screen Printing', 'Heat Transfer / Heat Seal', 'Embroidery', 'Silicone 3D Printing'];
  const missingSuggestions = suggestedPresets.filter(
    (s) => !processes.some((p) => p.name.toLowerCase() === s.toLowerCase())
  );

  return (
    <div className="w-full max-w-5xl mx-auto p-4 sm:p-6 text-neutral-900">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl sm:text-2xl font-black text-neutral-900 tracking-tight flex items-center gap-2">
              <Settings className="w-6 h-6 text-emerald-700" />
              Processes Master
            </h2>
            <span className="bg-emerald-100 text-emerald-800 text-xs font-bold px-2.5 py-0.5 rounded-full">
              {processes.length} Processes
            </span>
          </div>
          <p className="text-xs sm:text-sm text-neutral-500 mt-1">
            Manage operational processes and tasks (Screen Printing, Embroidery, etc.). These names autocomplete into TDS Process columns.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {canPrintProc && (
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-2 bg-white hover:bg-neutral-50 border border-neutral-300 text-neutral-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer print:hidden"
              title="Print Processes Master List"
            >
              <Printer className="w-3.5 h-3.5 text-neutral-600" />
              <span>Print Report</span>
            </button>
          )}
        </div>
      </div>

      {/* Quick Add Bar */}
      {canCreateProc && (
        <div className="bg-white p-4 rounded-xl border border-neutral-200 shadow-xs mb-5 space-y-3">
          <form onSubmit={handleAddProcess} className="flex gap-2">
            <div className="relative flex-1">
              <Tag className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={newProcessName}
                onChange={(e) => setNewProcessName(e.target.value)}
                placeholder="Enter process name (e.g. Screen Printing, Heat Transfer)..."
                className="w-full pl-9 pr-4 py-2 text-xs sm:text-sm border border-neutral-300 rounded-lg outline-none focus:border-emerald-600 bg-neutral-50/50"
              />
            </div>
            <button
              type="submit"
              className="px-5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Add Process</span>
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
                  onClick={() => handleAddProcess(undefined, sug)}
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
          placeholder="Filter processes by name..."
          className="flex-1 text-xs outline-none bg-transparent"
        />
        {searchTerm && (
          <button onClick={() => setSearchTerm('')} className="p-1 text-neutral-400 hover:text-neutral-700">
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Processes Table */}
      <div className="bg-white rounded-xl border border-neutral-200 shadow-xs overflow-hidden">
        {filteredProcesses.length === 0 ? (
          <div className="py-12 text-center text-neutral-400 text-xs">
            <Settings className="w-8 h-8 text-neutral-300 mx-auto mb-2" />
            <p className="font-semibold text-neutral-600 mb-1">
              {searchTerm ? `No processes matching "${searchTerm}"` : 'No processes in library.'}
            </p>
            <p>Use the input above to add processes.</p>
          </div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="bg-neutral-100 border-b border-neutral-200 text-neutral-600 font-bold uppercase text-[11px] select-none">
              <tr>
                <th className="w-16 px-4 py-2.5 text-center">SR #</th>
                <th className="px-4 py-2.5">Process Name</th>
                <th className="w-28 px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200">
              {filteredProcesses.map((proc, idx) => {
                const isEditing = editingId === proc.id;
                return (
                  <tr key={proc.id} className="hover:bg-neutral-50/80 transition-colors group">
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
                            onKeyDown={(e) => e.key === 'Enter' && handleSaveEdit(proc.id)}
                            className="flex-1 px-2 py-1 border border-emerald-600 rounded text-xs font-bold outline-none bg-white"
                            autoFocus
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveEdit(proc.id)}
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
                          {proc.name}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2 text-right">
                      {!isEditing && (canEditProc || canDeleteProc) && (
                        <div className="flex items-center justify-end gap-1">
                          {canEditProc && (
                            <button
                              type="button"
                              onClick={() => handleStartEdit(proc)}
                              className="p-1 text-neutral-400 hover:text-emerald-700 hover:bg-neutral-100 rounded transition-colors"
                              title="Rename process"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canDeleteProc && (
                            <button
                              type="button"
                              onClick={() => handleDeleteProcess(proc.id)}
                              className="p-1 text-neutral-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors"
                              title="Delete process"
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

        <div className="px-4 py-3 bg-neutral-50 border-t border-neutral-200 text-[11px] text-neutral-500 flex items-center justify-between">
          {canEditProc && canDeleteProc ? (
            <button
              type="button"
              onClick={handleResetDefaults}
              className="hover:text-emerald-700 underline underline-offset-2"
            >
              Reset to Defaults
            </button>
          ) : (
            <span />
          )}
          <span>Showing {filteredProcesses.length} of {processes.length} processes</span>
        </div>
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
