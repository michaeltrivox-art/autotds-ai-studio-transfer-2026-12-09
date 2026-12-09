import React, { useState } from 'react';
import { TdsSection, TdsColumn, MaterialItem, BodyPartItem, ProcessItem, TdsRow } from '../../types';
import { Plus, Trash2, ChevronUp, ChevronDown, Copy, Edit2, Check, X, Search, Sparkles, FileSpreadsheet, Layers, RotateCcw, GripVertical } from 'lucide-react';
import { AutocompletePopup } from '../AutocompletePopup';
import { MaterialPickerModal } from './MaterialPickerModal';
import {
  isMaterialsSpecificationSection,
  isProcessSpecificationSection,
} from '../../../server/tdsMaterialsNormalizer.js';

export const COMMON_PROCESSES = [
  'Screen Printing',
  'Heat Transfer / Heat Seal',
  'High Frequency (HF) Embossing',
  'Silicone 3D Printing',
  'Sublimation Printing',
  'Embroidery',
  'Direct Rubber Injection',
  'Laser Etching / Cutting',
  'Reflective Heat Transfer',
  'Stitching / Sewing',
  'Die-Cutting',
  'Lamination',
];

export const COMMON_LOCATIONS = [
  'Backhand',
  'Wrist Strap',
  'Palm',
  'Cuff / Elastic Cuff',
  'Thumb',
  'Index Finger',
  'Pull Loop / Webbing',
  'Side Panel',
  'Finger Gussets',
  'Heel Counter',
  'Collar',
  'Tongue',
];

interface TdsSectionTableProps {
  key?: string;
  section: TdsSection;
  themeColor: string;
  materials: MaterialItem[];
  bodyParts: BodyPartItem[];
  processes: ProcessItem[];
  canEdit?: boolean;
  canDeleteSection?: boolean;
  onUpdateSection: (updated: TdsSection) => void;
  onDeleteSection: () => void;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
}

// Strict Column Classification Helpers
export const isPartCol = (col: { key: string; title: string; type?: string }) => {
  const k = (col.key || '').toLowerCase();
  const t = (col.title || '').toLowerCase();
  return (
    col.type === 'autocomplete_part' ||
    k === 'partname' ||
    k === 'part' ||
    k === 'bodypart' ||
    k === 'body' ||
    t.includes('part') ||
    t.includes('body') ||
    t.includes('component')
  );
};

export const isCodeCol = (col: { key: string; title: string; type?: string }) => {
  if (isPartCol(col)) return false;
  const k = (col.key || '').toLowerCase();
  const t = (col.title || '').toLowerCase();
  if (k.includes('desc') || t.includes('desc')) return false;
  return (
    col.type === 'autocomplete_material' ||
    k === 'code' ||
    k === 'itemcode' ||
    k === 'matcode' ||
    k === 'materialcode' ||
    t.includes('code')
  );
};

export const isDescCol = (col: { key: string; title: string; type?: string }) => {
  if (isPartCol(col)) return false;
  const k = (col.key || '').toLowerCase();
  const t = (col.title || '').toLowerCase();
  if (k.includes('code') || t.includes('code')) return false;
  return (
    k === 'description' ||
    k.includes('desc') ||
    t.includes('description') ||
    (t.includes('material') && !t.includes('code')) ||
    (k === 'material' && !t.includes('code'))
  );
};

export const isColorCol = (col: { key: string; title: string; type?: string }) => {
  if (isPartCol(col) || isCodeCol(col) || isDescCol(col)) return false;
  const k = (col.key || '').toLowerCase();
  const t = (col.title || '').toLowerCase();
  return k.includes('color') || t.includes('color');
};

export const isUomCol = (col: { key: string; title: string; type?: string }) => {
  if (isPartCol(col) || isCodeCol(col) || isDescCol(col)) return false;
  const k = (col.key || '').toLowerCase();
  const t = (col.title || '').toLowerCase();
  return k === 'unit' || k === 'uom' || t === 'uom' || t.includes('unit');
};

export const isSuppCol = (col: { key: string; title: string; type?: string }) => {
  if (isPartCol(col) || isCodeCol(col) || isDescCol(col)) return false;
  const k = (col.key || '').toLowerCase();
  const t = (col.title || '').toLowerCase();
  return k.includes('supp') || t.includes('supp');
};

export const isRemarksCol = (col: { key: string; title: string; type?: string }) => {
  if (isPartCol(col) || isCodeCol(col) || isDescCol(col)) return false;
  const k = (col.key || '').toLowerCase();
  const t = (col.title || '').toLowerCase();
  return k.includes('rem') || t.includes('rem') || k.includes('detail') || t.includes('detail');
};

const isProcessColumn = (col: TdsColumn) =>
  col.type === 'process' ||
  col.key.toLowerCase().includes('process') ||
  col.title.toLowerCase().includes('process');

const sourceColor = (color?: Record<string, any>) => {
  const argb = String(color?.argb || color?.rgb || '').replace(/^#/, '');
  if (/^[0-9a-f]{8}$/i.test(argb)) return `#${argb.slice(2)}`;
  if (/^[0-9a-f]{6}$/i.test(argb)) return `#${argb}`;
  return undefined;
};

const sourceStyleToCss = (style?: Record<string, any>) => {
  if (!style) return {};
  const css: Record<string, string | number> = {};
  const font = style.font || {};
  const alignment = style.alignment || {};
  const fill = style.fill || {};

  if (font.name) css.fontFamily = font.name;
  if (font.size) css.fontSize = `${font.size}pt`;
  if (font.bold) css.fontWeight = 'bold';
  if (font.italic) css.fontStyle = 'italic';
  if (font.underline) css.textDecoration = 'underline';
  const fontColor = sourceColor(font.color);
  if (fontColor) css.color = fontColor;
  const fillColor = sourceColor(fill.fgColor || fill.bgColor);
  if (fillColor && fill.type === 'pattern') css.backgroundColor = fillColor;
  if (alignment.horizontal) {
    css.textAlign = alignment.horizontal === 'centerContinuous' ? 'center' : alignment.horizontal;
  }
  if (alignment.vertical) {
    css.verticalAlign = alignment.vertical === 'middle' ? 'middle' : alignment.vertical;
  }
  if (alignment.wrapText) {
    css.whiteSpace = 'pre-wrap';
    css.overflowWrap = 'anywhere';
  }
  if (Number(alignment.indent) > 0) css.paddingLeft = `${Number(alignment.indent) * 8}px`;

  const borderCss = (border?: Record<string, any>) => {
    if (!border?.style) return undefined;
    const borderStyles: Record<string, string> = {
      hair: '1px dotted',
      dotted: '1px dotted',
      dashed: '1px dashed',
      thin: '1px solid',
      medium: '2px solid',
      thick: '3px solid',
      double: '3px double',
    };
    const rule = borderStyles[String(border.style)] || '1px solid';
    const color = sourceColor(border.color) || '#d4d4d4';
    return `${rule} ${color}`;
  };
  for (const [side, cssSide] of [
    ['top', 'borderTop'],
    ['right', 'borderRight'],
    ['bottom', 'borderBottom'],
    ['left', 'borderLeft'],
  ]) {
    const border = borderCss(style.border?.[side]);
    if (border) css[cssSide] = border;
  }
  return css;
};

const sourceTextStyleToCss = (style?: Record<string, any>) => {
  const css = sourceStyleToCss(style);
  delete css.backgroundColor;
  delete css.borderTop;
  delete css.borderRight;
  delete css.borderBottom;
  delete css.borderLeft;
  return css;
};

const rowHeightStyle = (height?: number) =>
  Number.isFinite(height) && Number(height) > 0
    ? { height: `${Number(height) * (4 / 3)}px` }
    : {};

export function TdsSectionTable({
  section,
  themeColor,
  materials,
  bodyParts,
  processes,
  canEdit = true,
  canDeleteSection = true,
  onUpdateSection,
  onDeleteSection,
  onMoveUp,
  onMoveDown,
}: TdsSectionTableProps) {
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [titleText, setTitleText] = useState(section.title);
  const isMaterialsTable = isMaterialsSpecificationSection(section);
  const isProcessTable = isProcessSpecificationSection(section);
  const isFixedLayoutTable = isMaterialsTable || isProcessTable;
  const [showAddColumn, setShowAddColumn] = useState(false);
  const [newColumnName, setNewColumnName] = useState('');
  const [newColumnType, setNewColumnType] = useState<
    'text' | 'autocomplete_material' | 'autocomplete_part' | 'process' | 'number'
  >('text');

  // Column Title Inline Editing
  const [editingColId, setEditingColId] = useState<string | null>(null);
  const [editingColTitle, setEditingColTitle] = useState('');

  // Category Banner editing
  const [editingBannerRowId, setEditingBannerRowId] = useState<string | null>(null);
  const [bannerText, setBannerText] = useState('');

  // Quick Material Picker Modal for a specific row
  const [pickerTargetRowId, setPickerTargetRowId] = useState<string | null>(null);

  // Active autocomplete cell coordinates
  const [activeCell, setActiveCell] = useState<{
    rowId: string;
    colKey: string;
    type: 'material' | 'part' | 'process';
    value: string;
  } | null>(null);

  // Excel-like Drag & Drop and Resizing State
  const [draggedRowId, setDraggedRowId] = useState<string | null>(null);
  const [dragOverRowId, setDragOverRowId] = useState<string | null>(null);
  const hasProcessColumn = section.columns.some(isProcessColumn);

  const handleStartResizeCol = (colId: string, e: React.MouseEvent) => {
    if (!canEdit) return;
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const thEl = e.currentTarget.parentElement as HTMLElement;
    const columnIndex = section.columns.findIndex((column) => column.id === colId);
    const neighborIndex = columnIndex < section.columns.length - 1
      ? columnIndex + 1
      : columnIndex - 1;
    const headerCells = Array.from(thEl.closest('table')?.querySelectorAll('thead tr:first-child th') || []);
    const columnCell = headerCells[columnIndex] as HTMLElement | undefined;
    const neighborCell = headerCells[neighborIndex] as HTMLElement | undefined;
    if (!columnCell || !neighborCell) return;

    const startWidth = columnCell.getBoundingClientRect().width;
    const neighborStartWidth = neighborCell.getBoundingClientRect().width;
    const combinedWidth = startWidth + neighborStartWidth;
    const minWidth = (column: TdsColumn) => isDescCol(column) ? 140 : 48;

    const onMouseMove = (moveEvent: MouseEvent) => {
      const diff = moveEvent.clientX - startX;
      const selectedWidth = Math.min(
        combinedWidth - minWidth(section.columns[neighborIndex]),
        Math.max(minWidth(section.columns[columnIndex]), startWidth + diff),
      );
      const neighborWidth = combinedWidth - selectedWidth;
      const updatedCols = section.columns.map((column, index) => {
        if (index === columnIndex) {
          return { ...column, width: `${(selectedWidth / combinedWidth) * 100}%` };
        }
        if (index === neighborIndex) {
          return { ...column, width: `${(neighborWidth / combinedWidth) * 100}%` };
        }
        return column;
      });
      onUpdateSection({ ...section, columns: updatedCols });
    };

    const onMouseUp = () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  const handleDragStart = (e: React.DragEvent, rowId: string) => {
    setDraggedRowId(rowId);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', rowId);
  };

  const handleDragOver = (e: React.DragEvent, rowId: string) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverRowId !== rowId) {
      setDragOverRowId(rowId);
    }
  };

  const handleDrop = (e: React.DragEvent, targetRowId: string) => {
    e.preventDefault();
    if (!draggedRowId || draggedRowId === targetRowId) {
      setDraggedRowId(null);
      setDragOverRowId(null);
      return;
    }
    
    const sourceIndex = section.rows.findIndex((r) => r.id === draggedRowId);
    const targetIndex = section.rows.findIndex((r) => r.id === targetRowId);
    
    if (sourceIndex === -1 || targetIndex === -1) {
      setDraggedRowId(null);
      setDragOverRowId(null);
      return;
    }

    const newRows = [...section.rows];
    const [moved] = newRows.splice(sourceIndex, 1);
    newRows.splice(targetIndex, 0, moved);
    onUpdateSection({ ...section, rows: newRows });
    
    setDraggedRowId(null);
    setDragOverRowId(null);
  };

  const handleStartEditCol = (colId: string, currentTitle: string) => {
    if (!canEdit) return;
    setEditingColId(colId);
    setEditingColTitle(currentTitle);
  };

  const handleSaveColTitle = (colId: string) => {
    if (!canEdit) return;
    if (editingColTitle.trim()) {
      const updatedCols = section.columns.map((c) =>
        c.id === colId ? { ...c, title: editingColTitle.toUpperCase().trim() } : c
      );
      onUpdateSection({ ...section, columns: updatedCols });
    }
    setEditingColId(null);
  };

  const handleCellChange = (rowId: string, colKey: string, value: string) => {
    if (!canEdit) return;
    const targetCol = section.columns.find((c) => c.key === colKey);
    const isTargetDesc = targetCol ? isDescCol(targetCol) && !hasProcessColumn : false;
    const isTargetCode = targetCol ? isCodeCol(targetCol) : false;
    const isTargetPart = targetCol ? isPartCol(targetCol) : false;

    const descCol = section.columns.find(isDescCol);
    const codeCol = section.columns.find(isCodeCol);
    const colorCol = section.columns.find(isColorCol);
    const uomCol = section.columns.find(isUomCol);
    const suppCol = section.columns.find(isSuppCol);
    const remCol = section.columns.find(isRemarksCol);

    const updatedRows = section.rows.map((row) => {
      if (row.id === rowId) {
        const updatedRow: any = { ...row, [colKey]: value };

        // Just update values without premature auto-fill; popup handles selection
        if (isTargetDesc) {
          updatedRow.description = value;
          const normalizeMaterialText = (text: string) => text.trim().replace(/\s+/g, ' ').toLowerCase();
          const selectedMaterial = materials.find((material) => {
            const description = normalizeMaterialText(material.description || '');
            const name = normalizeMaterialText(material.name || '');
            const entered = normalizeMaterialText(value);
            return Boolean(entered) && (entered === description || entered === name);
          });
          if (selectedMaterial && codeCol && section.sourceCellMapping !== 'exact-excel') {
            updatedRow[codeCol.key] = selectedMaterial.code;
            updatedRow.code = selectedMaterial.code;
          }
        } else if (isTargetCode) {
          updatedRow.code = value;
        } else if (isTargetPart) {
          updatedRow.partName = value;
        }

        // Supplier confirmation highlight check
        if (suppCol && colKey === suppCol.key) {
          if (value.toUpperCase().includes('CONFIRM')) {
            updatedRow.highlight = 'yellow';
          }
        }

        return updatedRow;
      }
      return row;
    });

    onUpdateSection({ ...section, rows: updatedRows });

    // Open autocomplete popup according to column type
    const isTargetProcess = targetCol ? (targetCol.type === 'process' || targetCol.key.toLowerCase().includes('process') || targetCol.title.toLowerCase().includes('process')) : false;

    if (isTargetDesc || isTargetCode) {
      setActiveCell({ rowId, colKey, type: 'material', value });
    } else if (isTargetPart) {
      setActiveCell({ rowId, colKey, type: 'part', value });
    } else if (isTargetProcess) {
      setActiveCell({ rowId, colKey, type: 'process', value });
    } else {
      setActiveCell(null);
    }
  };

  const handleSelectMaterial = (material: MaterialItem, targetRowId?: string) => {
    const rowToFill = targetRowId || activeCell?.rowId;
    if (!rowToFill) return;

    const descCol = section.columns.find(isDescCol);
    const codeCol = section.columns.find(isCodeCol);
    const colorCol = section.columns.find(isColorCol);
    const uomCol = section.columns.find(isUomCol);
    const suppCol = section.columns.find(isSuppCol);
    const remCol = section.columns.find(isRemarksCol);

    const updatedRows = section.rows.map((row) => {
      if (row.id === rowToFill) {
        const newRow: any = { ...row };

        // 1. Description ONLY in Description column
        const descVal = material.description || material.name;
        if (descCol) {
          newRow[descCol.key] = descVal;
        }
        newRow.description = descVal;

        // 2. Code ONLY in Code column
        if (codeCol) {
          newRow[codeCol.key] = material.code;
        }
        newRow.code = material.code;

        // 3. Other spec columns IF present in this section
        if (colorCol && material.color && material.color !== '-') {
          newRow[colorCol.key] = material.color;
        }
        if (uomCol && material.unit) {
          newRow[uomCol.key] = material.unit;
        }
        if (suppCol && material.supplier) {
          newRow[suppCol.key] = material.supplier;
        }
        if (remCol && material.remarks) {
          newRow[remCol.key] = material.remarks;
        }

        // STRICT CONSTRAINT: Autofill must NEVER put data into Body or Body Parts!
        // Preserve any column that is a part column
        section.columns.forEach((col) => {
          if (isPartCol(col)) {
            newRow[col.key] = row[col.key] || '';
          }
        });

        // Highlight
        if (String(newRow.supplier || '').toUpperCase().includes('CONFIRM')) {
          newRow.highlight = 'yellow';
        } else if (material.highlight) {
          newRow.highlight = material.highlight;
        }

        return newRow;
      }
      return row;
    });

    onUpdateSection({ ...section, rows: updatedRows });
    setActiveCell(null);
    setPickerTargetRowId(null);
  };

  const handleSelectBodyPart = (part: BodyPartItem) => {
    if (!activeCell) return;

    const updatedRows = section.rows.map((row) => {
      if (row.id === activeCell.rowId) {
        return {
          ...row,
          [activeCell.colKey]: part.name,
          partName: part.name,
        };
      }
      return row;
    });

    onUpdateSection({ ...section, rows: updatedRows });
    setActiveCell(null);
  };

  const handleAddRow = () => {
    const newRowId = `row-${section.id}-${Math.random().toString(36).substring(2, 9)}`;
    const newRowObj: Record<string, any> = { id: newRowId };

    // Find highest SR number
    const highestSr = section.rows.reduce((max, r) => {
      const num = Number(r.srNo);
      return !isNaN(num) && num > max ? num : max;
    }, 0);

    section.columns.forEach((col) => {
      const lKey = col.key.toLowerCase();
      if (lKey === 'srno' || col.title.toUpperCase().includes('SR')) {
        newRowObj[col.key] = highestSr + 1;
      } else if (lKey === 'uom' || col.title.toUpperCase() === 'UOM') {
        newRowObj[col.key] = 'MTR';
      } else {
        newRowObj[col.key] = '';
      }
    });

    newRowObj.srNo = highestSr + 1;

    onUpdateSection({
      ...section,
      rows: [...section.rows, newRowObj as any],
    });
  };

  const handleAddRowBelow = (targetRowId: string) => {
    const targetIdx = section.rows.findIndex((r) => r.id === targetRowId);
    if (targetIdx === -1) return;

    const newRowId = `row-${section.id}-${Math.random().toString(36).substring(2, 9)}`;
    const newRowObj: Record<string, any> = { id: newRowId };

    // Find highest SR number up to this index
    const previousRows = section.rows.slice(0, targetIdx + 1);
    const lastSr = previousRows.reduce((max, r) => {
      const num = Number(r.srNo);
      return !isNaN(num) && num > max ? num : max;
    }, 0);

    section.columns.forEach((col) => {
      const lKey = col.key.toLowerCase();
      if (lKey === 'srno' || col.title.toUpperCase().includes('SR')) {
        newRowObj[col.key] = lastSr + 1;
      } else if (lKey === 'uom' || col.title.toUpperCase() === 'UOM') {
        newRowObj[col.key] = 'MTR';
      } else {
        newRowObj[col.key] = '';
      }
    });

    newRowObj.srNo = lastSr + 1;

    const newRows = [...section.rows];
    newRows.splice(targetIdx + 1, 0, newRowObj as any);

    onUpdateSection({
      ...section,
      rows: newRows,
    });
  };

  const handleAddCategoryBanner = (title = 'NEW CATEGORY') => {
    const bannerRow: TdsRow = {
      id: `banner-${Math.random().toString(36).substring(2, 9)}`,
      isGroupHeader: true,
      groupTitle: title.toUpperCase(),
    };

    onUpdateSection({
      ...section,
      rows: [...section.rows, bannerRow],
    });
  };

  const handleSaveBanner = (rowId: string) => {
    if (bannerText.trim()) {
      const newRows = section.rows.map((r) =>
        r.id === rowId ? { ...r, groupTitle: bannerText.toUpperCase().trim() } : r
      );
      onUpdateSection({ ...section, rows: newRows });
    }
    setEditingBannerRowId(null);
  };

  const handleDeleteRow = (rowId: string) => {
    onUpdateSection({
      ...section,
      rows: section.rows.filter((r) => r.id !== rowId),
    });
  };

  const handleDuplicateRow = (rowId: string) => {
    const targetIdx = section.rows.findIndex((r) => r.id === rowId);
    if (targetIdx === -1) return;

    const source = section.rows[targetIdx];
    const cloned = {
      ...source,
      id: `row-${section.id}-${Math.random().toString(36).substring(2, 9)}`,
      sourceRowIndex: undefined,
      sourceSpacerBeforeHeight: undefined,
    };

    const newRows = [...section.rows];
    newRows.splice(targetIdx + 1, 0, cloned);

    onUpdateSection({
      ...section,
      rows: newRows,
    });
  };

  const handleAddColumn = () => {
    if (!newColumnName.trim()) return;

    const lTitle = newColumnName.toLowerCase().trim();
    let key = lTitle.replace(/[^a-z0-9]/g, '_');
    if (newColumnType === 'autocomplete_part' || lTitle.includes('part') || lTitle.includes('body')) {
      key = 'partName';
    } else if (newColumnType === 'autocomplete_material' || lTitle.includes('code')) {
      key = 'code';
    } else if (lTitle.includes('desc')) {
      key = 'description';
    } else if (lTitle.includes('color')) {
      key = 'color';
    } else if (lTitle.includes('uom') || lTitle.includes('unit')) {
      key = 'unit';
    } else if (lTitle.includes('supp')) {
      key = 'supplier';
    } else if (lTitle.includes('rem')) {
      key = 'remarks';
    } else {
      key = `${key}_${Math.random().toString(36).substring(2, 9).toString().slice(-4)}`;
    }

    const newCol: TdsColumn = {
      id: `col-${Math.random().toString(36).substring(2, 9)}`,
      key,
      title: newColumnName.toUpperCase().trim(),
      type: newColumnType,
      width: 'auto',
    };

    const updatedRows = section.rows.map((row) => ({
      ...row,
      [key]: '',
    }));

    onUpdateSection({
      ...section,
      columns: [...section.columns, newCol],
      rows: updatedRows,
    });

    setNewColumnName('');
    setShowAddColumn(false);
  };

  const handleDeleteColumn = (colId: string) => {
    if (section.columns.length <= 1) {
      alert('Section must have at least 1 column.');
      return;
    }

    const colToDelete = section.columns.find((c) => c.id === colId);
    if (!colToDelete) return;

    const updatedCols = section.columns.filter((c) => c.id !== colId);
    const updatedRows = section.rows.map((row) => {
      const copy = { ...row };
      delete copy[colToDelete.key];
      return copy;
    });

    onUpdateSection({
      ...section,
      columns: updatedCols,
      rows: updatedRows,
    });
  };

  const handleSaveTitle = () => {
    if (titleText.trim()) {
      onUpdateSection({ ...section, title: titleText.toUpperCase().trim() });
    }
    setIsEditingTitle(false);
  };

  // Cell Background calculation to faithfully match screenshot styling
  const getCellBgClass = (row: TdsRow, col: TdsColumn, val: string) => {
    const lKey = col.key.toLowerCase();
    const lTitle = col.title.toLowerCase();

    // Supplier column: bright yellow on NEED CONFIRM or row.highlight === 'yellow'
    if (lKey === 'supplier' || lTitle.includes('supp')) {
      if (val.toUpperCase().includes('CONFIRM') || row.highlight === 'yellow') {
        return 'bg-[#FFFF00] font-bold text-neutral-900';
      }
    }

    // Material Description column: orange highlight on Giga Grip / special rows
    if (lKey === 'description' || lTitle.includes('desc')) {
      if (row.highlight === 'orange') {
        return 'bg-[#F4B084] font-medium text-neutral-900';
      }
    }

    return '';
  };

  return (
    <div className="w-full border-b border-neutral-300 bg-white relative">
      {section.sourceSpacerHeight ? (
        <div aria-hidden="true" style={{ height: `${section.sourceSpacerHeight * (4 / 3)}px` }} />
      ) : null}

      {/* Section Header Bar */}
      <div
        className="px-4 py-2.5 flex items-center justify-between text-white font-black tracking-wider uppercase text-xs sm:text-sm select-none shadow-2xs"
        style={{
          backgroundColor: themeColor || '#195b24',
          ...rowHeightStyle(section.sourceBannerHeight),
          ...sourceStyleToCss(section.sourceBannerStyle),
        }}
      >
        <div className="flex items-center gap-2.5">
          {isEditingTitle ? (
            <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
              <input
                type="text"
                value={titleText}
                onChange={(e) => setTitleText(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSaveTitle()}
                className="bg-black/30 text-white font-black px-2 py-0.5 text-xs rounded border border-white/40 outline-none uppercase"
                autoFocus
              />
              <button
                type="button"
                onClick={handleSaveTitle}
                className="p-1 hover:bg-black/20 rounded"
              >
                <Check className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setIsEditingTitle(false)}
                className="p-1 hover:bg-black/20 rounded text-rose-300"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
              <div className="flex items-center gap-2">
                <span
                  onClick={() => {
                    if (canEdit) setIsEditingTitle(true);
                  }}
                  className={`${canEdit ? 'cursor-pointer hover:underline' : ''} flex items-center gap-1.5`}
                  title={canEdit ? 'Click to edit section title' : undefined}
                >
                  {section.title}
                  {canEdit && <Edit2 className="w-3 h-3 opacity-60 hover:opacity-100 print:hidden" />}
                </span>
              </div>
          )}
        </div>

        {/* Section Quick Format Switches & Action Controls */}
        {(canEdit || canDeleteSection) && (
          <div data-export-hidden="true" className="flex items-center gap-1.5 print:hidden">
            <div className="flex items-center gap-0.5 ml-1 border-l border-white/20 pl-1">
              {canEdit && onMoveUp && (
                <button
                  type="button"
                  onClick={onMoveUp}
                  className="p-1 hover:bg-black/30 rounded text-white/80 hover:text-white"
                  title="Move Section Up"
                  data-export-hidden="true"
                >
                  <ChevronUp className="w-3.5 h-3.5" />
                </button>
              )}
              {canEdit && onMoveDown && (
                <button
                  type="button"
                  onClick={onMoveDown}
                  className="p-1 hover:bg-black/30 rounded text-white/80 hover:text-white"
                  title="Move Section Down"
                  data-export-hidden="true"
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
              )}
              {(canDeleteSection || canEdit) && (
                <button
                  type="button"
                  onClick={onDeleteSection}
                  className="p-1 hover:bg-rose-700/80 rounded text-white/80 hover:text-white ml-0.5"
                  title="Delete Entire Section"
                  data-export-hidden="true"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Add Column Bar */}
      {canEdit && !isFixedLayoutTable && showAddColumn && (
        <div
          data-export-hidden="true"
          className="bg-neutral-100 p-2.5 border-b border-neutral-300 flex flex-wrap items-center justify-between gap-2 text-xs print:hidden animate-in slide-in-from-top-1"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-neutral-700">Add New Column:</span>
            <input
              type="text"
              placeholder="e.g. COLOR, SUPPLIERS, UOM, REMARKS"
              value={newColumnName}
              onChange={(e) => setNewColumnName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleAddColumn()}
              className="px-2.5 py-1 border border-neutral-300 rounded bg-white text-xs outline-none focus:border-emerald-600 uppercase"
              autoFocus
            />
            <select
              value={newColumnType}
              onChange={(e) => setNewColumnType(e.target.value as any)}
              className="px-2 py-1 border border-neutral-300 rounded bg-white text-xs text-neutral-800 outline-none"
            >
              <option value="text">General Text</option>
              <option value="autocomplete_part">Product Component (Body, Palm...)</option>
              <option value="autocomplete_material">Material Code (Autofill)</option>
              <option value="process">Process / Operation</option>
              <option value="number">Number / Serial</option>
            </select>
            <button
              type="button"
              onClick={handleAddColumn}
              className="px-3 py-1 bg-emerald-700 hover:bg-emerald-800 text-white rounded font-medium flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Add
            </button>
          </div>
          <button
            type="button"
            onClick={() => setShowAddColumn(false)}
            className="text-neutral-500 hover:text-neutral-800 p-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Table Data Grid */}
      <div className="w-full overflow-x-auto overflow-y-visible relative">
        <table className="w-full table-fixed border-collapse text-xs">
          <thead>
            <tr
              className={`text-white ${section.sourceCellMapping === 'exact-excel' ? '' : 'uppercase'} text-[11px] font-bold tracking-wider bg-[#171717]`}
              style={rowHeightStyle(section.sourceHeaderHeight)}
            >
              {section.columns.map((col) => {
                const isSrCol = col.key.toLowerCase().includes('sr') || col.title.includes('SR');
                const isUomCol = col.key.toLowerCase() === 'uom' || col.title === 'UOM';
                const isColorCol = col.key.toLowerCase() === 'color' || col.title === 'COLOR';

                return (
                  <th
                    key={col.id}
                    className={`border-r px-2 py-2 text-center font-bold tracking-wider select-none relative group last:border-r-0 border-neutral-700 ${isSrCol ? 'w-12 text-center' : isUomCol ? 'w-16 text-center' : isColorCol ? 'w-24 text-center' : ''}`}
                    style={{
                      width: col.width || 'auto',
                      ...sourceStyleToCss(col.sourceStyle),
                    }}
                  >
                    {editingColId === col.id ? (
                      <div className="flex items-center justify-center gap-1">
                        <input
                          type="text"
                          value={editingColTitle}
                          onChange={(e) => setEditingColTitle(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleSaveColTitle(col.id);
                            if (e.key === 'Escape') setEditingColId(null);
                          }}
                          className="px-1 py-0.5 text-[11px] text-neutral-900 bg-white rounded uppercase font-bold text-center outline-none w-full max-w-[120px]"
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveColTitle(col.id)}
                          className="p-0.5 text-emerald-400 hover:text-white"
                          title="Save column title"
                        >
                          <Check className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingColId(null)}
                          className="p-0.5 text-neutral-400 hover:text-white"
                          title="Cancel"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-center gap-1 group/col">
                        <span
                          onClick={() => {
                            if (canEdit && !isFixedLayoutTable) handleStartEditCol(col.id, col.title);
                          }}
                          className={canEdit && !isFixedLayoutTable ? 'cursor-pointer hover:underline' : ''}
                          title={canEdit && !isFixedLayoutTable ? 'Click to rename column header' : undefined}
                        >
                          {col.title}
                        </span>
                        {canEdit && !isFixedLayoutTable && (
                          <button
                            type="button"
                            onClick={() => handleStartEditCol(col.id, col.title)}
                            className="text-neutral-400 hover:text-white p-0.5 opacity-0 group-hover/col:opacity-100 transition-opacity print:hidden"
                            title="Rename column header"
                          >
                            <Edit2 className="w-2.5 h-2.5" />
                          </button>
                        )}
                        {canEdit && !isFixedLayoutTable && section.columns.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleDeleteColumn(col.id)}
                            className="text-neutral-400 hover:text-rose-300 p-0.5 opacity-0 group-hover/col:opacity-100 transition-opacity print:hidden"
                            title="Delete this column"
                          >
                            <Trash2 className="w-2.5 h-2.5" />
                          </button>
                        )}
                      </div>
                    )}
                    {/* Excel-like Column Resize Handle */}
                    {canEdit && (
                      <div
                        onMouseDown={(e) => handleStartResizeCol(col.id, e)}
                        className="absolute right-0 top-0 bottom-0 w-2.5 cursor-col-resize hover:bg-emerald-400 active:bg-emerald-500 z-20 print:hidden select-none"
                        title="Drag to resize column width"
                        data-export-hidden="true"
                      />
                    )}
                  </th>
                );
              })}
              {/* Plus Column Header */}
              {canEdit && !isFixedLayoutTable && (
                <th
                  data-export-hidden="true"
                  className={`w-8 border-l px-1 py-2 text-center text-neutral-400 hover:text-white print:hidden bg-[#171717] border-neutral-700`}
                >
                  <button
                    type="button"
                    onClick={() => setShowAddColumn(!showAddColumn)}
                    className="w-full h-full flex items-center justify-center hover:bg-white/10 rounded p-0.5"
                    title="Add custom column"
                    data-export-hidden="true"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </th>
              )}
            </tr>
          </thead>

          <tbody>
            {section.rows.length === 0 ? (
              <tr>
                <td colSpan={section.columns.length + (canEdit && !isFixedLayoutTable ? 1 : 0)} className="py-8 text-center text-neutral-400 text-xs bg-neutral-50">
                  <span>No rows in this section.</span>{' '}
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => {
                        const newRow: Record<string, any> = { id: `row-${Math.random().toString(36).substring(2, 9)}` };
                        section.columns.forEach((c) => { newRow[c.key] = ''; });
                        onUpdateSection({ ...section, rows: [newRow as any] });
                      }}
                      className="text-emerald-700 font-bold hover:underline ml-1"
                    >
                      + Add Row
                    </button>
                  )}
                </td>
              </tr>
            ) : (
              section.rows.map((row, rIdx) => {
              const spacerHeight = Number(row.sourceSpacerBeforeHeight || 0) * (4 / 3);
              const sourceSpacer = spacerHeight > 0 ? (
                <tr key={`source-spacer-${row.id}-${rIdx}`} aria-hidden="true">
                  <td
                    colSpan={section.columns.length + (canEdit && !isFixedLayoutTable ? 1 : 0)}
                    style={{ height: `${spacerHeight}px`, padding: 0, border: 0 }}
                  />
                </tr>
              ) : null;
              // 1. Render Full-Width Category Banner Row (GIGA GRIP, DUMBEX, SOFTY)
              if (row.isGroupHeader) {
                return (
                  <React.Fragment key={row.id || `banner-${rIdx}`}>
                    {sourceSpacer}
                    <tr
                      style={rowHeightStyle(row.sourceHeight)}
                      onDragOver={(e) => handleDragOver(e, row.id)}
                      onDrop={(e) => handleDrop(e, row.id)}
                      className={`bg-[#D9E1F2] border-y-2 border-neutral-300 group/banner select-none transition-all ${
                        dragOverRowId === row.id ? 'border-t-2 border-t-emerald-600 bg-emerald-100' : ''
                      } ${draggedRowId === row.id ? 'opacity-40' : ''}`}
                    >
                    <td
                      colSpan={section.columns.length + (canEdit && !isFixedLayoutTable ? 1 : 0)}
                      className="py-1.5 px-4 text-center font-black text-neutral-900 tracking-wider text-xs uppercase relative"
                      style={sourceStyleToCss(row.sourceStyle)}
                    >
                      <div className="flex items-center justify-center gap-3">
                        {canEdit && (
                          <div
                            draggable={true}
                            onDragStart={(e) => handleDragStart(e, row.id)}
                            className="cursor-grab active:cursor-grabbing text-neutral-500 hover:text-neutral-900 p-0.5 rounded print:hidden"
                            title="Drag to reorder category banner"
                            data-export-hidden="true"
                          >
                            <GripVertical className="w-3.5 h-3.5" />
                          </div>
                        )}
                        {canEdit && editingBannerRowId === row.id ? (
                          <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                            <input
                              type="text"
                              value={bannerText}
                              onChange={(e) => setBannerText(e.target.value)}
                              onKeyDown={(e) => e.key === 'Enter' && handleSaveBanner(row.id)}
                              className="px-2 py-0.5 border border-neutral-400 bg-white font-black text-xs rounded uppercase outline-none text-[#1F3864]"
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={() => handleSaveBanner(row.id)}
                              className="p-1 hover:bg-neutral-200 rounded text-emerald-800"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingBannerRowId(null)}
                              className="p-1 hover:bg-neutral-200 rounded text-neutral-500"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <span
                            onClick={() => {
                              if (!canEdit) return;
                              setEditingBannerRowId(row.id);
                              setBannerText(row.groupTitle || '');
                            }}
                            className={`${canEdit ? 'cursor-pointer hover:underline' : ''} text-[#1F3864] text-xs font-black tracking-widest flex items-center gap-1.5`}
                            title={canEdit ? 'Click to rename category banner' : undefined}
                          >
                            {row.groupTitle || 'CATEGORY'}
                            {canEdit && <Edit2 className="w-3 h-3 opacity-50 hover:opacity-100 print:hidden" />}
                          </span>
                        )}

                        {canEdit && (
                          <div
                            data-export-hidden="true"
                            className="flex items-center gap-1 print:hidden opacity-80 hover:opacity-100 transition-opacity"
                          >
                            <button
                              type="button"
                              onClick={() => handleAddRowBelow(row.id)}
                              className="px-2 py-0.5 bg-white/80 hover:bg-white text-neutral-800 rounded text-[11px] font-bold flex items-center gap-1 border border-neutral-300 shadow-2xs"
                              title="Add a material row under this category"
                            >
                              <Plus className="w-3 h-3 text-emerald-700 stroke-[2.5]" />
                              <span>Add Row Under Banner</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteRow(row.id)}
                              className="p-1 text-neutral-500 hover:text-rose-600 hover:bg-rose-50 rounded"
                              title="Delete category banner"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                      </div>
                    </td>
                    </tr>
                  </React.Fragment>
                );
              }

              // 2. Render Standard Data Row
              return (
                <React.Fragment key={row.id ? `${row.id}-${rIdx}` : `sec-row-${rIdx}`}>
                {sourceSpacer}
                <tr
                  style={rowHeightStyle(row.sourceHeight)}
                  onDragOver={(e) => handleDragOver(e, row.id)}
                  onDrop={(e) => handleDrop(e, row.id)}
                  className={`group/row hover:bg-neutral-50/80 border-b border-neutral-200 transition-colors ${
                    dragOverRowId === row.id ? 'border-t-2 border-t-emerald-600 bg-emerald-50/70' : ''
                  } ${draggedRowId === row.id ? 'opacity-40 bg-neutral-100' : ''}`}
                >
                  {section.columns.map((col, cIdx) => {
                    const val = String(row[col.key] !== undefined ? row[col.key] : (row.customFields?.[col.title] || ''));
                    const isCurrentActive =
                      activeCell?.rowId === row.id && activeCell?.colKey === col.key;
                    const isColPart = isPartCol(col);
                    const isColCode = isCodeCol(col);
                    const isColDesc = isDescCol(col) && !hasProcessColumn;
                    const isColColor = isColorCol(col);
                    const isColUom = isUomCol(col);
                    const isColSupp = isSuppCol(col);
                    const isColRemarks = isRemarksCol(col);
                    const isSrCol = col.key.toLowerCase().includes('sr') || col.title.includes('SR');
                    const isProcessCol = isProcessColumn(col);
                    const isLocationCol = col.key.toLowerCase().includes('location') || col.title.toLowerCase().includes('location') || col.title.toLowerCase().includes('placement');

                    const customBg = getCellBgClass(row, col, val);
                    const datalistId = `dl-${col.id}-${row.id}`;

                    return (
                      <td
                        key={col.id ? `${col.id}-${cIdx}` : `col-${col.key}-${cIdx}`}
                        className={`border-r border-neutral-300 px-2 py-1 relative focus-within:bg-emerald-50/50 ${customBg}`}
                        style={sourceStyleToCss(row.sourceCellStyles?.[col.key])}
                      >
                        <div className="flex items-center gap-1 relative">
                          <textarea
                            rows={1}
                            value={val}
                            readOnly={!canEdit}
                            title={val || undefined}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && !e.shiftKey) e.preventDefault();
                            }}
                            placeholder={
                              isSrCol
                                ? `${rIdx + 1}`
                                : isProcessCol
                                ? 'Process (e.g. Screen Printing)'
                                : isLocationCol
                                ? 'Placement (e.g. Backhand)'
                                : isColPart
                                ? 'Body / part name'
                                : isColCode
                                ? 'Code (e.g. LAT-001)'
                                : isColDesc
                                ? 'Select or type description'
                                : isColUom
                                ? 'MTR'
                                : isColColor
                                ? 'Color'
                                : isColSupp
                                ? 'Supplier'
                                : isColRemarks
                                ? 'Remarks'
                                : ''
                            }
                            onChange={(e) => {
                              if (!canEdit) return;
                              const newVal = e.target.value;
                              e.currentTarget.style.height = 'auto';
                              e.currentTarget.style.height = `${e.currentTarget.scrollHeight}px`;
                              handleCellChange(row.id, col.key, newVal);
                              if ((isColDesc || isColCode) && !hasProcessColumn) {
                                setActiveCell({ rowId: row.id, colKey: col.key, type: 'material', value: newVal });
                              } else if (isColPart) {
                                setActiveCell({ rowId: row.id, colKey: col.key, type: 'part', value: newVal });
                              } else if (isProcessCol) {
                                setActiveCell({ rowId: row.id, colKey: col.key, type: 'process', value: newVal });
                              }
                            }}
                            onFocus={() => {
                              if (!canEdit) return;
                              if ((isColDesc || isColCode) && !hasProcessColumn) {
                                setActiveCell({ rowId: row.id, colKey: col.key, type: 'material', value: val });
                              } else if (isColPart) {
                                setActiveCell({ rowId: row.id, colKey: col.key, type: 'part', value: val });
                              } else if (isProcessCol) {
                                setActiveCell({ rowId: row.id, colKey: col.key, type: 'process', value: val });
                              }
                            }}
                            ref={(element) => {
                              if (element) {
                                element.style.height = 'auto';
                                element.style.height = `${element.scrollHeight}px`;
                              }
                            }}
                            className={`block min-w-0 w-full resize-none overflow-hidden whitespace-pre-wrap break-words text-xs leading-5 text-neutral-900 placeholder-neutral-300 outline-none bg-transparent py-0.5 ${
                              isSrCol
                                ? 'text-center font-bold text-neutral-800'
                                : isColCode
                                ? 'font-mono font-bold text-neutral-900'
                                : isColPart
                                ? 'font-semibold text-neutral-900'
                                : isProcessCol
                                ? 'font-semibold text-neutral-900'
                                : isColUom
                                ? 'text-center font-semibold text-neutral-800 uppercase'
                                : isColColor
                                ? 'text-center font-medium text-neutral-800 uppercase'
                                : 'text-neutral-800'
                            } ${isFixedLayoutTable && canEdit && cIdx === section.columns.length - 1 ? 'pr-16' : ''}`}
                            style={sourceTextStyleToCss(row.sourceCellStyles?.[col.key])}
                          />

                          {/* Datalist for instant browser dropdown */}
                          <datalist id={datalistId}>
                            {isColDesc &&
                              materials.slice(0, 100).map((m) => (
                                <option key={m.id} value={m.description || m.name}>
                                  {m.code}
                                </option>
                              ))}
                            {isColCode &&
                              materials.slice(0, 100).map((m) => (
                                <option key={m.id} value={m.code}>
                                  {m.description || m.name}
                                </option>
                              ))}
                            {isColPart &&
                              bodyParts.map((p) => (
                                <option key={p.id} value={p.name} />
                              ))}
                            {isProcessCol &&
                              processes.map((proc) => (
                                <option key={proc.id} value={proc.name} />
                              ))}
                            {isLocationCol &&
                              COMMON_LOCATIONS.map((loc) => (
                                <option key={loc} value={loc} />
                              ))}
                          </datalist>

                          {/* Quick Dropdown Button for Body Part */}
                          {canEdit && isColPart && (
                            <div className="flex items-center gap-0.5 shrink-0 print:hidden">
                              <button
                                type="button"
                                onClick={() =>
                                  setActiveCell({ rowId: row.id, colKey: col.key, type: 'part', value: val })
                                }
                                className="p-0.5 text-neutral-400 hover:text-emerald-700 hover:bg-emerald-100 rounded transition-colors"
                                title="Choose Product Component (Body, Palm, Backhand...)"
                              >
                                <ChevronDown className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                        </div>

                          {/* Inline Autocomplete Dropdown under the cell */}
                          {isCurrentActive && (
                            <div className="absolute z-50 left-0 top-full mt-1 w-[380px] max-w-[90vw] bg-white border border-neutral-300 rounded-lg shadow-xl overflow-hidden text-left">
                              <AutocompletePopup
                                type={activeCell.type}
                                searchTerm={val}
                                materials={materials}
                                bodyParts={bodyParts}
                                processes={processes}
                                onSelectMaterial={(mat) => {
                                  handleSelectMaterial(mat, row.id);
                                  setActiveCell(null);
                                }}
                                onSelectBodyPart={(part) => {
                                  handleSelectBodyPart(part);
                                  setActiveCell(null);
                                }}
                                onSelectProcess={(proc) => {
                                  handleCellChange(row.id, col.key, proc.name);
                                  setActiveCell(null);
                                }}
                                onClose={() => setActiveCell(null)}
                              />
                            </div>
                          )}

                        {isFixedLayoutTable && canEdit && cIdx === section.columns.length - 1 && (
                          <div
                            data-export-hidden="true"
                            className="absolute right-0 top-0 z-10 flex items-center bg-white/80 opacity-0 group-hover/row:opacity-100 print:hidden"
                          >
                            <div
                              draggable={true}
                              onDragStart={(e) => handleDragStart(e, row.id)}
                              className="p-1 text-neutral-400 hover:text-neutral-900 cursor-grab active:cursor-grabbing rounded"
                              title="Drag to reorder row"
                            >
                              <GripVertical className="w-3.5 h-3.5" />
                            </div>
                            <button
                              type="button"
                              onClick={() => handleAddRowBelow(row.id)}
                              className="p-1 text-neutral-400 hover:text-emerald-700 hover:bg-emerald-50 rounded"
                              title="Insert row below"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDuplicateRow(row.id)}
                              className="p-1 text-neutral-400 hover:text-neutral-700 hover:bg-neutral-200 rounded"
                              title="Duplicate row"
                            >
                              <Copy className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteRow(row.id)}
                              className="p-1 text-neutral-400 hover:text-rose-600 hover:bg-rose-50 rounded"
                              title="Delete row"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                        </td>
                    );
                  })}

                  {/* Row Action Controls */}
                  {canEdit && !isFixedLayoutTable && (
                    <td
                      data-export-hidden="true"
                      className="w-14 px-1 py-1 text-center print:hidden border-l border-neutral-200 select-none"
                    >
                      <div className="flex items-center justify-center gap-0.5 opacity-0 group-hover/row:opacity-100 transition-opacity">
                        <div
                          draggable={true}
                          onDragStart={(e) => handleDragStart(e, row.id)}
                          className="p-1 text-neutral-400 hover:text-neutral-900 cursor-grab active:cursor-grabbing rounded"
                          title="Drag to reorder row"
                          data-export-hidden="true"
                        >
                          <GripVertical className="w-3.5 h-3.5" />
                        </div>
                        <button
                          type="button"
                          onClick={() => handleAddRowBelow(row.id)}
                          className="p-1 text-neutral-400 hover:text-emerald-700 hover:bg-emerald-50 rounded"
                          title="Insert row below"
                          data-export-hidden="true"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicateRow(row.id)}
                          className="p-1 text-neutral-400 hover:text-neutral-700 hover:bg-neutral-200 rounded"
                          title="Duplicate row"
                          data-export-hidden="true"
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteRow(row.id)}
                          className="p-1 text-neutral-400 hover:text-rose-600 hover:bg-rose-50 rounded"
                          title="Delete row"
                          data-export-hidden="true"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
                </React.Fragment>
              );
            }))}
          </tbody>
        </table>
      </div>

      {/* Bottom Action Bar */}
      {canEdit && (
        <div
          data-export-hidden="true"
          className="px-4 py-2 border-t border-dashed border-neutral-200 bg-neutral-50/50 flex flex-wrap items-center justify-start gap-3 print:hidden select-none"
        >
          <button
            type="button"
            onClick={handleAddRow}
            className="w-6 h-6 flex items-center justify-center rounded-md hover:bg-neutral-200 transition-colors"
            style={{ color: themeColor || '#195b24' }}
            title="Add Row"
            data-export-hidden="true"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
          </button>

          <button
            type="button"
            onClick={() => handleAddCategoryBanner('NEW CATEGORY')}
            className="w-6 h-6 flex items-center justify-center rounded-md hover:bg-neutral-200 transition-colors text-blue-700"
            title="Add Category Banner"
            data-export-hidden="true"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
          </button>
        </div>
      )}

      {/* Quick Material Picker Modal */}
      {pickerTargetRowId && (
        <MaterialPickerModal
          materials={materials}
          bodyParts={bodyParts}
          onSelectMaterial={(mat) => handleSelectMaterial(mat, pickerTargetRowId)}
          onClose={() => setPickerTargetRowId(null)}
          title={`Select Material for "${section.title}"`}
        />
      )}
    </div>
  );
}
