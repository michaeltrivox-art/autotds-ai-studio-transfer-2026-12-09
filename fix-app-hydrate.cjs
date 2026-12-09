const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf8');

let hydrateCode = `// Hydrate from Firestore & IndexedDB on startup
  useEffect(() => {
    const hydrate = async () => {
      try {
        const fbMaterials = await fetchMaterialsFromFirestore();
        if (fbMaterials && fbMaterials.length > 0) {
          setMaterials(fbMaterials);
        } else {
          const idbMat = await idbGet<MaterialItem[]>(STORAGE_KEYS.MATERIALS);
          if (idbMat && idbMat.length > 0) setMaterials(idbMat);
        }

        const fbSaved = await fetchSavedDocumentsFromFirestore();
        if (fbSaved && fbSaved.length > 0) {
          setSavedDocuments(fbSaved);
        } else {
          const idbSaved = await idbGet<TdsDocument[]>(STORAGE_KEYS.SAVED_DOCUMENTS);
          if (idbSaved && idbSaved.length > 0) setSavedDocuments(idbSaved);
        }

        const fbWorkbook = await fetchTdsWorkbookFromFirestore();
        if (fbWorkbook && fbWorkbook.length > 0) {
          setWorkbookSheets(fbWorkbook);
        } else {
          const idbWorkbook = await idbGet<TdsDocument[]>(STORAGE_KEYS.TDS_WORKBOOK);
          if (idbWorkbook && idbWorkbook.length > 0) setWorkbookSheets(idbWorkbook);
        }

        const fbBodyParts = await fetchBodyPartsFromFirestore();
        if (fbBodyParts && fbBodyParts.length > 0) setBodyParts(fbBodyParts);
        
        const fbProcesses = await fetchProcessesFromFirestore();
        if (fbProcesses && fbProcesses.length > 0) setProcesses(fbProcesses);
        
        const fbSettings = await fetchSettingsFromFirestore();
        if (fbSettings) setSettings(fbSettings);
      } catch (e) {
        console.error("Hydration failed", e);
      }
    };
    hydrate();
  }, []);`;

code = code.replace(/\/\/ Hydrate from IndexedDB on startup[\s\S]*?\}, \[\]\);/, hydrateCode);
fs.writeFileSync('src/App.tsx', code);
