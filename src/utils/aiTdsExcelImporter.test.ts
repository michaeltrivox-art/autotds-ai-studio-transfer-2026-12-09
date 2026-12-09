import assert from 'node:assert/strict';
import test from 'node:test';
import ExcelJS from 'exceljs';
import {
  analyzeExcelWorkbookToTdsDrafts,
  buildStructuralBlueprint,
  buildTdsDocumentFromBlueprint,
  parseMultiSheetExcelWorkbook,
  ParsedRawExcelSheet,
} from './aiTdsExcelImporter';
import { createDefaultTdsDocument } from '../data/defaultData';
import { normalizeTdsDocumentMaterials } from '../../server/tdsMaterialsNormalizer.js';

test('default TDS template has no Printing & Cosmetics section and only two process columns', () => {
  const document = createDefaultTdsDocument();

  assert.equal(document.sections.some((section) => /printing\s*(?:&|and)?\s*cosmetics/i.test(section.title)), false);
  const process = document.sections.find((section) => section.title === 'PROCESS SPECIFICATIONS');
  assert.deepEqual(process?.columns.map(({ title, key }) => [title, key]), [
    ['PROCESS', 'processName'],
    ['DESCRIPTION', 'description'],
  ]);
});

test('structural mapping does not treat arbitrary data values as table headers', () => {
  const sheet: ParsedRawExcelSheet = {
    sheetIndex: 0,
    sheetName: 'Data only',
    fingerprint: 'data-only',
    rows: [
      ['This part uses code 12', 'Description contains code', 'No table headers'],
      ['Panel', 'MAT-1', 'Cotton'],
    ],
    rowBgColors: [],
    rowHeights: [],
    columnWidths: [20, 20, 30],
    cellStyles: {},
    images: [],
    compactSampleRows: [],
  };

  assert.deepEqual(buildStructuralBlueprint(sheet).sections, []);
});

test('import omits a recognized section when it has no mapped data rows', () => {
  const sheet: ParsedRawExcelSheet = {
    sheetIndex: 0,
    sheetName: 'Empty table',
    fingerprint: 'empty-table',
    rows: [
      ['COMPONENTS', 'CODE', 'DESCRIPTION'],
      ['', '', ''],
      ['', '', '   '],
    ],
    rowBgColors: [],
    rowHeights: [],
    columnWidths: [20, 12, 30],
    cellStyles: {},
    images: [],
    compactSampleRows: [],
  };
  const document = buildTdsDocumentFromBlueprint(sheet, buildStructuralBlueprint(sheet));

  assert.deepEqual(document.sections, []);
  assert.deepEqual(document.instructions, []);
});

test('structural import omits Printing & Cosmetics and preserves canonical process layout', () => {
  const sheet: ParsedRawExcelSheet = {
    sheetIndex: 0,
    sheetName: 'Sample TDS',
    fingerprint: 'sample',
    rows: [
      ['PRINTING & COSMETICS', '', '', ''],
      ['PROCESS', 'DESCRIPTION', '', ''],
      ['Screen Printing', 'Gloss finish', '', ''],
      ['PROCESS SPECIFICATIONS', '', '', ''],
      ['PROCESS', 'CODE', 'DESCRIPTION', 'LOCATION'],
      ['Stitching', 'PROC-1', 'Double seam', 'Cuff'],
    ],
    rowBgColors: [],
    rowHeights: [18, 20, 32, 18, 22, 30],
    columnWidths: [16, 12, 24, 10],
    cellStyles: {
      '4': {
        '0': { font: { bold: true } },
      },
      '5': {
        '0': { font: { italic: true } },
      },
    },
    images: [],
    compactSampleRows: [],
  };
  const blueprint = buildStructuralBlueprint(sheet);
  const document = buildTdsDocumentFromBlueprint(sheet, blueprint);

  assert.deepEqual(document.sections.map((section) => section.title), ['PROCESS SPECIFICATIONS']);
  const section = document.sections[0];
  assert.deepEqual(section.columns.map(({ title, key }) => [title, key]), [
    ['PROCESS', 'processName'],
    ['DESCRIPTION', 'description'],
  ]);
  assert.equal(section.rows[0].processName, 'Stitching');
  assert.equal(section.rows[0].description, 'Double seam');
  assert.equal(section.columns[0].sourceWidth, 16);
  assert.equal(section.columns[1].sourceWidth, 24);
  assert.equal(section.sourceHeaderHeight, 22);
  assert.equal(section.rows[0].sourceHeight, 30);
  assert.deepEqual(section.columns[0].sourceStyle, { font: { bold: true } });
  assert.deepEqual(section.rows[0].sourceCellStyles.processName, { font: { italic: true } });
});

test('materials import maps only Components, Code, and Description cells without expanding values', () => {
  const sheet: ParsedRawExcelSheet = {
    sheetIndex: 0,
    sheetName: 'Exact Materials',
    fingerprint: 'exact-materials',
    rows: [
      ['COMPONENTS', 'CODE', 'DESCRIPTION', 'DESCRIPTION ALT', 'OBJECT'],
      ['Palm', 'MAT-1', '  Exact source text  ', 'duplicate text', 'must not be appended'],
      ['', '', '  Single-cell description  ', 'duplicate ignored', ''],
    ],
    rowBgColors: [],
    rowHeights: [],
    columnWidths: [20, 12, 30, 24, 18],
    cellStyles: {},
    images: [],
    compactSampleRows: [],
  };
  const document = buildTdsDocumentFromBlueprint(sheet, {
    fingerprint: 'exact-materials',
    tdsTitleSource: 'sheet_name',
    metadataFields: [],
    sections: [
      {
        sectionTitle: 'MATERIALS SPECIFICATION',
        targetType: 'materials',
        headerRowIndex: 0,
        columns: [
          { colIndex: 0, headerTitle: 'COMPONENTS', targetKey: 'partName' },
          { colIndex: 1, headerTitle: 'CODE', targetKey: 'code' },
          { colIndex: 2, headerTitle: 'DESCRIPTION', targetKey: 'description' },
          { colIndex: 3, headerTitle: 'DESCRIPTION ALT', targetKey: 'description' },
          { colIndex: 4, headerTitle: 'OBJECT', targetKey: 'object' },
        ],
      },
    ],
  });
  const section = document.sections[0];

  assert.deepEqual(section.columns.map(({ title, key }) => [title, key]), [
    ['COMPONENTS', 'partName'],
    ['CODE', 'code'],
    ['DESCRIPTION', 'description'],
  ]);
  assert.equal(section.rows[0].partName, 'Palm');
  assert.equal(section.rows[0].code, 'MAT-1');
  assert.equal(section.rows[0].description, '  Exact source text  ');
  assert.equal('object' in section.rows[0], false);
  assert.equal(section.rows[1].description, '  Single-cell description  ');
  assert.equal(section.rows[1].isGroupHeader, undefined);
  assert.equal(section.sourceCellMapping, 'exact-excel');
  assert.deepEqual(normalizeTdsDocumentMaterials(document), document);
});

test('adjacent sections keep the final data row before the next header', () => {
  const sheet: ParsedRawExcelSheet = {
    sheetIndex: 0,
    sheetName: 'Adjacent Sections',
    fingerprint: 'adjacent',
    rows: [
      ['COMPONENTS', 'CODE', 'DESCRIPTION'],
      ['Shell', 'MAT-01', 'Cotton'],
      ['PROCESS', 'DESCRIPTION'],
      ['Sewing', 'Lock stitch'],
    ],
    rowBgColors: [],
    rowHeights: [],
    columnWidths: [18, 14, 30],
    cellStyles: {},
    images: [],
    compactSampleRows: [],
  };
  const document = buildTdsDocumentFromBlueprint(sheet, {
    fingerprint: 'adjacent',
    tdsTitleSource: 'sheet_name',
    metadataFields: [],
    sections: [
      {
        sectionTitle: 'MATERIALS SPECIFICATION',
        targetType: 'materials',
        headerRowIndex: 0,
        columns: [
          { colIndex: 0, headerTitle: 'COMPONENTS', targetKey: 'partName' },
          { colIndex: 1, headerTitle: 'CODE', targetKey: 'code' },
          { colIndex: 2, headerTitle: 'DESCRIPTION', targetKey: 'description' },
        ],
      },
      {
        sectionTitle: 'PROCESS SPECIFICATIONS',
        targetType: 'process',
        headerRowIndex: 2,
        columns: [
          { colIndex: 0, headerTitle: 'PROCESS', targetKey: 'processName' },
          { colIndex: 1, headerTitle: 'DESCRIPTION', targetKey: 'description' },
        ],
      },
    ],
  });

  assert.equal(document.sections[0].rows[0].partName, 'Shell');
  assert.equal(document.sections[0].rows[0].description, 'Cotton');
  assert.equal(document.sections[1].rows[0].processName, 'Sewing');
  assert.equal(document.sections[1].rows[0].description, 'Lock stitch');
});

test('import preserves exact metadata headers, vertical values, display dates, and table headers', async () => {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('Exact fields');
  worksheet.addRow(['ARTICLE NO', 'DATE', 'Product Category']);
  worksheet.addRow(['ART-123', new Date(Date.UTC(2025, 0, 9)), 'GLOVE']);
  worksheet.addRow(['Components', 'Code', 'Description']);
  worksheet.addRow(['Palm', 7, '  Exact text  ']);
  worksheet.addRow(['Components', 'Code', 'Description']);
  worksheet.addRow(['Palm', 7, '  Exact text  ']);
  worksheet.getCell('B2').numFmt = 'dd/mm/yyyy';
  worksheet.getCell('B4').numFmt = '0000';
  worksheet.getCell('B6').numFmt = '0000';

  const file = new File([await workbook.xlsx.writeBuffer()], 'exact-fields.xlsx');
  const [parsedSheet] = await parseMultiSheetExcelWorkbook(file);
  const blueprint = buildStructuralBlueprint(parsedSheet);
  const document = buildTdsDocumentFromBlueprint(parsedSheet, blueprint);

  assert.deepEqual(document.metadata.map(({ label, value }) => [label, value]), [
    ['ARTICLE NO', 'ART-123'],
    ['DATE', '09/01/2025'],
    ['Product Category', 'GLOVE'],
  ]);
  assert.equal(document.articleCode, 'ART-123');
  assert.deepEqual(document.sections[0].columns.map(({ title }) => title), [
    'Components',
    'Code',
    'Description',
  ]);
  assert.equal(document.sections.length, 1);
  assert.equal(document.sections[0].rows.length, 1);
  assert.deepEqual(
    document.sections[0].rows[0] && [
      document.sections[0].rows[0].partName,
      document.sections[0].rows[0].code,
      document.sections[0].rows[0].description,
    ],
    ['Palm', '0007', '  Exact text  '],
  );
});

test('import removes only empty and exact duplicates without inventing sections or instructions', () => {
  const sheet: ParsedRawExcelSheet = {
    sheetIndex: 0,
    sheetName: 'Clean import',
    fingerprint: 'clean-import',
    rows: [
      ['COMPONENTS', 'CODE', 'DESCRIPTION'],
      ['Panel', 'MAT-1', 'Cotton'],
      ['Panel', 'MAT-1', 'Cotton'],
      ['TRIM COMPONENTS'],
      ['COMPONENTS', 'CODE', 'DESCRIPTION'],
      ['Panel', 'MAT-1', 'Cotton'],
      ['PRINTING & COSMETICS'],
      ['COMPONENTS', 'CODE', 'DESCRIPTION'],
      ['Screen print', 'PRINT-1', 'Ink'],
      ['PROCESS SPECIFICATIONS'],
      ['PROCESS', 'DESCRIPTION'],
      ['Sewing', '  Lock stitch  '],
      ['INSTRUCTIONS'],
      ['Use this source text only'],
    ],
    rowBgColors: [],
    rowHeights: [],
    columnWidths: [20, 12, 30],
    cellStyles: {},
    images: [],
    compactSampleRows: [],
  };
  const blueprint = buildStructuralBlueprint(sheet);
  const document = buildTdsDocumentFromBlueprint(sheet, blueprint);

  assert.deepEqual(blueprint.sections.map(({ sectionTitle }) => sectionTitle), [
    'MATERIALS SPECIFICATION',
    'PRINTING & COSMETICS',
    'PROCESS SPECIFICATIONS',
  ]);
  assert.deepEqual(document.sections.map(({ title }) => title), [
    'MATERIALS SPECIFICATION',
    'PROCESS SPECIFICATIONS',
  ]);
  assert.deepEqual(document.sections[0].rows.map(({ partName, code, description }) => [
    partName,
    code,
    description,
  ]), [['Panel', 'MAT-1', 'Cotton']]);
  assert.equal(document.sections[1].rows[0].description, '  Lock stitch  ');
  assert.deepEqual(document.instructions, []);
});

test('workbook parser preserves distant cells, row geometry, and actual cell values only', async () => {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('Exact cells');
  worksheet.getCell('A1').value = 'COMPONENTS';
  worksheet.getCell('B1').value = 'CODE';
  worksheet.getCell('C1').value = 'DESCRIPTION';
  worksheet.getCell('A2').value = '  Fabric  ';
  worksheet.getCell('B2').value = 17;
  worksheet.getCell('C2').value = {
    richText: [{ text: 'Woven' }, { text: ' cotton' }],
  };
  worksheet.getCell('D2').value = { text: 'Link label', hyperlink: 'https://example.test' };
  worksheet.getCell('E2').value = { formula: '1+1' };
  worksheet.getCell('F2').value = { formula: '2+3', result: 5 };
  worksheet.getCell('G2').value = { error: '#N/A' };
  worksheet.getCell('AC401').value = 'Far-right, late-row value';
  worksheet.getColumn(29).width = 23;
  worksheet.getRow(401).height = 36;
  worksheet.getRow(405).height = 44;
  worksheet.getCell('A405').fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFFF0000' },
  };

  const file = new File([await workbook.xlsx.writeBuffer()], 'layout.xlsx');
  const [sheet] = await parseMultiSheetExcelWorkbook(file);

  assert.equal(sheet.rows.length, 405);
  assert.deepEqual(sheet.rows[1]?.slice(0, 7), [
    '  Fabric  ',
    '17',
    'Woven cotton',
    'Link label',
    '',
    '5',
    '#N/A',
  ]);
  assert.equal(sheet.rows[400]?.[28], 'Far-right, late-row value');
  assert.equal(sheet.columnWidths[28], 23);
  assert.equal(sheet.rowHeights[400], 36);
  assert.equal(sheet.rowHeights[404], 44);
  assert.equal(sheet.rows[404]?.[0], '');
});

test('workbook parser preserves embedded image bytes and anchor coordinates', async () => {
  const imageBytes = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lWQAAAAASUVORK5CYII=',
    'base64',
  );
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('Artwork');
  const imageId = workbook.addImage({ buffer: imageBytes, extension: 'png' });
  worksheet.addImage(imageId, { tl: { col: 2, row: 3 }, ext: { width: 10, height: 20 } });
  const file = new File([await workbook.xlsx.writeBuffer()], 'artwork.xlsx');
  const originalFileReader = Object.getOwnPropertyDescriptor(globalThis, 'FileReader');

  class TestFileReader {
    result: string | ArrayBuffer | null = null;
    onload: ((event: ProgressEvent<FileReader>) => void) | null = null;
    onerror: ((event: ProgressEvent<FileReader>) => void) | null = null;

    readAsDataURL(blob: Blob) {
      void blob.arrayBuffer().then((buffer) => {
        this.result = `data:${blob.type};base64,${Buffer.from(buffer).toString('base64')}`;
        this.onload?.({} as ProgressEvent<FileReader>);
      });
    }
  }

  Object.defineProperty(globalThis, 'FileReader', { configurable: true, value: TestFileReader });
  try {
    const [sheet] = await parseMultiSheetExcelWorkbook(file);
    assert.equal(sheet.images.length, 1);
    assert.ok(sheet.images[0].url.endsWith(imageBytes.toString('base64')));
    assert.deepEqual(sheet.images[0].sourcePosition?.topLeft, {
      row: 3,
      column: 2,
      rowOffset: 0,
      columnOffset: 0,
    });
    assert.deepEqual(sheet.images[0].sourcePosition?.extent, { width: 10, height: 20 });
  } finally {
    if (originalFileReader) {
      Object.defineProperty(globalThis, 'FileReader', originalFileReader);
    } else {
      Reflect.deleteProperty(globalThis, 'FileReader');
    }
  }
});

test('Excel analysis does not call AI mappings or add text beyond mapped cells', async () => {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('Exact import');
  worksheet.addRow(['COMPONENTS', 'CODE', 'DESCRIPTION', 'OBJECT']);
  worksheet.addRow(['Panel', 'MAT-2', 'Only this description', 'extra text']);
  const file = new File([await workbook.xlsx.writeBuffer()], 'exact-import.xlsx');
  const originalFetch = globalThis.fetch;
  let fetchCalls = 0;
  globalThis.fetch = async () => {
    fetchCalls += 1;
    throw new Error('Excel import should not request AI mappings');
  };

  try {
    const result = await analyzeExcelWorkbookToTdsDrafts(file, {
      savedDocuments: [],
      revisions: [],
      snapshots: [],
    });

    assert.equal(fetchCalls, 0);
    assert.equal(result.items[0].mappingMode, 'structural');
    assert.equal(result.items[0].document.sections[0].rows[0].description, 'Only this description');
    assert.deepEqual(result.items[0].document.metadata, []);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
