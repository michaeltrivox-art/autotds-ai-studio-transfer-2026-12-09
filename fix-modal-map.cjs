const fs = require('fs');
let code = fs.readFileSync('src/components/SavedSheets/SavedDocumentsModal.tsx', 'utf8');

code = code.replace(
  "savedDocuments.map((doc, idx) => {",
  "currentList.map((doc, idx) => {"
);

code = code.replace(
  "{savedDocuments.length} Saved {savedDocuments.length === 1 ? 'Sheet' : 'Sheets'}",
  "{currentList.length} Saved {currentList.length === 1 ? 'Sheet' : 'Sheets'} {showTrash ? 'in Trash' : ''}"
);

code = code.replace(
  "{savedDocuments.length === 0 ?",
  "{currentList.length === 0 ?"
);

// We need to inject the buttons that I wrote. Let's find where they belong:
let buttonsReplace = `
                  <div className="flex items-center gap-1.5 shrink-0">
                    {!showTrash ? (
                      <>
                        {!isCurrent && (
                          <button
                            type="button"
                            onClick={() => onLoadDocument(doc)}
                            className="px-2.5 py-1.5 bg-neutral-900 hover:bg-neutral-800 text-white rounded-md text-xs font-semibold"
                          >
                            Open
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDuplicate(doc)}
                          className="p-1.5 text-neutral-500 hover:text-emerald-700 hover:bg-emerald-50 rounded-md transition-colors"
                          title="Duplicate"
                        >
                          {copiedId === doc.id ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => exportTdsToExcel(doc)}
                          className="p-1.5 text-neutral-500 hover:text-emerald-700 hover:bg-emerald-50 rounded-md transition-colors"
                          title="Export to Excel"
                        >
                          <FileSpreadsheet className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onSoftDelete(doc)}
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
                          onClick={() => onRestore(doc)}
                          className="px-2.5 py-1.5 bg-emerald-100 hover:bg-emerald-200 text-emerald-800 rounded-md text-xs font-semibold"
                        >
                          Restore
                        </button>
                        <button
                          type="button"
                          onClick={() => onPermanentDelete(doc.id)}
                          className="p-1.5 text-rose-500 hover:text-white hover:bg-rose-500 rounded-md transition-colors"
                          title="Delete Forever"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })
`;

code = code.replace(
  /<div className="flex items-center gap-1\.5 shrink-0">[\s\S]*?<\/div>\s*<\/div>\s*\);\s*\}\)/,
  buttonsReplace.trim()
);

fs.writeFileSync('src/components/SavedSheets/SavedDocumentsModal.tsx', code);
