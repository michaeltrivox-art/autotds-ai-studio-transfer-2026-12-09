import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeTdsDocumentMaterials } from './tdsMaterialsNormalizer.js';

test('collapses duplicate Materials Specification columns and preserves their row data in Description', () => {
  const document = {
    id: 'tds-legacy',
    sections: [
      {
        id: 'materials',
        title: 'MATERIALS SPECIFICATION',
        columns: [
          { id: 'components', key: 'partName', title: 'COMPONENTS' },
          { id: 'code', key: 'code', title: 'CODE' },
          { id: 'description-1', key: 'description', title: 'DESCRIPTION' },
          { id: 'description-2', key: 'description', title: 'DESCRIPTION' },
          { id: 'object', key: 'object_Object', title: '[OBJECT OBJECT]' },
          { id: 'empty', key: 'unused', title: '' },
        ],
        rows: [
          {
            id: 'row-1',
            partName: 'Palm',
            code: 'MAT-1',
            description: 'Outer leather',
            object_Object: 'PVC coating',
            unused: '',
            color: 'Black',
            unit: 'MTR',
          },
          { id: 'category', isGroupHeader: true, groupTitle: 'Leather' },
        ],
      },
    ],
  };

  const normalized = normalizeTdsDocumentMaterials(document);
  const section = normalized.sections[0];

  assert.deepEqual(section.columns.map(({ title, key }) => [title, key]), [
    ['COMPONENTS', 'partName'],
    ['CODE', 'code'],
    ['DESCRIPTION', 'description'],
  ]);
  assert.equal(section.rows[0].partName, 'Palm');
  assert.equal(section.rows[0].code, 'MAT-1');
  assert.equal(
    section.rows[0].description,
    'Outer leather; [OBJECT OBJECT]: PVC coating; color: Black; unit: MTR',
  );
  assert.equal(section.rows[0].object_Object, 'PVC coating');
  assert.deepEqual(section.rows[1], { id: 'category', isGroupHeader: true, groupTitle: 'Leather' });
});

test('normalization is idempotent and leaves unrelated TDS sections unchanged', () => {
  const document = {
    id: 'tds-legacy',
    sections: [
      {
        id: 'materials',
        title: 'MATERIALS SPECIFICATION',
        columns: [
          { id: 'component', key: 'partName', title: 'COMPONENTS' },
          { id: 'code', key: 'code', title: 'CODE' },
          { id: 'description', key: 'description', title: 'DESCRIPTION' },
        ],
        rows: [{ id: 'row-1', partName: 'Palm', code: 'MAT-1', description: 'Outer leather' }],
      },
      {
        id: 'quality',
        title: 'QUALITY CHECKS',
        columns: [{ id: 'quality-name', key: 'testName', title: 'TEST' }],
        rows: [{ id: 'quality-row', testName: 'Stitching' }],
      },
    ],
    workbookSheets: [
      {
        id: 'nested-sheet',
        sections: [
          {
            id: 'nested-materials',
            title: 'Materials Specification',
            columns: [
              { id: 'component', key: 'component', title: 'Component' },
              { id: 'code', key: 'code', title: 'Code' },
              { id: 'desc-1', key: 'description', title: 'Description' },
              { id: 'desc-2', key: 'description2', title: 'Description' },
            ],
            rows: [{ id: 'nested-row', component: 'Palm', code: 'MAT-2', description: 'Leather', description2: 'Finish' }],
          },
        ],
      },
    ],
  };

  const once = normalizeTdsDocumentMaterials(document);
  const twice = normalizeTdsDocumentMaterials(once);

  assert.deepEqual(twice, once);
  assert.deepEqual(once.sections[1], document.sections[1]);
  assert.equal(once.workbookSheets[0].sections[0].columns.length, 3);
  assert.equal(once.workbookSheets[0].sections[0].rows[0].description, 'Leather; Finish');
});

test('removes Printing & Cosmetics and reduces Process Specifications to Process and Description', () => {
  const document = {
    id: 'legacy-process',
    sections: [
      {
        id: 'printing',
        title: 'PRINTING & COSMETICS',
        sectionType: 'printing',
        columns: [{ id: 'process', key: 'processName', title: 'PROCESS' }],
        rows: [
          { id: 'printing-banner', isGroupHeader: true, groupTitle: 'PRINTING' },
          { id: 'printing-row', processName: 'Screen Printing' },
        ],
      },
      {
        id: 'process',
        title: 'PROCESS SPECIFICATIONS',
        columns: [
          { id: 'process', key: 'processName', title: 'PROCESS', sourceWidth: 18 },
          { id: 'code', key: 'code', title: 'CODE', sourceWidth: 12 },
          { id: 'description', key: 'description', title: 'DESCRIPTION', sourceWidth: 25 },
          { id: 'location', key: 'location', title: 'LOCATION', sourceWidth: 10 },
        ],
        rows: [
          {
            id: 'process-row',
            processName: 'Stitching',
            code: 'PROC-1',
            description: 'Double seam',
            location: 'Cuff',
            sourceRowIndex: 14,
            sourceHeight: 28,
            sourceCellStyles: { processName: { font: { bold: true } } },
          },
        ],
      },
    ],
  };

  const normalized = normalizeTdsDocumentMaterials(document);
  const process = normalized.sections[0];

  assert.equal(normalized.sections.length, 1);
  assert.deepEqual(process.columns.map(({ title, key }) => [title, key]), [
    ['PROCESS', 'processName'],
    ['DESCRIPTION', 'description'],
  ]);
  assert.equal(process.columns[0].sourceWidth, 18);
  assert.equal(process.columns[1].sourceWidth, 47);
  assert.equal(process.rows[0].processName, 'Stitching');
  assert.equal(process.rows[0].description, 'Double seam; CODE: PROC-1; LOCATION: Cuff');
  assert.equal(process.rows[0].code, 'PROC-1');
  assert.equal(process.rows[0].sourceHeight, 28);
  assert.deepEqual(process.rows[0].sourceCellStyles.processName, { font: { bold: true } });
  assert.deepEqual(normalizeTdsDocumentMaterials(normalized), normalized);
});
