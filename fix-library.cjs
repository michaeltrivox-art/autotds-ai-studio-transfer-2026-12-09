const fs = require('fs');
let code = fs.readFileSync('src/utils/storage.ts', 'utf8');

if (!code.includes("import { collection, getDocs, deleteDoc } from 'firebase/firestore'")) {
  code = code.replace("import { doc, setDoc }", "import { doc, setDoc, collection, getDocs, deleteDoc }");
}

let newFunctions = `
export const fetchSavedDocumentsFromFirestore = async (): Promise<TdsDocument[]> => {
  if (!auth?.currentUser?.uid) return [];
  try {
    const snapshot = await getDocs(collection(db, 'tdsDocuments'));
    const docs = snapshot.docs.map(d => d.data() as TdsDocument).filter(d => d.ownerId === auth.currentUser.uid);
    return docs;
  } catch (err) {
    console.error("Error fetching from Firestore", err);
    return [];
  }
};

export const saveDocumentToLibrary = async (docObj: TdsDocument): Promise<TdsDocument[]> => {
  let docs = getSavedDocuments();
  try {
    const idbDocs = await idbGet<TdsDocument[]>(STORAGE_KEYS.SAVED_DOCUMENTS);
    if (idbDocs && idbDocs.length > 0) docs = idbDocs;
  } catch {}

  const index = docs.findIndex((d) => d.id === docObj.id);
  const updatedDoc = { ...docObj, lastModified: new Date().toISOString() };

  let newDocs: TdsDocument[];
  if (index >= 0) {
    newDocs = [...docs];
    newDocs[index] = updatedDoc;
  } else {
    newDocs = [updatedDoc, ...docs];
  }

  await idbSet(STORAGE_KEYS.SAVED_DOCUMENTS, newDocs).catch(() => {});

  try {
    localStorage.setItem(STORAGE_KEYS.SAVED_DOCUMENTS, JSON.stringify(newDocs));
  } catch {}
  
  if (auth?.currentUser?.uid) {
    try {
      const payload = { ...updatedDoc, ownerId: auth.currentUser.uid };
      await setDoc(doc(db, 'tdsDocuments', updatedDoc.id), payload, { merge: true });
    } catch (err) {
      console.error("Firestore sync failed:", err);
    }
  }

  return newDocs;
};

export const deleteSavedDocument = async (id: string): Promise<TdsDocument[]> => {
  let docs = getSavedDocuments();
  try {
    const idbDocs = await idbGet<TdsDocument[]>(STORAGE_KEYS.SAVED_DOCUMENTS);
    if (idbDocs && idbDocs.length > 0) docs = idbDocs;
  } catch {}

  docs = docs.filter((d) => d.id !== id);
  await idbSet(STORAGE_KEYS.SAVED_DOCUMENTS, docs).catch(() => {});
  try {
    localStorage.setItem(STORAGE_KEYS.SAVED_DOCUMENTS, JSON.stringify(docs));
  } catch {}
  
  if (auth?.currentUser?.uid) {
    try {
      await deleteDoc(doc(db, 'tdsDocuments', id));
    } catch (err) {
      console.error("Firestore delete failed:", err);
    }
  }

  return docs;
};
`;

code = code.replace(/export const saveDocumentToLibrary =[\s\S]*?return docs;\n};/, newFunctions.trim());
fs.writeFileSync('src/utils/storage.ts', code);
