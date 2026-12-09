import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  appendAuditLog,
  atomicWriteJson,
  authenticateSession,
  getExternalVaultDir,
  getStoreDir,
  hasServerModulePermission,
  isSameOrigin,
  readJsonBody,
  sendJson,
  verifyAdminPassword,
  verifyAnyAdminCredentials,
} from './authApi.js';
import {
  flushPersistentWrites,
  hasPersistentRecord,
  hydratePersistentJsonFile,
  isFirestorePersistenceEnabled,
  queuePersistentJson,
} from './persistentStore.js';
import { normalizeTdsDocumentMaterials } from './tdsMaterialsNormalizer.js';

const MAX_WORKSPACE_BODY_BYTES = 64 * 1024 * 1024; // 64MB for large multi-sheet Excel imports with images
const MAX_BODY_FALLBACK_BYTES = 65536;

const getWorkspaceDbPath = () => process.env.AUTOTDS_WORKSPACE_FILE
  || path.join(getStoreDir(), 'workspace-db.json');

const getWorkspaceBackupPath = () => `${getWorkspaceDbPath()}.backup.json`;
const getLibraryVaultPath = () => path.join(path.dirname(getWorkspaceDbPath()), 'workspace-library-vault.json');

const getExternalBackupPath = () => {
  const extDir = path.resolve(getExternalVaultDir());
  const primaryDir = path.resolve(path.dirname(getWorkspaceDbPath()));
  if (extDir === primaryDir) return null;
  return path.join(extDir, 'workspace-db.backup.json');
};

const getExternalVaultPath = () => {
  const extDir = path.resolve(getExternalVaultDir());
  const primaryDir = path.resolve(path.dirname(getWorkspaceDbPath()));
  if (extDir === primaryDir) return null;
  return path.join(extDir, 'workspace-library-vault.json');
};

const EMPTY_WORKSPACE = () => ({
  dataVersion: 1,
  updatedAt: new Date().toISOString(),
  savedDocuments: [],
  revisions: [],
  snapshots: [],
  permanentlyDeletedIds: {},
  activeWorkbook: null,
  materials: null,
  bodyParts: null,
  processes: null,
  customers: null,
  categories: null,
  banners: null,
  settings: null,
});

// In-process async mutex queue to guarantee atomic multi-user read-modify-write safety
let mutationQueue = Promise.resolve();
const enqueueMutation = (task) => {
  const next = mutationQueue.then(task, task);
  mutationQueue = next.catch(() => {});
  return next;
};

// Connected SSE subscribers for real-time shared live sync across browsers/clients
const sseClients = new Set();

function broadcastWorkspaceUpdate(scope, actor, dataVersion) {
  const payload = JSON.stringify({
    type: 'workspace_updated',
    scope,
    dataVersion,
    actorEmail: actor?.email || actor?.username || 'system',
    timestamp: new Date().toISOString(),
  });
  const message = `event: workspace_updated\ndata: ${payload}\n\n`;
  for (const client of Array.from(sseClients)) {
    try {
      if (client.res.writableEnded || client.res.destroyed) {
        sseClients.delete(client);
        continue;
      }
      client.res.write(message);
    } catch {
      sseClients.delete(client);
    }
  }
}

export function normalizeTdsTitle(name) {
  return String(name || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

export function deduplicateDocumentsById(documents) {
  if (!Array.isArray(documents)) return [];
  const byId = new Map();
  for (const doc of documents) {
    if (!doc || typeof doc.id !== 'string' || !doc.id.trim()) continue;
    const normalizedDoc = normalizeTdsDocumentMaterials(doc);
    const existing = byId.get(normalizedDoc.id);
    const existingTime = Date.parse(existing?.lastModified || '') || 0;
    const incomingTime = Date.parse(normalizedDoc.lastModified || '') || 0;
    if (!existing || incomingTime >= existingTime) {
      byId.set(normalizedDoc.id, normalizedDoc);
    }
  }
  return Array.from(byId.values()).sort(
    (a, b) => (Date.parse(b.lastModified || '') || 0) - (Date.parse(a.lastModified || '') || 0),
  );
}

function deduplicateRevisions(revisions) {
  if (!Array.isArray(revisions)) return [];
  const byId = new Map();
  for (const rev of revisions) {
    if (!rev || typeof rev.id !== 'string' || !rev.document?.id) continue;
    if (!byId.has(rev.id)) byId.set(rev.id, rev);
  }
  return Array.from(byId.values()).sort(
    (a, b) => (Date.parse(a.timestamp || '') || 0) - (Date.parse(b.timestamp || '') || 0),
  );
}

function computeSha256(value) {
  return crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

function readJsonSafe(filePath) {
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function writeExternalSafe(filePath, data) {
  if (!filePath) return;
  try {
    atomicWriteJson(filePath, data);
  } catch (err) {
    console.warn('Could not write external vault mirror:', err?.message || err);
  }
}

function readSingleVault(filePath) {
  const parsed = filePath ? readJsonSafe(filePath) : null;
  if (!parsed || typeof parsed !== 'object') {
    return null;
  }
  return {
    updatedAt: parsed.updatedAt || '',
    protectedDocuments: parsed.protectedDocuments && typeof parsed.protectedDocuments === 'object'
      ? parsed.protectedDocuments
      : {},
    revisions: deduplicateRevisions(parsed.revisions),
    permanentlyDeletedIds: parsed.permanentlyDeletedIds && typeof parsed.permanentlyDeletedIds === 'object'
      ? parsed.permanentlyDeletedIds
      : {},
    restorePoints: Array.isArray(parsed.restorePoints) ? parsed.restorePoints : [],
    checksum: typeof parsed.checksum === 'string' ? parsed.checksum : '',
  };
}

function readLibraryVault() {
  const primary = readSingleVault(getLibraryVaultPath());
  const external = readSingleVault(getExternalVaultPath());
  if (!primary && !external) {
    return {
      schemaVersion: 1,
      updatedAt: new Date().toISOString(),
      protectedDocuments: {},
      revisions: [],
      permanentlyDeletedIds: {},
      restorePoints: [],
      checksum: '',
    };
  }
  const mergedDeletedIds = {
    ...(external?.permanentlyDeletedIds || {}),
    ...(primary?.permanentlyDeletedIds || {}),
  };
  const mergedProtected = {
    ...(external?.protectedDocuments || {}),
    ...(primary?.protectedDocuments || {}),
  };
  for (const id of Object.keys(mergedDeletedIds)) {
    delete mergedProtected[id];
  }
  const mergedRevisions = deduplicateRevisions([
    ...(external?.revisions || []),
    ...(primary?.revisions || []),
  ]);
  const rpById = new Map();
  for (const rp of [...(primary?.restorePoints || []), ...(external?.restorePoints || [])]) {
    if (rp?.id && !rpById.has(rp.id)) rpById.set(rp.id, rp);
  }
  const mergedRestorePoints = Array.from(rpById.values())
    .sort((a, b) => (Date.parse(b.timestamp || '') || 0) - (Date.parse(a.timestamp || '') || 0))
    .slice(0, 200);

  return {
    schemaVersion: 1,
    updatedAt: primary?.updatedAt || external?.updatedAt || new Date().toISOString(),
    protectedDocuments: mergedProtected,
    revisions: mergedRevisions,
    permanentlyDeletedIds: mergedDeletedIds,
    restorePoints: mergedRestorePoints,
    checksum: primary?.checksum || external?.checksum || '',
  };
}

function syncVaultWithDb(db, eventLabel) {
  const existingVault = readLibraryVault();
  const mergedDeletedIds = {
    ...existingVault.permanentlyDeletedIds,
    ...(db.permanentlyDeletedIds || {}),
  };

  const nextProtected = { ...existingVault.protectedDocuments };
  for (const doc of deduplicateDocumentsById(db.savedDocuments || [])) {
    if (mergedDeletedIds[doc.id]) continue;
    nextProtected[doc.id] = doc;
  }
  for (const id of Object.keys(mergedDeletedIds)) {
    delete nextProtected[id];
  }

  const nextRevisions = deduplicateRevisions([
    ...existingVault.revisions,
    ...(db.revisions || []),
  ]);

  const restorePoints = [...existingVault.restorePoints];
  if (eventLabel) {
    restorePoints.unshift({
      id: `rp-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      timestamp: new Date().toISOString(),
      event: eventLabel,
      documentCount: Object.keys(nextProtected).length,
      revisionCount: nextRevisions.length,
    });
  }

  const corePayload = {
    protectedDocuments: nextProtected,
    revisions: nextRevisions,
    permanentlyDeletedIds: mergedDeletedIds,
  };
  const nextVault = {
    schemaVersion: 1,
    updatedAt: new Date().toISOString(),
    ...corePayload,
    restorePoints: restorePoints.slice(0, 200),
    checksum: computeSha256(corePayload),
  };

  atomicWriteJson(getLibraryVaultPath(), nextVault);
  writeExternalSafe(getExternalVaultPath(), nextVault);
  return nextVault;
}

/**
 * Checks TDS/File Name uniqueness against Active Library (`savedDocuments` where `!isDeleted`)
 * plus mandatory non-empty validation.
 * Names in Trash Bin (`isDeleted === true`) NEVER block new saves/imports; callers use
 * `findTrashBinNameConflict` to surface a non-blocking warning notice instead.
 * Enforces strict "1 File/TDS = 1 unique record ID" (same record ID never conflicts with itself).
 */
export function findGlobalTdsNameConflict(db, candidateTitle, excludeDocumentId) {
  const normalized = normalizeTdsTitle(candidateTitle);
  if (!normalized) {
    return {
      source: 'Validation',
      reason: 'TDS / File Name is mandatory and cannot be empty.',
    };
  }

  for (const doc of db.savedDocuments || []) {
    if (!doc || doc.isDeleted || doc.id === excludeDocumentId) continue;
    if (normalizeTdsTitle(doc.title) === normalized) {
      return {
        source: 'Active TDS Library',
        existingId: doc.id,
        existingTitle: doc.title,
      };
    }
  }

  return null;
}

export function findTrashBinNameConflict(db, candidateTitle, excludeDocumentId) {
  const normalized = normalizeTdsTitle(candidateTitle);
  if (!normalized) return null;

  for (const doc of db.savedDocuments || []) {
    if (!doc || !doc.isDeleted || doc.id === excludeDocumentId) continue;
    if (normalizeTdsTitle(doc.title) === normalized) {
      return {
        source: 'Trash Bin',
        existingId: doc.id,
        existingTitle: doc.title,
      };
    }
  }

  return null;
}

export function prepareTdsDocumentForSave(db, document) {
  document = normalizeTdsDocumentMaterials(document);
  const requestedId = String(document?.id || '').trim();
  const existing = (db.savedDocuments || []).find((doc) => doc?.id === requestedId);
  const isPermanentTombstone = !existing
    && Object.prototype.hasOwnProperty.call(db.permanentlyDeletedIds || {}, requestedId);

  if (!existing?.isDeleted && !isPermanentTombstone) {
    return { ...document, id: requestedId };
  }

  const usedIds = new Set([
    ...(db.savedDocuments || []).map((doc) => doc?.id).filter(Boolean),
    ...Object.keys(db.permanentlyDeletedIds || {}),
  ]);
  let newId;
  do {
    newId = `tds-${Date.now()}-${crypto.randomBytes(8).toString('hex')}`;
  } while (usedIds.has(newId));

  const workbookSheets = Array.isArray(document.workbookSheets)
    ? document.workbookSheets.map((sheet) => {
        if (typeof sheet?.id !== 'string') return sheet;
        if (sheet.id === requestedId) return { ...sheet, id: newId };
        if (sheet.id.startsWith(`${requestedId}-`)) {
          return { ...sheet, id: `${newId}${sheet.id.slice(requestedId.length)}` };
        }
        return sheet;
      })
    : document.workbookSheets;

  return { ...document, id: newId, workbookSheets };
}

function readWorkspaceDb() {
  const filePath = getWorkspaceDbPath();
  const extBackupPath = getExternalBackupPath();
  let parsed = readJsonSafe(filePath);
  let recoveredFromBackup = false;

  if (!parsed) {
    const backupParsed = readJsonSafe(getWorkspaceBackupPath())
      || (extBackupPath ? readJsonSafe(extBackupPath) : null);
    if (backupParsed) {
      parsed = backupParsed;
      recoveredFromBackup = true;
    }
  }

  const base = parsed
    ? {
        ...EMPTY_WORKSPACE(),
        ...parsed,
        savedDocuments: deduplicateDocumentsById(parsed.savedDocuments || []),
        activeWorkbook: Array.isArray(parsed.activeWorkbook)
          ? parsed.activeWorkbook.map(normalizeTdsDocumentMaterials)
          : parsed.activeWorkbook ?? null,
        revisions: deduplicateRevisions(parsed.revisions || []),
        snapshots: Array.isArray(parsed.snapshots) ? parsed.snapshots : [],
        permanentlyDeletedIds:
          parsed.permanentlyDeletedIds && typeof parsed.permanentlyDeletedIds === 'object'
            ? parsed.permanentlyDeletedIds
            : {},
      }
    : EMPTY_WORKSPACE();

  // Merge snapshots from external backup mirror if local snapshots are missing
  if (base.snapshots.length === 0 && extBackupPath) {
    const extDb = readJsonSafe(extBackupPath);
    if (Array.isArray(extDb?.snapshots) && extDb.snapshots.length > 0) {
      base.snapshots = extDb.snapshots.slice(0, 100);
    }
  }

  // Verify against Immutable Library Vault (primary + external mirror): auto-recover any missing TDS not Admin-deleted
  const vault = readLibraryVault();
  const mergedDeletedIds = {
    ...vault.permanentlyDeletedIds,
    ...base.permanentlyDeletedIds,
  };
  base.permanentlyDeletedIds = mergedDeletedIds;

  const existingIds = new Set(base.savedDocuments.map((d) => d.id));
  const recoveredFromVault = [];

  for (const vaultDoc of Object.values(vault.protectedDocuments)) {
    if (!vaultDoc?.id) continue;
    if (mergedDeletedIds[vaultDoc.id]) continue;
    if (!existingIds.has(vaultDoc.id)) {
      recoveredFromVault.push(vaultDoc);
      existingIds.add(vaultDoc.id);
    }
  }

  if (recoveredFromVault.length > 0) {
    base.savedDocuments = deduplicateDocumentsById([...base.savedDocuments, ...recoveredFromVault]);
  }
  if (vault.revisions.length > base.revisions.length) {
    base.revisions = deduplicateRevisions([...base.revisions, ...vault.revisions]);
  }

  // Guarantee baseline automatic recovery point whenever saved TDS documents exist
  let baselineSnapshotCreated = false;
  if (base.savedDocuments.length > 0 && base.snapshots.length === 0) {
    createAutoSafetySnapshot(
      base,
      'system@protection-policy',
      'Automatic Baseline Recovery Point',
      `Protected baseline snapshot covering ${base.savedDocuments.length} saved TDS Library record(s)`,
    );
    baselineSnapshotCreated = true;
  }

  const extVaultPath = getExternalVaultPath();
  const needsInitSync = !fs.existsSync(filePath)
    || !fs.existsSync(getWorkspaceBackupPath())
    || !fs.existsSync(getLibraryVaultPath())
    || (extBackupPath && !fs.existsSync(extBackupPath))
    || (extVaultPath && !fs.existsSync(extVaultPath))
    || recoveredFromBackup
    || recoveredFromVault.length > 0
    || baselineSnapshotCreated;

  if (needsInitSync) {
    atomicWriteJson(filePath, base);
    atomicWriteJson(getWorkspaceBackupPath(), base);
    writeExternalSafe(extBackupPath, base);
    syncVaultWithDb(base, recoveredFromVault.length > 0 ? 'vault_auto_recovery' : 'protection_sync');
    if (recoveredFromBackup || recoveredFromVault.length > 0) {
      appendAuditLog({
        userEmail: 'system@protection-policy',
        userRole: 'SYSTEM',
        module: 'Backup',
        action: 'LIBRARY_AUTO_RECOVERED',
        details: `Verified and auto-recovered ${recoveredFromVault.length} TDS record(s) from persistent vault${recoveredFromBackup ? ' and backup image' : ''}`,
        severity: 'warning',
      });
    }
  }

  return base;
}

function writeWorkspaceDb(db, scope, actor, vaultEventLabel) {
  db.dataVersion = (Number(db.dataVersion) || 0) + 1;
  db.updatedAt = new Date().toISOString();
  db.savedDocuments = deduplicateDocumentsById(db.savedDocuments || []);
  if (Array.isArray(db.activeWorkbook)) {
    db.activeWorkbook = db.activeWorkbook.map(normalizeTdsDocumentMaterials);
  }
  db.revisions = deduplicateRevisions(db.revisions || []);
  if (!db.permanentlyDeletedIds || typeof db.permanentlyDeletedIds !== 'object') {
    db.permanentlyDeletedIds = {};
  }
  db.integrityChecksum = computeSha256({
    savedDocuments: db.savedDocuments,
    revisions: db.revisions,
    permanentlyDeletedIds: db.permanentlyDeletedIds,
  });

  atomicWriteJson(getWorkspaceDbPath(), db);
  atomicWriteJson(getWorkspaceBackupPath(), db);
  writeExternalSafe(getExternalBackupPath(), db);
  syncVaultWithDb(db, vaultEventLabel || `mutation:${scope}`);
  broadcastWorkspaceUpdate(scope, actor, db.dataVersion);
  return db;
}

export async function initializeWorkspaceProtection() {
  if (isFirestorePersistenceEnabled()) {
    const files = [
      ['workspace', getWorkspaceDbPath()],
      ['workspace-backup', getWorkspaceBackupPath()],
      ['library-vault', getLibraryVaultPath()],
    ];
    const existsInFirestore = await Promise.all(
      files.map(([recordName]) => hasPersistentRecord(recordName)),
    );
    await Promise.all(
      files.map(([recordName, filePath]) => hydratePersistentJsonFile(recordName, filePath)),
    );

    const db = await enqueueMutation(async () => readWorkspaceDb());
    files.forEach(([recordName, filePath], index) => {
      if (!existsInFirestore[index] && fs.existsSync(filePath)) {
        queuePersistentJson(recordName, fs.readFileSync(filePath, 'utf8'));
      }
    });
    await flushPersistentWrites();
    return db;
  }

  return enqueueMutation(async () => readWorkspaceDb());
}

function archiveRevisionInDb(db, document, action) {
  if (!document?.id) return;
  const revision = {
    id: `revision-${document.id}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
    documentId: document.id,
    timestamp: new Date().toISOString(),
    action,
    document: JSON.parse(JSON.stringify(document)),
  };
  db.revisions = [...(db.revisions || []), revision];
}

function createAutoSafetySnapshot(db, actorEmail, name, description) {
  const currentDocsChecksum = computeSha256(db.savedDocuments);
  const latestSnap = Array.isArray(db.snapshots) ? db.snapshots[0] : null;
  if (latestSnap?.checksum && latestSnap.checksum === currentDocsChecksum && name === 'Automatic Recovery Point') {
    return latestSnap;
  }
  const snap = {
    id: `snap-auto-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    name,
    description,
    timestamp: new Date().toISOString(),
    createdAt: new Date().toISOString(),
    createdBy: actorEmail || 'System Protection',
    isLocked: true,
    checksum: currentDocsChecksum,
    counts: {
      savedDocuments: db.savedDocuments.length,
      materials: Array.isArray(db.materials) ? db.materials.length : 0,
      bodyParts: Array.isArray(db.bodyParts) ? db.bodyParts.length : 0,
      processes: Array.isArray(db.processes) ? db.processes.length : 0,
      customers: Array.isArray(db.customers) ? db.customers.length : 0,
      users: 0,
    },
    data: {
      savedDocuments: JSON.parse(JSON.stringify(db.savedDocuments)),
      materials: db.materials || [],
      bodyParts: db.bodyParts || [],
      processes: db.processes || [],
      customers: db.customers || [],
      categories: db.categories || [],
      banners: db.banners || [],
      settings: db.settings || undefined,
    },
  };
  db.snapshots = [snap, ...(Array.isArray(db.snapshots) ? db.snapshots : [])].slice(0, 100);
  return snap;
}

function maybeCreateAutoMilestoneSnapshot(db, actorEmail, triggerLabel) {
  if (!Array.isArray(db.savedDocuments) || db.savedDocuments.length === 0) return;
  const latest = Array.isArray(db.snapshots) ? db.snapshots[0] : null;
  const latestTime = latest ? (Date.parse(latest.timestamp || '') || 0) : 0;
  const ageMs = Date.now() - latestTime;
  const latestChecksum = latest?.checksum || '';
  const currentChecksum = computeSha256(db.savedDocuments);
  if (!latest || (currentChecksum !== latestChecksum && ageMs >= 10 * 60 * 1000)) {
    createAutoSafetySnapshot(
      db,
      actorEmail,
      'Automatic Recovery Point',
      `Scheduled safety checkpoint after ${triggerLabel} (${db.savedDocuments.length} TDS record(s))`,
    );
  }
}

function mergeLibraryDocumentsNonDestructively(existingDocs, incomingDocs, db, actorLabel) {
  const byId = new Map();
  for (const doc of existingDocs) {
    if (doc?.id) byId.set(doc.id, doc);
  }
  const archivedIds = [];
  for (const inc of incomingDocs) {
    if (!inc?.id || !normalizeTdsTitle(inc.title)) continue;
    const prev = byId.get(inc.id);
    if (prev && JSON.stringify(prev) !== JSON.stringify(inc)) {
      archiveRevisionInDb(db, prev, `Archived before protected merge (${actorLabel})`);
      archivedIds.push(inc.id);
    }
    byId.set(inc.id, inc);
  }
  return {
    merged: deduplicateDocumentsById(Array.from(byId.values())),
    archivedIds,
  };
}

function filterBootstrapForUser(db, auth) {
  const canViewTds = hasServerModulePermission(auth, 'tds', 'view');
  const canViewLib = hasServerModulePermission(auth, 'library', 'view');
  const canViewTrash = hasServerModulePermission(auth, 'trash', 'view');
  const canViewDash = hasServerModulePermission(auth, 'dashboard', 'view');
  const canViewMaterials = hasServerModulePermission(auth, 'materials', 'view');
  const canViewBodyParts = hasServerModulePermission(auth, 'bodyParts', 'view');
  const canViewProcesses = hasServerModulePermission(auth, 'processes', 'view');

  const canSeeDocs = auth.isAdmin || canViewTds || canViewLib || canViewTrash || canViewDash;
  let visibleDocs = [];
  if (canSeeDocs) {
    visibleDocs = (db.savedDocuments || []).filter((doc) => {
      if (auth.isAdmin) return true;
      if (doc.isDeleted) return canViewTrash;
      return canViewLib || canViewTds || canViewDash;
    });
  }

  return {
    dataVersion: db.dataVersion,
    updatedAt: db.updatedAt,
    savedDocuments: visibleDocs,
    permanentlyDeletedIds: Object.keys(db.permanentlyDeletedIds || {}),
    revisions: (auth.isAdmin || canViewLib) ? (db.revisions || []) : [],
    snapshots: (auth.isAdmin || canViewLib) ? (db.snapshots || []) : [],
    activeWorkbook: (auth.isAdmin || canViewTds || canViewDash) ? db.activeWorkbook : null,
    materials: (auth.isAdmin || canViewMaterials || canViewTds || canViewDash) ? db.materials : null,
    bodyParts: (auth.isAdmin || canViewBodyParts || canViewTds || canViewDash) ? db.bodyParts : null,
    processes: (auth.isAdmin || canViewProcesses || canViewTds || canViewDash) ? db.processes : null,
    customers: (auth.isAdmin || canViewMaterials || canViewTds || canViewDash) ? db.customers : null,
    categories: (auth.isAdmin || canViewMaterials || canViewTds || canViewDash) ? db.categories : null,
    banners: db.banners,
    settings: db.settings,
  };
}

export function createWorkspaceApi() {
  return async (request, response, next) => {
    if (!request.url?.startsWith('/api/workspace/')) {
      next();
      return;
    }

    const route = new URL(request.url, 'http://localhost').pathname;

    try {
      if (request.method !== 'GET' && !isSameOrigin(request)) {
        return sendJson(response, 403, { error: 'Cross-origin requests are not allowed.' });
      }

      // Real-time Server-Sent Events stream (allows query token fallback for restricted iframe contexts)
      if (request.method === 'GET' && route === '/api/workspace/events') {
        const auth = authenticateSession(request, { allowQueryToken: true });
        if (!auth) {
          return sendJson(response, 401, { error: 'Authentication required for live sync stream.' });
        }

        response.statusCode = 200;
        response.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
        response.setHeader('Cache-Control', 'no-cache, no-transform');
        response.setHeader('Connection', 'keep-alive');
        response.setHeader('X-Accel-Buffering', 'no');
        if (typeof response.flushHeaders === 'function') response.flushHeaders();

        const db = readWorkspaceDb();
        const client = { res: response, userId: auth.user.id, role: auth.user.role };
        sseClients.add(client);

        response.write(
          `event: connected\ndata: ${JSON.stringify({ dataVersion: db.dataVersion, timestamp: new Date().toISOString() })}\n\n`,
        );

        const pingInterval = setInterval(() => {
          if (response.writableEnded || response.destroyed) {
            clearInterval(pingInterval);
            sseClients.delete(client);
            return;
          }
          try {
            response.write(': ping\n\n');
          } catch {
            clearInterval(pingInterval);
            sseClients.delete(client);
          }
        }, 25000);

        request.on('close', () => {
          clearInterval(pingInterval);
          sseClients.delete(client);
        });
        return;
      }

      const auth = authenticateSession(request);
      if (!auth) {
        return sendJson(response, 401, { error: 'Authentication required.' });
      }
      const actor = auth.user;

      // Bootstrap centralized shared workspace state
      if (request.method === 'GET' && route === '/api/workspace/bootstrap') {
        const db = readWorkspaceDb();
        return sendJson(response, 200, filterBootstrapForUser(db, auth));
      }

      // Backup & Vault Verification Endpoint
      if (request.method === 'GET' && route === '/api/workspace/protection/verify') {
        const db = readWorkspaceDb();
        const vault = readLibraryVault();
        const expectedChecksum = computeSha256({
          protectedDocuments: vault.protectedDocuments,
          revisions: vault.revisions,
          permanentlyDeletedIds: vault.permanentlyDeletedIds,
        });
        const backupExists = fs.existsSync(getWorkspaceBackupPath());
        const activeCount = db.savedDocuments.filter((d) => !d.isDeleted).length;
        const trashCount = db.savedDocuments.filter((d) => d.isDeleted).length;
        return sendJson(response, 200, {
          verified: vault.checksum ? vault.checksum === expectedChecksum : true,
          vaultChecksum: vault.checksum || expectedChecksum,
          backupFilePresent: backupExists,
          storeDir: getStoreDir(),
          activeLibraryCount: activeCount,
          trashCount,
          totalProtectedTdsCount: Object.keys(vault.protectedDocuments).length,
          revisionCount: db.revisions.length,
          snapshotCount: db.snapshots.length,
          restorePointCount: vault.restorePoints.length,
          lastUpdatedAt: db.updatedAt,
          policy: 'PERMANENT_LIBRARY_PROTECTION_ACTIVE',
        });
      }

      // Save or update single TDS record (enforces global uniqueness, 1 ID = 1 file, & overwrite Admin gate)
      if (request.method === 'POST' && route === '/api/workspace/tds/save') {
        const canSave = hasServerModulePermission(auth, 'tds', 'create')
          || hasServerModulePermission(auth, 'tds', 'edit')
          || hasServerModulePermission(auth, 'library', 'create')
          || hasServerModulePermission(auth, 'library', 'edit');
        if (!canSave) {
          return sendJson(response, 403, { error: 'Permission Denied: You cannot save TDS records.' });
        }

        const body = await readJsonBody(request, MAX_WORKSPACE_BODY_BYTES);
        const docObj = body?.document;
        if (!docObj || typeof docObj.id !== 'string' || !docObj.id.trim()) {
          return sendJson(response, 400, { error: 'Cannot save a TDS record without a unique record ID.' });
        }

        const result = await enqueueMutation(async () => {
          const db = readWorkspaceDb();
          const trimmedTitle = String(docObj.title || '').trim();
          if (!trimmedTitle) {
            return { status: 400, body: { error: 'TDS / File Name is mandatory and cannot be empty.' } };
          }

          const documentToSave = prepareTdsDocumentForSave(db, docObj);
          const conflict = findGlobalTdsNameConflict(db, trimmedTitle, documentToSave.id);
          if (conflict) {
            return {
              status: 409,
              body: {
                error: `Duplicate TDS / File Name "${trimmedTitle}" already exists in ${conflict.source}. Please choose a unique TDS / File Name.`,
                conflict,
              },
            };
          }

          const trashConflict = findTrashBinNameConflict(db, trimmedTitle, documentToSave.id);
          const trashWarning = trashConflict ? 'A file with this name exists in Trash Bin.' : undefined;

          const existingIdx = db.savedDocuments.findIndex((d) => d.id === documentToSave.id);
          const now = new Date().toISOString();
          let approvedByLabel = actor.username || actor.email;

          if (existingIdx >= 0) {
            const existing = db.savedDocuments[existingIdx];
            if (!auth.isAdmin) {
              const adminApprover = verifyAnyAdminCredentials(
                auth.store,
                body?.adminPassword,
                body?.adminUsername,
              );
              if (!adminApprover) {
                appendAuditLog({
                  userEmail: actor.email || actor.username,
                  userRole: actor.role.toUpperCase(),
                  module: 'TDS',
                  action: 'TDS_OVERWRITE_BLOCKED',
                  details: `Blocked overwrite of saved Library TDS "${existing.title}" (${existing.id}) pending Administrator approval`,
                  severity: 'warning',
                });
                return {
                  status: 403,
                  body: {
                    requiresAdminApproval: true,
                    error: `Administrator approval required: "${existing.title}" is already saved in the TDS Library and cannot be overwritten without Administrator approval (or save as a new unique copy).`,
                  },
                };
              }
              approvedByLabel = `${actor.username || actor.email} (Approved by Admin: ${adminApprover.username || adminApprover.email})`;
            }

            archiveRevisionInDb(db, existing, 'Before saved record update');
          }

          const existingAudit = existingIdx >= 0 ? (db.savedDocuments[existingIdx].auditLog || []) : [];
          const preservedCreatedAt = existingIdx >= 0
            ? (db.savedDocuments[existingIdx].createdAt || documentToSave.createdAt || now)
            : (documentToSave.createdAt || now);
          const actionType = existingIdx >= 0 ? 'Updated TDS Record' : 'Created TDS Record';
          const updatedDoc = {
            ...documentToSave,
            title: trimmedTitle,
            isDeleted: false,
            lastModified: now,
            createdAt: preservedCreatedAt,
            updatedBy: actor.email || actor.username,
            auditLog: [
              { timestamp: now, action: actionType, details: `Title: ${trimmedTitle} (By ${approvedByLabel})` },
              ...existingAudit,
            ],
          };

          db.savedDocuments = deduplicateDocumentsById([...db.savedDocuments, updatedDoc]);
          maybeCreateAutoMilestoneSnapshot(db, actor.email || actor.username, `saving "${trimmedTitle}"`);
          writeWorkspaceDb(db, 'savedDocuments', actor, existingIdx >= 0 ? 'tds_updated' : 'tds_created');

          appendAuditLog({
            userEmail: actor.email || actor.username,
            userRole: actor.role.toUpperCase(),
            module: 'TDS',
            action: existingIdx >= 0 ? 'TDS_UPDATED' : 'TDS_CREATED',
            details: `${existingIdx >= 0 ? 'Updated' : 'Created'} TDS "${trimmedTitle}" (ID: ${updatedDoc.id}) by ${approvedByLabel}`,
            severity: 'info',
          });

          return {
            status: 200,
            body: {
              document: updatedDoc,
              savedDocuments: filterBootstrapForUser(db, auth).savedDocuments,
              snapshots: (auth.isAdmin || hasServerModulePermission(auth, 'library', 'view')) ? db.snapshots : undefined,
              dataVersion: db.dataVersion,
              ...(trashWarning ? { trashWarning } : {}),
            },
          };
        });

        return sendJson(response, result.status, result.body);
      }

      // Bulk import approved TDS documents (never overwrites any existing Library/Trash/Backup record)
      if (request.method === 'POST' && route === '/api/workspace/tds/bulk-import') {
        const canImport = hasServerModulePermission(auth, 'tds', 'create')
          || hasServerModulePermission(auth, 'library', 'create');
        if (!canImport) {
          return sendJson(response, 403, { error: 'Permission Denied: You do not have permission to import TDS documents.' });
        }

        const body = await readJsonBody(request, MAX_WORKSPACE_BODY_BYTES);
        const incomingDocs = Array.isArray(body?.documents) ? body.documents : [];
        if (incomingDocs.length === 0) {
          return sendJson(response, 400, { error: 'No approved TDS documents were provided for import.' });
        }

        const result = await enqueueMutation(async () => {
          const db = readWorkspaceDb();
          const now = new Date().toISOString();
          const seenBatchIds = new Set();
          const seenBatchTitles = new Set();
          const existingIds = new Set((db.savedDocuments || []).map((d) => d.id));
          const errors = [];
          const preparedDocs = [];
          let hasTrashConflict = false;

          for (let i = 0; i < incomingDocs.length; i += 1) {
            const rawDoc = incomingDocs[i];
            const id = typeof rawDoc?.id === 'string' && rawDoc.id.trim()
              ? rawDoc.id.trim()
              : `tds-${Date.now()}-${crypto.randomBytes(4).toString('hex')}-${i}`;
            const trimmedTitle = String(rawDoc?.title || '').trim();
            const normTitle = normalizeTdsTitle(trimmedTitle);

            if (!trimmedTitle) {
              errors.push({ index: i, id, title: '', reason: 'TDS / File Name is required.' });
              continue;
            }
            if (existingIds.has(id) || db.permanentlyDeletedIds?.[id]) {
              errors.push({ index: i, id, title: trimmedTitle, reason: `Record ID "${id}" already exists in Library protection vault. Import cannot overwrite existing records.` });
              continue;
            }
            if (seenBatchIds.has(id)) {
              errors.push({ index: i, id, title: trimmedTitle, reason: 'Duplicate record ID inside import batch.' });
              continue;
            }
            if (seenBatchTitles.has(normTitle)) {
              errors.push({ index: i, id, title: trimmedTitle, reason: `Duplicate TDS / File Name "${trimmedTitle}" within the import batch.` });
              continue;
            }
            const globalConflict = findGlobalTdsNameConflict(db, trimmedTitle, id);
            if (globalConflict) {
              errors.push({
                index: i,
                id,
                title: trimmedTitle,
                reason: `TDS / File Name "${trimmedTitle}" already exists in ${globalConflict.source}.`,
              });
              continue;
            }
            if (findTrashBinNameConflict(db, trimmedTitle, id)) {
              hasTrashConflict = true;
            }

            seenBatchIds.add(id);
            seenBatchTitles.add(normTitle);

            const { workbookSheets: rawWorkbookSheets, ...cleanSheetCopy } = {
              ...rawDoc,
              id,
              title: trimmedTitle,
            };

            const normalizedWorkbookSheets = Array.isArray(rawWorkbookSheets) && rawWorkbookSheets.length > 0
              ? rawWorkbookSheets.map((subSheet, sheetIdx) => {
                  const { workbookSheets: _nested, ...subCopy } = subSheet || {};
                  const subId = sheetIdx === 0
                    ? id
                    : (typeof subCopy.id === 'string' && subCopy.id.trim() && subCopy.id !== id
                      ? subCopy.id.trim()
                      : `${id}-sheet-${sheetIdx + 1}`);
                  return {
                    ...subCopy,
                    id: subId,
                    title: subCopy.title || trimmedTitle,
                    sheetName: subCopy.sheetName || `Sheet ${sheetIdx + 1}`,
                  };
                })
              : [{
                  ...cleanSheetCopy,
                  sheetName: cleanSheetCopy.sheetName || trimmedTitle,
                }];

            const sheetCount = normalizedWorkbookSheets.length;
            preparedDocs.push({
              ...cleanSheetCopy,
              sheetName: cleanSheetCopy.sheetName || normalizedWorkbookSheets[0]?.sheetName || trimmedTitle,
              isDeleted: false,
              createdAt: rawDoc.createdAt || now,
              lastModified: now,
              createdBy: actor.email || actor.username,
              workbookSheets: normalizedWorkbookSheets,
              auditLog: [
                {
                  timestamp: now,
                  action: 'AI Excel Bulk Import',
                  details: `Approved & imported consolidated TDS "${trimmedTitle}" (${sheetCount} sheet${sheetCount === 1 ? '' : 's'}) by ${actor.username || actor.email}`,
                },
                ...(Array.isArray(rawDoc.auditLog) ? rawDoc.auditLog : []),
              ],
            });
          }

          if (errors.length > 0) {
            return {
              status: 409,
              body: {
                error: `${errors.length} record(s) failed validation or duplicate/overwrite protection checks.`,
                validationErrors: errors,
              },
            };
          }

          createAutoSafetySnapshot(
            db,
            actor.email || actor.username,
            `Pre-Bulk Import Checkpoint (${preparedDocs.length} TDS)`,
            `Automatic restore point captured before bulk importing ${preparedDocs.length} TDS record(s)`,
          );
          db.savedDocuments = deduplicateDocumentsById([...db.savedDocuments, ...preparedDocs]);
          writeWorkspaceDb(db, 'savedDocuments', actor, 'tds_bulk_import');

          appendAuditLog({
            userEmail: actor.email || actor.username,
            userRole: actor.role.toUpperCase(),
            module: 'TDS',
            action: 'AI_EXCEL_BULK_IMPORT',
            details: `Bulk imported ${preparedDocs.length} TDS record(s) into Library after review & approval`,
            severity: 'info',
          });

          return {
            status: 201,
            body: {
              importedCount: preparedDocs.length,
              importedDocuments: preparedDocs,
              savedDocuments: filterBootstrapForUser(db, auth).savedDocuments,
              dataVersion: db.dataVersion,
              ...(hasTrashConflict ? { trashWarning: 'A file with this name exists in Trash Bin.' } : {}),
            },
          };
        });

        return sendJson(response, result.status, result.body);
      }

      // Non-destructive cross-device / cross-URL / post-redeploy reconciliation endpoint
      // Preserves original IDs, isDeleted state, attachments, timestamps, revisions, and tombstones
      if (request.method === 'POST' && route === '/api/workspace/tds/reconcile') {
        const canReconcile = auth.isAdmin
          || hasServerModulePermission(auth, 'tds', 'view')
          || hasServerModulePermission(auth, 'library', 'view');
        if (!canReconcile) {
          return sendJson(response, 403, { error: 'Permission Denied: Cannot reconcile Library records.' });
        }

        const body = await readJsonBody(request, MAX_WORKSPACE_BODY_BYTES);
        const incomingDocs = Array.isArray(body?.documents) ? body.documents : [];
        const incomingRevs = Array.isArray(body?.revisions) ? body.revisions : [];

        const result = await enqueueMutation(async () => {
          const db = readWorkspaceDb();
          const existingIds = new Set((db.savedDocuments || []).map((d) => d.id));
          const additions = [];

          for (const rawDoc of incomingDocs) {
            if (!rawDoc || typeof rawDoc.id !== 'string' || !rawDoc.id.trim()) continue;
            if (db.permanentlyDeletedIds?.[rawDoc.id]) continue;
            if (existingIds.has(rawDoc.id)) continue;

            let candidateTitle = String(rawDoc.title || '').trim() || `Recovered TDS ${rawDoc.id}`;
            if (findGlobalTdsNameConflict(db, candidateTitle, rawDoc.id)) {
              let counter = 1;
              const base = candidateTitle.replace(/\s*\(Recovered Copy(?:\s+\d+)?\)\s*$/i, '').trim() || 'TDS';
              while (counter < 1000) {
                const tryTitle = counter === 1 ? `${base} (Recovered Copy)` : `${base} (Recovered Copy ${counter})`;
                if (!findGlobalTdsNameConflict(db, tryTitle, rawDoc.id)) {
                  candidateTitle = tryTitle;
                  break;
                }
                counter += 1;
              }
            }

            existingIds.add(rawDoc.id);
            const restoredDoc = {
              ...rawDoc,
              title: candidateTitle,
            };
            additions.push(restoredDoc);
            db.savedDocuments = deduplicateDocumentsById([...db.savedDocuments, restoredDoc]);
          }

          const prevRevCount = db.revisions.length;
          if (incomingRevs.length > 0) {
            db.revisions = deduplicateRevisions([...db.revisions, ...incomingRevs]);
          }

          if (additions.length > 0 || db.revisions.length > prevRevCount) {
            createAutoSafetySnapshot(
              db,
              actor.email || actor.username,
              `Cross-Storage Recovery Sync (${additions.length} TDS)`,
              `Additive non-destructive sync recovered ${additions.length} Library record(s) from persistent cloud/browser mirror`,
            );
            writeWorkspaceDb(db, 'savedDocuments', actor, 'tds_reconcile');
            appendAuditLog({
              userEmail: actor.email || actor.username,
              userRole: actor.role.toUpperCase(),
              module: 'Backup',
              action: 'LIBRARY_CROSS_STORAGE_SYNC',
              details: `Reconciled ${additions.length} missing Library TDS record(s) and ${db.revisions.length - prevRevCount} version revision(s)`,
              severity: 'info',
            });
          }

          return {
            status: 200,
            body: {
              reconciledCount: additions.length,
              savedDocuments: filterBootstrapForUser(db, auth).savedDocuments,
              revisions: (auth.isAdmin || hasServerModulePermission(auth, 'library', 'view')) ? db.revisions : [],
              permanentlyDeletedIds: Object.keys(db.permanentlyDeletedIds || {}),
              dataVersion: db.dataVersion,
            },
          };
        });

        return sendJson(response, result.status, result.body);
      }

      // Soft delete TDS record (always preserves all versions, attachments, files, and metadata)
      const softDeleteMatch = route.match(/^\/api\/workspace\/tds\/([^/]+)\/soft-delete$/);
      if (request.method === 'POST' && softDeleteMatch) {
        if (!hasServerModulePermission(auth, 'library', 'delete') && !hasServerModulePermission(auth, 'tds', 'delete')) {
          return sendJson(response, 403, { error: 'Permission Denied: You do not have delete permission.' });
        }
        const docId = decodeURIComponent(softDeleteMatch[1]);
        const result = await enqueueMutation(async () => {
          const db = readWorkspaceDb();
          const idx = db.savedDocuments.findIndex((d) => d.id === docId);
          if (idx === -1) return { status: 404, body: { error: 'TDS record not found.' } };

          const target = db.savedDocuments[idx];
          archiveRevisionInDb(db, target, 'Before moving record to Trash');
          const now = new Date().toISOString();
          const updated = {
            ...target,
            isDeleted: true,
            deletedAt: now,
            deletedBy: actor.email || actor.username,
            lastModified: now,
            auditLog: [
              { timestamp: now, action: 'Moved to Trash', details: `Soft deleted to Recovery Center/Trash by ${actor.username || actor.email}` },
              ...(target.auditLog || []),
            ],
          };
          db.savedDocuments[idx] = updated;
          writeWorkspaceDb(db, 'savedDocuments', actor, 'tds_soft_delete');

          appendAuditLog({
            userEmail: actor.email || actor.username,
            userRole: actor.role.toUpperCase(),
            module: 'TDS',
            action: 'SOFT_DELETE',
            details: `Soft deleted TDS "${target.title}" (${docId}) to Trash with full attachments & versions preserved`,
            severity: 'warning',
          });

          return {
            status: 200,
            body: { savedDocuments: filterBootstrapForUser(db, auth).savedDocuments, dataVersion: db.dataVersion },
          };
        });
        return sendJson(response, result.status, result.body);
      }

      // Restore TDS record from Trash (preserve exact original ID, attachments & metadata, zero duplicates)
      const restoreMatch = route.match(/^\/api\/workspace\/tds\/([^/]+)\/restore$/);
      if (request.method === 'POST' && restoreMatch) {
        if (!hasServerModulePermission(auth, 'trash', 'edit') && !hasServerModulePermission(auth, 'library', 'edit')) {
          return sendJson(response, 403, { error: 'Permission Denied: You do not have permission to restore records.' });
        }
        const docId = decodeURIComponent(restoreMatch[1]);
        const result = await enqueueMutation(async () => {
          const db = readWorkspaceDb();
          const idx = db.savedDocuments.findIndex((d) => d.id === docId);
          if (idx === -1) return { status: 404, body: { error: 'TDS record not found.' } };

          const target = db.savedDocuments[idx];
          const conflict = findGlobalTdsNameConflict(db, target.title, docId);
          if (conflict) {
            return {
              status: 409,
              body: {
                error: `Cannot restore "${target.title}" because another record in ${conflict.source} uses this TDS name.`,
                conflict,
              },
            };
          }

          archiveRevisionInDb(db, target, 'Before restoring record from Trash');
          const now = new Date().toISOString();
          const updated = {
            ...target,
            isDeleted: false,
            restoredAt: now,
            restoredBy: actor.email || actor.username,
            lastModified: now,
            auditLog: [
              { timestamp: now, action: 'Restored from Trash', details: `Exact original record restored by ${actor.username || actor.email}` },
              ...(target.auditLog || []),
            ],
          };
          db.savedDocuments[idx] = updated;
          writeWorkspaceDb(db, 'savedDocuments', actor, 'tds_restore');

          appendAuditLog({
            userEmail: actor.email || actor.username,
            userRole: actor.role.toUpperCase(),
            module: 'TDS',
            action: 'RESTORE',
            details: `Restored exact TDS "${target.title}" (${docId}) from Trash`,
            severity: 'info',
          });

          return {
            status: 200,
            body: { savedDocuments: filterBootstrapForUser(db, auth).savedDocuments, dataVersion: db.dataVersion },
          };
        });
        return sendJson(response, result.status, result.body);
      }

      // Permanent Delete TDS record (Strictly Admin-only + live Admin password verification + Trash-first enforcement)
      const permDeleteMatch = route.match(/^\/api\/workspace\/tds\/([^/]+)$/);
      if (request.method === 'DELETE' && permDeleteMatch) {
        if (!auth.isAdmin) {
          return sendJson(response, 403, { error: 'Access Denied: Permanent deletion is restricted to Administrators only.' });
        }

        const headerPassword = typeof request.headers['x-admin-approval-password'] === 'string'
          ? request.headers['x-admin-approval-password']
          : '';
        let bodyPassword = '';
        try {
          const parsedBody = await readJsonBody(request, MAX_BODY_FALLBACK_BYTES);
          if (typeof parsedBody?.adminPassword === 'string') {
            bodyPassword = parsedBody.adminPassword;
          }
        } catch {
          bodyPassword = '';
        }
        const suppliedPassword = bodyPassword || headerPassword;

        if (!verifyAdminPassword(auth, suppliedPassword)) {
          appendAuditLog({
            userEmail: actor.email || actor.username,
            userRole: 'ADMIN',
            module: 'TDS',
            action: 'PERMANENT_DELETE_DENIED',
            details: `Blocked permanent deletion attempt for record "${decodeURIComponent(permDeleteMatch[1])}" due to missing or invalid Administrator password approval`,
            severity: 'danger',
          });
          return sendJson(response, 401, {
            requiresAdminApproval: true,
            error: 'Explicit Administrator password verification is required before permanently deleting any Library TDS record.',
          });
        }

        const docId = decodeURIComponent(permDeleteMatch[1]);
        const result = await enqueueMutation(async () => {
          const db = readWorkspaceDb();
          const target = db.savedDocuments.find((d) => d.id === docId);
          if (!target) {
            return { status: 404, body: { error: 'TDS record not found.' } };
          }
          if (!target.isDeleted) {
            return {
              status: 409,
              body: {
                error: 'Policy Enforcement: Active Library TDS records cannot be permanently deleted directly. Perform a Soft Delete to move the record to Trash / Recovery Center first.',
              },
            };
          }

          createAutoSafetySnapshot(
            db,
            actor.email || actor.username,
            `Pre-Delete Checkpoint (${target.title})`,
            `Automatic restore point captured before Admin-approved permanent deletion of "${target.title}"`,
          );
          archiveRevisionInDb(db, target, 'Before permanent deletion (Admin approved)');
          const now = new Date().toISOString();
          db.permanentlyDeletedIds = {
            ...(db.permanentlyDeletedIds || {}),
            [docId]: {
              id: docId,
              title: target.title,
              deletedAt: now,
              deletedBy: actor.email || actor.username,
            },
          };
          db.savedDocuments = db.savedDocuments.filter((d) => d.id !== docId);
          writeWorkspaceDb(db, 'savedDocuments', actor, 'tds_admin_permanent_delete');

          appendAuditLog({
            userEmail: actor.email || actor.username,
            userRole: 'ADMIN',
            module: 'TDS',
            action: 'PERMANENT_DELETE',
            details: `Admin approved & verified permanent deletion of TDS "${target.title}" (${docId}); safety checkpoint archived`,
            severity: 'danger',
          });

          return {
            status: 200,
            body: {
              savedDocuments: filterBootstrapForUser(db, auth).savedDocuments,
              permanentlyDeletedIds: Object.keys(db.permanentlyDeletedIds || {}),
              dataVersion: db.dataVersion,
            },
          };
        });
        return sendJson(response, result.status, result.body);
      }

      // Restore version history revision (exact same documentId, zero duplicates)
      const revRestoreMatch = route.match(/^\/api\/workspace\/revisions\/([^/]+)\/restore$/);
      if (request.method === 'POST' && revRestoreMatch) {
        const canRecover = auth.isAdmin
          || hasServerModulePermission(auth, 'library', 'edit')
          || hasServerModulePermission(auth, 'library', 'approve');
        if (!canRecover) {
          return sendJson(response, 403, { error: 'Permission Denied: You cannot recover archived TDS versions.' });
        }
        const revisionId = decodeURIComponent(revRestoreMatch[1]);
        const result = await enqueueMutation(async () => {
          const db = readWorkspaceDb();
          const revision = (db.revisions || []).find((r) => r.id === revisionId);
          if (!revision || !revision.document) {
            return { status: 404, body: { error: 'The selected TDS recovery version could not be found.' } };
          }

          const targetId = revision.documentId || revision.document.id;
          const conflict = findGlobalTdsNameConflict(db, revision.document.title, targetId);
          if (conflict) {
            return {
              status: 409,
              body: {
                error: `Cannot recover version "${revision.document.title}" because another record in ${conflict.source} uses this TDS name.`,
                conflict,
              },
            };
          }

          const currentDoc = db.savedDocuments.find((d) => d.id === targetId);
          if (currentDoc) {
            archiveRevisionInDb(db, currentDoc, 'Before restoring an older version');
          }

          // Clear tombstone if an Admin explicitly recovers an archived permanently deleted version
          if (db.permanentlyDeletedIds?.[targetId]) {
            if (!auth.isAdmin) {
              return { status: 403, body: { error: 'Only Administrators can recover an Admin-purged record version.' } };
            }
            const nextTombstones = { ...db.permanentlyDeletedIds };
            delete nextTombstones[targetId];
            db.permanentlyDeletedIds = nextTombstones;
          }

          const now = new Date().toISOString();
          const recoveredDoc = {
            ...revision.document,
            id: targetId,
            isDeleted: false,
            lastModified: now,
            auditLog: [
              { timestamp: now, action: 'Recovered TDS Version', details: `Exact record recovered from version ${revision.timestamp}` },
              ...(revision.document.auditLog || []),
            ],
          };

          db.savedDocuments = deduplicateDocumentsById([...db.savedDocuments, recoveredDoc]);
          writeWorkspaceDb(db, 'savedDocuments', actor, 'revision_restore');

          appendAuditLog({
            userEmail: actor.email || actor.username,
            userRole: actor.role.toUpperCase(),
            module: 'TDS',
            action: 'RECOVER_VERSION',
            details: `Recovered TDS "${recoveredDoc.title}" (${targetId}) from version ${revision.timestamp}`,
            severity: 'info',
          });

          return {
            status: 200,
            body: {
              savedDocuments: filterBootstrapForUser(db, auth).savedDocuments,
              revisions: db.revisions,
              dataVersion: db.dataVersion,
            },
          };
        });
        return sendJson(response, result.status, result.body);
      }

      // Import TDS JSON backup (additive, preserve exact IDs, never drops existing Library TDS records)
      if (request.method === 'POST' && route === '/api/workspace/backups/import') {
        const canImport = auth.isAdmin
          || hasServerModulePermission(auth, 'library', 'create')
          || hasServerModulePermission(auth, 'library', 'edit');
        if (!canImport) {
          return sendJson(response, 403, { error: 'Permission Denied: You do not have permission to import backups.' });
        }

        const body = await readJsonBody(request, MAX_WORKSPACE_BODY_BYTES);
        const backupDocs = Array.isArray(body?.savedDocuments) ? body.savedDocuments : null;
        const backupRevs = Array.isArray(body?.history) ? body.history : null;
        if (!backupDocs || !backupRevs) {
          return sendJson(response, 400, { error: 'Invalid TDS backup payload.' });
        }

        const result = await enqueueMutation(async () => {
          const db = readWorkspaceDb();
          const historyById = new Map();
          [...(db.revisions || []), ...backupRevs].forEach((rev) => {
            if (rev?.id && rev.document && rev.document.id === rev.documentId && !historyById.has(rev.id)) {
              historyById.set(rev.id, rev);
            }
          });

          const tempDb = {
            ...db,
            savedDocuments: [...db.savedDocuments],
            revisions: Array.from(historyById.values()),
          };

          for (const importedDoc of backupDocs) {
            if (!importedDoc || typeof importedDoc.id !== 'string' || !importedDoc.id) {
              return { status: 400, body: { error: 'Backup contains a TDS record without a valid ID.' } };
            }
            const conflict = findGlobalTdsNameConflict(tempDb, importedDoc.title, importedDoc.id);
            if (conflict) {
              return {
                status: 409,
                body: {
                  error: `Backup record "${importedDoc.title}" conflicts with an existing TDS in ${conflict.source}. Rename the conflicting TDS before importing.`,
                  conflict,
                },
              };
            }
            const existing = db.savedDocuments.find((d) => d.id === importedDoc.id);
            if (existing) {
              if (!auth.isAdmin && JSON.stringify(existing) !== JSON.stringify(importedDoc)) {
                return {
                  status: 403,
                  body: {
                    error: `Backup record "${existing.title}" already exists in Library and cannot be overwritten without Administrator approval.`,
                  },
                };
              }
              archiveRevisionInDb(db, existing, 'Before importing a TDS backup');
            }
          }

          createAutoSafetySnapshot(
            db,
            actor.email || actor.username,
            `Pre-Import Safety Checkpoint`,
            `Automatic restore point captured prior to importing ${backupDocs.length} backup TDS record(s)`,
          );
          db.revisions = deduplicateRevisions(Array.from(historyById.values()));
          // Non-destructive merge: existing records NOT in the backup file are always kept
          const { merged } = mergeLibraryDocumentsNonDestructively(
            db.savedDocuments,
            backupDocs,
            db,
            actor.username || actor.email,
          );
          db.savedDocuments = merged;
          writeWorkspaceDb(db, 'backups', actor, 'backup_import');

          return {
            status: 200,
            body: {
              savedDocuments: filterBootstrapForUser(db, auth).savedDocuments,
              revisions: db.revisions,
              dataVersion: db.dataVersion,
            },
          };
        });

        return sendJson(response, result.status, result.body);
      }

      // Sync shared workspace collections (Materials, Body Parts, Processes, Customers, Categories, Banners, Settings, Snapshots, ActiveWorkbook, Protected savedDocuments)
      const collectionMatch = route.match(/^\/api\/workspace\/collection\/([^/]+)$/);
      if (request.method === 'PUT' && collectionMatch) {
        const name = decodeURIComponent(collectionMatch[1]);
        const allowedCollections = new Set([
          'materials',
          'bodyParts',
          'processes',
          'customers',
          'categories',
          'banners',
          'settings',
          'activeWorkbook',
          'snapshots',
          'savedDocuments',
        ]);
        if (!allowedCollections.has(name)) {
          return sendJson(response, 404, { error: `Unknown workspace collection "${name}".` });
        }

        const checkCollectionAccess = () => {
          if (auth.isAdmin) return true;
          if (name === 'materials') {
            return hasServerModulePermission(auth, 'materials', 'create')
              || hasServerModulePermission(auth, 'materials', 'edit')
              || hasServerModulePermission(auth, 'materials', 'delete');
          }
          if (name === 'bodyParts') {
            return hasServerModulePermission(auth, 'bodyParts', 'create')
              || hasServerModulePermission(auth, 'bodyParts', 'edit')
              || hasServerModulePermission(auth, 'bodyParts', 'delete');
          }
          if (name === 'processes') {
            return hasServerModulePermission(auth, 'processes', 'create')
              || hasServerModulePermission(auth, 'processes', 'edit')
              || hasServerModulePermission(auth, 'processes', 'delete');
          }
          if (name === 'customers' || name === 'categories') {
            return hasServerModulePermission(auth, 'materials', 'edit')
              || hasServerModulePermission(auth, 'tds', 'edit');
          }
          if (name === 'activeWorkbook') {
            return hasServerModulePermission(auth, 'tds', 'create')
              || hasServerModulePermission(auth, 'tds', 'edit')
              || hasServerModulePermission(auth, 'tds', 'delete');
          }
          if (name === 'snapshots') {
            return hasServerModulePermission(auth, 'library', 'create');
          }
          return false; // banners, settings, savedDocuments strictly Admin-only
        };

        if (!checkCollectionAccess()) {
          return sendJson(response, 403, { error: `Permission Denied: You are not authorized to update "${name}".` });
        }

        const body = await readJsonBody(request, MAX_WORKSPACE_BODY_BYTES);
        const value = body?.value;
        if (value === undefined) {
          return sendJson(response, 400, { error: 'Missing collection value payload.' });
        }

        if (name === 'savedDocuments') {
          const headerPassword = typeof request.headers['x-admin-approval-password'] === 'string'
            ? request.headers['x-admin-approval-password']
            : '';
          const adminPassword = typeof body?.adminPassword === 'string' ? body.adminPassword : headerPassword;
          if (!auth.isAdmin || !verifyAdminPassword(auth, adminPassword)) {
            appendAuditLog({
              userEmail: actor.email || actor.username,
              userRole: actor.role.toUpperCase(),
              module: 'Backup',
              action: 'COLLECTION_OVERWRITE_BLOCKED',
              details: 'Blocked bulk replacement/restore of TDS Library without Administrator password approval',
              severity: 'danger',
            });
            return sendJson(response, 401, {
              requiresAdminApproval: true,
              error: 'Bulk Library update or restore requires explicit Administrator password approval.',
            });
          }
        }

        const result = await enqueueMutation(async () => {
          const db = readWorkspaceDb();

          if (name === 'snapshots') {
            const incomingSnaps = Array.isArray(value) ? value : [];
            const prevSnaps = Array.isArray(db.snapshots) ? db.snapshots : [];
            const prevIds = new Set(prevSnaps.map((s) => s.id));
            const deletedAny = prevSnaps.some((s) => !incomingSnaps.some((inc) => inc.id === s.id));
            if (deletedAny && !auth.isAdmin) {
              return { status: 403, body: { error: 'Only Administrators can delete protected backup snapshots.' } };
            }
            const modifiedExisting = incomingSnaps.some((inc) => prevIds.has(inc.id)
              && JSON.stringify(inc) !== JSON.stringify(prevSnaps.find((p) => p.id === inc.id)));
            if (modifiedExisting && !auth.isAdmin) {
              return { status: 403, body: { error: 'Only Administrators can modify existing backup snapshots.' } };
            }
            db.snapshots = incomingSnaps.slice(0, 100);
          } else if (name === 'savedDocuments') {
            // Protected Non-Destructive Restore Merge: archive prior versions & snapshot before merging
            createAutoSafetySnapshot(
              db,
              actor.email || actor.username,
              'Pre-Restore Automatic Checkpoint',
              'Captured automatically prior to Admin-approved backup/library merge',
            );
            const docs = deduplicateDocumentsById(Array.isArray(value) ? value : []);
            const seenNames = new Set();
            const dedupedIncoming = [];
            for (const d of docs) {
              const norm = normalizeTdsTitle(d.title);
              if (!norm || seenNames.has(norm)) continue;
              seenNames.add(norm);
              dedupedIncoming.push(d);
            }
            // Never drop existing records missing from incoming snapshot
            const { merged } = mergeLibraryDocumentsNonDestructively(
              db.savedDocuments,
              dedupedIncoming,
              db,
              `Admin Restore (${actor.username || actor.email})`,
            );
            db.savedDocuments = merged;
          } else {
            db[name] = value;
          }

          writeWorkspaceDb(db, name, actor, `collection:${name}`);
          return {
            status: 200,
            body: {
              ok: true,
              savedDocuments: name === 'savedDocuments' ? filterBootstrapForUser(db, auth).savedDocuments : undefined,
              dataVersion: db.dataVersion,
              updatedAt: db.updatedAt,
            },
          };
        });

        return sendJson(response, result.status, result.body);
      }

      return sendJson(response, 404, { error: 'Workspace API endpoint not found.' });
    } catch (error) {
      console.error('Workspace API error:', error);
      if (response.headersSent || response.destroyed) return;
      return sendJson(response, error.statusCode || 500, {
        error: error.statusCode ? error.message : 'Workspace service failed.',
      });
    }
  };
}
