const fs = require('fs');
let view = fs.readFileSync('src/components/Library/TdsLibraryView.tsx', 'utf8');
view = view.replace(/d\.metadata\.find/g, "(d.metadata || []).find");
view = view.replace(/docItem\.metadata\.find/g, "(docItem.metadata || []).find");
fs.writeFileSync('src/components/Library/TdsLibraryView.tsx', view);

let modal = fs.readFileSync('src/components/SavedSheets/SavedDocumentsModal.tsx', 'utf8');
modal = modal.replace(/doc\.metadata\.find/g, "(doc.metadata || []).find");
fs.writeFileSync('src/components/SavedSheets/SavedDocumentsModal.tsx', modal);
