import { db, auth } from '../lib/firebase';
import { doc, setDoc, collection, getDocs, deleteDoc, getDoc, query, where } from 'firebase/firestore';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  }
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid || null,
      email: auth?.currentUser?.email || null,
      emailVerified: auth?.currentUser?.emailVerified || null,
      isAnonymous: auth?.currentUser?.isAnonymous || null,
      tenantId: auth?.currentUser?.tenantId || null,
      providerInfo: auth?.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error Details: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

import { 
  TdsDocument, 
  MaterialItem, 
  BodyPartItem, 
  ProcessItem, 
  AppSettings, 
  ParsedSheetData,
  CustomerItem,
  CategoryItem,
  BannerNotice,
  AuditLogEntry,
  AppUser,
  SecurityPolicy,
  SystemSnapshot,
  TdsDocumentRevision,
} from '../types';
import {
  bulkImportServerTdsDocuments,
  importServerTdsBackup,
  permanentDeleteServerTdsDocument,
  reconcileServerTdsDocuments,
  restoreServerTdsDocument,
  restoreServerTdsRevision,
  saveServerTdsDocument,
  softDeleteServerTdsDocument,
  syncServerCollection,
} from './workspaceApi';
import { getStoredSessionToken } from './rbacApi';
import { generateId } from './idGenerator';
import { normalizeTdsDocumentMaterials } from '../../server/tdsMaterialsNormalizer.js';
import { 
  createDefaultTdsDocument, 
  DEFAULT_MATERIALS, 
  DEFAULT_BODY_PARTS, 
  DEFAULT_PROCESSES, 
  DEFAULT_SETTINGS,
  DEFAULT_CATEGORIES,
  DEFAULT_CUSTOMERS,
  DEFAULT_BANNERS,
  DEFAULT_APP_USERS,
  DEFAULT_SECURITY_POLICY
} from '../data/defaultData';

export const STORAGE_KEYS = {
  ACTIVE_TDS: 'autotds_active_document_v7',
  TDS_WORKBOOK: 'autotds_workbook_tds_sheets_v7',
  ACTIVE_TDS_SHEET: 'autotds_active_tds_sheet_v1',
  SAVED_DOCUMENTS: 'autotds_saved_documents_v7',
  SAVED_DOCUMENT_HISTORY: 'autotds_saved_document_history_v1',
  MATERIALS: 'autotds_material_master_v3',
  BODY_PARTS: 'autotds_body_parts_v7',
  PROCESSES: 'autotds_processes_v1',
  SETTINGS: 'autotds_settings_v3',
  WORKBOOK_SHEETS: 'autotds_workbook_sheets_v3',
  CUSTOMERS: 'autotds_customers_v7',
  CATEGORIES: 'autotds_categories_v7',
  BANNERS: 'autotds_banners_v7',
  AUDIT_LOGS: 'autotds_audit_logs_v7',
  APP_USERS: 'autotds_app_users_v7',
  SECURITY_POLICY: 'autotds_security_policy_v7',
  SYSTEM_SNAPSHOTS: 'autotds_system_snapshots_v1',
};

// =========================================================================
// Native IndexedDB Support for Large Datasets (No 5MB Quota Limits)
// =========================================================================
const IDB_NAME = 'AutoTdsDatabase';
const IDB_VERSION = 1;
const IDB_STORE = 'app_storage';

function openIdb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !window.indexedDB) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(IDB_NAME, IDB_VERSION);
      request.onupgradeneeded = (event: any) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      request.onsuccess = (event: any) => resolve(event.target.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function idbGet<T>(key: string): Promise<T | null> {
  const db = await openIdb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(key);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function idbSet<T>(key: string, value: T): Promise<void> {
  const db = await openIdb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

// In-Memory Cache for immediate synchronous access
let cachedWorkbookSheets: ParsedSheetData[] | null = null;
let cachedMaterials: MaterialItem[] | null = null;
let cachedActiveTds: TdsDocument | null = null;

// =========================================================================
// Active TDS Document Storage
// =========================================================================
export const getActiveTds = (): TdsDocument => {
  if (cachedActiveTds) {
    cachedActiveTds = normalizeTdsDocumentMaterials(cachedActiveTds);
    return cachedActiveTds;
  }
  try {
    const data = localStorage.getItem(STORAGE_KEYS.ACTIVE_TDS);
    if (data) {
      const parsed = normalizeTdsDocumentMaterials(JSON.parse(data) as TdsDocument);
      if (!parsed.sheetName) parsed.sheetName = 'Formate 1';
      cachedActiveTds = parsed;
      return parsed;
    }
  } catch (e) {
    console.warn('Failed to parse active TDS from storage:', e);
  }
  return createDefaultTdsDocument('Formate 1');
};

export const saveActiveTds = (doc: TdsDocument): void => {
  const normalizedDoc = normalizeTdsDocumentMaterials(doc);
  const updated = {
    ...normalizedDoc,
    lastModified: new Date().toISOString(),
  };
  cachedActiveTds = updated;

  // Asynchronously save full document in IndexedDB
  idbSet(STORAGE_KEYS.ACTIVE_TDS, updated).catch(() => {});

  // Safely attempt localStorage write
  try {
    localStorage.setItem(STORAGE_KEYS.ACTIVE_TDS, JSON.stringify(updated));
  } catch {
    // If quota exceeded, remove large embedded preview images before saving
    try {
      const lightDoc = {
        ...updated,
        artworkUrl: (updated.artworkUrl && updated.artworkUrl.length > 50000) ? null : updated.artworkUrl,
        images: updated.images?.map(img => img.url.length > 50000 ? { ...img, url: '' } : img) || [],
      };
      localStorage.setItem(STORAGE_KEYS.ACTIVE_TDS, JSON.stringify(lightDoc));
    } catch {
      // IndexedDB has the complete copy
    }
  }
};

// =========================================================================
// Multi-Sheet TDS Workbook Storage
// =========================================================================
let cachedTdsWorkbook: TdsDocument[] | null = null;

export const getTdsWorkbook = (): TdsDocument[] => {
  if (cachedTdsWorkbook && cachedTdsWorkbook.length > 0) {
    cachedTdsWorkbook = cachedTdsWorkbook.map(normalizeTdsDocumentMaterials);
    return cachedTdsWorkbook;
  }
  try {
    const data = localStorage.getItem(STORAGE_KEYS.TDS_WORKBOOK);
    if (data) {
      const parsed: TdsDocument[] = JSON.parse(data);
      if (Array.isArray(parsed) && parsed.length > 0) {
        cachedTdsWorkbook = parsed.map(normalizeTdsDocumentMaterials);
        return cachedTdsWorkbook;
      }
    }
  } catch (e) {
    console.warn('Failed to parse TDS workbook from storage:', e);
  }

  // Fallback to active document as Formate 1
  const active = getActiveTds();
  if (!active.sheetName) active.sheetName = 'Formate 1';
  cachedTdsWorkbook = [active];
  return [active];
};

export const saveTdsWorkbook = (
  sheets: TdsDocument[],
  options?: { skipServerSync?: boolean },
): void => {
  if (!sheets || sheets.length === 0) return;
  const normalizedSheets = sheets.map(normalizeTdsDocumentMaterials);
  cachedTdsWorkbook = normalizedSheets;
  idbSet(STORAGE_KEYS.TDS_WORKBOOK, normalizedSheets).catch(() => {});

  try {
    localStorage.setItem(STORAGE_KEYS.TDS_WORKBOOK, JSON.stringify(normalizedSheets));
  } catch {
    try {
      const lightSheets = normalizedSheets.map((s) => ({
        ...s,
        artworkUrl: s.artworkUrl && s.artworkUrl.length > 50000 ? null : s.artworkUrl,
        images: s.images?.map(img => img.url.length > 50000 ? { ...img, url: '' } : img) || [],
      }));
      localStorage.setItem(STORAGE_KEYS.TDS_WORKBOOK, JSON.stringify(lightSheets));
    } catch {
      // IndexedDB retains full
    }
  }

  if (!options?.skipServerSync && getStoredSessionToken()) {
    syncServerCollection('activeWorkbook', normalizedSheets).catch((err) => {
      console.warn('Could not sync active workbook to server:', err);
    });
  }

  // Firestore Persistence Sync
  if (auth?.currentUser?.uid) {
    const sanitizedSheets = normalizedSheets.map((s) => ({
      ...s,
      artworkUrl: s.artworkUrl && s.artworkUrl.length > 300000 ? null : s.artworkUrl,
      images: s.images?.map(img => img.url.length > 300000 ? { ...img, url: '' } : img) || [],
    }));
    const payload = {
      sheets: sanitizedSheets,
      updatedAt: new Date().toISOString(),
      ownerId: 'global'
    };
    setDoc(doc(db, 'tdsDocuments', 'active_global_workbook'), payload, { merge: true }).catch(err => {
      handleFirestoreError(err, OperationType.WRITE, 'tdsDocuments/active_global_workbook');
    });
  }
};

// =========================================================================
// Saved Documents Library & Global Uniqueness
// =========================================================================
export const normalizeTdsName = (name?: string | null): string =>
  String(name || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();

export interface TdsNameConflict {
  source: string;
  existingId?: string;
  existingTitle?: string;
}

export const findGlobalTdsNameConflictSync = (
  candidateTitle: string,
  excludeDocumentId: string,
  sources: {
    savedDocuments?: TdsDocument[];
    revisions?: TdsDocumentRevision[];
    snapshots?: SystemSnapshot[];
  },
): TdsNameConflict | null => {
  const normalized = normalizeTdsName(candidateTitle);
  if (!normalized) {
    return {
      source: 'Validation',
      existingTitle: '',
    };
  }

  // Only Active Library records block saves/renames/restores.
  // Trash Bin records are allowed to be reused (with a brief warning).
  for (const doc of sources.savedDocuments || []) {
    if (!doc || doc.isDeleted || doc.id === excludeDocumentId) continue;
    if (normalizeTdsName(doc.title) === normalized) {
      return {
        source: 'Active TDS Library',
        existingId: doc.id,
        existingTitle: doc.title,
      };
    }
  }

  return null;
};

export const findTrashBinTdsNameConflictSync = (
  candidateTitle: string,
  excludeDocumentId: string,
  savedDocuments?: TdsDocument[],
): TdsNameConflict | null => {
  const normalized = normalizeTdsName(candidateTitle);
  if (!normalized) return null;

  for (const doc of savedDocuments || []) {
    if (!doc || !doc.isDeleted || doc.id === excludeDocumentId) continue;
    if (normalizeTdsName(doc.title) === normalized) {
      return {
        source: 'Trash Bin',
        existingId: doc.id,
        existingTitle: doc.title,
      };
    }
  }

  return null;
};

export const generateUniqueTdsCopyTitle = (
  baseTitle: string,
  sources: {
    savedDocuments?: TdsDocument[];
    revisions?: TdsDocumentRevision[];
    snapshots?: SystemSnapshot[];
    extraTitles?: string[];
  },
): string => {
  const cleanedBase = String(baseTitle || 'TDS')
    .replace(/\s*\(Copy(?:\s+\d+)?\)\s*$/i, '')
    .trim() || 'TDS';
  const extraSet = new Set((sources.extraTitles || []).map((t) => normalizeTdsName(t)).filter(Boolean));
  let counter = 1;
  while (counter < 1000) {
    const candidate = counter === 1 ? `${cleanedBase} (Copy)` : `${cleanedBase} (Copy ${counter})`;
    const norm = normalizeTdsName(candidate);
    if (
      !extraSet.has(norm)
      && !findGlobalTdsNameConflictSync(candidate, '__new_copy__', sources)
    ) {
      return candidate;
    }
    counter += 1;
  }
  return `${cleanedBase} (Copy ${Date.now()})`;
};

const deduplicateSavedDocuments = (documents: TdsDocument[]): TdsDocument[] => {
  const byId = new Map<string, TdsDocument>();
  documents.forEach((document) => {
    if (!document?.id) return;
    const normalizedDocument = normalizeTdsDocumentMaterials(document);
    const existing = byId.get(normalizedDocument.id);
    const existingRevision = Date.parse(existing?.lastModified || '') || 0;
    const incomingRevision = Date.parse(normalizedDocument.lastModified || '') || 0;
    if (!existing || incomingRevision >= existingRevision) {
      byId.set(normalizedDocument.id, normalizedDocument);
    }
  });
  return Array.from(byId.values()).sort(
    (a, b) => (Date.parse(b.lastModified || '') || 0) - (Date.parse(a.lastModified || '') || 0),
  );
};

export const getSavedDocuments = (): TdsDocument[] => {
  try {
    const data = localStorage.getItem(STORAGE_KEYS.SAVED_DOCUMENTS);
    if (data) {
      return deduplicateSavedDocuments(JSON.parse(data) as TdsDocument[]);
    }
  } catch (e) {
    console.warn('Failed to get saved documents:', e);
  }
  return [];
};

export const mergeSavedDocuments = (...sources: TdsDocument[][]): TdsDocument[] =>
  deduplicateSavedDocuments(sources.flat());

const loadSavedDocuments = async (): Promise<TdsDocument[]> => {
  const localDocuments = getSavedDocuments();
  const indexedDbDocuments = await idbGet<TdsDocument[]>(STORAGE_KEYS.SAVED_DOCUMENTS);
  return mergeSavedDocuments(localDocuments, indexedDbDocuments || []);
};

const persistSavedDocuments = async (documents: TdsDocument[]): Promise<void> => {
  const uniqueDocuments = deduplicateSavedDocuments(documents);
  let persisted = false;
  let indexedDbError: unknown;
  let localStorageError: unknown;

  try {
    await idbSet(STORAGE_KEYS.SAVED_DOCUMENTS, uniqueDocuments);
    const savedInIndexedDb = await idbGet<TdsDocument[]>(STORAGE_KEYS.SAVED_DOCUMENTS);
    persisted = Boolean(
      savedInIndexedDb && JSON.stringify(deduplicateSavedDocuments(savedInIndexedDb)) === JSON.stringify(uniqueDocuments),
    );
    if (!persisted) indexedDbError = new Error('IndexedDB did not confirm the saved TDS records.');
  } catch (error) {
    indexedDbError = error;
  }

  try {
    localStorage.setItem(STORAGE_KEYS.SAVED_DOCUMENTS, JSON.stringify(uniqueDocuments));
    const savedInLocalStorage = localStorage.getItem(STORAGE_KEYS.SAVED_DOCUMENTS);
    persisted =
      persisted ||
      (savedInLocalStorage !== null &&
        JSON.stringify(deduplicateSavedDocuments(JSON.parse(savedInLocalStorage) as TdsDocument[])) ===
          JSON.stringify(uniqueDocuments));
    if (!persisted) localStorageError = new Error('Local storage did not confirm the saved TDS records.');
  } catch (error) {
    localStorageError = error;
  }

  if (!persisted) {
    console.error('Failed to persist saved TDS records in IndexedDB and local storage.', {
      indexedDbError,
      localStorageError,
    });
    throw new Error('TDS records could not be securely saved on this device.');
  }
};

export const saveSavedDocuments = async (
  documents: TdsDocument[],
  options?: { skipServerSync?: boolean; adminPassword?: string },
): Promise<TdsDocument[]> => {
  const uniqueDocuments = deduplicateSavedDocuments(documents);
  await persistSavedDocuments(uniqueDocuments);
  let finalDocs = uniqueDocuments;
  if (!options?.skipServerSync && getStoredSessionToken()) {
    const res = await syncServerCollection('savedDocuments', uniqueDocuments, {
      adminPassword: options?.adminPassword,
    });
    if (Array.isArray(res?.savedDocuments)) {
      finalDocs = deduplicateSavedDocuments(res.savedDocuments);
      await persistSavedDocuments(finalDocs);
    }
  }
  if (!options?.skipServerSync && auth?.currentUser?.uid) {
    await Promise.all(finalDocs.map((d) => syncTdsDocToFirestore(d).catch(() => {})));
  }
  return finalDocs;
};

const getSavedDocumentRevisions = async (): Promise<TdsDocumentRevision[]> => {
  const indexedDbRevisions = await idbGet<TdsDocumentRevision[]>(STORAGE_KEYS.SAVED_DOCUMENT_HISTORY);
  try {
    const localRevisions = localStorage.getItem(STORAGE_KEYS.SAVED_DOCUMENT_HISTORY);
    const parsedLocalRevisions = localRevisions ? JSON.parse(localRevisions) as TdsDocumentRevision[] : [];
    const byId = new Map<string, TdsDocumentRevision>();
    [...(indexedDbRevisions || []), ...parsedLocalRevisions].forEach((revision) => {
      if (revision?.id && !byId.has(revision.id)) byId.set(revision.id, revision);
    });
    return Array.from(byId.values()).sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
  } catch (error) {
    console.warn('Could not read saved TDS history from local storage:', error);
    return indexedDbRevisions || [];
  }
};

export const persistSavedDocumentRevisions = async (revisions: TdsDocumentRevision[]): Promise<void> => {
  let indexedDbConfirmed = false;
  let localStorageConfirmed = false;

  try {
    await idbSet(STORAGE_KEYS.SAVED_DOCUMENT_HISTORY, revisions);
    const savedRevisions = await idbGet<TdsDocumentRevision[]>(STORAGE_KEYS.SAVED_DOCUMENT_HISTORY);
    const savedRevisionIds = new Set(savedRevisions?.map((revision) => revision.id) || []);
    indexedDbConfirmed = revisions.every((revision) => savedRevisionIds.has(revision.id));
  } catch (error) {
    console.warn('Could not persist TDS history in IndexedDB:', error);
  }

  try {
    localStorage.setItem(STORAGE_KEYS.SAVED_DOCUMENT_HISTORY, JSON.stringify(revisions));
    const savedRevisions = JSON.parse(localStorage.getItem(STORAGE_KEYS.SAVED_DOCUMENT_HISTORY) || '[]') as TdsDocumentRevision[];
    const savedRevisionIds = new Set(savedRevisions.map((revision) => revision.id));
    localStorageConfirmed = revisions.every((revision) => savedRevisionIds.has(revision.id));
  } catch (error) {
    console.warn('Could not persist TDS history in local storage:', error);
  }

  if (!indexedDbConfirmed && !localStorageConfirmed) {
    throw new Error('A recoverable TDS history copy could not be saved. The requested change was not applied.');
  }
};

export const getSavedDocumentHistory = getSavedDocumentRevisions;

const archiveSavedDocumentRevision = async (document: TdsDocument, action: string): Promise<void> => {
  if (!document?.id) throw new Error('Cannot archive a TDS record without its existing ID.');
  const revisions = await getSavedDocumentRevisions();
  const timestamp = new Date().toISOString();
  const revision: TdsDocumentRevision = {
    id: `revision-${document.id}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
    documentId: document.id,
    timestamp,
    action,
    document: JSON.parse(JSON.stringify(document)) as TdsDocument,
  };
  await persistSavedDocumentRevisions([...revisions, revision]);
};

function prepareFirestoreTdsPayload(docObj: TdsDocument, ownerId: string) {
  const assetEntries: Array<{ assetId: string; kind: 'artwork' | 'image'; imageId?: string; dataUrl: string }> = [];
  let compactArtwork = docObj.artworkUrl;
  if (compactArtwork && compactArtwork.length > 240000) {
    if (compactArtwork.length <= 820000) {
      assetEntries.push({ assetId: 'artwork_main', kind: 'artwork', dataUrl: compactArtwork });
    }
    compactArtwork = '__ASSET_IN_SUBCOLLECTION__';
  }
  const compactImages = (docObj.images || []).map((img, idx) => {
    if (img.url && img.url.length > 240000) {
      const assetId = `img_${(img.id || String(idx)).replace(/[^a-zA-Z0-9_-]/g, '_')}`.slice(0, 100);
      if (img.url.length <= 820000) {
        assetEntries.push({ assetId, kind: 'image', imageId: img.id, dataUrl: img.url });
      }
      return { ...img, url: `__ASSET__:${assetId}` };
    }
    return img;
  });

  const compactWorkbookSheets = Array.isArray(docObj.workbookSheets)
    ? docObj.workbookSheets.map((sub, sIdx) => {
        let subArt = sub.artworkUrl;
        if (subArt && subArt.length > 240000) {
          const artId = `wb_${sIdx}_artwork`.slice(0, 100);
          if (subArt.length <= 820000) {
            assetEntries.push({ assetId: artId, kind: 'artwork', dataUrl: subArt });
          }
          subArt = `__ASSET__:${artId}`;
        }
        const subImages = (sub.images || []).map((img, idx) => {
          if (img.url && img.url.length > 240000) {
            const imgAssetId = `wb_${sIdx}_img_${(img.id || String(idx)).replace(/[^a-zA-Z0-9_-]/g, '_')}`.slice(0, 100);
            if (img.url.length <= 820000) {
              assetEntries.push({ assetId: imgAssetId, kind: 'image', imageId: img.id, dataUrl: img.url });
            }
            return { ...img, url: `__ASSET__:${imgAssetId}` };
          }
          return img;
        });
        return {
          ...sub,
          artworkUrl: subArt,
          images: subImages,
        };
      })
    : undefined;

  return {
    mainDoc: {
      ...docObj,
      artworkUrl: compactArtwork,
      images: compactImages,
      ...(compactWorkbookSheets ? { workbookSheets: compactWorkbookSheets } : {}),
      ownerId: (docObj as unknown as { ownerId?: string }).ownerId || ownerId,
    },
    assetEntries,
  };
}

export async function syncTdsDocToFirestore(docObj: TdsDocument): Promise<void> {
  if (!auth?.currentUser?.uid || !docObj?.id) return;
  const uid = auth.currentUser.uid;
  const docPath = `tdsDocuments/${docObj.id}`;
  const { mainDoc, assetEntries } = prepareFirestoreTdsPayload(docObj, uid);
  try {
    await setDoc(doc(db, 'tdsDocuments', docObj.id), mainDoc, { merge: true });
    if (assetEntries.length > 0) {
      await Promise.all(
        assetEntries.map((asset) =>
          setDoc(
            doc(db, 'tdsDocuments', docObj.id, 'assets', asset.assetId),
            { ...asset, ownerId: uid, updatedAt: new Date().toISOString() },
            { merge: true },
          ).catch(() => {}),
        ),
      );
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, docPath);
  }
}

export async function syncTdsRevisionsToFirestore(revisions: TdsDocumentRevision[]): Promise<void> {
  if (!auth?.currentUser?.uid || !Array.isArray(revisions) || revisions.length === 0) return;
  const uid = auth.currentUser.uid;
  await Promise.all(
    revisions.slice(-60).map(async (rev) => {
      if (!rev?.id || !rev.document?.id) return;
      const compactSubSheets = Array.isArray(rev.document.workbookSheets)
        ? rev.document.workbookSheets.map((sub) => ({
            ...sub,
            artworkUrl: sub.artworkUrl && sub.artworkUrl.length > 200000 ? null : sub.artworkUrl,
            images: (sub.images || []).map((img) => ({
              ...img,
              url: img.url && img.url.length > 200000 ? '' : img.url,
            })),
          }))
        : undefined;
      const sanitizedDoc = {
        ...rev.document,
        artworkUrl: rev.document.artworkUrl && rev.document.artworkUrl.length > 200000 ? null : rev.document.artworkUrl,
        images: (rev.document.images || []).map((img) => ({
          ...img,
          url: img.url && img.url.length > 200000 ? '' : img.url,
        })),
        ...(compactSubSheets ? { workbookSheets: compactSubSheets } : {}),
      };
      try {
        await setDoc(
          doc(db, 'tdsRevisions', rev.id),
          { ...rev, document: sanitizedDoc, ownerId: uid },
          { merge: true },
        );
      } catch {
        // Non-blocking per revision item
      }
    }),
  );
}

export const fetchTdsRevisionsFromFirestore = async (): Promise<TdsDocumentRevision[]> => {
  if (!auth?.currentUser?.uid) return [];
  const revPath = 'tdsRevisions';
  try {
    const snapshot = await getDocs(collection(db, revPath));
    const revs: TdsDocumentRevision[] = [];
    snapshot.docs.forEach((d) => {
      const data = d.data() as TdsDocumentRevision;
      if (data?.id && data.document?.id) {
        revs.push(data);
      }
    });
    return revs.sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, revPath);
    return [];
  }
};

export const fetchSavedDocumentsFromFirestore = async (): Promise<TdsDocument[]> => {
  if (!auth?.currentUser?.uid) return [];
  const colPath = 'tdsDocuments';
  try {
    const q = collection(db, colPath);
    const snapshot = await getDocs(q);
    const map = new Map<string, TdsDocument>();
    await Promise.all(
      snapshot.docs.map(async (d) => {
        const docData = d.data() as TdsDocument;
        if (!docData || !docData.id || docData.id.startsWith('active_')) return;
        const sheetNeedsAssets = Array.isArray(docData.workbookSheets) && docData.workbookSheets.some((sub) =>
          (typeof sub.artworkUrl === 'string' && sub.artworkUrl.startsWith('__ASSET__:'))
          || (sub.images || []).some((img) => typeof img.url === 'string' && img.url.startsWith('__ASSET__:')),
        );
        const needsAssets = docData.artworkUrl === '__ASSET_IN_SUBCOLLECTION__'
          || (docData.images || []).some((img) => typeof img.url === 'string' && img.url.startsWith('__ASSET__:'))
          || sheetNeedsAssets;
        if (needsAssets) {
          try {
            const assetsSnap = await getDocs(collection(db, 'tdsDocuments', docData.id, 'assets'));
            const assetMap = new Map<string, string>();
            assetsSnap.docs.forEach((aDoc) => {
              const aData = aDoc.data() as { assetId?: string; dataUrl?: string };
              if (aData?.dataUrl) assetMap.set(aData.assetId || aDoc.id, aData.dataUrl);
            });
            if (docData.artworkUrl === '__ASSET_IN_SUBCOLLECTION__') {
              docData.artworkUrl = assetMap.get('artwork_main') || null;
            }
            if (Array.isArray(docData.images)) {
              docData.images = docData.images.map((img) => {
                if (typeof img.url === 'string' && img.url.startsWith('__ASSET__:')) {
                  const key = img.url.slice('__ASSET__:'.length);
                  return { ...img, url: assetMap.get(key) || '' };
                }
                return img;
              });
            }
            if (Array.isArray(docData.workbookSheets)) {
              docData.workbookSheets = docData.workbookSheets.map((sub) => ({
                ...sub,
                artworkUrl: typeof sub.artworkUrl === 'string' && sub.artworkUrl.startsWith('__ASSET__:')
                  ? (assetMap.get(sub.artworkUrl.slice('__ASSET__:'.length)) || null)
                  : sub.artworkUrl,
                images: Array.isArray(sub.images)
                  ? sub.images.map((img) => {
                      if (typeof img.url === 'string' && img.url.startsWith('__ASSET__:')) {
                        const key = img.url.slice('__ASSET__:'.length);
                        return { ...img, url: assetMap.get(key) || '' };
                      }
                      return img;
                    })
                  : sub.images,
              }));
            }
          } catch {
            // Keep document intact even if optional asset fetch fails
          }
        }
        map.set(docData.id, docData);
      }),
    );
    return Array.from(map.values()).sort((a, b) => new Date(b.lastModified).getTime() - new Date(a.lastModified).getTime());
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, colPath);
    return [];
  }
};

const assignFreshIdAfterTrashCollision = (
  document: TdsDocument,
  existingDocuments: TdsDocument[],
): TdsDocument => {
  const oldId = document.id;
  const usedIds = new Set(existingDocuments.map((existing) => existing.id));
  let newId = generateId('tds');
  while (usedIds.has(newId)) {
    newId = generateId('tds');
  }

  const workbookSheets = document.workbookSheets?.map((sheet) => {
    if (sheet.id === oldId) return { ...sheet, id: newId };
    if (sheet.id.startsWith(`${oldId}-`)) {
      return { ...sheet, id: `${newId}${sheet.id.slice(oldId.length)}` };
    }
    return sheet;
  });

  return { ...document, id: newId, workbookSheets };
};

export const saveDocumentToLibrary = async (
  docObj: TdsDocument,
  approval?: { adminPassword?: string; adminUsername?: string; onTrashWarning?: (msg: string) => void },
): Promise<TdsDocument[]> => {
  if (!docObj?.id) throw new Error('Cannot save a TDS record without a unique ID.');
  const trimmedTitle = String(docObj.title || '').trim();
  if (!trimmedTitle) {
    throw new Error('TDS / File Name is mandatory and cannot be empty.');
  }

  const docs = await loadSavedDocuments();
  const revisions = await getSavedDocumentRevisions();
  const snapshots = getSystemSnapshots();
  const normalizedDocObj = normalizeTdsDocumentMaterials(docObj);
  const existingById = docs.find((doc) => doc.id === normalizedDocObj.id);
  const documentToSave = existingById?.isDeleted
    ? assignFreshIdAfterTrashCollision(normalizedDocObj, docs)
    : normalizedDocObj;

  const localConflict = findGlobalTdsNameConflictSync(trimmedTitle, documentToSave.id, {
    savedDocuments: docs,
    revisions,
    snapshots,
  });
  if (localConflict) {
    throw new Error(
      `Duplicate TDS / File Name "${trimmedTitle}" already exists in ${localConflict.source}. Every active TDS record must have a unique name.`,
    );
  }

  const localTrashConflict = findTrashBinTdsNameConflictSync(trimmedTitle, documentToSave.id, docs);

  if (getStoredSessionToken()) {
    try {
      const serverResult = await saveServerTdsDocument({ ...documentToSave, title: trimmedTitle }, approval);
      if (serverResult.document?.id && serverResult.document.id !== docObj.id) {
        docObj.id = serverResult.document.id;
        docObj.workbookSheets = serverResult.document.workbookSheets;
      }
      const serverDocs = deduplicateSavedDocuments(serverResult.savedDocuments || []);
      await persistSavedDocuments(serverDocs);
      if (Array.isArray(serverResult.snapshots)) {
        saveSystemSnapshots(serverResult.snapshots, { skipServerSync: true });
      }
      if (auth?.currentUser?.uid) {
        await syncTdsDocToFirestore(serverResult.document).catch(() => {});
        const latestRevs = await getSavedDocumentRevisions().catch(() => []);
        void syncTdsRevisionsToFirestore(latestRevs).catch(() => {});
      }
      if (serverResult.trashWarning) {
        approval?.onTrashWarning?.(serverResult.trashWarning);
      } else if (localTrashConflict) {
        approval?.onTrashWarning?.('A file with this name exists in Trash Bin.');
      }
      return serverDocs;
    } catch (err: any) {
      if (err?.status === 409 || err?.requiresAdminApproval) {
        throw err;
      }
      console.warn('Server TDS save unreachable, falling back to local persistence:', err);
    }
  }

  if (localTrashConflict) {
    approval?.onTrashWarning?.('A file with this name exists in Trash Bin.');
  }

  const index = docs.findIndex((d) => d.id === documentToSave.id);
  const now = new Date().toISOString();
  if (index >= 0) {
    await archiveSavedDocumentRevision(docs[index], 'Before saved record update');
  }
  
  const existingAudit = index >= 0 ? (docs[index].auditLog || []) : [];
  const actionType = index >= 0 ? 'Updated TDS Record' : 'Created TDS Record';
  const newAuditLog = [
    { timestamp: now, action: actionType, details: `Title: ${trimmedTitle}` },
    ...existingAudit
  ];

  const updatedDoc = { 
    ...documentToSave,
    title: trimmedTitle,
    lastModified: now,
    auditLog: newAuditLog
  };

  const newDocs = mergeSavedDocuments(docs, [updatedDoc]);
  await persistSavedDocuments(newDocs);
  if (documentToSave !== docObj) {
    docObj.id = documentToSave.id;
    docObj.workbookSheets = documentToSave.workbookSheets;
  }
  
  if (auth?.currentUser?.uid) {
    await syncTdsDocToFirestore(updatedDoc);
    const latestRevs = await getSavedDocumentRevisions().catch(() => []);
    void syncTdsRevisionsToFirestore(latestRevs).catch(() => {});
  }

  return newDocs;
};

export const saveDocumentsBulkToLibrary = async (
  documents: TdsDocument[],
  options?: { onTrashWarning?: (msg: string) => void },
): Promise<TdsDocument[]> => {
  if (!Array.isArray(documents) || documents.length === 0) {
    return loadSavedDocuments();
  }

  const existingDocs = await loadSavedDocuments();
  const revisions = await getSavedDocumentRevisions();
  const snapshots = getSystemSnapshots();
  const batchTitles = new Set<string>();
  const batchIds = new Set<string>();
  let hasTrashConflict = false;

  for (const d of documents) {
    const trimmed = String(d?.title || '').trim();
    const norm = normalizeTdsName(trimmed);
    if (!d?.id || !trimmed) {
      throw new Error('Every imported TDS record must have a valid ID and non-empty TDS / File Name.');
    }
    if (batchIds.has(d.id)) {
      throw new Error(`Duplicate record ID "${d.id}" detected in bulk import.`);
    }
    if (batchTitles.has(norm)) {
      throw new Error(`Duplicate TDS / File Name "${trimmed}" inside import batch.`);
    }
    const conflict = findGlobalTdsNameConflictSync(trimmed, d.id, {
      savedDocuments: existingDocs,
      revisions,
      snapshots,
    });
    if (conflict) {
      throw new Error(`TDS / File Name "${trimmed}" already exists in ${conflict.source}.`);
    }
    if (findTrashBinTdsNameConflictSync(trimmed, d.id, existingDocs)) {
      hasTrashConflict = true;
    }
    batchIds.add(d.id);
    batchTitles.add(norm);
  }

  if (getStoredSessionToken()) {
    try {
      const serverResult = await bulkImportServerTdsDocuments(documents);
      const serverDocs = deduplicateSavedDocuments(serverResult.savedDocuments || []);
      await persistSavedDocuments(serverDocs);
      if (auth?.currentUser?.uid) {
        const toPush = Array.isArray(serverResult.importedDocuments) && serverResult.importedDocuments.length > 0
          ? serverResult.importedDocuments
          : documents;
        await Promise.all(toPush.map((d) => syncTdsDocToFirestore(d).catch(() => {})));
      }
      if (serverResult.trashWarning) {
        options?.onTrashWarning?.(serverResult.trashWarning);
      } else if (hasTrashConflict) {
        options?.onTrashWarning?.('A file with this name exists in Trash Bin.');
      }
      return serverDocs;
    } catch (err: any) {
      if (err?.status === 409 || err?.requiresAdminApproval) {
        throw err;
      }
      console.warn('Server bulk import unreachable, falling back to local persistence:', err);
    }
  }

  if (hasTrashConflict) {
    options?.onTrashWarning?.('A file with this name exists in Trash Bin.');
  }

  const mergedDocs = mergeSavedDocuments(existingDocs, documents);
  await persistSavedDocuments(mergedDocs);
  if (auth?.currentUser?.uid) {
    await Promise.all(documents.map((d) => syncTdsDocToFirestore(d).catch(() => {})));
  }
  return mergedDocs;
};

export const reconcileLibraryAcrossStorages = async (
  documents: TdsDocument[],
  revisions: TdsDocumentRevision[] = [],
): Promise<{ savedDocuments: TdsDocument[]; revisions: TdsDocumentRevision[]; permanentlyDeletedIds: string[] }> => {
  if (getStoredSessionToken()) {
    try {
      const res = await reconcileServerTdsDocuments(documents, revisions);
      const serverDocs = deduplicateSavedDocuments(res.savedDocuments || []);
      await persistSavedDocuments(serverDocs);
      if (Array.isArray(res.revisions) && res.revisions.length > 0) {
        await persistSavedDocumentRevisions(res.revisions);
      }
      return {
        savedDocuments: serverDocs,
        revisions: res.revisions || revisions,
        permanentlyDeletedIds: res.permanentlyDeletedIds || [],
      };
    } catch (err) {
      console.warn('Server Library reconcile unreachable:', err);
    }
  }
  const merged = deduplicateSavedDocuments([...(await loadSavedDocuments()), ...documents]);
  await persistSavedDocuments(merged);
  return { savedDocuments: merged, revisions, permanentlyDeletedIds: [] };
};

export const softDeleteSavedDocument = async (id: string): Promise<TdsDocument[]> => {
  if (getStoredSessionToken()) {
    try {
      const res = await softDeleteServerTdsDocument(id);
      const serverDocs = deduplicateSavedDocuments(res.savedDocuments || []);
      await persistSavedDocuments(serverDocs);
      if (auth?.currentUser?.uid) {
        const updatedDoc = serverDocs.find((d) => d.id === id);
        if (updatedDoc) {
          await syncTdsDocToFirestore(updatedDoc).catch(() => {});
        }
      }
      return serverDocs;
    } catch (err: any) {
      if (err?.status === 409 || err?.requiresAdminApproval) throw err;
      console.warn('Server move-to-trash unreachable, falling back to local persistence:', err);
    }
  }

  const docs = await loadSavedDocuments();

  const index = docs.findIndex(d => d.id === id);
  if (index === -1) return docs;

  await archiveSavedDocumentRevision(docs[index], 'Before moving record to Trash');
  const now = new Date().toISOString();
  const updatedDoc = {
    ...docs[index],
    isDeleted: true,
    deletedAt: now,
    lastModified: now,
    auditLog: [
      { timestamp: now, action: 'Moved to Trash', details: `Document moved to trash bin` },
      ...(docs[index].auditLog || [])
    ]
  };

  const newDocs = mergeSavedDocuments(docs, [updatedDoc]);
  await persistSavedDocuments(newDocs);

  if (auth?.currentUser?.uid) {
    await syncTdsDocToFirestore(updatedDoc);
  }

  return newDocs;
};

export const restoreSavedDocument = async (id: string): Promise<TdsDocument[]> => {
  if (getStoredSessionToken()) {
    try {
      const res = await restoreServerTdsDocument(id);
      const serverDocs = deduplicateSavedDocuments(res.savedDocuments || []);
      await persistSavedDocuments(serverDocs);
      if (auth?.currentUser?.uid) {
        const updatedDoc = serverDocs.find((d) => d.id === id);
        if (updatedDoc) {
          await syncTdsDocToFirestore(updatedDoc).catch(() => {});
        }
      }
      return serverDocs;
    } catch (err: any) {
      if (err?.status === 409 || err?.requiresAdminApproval) throw err;
      console.warn('Server restore unreachable, falling back to local persistence:', err);
    }
  }

  const docs = await loadSavedDocuments();

  const index = docs.findIndex(d => d.id === id);
  if (index === -1) return docs;

  const conflict = findGlobalTdsNameConflictSync(docs[index].title, id, {
    savedDocuments: docs,
    revisions: await getSavedDocumentRevisions(),
    snapshots: getSystemSnapshots(),
  });
  if (conflict) {
    throw new Error(`Cannot restore "${docs[index].title}" because another record in ${conflict.source} uses this TDS name.`);
  }

  await archiveSavedDocumentRevision(docs[index], 'Before restoring record from Trash');
  const now = new Date().toISOString();
  const updatedDoc = {
    ...docs[index],
    isDeleted: false,
    lastModified: now,
    auditLog: [
      { timestamp: now, action: 'Restored from Trash', details: `Document restored from trash bin` },
      ...(docs[index].auditLog || [])
    ]
  };

  const newDocs = mergeSavedDocuments(docs, [updatedDoc]);
  await persistSavedDocuments(newDocs);

  if (auth?.currentUser?.uid) {
    await syncTdsDocToFirestore(updatedDoc);
  }

  return newDocs;
};

export const permanentDeleteSavedDocument = async (
  id: string,
  adminPassword: string,
): Promise<TdsDocument[]> => {
  if (!adminPassword || !adminPassword.trim()) {
    throw new Error('Explicit Administrator password approval is required to permanently delete a TDS record.');
  }
  if (getStoredSessionToken()) {
    try {
      const res = await permanentDeleteServerTdsDocument(id, adminPassword);
      const serverDocs = deduplicateSavedDocuments(res.savedDocuments || []);
      await persistSavedDocuments(serverDocs);
      if (auth?.currentUser?.uid) {
        await deleteDoc(doc(db, 'tdsDocuments', id)).catch(() => {});
      }
      return serverDocs;
    } catch (err: any) {
      if (err?.status === 409 || err?.requiresAdminApproval) throw err;
      console.warn('Server permanent delete unreachable, falling back to local persistence:', err);
    }
  }

  const existingDocuments = await loadSavedDocuments();
  const documentToDelete = existingDocuments.find((document) => document.id === id);
  if (documentToDelete) {
    await archiveSavedDocumentRevision(documentToDelete, 'Before permanent deletion');
  }
  const docs = existingDocuments.filter((d) => d.id !== id);
  await persistSavedDocuments(docs);
  
  if (auth?.currentUser?.uid) {
    const path = `tdsDocuments/${id}`;
    try {
      await deleteDoc(doc(db, 'tdsDocuments', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  }

  return docs;
};

export const restoreSavedDocumentRevision = async (revisionId: string): Promise<TdsDocument[]> => {
  if (getStoredSessionToken()) {
    try {
      const res = await restoreServerTdsRevision(revisionId);
      const serverDocs = deduplicateSavedDocuments(res.savedDocuments || []);
      await persistSavedDocuments(serverDocs);
      if (Array.isArray(res.revisions)) {
        await persistSavedDocumentRevisions(res.revisions);
      }
      if (auth?.currentUser?.uid) {
        const revMatch = res.revisions?.find((r) => r.id === revisionId);
        const targetId = revMatch?.documentId || revMatch?.document?.id;
        const updatedDoc = targetId ? serverDocs.find((d) => d.id === targetId) : undefined;
        if (updatedDoc) {
          await syncTdsDocToFirestore(updatedDoc).catch(() => {});
        }
        if (Array.isArray(res.revisions)) {
          void syncTdsRevisionsToFirestore(res.revisions).catch(() => {});
        }
      }
      return serverDocs;
    } catch (err: any) {
      if (err?.status === 409 || err?.requiresAdminApproval) throw err;
      console.warn('Server revision restore unreachable, falling back to local persistence:', err);
    }
  }

  const revisions = await getSavedDocumentRevisions();
  const revision = revisions.find((entry) => entry.id === revisionId);
  if (!revision) throw new Error('The selected TDS recovery version could not be found.');

  const documents = await loadSavedDocuments();
  const conflict = findGlobalTdsNameConflictSync(revision.document.title, revision.documentId, {
    savedDocuments: documents,
    revisions,
    snapshots: getSystemSnapshots(),
  });
  if (conflict) {
    throw new Error(`Cannot recover "${revision.document.title}" because another record in ${conflict.source} uses this TDS name.`);
  }

  const currentDocumentIndex = documents.findIndex((document) => document.id === revision.documentId);
  if (currentDocumentIndex >= 0) {
    await archiveSavedDocumentRevision(documents[currentDocumentIndex], 'Before restoring an older version');
  }

  const now = new Date().toISOString();
  const recoveredDocument: TdsDocument = {
    ...revision.document,
    id: revision.documentId,
    isDeleted: false,
    lastModified: now,
    auditLog: [
      { timestamp: now, action: 'Recovered TDS Version', details: `Restored archived version from ${revision.timestamp}` },
      ...(revision.document.auditLog || []),
    ],
  };
  const updatedDocuments = mergeSavedDocuments(documents, [recoveredDocument]);
  await persistSavedDocuments(updatedDocuments);

  if (auth?.currentUser?.uid) {
    await syncTdsDocToFirestore(recoveredDocument);
  }
  return updatedDocuments;
};

export const importSavedDocumentBackup = async (
  backupDocuments: TdsDocument[],
  backupRevisions: TdsDocumentRevision[],
): Promise<TdsDocument[]> => {
  if (!Array.isArray(backupDocuments) || !Array.isArray(backupRevisions)) {
    throw new Error('The selected file is not a valid TDS backup.');
  }
  if (backupDocuments.some((document) => !document || typeof document.id !== 'string' || !document.id)) {
    throw new Error('The TDS backup contains a record without a valid ID.');
  }
  if (backupRevisions.some((revision) =>
    !revision ||
    typeof revision.id !== 'string' ||
    typeof revision.documentId !== 'string' ||
    !revision.document ||
    revision.document.id !== revision.documentId
  )) {
    throw new Error('The TDS backup contains an invalid recovery version.');
  }

  if (getStoredSessionToken()) {
    try {
      const res = await importServerTdsBackup(backupDocuments, backupRevisions);
      const serverDocs = deduplicateSavedDocuments(res.savedDocuments || []);
      await persistSavedDocuments(serverDocs);
      if (Array.isArray(res.revisions)) {
        await persistSavedDocumentRevisions(res.revisions);
      }
      if (auth?.currentUser?.uid) {
        await Promise.all(backupDocuments.map((d) => syncTdsDocToFirestore(d).catch(() => {})));
        if (Array.isArray(res.revisions)) {
          void syncTdsRevisionsToFirestore(res.revisions).catch(() => {});
        }
      }
      return serverDocs;
    } catch (err: any) {
      if (err?.status === 409 || err?.requiresAdminApproval) throw err;
      console.warn('Server backup import unreachable, falling back to local persistence:', err);
    }
  }

  const existingDocuments = await loadSavedDocuments();
  const existingRevisions = await getSavedDocumentRevisions();
  const historyById = new Map<string, TdsDocumentRevision>();
  [...existingRevisions, ...backupRevisions].forEach((revision) => {
    if (!historyById.has(revision.id)) historyById.set(revision.id, revision);
  });

  const snapshots = getSystemSnapshots();
  for (const importedDocument of backupDocuments) {
    const conflict = findGlobalTdsNameConflictSync(importedDocument.title, importedDocument.id, {
      savedDocuments: existingDocuments,
      revisions: Array.from(historyById.values()),
      snapshots,
    });
    if (conflict) {
      throw new Error(`Backup record "${importedDocument.title}" conflicts with an existing TDS in ${conflict.source}.`);
    }
    const existingDocument = existingDocuments.find((document) => document.id === importedDocument.id);
    const importedRevision = Date.parse(importedDocument.lastModified || '') || 0;
    const existingRevision = Date.parse(existingDocument?.lastModified || '') || 0;
    if (existingDocument && importedRevision > existingRevision) {
      await archiveSavedDocumentRevision(existingDocument, 'Before importing a TDS backup');
    }
  }

  const mergedHistory = [
    ...Array.from(historyById.values()),
    ...(await getSavedDocumentRevisions()).filter((revision) => !historyById.has(revision.id)),
  ];
  await persistSavedDocumentRevisions(mergedHistory);

  const restoredDocuments = mergeSavedDocuments(existingDocuments, backupDocuments);
  await persistSavedDocuments(restoredDocuments);
  if (auth?.currentUser?.uid) {
    await Promise.all(backupDocuments.map((d) => syncTdsDocToFirestore(d).catch(() => {})));
    void syncTdsRevisionsToFirestore(mergedHistory).catch(() => {});
  }
  return restoredDocuments;
};

export const deleteSavedDocument = softDeleteSavedDocument;

// =========================================================================
// Materials Master Database Storage
// =========================================================================

export const fetchMaterialsFromFirestore = async (): Promise<MaterialItem[] | null> => {
  if (!auth?.currentUser?.uid) return null;
  const path = 'materials/all_materials';
  try {
    const d = await getDoc(doc(db, 'materials', 'all_materials'));
    if (d.exists()) return d.data().items as MaterialItem[];
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
  return null;
};

export const fetchBodyPartsFromFirestore = async (): Promise<BodyPartItem[] | null> => {
  if (!auth?.currentUser?.uid) return null;
  const path = 'bodyParts/all_body_parts';
  try {
    const d = await getDoc(doc(db, 'bodyParts', 'all_body_parts'));
    if (d.exists()) return d.data().items as BodyPartItem[];
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
  return null;
};

export const fetchProcessesFromFirestore = async (): Promise<ProcessItem[] | null> => {
  if (!auth?.currentUser?.uid) return null;
  const path = 'processes/all_processes';
  try {
    const d = await getDoc(doc(db, 'processes', 'all_processes'));
    if (d.exists()) return d.data().items as ProcessItem[];
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
  return null;
};

export const fetchSettingsFromFirestore = async (): Promise<AppSettings | null> => {
  if (!auth?.currentUser?.uid) return null;
  const path = 'settings/all_settings';
  try {
    const d = await getDoc(doc(db, 'settings', 'all_settings'));
    if (d.exists()) return d.data() as AppSettings;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
  return null;
};

export const fetchTdsWorkbookFromFirestore = async (): Promise<TdsDocument[] | null> => {
  if (!auth?.currentUser?.uid) return null;
  const path = 'tdsDocuments/active_global_workbook';
  try {
    const d = await getDoc(doc(db, 'tdsDocuments', 'active_global_workbook'));
    if (d.exists()) return d.data().sheets as TdsDocument[];
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
  return null;
};

export const getMaterials = (): MaterialItem[] => {
  if (cachedMaterials && cachedMaterials.length > 0) {
    return cachedMaterials;
  }
  try {
    const data = localStorage.getItem(STORAGE_KEYS.MATERIALS);
    if (data) {
      const parsed: MaterialItem[] = JSON.parse(data);
      const seenIds = new Set<string>();
      const sanitized = parsed.map((item, idx) => {
        let id = item.id;
        if (!id || seenIds.has(id)) {
          id = `mat-${Math.random().toString(36).substring(2, 9)}-${idx}-${Math.random().toString(36).slice(2, 8)}`;
        }
        seenIds.add(id);
        return { ...item, id };
      });
      cachedMaterials = sanitized;
      return sanitized;
    }
  } catch (e) {
    console.warn('Failed to get materials from storage:', e);
  }
  return DEFAULT_MATERIALS;
};

export const saveMaterials = (
  materials: MaterialItem[],
  options?: { skipServerSync?: boolean },
): void => {
  const seenIds = new Set<string>();
  const sanitized = materials.map((item, idx) => {
    let id = item.id;
    if (!id || seenIds.has(id)) {
      id = `mat-${Math.random().toString(36).substring(2, 9)}-${idx}-${Math.random().toString(36).slice(2, 8)}`;
    }
    seenIds.add(id);
    return { ...item, id };
  });

  cachedMaterials = sanitized;

  // Persist full dataset to IndexedDB (virtually unlimited capacity)
  idbSet(STORAGE_KEYS.MATERIALS, sanitized).catch(() => {});

  // Safely persist to localStorage with quota-exceeded fallback
  try {
    localStorage.setItem(STORAGE_KEYS.MATERIALS, JSON.stringify(sanitized));
  } catch {
    // If quota exceeded, strip heavy custom fields for localStorage cache
    try {
      const compact = sanitized.map((m) => ({
        id: m.id,
        code: m.code,
        name: m.name,
        description: m.description,
        subtitle: m.subtitle,
        category: m.category,
        color: m.color,
        unit: m.unit,
        supplier: m.supplier,
        status: m.status,
        sheetName: m.sheetName,
        stockStatus: m.stockStatus,
        stockQuantity: m.stockQuantity,
      }));
      localStorage.setItem(STORAGE_KEYS.MATERIALS, JSON.stringify(compact));
    } catch {
      // Gracefully silent - IndexedDB and in-memory cache have the full data!
    }
  }
  if (!options?.skipServerSync && getStoredSessionToken()) {
    syncServerCollection('materials', sanitized).catch((err) => {
      console.warn('Could not sync materials to server:', err);
    });
  }
  if (auth?.currentUser?.uid) {
    setDoc(doc(db, 'materials', 'all_materials'), { items: sanitized }).catch(err => {
      handleFirestoreError(err, OperationType.WRITE, 'materials/all_materials');
    });
  }
};

// =========================================================================
// Body Parts Storage
// =========================================================================
export const getBodyParts = (): BodyPartItem[] => {
  try {
    const data = localStorage.getItem(STORAGE_KEYS.BODY_PARTS);
    if (data) {
      const parsed: BodyPartItem[] = JSON.parse(data);
      const seenIds = new Set<string>();
      return parsed.map((item, idx) => {
        let id = item.id;
        if (!id || seenIds.has(id)) {
          id = `part-${Math.random().toString(36).substring(2, 9)}-${idx}-${Math.random().toString(36).slice(2, 8)}`;
        }
        seenIds.add(id);
        return { ...item, id };
      });
    }
  } catch (e) {
    console.warn('Failed to get body parts from storage:', e);
  }
  return DEFAULT_BODY_PARTS;
};

export const saveBodyParts = (
  parts: BodyPartItem[],
  options?: { skipServerSync?: boolean },
): void => {
  const seenIds = new Set<string>();
  const sanitized = parts.map((item, idx) => {
    let id = item.id;
    if (!id || seenIds.has(id)) {
      id = `part-${Math.random().toString(36).substring(2, 9)}-${idx}-${Math.random().toString(36).slice(2, 8)}`;
    }
    seenIds.add(id);
    return { ...item, id };
  });

  idbSet(STORAGE_KEYS.BODY_PARTS, sanitized).catch(() => {});

  try {
    localStorage.setItem(STORAGE_KEYS.BODY_PARTS, JSON.stringify(sanitized));
  } catch {
    // Graceful fallback
  }
  if (!options?.skipServerSync && getStoredSessionToken()) {
    syncServerCollection('bodyParts', sanitized).catch((err) => {
      console.warn('Could not sync bodyParts to server:', err);
    });
  }
  if (auth?.currentUser?.uid) {
    setDoc(doc(db, 'bodyParts', 'all_body_parts'), { items: sanitized }).catch(err => {
      handleFirestoreError(err, OperationType.WRITE, 'bodyParts/all_body_parts');
    });
  }
};

// =========================================================================
// Processes Storage
// =========================================================================
export const getProcesses = (): ProcessItem[] => {
  try {
    const data = localStorage.getItem(STORAGE_KEYS.PROCESSES);
    if (data) {
      const parsed: ProcessItem[] = JSON.parse(data);
      const seenIds = new Set<string>();
      return parsed.map((item, idx) => {
        let id = item.id;
        if (!id || seenIds.has(id)) {
          id = `proc-${Math.random().toString(36).substring(2, 9)}-${idx}-${Math.random().toString(36).slice(2, 8)}`;
        }
        seenIds.add(id);
        return { ...item, id };
      });
    }
  } catch (e) {
    console.warn('Failed to get processes from storage:', e);
  }
  return DEFAULT_PROCESSES;
};

export const saveProcesses = (
  processes: ProcessItem[],
  options?: { skipServerSync?: boolean },
): void => {
  const seenIds = new Set<string>();
  const sanitized = processes.map((item, idx) => {
    let id = item.id;
    if (!id || seenIds.has(id)) {
      id = `proc-${Math.random().toString(36).substring(2, 9)}-${idx}-${Math.random().toString(36).slice(2, 8)}`;
    }
    seenIds.add(id);
    return { ...item, id };
  });

  idbSet(STORAGE_KEYS.PROCESSES, sanitized).catch(() => {});

  try {
    localStorage.setItem(STORAGE_KEYS.PROCESSES, JSON.stringify(sanitized));
  } catch {
    // Graceful fallback
  }
  if (!options?.skipServerSync && getStoredSessionToken()) {
    syncServerCollection('processes', sanitized).catch((err) => {
      console.warn('Could not sync processes to server:', err);
    });
  }
  if (auth?.currentUser?.uid) {
    setDoc(doc(db, 'processes', 'all_processes'), { items: sanitized }).catch(err => {
      handleFirestoreError(err, OperationType.WRITE, 'processes/all_processes');
    });
  }
};

// =========================================================================
// App Settings Storage
// =========================================================================
export const getAppSettings = (): AppSettings => {
  try {
    const data = localStorage.getItem(STORAGE_KEYS.SETTINGS);
    if (data) {
      return { ...DEFAULT_SETTINGS, ...JSON.parse(data) };
    }
  } catch (e) {
    console.warn('Failed to get settings:', e);
  }
  return DEFAULT_SETTINGS;
};

export const saveAppSettings = (
  settings: AppSettings,
  options?: { skipServerSync?: boolean },
): void => {
  idbSet(STORAGE_KEYS.SETTINGS, settings).catch(() => {});
  try {
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
  } catch {
    // Graceful fallback
  }
  if (!options?.skipServerSync && getStoredSessionToken()) {
    syncServerCollection('settings', settings).catch((err) => {
      console.warn('Could not sync settings to server:', err);
    });
  }
  if (auth?.currentUser?.uid) {
    setDoc(doc(db, 'settings', 'all_settings'), settings, { merge: true }).catch(err => {
      handleFirestoreError(err, OperationType.WRITE, 'settings/all_settings');
    });
  }
};

// =========================================================================
// Workbook Sheets Storage (Multi-Sheet Excel Preservation)
// =========================================================================
export const getImportedWorkbookSheets = (): ParsedSheetData[] => {
  if (cachedWorkbookSheets && cachedWorkbookSheets.length > 0) {
    return cachedWorkbookSheets;
  }
  try {
    const data = localStorage.getItem(STORAGE_KEYS.WORKBOOK_SHEETS);
    if (data) {
      const parsed: ParsedSheetData[] = JSON.parse(data);
      cachedWorkbookSheets = parsed;
      return parsed;
    }
  } catch (e) {
    console.warn('Failed to get workbook sheets from storage:', e);
  }
  return [];
};

export const saveImportedWorkbookSheets = (sheets: ParsedSheetData[]): void => {
  // 1. Immediately cache in memory for synchronous access
  cachedWorkbookSheets = sheets;

  // 2. Persist complete multi-sheet structure to IndexedDB (virtually unlimited capacity)
  idbSet(STORAGE_KEYS.WORKBOOK_SHEETS, sheets).catch(() => {});

  // 3. Persist compact manifest to localStorage without exceeding quota
  try {
    // Compact: preserve sheet names, columns, pre-headers, and basic item references
    const compactSheets = sheets.map((s) => ({
      sheetName: s.sheetName,
      columns: s.columns,
      materials: (s.materials || []).map((m) => ({
        id: m.id,
        code: m.code,
        name: m.name,
        category: m.category,
        sheetName: s.sheetName,
      })),
      preHeaderRows: (s.preHeaderRows || []).slice(0, 5),
    }));

    try {
      localStorage.setItem(STORAGE_KEYS.WORKBOOK_SHEETS, JSON.stringify(compactSheets));
    } catch {
      // If full compact exceeds quota, save only sheet names and column headers
      const headerOnly = sheets.map((s) => ({
        sheetName: s.sheetName,
        columns: s.columns,
        materials: [],
        preHeaderRows: [],
      }));
      localStorage.setItem(STORAGE_KEYS.WORKBOOK_SHEETS, JSON.stringify(headerOnly));
    }
  } catch {
    // Gracefully silent: IndexedDB and in-memory cache maintain the complete data!
  }
};

// =========================================================================
// Customers Master Storage
// =========================================================================
let cachedCustomers: CustomerItem[] | null = null;

export const getCustomers = (): CustomerItem[] => {
  if (cachedCustomers && cachedCustomers.length > 0) return cachedCustomers;
  try {
    const data = localStorage.getItem(STORAGE_KEYS.CUSTOMERS);
    if (data) {
      const parsed: CustomerItem[] = JSON.parse(data);
      if (Array.isArray(parsed) && parsed.length > 0) {
        cachedCustomers = parsed;
        return parsed;
      }
    }
  } catch (e) {
    console.warn('Failed to get customers from storage:', e);
  }
  return DEFAULT_CUSTOMERS;
};

export const saveCustomers = (
  customers: CustomerItem[],
  options?: { skipServerSync?: boolean },
): void => {
  cachedCustomers = customers;
  idbSet(STORAGE_KEYS.CUSTOMERS, customers).catch(() => {});
  try {
    localStorage.setItem(STORAGE_KEYS.CUSTOMERS, JSON.stringify(customers));
  } catch {}
  if (!options?.skipServerSync && getStoredSessionToken()) {
    syncServerCollection('customers', customers).catch((err) => {
      console.warn('Could not sync customers to server:', err);
    });
  }
  if (auth?.currentUser?.uid) {
    setDoc(doc(db, 'customers', 'all_customers'), { items: customers }).catch(err => {
      handleFirestoreError(err, OperationType.WRITE, 'customers/all_customers');
    });
  }
};

export const fetchCustomersFromFirestore = async (): Promise<CustomerItem[] | null> => {
  if (!auth?.currentUser?.uid) return null;
  const path = 'customers/all_customers';
  try {
    const d = await getDoc(doc(db, 'customers', 'all_customers'));
    if (d.exists() && d.data().items) return d.data().items as CustomerItem[];
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
  return null;
};

// =========================================================================
// Categories Storage
// =========================================================================
let cachedCategories: CategoryItem[] | null = null;

export const getCategories = (): CategoryItem[] => {
  if (cachedCategories && cachedCategories.length > 0) return cachedCategories;
  try {
    const data = localStorage.getItem(STORAGE_KEYS.CATEGORIES);
    if (data) {
      const parsed: CategoryItem[] = JSON.parse(data);
      if (Array.isArray(parsed) && parsed.length > 0) {
        cachedCategories = parsed;
        return parsed;
      }
    }
  } catch (e) {
    console.warn('Failed to get categories from storage:', e);
  }
  return DEFAULT_CATEGORIES;
};

export const saveCategories = (
  categories: CategoryItem[],
  options?: { skipServerSync?: boolean },
): void => {
  cachedCategories = categories;
  idbSet(STORAGE_KEYS.CATEGORIES, categories).catch(() => {});
  try {
    localStorage.setItem(STORAGE_KEYS.CATEGORIES, JSON.stringify(categories));
  } catch {}
  if (!options?.skipServerSync && getStoredSessionToken()) {
    syncServerCollection('categories', categories).catch((err) => {
      console.warn('Could not sync categories to server:', err);
    });
  }
  if (auth?.currentUser?.uid) {
    setDoc(doc(db, 'categories', 'all_categories'), { items: categories }).catch(err => {
      handleFirestoreError(err, OperationType.WRITE, 'categories/all_categories');
    });
  }
};

export const fetchCategoriesFromFirestore = async (): Promise<CategoryItem[] | null> => {
  if (!auth?.currentUser?.uid) return null;
  const path = 'categories/all_categories';
  try {
    const d = await getDoc(doc(db, 'categories', 'all_categories'));
    if (d.exists() && d.data().items) return d.data().items as CategoryItem[];
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
  return null;
};

// =========================================================================
// Banner Notices Storage
// =========================================================================
let cachedBanners: BannerNotice[] | null = null;

export const getBanners = (): BannerNotice[] => {
  if (cachedBanners && cachedBanners.length > 0) return cachedBanners;
  try {
    const data = localStorage.getItem(STORAGE_KEYS.BANNERS);
    if (data) {
      const parsed: BannerNotice[] = JSON.parse(data);
      if (Array.isArray(parsed)) {
        cachedBanners = parsed;
        return parsed;
      }
    }
  } catch (e) {
    console.warn('Failed to get banners from storage:', e);
  }
  return DEFAULT_BANNERS;
};

export const saveBanners = (
  banners: BannerNotice[],
  options?: { skipServerSync?: boolean },
): void => {
  cachedBanners = banners;
  idbSet(STORAGE_KEYS.BANNERS, banners).catch(() => {});
  try {
    localStorage.setItem(STORAGE_KEYS.BANNERS, JSON.stringify(banners));
  } catch {}
  if (!options?.skipServerSync && getStoredSessionToken()) {
    syncServerCollection('banners', banners).catch((err) => {
      console.warn('Could not sync banners to server:', err);
    });
  }
  if (auth?.currentUser?.uid) {
    setDoc(doc(db, 'banners', 'announcements'), { items: banners }).catch(err => {
      handleFirestoreError(err, OperationType.WRITE, 'banners/announcements');
    });
  }
};

export const fetchBannersFromFirestore = async (): Promise<BannerNotice[] | null> => {
  if (!auth?.currentUser?.uid) return null;
  const path = 'banners/announcements';
  try {
    const d = await getDoc(doc(db, 'banners', 'announcements'));
    if (d.exists() && d.data().items) return d.data().items as BannerNotice[];
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
  return null;
};

// =========================================================================
// Audit Logs Storage
// =========================================================================
let cachedAuditLogs: AuditLogEntry[] | null = null;

export const getAuditLogs = (): AuditLogEntry[] => {
  if (cachedAuditLogs && cachedAuditLogs.length > 0) return cachedAuditLogs;
  try {
    const data = localStorage.getItem(STORAGE_KEYS.AUDIT_LOGS);
    if (data) {
      const parsed: AuditLogEntry[] = JSON.parse(data);
      if (Array.isArray(parsed)) {
        cachedAuditLogs = parsed;
        return parsed;
      }
    }
  } catch (e) {
    console.warn('Failed to get audit logs from storage:', e);
  }
  return [];
};

export const saveAuditLogs = (logs: AuditLogEntry[]): void => {
  // Keep latest 500 logs in memory and storage to prevent bloat
  const trimmed = logs.slice(0, 500);
  cachedAuditLogs = trimmed;
  idbSet(STORAGE_KEYS.AUDIT_LOGS, trimmed).catch(() => {});
  try {
    localStorage.setItem(STORAGE_KEYS.AUDIT_LOGS, JSON.stringify(trimmed));
  } catch {}
  if (auth?.currentUser?.uid) {
    setDoc(doc(db, 'auditLogs', 'system_logs'), { items: trimmed }).catch(err => {
      handleFirestoreError(err, OperationType.WRITE, 'auditLogs/system_logs');
    });
  }
};

export const logAuditEvent = (
  entry: Omit<AuditLogEntry, 'id' | 'timestamp'>
): AuditLogEntry[] => {
  const currentLogs = getAuditLogs();
  const newEntry: AuditLogEntry = {
    id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    timestamp: new Date().toISOString(),
    ...entry,
  };
  const updated = [newEntry, ...currentLogs];
  saveAuditLogs(updated);
  return updated;
};

export const clearAuditLogs = async (): Promise<void> => {
  cachedAuditLogs = [];
  await idbSet(STORAGE_KEYS.AUDIT_LOGS, []);
  try {
    localStorage.removeItem(STORAGE_KEYS.AUDIT_LOGS);
  } catch {}
  if (auth?.currentUser?.uid) {
    setDoc(doc(db, 'auditLogs', 'system_logs'), { items: [] }).catch(err => {
      handleFirestoreError(err, OperationType.WRITE, 'auditLogs/system_logs');
    });
  }
};

export const fetchAuditLogsFromFirestore = async (): Promise<AuditLogEntry[] | null> => {
  if (!auth?.currentUser?.uid) return null;
  const path = 'auditLogs/system_logs';
  try {
    const d = await getDoc(doc(db, 'auditLogs', 'system_logs'));
    if (d.exists() && d.data().items) return d.data().items as AuditLogEntry[];
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
  return null;
};

// =========================================================================
// App Users & RBAC Storage
// =========================================================================
let cachedAppUsers: AppUser[] | null = null;

export const getAppUsers = (): AppUser[] => {
  if (cachedAppUsers && cachedAppUsers.length > 0) return cachedAppUsers;
  try {
    const data = localStorage.getItem(STORAGE_KEYS.APP_USERS);
    if (data) {
      const parsed: AppUser[] = JSON.parse(data);
      if (Array.isArray(parsed) && parsed.length > 0) {
        cachedAppUsers = parsed;
        return parsed;
      }
    }
  } catch (e) {
    console.warn('Failed to get users from storage:', e);
  }
  return DEFAULT_APP_USERS;
};

export const saveAppUsers = async (users: AppUser[]): Promise<void> => {
  const updatedAt = new Date().toISOString();
  const versionedUsers = users.map(user => ({ ...user, updatedAt }));
  cachedAppUsers = versionedUsers;
  await idbSet(STORAGE_KEYS.APP_USERS, versionedUsers);
  try {
    localStorage.setItem(STORAGE_KEYS.APP_USERS, JSON.stringify(versionedUsers));
  } catch (error) {
    console.error('Failed to persist app users locally:', error);
    throw error;
  }
  if (auth?.currentUser?.uid) {
    try {
      // 1. Fetch current users from Firestore to detect deletions
      const snap = await getDocs(collection(db, 'users'));
      const existingIds = snap.docs.map(d => d.id);
      
      // 2. Identify and delete users that were removed from the array
      const newIds = versionedUsers.map(u => u.id);
      const toDelete = existingIds.filter(id => !newIds.includes(id));
      await Promise.all(toDelete.map(id => {
        return deleteDoc(doc(db, 'users', id)).catch(err => {
          handleFirestoreError(err, OperationType.DELETE, `users/${id}`);
        });
      }));

      // 3. Update/Create all users in the array
      await Promise.all(versionedUsers.map(u => {
        return setDoc(doc(db, 'users', u.id), {
          uid: u.id,
          email: u.email,
          username: u.username || null,
          displayName: u.displayName,
          role: u.role,
          assignedModules: u.assignedModules,
          modulePermissions: u.modulePermissions || null,
          status: u.status,
          createdAt: u.createdAt,
          updatedAt: u.updatedAt,
          lastLogin: u.lastLogin || null,
          permissions: u.permissions || null
        }, { merge: true }).catch(err => {
          handleFirestoreError(err, OperationType.WRITE, `users/${u.id}`);
        });
      }));
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, 'users');
    }
  }
};

export const fetchAppUsersFromFirestore = async (): Promise<AppUser[] | null> => {
  if (!auth?.currentUser?.uid) return null;
  const path = 'users';
  try {
    const snap = await getDocs(collection(db, 'users'));
    if (snap.empty) return null;
    
    const users: AppUser[] = [];
    snap.forEach(d => {
      const data = d.data();
      users.push({
        id: d.id,
        email: data.email || '',
        displayName: data.displayName || data.email?.split('@')[0] || 'Unknown User',
        role: data.role || 'user',
        assignedModules: data.assignedModules || [],
        status: data.status || 'active',
        createdAt: data.createdAt || new Date().toISOString(),
        updatedAt: data.updatedAt,
        lastLogin: data.lastLogin,
        password: data.password,
        pin: data.pin,
        permissions: data.permissions
      });
    });
    return users;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
  return null;
};

// =========================================================================
// Security Policy Storage
// =========================================================================
let cachedSecurityPolicy: SecurityPolicy | null = null;

export const getSecurityPolicy = (): SecurityPolicy => {
  if (cachedSecurityPolicy) return cachedSecurityPolicy;
  try {
    const data = localStorage.getItem(STORAGE_KEYS.SECURITY_POLICY);
    if (data) {
      const parsed = JSON.parse(data);
      cachedSecurityPolicy = { ...DEFAULT_SECURITY_POLICY, ...parsed };
      return cachedSecurityPolicy;
    }
  } catch (e) {
    console.warn('Failed to get security policy from storage:', e);
  }
  return DEFAULT_SECURITY_POLICY;
};

export const saveSecurityPolicy = (policy: SecurityPolicy): void => {
  cachedSecurityPolicy = policy;
  idbSet(STORAGE_KEYS.SECURITY_POLICY, policy).catch(() => {});
  try {
    localStorage.setItem(STORAGE_KEYS.SECURITY_POLICY, JSON.stringify(policy));
  } catch {}
  if (auth?.currentUser?.uid) {
    setDoc(doc(db, 'settings', 'security_policy'), policy, { merge: true }).catch(err => {
      handleFirestoreError(err, OperationType.WRITE, 'settings/security_policy');
    });
  }
};

export const fetchSecurityPolicyFromFirestore = async (): Promise<SecurityPolicy | null> => {
  if (!auth?.currentUser?.uid) return null;
  const path = 'settings/security_policy';
  try {
    const d = await getDoc(doc(db, 'settings', 'security_policy'));
    if (d.exists()) return d.data() as SecurityPolicy;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
  return null;
};

// =========================================================================
// System Backup Snapshots Storage & Recovery
// =========================================================================
let cachedSnapshots: SystemSnapshot[] | null = null;

export const getSystemSnapshots = (): SystemSnapshot[] => {
  if (cachedSnapshots) return cachedSnapshots;
  try {
    const data = localStorage.getItem(STORAGE_KEYS.SYSTEM_SNAPSHOTS);
    if (data) {
      cachedSnapshots = JSON.parse(data);
      return cachedSnapshots || [];
    }
  } catch (e) {
    console.warn('Failed to parse system snapshots from localStorage:', e);
  }
  return [];
};

export const loadSystemSnapshotsAsync = async (): Promise<SystemSnapshot[]> => {
  const localSnaps = getSystemSnapshots();
  const idbSnaps = await idbGet<SystemSnapshot[]>(STORAGE_KEYS.SYSTEM_SNAPSHOTS);
  const byId = new Map<string, SystemSnapshot>();
  [...(idbSnaps || []), ...localSnaps].forEach((snap) => {
    if (snap?.id && !byId.has(snap.id)) byId.set(snap.id, snap);
  });
  const merged = Array.from(byId.values())
    .sort((a, b) => (Date.parse(b.timestamp || b.createdAt || '') || 0) - (Date.parse(a.timestamp || a.createdAt || '') || 0))
    .slice(0, 100);
  if (merged.length > 0) cachedSnapshots = merged;
  return merged;
};

export const saveSystemSnapshots = (
  snapshots: SystemSnapshot[],
  options?: { skipServerSync?: boolean },
): void => {
  cachedSnapshots = snapshots;
  idbSet(STORAGE_KEYS.SYSTEM_SNAPSHOTS, snapshots).catch(() => {});
  try {
    const compactSnaps = snapshots.slice(0, 20).map((snap) => ({
      ...snap,
      data: {
        ...snap.data,
        savedDocuments: snap.data.savedDocuments?.map((d) => ({
          ...d,
          artworkUrl: d.artworkUrl && d.artworkUrl.length > 4000 ? null : d.artworkUrl,
          images: (d.images || []).map((img) => ({
            ...img,
            url: img.url && img.url.length > 4000 ? '' : img.url,
          })),
        })) || [],
      },
    }));
    localStorage.setItem(STORAGE_KEYS.SYSTEM_SNAPSHOTS, JSON.stringify(compactSnaps));
  } catch {}
  if (!options?.skipServerSync && getStoredSessionToken()) {
    syncServerCollection('snapshots', snapshots).catch((err) => {
      console.warn('Could not sync backup snapshots to server:', err);
    });
  }
  if (!options?.skipServerSync && auth?.currentUser?.uid) {
    void syncSnapshotsToFirestore(snapshots);
  }
};

export const syncSnapshotsToFirestore = async (snapshots: SystemSnapshot[]): Promise<void> => {
  if (!auth?.currentUser?.uid || !Array.isArray(snapshots) || snapshots.length === 0) return;
  const sanitizedFirestoreSnapshots = snapshots.slice(0, 5).map(snap => ({
    ...snap,
    data: {
      ...snap.data,
      savedDocuments: snap.data.savedDocuments?.map(d => ({
        ...d,
        artworkUrl: d.artworkUrl && d.artworkUrl.length > 2000 ? null : d.artworkUrl,
        images: d.images?.map(img => ({
          ...img,
          url: img.url && img.url.length > 2000 ? '' : img.url
        })) || []
      })) || []
    }
  }));
  try {
    await setDoc(
      doc(db, 'backups', 'latest_snapshots'),
      { items: sanitizedFirestoreSnapshots, updatedAt: new Date().toISOString() },
      { merge: true },
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'backups/latest_snapshots');
  }
};

export const addSystemSnapshot = (
  snapshot: Omit<SystemSnapshot, 'id' | 'timestamp' | 'createdAt'>
): SystemSnapshot[] => {
  const existing = getSystemSnapshots();
  const newSnapshot: SystemSnapshot = {
    id: `snap-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    timestamp: new Date().toISOString(),
    createdAt: new Date().toISOString(),
    ...snapshot,
  };
  const updated = [newSnapshot, ...existing].slice(0, 100); // Preserve up to 100 protected snapshots
  saveSystemSnapshots(updated);
  return updated;
};

export const fetchSnapshotsFromFirestore = async (): Promise<SystemSnapshot[] | null> => {
  if (!auth?.currentUser?.uid) return null;
  const snapPath = 'backups/latest_snapshots';
  try {
    const d = await getDoc(doc(db, 'backups', 'latest_snapshots'));
    if (d.exists() && d.data().items) return d.data().items as SystemSnapshot[];
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, snapPath);
  }
  return null;
};
