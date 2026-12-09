const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf8');

const importsToAdd = [
  'fetchMaterialsFromFirestore',
  'fetchBodyPartsFromFirestore',
  'fetchProcessesFromFirestore',
  'fetchSettingsFromFirestore',
  'fetchTdsWorkbookFromFirestore',
  'fetchSavedDocumentsFromFirestore'
];

importsToAdd.forEach(imp => {
  if (!code.includes(imp)) {
    code = code.replace("STORAGE_KEYS,", `STORAGE_KEYS,\n  ${imp},`);
  }
});

fs.writeFileSync('src/App.tsx', code);
