import { useState, useEffect, useRef } from 'react';
import { MaterialItem, BodyPartItem, ProcessItem } from '../types';
import { Check, Package, Sparkles, Tag, ArrowRight, Layers, Settings } from 'lucide-react';

interface AutocompletePopupProps {
  type: 'material' | 'part' | 'process';
  searchTerm: string;
  materials: MaterialItem[];
  bodyParts: BodyPartItem[];
  processes: ProcessItem[];
  onSelectMaterial: (material: MaterialItem) => void;
  onSelectBodyPart: (part: BodyPartItem) => void;
  onSelectProcess: (process: ProcessItem) => void;
  onClose: () => void;
}

export function AutocompletePopup({
  type,
  searchTerm,
  materials,
  bodyParts,
  processes,
  onSelectMaterial,
  onSelectBodyPart,
  onSelectProcess,
  onClose,
}: AutocompletePopupProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const popupRef = useRef<HTMLDivElement>(null);

  const term = searchTerm.toLowerCase().trim();

  // Filter materials (show all if term is empty)
  const matchedMaterials = materials
    .filter((m) => {
      if (!term) return true;
      return (
        m.code.toLowerCase().includes(term) ||
        m.name.toLowerCase().includes(term) ||
        m.description.toLowerCase().includes(term) ||
        (m.color && m.color.toLowerCase().includes(term)) ||
        (m.category && m.category.toLowerCase().includes(term)) ||
        (m.supplier && m.supplier.toLowerCase().includes(term)) ||
        (m.price && m.price.toLowerCase().includes(term)) ||
        (m.customFields && Object.values(m.customFields).some((v) => String(v).toLowerCase().includes(term))) ||
        Object.entries(m).some(([k, v]) => typeof v === 'string' && v.toLowerCase().includes(term))
      );
    })
    .slice(0, 100);

  // Filter body parts
  const matchedBodyParts = bodyParts
    .filter((p) => {
      if (!term) return true;
      return p.name.toLowerCase().includes(term);
    })
    .slice(0, 20);

  // Filter processes
  const matchedProcesses = processes
    .filter((p) => {
      if (!term) return true;
      return p.name.toLowerCase().includes(term);
    })
    .slice(0, 20);

  const itemCount = type === 'material' ? matchedMaterials.length : type === 'part' ? matchedBodyParts.length : matchedProcesses.length;

  useEffect(() => {
    setSelectedIndex(0);
  }, [searchTerm, type]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev + 1) % Math.max(1, itemCount));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev - 1 + itemCount) % Math.max(1, itemCount));
      } else if (e.key === 'Enter') {
        if (type === 'material' && matchedMaterials[selectedIndex]) {
          e.preventDefault();
          onSelectMaterial(matchedMaterials[selectedIndex]);
        } else if (type === 'part' && matchedBodyParts[selectedIndex]) {
          e.preventDefault();
          onSelectBodyPart(matchedBodyParts[selectedIndex]);
        } else if (type === 'process' && matchedProcesses[selectedIndex]) {
          e.preventDefault();
          onSelectProcess(matchedProcesses[selectedIndex]);
        }
      } else if (e.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedIndex, itemCount, type, matchedMaterials, matchedBodyParts, matchedProcesses, onSelectMaterial, onSelectBodyPart, onSelectProcess, onClose]);

  // Click outside listener
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (popupRef.current && !popupRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [onClose]);

  if (type === 'material' && materials.length === 0) {
    return (
      <div
        ref={popupRef}
        className="w-full bg-white p-4 text-xs text-neutral-600"
      >
        <div className="flex items-start gap-2">
          <Layers className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-neutral-900 mb-0.5">Material Database is Empty</p>
            <p className="text-[11px] text-neutral-500">
              Go to the <strong>Materials Library</strong> tab to import your Excel file or add materials.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (itemCount === 0) {
    return (
      <div
        ref={popupRef}
        className="w-full bg-white p-4 text-xs text-neutral-500"
      >
        <div className="flex items-center gap-2">
          <Tag className="w-4 h-4 text-neutral-400" />
          <span>No matching items found for "{searchTerm}". You can keep typing manually.</span>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={popupRef}
      className="w-full bg-white text-left text-neutral-900"
    >
      <div className="overflow-y-auto max-h-64 divide-y divide-neutral-100">
        {type === 'material' &&
          matchedMaterials.map((mat, idx) => (
            <div
              key={mat.id ? `${mat.id}-${idx}` : `mat-ac-${idx}`}
              onMouseDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onSelectMaterial(mat);
              }}
              onMouseEnter={() => setSelectedIndex(idx)}
              className={`w-full px-3 py-2 text-left cursor-pointer transition-colors flex items-start gap-2.5 ${
                selectedIndex === idx ? 'bg-emerald-50 text-emerald-950 ring-1 ring-inset ring-emerald-500/30' : 'hover:bg-neutral-50'
              }`}
            >
              <Package className={`w-4 h-4 mt-0.5 shrink-0 ${selectedIndex === idx ? 'text-emerald-700' : 'text-neutral-400'}`} />
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-xs font-mono tracking-tight text-neutral-900 truncate">
                    {mat.code}
                  </span>
                  {mat.stockStatus && (
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-semibold shrink-0 ${
                        mat.stockStatus === 'In Stock'
                          ? 'bg-emerald-100 text-emerald-800'
                          : mat.stockStatus === 'Low Stock'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {mat.stockStatus}
                    </span>
                  )}
                </div>

                <div className="font-semibold text-xs text-neutral-800 truncate mt-0.5">
                  {mat.name}
                </div>

                <div className="text-[11px] text-neutral-500 line-clamp-1 mt-0.5">
                  {mat.description || mat.name}
                </div>

                <div className="flex items-center gap-2 text-[10px] text-neutral-400 mt-1">
                  <span>Category: {mat.category}</span>
                  {mat.color && <span>• Color: {mat.color}</span>}
                  {mat.supplier && <span>• Supplier: {mat.supplier}</span>}
                </div>
              </div>

              <span className="self-center text-emerald-700 font-bold text-[11px] flex items-center gap-0.5 opacity-0 group-hover:opacity-100">
                Fill <ArrowRight className="w-3 h-3" />
              </span>
            </div>
          ))}

        {type === 'part' &&
          matchedBodyParts.map((part, idx) => (
            <div
              key={part.id ? `${part.id}-${idx}` : `part-ac-${idx}`}
              onMouseDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onSelectBodyPart(part);
              }}
              onMouseEnter={() => setSelectedIndex(idx)}
              className={`w-full px-3 py-2 text-left cursor-pointer transition-colors flex items-center justify-between gap-2 ${
                selectedIndex === idx ? 'bg-emerald-50 text-emerald-950 ring-1 ring-inset ring-emerald-500/30' : 'hover:bg-neutral-50'
              }`}
            >
              <div className="flex items-center gap-2">
                <Tag className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span className="font-bold text-xs text-neutral-900">{part.name}</span>
              </div>
              <span className="text-[10px] text-emerald-700 font-semibold">Select</span>
            </div>
          ))}

        {type === 'process' &&
          matchedProcesses.map((proc, idx) => (
            <div
              key={proc.id ? `${proc.id}-${idx}` : `proc-ac-${idx}`}
              onMouseDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onSelectProcess(proc);
              }}
              onMouseEnter={() => setSelectedIndex(idx)}
              className={`w-full px-3 py-2 text-left cursor-pointer transition-colors flex items-center justify-between gap-2 ${
                selectedIndex === idx ? 'bg-emerald-50 text-emerald-950 ring-1 ring-inset ring-emerald-500/30' : 'hover:bg-neutral-50'
              }`}
            >
              <div className="flex items-center gap-2">
                <Settings className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span className="font-bold text-xs text-neutral-900">{proc.name}</span>
              </div>
              <span className="text-[10px] text-emerald-700 font-semibold">Select</span>
            </div>
          ))}
      </div>
    </div>
  );
}
