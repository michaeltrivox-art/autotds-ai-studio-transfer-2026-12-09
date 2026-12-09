const fs = require('fs');
let code = fs.readFileSync('src/utils/storage.ts', 'utf8');

if (!code.includes('import { db, auth }')) {
  code = `import { db, auth } from '../lib/firebase';\nimport { doc, setDoc } from 'firebase/firestore';\n` + code;
}

const newSave = `export const saveTdsWorkbook = (sheets: TdsDocument[]): void => {
  if (!sheets || sheets.length === 0) return;
  cachedTdsWorkbook = sheets;
  idbSet(STORAGE_KEYS.TDS_WORKBOOK, sheets).catch(() => {});

  try {
    localStorage.setItem(STORAGE_KEYS.TDS_WORKBOOK, JSON.stringify(sheets));
  } catch {
    try {
      const lightSheets = sheets.map((s) => ({
        ...s,
        artworkUrl: s.artworkUrl && s.artworkUrl.length > 50000 ? null : s.artworkUrl,
        images: s.images?.map(img => img.url.length > 50000 ? { ...img, url: '' } : img) || [],
      }));
      localStorage.setItem(STORAGE_KEYS.TDS_WORKBOOK, JSON.stringify(lightSheets));
    } catch {
      // IndexedDB retains full
    }
  }

  // Firestore Persistence Sync
  if (auth?.currentUser?.uid) {
    const uid = auth.currentUser.uid;
    const payload = {
      sheets: sheets.map((s) => ({
        ...s,
        // Optional: trim extremely large image strings if you are hitting 1MB document limits
      })),
      updatedAt: new Date().toISOString(),
      ownerId: uid
    };
    // We save to a unique document per user. If the payload is too large, we might need collection. 
    // For now, let's just dump it in tdsDocuments/uid
    setDoc(doc(db, 'tdsDocuments', uid), payload, { merge: true }).catch(err => {
      console.error("Firestore sync failed:", err);
    });
  }
};`

code = code.replace(/export const saveTdsWorkbook =.*?};\n/s, newSave + '\n');
fs.writeFileSync('src/utils/storage.ts', code);
