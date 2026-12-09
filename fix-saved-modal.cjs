const fs = require('fs');
let code = fs.readFileSync('src/components/SavedSheets/SavedDocumentsModal.tsx', 'utf8');

if (!code.includes('showTrash')) {
  // Add trash toggling and actions to SavedDocumentsModal
  
  let newProps = `  onSaveCurrent: () => void;
  onSoftDelete: (doc: TdsDocument) => void;
  onRestore: (doc: TdsDocument) => void;
  onPermanentDelete: (id: string) => void;
  onDuplicateDocument: (doc: TdsDocument) => void;`;

  code = code.replace(
    /onSaveCurrent: \(\) => void;\n\s*onDeleteDocument: \(id: string\) => void;\n\s*onDuplicateDocument: \(doc: TdsDocument\) => void;/,
    newProps
  );

  code = code.replace(
    /onSaveCurrent,\n\s*onDeleteDocument,\n\s*onDuplicateDocument,/,
    "onSaveCurrent,\n  onSoftDelete,\n  onRestore,\n  onPermanentDelete,\n  onDuplicateDocument,"
  );

  code = code.replace(
    "const [copiedId, setCopiedId] = useState<string | null>(null);",
    "const [copiedId, setCopiedId] = useState<string | null>(null);\n  const [showTrash, setShowTrash] = useState(false);\n  const activeDocs = savedDocuments.filter(d => !d.isDeleted).sort((a,b) => new Date(b.lastModified).getTime() - new Date(a.lastModified).getTime());\n  const trashDocs = savedDocuments.filter(d => d.isDeleted).sort((a,b) => new Date(b.lastModified).getTime() - new Date(a.lastModified).getTime());\n  const currentList = showTrash ? trashDocs : activeDocs;"
  );

  code = code.replace(
    /savedDocuments\.map\(\(docItem\) => \(/,
    "currentList.map((docItem) => ("
  );

  let newButtons = `
              <div className="flex items-center gap-1">
                {!showTrash ? (
                  <>
                    <button
                      type="button"
                      onClick={() => handleDuplicate(docItem)}
                      className="p-1.5 text-neutral-500 hover:text-emerald-700 hover:bg-emerald-50 rounded-md transition-colors"
                      title="Duplicate"
                    >
                      {copiedId === docItem.id ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => exportTdsToExcel(docItem)}
                      className="p-1.5 text-neutral-500 hover:text-emerald-700 hover:bg-emerald-50 rounded-md transition-colors"
                      title="Export to Excel"
                    >
                      <FileSpreadsheet className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onSoftDelete(docItem)}
                      className="p-1.5 text-neutral-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors"
                      title="Move to Trash"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => onRestore(docItem)}
                      className="p-1.5 px-3 bg-emerald-100 hover:bg-emerald-200 text-emerald-800 rounded-md text-xs font-semibold"
                    >
                      Restore
                    </button>
                    <button
                      type="button"
                      onClick={() => onPermanentDelete(docItem.id)}
                      className="p-1.5 text-rose-500 hover:text-white hover:bg-rose-500 rounded-md transition-colors"
                      title="Delete Forever"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>
`;

  code = code.replace(
    /<div className="flex items-center gap-1">[\s\S]*?<\/div>\s*<\/div>\s*<\/div>\s*\)\)\s*}/,
    newButtons.trim() + "\n            </div>\n          </div>\n        ))\n      }"
  );

  let trashToggleBtn = `
          <button
            type="button"
            onClick={() => setShowTrash(!showTrash)}
            className={\`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors \${showTrash ? 'bg-rose-100 text-rose-700' : 'bg-neutral-100 hover:bg-neutral-200 text-neutral-700'}\`}
          >
            {showTrash ? 'View Active' : 'Trash'}
          </button>
          <button
`;

  code = code.replace(
    /<button\s*type="button"\s*onClick=\{onClose\}/,
    trashToggleBtn.trim() + "\n          type=\"button\"\n          onClick={onClose}"
  );

  fs.writeFileSync('src/components/SavedSheets/SavedDocumentsModal.tsx', code);
}
