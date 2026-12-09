const fs = require('fs');
let code = fs.readFileSync('src/components/Materials/MaterialMaster.tsx', 'utf8');

let toggleBtn = `
            {/* Trash Toggle */}
            <button
              type="button"
              onClick={() => setShowTrash(!showTrash)}
              className={\`font-medium text-xs px-3.5 py-2 rounded-lg flex items-center gap-2 transition-colors cursor-pointer shadow-xs \${
                showTrash
                  ? 'border border-[#f85149] bg-[#f85149]/10 text-[#f85149]'
                  : 'border border-[#21262d] hover:bg-[#21262d] text-[#c9d1d9]'
              }\`}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{showTrash ? 'View Active' : 'Trash'}</span>
            </button>
            
            {/* Add Material Button */}
`;

code = code.replace("{/* Add Material Button */}", toggleBtn);
fs.writeFileSync('src/components/Materials/MaterialMaster.tsx', code);
