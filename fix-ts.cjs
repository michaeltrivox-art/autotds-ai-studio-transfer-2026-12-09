const fs = require('fs');
let code = fs.readFileSync('src/types.ts', 'utf8');
code = code.replace(/isDeleted\?: boolean;\n\s*isDeleted\?: boolean;/, 'isDeleted?: boolean;');
fs.writeFileSync('src/types.ts', code);

let mmCode = fs.readFileSync('src/components/Materials/MaterialMaster.tsx', 'utf8');
mmCode = mmCode.replace(/onClick=\{.*?handleDelete\(item\.id, item\.code\)\}/g, "onClick={() => handleSoftDelete(item.id, item.code)}");
fs.writeFileSync('src/components/Materials/MaterialMaster.tsx', mmCode);
