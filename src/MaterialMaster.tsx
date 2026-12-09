import React, { useState, useRef, useMemo, Fragment, useEffect } from 'react';
import { MaterialItem, MaterialColumn } from '../../types';
import {
  Search,
  Upload,
  Download,
  Plus,
  Eye,
  Edit2,
  Copy,
  Trash2,
  SlidersHorizontal,
  X,
  Check,
  FileSpreadsheet,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
  Filter,
  AlertCircle,
  RefreshCw,
  Layers,
  FolderOpen,
  Table,
  RotateCcw,
  Printer,
  Lock,
} from 'lucide-react';
import { useAuth } from '../AuthContext';
import { ConfirmModal } from '../ConfirmModal';
import {
  parseExcelMaterials,
  exportMaterialsToExcel,
  downloadSampleMaterialsExcel,
  ParsedSheetData,
  exportWorkbookExact,
} from '../../utils/excelHelper';
import { getImportedWorkbookSheets, saveImportedWorkbookSheets, idbGet, STORAGE_KEYS } from '../../utils/storage';
import { DEFAULT_MATERIALS, EXCEL_MASTER_MATERIALS } from '../../data/defaultData';

interface MaterialMasterProps {
  materials: MaterialItem[];
  onUpdateMaterials: (updated: MaterialItem[]) => void;
}

function excelColumnLabel(index: number): string {
  let value = index + 1;
  let label = '';
  while (value > 0) {
    value -= 1;
    label = String.fromCharCode(65 + (value % 26)) + label;
    value = Math.floor(value / 26);
  }
  return label;
}

export function MaterialMaster({ materials, onUpdateMaterials }: MaterialMasterProps) {
  const { isAdmin, hasModulePermission } = useAuth();
  const canCreateMat = hasModulePermission('materials', 'create');
  const canEditMat = hasModulePermission('materials', 'edit');
  const canSoftDeleteMat = hasModulePermission('materials', 'delete');
  const canExportMat = hasModulePermission('materials', 'export');
  const canPrintMat = hasModulePermission('materials', 'print');
  const canRestoreMat = hasModulePermission('trash', 'edit') || hasModulePermission('materials', 'edit');
  const canPermDeleteMat = isAdmin;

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
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedColor, setSelectedColor] = useState<string>('All');
  const [selectedSupplier, setSelectedSupplier] = useState<string>('All');
  const [selectedStatus, setSelectedStatus] = useState<string>('All');
  const [selectedUom, setSelectedUom] = useState<string>('All');
  const [showFilters, setShowFilters] = useState(false);

  // Sorting
  const [sortField, setSortField] = useState<'name' | 'code' | 'category' | 'supplier'>('name');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');

  // View modes
  const [groupByCategory, setGroupByCategory] = useState(true);
  const [view1to1Mode, setView1to1Mode] = useState(false);
  const [showTrash, setShowTrash] = useState(false);

  // Multi-sheet tabs from imported workbook
  const [workbookSheets, setWorkbookSheets] = useState<ParsedSheetData[]>(() => getImportedWorkbookSheets());
  const [activeSheetTab, setActiveSheetTab] = useState<string>('All');

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(25);

  // Modals state
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [parsedSheets, setParsedSheets] = useState<ParsedSheetData[]>([]);
  const [selectedSheetIndex, setSelectedSheetIndex] = useState(0);
  const [isParsing, setIsParsing] = useState(false);
  const [importNotification, setImportNotification] = useState<string | null>(null);

  // View Details Modal
  const [viewingItem, setViewingItem] = useState<MaterialItem | null>(null);

  // Edit / Add Modal
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Partial<MaterialItem> | null>(null);
  const [isAddingNew, setIsAddingNew] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let mounted = true;
    const syncWorkbook = (event: Event) => {
      const updatedSheets = (event as CustomEvent<ParsedSheetData[]>).detail;
      if (!Array.isArray(updatedSheets)) return;
      setWorkbookSheets(updatedSheets);
      setActiveSheetTab((current) =>
        current === 'All' || updatedSheets.some((sheet) => sheet.sheetName === current)
          ? current
          : 'All',
      );
    };
    window.addEventListener('autotds-material-workbook-updated', syncWorkbook);

    idbGet<ParsedSheetData[]>(STORAGE_KEYS.WORKBOOK_SHEETS).then((storedSheets) => {
      if (!mounted || !storedSheets?.some((sheet) => Array.isArray(sheet.sourceRows))) return;
      setWorkbookSheets(storedSheets);
      setActiveSheetTab((current) =>
        current === 'All' || storedSheets.some((sheet) => sheet.sheetName === current)
          ? current
          : 'All',
      );
    });

    return () => {
      mounted = false;
      window.removeEventListener('autotds-material-workbook-updated', syncWorkbook);
    };
  }, []);

  // Derive categories, colors, suppliers, UOMs for filter dropdowns
  const categories = useMemo(() => {
    return ['All', ...Array.from(new Set(materials.map((m) => m.category).filter(Boolean)))];
  }, [materials]);

  const colors = useMemo(() => {
    return ['All', ...Array.from(new Set(materials.map((m) => m.color).filter((c): c is string => Boolean(c && c !== '—'))))];
  }, [materials]);

  const suppliers = useMemo(() => {
    return ['All', ...Array.from(new Set(materials.map((m) => m.supplier).filter((s): s is string => Boolean(s && s !== '—'))))];
  }, [materials]);

  const uoms = useMemo(() => {
    return ['All', ...Array.from(new Set(materials.map((m) => m.unit).filter((u): u is string => Boolean(u && u !== '—'))))];
  }, [materials]);

  const activeFiltersCount =
    (selectedCategory !== 'All' ? 1 : 0) +
    (selectedColor !== 'All' ? 1 : 0) +
    (selectedSupplier !== 'All' ? 1 : 0) +
    (selectedStatus !== 'All' ? 1 : 0) +
    (selectedUom !== 'All' ? 1 : 0);

  const handleClearFilters = () => {
    setSelectedCategory('All');
    setSelectedColor('All');
    setSelectedSupplier('All');
    setSelectedStatus('All');
    setSelectedUom('All');
    setSearchTerm('');
  };

  // Filter materials based on search and filters
  const filteredMaterials = useMemo(() => {
    const baseMaterials = materials.filter(m => showTrash ? m.isDeleted : !m.isDeleted);
    const term = searchTerm.toLowerCase().trim();

    return baseMaterials.filter((item) => {
      // Sheet tab filter
      if (activeSheetTab !== 'All') {
        const itemSheet = item.sheetName || (item.customFields && item.customFields['SheetName']);
        if (itemSheet && itemSheet !== activeSheetTab) {
          return false;
        }
      }

      // Dropdown filters
      if (selectedCategory !== 'All' && item.category !== selectedCategory) return false;
      if (selectedColor !== 'All' && item.color !== selectedColor) return false;
      if (selectedSupplier !== 'All' && item.supplier !== selectedSupplier) return false;
      if (selectedStatus !== 'All' && (item.status || 'active') !== selectedStatus) return false;
      if (selectedUom !== 'All' && item.unit !== selectedUom) return false;

      // Text search
      if (!term) return true;

      const codeMatch = item.code && item.code.toLowerCase().includes(term);
      const nameMatch = item.name && item.name.toLowerCase().includes(term);
      const descMatch = item.description && item.description.toLowerCase().includes(term);
      const colorMatch = item.color && item.color.toLowerCase().includes(term);
      const supplierMatch = item.supplier && item.supplier.toLowerCase().includes(term);
      const catMatch = item.category && item.category.toLowerCase().includes(term);
      const subMatch = item.subtitle && item.subtitle.toLowerCase().includes(term);
      const customMatch =
        item.customFields &&
        Object.values(item.customFields).some((val) => String(val).toLowerCase().includes(term));

      return codeMatch || nameMatch || descMatch || colorMatch || supplierMatch || catMatch || subMatch || customMatch;
    });
  }, [materials, showTrash, searchTerm, activeSheetTab, selectedCategory, selectedColor, selectedSupplier, selectedStatus, selectedUom]);

  // Sort materials
  const sortedMaterials = useMemo(() => {
    const sorted = [...filteredMaterials];
    sorted.sort((a, b) => {
      let aVal = '';
      let bVal = '';

      if (sortField === 'name') {
        aVal = a.name || a.description || '';
        bVal = b.name || b.description || '';
      } else if (sortField === 'code') {
        aVal = a.code || '';
        bVal = b.code || '';
      } else if (sortField === 'category') {
        aVal = a.category || '';
        bVal = b.category || '';
      } else if (sortField === 'supplier') {
        aVal = a.supplier || '';
        bVal = b.supplier || '';
      }

      const cmp = aVal.localeCompare(bVal, undefined, { numeric: true, sensitivity: 'base' });
      return sortDirection === 'asc' ? cmp : -cmp;
    });
    return sorted;
  }, [filteredMaterials, sortField, sortDirection]);

  // Pagination calculation
  const totalItems = sortedMaterials.length;
  const totalPages = pageSize === -1 ? 1 : Math.ceil(totalItems / pageSize);
  const paginatedMaterials = useMemo(() => {
    if (pageSize === -1) return sortedMaterials;
    const start = (currentPage - 1) * pageSize;
    return sortedMaterials.slice(start, start + pageSize);
  }, [sortedMaterials, currentPage, pageSize]);

  // Active sheet from imported workbook
  const currentActiveSheet = useMemo(() => {
    if (activeSheetTab === 'All') return null;
    return workbookSheets.find((s) => s.sheetName === activeSheetTab) || null;
  }, [workbookSheets, activeSheetTab]);

  const filteredSourceRows = useMemo(() => {
    if (!currentActiveSheet?.sourceRows) return [];
    const search = searchTerm.trim().toLowerCase();
    const hasRecordFilters =
      selectedCategory !== 'All' ||
      selectedColor !== 'All' ||
      selectedSupplier !== 'All' ||
      selectedStatus !== 'All' ||
      selectedUom !== 'All' ||
      showTrash;
    const includedRowIndexes = new Set(filteredMaterials.map((item) => item.rowIndex));

    return currentActiveSheet.sourceRows
      .map((row, rowIndex) => ({ row, rowIndex }))
      .filter(({ row, rowIndex }) => {
        if (search && !row.some((cell) => String(cell ?? '').toLowerCase().includes(search))) {
          return false;
        }
        return !hasRecordFilters || includedRowIndexes.has(rowIndex);
      });
  }, [
    currentActiveSheet,
    filteredMaterials,
    searchTerm,
    selectedCategory,
    selectedColor,
    selectedSupplier,
    selectedStatus,
    selectedUom,
    showTrash,
  ]);

  // Group items by category under category banners
  const groupedDisplayCategories = useMemo(() => {
    if (!groupByCategory) return null;
    const map = new Map<string, MaterialItem[]>();
    paginatedMaterials.forEach((item) => {
      const cat = item.category || 'General';
      if (!map.has(cat)) {
        map.set(cat, []);
      }
      map.get(cat)!.push(item);
    });
    return Array.from(map.entries()).map(([category, items]) => ({ category, items }));
  }, [groupByCategory, paginatedMaterials]);

  const toggleSort = (field: 'name' | 'code' | 'category' | 'supplier') => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  // Handle Excel Upload
  const handleFileUpload = async (file: File) => {
    if (!canCreateMat && !canEditMat) {
      alert('Permission Denied: You do not have permission to import materials.');
      return;
    }
    setIsParsing(true);
    try {
      const sheets = await parseExcelMaterials(file);
      setParsedSheets(sheets);
      setSelectedSheetIndex(0);
      setIsImportModalOpen(true);
    } catch {
      alert('Failed to parse file. Please upload a valid Excel (.xlsx, .xls) or CSV file.');
    } finally {
      setIsParsing(false);
    }
  };

  // Confirm Import
  const handleConfirmImport = (replace: boolean) => {
    if (!canCreateMat && !canEditMat) {
      alert('Permission Denied: You do not have permission to import materials.');
      return;
    }
    if (parsedSheets.length === 0) return;

    const allImportedMaterials: MaterialItem[] = [];

    parsedSheets.forEach((sheet) => {
      sheet.materials.forEach((mat) => {
        allImportedMaterials.push({
          ...mat,
          sheetName: sheet.sheetName,
          status: mat.status || 'active',
        });
      });
    });

    let newMaterialsList: MaterialItem[];
    if (replace) {
      newMaterialsList = allImportedMaterials;
    } else {
      const existingCodes = new Set(materials.map((m) => m.code.trim().toLowerCase()));
      const toAdd = allImportedMaterials.filter((m) => !existingCodes.has(m.code.trim().toLowerCase()));
      newMaterialsList = [...materials, ...toAdd];
    }
    onUpdateMaterials(newMaterialsList);
    setWorkbookSheets(parsedSheets);
    setActiveSheetTab('All');
    saveImportedWorkbookSheets(parsedSheets);
    setIsImportModalOpen(false);

    setImportNotification(
      `Successfully imported ${allImportedMaterials.length} materials from ${parsedSheets.length} sheet(s) with exact codes & structure preserved!`
    );
    setTimeout(() => setImportNotification(null), 5000);
  };

  // Export to Excel
  const handleExport = () => {
    if (!canExportMat) {
      alert('Permission Denied: You do not have export permission for Materials.');
      return;
    }
    if (workbookSheets.length > 0) {
      exportWorkbookExact(workbookSheets, materials, 'Master_Materials_Database.xlsx');
    } else {
      exportMaterialsToExcel(materials, [], 'Master_Materials_Database.xlsx', workbookSheets);
    }
  };

  // Add / Edit Handlers
  const handleOpenAddModal = () => {
    if (!canCreateMat) {
      alert('Permission Denied: You do not have permission to add new materials.');
      return;
    }
    setIsAddingNew(true);
    setEditingItem({
      code: '',
      name: '',
      description: '',
      subtitle: '',
      category: categories[1] || 'General',
      color: 'BLACK',
      unit: 'PAIRS',
      supplier: '',
      status: 'active',
      stockStatus: 'In Stock',
      stockQuantity: 100,
    });
    setIsEditModalOpen(true);
  };

  const handleOpenEditModal = (item: MaterialItem) => {
    if (!canEditMat) {
      alert('Permission Denied: You do not have permission to edit materials.');
      return;
    }
    setIsAddingNew(false);
    setEditingItem({ ...item });
    setIsEditModalOpen(true);
  };

  const handleSaveEdit = () => {
    if (!editingItem || !editingItem.code || !editingItem.name) {
      alert('Please provide both Material Code and Name/Description.');
      return;
    }

    if (isAddingNew) {
      const newItem: MaterialItem = {
        id: `mat-cust-${Math.random().toString(36).substring(2, 9)}`,
        code: editingItem.code.trim(),
        name: editingItem.name.trim(),
        description: (editingItem.description || editingItem.name).trim(),
        subtitle: editingItem.subtitle || '',
        category: editingItem.category || 'General',
        color: editingItem.color || '—',
        unit: editingItem.unit || '—',
        supplier: editingItem.supplier || '—',
        status: editingItem.status || 'active',
        stockStatus: (editingItem.stockStatus as any) || 'In Stock',
        stockQuantity: editingItem.stockQuantity || 100,
        customFields: {
          'MATERIAL NAME': editingItem.name.trim(),
          'CODE': editingItem.code.trim(),
          'CATEGORY': editingItem.category || 'General',
          'COLOR': editingItem.color || '—',
          'UOM': editingItem.unit || '—',
          'SUPPLIER': editingItem.supplier || '—',
          'STATUS': editingItem.status || 'active',
        },
      };
      onUpdateMaterials([newItem, ...materials]);
      setImportNotification(`Added new material with exact code: ${newItem.code}`);
    } else {
      const updatedList = materials.map((m) =>
        m.id === editingItem.id ? ({ ...m, ...editingItem } as MaterialItem) : m
      );
      onUpdateMaterials(updatedList);
      setImportNotification(`Updated material: ${editingItem.code}`);
    }

    setIsEditModalOpen(false);
    setTimeout(() => setImportNotification(null), 3000);
  };

  // Duplicate Material
  const handleDuplicate = (item: MaterialItem) => {
    if (!canCreateMat) {
      alert('Permission Denied: You do not have permission to duplicate or add materials.');
      return;
    }
    const dup: MaterialItem = {
      ...item,
      id: `mat-dup-${Math.random().toString(36).substring(2, 9)}`,
      name: `${item.name} (Copy)`,
      description: `${item.description} (Copy)`,
    };
    onUpdateMaterials([dup, ...materials]);
    setImportNotification(`Duplicated material: ${item.code}`);
    setTimeout(() => setImportNotification(null), 3000);
  };

  // Soft Delete Material
  const handleSoftDelete = (id: string, code: string) => {
    if (!canSoftDeleteMat) {
      alert('Permission Denied: You do not have permission to delete materials.');
      return;
    }
    const updated = materials.map((m) => m.id === id ? { ...m, isDeleted: true } : m);
    onUpdateMaterials(updated);
    setImportNotification(`Moved to trash: ${code}`);
    setTimeout(() => setImportNotification(null), 3000);
  };

  // Restore Material
  const handleRestore = (id: string, code: string) => {
    if (!canRestoreMat) {
      alert('Permission Denied: You do not have permission to restore materials.');
      return;
    }
    const updated = materials.map((m) => m.id === id ? { ...m, isDeleted: false } : m);
    onUpdateMaterials(updated);
    setImportNotification(`Restored material: ${code}`);
    setTimeout(() => setImportNotification(null), 3000);
  };

  // Permanent Delete Material (Admin only)
  const handlePermanentDelete = (id: string, code: string) => {
    if (!canPermDeleteMat) {
      alert('Access Denied: Permanent deletion is restricted to Administrators only.');
      return;
    }
    setConfirmConfig({
      isOpen: true,
      title: 'Permanently Erase Material',
      message: `ADMIN CONFIRMATION:\nAre you sure you want to permanently delete material "${code}" from the system master list? This will remove it from all database lists and cannot be undone.`,
      confirmLabel: 'Delete Permanently',
      isDanger: true,
      onConfirm: () => {
        onUpdateMaterials(materials.filter((m) => m.id !== id));
        setImportNotification(`Permanently deleted: ${code}`);
        setTimeout(() => setImportNotification(null), 3000);
      },
    });
  };

  // Reset to default materials from Excel
  const handleResetToSource = () => {
    if (!canEditMat || !canSoftDeleteMat) {
      alert('Permission Denied: You do not have permission to reset the material catalog.');
      return;
    }
    setConfirmConfig({
      isOpen: true,
      title: 'Reload Master Materials',
      message: 'Are you sure you want to reload default Master Materials from Excel? This will overwrite existing customized codes, categories, and items with the source Excel template.',
      confirmLabel: 'Reload From Excel',
      isDanger: true,
      onConfirm: () => {
        onUpdateMaterials(DEFAULT_MATERIALS);
        setImportNotification('Reloaded Master Materials from Excel source of truth!');
        setTimeout(() => setImportNotification(null), 4000);
      },
    });
  };

  return (
    <div className="w-full bg-[#0d1117] text-[#c9d1d9] min-h-[calc(100vh-64px)] p-4 sm:p-6 lg:p-8 font-sans">
      <div className="max-w-7xl mx-auto space-y-4">
        {/* Hidden File Input for Excel Import */}
        <input
          type="file"
          ref={fileInputRef}
          accept=".xlsx, .xls, .csv"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) handleFileUpload(file);
            e.target.value = '';
          }}
          className="hidden"
        />

        {/* Top Header & Actions Bar (Matches Screenshot) */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-[#21262d]">
          <div>
            <h1 className="text-2xl font-bold text-white tracking-tight">Materials</h1>
            <p className="text-xs text-[#8b949e] mt-1">
              {materials.length} materials in master database
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Import Excel Button */}
            {(canCreateMat || canEditMat) && (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isParsing}
                className="border border-[#d29922]/70 hover:border-[#f59e0b] hover:bg-[#d29922]/10 text-[#f59e0b] font-medium text-xs px-3.5 py-2 rounded-lg flex items-center gap-2 transition-colors cursor-pointer shadow-xs"
              >
                {isParsing ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                <span>Import Excel</span>
              </button>
            )}

            {/* Export Button */}
            {canExportMat && (
              <button
                type="button"
                onClick={handleExport}
                className="border border-[#388bfd]/70 hover:border-[#58a6ff] hover:bg-[#388bfd]/10 text-[#58a6ff] font-medium text-xs px-3.5 py-2 rounded-lg flex items-center gap-2 transition-colors cursor-pointer shadow-xs"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export</span>
              </button>
            )}

            {/* Print Report Button */}
            {canPrintMat && (
              <button
                type="button"
                onClick={() => window.print()}
                className="border border-[#30363d] hover:border-[#8b949e] hover:bg-[#21262d] text-[#c9d1d9] font-medium text-xs px-3.5 py-2 rounded-lg flex items-center gap-2 transition-colors cursor-pointer shadow-xs print:hidden"
                title="Print Material Catalog Report"
              >
                <Printer className="w-3.5 h-3.5 text-neutral-400" />
                <span>Print Report</span>
              </button>
            )}

            
            {/* Trash Toggle */}
            <button
              type="button"
              onClick={() => setShowTrash(!showTrash)}
              className={`font-medium text-xs px-3.5 py-2 rounded-lg flex items-center gap-2 transition-colors cursor-pointer shadow-xs ${
                showTrash
                  ? 'border border-[#f85149] bg-[#f85149]/10 text-[#f85149]'
                  : 'border border-[#21262d] hover:bg-[#21262d] text-[#c9d1d9]'
              }`}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{showTrash ? 'View Active' : 'Trash'}</span>
            </button>
            
            {/* Add Material Button */}
            {canCreateMat && (
              <button
                type="button"
                onClick={handleOpenAddModal}
                className="bg-[#238636] hover:bg-[#2ea043] text-white font-medium text-xs px-3.5 py-2 rounded-lg flex items-center gap-2 transition-colors cursor-pointer shadow-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Material</span>
              </button>
            )}
          </div>
        </div>

        {/* Notification Toast */}
        {importNotification && (
          <div className="bg-[#1f242c] border border-[#238636] text-[#3fb950] px-4 py-2.5 rounded-lg text-xs font-semibold flex items-center justify-between gap-2 animate-in fade-in">
            <div className="flex items-center gap-2">
              <Check className="w-4 h-4 text-[#3fb950]" />
              <span>{importNotification}</span>
            </div>
            <button
              type="button"
              onClick={() => setImportNotification(null)}
              className="text-[#8b949e] hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Search & Filters Bar (Matches Screenshot) */}
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            {/* Full-width Search Input */}
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#8b949e] absolute left-3.5 top-3 pointer-events-none" />
              <input
                type="text"
                placeholder="Search by name, code, color, supplier... (e.g. Lycra, 40D)"
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full pl-10 pr-9 py-2.5 bg-[#161b22] border border-[#30363d] rounded-lg text-xs text-white placeholder-[#8b949e] outline-none focus:border-[#58a6ff] focus:ring-1 focus:ring-[#58a6ff]/30 transition-all"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-3 top-2.5 text-[#8b949e] hover:text-white p-0.5"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Filters Toggle Button */}
            <button
              type="button"
              onClick={() => setShowFilters(!showFilters)}
              className={`px-3.5 py-2.5 rounded-lg border text-xs font-medium flex items-center gap-2 transition-colors cursor-pointer shrink-0 ${
                showFilters || activeFiltersCount > 0
                  ? 'bg-[#21262d] border-[#58a6ff] text-[#58a6ff]'
                  : 'bg-[#161b22] border-[#30363d] text-[#c9d1d9] hover:bg-[#21262d]'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Filters</span>
              {activeFiltersCount > 0 && (
                <span className="bg-[#388bfd] text-white rounded-full w-4 h-4 text-[10px] flex items-center justify-center font-bold">
                  {activeFiltersCount}
                </span>
              )}
            </button>
          </div>

          {/* Collapsible Filter Bar */}
          {showFilters && (
            <div className="p-3 bg-[#161b22] border border-[#30363d] rounded-lg flex flex-wrap items-center gap-3 text-xs animate-in fade-in">
              <div className="flex items-center gap-1.5">
                <span className="text-[#8b949e]">Category:</span>
                <select
                  value={selectedCategory}
                  onChange={(e) => {
                    setSelectedCategory(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="bg-[#0d1117] border border-[#30363d] text-white rounded-md px-2 py-1 outline-none text-xs"
                >
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-[#8b949e]">Color:</span>
                <select
                  value={selectedColor}
                  onChange={(e) => {
                    setSelectedColor(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="bg-[#0d1117] border border-[#30363d] text-white rounded-md px-2 py-1 outline-none text-xs"
                >
                  {colors.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-[#8b949e]">UOM:</span>
                <select
                  value={selectedUom}
                  onChange={(e) => {
                    setSelectedUom(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="bg-[#0d1117] border border-[#30363d] text-white rounded-md px-2 py-1 outline-none text-xs"
                >
                  {uoms.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-[#8b949e]">Supplier:</span>
                <select
                  value={selectedSupplier}
                  onChange={(e) => {
                    setSelectedSupplier(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="bg-[#0d1117] border border-[#30363d] text-white rounded-md px-2 py-1 outline-none text-xs max-w-[160px]"
                >
                  {suppliers.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              {activeFiltersCount > 0 && (
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="ml-auto text-xs text-[#58a6ff] hover:underline cursor-pointer"
                >
                  Clear all filters
                </button>
              )}
            </div>
          )}

          {/* Multi-Sheet Tabs Bar (when workbook has multiple sheets) */}
          {workbookSheets.length > 1 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-[#21262d]">
              <button
                type="button"
                onClick={() => {
                  setActiveSheetTab('All');
                  setCurrentPage(1);
                }}
                className={`px-3 py-1.5 rounded-t-md text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  activeSheetTab === 'All'
                    ? 'bg-[#21262d] text-white border-b-2 border-[#58a6ff]'
                    : 'text-[#8b949e] hover:text-white hover:bg-[#161b22]'
                }`}
              >
                All Sheets ({materials.length})
              </button>
              {workbookSheets.map((sheet) => (
                <button
                  key={sheet.sheetName}
                  type="button"
                  onClick={() => {
                    setActiveSheetTab(sheet.sheetName);
                    setCurrentPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-t-md text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    activeSheetTab === sheet.sheetName
                      ? 'bg-[#21262d] text-white border-b-2 border-[#58a6ff]'
                      : 'text-[#8b949e] hover:text-white hover:bg-[#161b22]'
                  }`}
                >
                  {sheet.sheetName} ({sheet.materials.length})
                </button>
              ))}
            </div>
          )}

          {/* Materials Count & Mode Toggles Bar */}
          <div className="flex flex-wrap items-center justify-between text-xs text-[#8b949e] pt-1 gap-2">
            <div className="flex items-center gap-2">
              <span className="font-medium text-white">{filteredMaterials.length} materials</span>
              {activeSheetTab !== 'All' && (
                <span className="text-[11px] bg-[#21262d] text-[#58a6ff] border border-[#30363d] px-2 py-0.5 rounded">
                  Sheet: {activeSheetTab}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {/* Toggle: Group by Category */}
              <button
                type="button"
                onClick={() => setGroupByCategory(!groupByCategory)}
                className={`text-xs px-2.5 py-1 rounded-md transition-colors cursor-pointer flex items-center gap-1.5 border font-medium ${
                  groupByCategory
                    ? 'bg-[#0c2d48] text-sky-300 border-sky-500/50 shadow-xs'
                    : 'bg-[#161b22] text-[#8b949e] border-[#30363d] hover:text-white'
                }`}
                title="Group all materials under their respective Category banners"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Group by Category</span>
              </button>

              {/* Toggle: 1:1 Excel Raw View (when viewing an imported sheet) */}
              {currentActiveSheet && (
                <button
                  type="button"
                  onClick={() => setView1to1Mode(!view1to1Mode)}
                  className={`text-xs px-2.5 py-1 rounded-md transition-colors cursor-pointer flex items-center gap-1.5 border font-medium ${
                    view1to1Mode
                      ? 'bg-purple-950/60 text-purple-300 border-purple-500/50 shadow-xs'
                      : 'bg-[#161b22] text-[#8b949e] border-[#30363d] hover:text-white'
                  }`}
                  title="View columns and rows exactly 1:1 as imported from Excel file"
                >
                  <Table className="w-3.5 h-3.5" />
                  <span>1:1 Excel Raw View</span>
                </button>
              )}

              {/* Reset to Default Catalog */}
              {canEditMat && canSoftDeleteMat && (
                <button
                  type="button"
                  onClick={handleResetToSource}
                  className="text-[11px] text-[#8b949e] hover:text-white transition-colors cursor-pointer flex items-center gap-1 ml-1"
                  title="Restore default Excel master catalog"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Reset Catalog</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Materials Table */}
        <div className="overflow-hidden rounded-lg border border-[#21262d] bg-[#0d1117] shadow-lg">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[980px]">
              {/* Header Row */}
              <thead>
                {view1to1Mode && currentActiveSheet ? (
                  <tr className="bg-[#161b22] border-b border-[#21262d] text-[11px] font-bold text-purple-300 uppercase tracking-wider">
                    <th className="sticky left-0 bg-[#161b22] py-3 px-2 text-right">ROW</th>
                    {Array.from({ length: currentActiveSheet.sourceColumnCount || 0 }, (_, index) => (
                      <th key={index} className="py-3 px-3 min-w-24">
                        {excelColumnLabel(index)}
                      </th>
                    ))}
                    <th className="py-3 px-3 text-right">ACTIONS</th>
                  </tr>
                ) : (
                  /* Standard Strict Columns: S.NO | CODE | DESCRIPTION | CATEGORY | COLOR | UOM | SUPPLIER | REMARKS | ACTIONS */
                  <tr className="bg-[#161b22] border-b border-[#21262d] text-[11px] font-bold text-[#8b949e] uppercase tracking-wider">
                    <th className="py-3 px-3 text-center" style={{ width: '5%' }}>
                      <span>S.NO</span>
                    </th>
                    <th
                      className="py-3 px-4 cursor-pointer select-none hover:text-white transition-colors"
                      onClick={() => toggleSort('code')}
                      style={{ width: '16%' }}
                    >
                      <div className="flex items-center gap-1.5">
                        <span>CODE</span>
                        <ArrowUpDown className="w-3 h-3 text-[#8b949e]" />
                      </div>
                    </th>
                    <th
                      className="py-3 px-4 cursor-pointer select-none hover:text-white transition-colors"
                      onClick={() => toggleSort('name')}
                      style={{ width: '32%' }}
                    >
                      <div className="flex items-center gap-1.5">
                        <span>DESCRIPTION</span>
                        <ArrowUpDown className="w-3 h-3 text-[#8b949e]" />
                      </div>
                    </th>
                    <th
                      className="py-3 px-4 cursor-pointer select-none hover:text-white transition-colors"
                      onClick={() => toggleSort('category')}
                      style={{ width: '12%' }}
                    >
                      <div className="flex items-center gap-1.5">
                        <span>CATEGORY</span>
                        <ArrowUpDown className="w-3 h-3 text-[#8b949e]" />
                      </div>
                    </th>
                    <th className="py-3 px-3" style={{ width: '8%' }}>
                      <span>COLOR</span>
                    </th>
                    <th className="py-3 px-3 text-center" style={{ width: '6%' }}>
                      <span>UOM</span>
                    </th>
                    <th
                      className="py-3 px-4 cursor-pointer select-none hover:text-white transition-colors"
                      onClick={() => toggleSort('supplier')}
                      style={{ width: '11%' }}
                    >
                      <div className="flex items-center gap-1.5">
                        <span>SUPPLIER</span>
                        <ArrowUpDown className="w-3 h-3 text-[#8b949e]" />
                      </div>
                    </th>
                    <th className="py-3 px-3" style={{ width: '10%' }}>
                      <span>REMARKS</span>
                    </th>
                    <th className="py-3 px-3 text-right" style={{ width: '8%' }}>
                      <span>ACTIONS</span>
                    </th>
                  </tr>
                )}
              </thead>

              {/* Body Rows */}
              <tbody className="divide-y divide-[#21262d] text-xs">
                {view1to1Mode && currentActiveSheet ? (
                  currentActiveSheet.sourceRows ? (
                    filteredSourceRows.map(({ row, rowIndex }) => (
                      <tr key={`source-row-${rowIndex}`} className="hover:bg-[#161b22]">
                        <th className="sticky left-0 bg-[#0d1117] py-2 px-2 text-right font-mono text-[10px] font-normal text-[#6e7681]">
                          {rowIndex + 1}
                        </th>
                        {Array.from({ length: currentActiveSheet.sourceColumnCount || 0 }, (_, columnIndex) => {
                          const cellValue = row[columnIndex];
                          return (
                            <td
                              key={columnIndex}
                              className="py-2 px-3 align-top font-mono text-xs text-[#c9d1d9] whitespace-pre-wrap"
                            >
                              {cellValue === null || cellValue === undefined ? '' : String(cellValue)}
                            </td>
                          );
                        })}
                        <td className="py-2 px-3 align-top text-right">
                          {currentActiveSheet.materials.some((item) => item.rowIndex === rowIndex) && (
                            <button
                              type="button"
                              onClick={() => {
                                const item = currentActiveSheet.materials.find(
                                  (material) => material.rowIndex === rowIndex,
                                );
                                if (item) setViewingItem(item);
                              }}
                              className="p-1.5 text-[#8b949e] hover:text-[#58a6ff] hover:bg-[#21262d] rounded-md transition-colors cursor-pointer"
                              title="View parsed material fields"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td
                        colSpan={(currentActiveSheet.sourceColumnCount || 0) + 1}
                        className="py-12 text-center text-[#8b949e]"
                      >
                        Loading the original sheet data…
                      </td>
                    </tr>
                  )
                ) : paginatedMaterials.length === 0 ? (
                  <tr>
                    <td
                      colSpan={view1to1Mode && currentActiveSheet ? currentActiveSheet.columns.length + 1 : 9}
                      className="py-12 text-center text-[#8b949e]"
                    >
                      <div className="flex flex-col items-center justify-center gap-2">
                        <FileSpreadsheet className="w-8 h-8 text-[#30363d]" />
                        <p className="font-semibold text-white">No materials found</p>
                        <p className="text-xs text-[#8b949e]">
                          {searchTerm || activeFiltersCount > 0
                            ? 'Try clearing your search or filter criteria.'
                            : 'Click "Import Excel" to load your material database.'}
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : groupByCategory && groupedDisplayCategories ? (
                  /* Category Grouped View: Banner Row with Items under Category */
                  groupedDisplayCategories.map((group) => (
                    <React.Fragment key={`cat-group-${group.category}`}>
                      {/* Category Banner Row */}
                      <tr className="bg-[#161f2e] border-y border-[#1e3a5f]/60">
                        <td colSpan={9} className="py-2.5 px-4">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2.5">
                              <FolderOpen className="w-4 h-4 text-[#58a6ff]" />
                              <span className="font-bold text-xs text-white uppercase tracking-wider">
                                {group.category}
                              </span>
                              <span className="text-[10px] bg-[#0d1117] text-[#58a6ff] border border-[#58a6ff]/30 px-2 py-0.5 rounded-full font-mono font-semibold">
                                {group.items.length} {group.items.length === 1 ? 'item' : 'items'}
                              </span>
                            </div>
                            <span className="text-[11px] text-[#8b949e] font-normal">
                              Items under {group.category}
                            </span>
                          </div>
                        </td>
                      </tr>

                      {/* Items under this category */}
                      {group.items.map((item, idx) => (
                        <tr
                          key={item.id}
                          className="hover:bg-[#161b22] transition-colors group"
                        >
                          {/* S.NO */}
                          <td className="py-3 px-3 align-top text-center font-mono text-xs text-[#8b949e]">
                            {item.srNo || idx + 1}
                          </td>

                          {/* CODE (Strictly Code, light-blue mono bold) */}
                          <td className="py-3 px-4 align-top">
                            <span className="text-sky-400 font-mono font-bold text-xs tracking-wide select-all bg-[#0e1726] border border-sky-500/20 px-2 py-0.5 rounded inline-block">
                              {item.code || '—'}
                            </span>
                          </td>

                          {/* DESCRIPTION (Strictly Material Description) */}
                          <td className="py-3 px-4 align-top">
                            <div className="font-semibold text-xs text-[#f0f6fc] leading-snug">
                              {item.description || item.name}
                            </div>
                            {item.specs && item.specs !== (item.description || item.name) && (
                              <div className="text-[11px] text-[#8b949e] font-normal mt-0.5 line-clamp-1">
                                {item.specs}
                              </div>
                            )}
                          </td>

                          {/* CATEGORY */}
                          <td className="py-3 px-4 align-top">
                            <span className="inline-block bg-[#1e293b] text-[#93c5fd] border border-[#3b82f6]/30 px-2.5 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap">
                              {item.category || 'General'}
                            </span>
                          </td>

                          {/* COLOR */}
                          <td className="py-3 px-3 align-top">
                            <span className="text-xs text-[#c9d1d9] font-medium uppercase">
                              {item.color || '—'}
                            </span>
                          </td>

                          {/* UOM */}
                          <td className="py-3 px-3 align-top text-center">
                            <span className="text-xs text-[#8b949e] uppercase font-mono">
                              {item.unit || '—'}
                            </span>
                          </td>

                          {/* SUPPLIER */}
                          <td className="py-3 px-4 align-top">
                            <span
                              className="text-xs text-[#c9d1d9] truncate max-w-[140px] inline-block"
                              title={item.supplier}
                            >
                              {item.supplier || '—'}
                            </span>
                          </td>

                          {/* REMARKS */}
                          <td className="py-3 px-3 align-top">
                            <span
                              className="text-xs text-[#8b949e] truncate max-w-[130px] inline-block"
                              title={item.remarks}
                            >
                              {item.remarks || '—'}
                            </span>
                          </td>

                          {/* ACTIONS */}
                          <td className="py-3 px-3 align-top text-right">
                            <div className="flex items-center justify-end gap-1 text-[#8b949e]">
                              {showTrash ? (
                                <>
                                  {canRestoreMat && (
                                    <button
                                      type="button"
                                      onClick={() => handleRestore(item.id, item.code)}
                                      className="p-1.5 hover:text-[#3fb950] hover:bg-[#21262d] rounded-md transition-colors cursor-pointer"
                                      title="Restore material"
                                    >
                                      <RotateCcw className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  {canPermDeleteMat ? (
                                    <button
                                      type="button"
                                      onClick={() => handlePermanentDelete(item.id, item.code)}
                                      className="p-1.5 text-[#f85149] hover:bg-[#f85149]/20 rounded-md transition-colors cursor-pointer"
                                      title="Delete permanently (Admin only)"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  ) : (
                                    <span className="text-[10px] text-[#8b949e] flex items-center gap-0.5 px-1 py-0.5 bg-[#21262d] rounded">
                                      <Lock className="w-3 h-3" /> Admin
                                    </span>
                                  )}
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => setViewingItem(item)}
                                    className="p-1.5 hover:text-[#58a6ff] hover:bg-[#21262d] rounded-md transition-colors cursor-pointer"
                                    title="View details"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                  </button>
                                  {canEditMat && (
                                    <button
                                      type="button"
                                      onClick={() => handleOpenEditModal(item)}
                                      className="p-1.5 hover:text-[#3fb950] hover:bg-[#21262d] rounded-md transition-colors cursor-pointer"
                                      title="Edit material"
                                    >
                                      <Edit2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  {canCreateMat && (
                                    <button
                                      type="button"
                                      onClick={() => handleDuplicate(item)}
                                      className="p-1.5 hover:text-[#f59e0b] hover:bg-[#21262d] rounded-md transition-colors cursor-pointer"
                                      title="Duplicate row"
                                    >
                                      <Copy className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  {canSoftDeleteMat && (
                                    <button
                                      type="button"
                                      onClick={() => handleSoftDelete(item.id, item.code)}
                                      className="p-1.5 hover:text-[#f85149] hover:bg-[#21262d] rounded-md transition-colors cursor-pointer"
                                      title="Delete material"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </React.Fragment>
                  ))
                ) : (
                  /* Standard Flat Table Rows */
                  paginatedMaterials.map((item, idx) => (
                    <tr
                      key={item.id}
                      className="hover:bg-[#161b22] transition-colors group"
                    >
                      {/* S.NO */}
                      <td className="py-3 px-3 align-top text-center font-mono text-xs text-[#8b949e]">
                        {item.srNo || ((currentPage - 1) * (pageSize > 0 ? pageSize : 0) + idx + 1)}
                      </td>

                      {/* CODE */}
                      <td className="py-3 px-4 align-top">
                        <span className="text-sky-400 font-mono font-bold text-xs tracking-wide select-all bg-[#0e1726] border border-sky-500/20 px-2 py-0.5 rounded inline-block">
                          {item.code || '—'}
                        </span>
                      </td>

                      {/* DESCRIPTION */}
                      <td className="py-3 px-4 align-top">
                        <div className="font-semibold text-xs text-[#f0f6fc] leading-snug">
                          {item.description || item.name}
                        </div>
                        {item.specs && item.specs !== (item.description || item.name) && (
                          <div className="text-[11px] text-[#8b949e] font-normal mt-0.5 line-clamp-1">
                            {item.specs}
                          </div>
                        )}
                      </td>

                      {/* CATEGORY */}
                      <td className="py-3 px-4 align-top">
                        <span className="inline-block bg-[#1e293b] text-[#93c5fd] border border-[#3b82f6]/30 px-2.5 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap">
                          {item.category || 'General'}
                        </span>
                      </td>

                      {/* COLOR */}
                      <td className="py-3 px-3 align-top">
                        <span className="text-xs text-[#c9d1d9] font-medium uppercase">
                          {item.color || '—'}
                        </span>
                      </td>

                      {/* UOM */}
                      <td className="py-3 px-3 align-top text-center">
                        <span className="text-xs text-[#8b949e] uppercase font-mono">
                          {item.unit || '—'}
                        </span>
                      </td>

                      {/* SUPPLIER */}
                      <td className="py-3 px-4 align-top">
                        <span
                          className="text-xs text-[#c9d1d9] truncate max-w-[140px] inline-block"
                          title={item.supplier}
                        >
                          {item.supplier || '—'}
                        </span>
                      </td>

                      {/* REMARKS */}
                      <td className="py-3 px-3 align-top">
                        <span
                          className="text-xs text-[#8b949e] truncate max-w-[130px] inline-block"
                          title={item.remarks}
                        >
                          {item.remarks || '—'}
                        </span>
                      </td>

                      {/* ACTIONS */}
                      <td className="py-3 px-3 align-top text-right">
                        <div className="flex items-center justify-end gap-1 text-[#8b949e]">
                          {showTrash ? (
                            <>
                              {canRestoreMat && (
                                <button
                                  type="button"
                                  onClick={() => handleRestore(item.id, item.code)}
                                  className="p-1.5 hover:text-[#3fb950] hover:bg-[#21262d] rounded-md transition-colors cursor-pointer"
                                  title="Restore material"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {canPermDeleteMat ? (
                                <button
                                  type="button"
                                  onClick={() => handlePermanentDelete(item.id, item.code)}
                                  className="p-1.5 text-[#f85149] hover:bg-[#f85149]/20 rounded-md transition-colors cursor-pointer"
                                  title="Delete permanently (Admin only)"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              ) : (
                                <span className="text-[10px] text-[#8b949e] flex items-center gap-0.5 px-1 py-0.5 bg-[#21262d] rounded">
                                  <Lock className="w-3 h-3" /> Admin
                                </span>
                              )}
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => setViewingItem(item)}
                                className="p-1.5 hover:text-[#58a6ff] hover:bg-[#21262d] rounded-md transition-colors cursor-pointer"
                                title="View details"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              {canEditMat && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditModal(item)}
                                  className="p-1.5 hover:text-[#3fb950] hover:bg-[#21262d] rounded-md transition-colors cursor-pointer"
                                  title="Edit material"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {canCreateMat && (
                                <button
                                  type="button"
                                  onClick={() => handleDuplicate(item)}
                                  className="p-1.5 hover:text-[#f59e0b] hover:bg-[#21262d] rounded-md transition-colors cursor-pointer"
                                  title="Duplicate row"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {canSoftDeleteMat && (
                                <button
                                  type="button"
                                  onClick={() => handleSoftDelete(item.id, item.code)}
                                  className="p-1.5 hover:text-[#f85149] hover:bg-[#21262d] rounded-md transition-colors cursor-pointer"
                                  title="Delete material"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Table Pagination & Page Size Footer */}
          {view1to1Mode && currentActiveSheet && (
            <div className="p-3 bg-[#161b22] border-t border-[#21262d] text-xs text-[#8b949e]">
              Displaying {filteredSourceRows.length} of {currentActiveSheet.sourceRows?.length ?? 0} source rows and{' '}
              {currentActiveSheet.sourceColumnCount ?? 0} source columns in original order.
            </div>
          )}
          <div className={`${view1to1Mode && currentActiveSheet ? 'hidden' : ''} p-3 bg-[#161b22] border-t border-[#21262d] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#8b949e]`}>
            <div className="flex items-center gap-2">
              <span>
                Showing{' '}
                <strong className="text-white">
                  {totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1}
                </strong>{' '}
                to{' '}
                <strong className="text-white">
                  {pageSize === -1 ? totalItems : Math.min(currentPage * pageSize, totalItems)}
                </strong>{' '}
                of <strong className="text-white">{totalItems}</strong> materials
              </span>

              <div className="flex items-center gap-1 ml-3 border-l border-[#30363d] pl-3">
                <span>Per page:</span>
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                  className="bg-[#0d1117] border border-[#30363d] text-white rounded px-2 py-0.5 text-xs outline-none"
                >
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                  <option value={-1}>All</option>
                </select>
              </div>
            </div>

            {pageSize !== -1 && totalPages > 1 && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={currentPage === 1}
                  onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
                  className="px-2.5 py-1 rounded border border-[#30363d] bg-[#0d1117] text-[#c9d1d9] disabled:opacity-30 disabled:cursor-not-allowed hover:bg-[#21262d] transition-colors cursor-pointer flex items-center gap-1"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Previous</span>
                </button>

                <span className="px-2 font-medium text-white">
                  {currentPage} / {totalPages}
                </span>

                <button
                  type="button"
                  disabled={currentPage === totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
                  className="px-2.5 py-1 rounded border border-[#30363d] bg-[#0d1117] text-[#c9d1d9] disabled:opacity-30 disabled:cursor-not-allowed hover:bg-[#21262d] transition-colors cursor-pointer flex items-center gap-1"
                >
                  <span>Next</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* ========================================================================= */}
        {/* IMPORT EXCEL MODAL (Excel as Source of Truth) */}
        {/* ========================================================================= */}
        {isImportModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
            <div className="bg-[#161b22] border border-[#30363d] rounded-xl shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden text-[#c9d1d9]">
              {/* Header */}
              <div className="p-4 border-b border-[#30363d] flex items-center justify-between bg-[#0d1117]">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-[#238636] flex items-center justify-center text-white">
                    <FileSpreadsheet className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-bold text-sm text-white">Import Excel Material Database</h3>
                    <p className="text-xs text-[#8b949e]">
                      Excel is the Source of Truth: all sheets, original columns, and exact codes will be preserved.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsImportModalOpen(false)}
                  className="p-1.5 text-[#8b949e] hover:text-white rounded-lg hover:bg-[#21262d]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Content */}
              <div className="p-5 space-y-4 overflow-y-auto">
                {parsedSheets.length > 0 && (
                  <div className="space-y-3">
                    <div className="p-3 bg-[#0d1117] border border-[#30363d] rounded-lg">
                      <div className="flex items-center justify-between text-xs mb-2">
                        <span className="font-semibold text-white">Detected Sheets & Rows:</span>
                        <span className="text-[#3fb950] font-bold">
                          {parsedSheets.reduce((acc, s) => acc + s.materials.length, 0)} Total Materials
                        </span>
                      </div>

                      <div className="divide-y divide-[#21262d]">
                        {parsedSheets.map((sheet, sIdx) => (
                          <div
                            key={sheet.sheetName}
                            className="py-2 flex items-center justify-between text-xs"
                          >
                            <div className="flex items-center gap-2">
                              <Layers className="w-3.5 h-3.5 text-[#58a6ff]" />
                              <span className="font-semibold text-white">{sheet.sheetName}</span>
                            </div>
                            <div className="flex items-center gap-3 text-[#8b949e]">
                              <span>{sheet.columns.length} columns</span>
                              <span className="font-mono text-sky-400 font-bold">
                                {sheet.materials.length} rows
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Columns Preview */}
                    <div className="text-xs text-[#8b949e]">
                      <span className="font-semibold text-white">Sample Columns Detected: </span>
                      <span>
                        {parsedSheets[0]?.columns.slice(0, 8).join(', ')}
                        {parsedSheets[0]?.columns.length > 8 ? '...' : ''}
                      </span>
                    </div>

                    {/* Source of Truth Guarantee Banner */}
                    <div className="p-3 bg-[#1f242c] border border-[#388bfd]/40 rounded-lg text-xs space-y-1">
                      <div className="flex items-center gap-1.5 text-[#58a6ff] font-bold">
                        <Check className="w-4 h-4" />
                        <span>Source of Truth Guarantee</span>
                      </div>
                      <p className="text-[#8b949e]">
                        • Material codes will be used <strong>strictly as-is</strong>. No codes will be regenerated.
                        <br />
                        • Description, Category, Color, UOM, and Supplier columns are mapped directly.
                        <br />
                        • All extra custom columns from your file are stored and available for TDS autofill.
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Actions Footer */}
              <div className="p-4 bg-[#0d1117] border-t border-[#30363d] flex flex-wrap items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsImportModalOpen(false)}
                  className="px-4 py-2 border border-[#30363d] hover:bg-[#21262d] text-[#c9d1d9] text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  onClick={() => handleConfirmImport(false)}
                  className="px-4 py-2 border border-[#388bfd] text-[#58a6ff] hover:bg-[#388bfd]/15 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  Append to Existing
                </button>

                <button
                  type="button"
                  onClick={() => handleConfirmImport(true)}
                  className="px-4 py-2 bg-[#238636] hover:bg-[#2ea043] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer shadow-xs"
                >
                  Replace Master Database (Source of Truth)
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* VIEW DETAILS MODAL (Eye Icon - Shows All Excel Columns & Data) */}
        {/* ========================================================================= */}
        {viewingItem && (
          <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
            <div className="bg-[#161b22] border border-[#30363d] rounded-xl shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden text-[#c9d1d9]">
              {/* Header */}
              <div className="p-4 border-b border-[#30363d] flex items-center justify-between bg-[#0d1117]">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-[#1f242c] border border-[#388bfd]/40 flex items-center justify-center text-[#58a6ff]">
                    <Eye className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-bold text-sm text-white">Material Details & Excel Data</h3>
                    <p className="text-xs font-mono text-sky-400">{viewingItem.code}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setViewingItem(null)}
                  className="p-1.5 text-[#8b949e] hover:text-white rounded-lg hover:bg-[#21262d]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Body */}
              <div className="p-5 space-y-4 overflow-y-auto">
                {/* Primary Card */}
                <div className="p-3.5 bg-[#0d1117] border border-[#30363d] rounded-lg space-y-2">
                  <div className="text-xs text-[#8b949e]">Description / Material Name:</div>
                  <div className="text-sm font-semibold text-white">{viewingItem.name}</div>
                  {viewingItem.subtitle && (
                    <div className="text-xs text-[#8b949e] uppercase font-mono">
                      Subtitle: {viewingItem.subtitle}
                    </div>
                  )}
                </div>

                {/* Grid Fields */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-2.5 bg-[#0d1117] border border-[#30363d] rounded-lg">
                    <span className="text-[#8b949e] block mb-1">Category</span>
                    <span className="text-white font-semibold">{viewingItem.category || '—'}</span>
                  </div>
                  <div className="p-2.5 bg-[#0d1117] border border-[#30363d] rounded-lg">
                    <span className="text-[#8b949e] block mb-1">Color</span>
                    <span className="text-white font-semibold">{viewingItem.color || '—'}</span>
                  </div>
                  <div className="p-2.5 bg-[#0d1117] border border-[#30363d] rounded-lg">
                    <span className="text-[#8b949e] block mb-1">UOM</span>
                    <span className="text-white font-semibold">{viewingItem.unit || '—'}</span>
                  </div>
                  <div className="p-2.5 bg-[#0d1117] border border-[#30363d] rounded-lg">
                    <span className="text-[#8b949e] block mb-1">Supplier</span>
                    <span className="text-white font-semibold">{viewingItem.supplier || '—'}</span>
                  </div>
                  <div className="p-2.5 bg-[#0d1117] border border-[#30363d] rounded-lg">
                    <span className="text-[#8b949e] block mb-1">Status</span>
                    <span className="text-[#3fb950] font-semibold">{viewingItem.status || 'active'}</span>
                  </div>
                  <div className="p-2.5 bg-[#0d1117] border border-[#30363d] rounded-lg">
                    <span className="text-[#8b949e] block mb-1">Sheet Origin</span>
                    <span className="text-white font-semibold">{viewingItem.sheetName || 'Default'}</span>
                  </div>
                </div>

                {/* All Raw Custom Fields from Excel */}
                {viewingItem.customFields && Object.keys(viewingItem.customFields).length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                      All Imported Columns from Excel ({Object.keys(viewingItem.customFields).length})
                    </h4>
                    <div className="max-h-48 overflow-y-auto border border-[#30363d] rounded-lg bg-[#0d1117]">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="bg-[#161b22] border-b border-[#30363d] text-[11px] text-[#8b949e]">
                            <th className="py-2 px-3">Excel Column</th>
                            <th className="py-2 px-3">Value</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#21262d]">
                          {Object.entries(viewingItem.customFields).map(([colName, colVal]) => (
                            <tr key={colName} className="hover:bg-[#161b22]">
                              <td className="py-1.5 px-3 font-medium text-[#8b949e] w-1/3">
                                {colName}
                              </td>
                              <td className="py-1.5 px-3 text-white font-mono">{String(colVal || '—')}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="p-3 bg-[#0d1117] border-t border-[#30363d] flex justify-end">
                <button
                  type="button"
                  onClick={() => setViewingItem(null)}
                  className="px-4 py-1.5 bg-[#21262d] hover:bg-[#30363d] text-white text-xs font-semibold rounded-lg"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* ADD / EDIT MATERIAL MODAL */}
        {/* ========================================================================= */}
        {isEditModalOpen && editingItem && (
          <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
            <div className="bg-[#161b22] border border-[#30363d] rounded-xl shadow-2xl w-full max-w-xl max-h-[85vh] flex flex-col overflow-hidden text-[#c9d1d9]">
              {/* Header */}
              <div className="p-4 border-b border-[#30363d] flex items-center justify-between bg-[#0d1117]">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-[#238636] flex items-center justify-center text-white">
                    {isAddingNew ? <Plus className="w-4 h-4" /> : <Edit2 className="w-4 h-4" />}
                  </div>
                  <div>
                    <h3 className="font-bold text-sm text-white">
                      {isAddingNew ? 'Add Material to Library' : 'Edit Material'}
                    </h3>
                    <p className="text-xs text-[#8b949e]">
                      Codes are kept exactly as entered and used across all TDS autofills.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="p-1.5 text-[#8b949e] hover:text-white rounded-lg hover:bg-[#21262d]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Form Body */}
              <div className="p-5 space-y-3.5 overflow-y-auto text-xs">
                {/* S.No & Code Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[#8b949e] font-semibold mb-1">
                      S. No (Serial Number)
                    </label>
                    <input
                      type="number"
                      value={editingItem.srNo ?? ''}
                      onChange={(e) => setEditingItem({ ...editingItem, srNo: e.target.value ? Number(e.target.value) : undefined })}
                      placeholder="e.g. 1"
                      className="w-full px-3 py-2 bg-[#0d1117] border border-[#30363d] rounded-lg text-white font-mono outline-none focus:border-[#58a6ff]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[#8b949e] font-semibold mb-1">
                      Material Code (Exact Code) *
                    </label>
                    <input
                      type="text"
                      value={editingItem.code || ''}
                      onChange={(e) => setEditingItem({ ...editingItem, code: e.target.value })}
                      placeholder="e.g. SP - Y011 or (SPSG - 20005.1000)"
                      className="w-full px-3 py-2 bg-[#0d1117] border border-[#30363d] rounded-lg text-white font-mono outline-none focus:border-[#58a6ff]"
                    />
                  </div>
                </div>

                {/* Material Name / Description */}
                <div>
                  <label className="block text-[#8b949e] font-semibold mb-1">
                    Material Description *
                  </label>
                  <textarea
                    rows={2}
                    value={editingItem.description || editingItem.name || ''}
                    onChange={(e) =>
                      setEditingItem({
                        ...editingItem,
                        name: e.target.value,
                        description: e.target.value,
                      })
                    }
                    placeholder="e.g. (BOX KNIT), 45% POLYESTER, 55% SPANDEX, BLACK"
                    className="w-full px-3 py-2 bg-[#0d1117] border border-[#30363d] rounded-lg text-white outline-none focus:border-[#58a6ff]"
                  />
                </div>

                {/* Subtitle / Subcategory */}
                <div>
                  <label className="block text-[#8b949e] font-semibold mb-1">
                    Subtitle (e.g. KNIT, 500*500D PVC Coated, LATEX FOAM)
                  </label>
                  <input
                    type="text"
                    value={editingItem.subtitle || ''}
                    onChange={(e) => setEditingItem({ ...editingItem, subtitle: e.target.value })}
                    placeholder="e.g. KNIT"
                    className="w-full px-3 py-2 bg-[#0d1117] border border-[#30363d] rounded-lg text-white outline-none focus:border-[#58a6ff]"
                  />
                </div>

                {/* Category & Color */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[#8b949e] font-semibold mb-1">Category</label>
                    <input
                      type="text"
                      value={editingItem.category || ''}
                      onChange={(e) => setEditingItem({ ...editingItem, category: e.target.value })}
                      placeholder="e.g. Glove Main Material"
                      className="w-full px-3 py-2 bg-[#0d1117] border border-[#30363d] rounded-lg text-white outline-none focus:border-[#58a6ff]"
                    />
                  </div>
                  <div>
                    <label className="block text-[#8b949e] font-semibold mb-1">Color</label>
                    <input
                      type="text"
                      value={editingItem.color || ''}
                      onChange={(e) => setEditingItem({ ...editingItem, color: e.target.value })}
                      placeholder="e.g. BLACK"
                      className="w-full px-3 py-2 bg-[#0d1117] border border-[#30363d] rounded-lg text-white outline-none focus:border-[#58a6ff]"
                    />
                  </div>
                </div>

                {/* UOM & Supplier */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[#8b949e] font-semibold mb-1">UOM</label>
                    <input
                      type="text"
                      value={editingItem.unit || ''}
                      onChange={(e) => setEditingItem({ ...editingItem, unit: e.target.value })}
                      placeholder="e.g. PAIRS, PCS, YDS, MTR"
                      className="w-full px-3 py-2 bg-[#0d1117] border border-[#30363d] rounded-lg text-white outline-none focus:border-[#58a6ff]"
                    />
                  </div>
                  <div>
                    <label className="block text-[#8b949e] font-semibold mb-1">Supplier</label>
                    <input
                      type="text"
                      value={editingItem.supplier || ''}
                      onChange={(e) => setEditingItem({ ...editingItem, supplier: e.target.value })}
                      placeholder="e.g. Dongguan Winners (DONNA)"
                      className="w-full px-3 py-2 bg-[#0d1117] border border-[#30363d] rounded-lg text-white outline-none focus:border-[#58a6ff]"
                    />
                  </div>
                </div>

                {/* Remarks */}
                <div>
                  <label className="block text-[#8b949e] font-semibold mb-1">Remarks</label>
                  <input
                    type="text"
                    value={editingItem.remarks || ''}
                    onChange={(e) => setEditingItem({ ...editingItem, remarks: e.target.value })}
                    placeholder="e.g. Need to prepare material card"
                    className="w-full px-3 py-2 bg-[#0d1117] border border-[#30363d] rounded-lg text-white outline-none focus:border-[#58a6ff]"
                  />
                </div>
              </div>

              {/* Footer */}
              <div className="p-4 bg-[#0d1117] border-t border-[#30363d] flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="px-4 py-2 border border-[#30363d] hover:bg-[#21262d] text-[#c9d1d9] text-xs font-semibold rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveEdit}
                  className="px-4 py-2 bg-[#238636] hover:bg-[#2ea043] text-white text-xs font-semibold rounded-lg flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{isAddingNew ? 'Add Material' : 'Save Changes'}</span>
                </button>
              </div>
            </div>
          </div>
        )}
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
