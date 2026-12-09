import ExcelJS from 'exceljs';
import * as XLSX from 'xlsx';
import {
  SystemSnapshot,
  TdsColumn,
  TdsDocument,
  TdsDocumentRevision,
  TdsImage,
  TdsMetadataField,
  TdsRow,
  TdsSection,
} from '../types';
import { DEFAULT_THEME_COLOR } from '../data/defaultData';
import { generateUniqueTdsCopyTitle } from './storage';

export interface SheetCellSample {
  c: number;
  v: string;
  bg?: string;
}

export interface SheetRowSample {
  r: number;
  cells: SheetCellSample[];
}

export interface ParsedRawExcelSheet {
  sheetIndex: number;
  sheetName: string;
  fingerprint: string;
  rows: Array<string[] | undefined>;
  rowBgColors: (string | undefined)[];
  rowHeights: (number | undefined)[];
  columnWidths: (number | undefined)[];
  cellStyles: Record<string, Record<string, Record<string, any>>>;
  images: TdsImage[];
  compactSampleRows: SheetRowSample[];
}

export interface AiTemplateMetadataRule {
  targetLabel: string;
  labelRow: number;
  labelCol: number;
  valueRow: number;
  valueCol: number;
  inlinePrefix?: string;
}

export interface AiTemplateColumnRule {
  colIndex: number;
  headerTitle: string;
  targetKey: string;
}

export interface AiTemplateSectionRule {
  sectionTitle: string;
  targetType: 'materials' | 'trim' | 'printing' | 'process' | 'custom' | string;
  headerRowIndex: number;
  columns: AiTemplateColumnRule[];
}

export interface AiSheetMappingBlueprint {
  fingerprint: string;
  tdsTitleSource: 'cell' | 'metadata_style' | 'sheet_name' | string;
  titleRowIndex?: number;
  titleColIndex?: number;
  metadataFields: AiTemplateMetadataRule[];
  sections: AiTemplateSectionRule[];
}

export interface ImportReviewItem {
  localKey: string;
  sheetIndex: number;
  sheetName: string;
  selected: boolean;
  document: TdsDocument;
  mappingMode: 'gemini-4-hydrogen' | 'structural';
  validationError: string | null;
  conflictSource: string | null;
  duplicateInBatch: boolean;
  hasContent: boolean;
}

export interface ParseProgress {
  stage: 'parsing' | 'building';
  current: number;
  total: number;
  message: string;
}

function extractCellText(cell: ExcelJS.Cell, rawValue = cell.value): string {
  if (rawValue === null || rawValue === undefined) return '';
  if (typeof rawValue === 'string') return rawValue;
  if (typeof rawValue === 'number') {
    return cell.numFmt && cell.numFmt !== 'General'
      ? XLSX.utils.format_cell({ v: rawValue, z: cell.numFmt, t: 'n' })
      : String(rawValue);
  }
  if (typeof rawValue === 'boolean') return String(rawValue);
  if (rawValue instanceof Date) {
    if (Number.isNaN(rawValue.getTime())) return '';
    if (cell.numFmt && cell.numFmt !== 'General') {
      const date1904 = Boolean(cell.worksheet.workbook.properties.date1904);
      const serial = rawValue.getTime() / 86400000 + 25569 - (date1904 ? 1462 : 0);
      return XLSX.utils.format_cell({ v: serial, z: cell.numFmt, t: 'n' });
    }
    return rawValue.toISOString().split('T')[0];
  }
  if (typeof rawValue === 'object') {
    if ('richText' in rawValue && Array.isArray(rawValue.richText)) {
      return rawValue.richText.map((part) => part.text || '').join('');
    }
    if ('result' in rawValue && rawValue.result !== undefined && rawValue.result !== null) {
      const result = rawValue.result;
      if (typeof result === 'string') return result;
      if (typeof result === 'number' || typeof result === 'boolean' || result instanceof Date) {
        return extractCellText(cell, result);
      }
      if (result && typeof result === 'object' && 'richText' in result && Array.isArray(result.richText)) {
        return result.richText.map((part) => part.text || '').join('');
      }
      return '';
    }
    if ('text' in rawValue && typeof rawValue.text === 'string') return rawValue.text;
    if ('error' in rawValue && typeof rawValue.error === 'string') return rawValue.error;
  }
  return '';
}

function extractCellStyle(cell: ExcelJS.Cell): Record<string, any> | undefined {
  const style = cell.style;
  if (!style) return undefined;
  const result: Record<string, any> = {};
  for (const key of ['font', 'fill', 'border', 'alignment', 'numFmt'] as const) {
    const value = style[key];
    if (value === undefined || (key === 'numFmt' && value === 'General')) continue;
    result[key] = JSON.parse(JSON.stringify(value));
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

async function imageBufferToDataUrl(
  buffer: ArrayBuffer | Uint8Array,
  extension: string,
): Promise<string> {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const normalizedExtension = extension.toLowerCase();
  const mime = normalizedExtension === 'png'
    ? 'image/png'
    : normalizedExtension === 'gif'
      ? 'image/gif'
      : 'image/jpeg';

  const blob = new Blob([bytes], { type: mime });
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

function computeSheetFingerprint(compactRows: SheetRowSample[]): string {
  const tokens: string[] = [];
  for (const row of compactRows.slice(0, 28)) {
    const headerish = row.cells
      .map((c) => `${c.c}:${c.v.toLowerCase().replace(/[^a-z0-9#]/g, '').slice(0, 14)}`)
      .filter((t) => !t.endsWith(':'))
      .slice(0, 8);
    if (headerish.length > 0) {
      tokens.push(`${row.cells.length}[${headerish.join('|')}]`);
    }
    if (tokens.length >= 10) break;
  }
  return tokens.join(';') || 'generic-sheet';
}

export async function parseMultiSheetExcelWorkbook(
  file: File,
  onProgress?: (progress: ParseProgress) => void,
): Promise<ParsedRawExcelSheet[]> {
  const arrayBuffer = await file.arrayBuffer();
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(arrayBuffer);

  const worksheets = workbook.worksheets || [];
  const total = worksheets.length;
  const parsedSheets: ParsedRawExcelSheet[] = [];

  for (let sIdx = 0; sIdx < total; sIdx += 1) {
    const ws = worksheets[sIdx];
    if (!ws) continue;

    onProgress?.({
      stage: 'parsing',
      current: sIdx + 1,
      total,
      message: `Reading worksheet ${sIdx + 1} of ${total}: "${ws.name}"`,
    });

    const maxRow = ws.rowCount || ws.actualRowCount || 0;
    const maxCol = Math.max(ws.columnCount || 0, ws.actualColumnCount || 0, ws.columns?.length || 0);
    const rows: Array<string[] | undefined> = new Array(maxRow);
    const rowBgColors: (string | undefined)[] = new Array(maxRow);
    const rowHeights: (number | undefined)[] = new Array(maxRow);
    const columnWidths = Array.from({ length: maxCol }, (_, columnIndex) => ws.getColumn(columnIndex + 1).width);
    const cellStyles: Record<string, Record<string, Record<string, any>>> = {};
    const compactSampleRows: SheetRowSample[] = [];

    const visitRow = (rowObj: ExcelJS.Row, rowNumber: number) => {
      const r = rowNumber;
      const rowArr: string[] = new Array(rowObj.cellCount).fill('');
      const sampleCells: SheetCellSample[] = [];
      const styledCells: Record<string, Record<string, any>> = {};
      let rowBg: string | undefined;

      for (let c = 1; c <= rowObj.cellCount; c += 1) {
        const cell = rowObj.getCell(c);
        const text = extractCellText(cell);
        rowArr[c - 1] = text;
        const cellStyle = extractCellStyle(cell);
        if (cellStyle) styledCells[String(c - 1)] = cellStyle;

        const fill = (cell.fill as any);
        if (!rowBg && fill?.type === 'pattern' && fill?.fgColor?.argb) {
          rowBg = String(fill.fgColor.argb);
        }

        if (text) {
          sampleCells.push({
            c: c - 1,
            v: text.slice(0, 90),
            ...(fill?.fgColor?.argb ? { bg: String(fill.fgColor.argb) } : {}),
          });
        }
      }

      rows[r - 1] = rowArr;
      rowBgColors[r - 1] = rowBg;
      rowHeights[r - 1] = rowObj.height;
      if (Object.keys(styledCells).length > 0) {
        cellStyles[String(r - 1)] = styledCells;
      }
      if (sampleCells.length > 0 && compactSampleRows.length < 48) {
        compactSampleRows.push({ r: r - 1, cells: sampleCells });
      }
    };

    const worksheetRows = (ws as ExcelJS.Worksheet & {
      _rows?: Array<ExcelJS.Row | undefined>;
    })._rows;
    if (worksheetRows) {
      worksheetRows.forEach((rowObj, rowIndex) => {
        if (rowObj && rowIndex < maxRow) visitRow(rowObj, rowIndex + 1);
      });
    } else {
      ws.eachRow({ includeEmpty: false }, visitRow);
    }

    // Extract embedded images on this sheet
    const images: TdsImage[] = [];
    try {
      const wsImages = typeof ws.getImages === 'function' ? ws.getImages() : [];
      for (let imgIdx = 0; imgIdx < wsImages.length; imgIdx += 1) {
        const ref = wsImages[imgIdx];
        const imgAsset = workbook.getImage(Number(ref.imageId));
        if (imgAsset?.buffer) {
          const dataUrl = await imageBufferToDataUrl(
            imgAsset.buffer as ArrayBuffer,
            imgAsset.extension || 'png',
          );
          if (dataUrl) {
            const range = ref.range as (typeof ref.range & {
              ext?: { width: number; height: number };
            }) | undefined;
            images.push({
              id: `img-${sIdx}-${imgIdx}-${Math.random().toString(36).slice(2, 7)}`,
              url: dataUrl,
              name: `${ws.name}_Image_${imgIdx + 1}.${imgAsset.extension || 'png'}`,
              height: 220,
              ...(range?.tl
                ? {
                    sourcePosition: {
                      topLeft: {
                        row: range.tl.nativeRow,
                        column: range.tl.nativeCol,
                        rowOffset: range.tl.nativeRowOff,
                        columnOffset: range.tl.nativeColOff,
                      },
                      ...(range.br
                        ? {
                            bottomRight: {
                              row: range.br.nativeRow,
                              column: range.br.nativeCol,
                              rowOffset: range.br.nativeRowOff,
                              columnOffset: range.br.nativeColOff,
                            },
                          }
                        : {}),
                      ...(range.ext ? { extent: range.ext } : {}),
                    },
                  }
                : {}),
            });
          }
        }
      }
    } catch (imgErr) {
      console.warn(`Could not extract images on sheet "${ws.name}":`, imgErr);
    }

    parsedSheets.push({
      sheetIndex: sIdx,
      sheetName: ws.name,
      fingerprint: computeSheetFingerprint(compactSampleRows),
      rows,
      rowBgColors,
      rowHeights,
      columnWidths,
      cellStyles,
      images,
      compactSampleRows,
    });

    // Yield to browser UI thread periodically so hundreds of sheets never freeze the page
    if ((sIdx + 1) % 8 === 0) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }

  return parsedSheets;
}

const KNOWN_META_LABELS = [
  'CUSTOMER NAME',
  'CUSTOMER',
  'BUYER',
  'STYLE',
  'STYLE NAME',
  'WORKING#',
  'WORKING #',
  'WORKING NO',
  'ARTICLE#',
  'ARTICLE #',
  'ARTICLE NO',
  'DATE',
  'PRODUCT CATEGORY',
  'PRODUCT TYPE',
  'PRODUCT',
  'SEASON',
];

function normalizeMetadataLabel(label: string): string {
  return label.toUpperCase().replace(/\s+/g, ' ').trim();
}

function isKnownColumnHeader(value: string): boolean {
  const header = value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  return /^(sr ?#?|sr no|sr number|s no|no|number|components?( name)?|part( name)?|body part( name)?|material( name)?|item( name)?|code|material code|item code|part code|article no|sku|art no|style code|desc(ription)?( alt| additional| [0-9]+)?|details?|spec(ification)?( alt| additional| [0-9]+)?|material description|process description|process( name)?|operation|step|colou?r|shade|uom|unit|supplier|vendor|mill|location|placement|remarks?|notes?)$/.test(header);
}

function classifyColumnKey(header: string): { key: string; type: TdsColumn['type'] } {
  const lc = header.toLowerCase().replace(/[^a-z0-9#]/g, '');
  if (lc === 'sr' || lc === 'sr#' || lc === 'srno' || lc === 'sno' || lc === 'no') {
    return { key: 'srNo', type: 'number' };
  }
  if (lc.includes('desc') || lc.includes('spec') || lc.includes('materialdescription')) {
    return { key: 'description', type: 'text' };
  }
  if (lc.includes('process')) return { key: 'processName', type: 'process' };
  if (lc.includes('location') || lc.includes('placement')) return { key: 'location', type: 'text' };
  if (lc.includes('detail')) return { key: 'details', type: 'text' };
  if (lc.includes('part') || lc.includes('node') || lc.includes('component')) {
    return { key: 'partName', type: 'autocomplete_part' };
  }
  if (
    (lc.includes('code') || lc === 'sku' || lc === 'artno')
    && !lc.includes('desc') && !lc.includes('color') && !lc.includes('supplier')
  ) {
    return { key: 'code', type: 'autocomplete_material' };
  }
  if (lc.includes('material')) {
    return { key: 'description', type: 'text' };
  }
  if (lc.includes('color') || lc.includes('colour') || lc.includes('shade')) {
    return { key: 'color', type: 'text' };
  }
  if (lc === 'uom' || lc.includes('unit')) return { key: 'unit', type: 'text' };
  if (lc.includes('supplier') || lc.includes('vendor') || lc.includes('mill')) {
    return { key: 'supplier', type: 'text' };
  }
  if (lc.includes('remark') || lc.includes('note') || lc.includes('comment')) {
    return { key: 'remarks', type: 'text' };
  }
  return {
    key: header.trim().replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_]/g, '') || 'custom',
    type: 'text',
  };
}

export function buildStructuralBlueprint(sheet: ParsedRawExcelSheet): AiSheetMappingBlueprint {
  const rows = sheet.rows;
  const metadataFields: AiTemplateMetadataRule[] = [];
  const sections: AiTemplateSectionRule[] = [];
  const seenSectionHeaders = new Set<string>();

  for (let r = 0; r < Math.min(rows.length, 25); r += 1) {
    const row = rows[r] || [];
    for (let c = 0; c < row.length; c += 1) {
      const cell = row[c];
      if (!cell) continue;
      const upper = cell.toUpperCase();
      for (const lbl of KNOWN_META_LABELS) {
        if (upper === lbl || upper.startsWith(`${lbl}:`) || upper.startsWith(`${lbl} :`)) {
          const inlinePrefix = cell.includes(':') ? cell.slice(0, cell.indexOf(':') + 1) : undefined;
          const labelEnd = inlinePrefix ? cell.indexOf(':') : cell.length;
          const sourceLabel = cell.slice(0, labelEnd);
          const nextCell = row[c + 1] || '';
          const nextCellIsLabel = KNOWN_META_LABELS.some((knownLabel) => {
            const upper = nextCell.toUpperCase();
            return upper === knownLabel || upper.startsWith(`${knownLabel}:`) || upper.startsWith(`${knownLabel} :`);
          });
          const nextCellIsColumnHeader = isKnownColumnHeader(nextCell);
          let valueRow = r;
          let valueCol = inlinePrefix ? c : !nextCellIsLabel && !nextCellIsColumnHeader && nextCell.trim()
            ? c + 1
            : -1;
          if (!inlinePrefix && valueCol < 0 && r + 1 < rows.length && rows[r + 1]?.[c]?.trim()) {
            valueRow = r + 1;
            valueCol = c;
          }
          metadataFields.push({
            targetLabel: sourceLabel,
            labelRow: r,
            labelCol: c,
            valueRow,
            valueCol,
            inlinePrefix,
          });
          break;
        }
      }
    }
  }

  for (let r = 0; r < rows.length; r += 1) {
    const row = rows[r] || [];
    const nonEmpty = row.map((v, c) => ({ v, c })).filter((x) => x.v !== '');
    if (nonEmpty.length < 2) continue;

    const headerKeys = new Set(
      nonEmpty.filter(({ v }) => isKnownColumnHeader(v)).map(({ v }) => classifyColumnKey(v).key),
    );
    const previousBanner = (rows[r - 1] || []).filter((value) => value.trim()).join(' ').toLowerCase();
    const isPrintingBanner = /printing\s*(?:&|and)?\s*cosmetics?/.test(previousBanner)
      || /^printing$/.test(previousBanner.trim());
    const hasProcessHeader = headerKeys.has('processName');
    const hasDescriptionHeader = headerKeys.has('description');
    const materialHeaderCount = ['partName', 'code', 'description']
      .filter((key) => headerKeys.has(key))
      .length;
    const isProcessSection = hasProcessHeader && hasDescriptionHeader;
    const isMaterialsSection = !hasProcessHeader && materialHeaderCount >= 2;

    if (!isPrintingBanner && !isProcessSection && !isMaterialsSection) continue;

    const targetType = isPrintingBanner ? 'printing' : isProcessSection ? 'process' : 'materials';
    const columns = nonEmpty
      .filter(({ v }) => isKnownColumnHeader(v))
      .map(({ v, c }) => ({
        colIndex: c,
        headerTitle: v,
        targetKey: classifyColumnKey(v).key,
      }));
    const headerSignature = JSON.stringify([
      targetType,
      columns.map(({ colIndex, headerTitle }) => [colIndex, headerTitle.toLowerCase().trim()]),
    ]);
    if (seenSectionHeaders.has(headerSignature)) continue;
    seenSectionHeaders.add(headerSignature);

    sections.push({
      sectionTitle: isPrintingBanner
        ? 'PRINTING & COSMETICS'
        : isProcessSection
          ? 'PROCESS SPECIFICATIONS'
          : 'MATERIALS SPECIFICATION',
      targetType,
      headerRowIndex: r,
      columns,
    });
  }

  return {
    fingerprint: sheet.fingerprint,
    tdsTitleSource: 'sheet_name',
    metadataFields,
    sections,
  };
}

export function buildTdsDocumentFromBlueprint(
  sheet: ParsedRawExcelSheet,
  blueprint: AiSheetMappingBlueprint,
  themeColor = DEFAULT_THEME_COLOR,
): TdsDocument {
  const now = new Date().toISOString();
  const rows = sheet.rows;

  // 1. Extract Metadata Fields
  const extractedMetaMap = new Map<string, { label: string; value: string }>();

  for (const rule of blueprint.metadataFields || []) {
    const sourceLabel = rule.targetLabel || '';
    const normalizedLabel = normalizeMetadataLabel(sourceLabel);
    if (!normalizedLabel) continue;
    let rawVal = '';
    if (rule.valueRow >= 0 && rule.valueRow < rows.length && rule.valueCol >= 0) {
      rawVal = rows[rule.valueRow]?.[rule.valueCol] || '';
    }
    if (rule.inlinePrefix && rawVal.toUpperCase().startsWith(rule.inlinePrefix.toUpperCase())) {
      rawVal = rawVal.slice(rule.inlinePrefix.length).replace(/^\s+/, '');
    }
    const existing = extractedMetaMap.get(normalizedLabel);
    if (!existing || (!existing.value.trim() && rawVal.trim())) {
      extractedMetaMap.set(normalizedLabel, { label: sourceLabel, value: rawVal });
    }
  }

  const metadata: TdsMetadataField[] = Array.from(extractedMetaMap.values()).map(
    ({ label, value }, idx) => ({
      id: `meta-${idx + 1}`,
      label,
      value,
      placeholder: label.toLowerCase(),
      sourceExact: true,
    }),
  );
  const getMetadataValue = (...labels: string[]) => {
    for (const label of labels) {
      const value = extractedMetaMap.get(normalizeMetadataLabel(label))?.value;
      if (value) return value;
    }
    return '';
  };

  // 2. Resolve TDS / File Name (Title)
  let resolvedTitle = '';
  if (
    blueprint.tdsTitleSource === 'cell'
    && typeof blueprint.titleRowIndex === 'number'
    && typeof blueprint.titleColIndex === 'number'
  ) {
    const cellTitle = rows[blueprint.titleRowIndex]?.[blueprint.titleColIndex] || '';
    if (cellTitle.trim() && cellTitle.toUpperCase() !== 'TECHNICAL DATA SHEET' && cellTitle.toUpperCase() !== 'TDS') {
      resolvedTitle = cellTitle;
    }
  } else if (blueprint.tdsTitleSource === 'metadata_style') {
    const styleVal = getMetadataValue('STYLE', 'STYLE NAME');
    const articleVal = getMetadataValue('ARTICLE#', 'ARTICLE NO');
    resolvedTitle = [styleVal, articleVal].filter(Boolean).join(' - ') || sheet.sheetName;
  }

  if (!resolvedTitle) {
    resolvedTitle = sheet.sheetName;
  }

  // 3. Locate & Map Specification Sections
  const sortedRules = [...(blueprint.sections || [])]
    .map((rule) => ({ rule, actualHeaderRow: rule.headerRowIndex }))
    .filter(({ actualHeaderRow }) =>
      Number.isInteger(actualHeaderRow) && actualHeaderRow >= 0 && actualHeaderRow < rows.length,
    )
    .sort((a, b) => a.actualHeaderRow - b.actualHeaderRow);

  const sections: TdsSection[] = [];
  const sectionContentSignatures = new Set<string>();
  for (let sIdx = 0; sIdx < sortedRules.length; sIdx += 1) {
    const { rule, actualHeaderRow } = sortedRules[sIdx];
    const normalizedSectionTitle = rule.sectionTitle.toLowerCase().replace(/[^a-z0-9]/g, '');
    const previousBanner = (rows[actualHeaderRow - 1] || [])
      .filter((value) => value.trim())
      .join(' ')
      .toLowerCase();
    const isPrintingSection = rule.targetType === 'printing'
      || normalizedSectionTitle.includes('printingcosmetics')
      || normalizedSectionTitle === 'printing'
      || /printing\s*(?:&|and)?\s*cosmetics?/.test(previousBanner)
      || /^printing$/.test(previousBanner.trim());
    if (isPrintingSection) continue;

    const isMaterialsSection = rule.targetType === 'materials'
      || normalizedSectionTitle === 'materialsspecification'
      || normalizedSectionTitle === 'materialspecification';
    const isProcessSection = rule.targetType === 'process'
      || normalizedSectionTitle === 'processspecification'
      || normalizedSectionTitle === 'processspecifications';
    const nextBoundaryRow = sIdx + 1 < sortedRules.length
      ? Math.max(actualHeaderRow + 1, sortedRules[sIdx + 1].actualHeaderRow)
      : rows.length;
    let sectionEndRow = nextBoundaryRow;
    for (let r = actualHeaderRow + 1; r < nextBoundaryRow; r += 1) {
      const populated = (rows[r] || []).filter((value) => value.trim());
      const heading = populated.join(' ').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      if (
        populated.length === 1
        && /^(instructions?|packing instructions?|wash care|care instructions?|general notes?)$/.test(heading)
      ) {
        sectionEndRow = r;
        break;
      }
    }

    const allowedKeys = isMaterialsSection
      ? new Set(['partName', 'code', 'description'])
      : isProcessSection
        ? new Set(['processName', 'description'])
        : null;
    const sourceColumnRules: AiTemplateColumnRule[] = [];
    const usedTargetKeys = new Set<string>();
    rule.columns.forEach((column) => {
      if (
        !Number.isInteger(column.colIndex)
        || column.colIndex < 0
        || column.colIndex >= sheet.columnWidths.length
      ) return;
      const sourceHeader = rows[actualHeaderRow]?.[column.colIndex] || '';
      if (!sourceHeader.trim()) return;

      const classified = classifyColumnKey(sourceHeader);
      const knownKey = new Set([
        'srNo',
        'processName',
        'location',
        'details',
        'partName',
        'code',
        'description',
        'color',
        'unit',
        'supplier',
        'remarks',
      ]);
      const targetKey = knownKey.has(classified.key)
        ? classified.key
        : column.targetKey || classified.key;
      if ((allowedKeys && !allowedKeys.has(targetKey)) || usedTargetKeys.has(targetKey)) return;
      usedTargetKeys.add(targetKey);
      sourceColumnRules.push({ ...column, headerTitle: sourceHeader, targetKey });
    });
    const canonicalColumns = isMaterialsSection
      ? [
          { key: 'partName', title: 'COMPONENTS', type: 'autocomplete_part' as const, fallbackWidth: 20 },
          { key: 'code', title: 'CODE', type: 'autocomplete_material' as const, fallbackWidth: 20 },
          { key: 'description', title: 'DESCRIPTION', type: 'text' as const, fallbackWidth: 60 },
        ]
      : isProcessSection
        ? [
            { key: 'processName', title: 'PROCESS', type: 'process' as const, fallbackWidth: 35 },
            { key: 'description', title: 'DESCRIPTION', type: 'text' as const, fallbackWidth: 65 },
          ]
        : null;
    if (canonicalColumns) {
      sourceColumnRules.sort(
        (left, right) =>
          canonicalColumns.findIndex(({ key }) => key === left.targetKey)
          - canonicalColumns.findIndex(({ key }) => key === right.targetKey),
      );
    } else {
      sourceColumnRules.sort((left, right) => left.colIndex - right.colIndex);
    }

    const outputColumns = canonicalColumns
      ? canonicalColumns.map((definition) => ({
          definition,
          source: sourceColumnRules.find((column) => column.targetKey === definition.key),
        }))
      : sourceColumnRules.map((source) => ({
          definition: {
            key: source.targetKey,
            title: source.headerTitle,
            type: classifyColumnKey(source.headerTitle).type || 'text',
            fallbackWidth: 100 / Math.max(1, sourceColumnRules.length),
          },
          source,
        }));
    const sourceWidths = outputColumns.map(({ source }) => {
      const width = source ? Number(sheet.columnWidths[source.colIndex]) : 0;
      return Number.isFinite(width) && width > 0 ? width : 0;
    });
    const widthWeights = outputColumns.map(({ definition }, index) =>
      sourceWidths[index] || definition.fallbackWidth,
    );
    const widthWeightTotal = widthWeights.reduce((total, width) => total + width, 0);
    const mappedCols: TdsColumn[] = outputColumns.map(({ definition, source }, cIdx) => ({
      id: source
        ? `col-${sIdx}-${cIdx}-${Math.random().toString(36).slice(2, 6)}`
        : `col-${sIdx}-${cIdx}-${definition.key}`,
      key: definition.key,
      title: source?.headerTitle || definition.title,
      type: definition.type,
      width: `${Math.max(1, Math.round((widthWeights[cIdx] / widthWeightTotal) * 10000) / 100)}%`,
      ...(sourceWidths[cIdx] > 0 ? { sourceWidth: sourceWidths[cIdx] } : {}),
      ...(source && sheet.cellStyles[String(actualHeaderRow)]?.[String(source.colIndex)]
        ? { sourceStyle: sheet.cellStyles[String(actualHeaderRow)][String(source.colIndex)] }
        : {}),
    }));

    const sectionRows: TdsRow[] = [];
    let lastMappedSourceRow = actualHeaderRow;

    const sectionRowSignatures = new Set<string>();
    for (let r = actualHeaderRow + 1; r < Math.min(sectionEndRow, rows.length); r += 1) {
      const rowData = rows[r];
      if (!rowData || rowData.every((v) => !v)) continue;
      const repeatsHeader = sourceColumnRules.length > 1
        && sourceColumnRules.every(({ colIndex, headerTitle }) => rowData[colIndex] === headerTitle);
      if (repeatsHeader) continue;

      const bannerText = rowData.filter((v) => v.trim()).join(' ').toLowerCase();
      const isSectionBanner = /^(materials?|process(?: specifications?)?|trim(?: components?)?|printing(?:\s*(?:&|and)?\s*cosmetics?)?|specification table(?:\s+\d+)?)$/.test(
        bannerText.trim(),
      );
      if (isSectionBanner) {
        continue;
      }

      let sourceSpacerBeforeHeight = 0;
      for (let spacerIndex = lastMappedSourceRow + 1; spacerIndex < r; spacerIndex += 1) {
        if (rows[spacerIndex]?.every((value) => !value)) {
          sourceSpacerBeforeHeight += sheet.rowHeights[spacerIndex] || 15;
        }
      }

      const rowObj: TdsRow = {
        id: `row-${sIdx}-${r}-${Math.random().toString(36).slice(2, 6)}`,
        sourceRowIndex: r,
        ...(sheet.rowHeights[r] ? { sourceHeight: sheet.rowHeights[r] } : {}),
        ...(sourceSpacerBeforeHeight > 0 ? { sourceSpacerBeforeHeight } : {}),
        sourceCellStyles: {},
      };

      let hasCellData = false;
      sourceColumnRules.forEach((colRule) => {
        const val = rowData[colRule.colIndex] || '';
        if (val.trim() !== '') hasCellData = true;
        const key = colRule.targetKey;
        rowObj[key] = val;
        const sourceStyle = sheet.cellStyles[String(r)]?.[String(colRule.colIndex)];
        if (sourceStyle && !rowObj.sourceCellStyles?.[key]) {
          rowObj.sourceCellStyles![key] = sourceStyle;
        }
      });

      const rowSignature = JSON.stringify(sourceColumnRules.map((column) => rowObj[column.targetKey] ?? ''));
      if (hasCellData && !sectionRowSignatures.has(rowSignature)) {
        sectionRowSignatures.add(rowSignature);
        sectionRows.push(rowObj);
        lastMappedSourceRow = r;
      }
    }

    if (mappedCols.length > 0 && sectionRows.length > 0) {
      const sectionSignature = JSON.stringify({
        title: rule.sectionTitle,
        columns: mappedCols.map(({ key, title }) => [key, title]),
        rows: sectionRows.map((row) => mappedCols.map(({ key }) => row[key] ?? '')),
      });
      if (sectionContentSignatures.has(sectionSignature)) continue;
      sectionContentSignatures.add(sectionSignature);

      const hasSectionBanner = actualHeaderRow > 0
        && Boolean(sheet.rows[actualHeaderRow - 1]?.some((value) => value.trim()));
      const spacerRowBeforeBanner = hasSectionBanner ? actualHeaderRow - 2 : actualHeaderRow - 1;
      let sourceSpacerHeight = 0;
      for (let spacerIndex = spacerRowBeforeBanner; spacerIndex >= 0; spacerIndex -= 1) {
        if (sheet.rows[spacerIndex]?.some((value) => value.trim())) break;
        sourceSpacerHeight += sheet.rowHeights[spacerIndex] || 15;
      }
      sections.push({
        id: `sec-${sIdx}-${Math.random().toString(36).slice(2, 7)}`,
        title: rule.sectionTitle || `SECTION ${sIdx + 1}`,
        columns: mappedCols,
        rows: sectionRows,
        sourceCellMapping: 'exact-excel',
        sectionType: isProcessSection ? 'process' : isMaterialsSection ? 'material' : undefined,
        isCustom: !['materials', 'trim', 'printing', 'process'].includes(rule.targetType),
        ...(sheet.rowHeights[actualHeaderRow] ? { sourceHeaderHeight: sheet.rowHeights[actualHeaderRow] } : {}),
        ...(hasSectionBanner && sheet.rowHeights[actualHeaderRow - 1]
          ? { sourceBannerHeight: sheet.rowHeights[actualHeaderRow - 1] }
          : {}),
        ...(hasSectionBanner
          ? (() => {
              const bannerCol = sheet.rows[actualHeaderRow - 1].findIndex((value) => value.trim());
              const bannerStyle = sheet.cellStyles[String(actualHeaderRow - 1)]?.[String(bannerCol)];
              return bannerStyle ? { sourceBannerStyle: bannerStyle } : {};
            })()
          : {}),
        ...(sourceSpacerHeight > 0 ? { sourceSpacerHeight } : {}),
      });
    }
  }

  const docId = `tds-imp-${Date.now()}-${sheet.sheetIndex}-${Math.random().toString(36).slice(2, 7)}`;
  const primaryImageUrl = sheet.images[0]?.url || null;
  const primaryImageName = sheet.images[0]?.name || '';

  const customerVal = getMetadataValue('CUSTOMER NAME', 'CUSTOMER');
  const articleVal = getMetadataValue('ARTICLE#', 'ARTICLE NO');
  const seasonVal = getMetadataValue('SEASON');

  const doc: TdsDocument = {
    id: docId,
    sheetName: sheet.sheetName,
    title: resolvedTitle,
    articleCode: articleVal,
    customer: customerVal,
    season: seasonVal,
    status: 'Imported',
    createdAt: now,
    lastModified: now,
    metadata,
    artworkUrl: primaryImageUrl,
    artworkName: primaryImageName,
    images: sheet.images,
    sections,
    instructions: [],
    themeColor,
    notes: '',
    auditLog: [
      {
        timestamp: now,
        action: 'Parsed from Excel',
        details: `Extracted sheet "${sheet.sheetName}" (${sections.length} sections, ${sheet.images.length} images)`,
      },
    ],
  };

  return doc;
}

export function extractWorkbookBaseName(fileName?: string | null): string {
  const cleaned = String(fileName || '')
    .replace(/\.(xlsx|xls|xlsm|csv)$/i, '')
    .trim();
  return cleaned || 'Imported_TDS';
}

export function revalidateImportReviewItems(
  items: ImportReviewItem[],
  _sources?: {
    savedDocuments: TdsDocument[];
    revisions: TdsDocumentRevision[];
    snapshots: SystemSnapshot[];
  },
): ImportReviewItem[] {
  return items.map((item) => {
    const hasMetaValue = (item.document.metadata || []).some(
      (m) => m.label !== 'DATE' && String(m.value || '').trim().length > 0,
    );
    const hasSectionRows = (item.document.sections || []).some((s) => s.rows && s.rows.length > 0);
    const hasImages = Boolean(item.document.artworkUrl) || (item.document.images || []).length > 0;
    const hasInst = (item.document.instructions || []).length > 0;
    const hasContent = hasMetaValue || hasSectionRows || hasImages || hasInst;

    const validationError = !hasContent
      ? 'Worksheet contains no mappable TDS content or artwork.'
      : null;

    return {
      ...item,
      hasContent,
      validationError,
      duplicateInBatch: false,
      conflictSource: null,
    };
  });
}

export function buildConsolidatedWorkbookTdsDocument(params: {
  rootId: string;
  workbookTitle: string;
  items: ImportReviewItem[];
  themeColor?: string;
}): TdsDocument {
  const trimmedTitle = String(params.workbookTitle || '').trim();
  if (!trimmedTitle) {
    throw new Error('TDS / File Name is mandatory.');
  }

  const included = params.items
    .filter((i) => i.selected && i.hasContent)
    .sort((a, b) => a.sheetIndex - b.sheetIndex);

  if (included.length === 0) {
    throw new Error('Select at least one worksheet with mapped content or artwork to import.');
  }

  const now = new Date().toISOString();
  const rootId = params.rootId.trim() || `tds-imp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const orderedSheets: TdsDocument[] = included.map((item, idx) => {
    const { workbookSheets: _nested, ...docCopy } = JSON.parse(JSON.stringify(item.document)) as TdsDocument;
    const resolvedTabName = (item.sheetName || docCopy.sheetName || `Sheet ${idx + 1}`).trim();
    return {
      ...docCopy,
      id: idx === 0 ? rootId : `${rootId}-sheet-${idx + 1}`,
      sheetName: resolvedTabName,
      title: idx === 0 ? trimmedTitle : (docCopy.title || resolvedTabName),
      themeColor: params.themeColor || docCopy.themeColor || DEFAULT_THEME_COLOR,
      createdAt: docCopy.createdAt || now,
      lastModified: now,
    };
  });

  const firstSheet = orderedSheets[0];
  return {
    ...firstSheet,
    id: rootId,
    title: trimmedTitle,
    sheetName: firstSheet.sheetName,
    status: 'Imported',
    isDeleted: false,
    createdAt: now,
    lastModified: now,
    workbookSheets: orderedSheets,
    auditLog: [
      {
        timestamp: now,
        action: 'Consolidated Excel Import',
        details: `Created 1 TDS record "${trimmedTitle}" containing ${orderedSheets.length} sheet(s) in original workbook order`,
      },
      ...(Array.isArray(firstSheet.auditLog) ? firstSheet.auditLog : []),
    ],
  };
}

export async function analyzeExcelWorkbookToTdsDrafts(
  file: File,
  options: {
    themeColor?: string;
    savedDocuments: TdsDocument[];
    revisions: TdsDocumentRevision[];
    snapshots: SystemSnapshot[];
    onProgress?: (progress: ParseProgress) => void;
  },
): Promise<{
  workbookTitle: string;
  rootRecordId: string;
  items: ImportReviewItem[];
}> {
  const parsedSheets = await parseMultiSheetExcelWorkbook(file, options.onProgress);
  if (parsedSheets.length === 0) {
    throw new Error('The uploaded Excel workbook contains no readable worksheets.');
  }

  const drafts: ImportReviewItem[] = [];
  for (let i = 0; i < parsedSheets.length; i += 1) {
    const sheet = parsedSheets[i];
    options.onProgress?.({
      stage: 'building',
      current: i + 1,
      total: parsedSheets.length,
      message: `Mapping TDS sheet ${i + 1} of ${parsedSheets.length}: "${sheet.sheetName}"`,
    });

    const blueprint = buildStructuralBlueprint(sheet);
    const doc = buildTdsDocumentFromBlueprint(sheet, blueprint, options.themeColor || DEFAULT_THEME_COLOR);

    const hasMeta = (doc.metadata || []).some(
      (m) => m.label !== 'DATE' && String(m.value || '').trim().length > 0,
    );
    const hasRows = (doc.sections || []).some((s) => s.rows.length > 0);
    const hasImgs = (doc.images || []).length > 0;
    const hasContent = hasMeta || hasRows || hasImgs || doc.instructions.length > 0;

    drafts.push({
      localKey: `draft-${i}-${sheet.sheetName}`,
      sheetIndex: sheet.sheetIndex,
      sheetName: sheet.sheetName,
      selected: hasContent,
      document: doc,
      mappingMode: 'structural',
      validationError: null,
      conflictSource: null,
      duplicateInBatch: false,
      hasContent,
    });

    if ((i + 1) % 15 === 0) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }

  const evaluated = revalidateImportReviewItems(drafts, {
    savedDocuments: options.savedDocuments,
    revisions: options.revisions,
    snapshots: options.snapshots,
  });

  const withSafeDefaults = evaluated.map((item) => ({
    ...item,
    selected: item.hasContent && !item.validationError,
  }));

  const workbookTitle = extractWorkbookBaseName(file.name);
  const rootRecordId = `tds-imp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  return {
    workbookTitle,
    rootRecordId,
    items: withSafeDefaults,
  };
}

export { generateUniqueTdsCopyTitle };
