import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Firestore } from '@google-cloud/firestore';

const STATE_COLLECTION = 'autotds_persistent_state';
const CHUNK_BYTES = 200 * 1024;
const MAX_BATCH_WRITES = 30;
const MAX_CHUNKS_PER_RECORD = 1000;

const RECORD_BY_FILE_NAME = new Map([
  ['login-credentials.json', 'credentials'],
  ['rbac-store.json', 'rbac'],
  ['rbac-audit.json', 'audit'],
  ['workspace-db.json', 'workspace'],
  ['workspace-db.json.backup.json', 'workspace-backup'],
  ['workspace-db.backup.json', 'workspace-backup'],
  ['workspace-library-vault.json', 'library-vault'],
]);

let firestore;
let flushPromise;
const pendingWrites = new Map();

export function isFirestorePersistenceEnabled() {
  return process.env.AUTOTDS_PERSISTENCE?.toLowerCase() === 'firestore';
}

function getFirestore() {
  if (firestore) return firestore;

  const projectId = process.env.FIRESTORE_PROJECT_ID
    || process.env.GOOGLE_CLOUD_PROJECT
    || process.env.GCLOUD_PROJECT;
  const databaseId = process.env.FIRESTORE_DATABASE_ID;
  if (!projectId || !databaseId) {
    throw new Error('Firestore persistence requires FIRESTORE_PROJECT_ID and FIRESTORE_DATABASE_ID.');
  }

  firestore = new Firestore({ projectId, databaseId });
  return firestore;
}

function getRecordRef(recordName) {
  return getFirestore().collection(STATE_COLLECTION).doc(recordName);
}

function getDigest(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function chunkBuffer(buffer) {
  const chunks = [];
  for (let offset = 0; offset < buffer.length; offset += CHUNK_BYTES) {
    chunks.push(buffer.subarray(offset, Math.min(offset + CHUNK_BYTES, buffer.length)));
  }
  if (chunks.length === 0) chunks.push(Buffer.alloc(0));
  return chunks;
}

async function removeGenerationChunks(recordRef, generation, chunkCount) {
  if (!generation || !Number.isInteger(chunkCount) || chunkCount < 1) return;

  try {
    const chunksRef = recordRef.collection('chunks');
    for (let offset = 0; offset < chunkCount; offset += MAX_BATCH_WRITES) {
      const batch = getFirestore().batch();
      const end = Math.min(offset + MAX_BATCH_WRITES, chunkCount);
      for (let index = offset; index < end; index += 1) {
        batch.delete(chunksRef.doc(`${generation}-${index}`));
      }
      await batch.commit();
    }
  } catch (error) {
    console.warn(`Could not clean up old Firestore chunks for ${recordRef.id}:`, error);
  }
}

async function writeSerializedRecord(recordName, serialized) {
  const recordRef = getRecordRef(recordName);
  const chunksRef = recordRef.collection('chunks');
  const oldSnapshot = await recordRef.get();
  const oldGeneration = oldSnapshot.exists ? oldSnapshot.get('generation') : null;
  const oldChunkCount = oldSnapshot.exists ? oldSnapshot.get('chunkCount') : null;
  const generation = crypto.randomUUID();
  const buffer = Buffer.from(serialized, 'utf8');
  const chunks = chunkBuffer(buffer);
  if (chunks.length > MAX_CHUNKS_PER_RECORD) {
    throw new Error(`Firestore record "${recordName}" exceeds the supported chunk count.`);
  }

  for (let offset = 0; offset < chunks.length; offset += MAX_BATCH_WRITES) {
    const batch = getFirestore().batch();
    chunks.slice(offset, offset + MAX_BATCH_WRITES).forEach((chunk, chunkOffset) => {
      const index = offset + chunkOffset;
      batch.set(chunksRef.doc(`${generation}-${index}`), {
        generation,
        index,
        payload: chunk.toString('base64'),
      });
    });
    await batch.commit();
  }

  const manifestBatch = getFirestore().batch();
  manifestBatch.set(recordRef, {
    schemaVersion: 1,
    generation,
    chunkCount: chunks.length,
    byteLength: buffer.length,
    sha256: getDigest(buffer),
    updatedAt: new Date().toISOString(),
  });
  await manifestBatch.commit();

  if (oldGeneration && oldGeneration !== generation) {
    await removeGenerationChunks(recordRef, oldGeneration, oldChunkCount);
  }
}

async function readSerializedRecord(recordName) {
  const recordRef = getRecordRef(recordName);
  const manifest = await recordRef.get();
  if (!manifest.exists) return null;

  const data = manifest.data();
  if (
    data.schemaVersion !== 1
    || typeof data.generation !== 'string'
    || !Number.isInteger(data.chunkCount)
    || data.chunkCount < 1
    || !Number.isInteger(data.byteLength)
    || typeof data.sha256 !== 'string'
  ) {
    throw new Error(`Firestore record "${recordName}" has an invalid manifest.`);
  }

  const orderedChunks = new Array(data.chunkCount);
  const chunksRef = recordRef.collection('chunks');
  for (let offset = 0; offset < data.chunkCount; offset += MAX_BATCH_WRITES) {
    const end = Math.min(offset + MAX_BATCH_WRITES, data.chunkCount);
    const refs = [];
    for (let index = offset; index < end; index += 1) {
      refs.push(chunksRef.doc(`${data.generation}-${index}`));
    }
    const snapshots = await getFirestore().getAll(...refs);
    for (const snapshot of snapshots) {
      if (!snapshot.exists) {
        throw new Error(`Firestore record "${recordName}" is missing a chunk.`);
      }
      const chunk = snapshot.data();
      if (
        chunk.generation !== data.generation
        || !Number.isInteger(chunk.index)
        || chunk.index < offset
        || chunk.index >= end
        || snapshot.id !== `${data.generation}-${chunk.index}`
        || typeof chunk.payload !== 'string'
      ) {
        throw new Error(`Firestore record "${recordName}" contains an invalid chunk.`);
      }
      orderedChunks[chunk.index] = Buffer.from(chunk.payload, 'base64');
    }
  }

  const buffer = Buffer.concat(orderedChunks);
  if (buffer.length !== data.byteLength || getDigest(buffer) !== data.sha256) {
    throw new Error(`Firestore record "${recordName}" failed its integrity check.`);
  }
  return buffer.toString('utf8');
}

export function persistentRecordForFile(filePath) {
  return RECORD_BY_FILE_NAME.get(path.basename(filePath)) || null;
}

export function queuePersistentJson(recordName, serialized) {
  if (!isFirestorePersistenceEnabled()) return;
  pendingWrites.set(recordName, serialized);
}

export async function flushPersistentWrites() {
  if (!isFirestorePersistenceEnabled()) return;
  if (flushPromise) return flushPromise;

  flushPromise = (async () => {
    while (pendingWrites.size > 0) {
      const [recordName, serialized] = pendingWrites.entries().next().value;
      pendingWrites.delete(recordName);
      try {
        await writeSerializedRecord(recordName, serialized);
      } catch (error) {
        if (!pendingWrites.has(recordName)) {
          pendingWrites.set(recordName, serialized);
        }
        throw error;
      }
    }
  })();

  try {
    await flushPromise;
  } finally {
    flushPromise = null;
  }
}

export async function hydratePersistentJsonFile(recordName, filePath) {
  if (!isFirestorePersistenceEnabled()) return false;

  const serialized = await readSerializedRecord(recordName);
  if (serialized === null) return false;

  fs.mkdirSync(path.dirname(filePath), { recursive: true, mode: 0o700 });
  const temporaryPath = `${filePath}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(temporaryPath, serialized, { mode: 0o600 });
  fs.renameSync(temporaryPath, filePath);
  return true;
}

export async function hasPersistentRecord(recordName) {
  if (!isFirestorePersistenceEnabled()) return false;
  const snapshot = await getRecordRef(recordName).get();
  return snapshot.exists;
}

export async function readPersistentRecord(recordName) {
  if (!isFirestorePersistenceEnabled()) {
    throw new Error('Firestore persistence is not enabled.');
  }
  const serialized = await readSerializedRecord(recordName);
  return serialized === null ? null : JSON.parse(serialized);
}

export async function writePersistentRecord(recordName, value) {
  if (!isFirestorePersistenceEnabled()) {
    throw new Error('Firestore persistence is not enabled.');
  }
  await writeSerializedRecord(recordName, JSON.stringify(value, null, 2));
}
