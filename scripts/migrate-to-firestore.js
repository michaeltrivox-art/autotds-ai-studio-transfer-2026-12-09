import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import dotenv from 'dotenv';
import {
  hasPersistentRecord,
  isFirestorePersistenceEnabled,
  readPersistentRecord,
  writePersistentRecord,
} from '../server/persistentStore.js';

dotenv.config({ path: '.env.local', quiet: true });
dotenv.config({ quiet: true });

process.env.AUTOTDS_PERSISTENCE = 'firestore';
process.env.FIRESTORE_PROJECT_ID ||= 'gen-lang-client-0999040100';
process.env.FIRESTORE_DATABASE_ID ||= 'ai-studio-autotdstechnical-11ac8ddc-1ca2-4768-91ad-71af73b9d432';

function readJsonFile(filePath, recordName) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Required source file for "${recordName}" was not found: ${filePath}`);
  }
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (error) {
    throw new Error(`Could not parse source file for "${recordName}": ${error.message}`);
  }
}

function validateSourceRecord(recordName, value) {
  if (!value || typeof value !== 'object') {
    throw new Error(`The source record "${recordName}" must be a JSON object or array.`);
  }

  if (recordName === 'workspace' || recordName === 'workspace-backup') {
    if (!Array.isArray(value.savedDocuments) || !Array.isArray(value.revisions)) {
      throw new Error(`The source record "${recordName}" is missing library or version-history data.`);
    }
  } else if (recordName === 'library-vault') {
    if (!value.protectedDocuments || !Array.isArray(value.revisions)) {
      throw new Error('The library vault source is missing protected documents or revisions.');
    }
  } else if (recordName === 'rbac') {
    if (!Array.isArray(value.users) || !Array.isArray(value.roles)) {
      throw new Error('The RBAC source is missing users or roles.');
    }
  } else if (recordName === 'audit' && !Array.isArray(value)) {
    throw new Error('The audit log source must be a JSON array.');
  } else if (recordName === 'credentials') {
    if (
      typeof value.username !== 'string'
      || typeof value.salt !== 'string'
      || typeof value.passwordHash !== 'string'
      || typeof value.sessionSecret !== 'string'
      || !Number.isInteger(value.version)
    ) {
      throw new Error('The login credentials source is invalid.');
    }
  }
}

async function main() {
  if (!isFirestorePersistenceEnabled()) {
    throw new Error('Firestore persistence could not be initialized.');
  }

  const sourceDir = path.resolve(
    process.argv[2] || process.env.AUTOTDS_MIGRATION_SOURCE || '1234',
  );
  const records = [
    ['workspace', path.join(sourceDir, 'workspace-db.json')],
    ['workspace-backup', path.join(sourceDir, 'workspace-db.json.backup.json')],
    ['library-vault', path.join(sourceDir, 'workspace-library-vault.json')],
    ['rbac', path.join(sourceDir, 'rbac-store.json')],
    ['audit', path.join(sourceDir, 'rbac-audit.json')],
  ].map(([recordName, filePath]) => {
    const value = readJsonFile(filePath, recordName);
    validateSourceRecord(recordName, value);
    return [recordName, value];
  });

  const authDataDir = process.env.AUTOTDS_DATA_DIR
    ? path.resolve(process.env.AUTOTDS_DATA_DIR)
    : path.join(process.env.LOCALAPPDATA || os.homedir(), 'AutoTDS');
  const credentialPath = process.env.AUTOTDS_AUTH_FILE
    || path.join(authDataDir, 'login-credentials.json');
  if (fs.existsSync(credentialPath)) {
    const credentials = readJsonFile(credentialPath, 'credentials');
    validateSourceRecord('credentials', credentials);
    records.push(['credentials', credentials]);
  } else if (!process.argv.includes('--use-default-login')) {
    throw new Error(
      'The login credentials file is missing. Locate it or explicitly pass --use-default-login.',
    );
  }

  if (process.argv.includes('--validate-only')) {
    for (const [recordName, value] of records) {
      const serialized = JSON.stringify(value);
      let itemCount = null;
      if (recordName === 'workspace' || recordName === 'workspace-backup') {
        itemCount = value.savedDocuments.length;
      } else if (recordName === 'library-vault') {
        itemCount = Object.keys(value.protectedDocuments).length;
      } else if (recordName === 'rbac') {
        itemCount = value.users.length;
      } else if (recordName === 'audit') {
        itemCount = value.length;
      }
      console.log(
        `Validated ${recordName}: ${Buffer.byteLength(serialized, 'utf8')} bytes`
        + (itemCount === null ? '' : `, ${itemCount} records`),
      );
    }
    if (!records.some(([recordName]) => recordName === 'credentials')) {
      console.log('Validated: default login will be initialized on first startup.');
    }
    return;
  }

  const existing = new Map();
  for (const [recordName, value] of records) {
    if (await hasPersistentRecord(recordName)) {
      const current = await readPersistentRecord(recordName);
      if (!isDeepStrictEqual(current, value)) {
        throw new Error(
          `Firestore already contains a different "${recordName}" record. No records were overwritten.`,
        );
      }
      existing.set(recordName, true);
    }
  }

  for (const [recordName, value] of records) {
    if (existing.has(recordName)) continue;
    await writePersistentRecord(recordName, value);
    console.log(`Migrated ${recordName}.`);
  }

  for (const [recordName, value] of records) {
    const stored = await readPersistentRecord(recordName);
    if (!isDeepStrictEqual(stored, value)) {
      throw new Error(`Firestore verification failed for "${recordName}".`);
    }
  }

  console.log(`Verified ${records.length} persistent Firestore records.`);
  if (!records.some(([recordName]) => recordName === 'credentials')) {
    console.log('The confirmed default login will be initialized and persisted at first startup.');
  }
}

main().catch((error) => {
  console.error('Firestore migration failed:', error.message);
  process.exitCode = 1;
});
