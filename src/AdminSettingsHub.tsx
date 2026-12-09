import React, { useState } from 'react';
import { 
  Settings as SettingsIcon, Layers, FileText, Database, Shield, Wrench, 
  FolderTree, Tags, Users, Printer, FileCode, Check, X, Plus, Trash2, Edit2, RotateCcw, Save, AlertTriangle 
} from 'lucide-react';
import { MaterialItem, BodyPartItem, ProcessItem, AppSettings, TdsDocument } from '../types';
import { useAuth } from './AuthContext';
import { ConfirmModal } from './ConfirmModal';

interface AdminSettingsHubProps {
  materials: MaterialItem[];
  onUpdateMaterials: (mats: MaterialItem[]) => void;
  bodyParts: BodyPartItem[];
  onUpdateBodyParts: (parts: BodyPartItem[]) => void;
  processes: ProcessItem[];
  onUpdateProcesses: (procs: ProcessItem[]) => void;
  savedDocuments: TdsDocument[];
  onDeleteSavedDocument: (id: string) => void;
  settings: AppSettings;
  onUpdateSettings: (settings: AppSettings) => void;
  onClose: () => void;
}

export function AdminSettingsHub({
  materials,
  onUpdateMaterials,
  bodyParts,
  onUpdateBodyParts,
  processes,
  onUpdateProcesses,
  savedDocuments,
  onDeleteSavedDocument,
  settings,
  onUpdateSettings,
  onClose,
}: AdminSettingsHubProps) {
  const { userProfile } = useAuth();
  const isAdmin = userProfile?.role === 'admin';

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

  const [activeTab, setActiveTab] = useState<
    'materials' | 'bodyParts' | 'processes' | 'documents' | 'categories' | 'customers' | 'templates' | 'permissions' | 'system'
  >('materials');

  // Local state for editing
  const [localMaterials, setLocalMaterials] = useState<MaterialItem[]>([...materials]);
  const [localBodyParts, setLocalBodyParts] = useState<BodyPartItem[]>([...bodyParts]);
  const [localProcesses, setLocalProcesses] = useState<ProcessItem[]>([...processes]);
  const [localSettings, setLocalSettings] = useState<AppSettings>({ ...settings });

  // New item inputs
  const [newMatCode, setNewMatCode] = useState('');
  const [newMatDesc, setNewMatDesc] = useState('');
  const [newMatCat, setNewMatCat] = useState('Fabric');
  const [newMatSupp, setNewMatSupp] = useState('');

  const [newPartName, setNewPartName] = useState('');
  const [newProcName, setNewProcName] = useState('');

  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Material Actions
  const handleAddMaterial = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMatCode.trim() || !newMatDesc.trim()) return;
    const newItem: MaterialItem = {
      id: `mat-${Math.random().toString(36).substring(2, 9)}`,
      code: newMatCode.trim(),
      name: newMatDesc.trim(),
      description: newMatDesc.trim(),
      category: newMatCat.trim(),
      stockStatus: 'In Stock',
      stockQuantity: 100,
      supplier: newMatSupp.trim(),
      unit: 'MTR',
      color: 'Default',
    };
    const updated = [newItem, ...localMaterials];
    setLocalMaterials(updated);
    onUpdateMaterials(updated);
    setNewMatCode('');
    setNewMatDesc('');
    setNewMatSupp('');
    showToast('Material added successfully');
  };

  const handleDeleteMaterial = (id: string) => {
    if (!isAdmin) {
      alert('Administrator permission required to delete master records.');
      return;
    }
    const updated = localMaterials.filter((m) => m.id !== id);
    setLocalMaterials(updated);
    onUpdateMaterials(updated);
    showToast('Material deleted');
  };

  // Body Part Actions
  const handleAddBodyPart = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPartName.trim()) return;
    const newItem: BodyPartItem = {
      id: `bp-${Math.random().toString(36).substring(2, 9)}`,
      name: newPartName.trim(),
    };
    const updated = [...localBodyParts, newItem];
    setLocalBodyParts(updated);
    onUpdateBodyParts(updated);
    setNewPartName('');
    showToast('Body part added');
  };

  const handleDeleteBodyPart = (id: string) => {
    if (!isAdmin) {
      alert('Administrator permission required.');
      return;
    }
    const updated = localBodyParts.filter((p) => p.id !== id);
    setLocalBodyParts(updated);
    onUpdateBodyParts(updated);
    showToast('Body part deleted');
  };

  // Process Actions
  const handleAddProcess = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProcName.trim()) return;
    const newItem: ProcessItem = {
      id: `proc-${Math.random().toString(36).substring(2, 9)}`,
      name: newProcName.trim(),
    };
    const updated = [...localProcesses, newItem];
    setLocalProcesses(updated);
    onUpdateProcesses(updated);
    setNewProcName('');
    showToast('Process added');
  };

  const handleDeleteProcess = (id: string) => {
    if (!isAdmin) {
      alert('Administrator permission required.');
      return;
    }
    const updated = localProcesses.filter((p) => p.id !== id);
    setLocalProcesses(updated);
    onUpdateProcesses(updated);
    showToast('Process deleted');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-6 animate-in fade-in"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl border border-neutral-200 w-full max-w-6xl h-[90vh] flex flex-col overflow-hidden text-neutral-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-[#18181b] text-white px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-emerald-600 rounded-xl flex items-center justify-center font-bold shadow-inner">
              <SettingsIcon className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold tracking-tight">Enterprise Settings & System Master Hub</h2>
              <p className="text-xs text-neutral-400">Complete administrative CRUD control over Materials Library, Product Components, Processes, Library, and Security.</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {toastMessage && (
              <span className="bg-emerald-600/30 text-emerald-300 border border-emerald-500/40 px-3 py-1 rounded-lg text-xs font-semibold animate-pulse">
                {toastMessage}
              </span>
            )}
            <button onClick={onClose} className="text-neutral-400 hover:text-white p-1 rounded-lg hover:bg-neutral-800">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Layout with Sidebar */}
        <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
          {/* Sidebar Navigation */}
          <div className="w-full md:w-64 bg-neutral-900 text-neutral-300 p-3 space-y-1 overflow-y-auto shrink-0 border-r border-neutral-800 text-xs font-medium">
            <div className="px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-neutral-500">Master Databases</div>
            <button
              type="button"
              onClick={() => setActiveTab('materials')}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg transition-colors ${activeTab === 'materials' ? 'bg-emerald-700 text-white font-bold' : 'hover:bg-neutral-800'}`}
            >
              <Layers className="w-4 h-4 text-emerald-400" />
              <span>Materials Library ({localMaterials.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('bodyParts')}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg transition-colors ${activeTab === 'bodyParts' ? 'bg-emerald-700 text-white font-bold' : 'hover:bg-neutral-800'}`}
            >
              <FolderTree className="w-4 h-4 text-emerald-400" />
              <span>Product Components ({localBodyParts.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('processes')}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg transition-colors ${activeTab === 'processes' ? 'bg-emerald-700 text-white font-bold' : 'hover:bg-neutral-800'}`}
            >
              <Wrench className="w-4 h-4 text-emerald-400" />
              <span>Processes ({localProcesses.length})</span>
            </button>

            <div className="pt-3 px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-neutral-500">TDS Management</div>
            <button
              type="button"
              onClick={() => setActiveTab('documents')}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg transition-colors ${activeTab === 'documents' ? 'bg-emerald-700 text-white font-bold' : 'hover:bg-neutral-800'}`}
            >
              <FileText className="w-4 h-4 text-emerald-400" />
              <span>TDS Library Archive ({savedDocuments.filter((d) => !d.isDeleted).length})</span>
            </button>

            <div className="pt-3 px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-neutral-500">System & Security</div>
            <button
              type="button"
              onClick={() => setActiveTab('permissions')}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg transition-colors ${activeTab === 'permissions' ? 'bg-emerald-700 text-white font-bold' : 'hover:bg-neutral-800'}`}
            >
              <Shield className="w-4 h-4 text-emerald-400" />
              <span>Roles & RBAC (Admin)</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('system')}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg transition-colors ${activeTab === 'system' ? 'bg-emerald-700 text-white font-bold' : 'hover:bg-neutral-800'}`}
            >
              <Database className="w-4 h-4 text-emerald-400" />
              <span>System Settings & Backups</span>
            </button>
          </div>

          {/* Main Content Area */}
          <div className="flex-1 bg-neutral-50 p-6 overflow-y-auto text-xs">
            {/* MATERIALS TAB */}
            {activeTab === 'materials' && (
              <div className="space-y-5">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-base font-bold text-neutral-900">Materials Library Database</h3>
                    <p className="text-neutral-500">Add, edit, or remove materials used for live code and description autofill.</p>
                  </div>
                  <div className="text-xs font-semibold bg-emerald-100 text-emerald-800 px-3 py-1 rounded-full">
                    {localMaterials.length} Materials Loaded
                  </div>
                </div>

                {/* Add Material Form */}
                <form onSubmit={handleAddMaterial} className="bg-white p-4 rounded-xl border border-neutral-200 shadow-xs grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
                  <div>
                    <label className="block font-bold text-neutral-700 mb-1">Code</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. LAT-001"
                      value={newMatCode}
                      onChange={(e) => setNewMatCode(e.target.value)}
                      className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-emerald-600 outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-bold text-neutral-700 mb-1">Material Description / Name</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. 100% Polyester Mesh"
                      value={newMatDesc}
                      onChange={(e) => setNewMatDesc(e.target.value)}
                      className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-emerald-600 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-neutral-700 mb-1">Category</label>
                    <input
                      type="text"
                      placeholder="Fabric / Accessory"
                      value={newMatCat}
                      onChange={(e) => setNewMatCat(e.target.value)}
                      className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-emerald-600 outline-none"
                    />
                  </div>
                  <div>
                    <button
                      type="submit"
                      className="w-full bg-emerald-800 hover:bg-emerald-900 text-white font-bold py-2 rounded-lg flex items-center justify-center gap-1.5 shadow-sm transition-colors"
                    >
                      <Plus className="w-4 h-4" /> Add Material
                    </button>
                  </div>
                </form>

                {/* Materials Table */}
                <div className="bg-white rounded-xl border border-neutral-200 overflow-hidden shadow-xs">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-neutral-100 text-neutral-700 font-bold border-b border-neutral-200">
                        <th className="p-3">Code</th>
                        <th className="p-3">Description</th>
                        <th className="p-3">Category</th>
                        <th className="p-3">Supplier</th>
                        <th className="p-3 text-center">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-200">
                      {localMaterials.slice(0, 100).map((mat) => (
                        <tr key={mat.id} className="hover:bg-neutral-50 transition-colors">
                          <td className="p-3 font-mono font-bold text-emerald-900">{mat.code}</td>
                          <td className="p-3 font-medium text-neutral-900">{mat.description || mat.name}</td>
                          <td className="p-3 text-neutral-600">{mat.category || 'Fabric'}</td>
                          <td className="p-3 text-neutral-600">{mat.supplier || '-'}</td>
                          <td className="p-3 text-center">
                            <button
                              type="button"
                              onClick={() => handleDeleteMaterial(mat.id)}
                              className="p-1.5 text-neutral-400 hover:text-rose-600 rounded hover:bg-rose-50 transition-colors"
                              title="Delete Material"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* BODY PARTS TAB */}
            {activeTab === 'bodyParts' && (
              <div className="space-y-5">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-base font-bold text-neutral-900">Standard Product Components</h3>
                    <p className="text-neutral-500">Manage standard garment locations and product components (e.g., Backhand, Palm, Cuff).</p>
                  </div>
                </div>

                <form onSubmit={handleAddBodyPart} className="bg-white p-4 rounded-xl border border-neutral-200 shadow-xs flex gap-3 items-end">
                  <div className="flex-1">
                    <label className="block font-bold text-neutral-700 mb-1">Component Name</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Backhand"
                      value={newPartName}
                      onChange={(e) => setNewPartName(e.target.value)}
                      className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-emerald-600 outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    className="bg-emerald-800 hover:bg-emerald-900 text-white font-bold px-5 py-2 rounded-lg flex items-center gap-1.5 shadow-sm transition-colors"
                  >
                    <Plus className="w-4 h-4" /> Add Component
                  </button>
                </form>

                <div className="bg-white rounded-xl border border-neutral-200 overflow-hidden shadow-xs p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {localBodyParts.map((part) => (
                    <div key={part.id} className="flex items-center justify-between p-3 bg-neutral-50 border border-neutral-200 rounded-lg">
                      <span className="font-semibold text-neutral-800">{part.name}</span>
                      <button
                        type="button"
                        onClick={() => handleDeleteBodyPart(part.id)}
                        className="text-neutral-400 hover:text-rose-600 p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* PROCESSES TAB */}
            {activeTab === 'processes' && (
              <div className="space-y-5">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-base font-bold text-neutral-900">Standard Processes Master</h3>
                    <p className="text-neutral-500">Manage standard manufacturing and decoration processes (e.g., Screen Printing, Embroidery).</p>
                  </div>
                </div>

                <form onSubmit={handleAddProcess} className="bg-white p-4 rounded-xl border border-neutral-200 shadow-xs flex gap-3 items-end">
                  <div className="flex-1">
                    <label className="block font-bold text-neutral-700 mb-1">Process Name</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Sublimation Printing"
                      value={newProcName}
                      onChange={(e) => setNewProcName(e.target.value)}
                      className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-emerald-600 outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    className="bg-emerald-800 hover:bg-emerald-900 text-white font-bold px-5 py-2 rounded-lg flex items-center gap-1.5 shadow-sm transition-colors"
                  >
                    <Plus className="w-4 h-4" /> Add Process
                  </button>
                </form>

                <div className="bg-white rounded-xl border border-neutral-200 overflow-hidden shadow-xs p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {localProcesses.map((proc) => (
                    <div key={proc.id} className="flex items-center justify-between p-3 bg-neutral-50 border border-neutral-200 rounded-lg">
                      <span className="font-semibold text-neutral-800">{proc.name}</span>
                      <button
                        type="button"
                        onClick={() => handleDeleteProcess(proc.id)}
                        className="text-neutral-400 hover:text-rose-600 p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* DOCUMENTS / TDS LIBRARY TAB */}
            {activeTab === 'documents' && (
              <div className="space-y-5">
                <div>
                  <h3 className="text-base font-bold text-neutral-900">TDS Library Archive</h3>
                  <p className="text-neutral-500">Every saved Technical Data Sheet is stored securely in Firebase Firestore with all sheets and settings.</p>
                </div>

                <div className="bg-white rounded-xl border border-neutral-200 overflow-hidden shadow-xs divide-y divide-neutral-200">
                  {savedDocuments.filter((d) => !d.isDeleted).length === 0 ? (
                    <div className="p-12 text-center text-neutral-400">No saved documents in library.</div>
                  ) : (
                    savedDocuments.filter((d) => !d.isDeleted).map((doc) => (
                      <div key={doc.id} className="p-4 flex items-center justify-between hover:bg-neutral-50 transition-colors">
                        <div>
                          <h4 className="font-bold text-sm text-neutral-900">{doc.title}</h4>
                          <p className="text-xs text-neutral-500 mt-0.5">
                            Last Modified: {new Date(doc.lastModified || doc.createdAt).toLocaleString()} • {doc.sections.length} Sections
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmConfig({
                              isOpen: true,
                              title: 'Delete Saved Document',
                              message: `Are you sure you want to permanently delete the saved Technical Data Sheet "${doc.title}"? This will permanently remove it from the library.`,
                              confirmLabel: 'Delete',
                              isDanger: true,
                              onConfirm: () => {
                                onDeleteSavedDocument(doc.id);
                                showToast('Document deleted');
                              },
                            });
                          }}
                          className="px-3 py-1.5 text-rose-600 hover:bg-rose-50 rounded font-semibold transition-colors flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Delete
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* PERMISSIONS TAB */}
            {activeTab === 'permissions' && (
              <div className="space-y-5">
                <div>
                  <h3 className="text-base font-bold text-neutral-900">Roles & Access Control (RBAC)</h3>
                  <p className="text-neutral-500">Manage user privileges, admin locks, and security policies.</p>
                </div>

                <div className="bg-white p-6 rounded-xl border border-neutral-200 shadow-xs space-y-4">
                  <div className="flex items-center justify-between p-4 bg-emerald-50 border border-emerald-200 rounded-xl">
                    <div className="flex items-center gap-3">
                      <Shield className="w-6 h-6 text-emerald-800" />
                      <div>
                        <h4 className="font-bold text-sm text-emerald-950">Current Logged-In User Profile</h4>
                        <p className="text-xs text-emerald-800">{userProfile?.email} • <strong className="uppercase">{userProfile?.role}</strong></p>
                      </div>
                    </div>
                    <span className="bg-emerald-800 text-white text-xs font-bold px-3 py-1 rounded-full">
                      Active Session
                    </span>
                  </div>

                  <div className="text-xs text-neutral-600 space-y-2 pt-2">
                    <p><strong>Administrator Privileges:</strong> Can edit Master Materials, manage database schema, delete saved library archives, and configure system settings.</p>
                    <p><strong>Standard User Privileges:</strong> Can create, edit, print, export, and save Technical Data Sheets.</p>
                  </div>
                </div>
              </div>
            )}

            {/* SYSTEM SETTINGS & BACKUPS TAB */}
            {activeTab === 'system' && (
              <div className="space-y-5">
                <div>
                  <h3 className="text-base font-bold text-neutral-900">System Settings & Data Backups</h3>
                  <p className="text-neutral-500">Export database backups or restore default factory states.</p>
                </div>

                <div className="bg-white p-6 rounded-xl border border-neutral-200 shadow-xs space-y-4">
                  <div className="flex items-center justify-between p-4 bg-neutral-100 rounded-xl">
                    <div>
                      <h4 className="font-bold text-sm text-neutral-900">Export Complete Database Backup (JSON)</h4>
                      <p className="text-xs text-neutral-500">Download a complete backup of all materials, product components, and processes.</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const data = {
                          materials,
                          bodyParts,
                          processes,
                          savedDocuments,
                          settings,
                          exportDate: new Date().toISOString()
                        };
                        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `autotds_complete_backup_${new Date().toISOString().slice(0, 10)}.json`;
                        a.click();
                        showToast('Backup exported successfully');
                      }}
                      className="px-4 py-2 bg-neutral-900 hover:bg-neutral-800 text-white rounded-lg font-bold shadow-sm"
                    >
                      Download Backup
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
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
};
