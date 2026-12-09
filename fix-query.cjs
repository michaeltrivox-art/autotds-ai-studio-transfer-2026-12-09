const fs = require('fs');
let code = fs.readFileSync('src/utils/storage.ts', 'utf8');

if (!code.includes("import { query, where }")) {
  code = code.replace(/collection, getDocs, deleteDoc, getDoc } from 'firebase\/firestore'/, "collection, getDocs, deleteDoc, getDoc, query, where } from 'firebase/firestore'");
}

let newQuery = `export const fetchSavedDocumentsFromFirestore = async (): Promise<TdsDocument[]> => {
  if (!auth?.currentUser?.uid) return [];
  try {
    const q = query(collection(db, 'tdsDocuments'), where('ownerId', '==', auth.currentUser.uid));
    const snapshot = await getDocs(q);
    return snapshot.docs.map(d => d.data() as TdsDocument);
  } catch (err) {
    console.error("Error fetching from Firestore", err);
    return [];
  }
};`;

code = code.replace(/export const fetchSavedDocumentsFromFirestore =[\s\S]*?return \[\];\n  \}\n\};/, newQuery);
fs.writeFileSync('src/utils/storage.ts', code);
