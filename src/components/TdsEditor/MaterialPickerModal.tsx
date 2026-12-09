import { useState } from 'react';
import { MaterialItem, BodyPartItem } from '../../types';
import { Search, Package, Check, X, Tag, Sparkles, Filter, Layers } from 'lucide-react';

interface MaterialPickerModalProps {
  materials: MaterialItem[];
  bodyParts?: BodyPartItem[];
  onSelectMaterial: (material: MaterialItem) => void;
  onClose: () => void;
  title?: string;
}

export function MaterialPickerModal({
  materials,
  bodyParts = [],
  onSelectMaterial,
  onClose,
  title = 'Select Material to Autofill TDS Row',
}: MaterialPickerModalProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');

  const categories = ['All', ...Array.from(new Set(materials.map((m) => m.category).filter(Boolean)))];

  const filteredMaterials = materials.filter((item) => {
    const term = searchTerm.toLowerCase().trim();
    const matchesSearch =
      !term ||
      item.code.toLowerCase().includes(term) ||
      item.name.toLowerCase().includes(term) ||
      item.description.toLowerCase().includes(term) ||
      (item.color && item.color.toLowerCase().includes(term)) ||
      (item.category && item.category.toLowerCase().includes(term)) ||
      (item.supplier && item.supplier.toLowerCase().includes(term)) ||
      (item.price && item.price.toLowerCase().includes(term)) ||
      (item.customFields && Object.values(item.customFields).some((v) => String(v).toLowerCase().includes(term))) ||
      Object.entries(item).some(([k, v]) => typeof v === 'string' && v.toLowerCase().includes(term));

    const matchesCat = selectedCategory === 'All' || item.category === selectedCategory;
    return matchesSearch && matchesCat;
  });

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-xl shadow-2xl border border-neutral-200 w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden text-neutral-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 border-b border-neutral-200 flex items-center justify-between bg-neutral-50">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-emerald-600 flex items-center justify-center text-white">
              <Package className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm sm:text-base text-neutral-900">{title}</h3>
              <p className="text-xs text-neutral-500">
                Click any material below to instantly autofill Code, Description, and Details in your TDS sheet.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-neutral-400 hover:text-neutral-700 hover:bg-neutral-200 rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search & Filter Bar */}
        <div className="p-3 bg-neutral-100/70 border-b border-neutral-200 flex flex-col sm:flex-row gap-2 items-center justify-between">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search by code, material name, color..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              autoFocus
              className="w-full pl-9 pr-3 py-1.5 bg-white border border-neutral-300 rounded-lg text-xs outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600/30"
            />
          </div>

          <div className="flex items-center gap-1.5 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
            <Filter className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
            <div className="flex gap-1">
              {categories.slice(0, 5).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap transition-colors ${
                    selectedCategory === cat
                      ? 'bg-emerald-700 text-white'
                      : 'bg-white text-neutral-600 border border-neutral-200 hover:bg-neutral-50'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Materials List */}
        <div className="p-3 overflow-y-auto flex-1 divide-y divide-neutral-100">
          {filteredMaterials.length === 0 ? (
            <div className="py-12 text-center text-neutral-400 text-xs">
              <Package className="w-8 h-8 mx-auto mb-2 text-neutral-300 stroke-1" />
              <p className="font-semibold text-neutral-700 mb-1">
                {materials.length === 0 ? 'No Materials in Database Yet' : 'No Matching Materials Found'}
              </p>
              <p className="text-[11px] text-neutral-500 max-w-sm mx-auto">
                {materials.length === 0
                  ? 'Import your Excel file in the Materials Library tab to populate materials for 1-click autofill.'
                  : 'Try typing a different code, keyword, or clear your search term.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2">
              {filteredMaterials.map((mat, idx) => (
                <div
                  key={mat.id ? `${mat.id}-${idx}` : `mat-pick-${idx}`}
                  onClick={() => {
                    onSelectMaterial(mat);
                    onClose();
                  }}
                  className="p-3 rounded-lg border border-neutral-200 hover:border-emerald-500 hover:bg-emerald-50/40 cursor-pointer transition-all flex items-start justify-between gap-3 group"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <span className="font-mono font-bold text-xs bg-neutral-900 text-white px-2 py-0.5 rounded">
                        {mat.code}
                      </span>
                      <span className="font-bold text-xs text-neutral-900 group-hover:text-emerald-800">
                        {mat.name}
                      </span>
                      <span className="text-[10px] bg-neutral-100 text-neutral-600 px-1.5 py-0.5 rounded border border-neutral-200">
                        {mat.category}
                      </span>
                      {mat.color && mat.color !== '-' && (
                        <span className="text-[10px] bg-amber-50 text-amber-800 px-1.5 py-0.5 rounded border border-amber-200">
                          {mat.color}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-neutral-600 line-clamp-2">
                      {mat.description || 'No description provided.'}
                    </p>
                    {mat.supplier && (
                      <div className="text-[11px] text-neutral-400 mt-1">
                        Supplier: <span className="text-neutral-600 font-medium">{mat.supplier}</span>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    className="shrink-0 px-3 py-1.5 bg-emerald-700 group-hover:bg-emerald-800 text-white rounded-md text-xs font-bold flex items-center gap-1 shadow-2xs"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Autofill</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-3 bg-neutral-50 border-t border-neutral-200 flex items-center justify-between text-xs">
          <span className="text-neutral-500">
            Showing <strong>{filteredMaterials.length}</strong> of <strong>{materials.length}</strong> materials
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 font-semibold text-neutral-600 hover:bg-neutral-200 rounded-lg"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
