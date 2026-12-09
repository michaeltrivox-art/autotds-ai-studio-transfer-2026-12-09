const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf8');

let handlers = `
  const handleSoftDeleteSavedDoc = async (doc: TdsDocument) => {
    if (!confirm(\`Move TDS "\${doc.title}" to trash?\`)) return;
    const updated = { ...doc, isDeleted: true, lastModified: new Date().toISOString() };
    const updatedDocs = await saveDocumentToLibrary(updated);
    setSavedDocuments(updatedDocs);
  };

  const handleRestoreSavedDoc = async (doc: TdsDocument) => {
    const updated = { ...doc, isDeleted: false, lastModified: new Date().toISOString() };
    const updatedDocs = await saveDocumentToLibrary(updated);
    setSavedDocuments(updatedDocs);
  };

  const handleDeleteSavedDoc = async (id: string) => {
    if (!confirm('Permanently delete this TDS document? This cannot be undone.')) return;
    const updatedDocs = await deleteSavedDocument(id);
    setSavedDocuments(updatedDocs);
  };
`;

code = code.replace(
  /const handleDeleteSavedDoc = async \(id: string\) => \{[\s\S]*?setSavedDocuments\(updatedDocs\);\n\s*\};/,
  handlers.trim()
);

code = code.replace(
  /onDeleteDocument=\{handleDeleteSavedDoc\}/,
  "onSoftDelete={handleSoftDeleteSavedDoc}\n          onRestore={handleRestoreSavedDoc}\n          onPermanentDelete={handleDeleteSavedDoc}"
);

fs.writeFileSync('src/App.tsx', code);
