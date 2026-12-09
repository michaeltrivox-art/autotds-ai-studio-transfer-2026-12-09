import ExcelJS from 'exceljs';
import { TdsDocument, TdsSection, TdsColumn } from '../types';
import { normalizeTdsDocumentMaterials } from '../../server/tdsMaterialsNormalizer.js';

/**
 * Converts a hex color like '#195B24' to an 8-character ARGB hex 'FF195B24'
 */
function toArgb(hex?: string, defaultArgb = 'FF195B24'): string {
  if (!hex) return defaultArgb;
  const cleaned = hex.replace('#', '').trim();
  if (cleaned.length === 6) return 'FF' + cleaned.toUpperCase();
  if (cleaned.length === 8) return cleaned.toUpperCase();
  if (cleaned.length === 3) {
    return (
      'FF' +
      cleaned
        .split('')
        .map((c) => c + c)
        .join('')
        .toUpperCase()
    );
  }
  return defaultArgb;
}

const BORDER_THIN = {
  top: { style: 'thin' as const, color: { argb: 'FFD4D4D4' } },
  left: { style: 'thin' as const, color: { argb: 'FFD4D4D4' } },
  bottom: { style: 'thin' as const, color: { argb: 'FFD4D4D4' } },
  right: { style: 'thin' as const, color: { argb: 'FFD4D4D4' } },
};

const BORDER_HEADER = {
  top: { style: 'medium' as const, color: { argb: 'FF171717' } },
  left: { style: 'thin' as const, color: { argb: 'FF525252' } },
  bottom: { style: 'medium' as const, color: { argb: 'FF171717' } },
  right: { style: 'thin' as const, color: { argb: 'FF525252' } },
};

function applySourceExcelStyle(cell: ExcelJS.Cell, sourceStyle?: Record<string, any>): void {
  if (!sourceStyle) return;
  if (sourceStyle.font) cell.font = sourceStyle.font;
  if (sourceStyle.fill) cell.fill = sourceStyle.fill;
  if (sourceStyle.border) cell.border = sourceStyle.border;
  if (sourceStyle.alignment) cell.alignment = sourceStyle.alignment;
  if (sourceStyle.numFmt) cell.numFmt = sourceStyle.numFmt;
}

/**
 * Builds a single TDS sheet inside an ExcelJS workbook with exact styling,
 * colors, widths, heights, banners, metadata, and clean formatting.
 */
export function buildTdsWorksheet(
  workbook: ExcelJS.Workbook,
  doc: TdsDocument,
  sheetTitle: string
): ExcelJS.Worksheet {
  doc = normalizeTdsDocumentMaterials(doc);
  // Safe sheet name (Excel limits sheet names to 31 chars and bans certain characters)
  const safeTitle = sheetTitle.replace(/[\\/*?:[\]]/g, '').slice(0, 31) || 'TDS Sheet';
  const ws = workbook.addWorksheet(safeTitle, {
    views: [{ showGridLines: true }],
  });

  const themeArgb = toArgb(doc.themeColor, 'FF195B24');
  const headerFillArgb = themeArgb;

  // 1. Calculate the maximum number of columns across all sections
  const maxSectionColumns = doc.sections.reduce(
    (count, section) => Math.max(count, section.columns?.length || 0),
    0,
  );
  const maxMetadataColumns = Math.min(doc.metadata?.length || 0, 10);
  const maxCols = Math.max(1, maxSectionColumns, maxMetadataColumns);

  // Set default column widths
  const defaultWidths = [8, 22, 44, 14, 10, 22, 28, 20, 20, 20];
  const sourceWidths: Array<number | undefined> = Array.from({ length: maxCols });
  doc.sections.forEach((section) => {
    section.columns.forEach((column, index) => {
      const sourceWidth = Number(column.sourceWidth);
      if (Number.isFinite(sourceWidth) && sourceWidth > 0) {
        sourceWidths[index] = Math.max(sourceWidths[index] || 0, sourceWidth);
      }
    });
  });
  ws.columns = Array.from({ length: maxCols }, (_, index) => ({
    width: sourceWidths[index] || defaultWidths[index] || 20,
  }));

  let curRow = 1;

  // 2. Top Title Banner (Merged across all columns)
  ws.mergeCells(curRow, 1, curRow, maxCols);
  const titleCell = ws.getCell(curRow, 1);
  titleCell.value = (doc.title || 'TECHNICAL DATA SHEET (TDS)').toUpperCase();
  titleCell.font = { name: 'Arial', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: headerFillArgb },
  };
  titleCell.alignment = { vertical: 'middle', horizontal: 'center' };
  ws.getRow(curRow).height = 36;
  curRow++;

  // 3. Metadata Table (Header Row + Value Row)
  if (doc.metadata && doc.metadata.length > 0) {
    const metaCount = Math.min(doc.metadata.length, maxCols);

    // Header Row
    const metaHeaderRow = ws.getRow(curRow);
    metaHeaderRow.height = 22;
    for (let i = 0; i < metaCount; i++) {
      const cell = metaHeaderRow.getCell(i + 1);
      const label = doc.metadata[i].label || `FIELD ${i + 1}`;
      cell.value = doc.metadata[i].sourceExact ? label : label.toUpperCase();
      cell.font = { name: 'Arial', size: 9, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF171717' },
      };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      cell.border = BORDER_HEADER;
    }
    curRow++;

    // Value Row
    const metaValRow = ws.getRow(curRow);
    metaValRow.height = 24;
    for (let i = 0; i < metaCount; i++) {
      const cell = metaValRow.getCell(i + 1);
      cell.value = doc.metadata[i].value || '';
      cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FF171717' } };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFFFFFFF' },
      };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      cell.border = BORDER_THIN;
    }
    curRow++;
  }

  // 4. Artwork Images (if present)
  const imagesToExport = doc.images && doc.images.length > 0 ? doc.images : [];
  if (imagesToExport.length === 0 && doc.artworkUrl && doc.artworkUrl.startsWith('data:image/')) {
    imagesToExport.push({ id: 'legacy', url: doc.artworkUrl, height: doc.artworkHeight || 320 });
  }

  imagesToExport.forEach((img) => {
    if (!img.url.startsWith('data:image/')) return;
    try {
      const commaIdx = img.url.indexOf(',');
      if (commaIdx !== -1) {
        const base64Str = img.url.slice(commaIdx + 1);
        const mimeMatch = img.url.match(/data:image\/([a-zA-Z0-9]+);/);
        const ext = (mimeMatch ? mimeMatch[1] : 'png') as 'png' | 'jpeg';

        const imageId = workbook.addImage({
          base64: base64Str,
          extension: ext === 'jpeg' ? 'jpeg' : 'png',
        });

        // Insert blank row before image
        curRow++;
        const imageStartRow = curRow;
        ws.addImage(imageId, {
          tl: { col: 1, row: imageStartRow - 1 },
          ext: { width: 340, height: 160 },
        });

        // Reserve rows for image height
        for (let r = 0; r < 8; r++) {
          ws.getRow(curRow).height = 20;
          curRow++;
        }
      }
    } catch (e) {
      console.warn('Could not embed artwork image into Excel:', e);
    }
  });

  // 5. Sections
  doc.sections.forEach((section) => {
    // Spacer row
    ws.getRow(curRow).height = section.sourceSpacerHeight || 10;
    curRow++;

    const secCols = section.columns || [];
    const colCount = Math.max(secCols.length, 1);

    // Section Ribbon Banner (Merged across all columns)
    ws.mergeCells(curRow, 1, curRow, maxCols);
    const secBannerCell = ws.getCell(curRow, 1);
    secBannerCell.value = section.title.toUpperCase();
    secBannerCell.font = { name: 'Arial', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    secBannerCell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: {
        argb: headerFillArgb,
      },
    };
    secBannerCell.alignment = { vertical: 'middle', horizontal: 'center' };
    applySourceExcelStyle(secBannerCell, section.sourceBannerStyle);
    ws.getRow(curRow).height = section.sourceBannerHeight || 26;
    curRow++;

    // Table Column Headers
    const colHeaderRow = ws.getRow(curRow);
    colHeaderRow.height = section.sourceHeaderHeight || 22;
    secCols.forEach((col, cIdx) => {
      const cell = colHeaderRow.getCell(cIdx + 1);
      cell.value = section.sourceCellMapping === 'exact-excel' ? col.title : col.title.toUpperCase();
      cell.font = { name: 'Arial', size: 9, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: {
          argb: 'FF262626',
        },
      };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      cell.border = BORDER_HEADER;
      applySourceExcelStyle(cell, col.sourceStyle);
    });
    curRow++;

    // Data Rows
    section.rows.forEach((row, rIdx) => {
      if (row.sourceSpacerBeforeHeight) {
        ws.getRow(curRow).height = row.sourceSpacerBeforeHeight;
        curRow++;
      }
      const dataRow = ws.getRow(curRow);

      // A) Category Banner Row (e.g. GIGA GRIP, DUMBEX, SOFTY)
      if (row.isGroupHeader) {
        ws.mergeCells(curRow, 1, curRow, colCount);
        const bannerCell = ws.getCell(curRow, 1);
        bannerCell.value = (row.groupTitle || 'CATEGORY').toUpperCase();
        bannerCell.font = {
          name: 'Arial',
          size: 10,
          bold: true,
          color: { argb: 'FF1F3864' },
        };
        bannerCell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFD9E1F2' },
        };
        bannerCell.alignment = { vertical: 'middle', horizontal: 'center' };
        bannerCell.border = BORDER_THIN;
        dataRow.height = row.sourceHeight || 22;
        applySourceExcelStyle(bannerCell, row.sourceStyle);
        curRow++;
        return;
      }

      // B) Standard Material / Specification Row
      dataRow.height = row.sourceHeight || 22;

      // Check if supplier is CONFIRM or highlighted
      const suppVal = String(row.supplier || row.suppliers || '').toUpperCase();
      const isConfirm = suppVal.includes('CONFIRM') || row.highlight === 'yellow';
      const isOrange = row.highlight === 'orange';

      secCols.forEach((col, cIdx) => {
        const cell = dataRow.getCell(cIdx + 1);
        let val = row[col.key] !== undefined ? row[col.key] : row.customFields?.[col.title] || '';

        // Auto SR#
        if (col.key.toLowerCase().includes('sr') || col.title.includes('SR')) {
          if (!val) val = rIdx + 1;
        }

        cell.value = val !== undefined && val !== null ? String(val) : '';
        cell.border = BORDER_THIN;

        // Alignment and typography based on column type
        const isSr = col.key.toLowerCase().includes('sr') || col.title.includes('SR');
        const isCode = col.key.toLowerCase().includes('code') || col.title.includes('CODE');
        const isUom = col.key.toLowerCase() === 'unit' || col.key.toLowerCase() === 'uom' || col.title === 'UOM';
        const isColor = col.key.toLowerCase() === 'color' || col.title === 'COLOR';

        if (isSr) {
          cell.alignment = { vertical: 'middle', horizontal: 'center' };
          cell.font = { name: 'Arial', size: 9, bold: true, color: { argb: 'FF171717' } };
        } else if (isCode) {
          cell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
          cell.font = { name: 'Consolas', size: 9, bold: true, color: { argb: 'FF171717' } };
        } else if (isUom || isColor) {
          cell.alignment = { vertical: 'middle', horizontal: 'center' };
          cell.font = { name: 'Arial', size: 9, color: { argb: 'FF171717' } };
        } else {
          cell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
          cell.font = { name: 'Arial', size: 9, color: { argb: 'FF171717' } };
        }

        // Highlight colors
        if (isConfirm) {
          cell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FFFEF08A' }, // Soft yellow
          };
        } else if (isOrange) {
          cell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FFFED7AA' }, // Soft orange
          };
        }
        applySourceExcelStyle(cell, row.sourceCellStyles?.[col.key]);
      });

      curRow++;
    });
  });

  // 6. Instructions & Footnotes
  if (doc.instructions && doc.instructions.length > 0) {
    ws.getRow(curRow).height = 10;
    curRow++;

    // Header
    ws.mergeCells(curRow, 1, curRow, maxCols);
    const instHeaderCell = ws.getCell(curRow, 1);
    instHeaderCell.value = 'INSTRUCTIONS & SPECIAL REMARKS';
    instHeaderCell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    instHeaderCell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF171717' },
    };
    instHeaderCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    ws.getRow(curRow).height = 22;
    curRow++;

    // Instructions items
    doc.instructions.forEach((inst, idx) => {
      ws.mergeCells(curRow, 1, curRow, maxCols);
      const rowCell = ws.getCell(curRow, 1);
      rowCell.value = `${idx + 1}. ${inst}`;
      rowCell.font = { name: 'Arial', size: 9, color: { argb: 'FF262626' } };
      rowCell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFF9FAFB' },
      };
      rowCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
      rowCell.border = BORDER_THIN;
      ws.getRow(curRow).height = 20;
      curRow++;
    });
  }

  // 7. Notes
  if (doc.notes) {
    ws.getRow(curRow).height = 10;
    curRow++;

    ws.mergeCells(curRow, 1, curRow, maxCols);
    const notesCell = ws.getCell(curRow, 1);
    notesCell.value = `FOOTNOTES: ${doc.notes}`;
    notesCell.font = { name: 'Arial', size: 9, italic: true, color: { argb: 'FF525252' } };
    notesCell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFF9FAFB' },
    };
    notesCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    notesCell.border = BORDER_THIN;
    ws.getRow(curRow).height = 22;
    curRow++;
  }

  return ws;
}

/**
 * Exports one or all TDS sheets to a styled Excel (.xlsx) file.
 * Preserves exact layout, colors, widths, heights, banners, metadata, and fonts!
 */
export async function exportTdsToStyledExcel(
  doc: TdsDocument,
  allSheets?: TdsDocument[],
  fileName?: string
): Promise<void> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'AutoTDS Studio';
  workbook.lastModifiedBy = 'AutoTDS Studio';
  workbook.created = new Date();
  workbook.modified = new Date();

  // If multiple sheets are provided, build each one as a distinct tab!
  if (allSheets && allSheets.length > 0) {
    const usedNames = new Set<string>();
    allSheets.forEach((sheet, idx) => {
      const sanitizedBase = (sheet.sheetName || `Formate ${idx + 1}`)
        .replace(/[\\/*?:[\]]/g, '')
        .trim() || `Formate ${idx + 1}`;
      let tabName = sanitizedBase.slice(0, 31);
      let suffixNum = 2;
      while (usedNames.has(tabName.toLowerCase())) {
        const suffix = ` (${suffixNum})`;
        tabName = `${sanitizedBase.slice(0, Math.max(1, 31 - suffix.length))}${suffix}`;
        suffixNum += 1;
      }
      usedNames.add(tabName.toLowerCase());
      buildTdsWorksheet(workbook, sheet, tabName);
    });
  } else {
    const rawName = doc.sheetName || 'Formate 1';
    buildTdsWorksheet(workbook, doc, rawName);
  }

  // Generate buffer and trigger browser download
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });

  const downloadName =
    fileName ||
    `${(doc.title || 'Technical_Data_Sheet').replace(/[^a-zA-Z0-9_-]/g, '_')}_TDS.xlsx`;

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = downloadName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
