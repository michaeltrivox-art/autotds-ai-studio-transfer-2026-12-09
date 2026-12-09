const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf8');

let newProps = `          <TdsLibraryView
            currentDocument={currentDocument}
            savedDocuments={savedDocuments}
            onLoadDocument={(doc) => {
              const loadedSheets = [doc];
              setWorkbookSheets(loadedSheets);
              saveTdsWorkbook(loadedSheets);
              setActiveSheetIndex(0);
              setActiveTab('tds');
            }}
            onSoftDelete={handleSoftDeleteSavedDoc}
            onRestore={handleRestoreSavedDoc}
            onPermanentDelete={handleDeleteSavedDoc}
            onDuplicateDocument={handleDuplicateDoc}
          />`;

code = code.replace(/<TdsLibraryView[\s\S]*?\/>/, newProps);

fs.writeFileSync('src/App.tsx', code);
