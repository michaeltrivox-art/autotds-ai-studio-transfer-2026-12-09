const fs = require('fs');
let code = fs.readFileSync('src/components/Materials/MaterialMaster.tsx', 'utf8');

// There are multiple instances of the actions div in MaterialMaster depending on the view mode
// Let's replace ALL instances of the actions cell

let newActionsCell = `
                            <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                              {!showTrash ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => setViewingItem(item)}
                                    className="p-1.5 hover:text-[#58a6ff] hover:bg-[#21262d] rounded-md transition-colors cursor-pointer"
                                    title="View details"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleOpenEditModal(item)}
                                    className="p-1.5 hover:text-[#3fb950] hover:bg-[#21262d] rounded-md transition-colors cursor-pointer"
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

code = code.replace(/<div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">[\s\S]*?<\/div>/g, newActionsCell.trim());

fs.writeFileSync('src/components/Materials/MaterialMaster.tsx', code);
