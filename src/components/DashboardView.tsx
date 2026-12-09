import React from 'react';
import { TdsDocument, MaterialItem, BodyPartItem, ProcessItem } from '../types';
import {
  FolderOpen,
  Trash2,
  FileText,
  Database,
  Image as ImageIcon,
  Settings,
  ArrowRight,
  Clock,
  Puzzle,
  Printer,
} from 'lucide-react';
import { useAuth } from './AuthContext';
import { getRoleDisplayName } from './Settings/rbacConfig';

interface DashboardViewProps {
  currentDocument: TdsDocument;
  savedDocuments: TdsDocument[];
  workbookSheets: TdsDocument[];
  materials: MaterialItem[];
  bodyParts: BodyPartItem[];
  processes: ProcessItem[];
  onLoadDocument: (doc: TdsDocument) => void;
  onTabChange: (tab: 'dashboard' | 'tds' | 'library' | 'materials' | 'bodyParts' | 'processes' | 'trash') => void;
  onOpenSettings: () => void;
  onOpenAuditLog: () => void;
  onOpenSavedModal: () => void;
  onAddSheet: () => void;
}

interface SidebarModuleCard {
  id: 'tds' | 'library' | 'materials' | 'bodyParts' | 'processes' | 'trash';
  title: string;
  description: string;
  count: number;
  unit: string;
  stat1Label: string;
  stat1Value: string | number;
  stat2Label: string;
  stat2Value: string | number;
  actionLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  topBarGradient: string;
  surfaceTint: string;
  hoverGlow: string;
  iconBoxClass: string;
  ctaClass: string;
}

export function DashboardView({
  currentDocument,
  savedDocuments,
  workbookSheets,
  materials,
  bodyParts,
  processes,
  onTabChange,
}: DashboardViewProps) {
  const { userProfile, roles, canAccessModule, hasModulePermission } = useAuth();
  const canPrintDashboard = hasModulePermission('dashboard', 'print');

  const activeDocs = savedDocuments.filter((d) => !d.isDeleted);
  const trashDocs = savedDocuments.filter((d) => Boolean(d.isDeleted));
  const artworkCount = currentDocument.images?.length || 0;
  const activeSheetName = currentDocument.sheetName || 'Formate 1';
  const activeMaterialsCount = materials.filter((m) => !m.isDeleted).length;
  const materialCategoriesCount = new Set(materials.map((m) => m.category).filter(Boolean)).size;
  const bodyPartGroupsCount = new Set(bodyParts.map((b) => b.category).filter(Boolean)).size;
  const processGroupsCount = new Set(processes.map((p) => p.category).filter(Boolean)).size;

  const currentDateStr = new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date());

  const allModuleCards: SidebarModuleCard[] = [
    {
      id: 'tds',
      title: 'TDS Studio',
      description: 'Create, edit, and export multi-sheet Technical Data Sheets in Excel and PDF.',
      count: workbookSheets.length,
      unit: workbookSheets.length === 1 ? 'Sheet' : 'Sheets',
      stat1Label: 'Active Sheet',
      stat1Value: activeSheetName,
      stat2Label: 'Sections',
      stat2Value: currentDocument.sections?.length || 0,
      actionLabel: 'Open TDS Studio',
      icon: FileText,
      topBarGradient: 'from-emerald-500 via-emerald-600 to-teal-600',
      surfaceTint: 'from-emerald-50/50 via-white to-white',
      hoverGlow: 'bg-emerald-500/14',
      iconBoxClass: 'bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-emerald-600/25',
      ctaClass:
        'bg-emerald-50/90 text-emerald-800 border-emerald-200/80 group-hover:bg-emerald-600 group-hover:text-white group-hover:border-emerald-600',
    },
    {
      id: 'library',
      title: 'TDS Library',
      description: 'Browse saved TDS archives, duplicate articles, and restore previous revisions.',
      count: activeDocs.length,
      unit: activeDocs.length === 1 ? 'Record' : 'Records',
      stat1Label: 'Active',
      stat1Value: activeDocs.length,
      stat2Label: 'In Trash',
      stat2Value: trashDocs.length,
      actionLabel: 'Open TDS Library',
      icon: FolderOpen,
      topBarGradient: 'from-blue-500 via-blue-600 to-indigo-600',
      surfaceTint: 'from-blue-50/50 via-white to-white',
      hoverGlow: 'bg-blue-500/14',
      iconBoxClass: 'bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-blue-600/25',
      ctaClass:
        'bg-blue-50/90 text-blue-800 border-blue-200/80 group-hover:bg-blue-600 group-hover:text-white group-hover:border-blue-600',
    },
    {
      id: 'materials',
      title: 'Materials Library',
      description: 'Manage raw material codes, specifications, suppliers, and synced Excel catalogs.',
      count: materials.length,
      unit: materials.length === 1 ? 'Material' : 'Materials',
      stat1Label: 'Active Items',
      stat1Value: activeMaterialsCount,
      stat2Label: 'Categories',
      stat2Value: materialCategoriesCount,
      actionLabel: 'Open Materials Library',
      icon: Database,
      topBarGradient: 'from-amber-500 via-amber-600 to-orange-600',
      surfaceTint: 'from-amber-50/50 via-white to-white',
      hoverGlow: 'bg-amber-500/14',
      iconBoxClass: 'bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-amber-600/25',
      ctaClass:
        'bg-amber-50/90 text-amber-800 border-amber-200/80 group-hover:bg-amber-600 group-hover:text-white group-hover:border-amber-600',
    },
    {
      id: 'bodyParts',
      title: 'Product Components',
      description: 'Maintain standardized garment and footwear product components for fast TDS autofill.',
      count: bodyParts.length,
      unit: bodyParts.length === 1 ? 'Component' : 'Components',
      stat1Label: 'Registered',
      stat1Value: bodyParts.length,
      stat2Label: 'Groups',
      stat2Value: bodyPartGroupsCount || 1,
      actionLabel: 'Open Product Components',
      icon: Puzzle,
      topBarGradient: 'from-violet-500 via-purple-600 to-indigo-600',
      surfaceTint: 'from-violet-50/50 via-white to-white',
      hoverGlow: 'bg-violet-500/14',
      iconBoxClass: 'bg-gradient-to-br from-violet-500 to-purple-600 text-white shadow-violet-600/25',
      ctaClass:
        'bg-violet-50/90 text-violet-800 border-violet-200/80 group-hover:bg-violet-600 group-hover:text-white group-hover:border-violet-600',
    },
    {
      id: 'processes',
      title: 'Processes',
      description: 'Configure manufacturing, stitching, printing, and finishing operations.',
      count: processes.length,
      unit: processes.length === 1 ? 'Process' : 'Processes',
      stat1Label: 'Registered',
      stat1Value: processes.length,
      stat2Label: 'Groups',
      stat2Value: processGroupsCount || 1,
      actionLabel: 'Open Processes',
      icon: Settings,
      topBarGradient: 'from-teal-500 via-cyan-600 to-sky-600',
      surfaceTint: 'from-teal-50/50 via-white to-white',
      hoverGlow: 'bg-teal-500/14',
      iconBoxClass: 'bg-gradient-to-br from-teal-500 to-cyan-600 text-white shadow-teal-600/25',
      ctaClass:
        'bg-teal-50/90 text-teal-800 border-teal-200/80 group-hover:bg-teal-600 group-hover:text-white group-hover:border-teal-600',
    },

    {
      id: 'trash',
      title: 'Trash Bin',
      description: 'Review soft-deleted TDS records, restore items safely, or permanently clear archives.',
      count: trashDocs.length,
      unit: 'Deleted',
      stat1Label: 'Recoverable',
      stat1Value: trashDocs.length,
      stat2Label: 'Library Active',
      stat2Value: activeDocs.length,
      actionLabel: 'Open Trash Bin',
      icon: Trash2,
      topBarGradient: 'from-rose-500 via-rose-600 to-red-600',
      surfaceTint: 'from-rose-50/45 via-white to-white',
      hoverGlow: 'bg-rose-500/14',
      iconBoxClass: 'bg-gradient-to-br from-rose-500 to-red-600 text-white shadow-rose-600/25',
      ctaClass:
        'bg-rose-50/90 text-rose-800 border-rose-200/80 group-hover:bg-rose-600 group-hover:text-white group-hover:border-rose-600',
    },
  ];

  const visibleCards = allModuleCards.filter((card) => canAccessModule(card.id));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-7 animate-in fade-in duration-300">
      {/* Workspace Header */}
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-slate-200/80">
        <div className="space-y-1">
          <div className="text-xs font-semibold text-emerald-700 flex items-center gap-2">
            <span>Signed in as {userProfile?.displayName || userProfile?.username || 'User'}</span>
            <span className="text-slate-300">•</span>
            <span>{getRoleDisplayName(userProfile?.role, roles)}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight text-balance">
            Spogen Enterprise Workspace
          </h1>
          <p className="text-sm text-slate-600 font-normal">
            Showing {visibleCards.length} authorized {visibleCards.length === 1 ? 'module' : 'modules'} assigned to your account.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start md:self-auto shrink-0">
          {canPrintDashboard && (
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer print:hidden"
              title="Print Dashboard Summary"
            >
              <Printer className="w-3.5 h-3.5 text-neutral-600" />
              <span>Print Summary</span>
            </button>
          )}

          <div className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 bg-white px-4 py-2 rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)] tabular-nums whitespace-nowrap">
            <Clock className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>{currentDateStr}</span>
          </div>
        </div>
      </header>

      {/* Main Dashboard Modules Grid */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="text-base font-bold text-slate-900 tracking-tight">
            Workspace Modules
          </h2>
          <span className="text-xs font-medium text-slate-500 tabular-nums">
            {visibleCards.length} {visibleCards.length === 1 ? 'Module' : 'Modules'}
          </span>
        </div>

        {visibleCards.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <h3 className="text-sm font-bold text-slate-900">No Workspace Modules Assigned</h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Your account currently has no workspace modules enabled. Contact an Administrator to assign module permissions.
            </p>
          </div>
        ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-6">
          {visibleCards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => onTabChange(card.id)}
                className={`group relative rounded-2xl bg-gradient-to-b ${card.surfaceTint} border border-slate-200/90 p-6 sm:p-7 min-h-[280px] flex flex-col justify-between text-left shadow-[0_4px_14px_-4px_rgba(15,23,42,0.06),0_1px_3px_rgba(15,23,42,0.04)] hover:shadow-[0_22px_44px_-14px_rgba(15,23,42,0.14)] hover:border-slate-300 hover:-translate-y-0.5 transition-all duration-200 ease-out cursor-pointer overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2`}
              >
                {/* Top Gradient Accent Bar */}
                <div
                  className={`pointer-events-none absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r ${card.topBarGradient}`}
                />

                {/* Soft Corner Ambient Glow on Hover */}
                <div
                  className={`pointer-events-none absolute -top-14 -right-14 w-40 h-40 rounded-full ${card.hoverGlow} blur-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-300`}
                />

                {/* Header Row: Icon & Hero Count */}
                <div className="relative w-full space-y-5">
                  <div className="flex items-start justify-between gap-4">
                    <div
                      className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 shadow-lg group-hover:scale-105 transition-transform duration-200 ${card.iconBoxClass}`}
                    >
                      <Icon className="w-7 h-7" />
                    </div>

                    <div className="text-right leading-none pt-1">
                      <div className="text-3xl font-bold text-slate-900 font-mono tabular-nums tracking-tight">
                        {card.count}
                      </div>
                      <div className="text-xs font-medium text-slate-500 mt-1">
                        {card.unit}
                      </div>
                    </div>
                  </div>

                  {/* Module Title & Description */}
                  <div>
                    <h3 className="text-xl font-bold text-slate-900 tracking-tight group-hover:text-slate-950">
                      {card.title}
                    </h3>
                    <p className="text-[13px] text-slate-600 leading-relaxed mt-1.5">
                      {card.description}
                    </p>
                  </div>

                  {/* Structured Live Statistics */}
                  <div className="grid grid-cols-2 gap-4 pt-3.5 border-t border-slate-200/70">
                    <div className="min-w-0">
                      <div className="text-[11px] font-medium text-slate-500">
                        {card.stat1Label}
                      </div>
                      <div className="text-sm font-semibold text-slate-900 font-mono tabular-nums truncate mt-0.5">
                        {card.stat1Value}
                      </div>
                    </div>
                    <div className="min-w-0 pl-4 border-l border-slate-200/70">
                      <div className="text-[11px] font-medium text-slate-500">
                        {card.stat2Label}
                      </div>
                      <div className="text-sm font-semibold text-slate-900 font-mono tabular-nums truncate mt-0.5">
                        {card.stat2Value}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Quick Action Button */}
                <div className="relative mt-5 w-full">
                  <div
                    className={`w-full px-4 py-2.5 rounded-xl border text-xs font-bold flex items-center justify-between gap-2 transition-all duration-200 ${card.ctaClass}`}
                  >
                    <span className="whitespace-nowrap">{card.actionLabel}</span>
                    <ArrowRight className="w-4 h-4 shrink-0 group-hover:translate-x-0.5 transition-transform duration-200" />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
        )}
      </section>
    </div>
  );
}
