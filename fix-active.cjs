const fs = require('fs');
let code = fs.readFileSync('src/utils/storage.ts', 'utf8');

code = code.replace(/doc\(db, 'tdsDocuments', uid\)/g, "doc(db, 'tdsDocuments', 'active_' + uid)");
fs.writeFileSync('src/utils/storage.ts', code);
