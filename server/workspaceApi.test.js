import assert from 'node:assert/strict';
import test from 'node:test';
import {
  findGlobalTdsNameConflict,
  findTrashBinNameConflict,
  prepareTdsDocumentForSave,
} from './workspaceApi.js';

const makeDocument = (id, title, extras = {}) => ({
  id,
  title,
  createdAt: '2025-01-01T00:00:00.000Z',
  ...extras,
});

test('saving with a trashed record ID creates a new record and preserves Trash', () => {
  const trashed = { ...makeDocument('tds-old', 'Archived TDS'), isDeleted: true };
  const db = { savedDocuments: [trashed], permanentlyDeletedIds: {} };

  const saved = prepareTdsDocumentForSave(db, makeDocument('tds-old', 'Archived TDS', {
    workbookSheets: [
      makeDocument('tds-old', 'Archived TDS'),
      makeDocument('tds-old-sheet-2', 'Second Sheet'),
    ],
  }));

  assert.notEqual(saved.id, trashed.id);
  assert.equal(saved.workbookSheets[0].id, saved.id);
  assert.equal(saved.workbookSheets[1].id, `${saved.id}-sheet-2`);
  assert.equal(db.savedDocuments[0], trashed);
  assert.equal(trashed.isDeleted, true);
  assert.equal(findGlobalTdsNameConflict(db, saved.title, saved.id), null);
  assert.ok(findTrashBinNameConflict(db, saved.title, saved.id));
});

test('active TDS names remain unique', () => {
  const active = makeDocument('tds-active', 'Current TDS');
  const db = { savedDocuments: [active], permanentlyDeletedIds: {} };

  assert.equal(findGlobalTdsNameConflict(db, ' current   tds ', 'tds-new')?.existingId, active.id);
  assert.equal(prepareTdsDocumentForSave(db, makeDocument(active.id, 'Current TDS')).id, active.id);
});

test('permanent ID tombstones are retained when a fresh ID is assigned', () => {
  const db = {
    savedDocuments: [],
    permanentlyDeletedIds: { 'tds-permanently-deleted': true },
  };

  const saved = prepareTdsDocumentForSave(db, makeDocument('tds-permanently-deleted', 'New TDS'));

  assert.notEqual(saved.id, 'tds-permanently-deleted');
  assert.deepEqual(db.permanentlyDeletedIds, { 'tds-permanently-deleted': true });
});
