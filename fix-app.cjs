const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf8');

const oldHandle = `const handleUpdateDocument = (updated: TdsDocument) => {
    setWorkbookSheets((prevSheets) => {
      const updatedSheets = [...prevSheets];
      updatedSheets[activeSheetIndex] = updated;
      saveTdsWorkbook(updatedSheets);
      return updatedSheets;
    });
    saveActiveTds(updated);
    setIsSaved(false);
  };`;

const newHandle = `const handleUpdateDocument = (updated: TdsDocument) => {
    setWorkbookSheets((prevSheets) => {
      const index = prevSheets.findIndex(s => s.id === updated.id);
      if (index === -1) return prevSheets;
      const updatedSheets = [...prevSheets];
      updatedSheets[index] = updated;
      saveTdsWorkbook(updatedSheets);
      return updatedSheets;
    });
    saveActiveTds(updated);
    setIsSaved(false);
  };`;

if(code.includes('updatedSheets[activeSheetIndex] = updated;')) {
    code = code.replace(/const handleUpdateDocument = \(updated: TdsDocument\) => {[\s\S]*?setIsSaved\(false\);\n  };/, newHandle);
    fs.writeFileSync('src/App.tsx', code);
    console.log("App.tsx fixed");
} else {
    console.log("Could not find the block");
}
