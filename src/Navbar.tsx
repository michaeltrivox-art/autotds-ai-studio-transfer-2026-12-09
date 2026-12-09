import { useState } from 'react';
import {
  FileText,
  Layers,
  Puzzle,
  FolderOpen,
  Settings,
  Download,
  FileSpreadsheet,
  Printer,
  Plus,
  Save,
  Check,
  Sparkles,
} from 'lucide-react';

interface NavbarProps {
  activeTab: 'tds' | 'library' | 'materials' | 'bodyParts' | 'processes';
  onTabChange: (tab: 'tds' | 'library' | 'materials' | 'bodyParts' | 'processes') => void;
  materialCount: number;
  bodyPartCount: number;
  processCount: number;
  savedCount: number;
  onOpenSavedModal: () => void;
  onOpenSettings: () => void;
  onExportPdf: () => void;
  onExportAllPdf: () => void;
  onExportExcel: () => void;
  onPrint: () => void;
  onSave: () => void;
  onNewTds: () => void;
  onAddSheet: () => void;
  isExportingPdf: boolean;
  isSaved: boolean;
}

export function Navbar({
  activeTab,
  onTabChange,
  materialCount,
  bodyPartCount,
  processCount,
  savedCount,
  onOpenSavedModal,
  onOpenSettings,
  onExportPdf,
  onExportAllPdf,
  onExportExcel,
  onPrint,
  onSave,
  onNewTds,
  onAddSheet,
  isExportingPdf,
  isSaved,
}: NavbarProps) {
  const [showPdfDropdown, setShowPdfDropdown] = useState(false);
  return (
    <header className="w-full bg-[#171717] text-white border-b border-neutral-800 sticky top-0 z-40 shadow-md select-none print:hidden">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2">
        {/* Brand / Logo */}
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-emerald-600 flex items-center justify-center font-black text-white text-sm shadow-xs tracking-tighter">
            TDS
          </div>
          <div>
            <span className="font-extrabold text-sm sm:text-base tracking-tight text-white flex items-center gap-1.5">
              AutoTDS
              <span className="bg-emerald-500/20 text-emerald-400 text-[10px] font-bold px-1.5 py-0.2 rounded border border-emerald-500/30">
                PRO
              </span>
            </span>
            <span className="text-[10px] text-neutral-400 hidden md:block leading-none">
              Automated Data Sheet & Materials Library
            </span>
          </div>
        </div>

        {/* Center Tabs Navigation */}
        <nav className="flex items-center gap-1 bg-neutral-900/90 p-1 rounded-lg border border-neutral-800">
          <button
            type="button"
            onClick={() => onTabChange('tds')}
            className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors flex items-center gap-1.5 ${
              activeTab === 'tds'
                ? 'bg-emerald-700 text-white shadow-xs'
                : 'text-neutral-300 hover:text-white hover:bg-neutral-800'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>TDS Generator</span>
          </button>

          <button
            type="button"
            onClick={() => onTabChange('library')}
            className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors flex items-center gap-1.5 ${
              activeTab === 'library'
                ? 'bg-emerald-700 text-white shadow-xs'
                : 'text-neutral-300 hover:text-white hover:bg-neutral-800'
            }`}
          >
            <FolderOpen className="w-3.5 h-3.5 text-emerald-400" />
            <span>TDS Library</span>
            <span className="bg-neutral-800 text-emerald-400 text-[10px] font-mono px-1 rounded">
              {savedCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onTabChange('materials')}
            className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors flex items-center gap-1.5 ${
              activeTab === 'materials'
                ? 'bg-emerald-700 text-white shadow-xs'
                : 'text-neutral-300 hover:text-white hover:bg-neutral-800'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Materials Library</span>
            <span className="bg-neutral-800 text-emerald-400 text-[10px] font-mono px-1 rounded">
              {materialCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onTabChange('bodyParts')}
            className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors flex items-center gap-1.5 ${
              activeTab === 'bodyParts'
                ? 'bg-emerald-700 text-white shadow-xs'
                : 'text-neutral-300 hover:text-white hover:bg-neutral-800'
            }`}
          >
            <Puzzle className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Product Components</span>
            <span className="bg-neutral-800 text-emerald-400 text-[10px] font-mono px-1 rounded">
              {bodyPartCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onTabChange('processes')}
            className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors flex items-center gap-1.5 ${
              activeTab === 'processes'
                ? 'bg-emerald-700 text-white shadow-xs'
                : 'text-neutral-300 hover:text-white hover:bg-neutral-800'
            }`}
          >
            <Settings className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Processes</span>
            <span className="bg-neutral-800 text-emerald-400 text-[10px] font-mono px-1 rounded">
              {processCount}
            </span>
          </button>
        </nav>

        {/* Right Actions Bar */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Saved Documents Drawer */}
          <button
            type="button"
            onClick={onOpenSavedModal}
            className="px-2.5 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors"
            title="Open Saved TDS Sheets Library"
          >
            <FolderOpen className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden md:inline">Saved Sheets</span>
            {savedCount > 0 && (
              <span className="bg-emerald-600 text-white text-[10px] font-mono px-1.5 py-0.2 rounded-full">
                {savedCount}
              </span>
            )}
          </button>

          {/* Quick Actions for active TDS */}
          {activeTab === 'tds' && (
            <>
              {/* Export PDF Dropdown */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowPdfDropdown(!showPdfDropdown)}
                  disabled={isExportingPdf}
                  className="px-2.5 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors"
                  title="Export PDF options"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="hidden lg:inline">{isExportingPdf ? 'Generating...' : 'PDF ▾'}</span>
                </button>

                {showPdfDropdown && (
                  <div className="absolute right-0 mt-2 w-56 bg-white rounded-xl shadow-2xl border border-neutral-200 py-1.5 z-50 text-neutral-800 text-xs font-medium">
                    <button
                      type="button"
                      onClick={() => {
                        setShowPdfDropdown(false);
                        onExportPdf();
                      }}
                      className="w-full text-left px-4 py-2 hover:bg-neutral-100 flex items-center gap-2 font-semibold text-neutral-900 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Export Current Sheet PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowPdfDropdown(false);
                        onExportAllPdf();
                      }}
                      className="w-full text-left px-4 py-2 hover:bg-neutral-100 flex items-center gap-2 font-semibold text-emerald-700 border-t border-neutral-100 cursor-pointer"
                    >
                      <Layers className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Export All Sheets (Combined PDF)</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Export Excel */}
              <button
                type="button"
                onClick={onExportExcel}
                className="px-2.5 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors"
                title="Export complete TDS to Excel (.xlsx)"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                <span className="hidden lg:inline">Excel</span>
              </button>

              {/* Print */}
              <button
                type="button"
                onClick={onPrint}
                className="p-1.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 rounded-lg"
                title="Print TDS Document"
              >
                <Printer className="w-3.5 h-3.5" />
              </button>

              {/* Save Button */}
              <button
                type="button"
                onClick={onSave}
                className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors"
                title="Save current sheet"
              >
                {isSaved ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">{isSaved ? 'Saved' : 'Save'}</span>
              </button>

              {/* Add New Sheet Button */}
              <button
                type="button"
                onClick={onAddSheet}
                className="p-1.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-lg"
                title="Add New Sheet to Workbook"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </>
          )}

          {/* Quick Action for Materials Master */}
          {activeTab === 'materials' && (
            <button
              type="button"
              onClick={onExportExcel}
              className="px-2.5 py-1.5 bg-emerald-800 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-xs"
              title="Export exact Materials Library Excel Workbook (.xlsx)"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-300" />
              <span>Export Excel</span>
            </button>
          )}

          {/* Settings Button */}
          <button
            type="button"
            onClick={onOpenSettings}
            className="p-1.5 text-neutral-400 hover:text-white hover:bg-neutral-800 rounded-lg transition-colors"
            title="App Settings & Color Customizer"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
