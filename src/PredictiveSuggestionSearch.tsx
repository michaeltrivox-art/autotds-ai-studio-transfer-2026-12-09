import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FileText,
  Image as ImageIcon,
  Layers,
  Puzzle,
  Search,
  Settings,
  Sparkles,
  Tag,
  User,
  X,
} from 'lucide-react';
import {
  BodyPartItem,
  CategoryItem,
  CustomerItem,
  MaterialItem,
  ProcessItem,
  TdsDocument,
} from '../types';
import {
  buildPredictiveIndex,
  PredictiveSuggestion,
  searchPredictiveSuggestions,
  SuggestionCategory,
} from '../utils/predictiveSearch';

interface PredictiveSuggestionSearchProps {
  value: string;
  onChange: (value: string) => void;
  onSelectSuggestion?: (suggestion: PredictiveSuggestion) => void;
  placeholder?: string;
  className?: string;
  savedDocuments?: TdsDocument[];
  currentDocument?: TdsDocument | null;
  materials?: MaterialItem[];
  bodyParts?: BodyPartItem[];
  processes?: ProcessItem[];
  customers?: CustomerItem[];
  categories?: CategoryItem[];
  autoFocus?: boolean;
}

export function PredictiveSuggestionSearch({
  value,
  onChange,
  onSelectSuggestion,
  placeholder = 'Search title, customer, article, material, artwork...',
  className = '',
  savedDocuments = [],
  currentDocument = null,
  materials = [],
  bodyParts = [],
  processes = [],
  customers = [],
  categories = [],
  autoFocus = false,
}: PredictiveSuggestionSearchProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Build predictive database index
  const index = useMemo(() => {
    return buildPredictiveIndex({
      savedDocuments,
      currentDocument,
      materials,
      bodyParts,
      processes,
      customers,
      categories,
    });
  }, [savedDocuments, currentDocument, materials, bodyParts, processes, customers, categories]);

  // Query suggestions dynamically
  const suggestions = useMemo(() => {
    if (!value || value.trim().length < 1) return [];
    return searchPredictiveSuggestions(value, index, 8);
  }, [value, index]);

  // Handle keyboard navigation
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen || suggestions.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % suggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + suggestions.length) % suggestions.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const chosen = suggestions[selectedIndex];
      if (chosen) {
        handleChoose(chosen);
      }
    } else if (e.key === 'Escape') {
      setIsOpen(false);
    }
  };

  const handleChoose = (item: PredictiveSuggestion) => {
    onChange(item.text);
    if (onSelectSuggestion) {
      onSelectSuggestion(item);
    }
    setIsOpen(false);
  };

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const getCategoryBadge = (cat: SuggestionCategory) => {
    switch (cat) {
      case 'TDS Title':
        return {
          icon: FileText,
          bg: 'bg-emerald-100 text-emerald-800 border-emerald-200',
          label: 'TDS Sheet',
        };
      case 'Customer':
        return {
          icon: User,
          bg: 'bg-blue-100 text-blue-800 border-blue-200',
          label: 'Customer',
        };
      case 'Article / Style':
        return {
          icon: Tag,
          bg: 'bg-indigo-100 text-indigo-800 border-indigo-200',
          label: 'Article / Style',
        };
      case 'Artwork / Graphic':
        return {
          icon: ImageIcon,
          bg: 'bg-purple-100 text-purple-800 border-purple-200',
          label: 'Artwork',
        };
      case 'Material':
        return {
          icon: Layers,
          bg: 'bg-amber-100 text-amber-800 border-amber-200',
          label: 'Material',
        };
      case 'Process':
        return {
          icon: Settings,
          bg: 'bg-sky-100 text-sky-800 border-sky-200',
          label: 'Process',
        };
      case 'Body Part':
        return {
          icon: Puzzle,
          bg: 'bg-teal-100 text-teal-800 border-teal-200',
          label: 'Product Component',
        };
      default:
        return {
          icon: Tag,
          bg: 'bg-slate-100 text-slate-800 border-slate-200',
          label: 'Term',
        };
    }
  };

  return (
    <div ref={containerRef} className={`relative w-full ${className}`}>
      <div className="relative flex items-center">
        <Search className="absolute left-3 w-4 h-4 text-neutral-400 pointer-events-none" />
        <input
          ref={inputRef}
          type="text"
          value={value}
          autoFocus={autoFocus}
          onChange={(e) => {
            onChange(e.target.value);
            setIsOpen(true);
            setSelectedIndex(0);
          }}
          onFocus={() => {
            if (value.trim().length > 0) setIsOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="w-full pl-9 pr-8 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-medium text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white transition-all shadow-2xs"
        />
        {value && (
          <button
            type="button"
            onClick={() => {
              onChange('');
              setIsOpen(false);
              inputRef.current?.focus();
            }}
            className="absolute right-2.5 p-1 text-neutral-400 hover:text-neutral-700 rounded-md cursor-pointer"
            title="Clear search"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Predictive Suggestions Dropdown */}
      {isOpen && suggestions.length > 0 && (
        <div className="absolute left-0 right-0 top-full mt-1.5 z-50 bg-white border border-neutral-200 rounded-xl shadow-xl overflow-hidden animate-in fade-in slide-in-from-top-1">
          <div className="px-3 py-1.5 bg-neutral-50 border-b border-neutral-100 flex items-center justify-between text-[10px] text-neutral-500 font-bold uppercase tracking-wider">
            <span className="flex items-center gap-1.5 text-emerald-800">
              <Sparkles className="w-3 h-3 text-emerald-600" />
              <span>Smart Database Suggestions ({suggestions.length})</span>
            </span>
            <span className="text-neutral-400 font-mono">↑↓ Navigate · ↵ Select</span>
          </div>

          <ul className="max-h-64 overflow-y-auto divide-y divide-neutral-100 text-xs">
            {suggestions.map((item, idx) => {
              const badge = getCategoryBadge(item.category);
              const BadgeIcon = badge.icon;
              const isSelected = idx === selectedIndex;

              return (
                <li
                  key={item.id}
                  onClick={() => handleChoose(item)}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  className={`px-3 py-2 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                    isSelected ? 'bg-emerald-50/80 text-emerald-950 font-semibold' : 'hover:bg-neutral-50 text-neutral-800'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold border shrink-0 ${badge.bg}`}
                    >
                      <BadgeIcon className="w-2.5 h-2.5" />
                      <span>{badge.label}</span>
                    </span>

                    <span className="truncate">{item.text}</span>
                  </div>

                  {item.source && (
                    <span className="text-[10px] text-neutral-400 truncate max-w-[140px] text-right">
                      {item.source}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
