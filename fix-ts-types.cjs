const fs = require('fs');
let code = fs.readFileSync('src/types.ts', 'utf8');
code = code.replace(/isDeleted\?: boolean;\n\s*isDeleted\?: boolean;/g, 'isDeleted?: boolean;');
fs.writeFileSync('src/types.ts', code);
