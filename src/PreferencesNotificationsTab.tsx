import React, { useEffect, useMemo, useState } from 'react';
import { Bell, Edit3, Plus, Save, Search, Trash2, X } from 'lucide-react';
import { AppSettings, BannerNotice } from '../../types';

interface PreferencesNotificationsTabProps {
  settings: AppSettings;
  banners: BannerNotice[];
  currentUserEmail: string;
  onSaveSettings: (updated: AppSettings) => void;
  onUpdateBanners: (updated: BannerNotice[]) => void;
  onAuditEvent: (entry: {
    module: 'Settings';
    action: string;
    details: string;
    severity?: 'info' | 'warning' | 'danger';
  }) => void;
  onNotify: (message: string) => void;
}

const THEME_SWATCHES = ['#195b24', '#0f766e', '#1d4ed8', '#334155', '#7c3aed', '#b45309'];

export function PreferencesNotificationsTab({
  settings,
  banners,
  currentUserEmail,
  onSaveSettings,
  onUpdateBanners,
  onAuditEvent,
  onNotify,
}: PreferencesNotificationsTabProps) {
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [bannerSearch, setBannerSearch] = useState('');
  const [selectedBannerIds, setSelectedBannerIds] = useState<string[]>([]);

  // Banner Modal
  const [bannerModalOpen, setBannerModalOpen] = useState(false);
  const [editingBanner, setEditingBanner] = useState<BannerNotice | null>(null);
  const [bannerTitle, setBannerTitle] = useState('');
  const [bannerMessage, setBannerMessage] = useState('');
  const [bannerType, setBannerType] = useState<BannerNotice['type']>('info');
  const [bannerActive, setBannerActive] = useState(true);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const filteredBanners = useMemo(() => {
    const q = bannerSearch.trim().toLowerCase();
    if (!q) return banners;
    return banners.filter(
      (b) => b.title.toLowerCase().includes(q) || b.message.toLowerCase().includes(q),
    );
  }, [banners, bannerSearch]);

  const handleSavePreferences = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings(draft);
    onAuditEvent({
      module: 'Settings',
      action: 'SETTINGS_SAVED',
      details: `Updated system preferences (${draft.companyName}, ${draft.unitSystem || 'Metric'}, ${draft.currency || 'USD'})`,
      severity: 'info',
    });
    onNotify('System preferences saved and applied.');
  };

  const openCreateBanner = () => {
    setEditingBanner(null);
    setBannerTitle('');
    setBannerMessage('');
    setBannerType('info');
    setBannerActive(true);
    setBannerModalOpen(true);
  };

  const openEditBanner = (banner: BannerNotice) => {
    setEditingBanner(banner);
    setBannerTitle(banner.title);
    setBannerMessage(banner.message);
    setBannerType(banner.type);
    setBannerActive(banner.isActive);
    setBannerModalOpen(true);
  };

  const handleSaveBanner = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bannerTitle.trim() || !bannerMessage.trim()) return;

    if (editingBanner) {
      const updated = banners.map((b) =>
        b.id === editingBanner.id
          ? {
              ...b,
              title: bannerTitle.trim(),
              message: bannerMessage.trim(),
              type: bannerType,
              isActive: bannerActive,
            }
          : b,
      );
      onUpdateBanners(updated);
      onAuditEvent({
        module: 'Settings',
        action: 'NOTIFICATION_UPDATED',
        details: `Updated broadcast notification "${bannerTitle.trim()}"`,
        severity: 'info',
      });
      onNotify('Notification updated.');
    } else {
      const created: BannerNotice = {
        id: `ban-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: bannerTitle.trim(),
        message: bannerMessage.trim(),
        type: bannerType,
        isActive: bannerActive,
        createdAt: new Date().toISOString(),
        authorEmail: currentUserEmail,
      };
      onUpdateBanners([created, ...banners]);
      onAuditEvent({
        module: 'Settings',
        action: 'NOTIFICATION_CREATED',
        details: `Created broadcast notification "${created.title}"`,
        severity: 'info',
      });
      onNotify('Notification published.');
    }
    setBannerModalOpen(false);
  };

  const handleBulkBanners = (action: 'activate' | 'deactivate' | 'delete') => {
    const idSet = new Set(selectedBannerIds);
    if (idSet.size === 0) return;

    if (action === 'delete') {
      onUpdateBanners(banners.filter((b) => !idSet.has(b.id)));
    } else {
      onUpdateBanners(
        banners.map((b) => (idSet.has(b.id) ? { ...b, isActive: action === 'activate' } : b)),
      );
    }
    onAuditEvent({
      module: 'Settings',
      action: 'NOTIFICATION_BULK_ACTION',
      details: `Executed "${action}" on ${idSet.size} broadcast notification(s)`,
      severity: action === 'delete' ? 'warning' : 'info',
    });
    setSelectedBannerIds([]);
  };

  return (
    <div className="space-y-8">
      {/* System Preferences Form */}
      <form onSubmit={handleSavePreferences} className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Organization Profile */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Organization & Factory Profile</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Default company identification used across technical sheets and headers.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block text-xs font-semibold text-slate-700 sm:col-span-2">
                Company / Organization Name
                <input
                  type="text"
                  required
                  value={draft.companyName}
                  onChange={(e) => setDraft({ ...draft, companyName: e.target.value })}
                  className="mt-1.5 w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </label>

              <label className="block text-xs font-semibold text-slate-700">
                Factory Location
                <input
                  type="text"
                  value={draft.factoryLocation || ''}
                  onChange={(e) => setDraft({ ...draft, factoryLocation: e.target.value })}
                  className="mt-1.5 w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </label>

              <label className="block text-xs font-semibold text-slate-700">
                Division
                <input
                  type="text"
                  value={draft.division || ''}
                  onChange={(e) => setDraft({ ...draft, division: e.target.value })}
                  className="mt-1.5 w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </label>

              <label className="block text-xs font-semibold text-slate-700">
                Contact Email
                <input
                  type="email"
                  value={draft.contactEmail || ''}
                  onChange={(e) => setDraft({ ...draft, contactEmail: e.target.value })}
                  className="mt-1.5 w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </label>

              <label className="block text-xs font-semibold text-slate-700">
                Contact Phone
                <input
                  type="text"
                  value={draft.contactPhone || ''}
                  onChange={(e) => setDraft({ ...draft, contactPhone: e.target.value })}
                  className="mt-1.5 w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </label>
            </div>
          </div>

          {/* Workspace Preferences */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Workspace & Document Defaults</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Configure default units, currency, date formatting, and editor behavior.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block text-xs font-semibold text-slate-700">
                Default Customer Name
                <input
                  type="text"
                  value={draft.defaultCustomerName}
                  onChange={(e) => setDraft({ ...draft, defaultCustomerName: e.target.value })}
                  className="mt-1.5 w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </label>

              <label className="block text-xs font-semibold text-slate-700">
                Default Article Prefix
                <input
                  type="text"
                  value={draft.defaultArticlePrefix || 'ART-'}
                  onChange={(e) => setDraft({ ...draft, defaultArticlePrefix: e.target.value })}
                  className="mt-1.5 w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </label>

              <label className="block text-xs font-semibold text-slate-700">
                Unit System
                <select
                  value={draft.unitSystem || 'Metric'}
                  onChange={(e) => setDraft({ ...draft, unitSystem: e.target.value as 'Metric' | 'Imperial' })}
                  className="mt-1.5 w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  <option value="Metric">Metric (mm, cm, gsm)</option>
                  <option value="Imperial">Imperial (in, yd, oz)</option>
                </select>
              </label>

              <label className="block text-xs font-semibold text-slate-700">
                Currency
                <select
                  value={draft.currency || 'USD'}
                  onChange={(e) => setDraft({ ...draft, currency: e.target.value })}
                  className="mt-1.5 w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  <option value="USD">USD ($)</option>
                  <option value="EUR">EUR (€)</option>
                  <option value="GBP">GBP (£)</option>
                  <option value="PKR">PKR (₨)</option>
                </select>
              </label>

              <label className="block text-xs font-semibold text-slate-700">
                Date Format
                <select
                  value={draft.dateFormat || 'DD/MM/YYYY'}
                  onChange={(e) => setDraft({ ...draft, dateFormat: e.target.value })}
                  className="mt-1.5 w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                  <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                  <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                </select>
              </label>

              <label className="block text-xs font-semibold text-slate-700">
                Auto-Save Interval (Seconds)
                <input
                  type="number"
                  min={2}
                  max={120}
                  value={draft.autoSaveInterval}
                  onChange={(e) =>
                    setDraft({ ...draft, autoSaveInterval: Math.min(120, Math.max(2, Number(e.target.value) || 5)) })
                  }
                  className="mt-1.5 w-full px-3 py-2 text-xs font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </label>
            </div>

            <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-700">TDS Accent Color:</span>
                {THEME_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setDraft({ ...draft, themeColor: hex })}
                    aria-label={`Select color ${hex}`}
                    style={{ backgroundColor: hex }}
                    className={`w-6 h-6 rounded-md cursor-pointer transition-transform ${
                      draft.themeColor === hex ? 'ring-2 ring-offset-2 ring-slate-900 scale-105' : ''
                    }`}
                  />
                ))}
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.showGridLines}
                  onChange={(e) => setDraft({ ...draft, showGridLines: e.target.checked })}
                  className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                />
                <span>Show Table Grid Lines</span>
              </label>
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-semibold cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>Save System Preferences</span>
          </button>
        </div>
      </form>

      {/* Broadcast Notifications Management */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Bell className="w-4 h-4 text-emerald-700" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">Workspace Broadcast Notifications</h3>
              <p className="text-xs text-slate-500">Manage global announcements displayed across user dashboards.</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={bannerSearch}
                onChange={(e) => setBannerSearch(e.target.value)}
                placeholder="Search notices..."
                className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <button
              type="button"
              onClick={openCreateBanner}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Notification</span>
            </button>
          </div>
        </div>

        {selectedBannerIds.length > 0 && (
          <div className="px-5 py-2.5 bg-slate-900 text-white flex items-center justify-between text-xs">
            <span>{selectedBannerIds.length} notification(s) selected</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleBulkBanners('activate')}
                className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 rounded font-semibold cursor-pointer"
              >
                Activate
              </button>
              <button
                type="button"
                onClick={() => handleBulkBanners('deactivate')}
                className="px-2.5 py-1 bg-slate-700 hover:bg-slate-600 rounded font-semibold cursor-pointer"
              >
                Pause
              </button>
              <button
                type="button"
                onClick={() => handleBulkBanners('delete')}
                className="px-2.5 py-1 bg-rose-600 hover:bg-rose-500 rounded font-semibold cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4 w-10">
                  <input
                    type="checkbox"
                    checked={filteredBanners.length > 0 && selectedBannerIds.length === filteredBanners.length}
                    onChange={() =>
                      setSelectedBannerIds(
                        selectedBannerIds.length === filteredBanners.length
                          ? []
                          : filteredBanners.map((b) => b.id),
                      )
                    }
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                  />
                </th>
                <th className="py-3 px-4">Notification</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredBanners.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    No notifications configured.
                  </td>
                </tr>
              ) : (
                filteredBanners.map((banner) => (
                  <tr key={banner.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <input
                        type="checkbox"
                        checked={selectedBannerIds.includes(banner.id)}
                        onChange={() =>
                          setSelectedBannerIds((prev) =>
                            prev.includes(banner.id) ? prev.filter((id) => id !== banner.id) : [...prev, banner.id],
                          )
                        }
                        className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                      />
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{banner.title}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">{banner.message}</div>
                    </td>
                    <td className="py-3 px-4 uppercase font-mono text-[11px] text-slate-600">{banner.type}</td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => {
                          const updated = banners.map((b) =>
                            b.id === banner.id ? { ...b, isActive: !b.isActive } : b,
                          );
                          onUpdateBanners(updated);
                        }}
                        className={`font-semibold cursor-pointer ${
                          banner.isActive ? 'text-emerald-700' : 'text-slate-400'
                        }`}
                      >
                        {banner.isActive ? 'Active' : 'Paused'}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditBanner(banner)}
                          className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateBanners(banners.filter((b) => b.id !== banner.id));
                            onAuditEvent({
                              module: 'Settings',
                              action: 'NOTIFICATION_DELETED',
                              details: `Deleted notification "${banner.title}"`,
                              severity: 'warning',
                            });
                          }}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Banner Modal */}
      {bannerModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <h3 className="text-sm font-bold">
                {editingBanner ? 'Edit Notification' : 'Publish Broadcast Notification'}
              </h3>
              <button type="button" onClick={() => setBannerModalOpen(false)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveBanner} className="p-6 space-y-4">
              <label className="block text-xs font-semibold text-slate-700">
                Title
                <input
                  type="text"
                  required
                  value={bannerTitle}
                  onChange={(e) => setBannerTitle(e.target.value)}
                  className="mt-1.5 w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
              </label>

              <label className="block text-xs font-semibold text-slate-700">
                Message
                <textarea
                  rows={3}
                  required
                  value={bannerMessage}
                  onChange={(e) => setBannerMessage(e.target.value)}
                  className="mt-1.5 w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
              </label>

              <div className="grid grid-cols-2 gap-4">
                <label className="block text-xs font-semibold text-slate-700">
                  Category
                  <select
                    value={bannerType}
                    onChange={(e) => setBannerType(e.target.value as BannerNotice['type'])}
                    className="mt-1.5 w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="info">Info</option>
                    <option value="warning">Warning</option>
                    <option value="success">Success</option>
                    <option value="alert">Alert</option>
                  </select>
                </label>

                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 pt-6 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={bannerActive}
                    onChange={(e) => setBannerActive(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                  />
                  <span>Active Immediately</span>
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setBannerModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 border border-slate-200 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                >
                  {editingBanner ? 'Update Notice' : 'Publish Notice'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
