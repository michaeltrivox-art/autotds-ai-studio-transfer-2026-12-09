const fs = require('fs');
let code = fs.readFileSync('src/components/Materials/MaterialMaster.tsx', 'utf8');

// Add showTrash state
code = code.replace(
  "const [view1to1Mode, setView1to1Mode] = useState(false);",
  "const [view1to1Mode, setView1to1Mode] = useState(false);\n  const [showTrash, setShowTrash] = useState(false);"
);

// Fix handleDelete to handleSoftDelete, handleRestore, handlePermanentDelete
let deleteCode = `
  // Soft Delete Material
  const handleSoftDelete = (id: string, code: string) => {
    if (confirm(\`Move material "\${code}" to trash?\`)) {
      const updated = materials.map((m) => m.id === id ? { ...m, isDeleted: true } : m);
      onUpdateMaterials(updated);
      setImportNotification(\`Moved to trash: \${code}\`);
      setTimeout(() => setImportNotification(null), 3000);
    }
  };

  // Restore Material
  const handleRestore = (id: string, code: string) => {
    const updated = materials.map((m) => m.id === id ? { ...m, isDeleted: false } : m);
    onUpdateMaterials(updated);
    setImportNotification(\`Restored material: \${code}\`);
    setTimeout(() => setImportNotification(null), 3000);
  };

  // Permanent Delete Material
  const handlePermanentDelete = (id: string, code: string) => {
    if (confirm(\`Permanently delete material "\${code}"? This cannot be undone.\`)) {
      onUpdateMaterials(materials.filter((m) => m.id !== id));
      setImportNotification(\`Permanently deleted: \${code}\`);
      setTimeout(() => setImportNotification(null), 3000);
    }
  };
`;

code = code.replace(
  /\/\/ Delete Material[\s\S]*?setTimeout\(\(\) => setImportNotification\(null\), 3000\);\n\s*\}\n\s*\};/,
  deleteCode.trim()
);

// Update filtering to account for showTrash
code = code.replace(
  "const filteredMaterials = useMemo(() => {",
  `const filteredMaterials = useMemo(() => {\n    const baseMaterials = materials.filter(m => showTrash ? m.isDeleted : !m.isDeleted);`
);
code = code.replace(
  /return materials\.filter\(\(m\) => \{/,
  "return baseMaterials.filter((m) => {"
);

// Replace handleDelete calls with conditional render for Trash actions
// We'll use a regex to inject the Restore/Permanent delete buttons when in trash mode
let actionsCode = `
                            <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                              {!showTrash ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleViewDetails(item)}
                                    className="p-1.5 hover:text-[#58a6ff] hover:bg-[#21262d] rounded-md transition-colors cursor-pointer"
                                    title="View details"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleEdit(item)}
                                    className="p-1.5 hover:text-[#58a6ff] hover:bg-[#21262d] rounded-md transition-colors cursor-pointer"
                                    title="Edit material"
                                  >
                                    <Edit2 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDuplicate(item)}
                                    className="p-1.5 hover:text-[#f59e0b] hover:bg-[#21262d] rounded-md transition-colors cursor-pointer"
                                    title="Duplicate row"
                                  >
                                    <Copy className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleSoftDelete(item.id, item.code)}
                                    className="p-1.5 hover:text-[#f85149] hover:bg-[#21262d] rounded-md transition-colors cursor-pointer"
                                    title="Move to trash"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleRestore(item.id, item.code)}
                                    className="p-1.5 hover:text-[#3fb950] hover:bg-[#21262d] rounded-md transition-colors cursor-pointer flex items-center gap-1"
                                    title="Restore material"
                                  >
                                    Restore
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handlePermanentDelete(item.id, item.code)}
                                    className="p-1.5 hover:text-[#f85149] hover:bg-[#21262d] rounded-md transition-colors cursor-pointer flex items-center gap-1"
                                    title="Delete permanently"
                                  >
                                    Delete Forever
                                  </button>
                                </>
                              )}
                            </div>
`;

code = code.replace(
  /<div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">[\s\S]*?<\/div>/g,
  actionsCode.trim()
);

fs.writeFileSync('src/components/Materials/MaterialMaster.tsx', code);
