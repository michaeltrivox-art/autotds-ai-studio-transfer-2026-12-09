import React from 'react';
import { 
  LayoutDashboard, 
  FileText, 
  Database, 
  FolderOpen, 
  Image as ImageIcon, 
  Trash2, 
  Puzzle,
  Settings,
  Layers,
  Shield
} from 'lucide-react';
import { useAuth } from './AuthContext';

interface AppSidebarProps {
  activeTab: 'dashboard' | 'tds' | 'library' | 'materials' | 'bodyParts' | 'processes' | 'images' | 'trash' | 'settings';
  onTabChange: (tab: 'dashboard' | 'tds' | 'library' | 'materials' | 'bodyParts' | 'processes' | 'images' | 'trash' | 'settings') => void;
  materialCount: number;
  savedCount: number;
  trashCount: number;
  onOpenSettings: () => void;
  bodyPartCount?: number;
  processCount?: number;
}

export function AppSidebar({
  activeTab,
  onTabChange,
  materialCount,
  savedCount,
  trashCount,
  onOpenSettings,
  bodyPartCount = 0,
  processCount = 0
}: AppSidebarProps) {
  const { canAccessModule } = useAuth();

  const hasAnyTdsModule = ['tds', 'library', 'materials', 'bodyParts', 'processes', 'images', 'trash'].some((mod) => canAccessModule(mod));

  return (
    <aside className="w-64 bg-[#10172a] text-white flex flex-col justify-between shrink-0 select-none print:hidden h-screen sticky top-0 border-r border-neutral-800 z-30">
      <div className="p-5 space-y-6">
        {/* Logo Brand */}
        <div 
          onClick={() => canAccessModule('dashboard') && onTabChange('dashboard')} 
          className={`flex items-center gap-3 px-2 group ${canAccessModule('dashboard') ? 'cursor-pointer' : 'cursor-default'}`}
        >
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500 to-emerald-700 flex items-center justify-center font-black text-white text-sm shadow-md tracking-tighter group-hover:scale-105 transition-transform">
            SG
          </div>
          <div>
            <h2 className="font-black text-sm tracking-wide uppercase">SPOGEN</h2>
            <p className="text-[10px] text-emerald-400 font-bold uppercase tracking-widest">ENTERPRISE</p>
          </div>
        </div>

        {/* Navigation Links organized into 3 core modules + Dashboard */}
        <nav className="space-y-2">
          {canAccessModule('dashboard') && (
            <button
              type="button"
              onClick={() => onTabChange('dashboard')}
              className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'dashboard'
                  ? 'bg-gradient-to-r from-blue-600 to-blue-700 text-white shadow-md'
                  : 'text-neutral-400 hover:text-white hover:bg-neutral-800/60'
              }`}
            >
              <LayoutDashboard className="w-4 h-4" />
              <span>Dashboard</span>
            </button>
          )}

          {/* Module 1: TDS Section */}
          {hasAnyTdsModule && (
          <div className="pt-2">
            <p className="px-3.5 pb-1.5 text-[10px] font-black uppercase tracking-widest text-emerald-400">TDS Module</p>
            <div className="space-y-1">
              {canAccessModule('tds') && (
                <button
                  type="button"
                  onClick={() => onTabChange('tds')}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    activeTab === 'tds'
                      ? 'bg-emerald-700 text-white shadow-md'
                      : 'text-neutral-400 hover:text-white hover:bg-neutral-800/60'
                  }`}
                >
                  <FileText className="w-4 h-4 text-emerald-400" />
                  <span>TDS Studio</span>
                </button>
              )}

              {canAccessModule('library') && (
                <button
                  type="button"
                  onClick={() => onTabChange('library')}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    activeTab === 'library'
                      ? 'bg-emerald-700 text-white shadow-md'
                      : 'text-neutral-400 hover:text-white hover:bg-neutral-800/60'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <FolderOpen className="w-4 h-4 text-emerald-400" />
                    <span>TDS Library</span>
                  </div>
                  <span className="text-[10px] bg-neutral-800 px-2 py-0.5 rounded text-neutral-400">{savedCount}</span>
                </button>
              )}

              {canAccessModule('materials') && (
                <button
                  type="button"
                  onClick={() => onTabChange('materials')}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    activeTab === 'materials'
                      ? 'bg-emerald-700 text-white shadow-md'
                      : 'text-neutral-400 hover:text-white hover:bg-neutral-800/60'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Database className="w-4 h-4 text-emerald-400" />
                    <span>Materials Library</span>
                  </div>
                  <span className="text-[10px] bg-neutral-800 px-2 py-0.5 rounded text-neutral-400">{materialCount}</span>
                </button>
              )}

              {canAccessModule('bodyParts') && (
                <button
                  type="button"
                  onClick={() => onTabChange('bodyParts')}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    activeTab === 'bodyParts'
                      ? 'bg-emerald-700 text-white shadow-md'
                      : 'text-neutral-400 hover:text-white hover:bg-neutral-800/60'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Puzzle className="w-4 h-4 text-emerald-400" />
                    <span>Product Components</span>
                  </div>
                  <span className="text-[10px] bg-neutral-800 px-2 py-0.5 rounded text-neutral-400">{bodyPartCount}</span>
                </button>
              )}

              {canAccessModule('processes') && (
                <button
                  type="button"
                  onClick={() => onTabChange('processes')}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    activeTab === 'processes'
                      ? 'bg-emerald-700 text-white shadow-md'
                      : 'text-neutral-400 hover:text-white hover:bg-neutral-800/60'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Settings className="w-4 h-4 text-emerald-400" />
                    <span>Processes</span>
                  </div>
                  <span className="text-[10px] bg-neutral-800 px-2 py-0.5 rounded text-neutral-400">{processCount}</span>
                </button>
              )}



              {canAccessModule('trash') && (
                <button
                  type="button"
                  onClick={() => onTabChange('trash')}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    activeTab === 'trash'
                      ? 'bg-emerald-700 text-white shadow-md'
                      : 'text-neutral-400 hover:text-white hover:bg-neutral-800/60'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Trash2 className="w-4 h-4 text-emerald-400" />
                    <span>Trash Bin</span>
                  </div>
                  {trashCount > 0 && <span className="text-[10px] bg-rose-500 text-white px-1.5 py-0.5 rounded font-bold">{trashCount}</span>}
                </button>
              )}
            </div>
          </div>
          )}

          {canAccessModule('settings') && (
            <div className="pt-2">
              <p className="px-3.5 pb-1.5 text-[10px] font-black uppercase tracking-widest text-slate-400">Administration</p>
              <button
                type="button"
                onClick={onOpenSettings}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  activeTab === 'settings'
                    ? 'bg-emerald-700 text-white shadow-md'
                    : 'text-neutral-400 hover:text-white hover:bg-neutral-800/60'
                }`}
              >
                <Shield className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Settings & Access Control</span>
              </button>
            </div>
          )}

        </nav>
      </div>

      {/* Sidebar Footer */}
      <div className="p-5 border-t border-neutral-800/80 space-y-4">
          <div className="flex items-center gap-3 px-2 pt-2 border-t border-neutral-800/60 text-[11px] text-neutral-500 font-medium">
            <div className="w-6 h-6 rounded bg-neutral-800 flex items-center justify-center font-bold text-neutral-300 text-[10px]">
              SG
            </div>
            <span>Version 1.0.0</span>
          </div>
        </div>
      </aside>
  );
}
