const fs = require('fs');
let code = fs.readFileSync('src/utils/storage.ts', 'utf8');

if (!code.includes("import { doc, setDoc, collection, getDocs, deleteDoc, getDoc } from 'firebase/firestore'")) {
  code = code.replace(/import { doc, setDoc.*? } from 'firebase\/firestore';/, "import { doc, setDoc, collection, getDocs, deleteDoc, getDoc } from 'firebase/firestore';");
}

let syncCode = `
export const fetchMaterialsFromFirestore = async (): Promise<MaterialItem[] | null> => {
  if (!auth?.currentUser?.uid) return null;
  try {
    const d = await getDoc(doc(db, 'materials', auth.currentUser.uid));
    if (d.exists()) return d.data().items as MaterialItem[];
  } catch (err) { console.error(err); }
  return null;
};

export const fetchBodyPartsFromFirestore = async (): Promise<BodyPartItem[] | null> => {
  if (!auth?.currentUser?.uid) return null;
  try {
    const d = await getDoc(doc(db, 'bodyParts', auth.currentUser.uid));
    if (d.exists()) return d.data().items as BodyPartItem[];
  } catch (err) { console.error(err); }
  return null;
};

export const fetchProcessesFromFirestore = async (): Promise<ProcessItem[] | null> => {
  if (!auth?.currentUser?.uid) return null;
  try {
    const d = await getDoc(doc(db, 'processes', auth.currentUser.uid));
    if (d.exists()) return d.data().items as ProcessItem[];
  } catch (err) { console.error(err); }
  return null;
};

export const fetchSettingsFromFirestore = async (): Promise<AppSettings | null> => {
  if (!auth?.currentUser?.uid) return null;
  try {
    const d = await getDoc(doc(db, 'settings', auth.currentUser.uid));
    if (d.exists()) return d.data() as AppSettings;
  } catch (err) { console.error(err); }
  return null;
};

export const fetchTdsWorkbookFromFirestore = async (): Promise<TdsDocument[] | null> => {
  if (!auth?.currentUser?.uid) return null;
  try {
    const d = await getDoc(doc(db, 'tdsDocuments', 'active_' + auth.currentUser.uid));
    if (d.exists()) return d.data().sheets as TdsDocument[];
  } catch (err) { console.error(err); }
  return null;
};
`;

code = code.replace(/export const getMaterials =/, syncCode + "\nexport const getMaterials =");

// Fix saveMaterials
code = code.replace(/(localStorage\.setItem\(STORAGE_KEYS\.MATERIALS, JSON\.stringify\(compact\)\);\n\s*\} catch \{\n\s*\/\/ Gracefully silent[\s\S]*?\}\n\s*\})/, `$1\n  if (auth?.currentUser?.uid) {
    setDoc(doc(db, 'materials', auth.currentUser.uid), { items: sanitized }, { merge: true }).catch(e => console.error(e));
  }`);

// Fix saveBodyParts
code = code.replace(/(localStorage\.setItem\(STORAGE_KEYS\.BODY_PARTS, JSON\.stringify\(sanitized\)\);\n\s*\} catch \{\n\s*\/\/ Graceful fallback\n\s*\})/, `$1\n  if (auth?.currentUser?.uid) {
    setDoc(doc(db, 'bodyParts', auth.currentUser.uid), { items: sanitized }, { merge: true }).catch(e => console.error(e));
  }`);

// Fix saveProcesses
code = code.replace(/(localStorage\.setItem\(STORAGE_KEYS\.PROCESSES, JSON\.stringify\(sanitized\)\);\n\s*\} catch \{\n\s*\/\/ Graceful fallback\n\s*\})/, `$1\n  if (auth?.currentUser?.uid) {
    setDoc(doc(db, 'processes', auth.currentUser.uid), { items: sanitized }, { merge: true }).catch(e => console.error(e));
  }`);

// Fix saveAppSettings
code = code.replace(/(localStorage\.setItem\(STORAGE_KEYS\.SETTINGS, JSON\.stringify\(settings\)\);\n\s*\} catch \{\n\s*\/\/ Graceful fallback\n\s*\})/, `$1\n  if (auth?.currentUser?.uid) {
    setDoc(doc(db, 'settings', auth.currentUser.uid), settings, { merge: true }).catch(e => console.error(e));
  }`);

fs.writeFileSync('src/utils/storage.ts', code);
