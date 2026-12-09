const fs = require('fs');
let code = fs.readFileSync('src/components/Library/TdsLibraryView.tsx', 'utf8');
code = code.replace("saveDocumentToLibrary, deleteSavedDocument, idbGet", "saveDocumentToLibrary, fetchSavedDocumentsFromFirestore, deleteSavedDocument, idbGet");
fs.writeFileSync('src/components/Library/TdsLibraryView.tsx', code);
