const fs = require('fs');
let code = fs.readFileSync('src/components/Library/TdsLibraryView.tsx', 'utf8');

if (!code.includes('fetchSavedDocumentsFromFirestore')) {
  code = code.replace(/getSavedDocuments,\n\s*saveDocumentToLibrary/, "getSavedDocuments,\n  saveDocumentToLibrary,\n  fetchSavedDocumentsFromFirestore");
}

let fetchLib = `const fetchLibrary = async () => {
    setLoading(true);
    try {
      let allDocs = await fetchSavedDocumentsFromFirestore();
      
      if (!allDocs || allDocs.length === 0) {
        allDocs = getSavedDocuments();
        try {
          const idbDocs = await idbGet<TdsDocument[]>(STORAGE_KEYS.SAVED_DOCUMENTS);
          if (idbDocs && idbDocs.length > 0) {
            allDocs = idbDocs;
          }
        } catch (e) {
          console.warn('Failed to fetch from IndexedDB:', e);
        }
      }
      
      const docs: TdsDocument[] = [];
      const trash: TdsDocument[] = [];
      
      allDocs.forEach((d) => {
        if (d.id && !d.id.startsWith('active_')) {
          if (d.isDeleted) {
            trash.push(d);
          } else {
            docs.push(d);
          }
        }
      });
      
      // Sort by last modified descending
      docs.sort((a, b) => new Date(b.lastModified).getTime() - new Date(a.lastModified).getTime());
      trash.sort((a, b) => new Date(b.lastModified).getTime() - new Date(a.lastModified).getTime());
      
      setDocuments(docs);
      setTrashBin(trash);
    } catch (err) {
      console.error("Error fetching library from storage:", err);
    } finally {
      setLoading(false);
    }
  };`;

code = code.replace(/const fetchLibrary = async \(\) => \{[\s\S]*?finally \{\n\s*setLoading\(false\);\n\s*\}\n\s*\};/, fetchLib);
fs.writeFileSync('src/components/Library/TdsLibraryView.tsx', code);
