import React, { useState } from 'react';
import { ChevronDown, Cloud, CloudOff, LogOut, LockKeyhole, Shield } from 'lucide-react';
import { useAuth } from './AuthContext';
import { LoginSettingsModal } from './LoginSettingsModal';
import { getRoleDisplayName } from './Settings/rbacConfig';
import { PredictiveSuggestionSearch } from './PredictiveSuggestionSearch';
import { BodyPartItem, CategoryItem, CustomerItem, MaterialItem, ProcessItem, TdsDocument } from '../types';

interface TopHeaderProps {
  searchTerm: string;
  onSearchChange: (term: string) => void;
  activeTab: string;
  onOpenSettings: () => void;
  onAddUserClick?: () => void;
  savedDocuments?: TdsDocument[];
  currentDocument?: TdsDocument | null;
  materials?: MaterialItem[];
  bodyParts?: BodyPartItem[];
  processes?: ProcessItem[];
  customers?: CustomerItem[];
  categories?: CategoryItem[];
}

export function TopHeader({
  searchTerm,
  onSearchChange,
  activeTab,
  onOpenSettings,
  onAddUserClick,
  savedDocuments,
  currentDocument,
  materials,
  bodyParts,
  processes,
  customers,
  categories,
}: TopHeaderProps) {
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [showLoginSettings, setShowLoginSettings] = useState(false);
  const [cloudConnecting, setCloudConnecting] = useState(false);
  const { userProfile, isAdmin, roles, isCloudConnected, cloudEmail, connectGoogleCloudSync, logout } = useAuth();

  if (!userProfile) {
    return (
      <header className="w-full bg-white border-b border-neutral-200 h-16 sticky top-0 z-30 px-4 sm:px-8 flex items-center justify-between shadow-2xs print:hidden">
        <div className="text-xs text-neutral-400 font-medium">Authenticating...</div>
      </header>
    );
  }

  return (
    <header className="w-full bg-white border-b border-neutral-200 h-16 sticky top-0 z-30 px-4 sm:px-8 flex items-center justify-between shadow-2xs print:hidden">
      {/* Search Bar with Predictive Suggestions */}
      <div className="w-full max-w-md">
        <PredictiveSuggestionSearch
          value={searchTerm}
          onChange={onSearchChange}
          placeholder="Search TDS, materials, customers, artwork..."
          savedDocuments={savedDocuments}
          currentDocument={currentDocument}
          materials={materials}
          bodyParts={bodyParts}
          processes={processes}
          customers={customers}
          categories={categories}
        />
      </div>

      {/* Right User & Cloud Status Controls */}
      <div className="flex items-center gap-3 sm:gap-4">
        {/* Cloud Sync Status Badge */}
        {isCloudConnected ? (
          <div 
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold"
            title={`Connected to Firebase Firestore Cloud Vault${cloudEmail ? ` (${cloudEmail})` : ''}`}
          >
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <Cloud className="w-3.5 h-3.5 text-emerald-600" />
            <span className="hidden md:inline text-[11px]">Cloud Synced</span>
          </div>
        ) : (
          <button
            type="button"
            disabled={cloudConnecting}
            onClick={async () => {
              setCloudConnecting(true);
              try {
                await connectGoogleCloudSync();
              } catch (err) {
                console.warn('Cloud sync sign-in closed or unavailable:', err);
              } finally {
                setCloudConnecting(false);
              }
            }}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-neutral-700 border border-neutral-300 text-xs font-medium transition-colors cursor-pointer disabled:opacity-60"
            title="Server & Local Vault active. Click to connect Google Cloud Firestore offsite backup."
          >
            <CloudOff className="w-3.5 h-3.5 text-neutral-500" />
            <span className="hidden sm:inline text-[11px]">{cloudConnecting ? 'Connecting...' : 'Local Mode'}</span>
            <span className="px-1.5 py-0.2 bg-white text-neutral-900 font-bold rounded border border-neutral-200 text-[10px]">
              {cloudConnecting ? '...' : 'Sync'}
            </span>
          </button>
        )}

        {/* Profile Dropdown Trigger */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setIsDropdownOpen(!isDropdownOpen)}
            className="flex items-center gap-2.5 pl-3 border-l border-neutral-200 cursor-pointer group focus:outline-none select-none text-left"
            title={`${userProfile.displayName || userProfile.email} (${userProfile.role.toUpperCase()})`}
          >
            {/* Logged-in user avatar */}
            <div className="w-9 h-9 rounded-full bg-emerald-800 text-white font-black flex items-center justify-center text-xs shadow-sm group-hover:bg-emerald-950 transition-colors uppercase">
              {(userProfile.displayName || userProfile.username || 'U').trim().slice(0, 2)}
            </div>
            <div className="hidden sm:flex flex-col text-left leading-tight">
              <span className="text-xs font-bold text-neutral-900 flex items-center gap-1.5">
                {userProfile.displayName || userProfile.username || 'User'}
              </span>
              <span className="text-[10px] text-neutral-500 font-medium">
                {userProfile.username ? `@${userProfile.username}` : userProfile.email} • {getRoleDisplayName(userProfile.role, roles)}
              </span>
            </div>
            <ChevronDown className={`w-3.5 h-3.5 text-neutral-400 group-hover:text-neutral-700 transition-transform ${isDropdownOpen ? 'rotate-180' : ''}`} />
          </button>

          {isDropdownOpen && (
            <>
              {/* Backdrop to close dropdown when clicking outside */}
              <div 
                className="fixed inset-0 z-40 bg-transparent" 
                onClick={() => setIsDropdownOpen(false)} 
              />
              
              <div className="absolute right-0 mt-2.5 w-64 bg-white border border-neutral-200 rounded-2xl shadow-xl z-50 animate-in fade-in slide-in-from-top-1 duration-150 py-2.5">
                {/* Header info */}
                <div className="px-4.5 py-2.5 border-b border-neutral-100 select-none space-y-0.5">
                  <p className="text-xs font-bold text-neutral-900 truncate">
                    {userProfile.displayName || userProfile.username || 'User'}
                  </p>
                  <p className="text-[11px] text-neutral-500 truncate font-mono">
                    @{userProfile.username || userProfile.email}
                  </p>
                  <p className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider pt-0.5">
                    Role: {getRoleDisplayName(userProfile.role, roles)}
                  </p>
                </div>

                {/* Dropdown Menu Items */}
                <div className="pt-2 px-1.5 space-y-1">
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsDropdownOpen(false);
                        onOpenSettings();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100 rounded-xl transition-all cursor-pointer text-left"
                    >
                      <Shield className="w-4 h-4 text-emerald-700 shrink-0" />
                      <span>Settings & Access Control</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setIsDropdownOpen(false);
                      setShowLoginSettings(true);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-xl transition-all cursor-pointer text-left"
                  >
                    <LockKeyhole className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>{isAdmin ? 'Login Settings' : 'Change Password'}</span>
                  </button>

                  <div className="border-t border-neutral-100 my-1 mx-1.5" />

                  <button
                    type="button"
                    onClick={() => {
                      setIsDropdownOpen(false);
                      logout();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50 hover:text-rose-800 rounded-xl transition-all cursor-pointer text-left"
                  >
                    <LogOut className="w-4 h-4 text-rose-500 shrink-0" />
                    <span>Sign Out & Log Out</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
      {showLoginSettings && (
        <LoginSettingsModal onClose={() => setShowLoginSettings(false)} />
      )}
    </header>
  );
}
