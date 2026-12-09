import assert from 'node:assert/strict';
import test from 'node:test';
import ExcelJS from 'exceljs';
import { TdsDocument } from '../types';
import { buildTdsWorksheet } from './excelStyledExport';

test('styled Excel export keeps canonical process columns and imported row geometry', () => {
  const document = {
    id: 'process-export',
    title: 'Process TDS',
    createdAt: '2026-01-01T00:00:00.000Z',
    lastModified: '2026-01-01T00:00:00.000Z',
    metadata: [],
    artworkUrl: null,
    sections: [
      {
        id: 'process',
        title: 'PROCESS SPECIFICATIONS',
        sectionType: 'process',
        columns: [
          { id: 'process-name', key: 'processName', title: 'PROCESS', sourceWidth: 16 },
          { id: 'process-desc', key: 'description', title: 'DESCRIPTION', sourceWidth: 46 },
        ],
        rows: [
          {
            id: 'process-row',
            processName: 'Stitching',
            description: 'Double seam',
            sourceHeight: 30,
            sourceCellStyles: { processName: { font: { italic: true } } },
          },
        ],
      },
    ],
    instructions: [],
    themeColor: '#195B24',
  } as TdsDocument;

  const workbook = new ExcelJS.Workbook();
  const worksheet = buildTdsWorksheet(workbook, document, 'Process TDS');
  const sectionHeaderRow = worksheet.getRow(4);
  const processDataRow = worksheet.getRow(5);

  assert.equal(worksheet.columnCount, 2);
  assert.equal(sectionHeaderRow.cellCount, 2);
  assert.equal(sectionHeaderRow.getCell(1).value, 'PROCESS');
  assert.equal(sectionHeaderRow.getCell(2).value, 'DESCRIPTION');
  assert.equal(worksheet.getColumn(1).width, 16);
  assert.equal(worksheet.getColumn(2).width, 46);
  assert.equal(processDataRow.height, 30);
  assert.equal(processDataRow.getCell(1).value, 'Stitching');
  assert.equal(processDataRow.getCell(1).font.italic, true);
});
