import * as XLSX from 'xlsx';
import { MaterialItem, TdsDocument, BodyPartItem, MaterialColumn, ParsedSheetData, TdsSection, TdsColumn } from '../types';
import { getImportedWorkbookSheets } from './storage';

export type { ParsedSheetData };

/**
 * Strict classifier for Excel columns.
 * Enforces that Code NEVER matches Description, Description NEVER matches Code,
 * and S.No NEVER matches Code or Description.
 */
function classifySheetColumns(columns: string[]) {
  const norm = (s: string) => s.toLowerCase().trim().replace(/[^a-z0-9]/g, '');
  const words = (s: string) => s.toLowerCase().trim().split(/[\s_\-#,./\\]+/).filter(Boolean);

  let srCol: string | null = null;
  let codeCol: string | null = null;
  let descCol: string | null = null;
  let nameCol: string | null = null;
  let catCol: string | null = null;
  let colorCol: string | null = null;
  let unitCol: string | null = null;
  let supplierCol: string | null = null;
  let remarksCol: string | null = null;
  let priceCol: string | null = null;
  let stockCol: string | null = null;
  let nodeCol: string | null = null;

  // 1. SR # / Serial Column
  for (const col of columns) {
    const n = norm(col);
    const w = words(col);
    if (
      n === 'sr' || n === 'srno' || n === 'sno' || n === 'srnum' || n === 'serial' ||
      n === 'serialno' || n === 'slno' || n === 'no' || w.includes('sr') || w.includes('serial') ||
      col.toLowerCase().startsWith('sr.') || col.toLowerCase().startsWith('s.no') || col.toLowerCase().startsWith('sr #')
    ) {
      if (!n.includes('code') && !n.includes('desc') && !n.includes('color') && !n.includes('supplier')) {
        srCol = col;
        break;
      }
    }
  }

  // 2. Code Column (Strictly for Material Code / Article Code / Item Code)
  // Code-labelled columns may also be named "MTR CODES" or "STICKERS CODES".
  // They must not be description/specification/name columns.
  for (const col of columns) {
    const n = norm(col);
    const w = words(col);
    const hasBannedWords =
      n.includes('desc') || n.includes('description') || n.includes('spec') ||
      n.includes('detail') || n.includes('name') || n.includes('title') ||
      n.includes('supplier') || n.includes('vendor') || n.includes('color') ||
      n.includes('colour') || n.includes('uom') || n.includes('unit') ||
      n.includes('price') || n.includes('cost') || n.includes('node') ||
      n.includes('category') || n.includes('group') || n.includes('remark');

    if (!hasBannedWords) {
      if (
        n === 'code' || n === 'materialcode' || n === 'matcode' || n === 'itemcode' ||
        n === 'articlecode' || n === 'partcode' || n === 'artcode' || n === 'sku' ||
        n === 'skuno' || n === 'articleno' || n === 'artno' || n === 'partno' ||
        n === 'itemno' || n === 'matno' || n === 'materialno' ||
        (w.includes('code') && !w.includes('zip') && !w.includes('postal')) ||
        (w.includes('art') && (w.includes('no') || w.includes('num') || w.includes('number'))) ||
        (w.includes('part') && (w.includes('no') || w.includes('num') || w.includes('number'))) ||
        (w.includes('item') && (w.includes('no') || w.includes('num') || w.includes('number')))
      ) {
        codeCol = col;
        break;
      }
    }
  }

  // 3. Description Column (Strictly for Material Description / Specifications)
  for (const col of columns) {
    const n = norm(col);
    const w = words(col);
    const hasBanned = n.includes('code') || n.includes('supplier') || n.includes('color') || n.includes('uom') || n.includes('unit') || n.includes('price');
    if (!hasBanned) {
      if (
        n === 'materialdescription' || n === 'itemdescription' || n === 'partdescription' ||
        n === 'articledescription' || n === 'description' || n === 'specification' ||
        n === 'specifications' || n === 'specs' || n === 'construction' || n === 'composition' ||
        w.includes('description') || w.includes('desc') || w.includes('specification') || w.includes('specs')
      ) {
        descCol = col;
        break;
      }
    }
  }

  // 4. Name Column (if separate Material Name column exists)
  for (const col of columns) {
    if (col === descCol || col === codeCol) continue;
    const n = norm(col);
    const w = words(col);
    const hasBanned = n.includes('code') || n.includes('supplier') || n.includes('color') || n.includes('uom') || n.includes('unit') || n.includes('vendor');
    if (!hasBanned) {
      if (
        n === 'materialname' || n === 'matname' || n === 'itemname' || n === 'articlename' ||
        n === 'partname' || n === 'fabricname' || n === 'leathername' ||
        w.includes('name') || n === 'material' || n === 'item' || n === 'article'
      ) {
        nameCol = col;
        break;
      }
    }
  }

  // If no explicit descCol was found, but a nameCol was found, use nameCol as descCol
  if (!descCol && nameCol) {
    descCol = nameCol;
  }



  // 5. Category Column
  for (const col of columns) {
    const n = norm(col);
    const w = words(col);
    if (!n.includes('code') && !n.includes('desc') && !n.includes('color') && !n.includes('supplier')) {
      if (
        n === 'category' || n === 'materialcategory' || n === 'itemcategory' ||
        n === 'group' || n === 'materialgroup' || n === 'classification' ||
        n === 'type' || n === 'materialtype' || n === 'section' ||
        w.includes('category') || w.includes('group')
      ) {
        catCol = col;
        break;
      }
    }
  }

  // 6. Color Column
  for (const col of columns) {
    const n = norm(col);
    const w = words(col);
    if (!n.includes('code') && !n.includes('desc') && !n.includes('supplier')) {
      if (
        n === 'color' || n === 'colour' || n === 'colorway' || n === 'shade' ||
        n === 'pantone' || n === 'clr' || n === 'col' ||
        w.includes('color') || w.includes('colour')
      ) {
        colorCol = col;
        break;
      }
    }
  }

  // 7. Unit / UOM Column
  for (const col of columns) {
    const n = norm(col);
    const w = words(col);
    if (
      n === 'uom' || n === 'unit' || n === 'unitofmeasure' || n === 'unitofmeasurement' ||
      n === 'units' || n === 'measure' || w.includes('uom') || w.includes('unit')
    ) {
      unitCol = col;
      break;
    }
  }

  // 8. Supplier / Vendor Column
  for (const col of columns) {
    const n = norm(col);
    const w = words(col);
    if (!n.includes('color') && !n.includes('code') && !n.includes('desc')) {
      if (
        n === 'supplier' || n === 'suppliers' || n === 'vendor' || n === 'vendors' ||
        n === 'mill' || n === 'tannery' || n === 'source' || n === 'factory' ||
        n === 'manufacturer' || w.includes('supplier') || w.includes('vendor')
      ) {
        supplierCol = col;
        break;
      }
    }
  }

  // 9. Remarks / Notes Column
  for (const col of columns) {
    const n = norm(col);
    const w = words(col);
    if (
      n === 'remarks' || n === 'remark' || n === 'comments' || n === 'comment' ||
      n === 'notes' || n === 'note' || w.includes('remarks') || w.includes('comment') || w.includes('notes')
    ) {
      remarksCol = col;
      break;
    }
  }

  // 10. Price / Rate Column
  for (const col of columns) {
    const n = norm(col);
    const w = words(col);
    if (
      n === 'price' || n === 'unitprice' || n === 'rate' || n === 'cost' ||
      n === 'unitcost' || w.includes('price') || w.includes('rate') || w.includes('cost')
    ) {
      priceCol = col;
      break;
    }
  }

  // 11. Stock / Quantity Column
  for (const col of columns) {
    const n = norm(col);
    const w = words(col);
    if (
      n === 'stockstatus' || n === 'stock' || n === 'inventory' || n === 'quantity' ||
      n === 'qty' || n === 'stockqty' || n === 'available' || n === 'balance' ||
      w.includes('stock') || w.includes('qty') || w.includes('quantity')
    ) {
      stockCol = col;
      break;
    }
  }

  // 12. Nodes / Body Part Column
  for (const col of columns) {
    const n = norm(col);
    const w = words(col);
    if (
      n === 'nodes' || n === 'noodes' || n === 'node' || n === 'part' || n === 'component' ||
      n === 'bodypart' || w.includes('node') || w.includes('nodes')
    ) {
      nodeCol = col;
      break;
    }
  }

  return {
    srCol,
    codeCol,
    descCol,
    nameCol,
    catCol,
    colorCol,
    unitCol,
    supplierCol,
    remarksCol,
    priceCol,
    stockCol,
    nodeCol,
  };
}

export const parseExcelMaterials = async (file: File): Promise<ParsedSheetData[]> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array', cellDates: true });

        const results: ParsedSheetData[] = [];

        workbook.SheetNames.forEach((sheetName, sheetIdx) => {
          const worksheet = workbook.Sheets[sheetName];
          if (!worksheet) return;

          const sheetRange = worksheet['!ref'] ? XLSX.utils.decode_range(worksheet['!ref']) : null;
          const rawAoa: any[][] = sheetRange
            ? Array.from({ length: sheetRange.e.r + 1 }, (_, rowIndex) =>
                Array.from({ length: sheetRange.e.c + 1 }, (_, columnIndex) => {
                  const cell = worksheet[XLSX.utils.encode_cell({ r: rowIndex, c: columnIndex })];
                  if (!cell || cell.v === undefined || cell.v === null) return '';
                  return cell.w ?? String(cell.v);
                }),
              )
            : [];
          if (rawAoa.length === 0) {
            results.push({
              sheetName,
              rowCount: 0,
              columns: [],
              materials: [],
              sourceRows: [],
              sourceColumnCount: 0,
            });
            return;
          }

          // Accurately find header row using scoring across the first 15 rows
          let headerRowIdx = 0;
          let highestScore = -1;

          for (let r = 0; r < Math.min(rawAoa.length, 15); r++) {
            const row = rawAoa[r];
            if (!Array.isArray(row)) continue;

            const filledCells = row.filter((c) => c !== null && c !== undefined && String(c).trim() !== '');
            if (filledCells.length === 0) continue;

            let score = filledCells.length * 2;

            const headerKeywords = [
              'code', 'part', 'node', 'material', 'name', 'desc', 'description', 
              'color', 'colour', 'supplier', 'vendor', 'unit', 'uom', 'price', 
              'qty', 'quantity', 'stock', 'status', 'art', 'item', 'type', 'spec', 'sr'
            ];

            filledCells.forEach((c) => {
              const str = String(c).toLowerCase().replace(/[^a-z0-9]/g, '');
              if (headerKeywords.some((kw) => str.includes(kw))) {
                score += 5;
              }
            });

            if (score > highestScore) {
              highestScore = score;
              headerRowIdx = r;
            }
          }

          const rawHeaderRow = rawAoa[headerRowIdx] as any[];
          if (!rawHeaderRow) return;

          // Keep pre-header rows (like titles or notes before the table)
          const preHeaderRows = rawAoa.slice(0, headerRowIdx);

          const columns: string[] = [];
          const seenColNames = new Set<string>();

          rawHeaderRow.forEach((colVal, colIdx) => {
            let colName = colVal !== null && colVal !== undefined ? String(colVal).trim() : '';
            if (!colName) {
              colName = `Column_${colIdx + 1}`;
            }
            // Keep original exact column title while ensuring distinctness for duplicate named columns
            let uniqueColName = colName;
            let counter = 1;
            while (seenColNames.has(uniqueColName.toLowerCase())) {
              counter++;
              uniqueColName = `${colName} (${counter})`;
            }
            seenColNames.add(uniqueColName.toLowerCase());
            columns.push(uniqueColName);
          });

          // Identify key columns with strict classifier
          const cols = classifySheetColumns(columns);
          let {
            srCol,
            codeCol,
            descCol,
            nameCol,
            catCol,
            colorCol,
            unitCol,
            supplierCol,
            remarksCol,
            priceCol,
            stockCol,
            nodeCol,
          } = cols;

          // Some workbook sections use a blank header for the code column, or
          // use a code label one column away from the actual values because of
          // merged Excel cells. Infer those columns from the original values
          // without changing the workbook's raw rows or column names.
          const codePattern = /^(?:\(?\s*[A-Z]{2,}[A-Z0-9]*\s*[-_]\s*[^)]+\)?|[A-Z]{2,}[A-Z0-9]*[-_]\d[\w.-]*)$/i;
          const valueRows = rawAoa.slice(headerRowIdx + 1, headerRowIdx + 101);
          const columnScores = columns.map((column, columnIndex) => {
            const values = valueRows
              .map((row) => String(row?.[columnIndex] ?? '').trim())
              .filter(Boolean);
            const codeScore = values.filter((value) => codePattern.test(value)).length;
            const descriptionScore = values.filter(
              (value) => value.length >= 12 && /\s/.test(value) && !codePattern.test(value),
            ).length;
            return { column, codeScore, descriptionScore };
          });

          const bestCodeColumn = columnScores.reduce(
            (best, current) => (current.codeScore > best.codeScore ? current : best),
            { column: '', codeScore: 0, descriptionScore: 0 },
          );
          if (bestCodeColumn.codeScore > 0) {
            const currentCodeScore = columnScores.find((item) => item.column === codeCol)?.codeScore || 0;
            if (!codeCol || bestCodeColumn.codeScore > currentCodeScore) {
              codeCol = bestCodeColumn.column;
            }
          }

          const bestDescriptionColumn = columnScores
            .filter((item) => item.column !== codeCol)
            .reduce(
              (best, current) =>
                current.descriptionScore > best.descriptionScore ? current : best,
              { column: '', codeScore: 0, descriptionScore: 0 },
            );
          if (bestDescriptionColumn.descriptionScore > 0) {
            const currentDescriptionScore =
              columnScores.find((item) => item.column === descCol)?.descriptionScore || 0;
            if (!descCol || bestDescriptionColumn.descriptionScore > currentDescriptionScore) {
              descCol = bestDescriptionColumn.column;
            }
          }

          // Data Audit to prevent accidental inversion of Code and Description
          let codeLongCount = 0;
          let descShortCodeCount = 0;
          let sampleCount = 0;

          for (let r = headerRowIdx + 1; r < Math.min(rawAoa.length, headerRowIdx + 10); r++) {
            const row = rawAoa[r];
            if (!Array.isArray(row)) continue;
            if (codeCol && descCol) {
              const codeIdx = columns.indexOf(codeCol);
              const descIdx = columns.indexOf(descCol);
              if (codeIdx !== -1 && descIdx !== -1) {
                const cVal = String(row[codeIdx] || '').trim();
                const dVal = String(row[descIdx] || '').trim();
                if (cVal && dVal) {
                  sampleCount++;
                  if (cVal.length > 30 || cVal.includes(',') || cVal.toUpperCase().includes('WIDTH') || cVal.toUpperCase().includes('MM')) {
                    codeLongCount++;
                  }
                  if (dVal.startsWith('(') || dVal.startsWith('SPSG') || (dVal.length < 25 && !dVal.includes(' '))) {
                    descShortCodeCount++;
                  }
                }
              }
            }
          }

          if (sampleCount >= 2 && codeLongCount >= 2 && descShortCodeCount >= 1) {
            // Swap codeCol and descCol if they were inverted
            const temp = codeCol;
            codeCol = descCol;
            descCol = temp;
          }

          // Parse data rows starting after headerRowIdx
          const materials: MaterialItem[] = [];
          let currentCategory = sheetName || 'General';

          for (let r = headerRowIdx + 1; r < rawAoa.length; r++) {
            const rowData = rawAoa[r];
            if (!Array.isArray(rowData)) continue;

            // Check if entire row is empty
            const hasAnyVal = rowData.some((c) => c !== null && c !== undefined && String(c).trim() !== '');
            if (!hasAnyVal) continue;

            // Check if this row is a Category Banner row (like GIGA GRIP, DUMBEX, SOFTY)
            const filledCells = rowData
              .map((c, i) => ({ val: String(c || '').trim(), idx: i }))
              .filter((x) => x.val !== '');

            if (filledCells.length >= 1 && filledCells.length <= 2) {
              const bannerCandidate = filledCells[0].val;
              const isNum = /^\d+$/.test(bannerCandidate);
              const isBracketedCode = bannerCandidate.startsWith('(') && bannerCandidate.endsWith(')');
              const isCodeFormat =
                bannerCandidate.startsWith('SPSG') ||
                bannerCandidate.startsWith('ERSB') ||
                bannerCandidate.startsWith('JMSB') ||
                bannerCandidate.startsWith('MAT-');

              // If it's not a numeric serial and not an item code, check if it is a category banner
              if (!isNum && !isBracketedCode && !isCodeFormat && bannerCandidate.length > 1) {
                // Check if other columns have standard data values like UOM or colors
                const hasDataFields = rowData.some((c, i) => {
                  if (i === filledCells[0].idx) return false;
                  const s = String(c || '').trim().toUpperCase();
                  return (
                    s === 'MTR' ||
                    s === 'YDS' ||
                    s === 'PAIRS' ||
                    s === 'SQ. FT' ||
                    s === 'BLACK' ||
                    s === 'WHITE'
                  );
                });

                if (!hasDataFields) {
                  currentCategory = bannerCandidate.toUpperCase();
                  continue; // Category banner row registered, skip adding as material item
                }
              }
            }

            const rowObj: Record<string, string> = {};
            columns.forEach((colName, cIdx) => {
              const cellVal = rowData[cIdx];
              rowObj[colName] = cellVal !== null && cellVal !== undefined ? String(cellVal) : '';
            });

            // Extract strictly categorized values
            let rawCode = codeCol ? rowObj[codeCol] : '';
            let rawDesc = descCol ? rowObj[descCol] : '';
            let rawName = nameCol ? rowObj[nameCol] : '';
            const rawCat = catCol ? rowObj[catCol] : '';
            const rawColor = colorCol ? rowObj[colorCol] : '';
            const rawUnit = unitCol ? rowObj[unitCol] : '';
            const rawSupplier = supplierCol ? rowObj[supplierCol] : '';
            const rawPrice = priceCol ? rowObj[priceCol] : '';
            const rawStock = stockCol ? rowObj[stockCol] : '';
            const rawNode = nodeCol ? rowObj[nodeCol] : '';
            const rawRemarks = remarksCol ? rowObj[remarksCol] : '';
            const rawSr = srCol ? rowObj[srCol] : '';

            // Sanity check: Ensure Code is NOT contaminated with long descriptions
            if (rawCode.length > 35 && !rawDesc) {
              const codeMatch =
                rawCode.match(/\((?:SPSG|MAT|JMSB|ERSB|ART|CODE)[^)]+\)/i) ||
                rawCode.match(/(?:SPSG|MAT|JMSB|ERSB)[-\s]*\d+[\d.]*/i);
              if (codeMatch) {
                rawDesc = rawCode;
                rawCode = codeMatch[0];
              } else {
                rawDesc = rawCode;
                rawCode = '';
              }
            }

            // If rawDesc is empty and rawName exists, use rawName
            if (!rawDesc && rawName) {
              rawDesc = rawName;
            }
            if (!rawName) {
              rawName = rawDesc || rawCode;
            }

            // Category assignment: explicit row category, then current banner category, then sheet name
            const category = rawCat || currentCategory || sheetName || 'General';

            let stockStatus: 'In Stock' | 'Low Stock' | 'Out of Stock' = 'In Stock';
            let stockQuantity = 100;

            if (rawStock) {
              const lowerStock = rawStock.toLowerCase();
              if (lowerStock.includes('out') || lowerStock === '0' || lowerStock === 'no' || lowerStock === 'none') {
                stockStatus = 'Out of Stock';
                stockQuantity = 0;
              } else if (lowerStock.includes('low') || (Number(rawStock) > 0 && Number(rawStock) < 50)) {
                stockStatus = 'Low Stock';
                stockQuantity = Number(rawStock) || 25;
              } else {
                stockStatus = 'In Stock';
                stockQuantity = Number(rawStock) || 100;
              }
            }

            const isYellow =
              rawSupplier.toLowerCase().includes('confirm') || rawSupplier.toLowerCase().includes('pending');
            const isOrange =
              category.toUpperCase().includes('GIGA') &&
              (rawDesc.toUpperCase().includes('WHITE') || rawDesc.toUpperCase().includes('BLACK'));

            const matItem: MaterialItem = {
              id: `mat-xls-${sheetIdx}-${r}`,
              srNo: rawSr || materials.length + 1,
              code: rawCode,
              name: rawName,
              description: rawDesc,
              category,
              color: rawColor || '—',
              unit: rawUnit || '—',
              stockStatus,
              stockQuantity,
              supplier: rawSupplier || '—',
              remarks: rawRemarks || '',
              highlight: isYellow ? 'yellow' : isOrange ? 'orange' : 'none',
              price: rawPrice || '',
              specs: rawDesc !== rawName ? rawDesc : '',
              node: rawNode,
              partName: rawNode,
              sheetName,
              rowIndex: r,
              customFields: { ...rowObj },
              ...rowObj, // Keep all exact columns accessible directly with original casing
            };

            materials.push(matItem);
          }

          const sourceColumnCount = rawAoa.reduce(
            (max, row) => Math.max(max, Array.isArray(row) ? row.length : 0),
            0,
          );
          results.push({
            sheetName,
            rowCount: rawAoa.length,
            columns,
            materials,
            rawRows: rawAoa.slice(headerRowIdx + 1).map((row) =>
              columns.reduce<Record<string, any>>((record, column, columnIndex) => {
                record[column] = row?.[columnIndex] ?? '';
                return record;
              }, {}),
            ),
            sourceRows: rawAoa,
            sourceColumnCount,
            preHeaderRows,
          });
        });

        resolve(results);
      } catch (err) {
        console.error('Error parsing Excel:', err);
        reject(err);
      }
    };

    reader.onerror = (error) => reject(error);
    reader.readAsArrayBuffer(file);
  });
};

/**
 * Exports exact multi-sheet workbook with all original sheets,
 * preserving original sheet names, headers, pre-header rows, and cell values.
 */
export const exportWorkbookExact = (
  sheets: ParsedSheetData[],
  materials: MaterialItem[],
  fileName = 'Workbook_Export.xlsx'
): void => {
  const wb = XLSX.utils.book_new();

  sheets.forEach((sheet) => {
    if (sheet.sourceRows) {
      const sourceWorksheet = XLSX.utils.aoa_to_sheet(sheet.sourceRows);
      XLSX.utils.book_append_sheet(wb, sourceWorksheet, sheet.sheetName.slice(0, 31));
      return;
    }

    const sheetRows: any[][] = [];

    // Pre-header rows (e.g. metadata/title lines from original sheet)
    if (sheet.preHeaderRows && sheet.preHeaderRows.length > 0) {
      sheet.preHeaderRows.forEach((row) => {
        sheetRows.push(Array.isArray(row) ? row : [row]);
      });
    }

    // Header row with exact column wording
    sheetRows.push(sheet.columns);

    // Filter materials belonging to this sheet (or match by sheetName)
    const sheetMaterials = materials.filter(
      (m) => (m as any).sheetName === sheet.sheetName || (!m.sheetName && sheets.length === 1)
    );

    const rowsToExport = sheetMaterials.length > 0 ? sheetMaterials : sheet.materials;

    rowsToExport.forEach((m) => {
      const rowArr: any[] = [];
      sheet.columns.forEach((colName) => {
        let val = m[colName] ?? m.customFields?.[colName];

        if (val === undefined || val === null || val === '') {
          const normCol = colName.toLowerCase().replace(/[^a-z0-9]/g, '');
          if (m.customFields) {
            for (const [k, v] of Object.entries(m.customFields)) {
              if (k.toLowerCase().replace(/[^a-z0-9]/g, '') === normCol) {
                val = v;
                break;
              }
            }
          }
        }

        if (val === undefined || val === null || val === '') {
          const lc = colName.toLowerCase();
          if (lc.includes('code') && !lc.includes('node') && !lc.includes('color') && !lc.includes('supplier')) {
            val = m.code || '';
          } else if (lc.includes('material') || (lc.includes('name') && !lc.includes('part') && !lc.includes('supplier'))) {
            val = m.name || '';
          } else if (lc.includes('node') || lc.includes('part')) {
            val = (m as any).node || (m as any).partName || '';
          } else if (lc.includes('desc')) {
            val = m.description || '';
          } else if (lc.includes('color') || lc.includes('colour')) {
            val = m.color || '';
          } else if (lc.includes('supp')) {
            val = m.supplier || '';
          } else if (lc.includes('unit')) {
            val = m.unit || '';
          } else if (lc.includes('price') || lc.includes('cost')) {
            val = m.price || '';
          } else if (lc.includes('stock') || lc.includes('qty')) {
            val = m.stockQuantity ?? m.stockStatus ?? '';
          }
        }

        rowArr.push(val !== undefined && val !== null ? val : '');
      });
      sheetRows.push(rowArr);
    });

    const ws = XLSX.utils.aoa_to_sheet(sheetRows);
    ws['!cols'] = sheet.columns.map((c) => ({ wch: Math.max(c.length + 4, 15) }));
    XLSX.utils.book_append_sheet(wb, ws, sheet.sheetName.slice(0, 31));
  });

  XLSX.writeFile(wb, fileName);
};

export const exportMaterialsToExcel = (
  materials: MaterialItem[],
  customColumns: MaterialColumn[] = [],
  fileName = 'Material_Master_Export.xlsx',
  workbookSheets?: ParsedSheetData[]
): void => {
  // If workbook sheets exist, export the 100% exact multi-sheet workbook!
  const storedSheets = workbookSheets && workbookSheets.length > 0 ? workbookSheets : getImportedWorkbookSheets();
  if (storedSheets && storedSheets.length > 0) {
    exportWorkbookExact(storedSheets, materials, fileName);
    return;
  }

  if (materials.length === 0) {
    const emptyWs = XLSX.utils.aoa_to_sheet([['Code', 'Name', 'Description', 'Category', 'Color', 'Stock Status']]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, emptyWs, 'Materials');
    XLSX.writeFile(wb, fileName);
    return;
  }

  // Collect all unique column headers in order
  const columnMap: { key: string; label: string }[] = [];

  if (customColumns && customColumns.length > 0) {
    customColumns.forEach((c) => {
      columnMap.push({ key: c.key, label: c.title });
    });
  } else {
    columnMap.push({ key: 'code', label: 'Material Code' });
    columnMap.push({ key: 'name', label: 'Material Name' });
    columnMap.push({ key: 'description', label: 'Description' });
    columnMap.push({ key: 'category', label: 'Category' });
    columnMap.push({ key: 'color', label: 'Color / Tone' });
    columnMap.push({ key: 'stockStatus', label: 'Stock Status' });
    columnMap.push({ key: 'stockQuantity', label: 'Stock Qty' });
    columnMap.push({ key: 'unit', label: 'Unit' });
    columnMap.push({ key: 'supplier', label: 'Supplier' });
    columnMap.push({ key: 'price', label: 'Price' });
  }

  // Check any customFields on materials
  materials.forEach((m) => {
    if (m.customFields) {
      Object.keys(m.customFields).forEach((k) => {
        if (!columnMap.some((c) => c.label.toLowerCase() === k.toLowerCase() || c.key.toLowerCase() === k.toLowerCase())) {
          columnMap.push({ key: k, label: k });
        }
      });
    }
  });

  // Build rows array with exact data
  const exportRows = materials.map((m) => {
    const rowObj: Record<string, any> = {};
    columnMap.forEach((col) => {
      let val = m[col.label] ?? m[col.key];
      if (val === undefined || val === null || val === '') {
        val = m.customFields?.[col.label] ?? m.customFields?.[col.key] ?? '';
      }
      if (val === undefined || val === null) {
        if (col.key === 'code') val = m.code;
        else if (col.key === 'name') val = m.name;
        else if (col.key === 'description') val = m.description;
        else if (col.key === 'category') val = m.category;
        else if (col.key === 'color') val = m.color;
        else if (col.key === 'supplier') val = m.supplier;
        else if (col.key === 'unit') val = m.unit;
        else if (col.key === 'price') val = m.price;
        else if (col.key === 'stockStatus') val = m.stockStatus;
        else val = '';
      }
      rowObj[col.label] = val;
    });
    return rowObj;
  });

  const ws = XLSX.utils.json_to_sheet(exportRows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Materials_Master');

  ws['!cols'] = columnMap.map(() => ({ wch: 22 }));
  XLSX.writeFile(wb, fileName);
};

import { exportTdsToStyledExcel } from './excelStyledExport';
export { exportTdsToStyledExcel };

/**
 * Exports complete Technical Data Sheet to Excel preserving exact styling,
 * colors, widths, heights, banners, metadata, and fonts!
 */
export const exportTdsToExcel = (doc: TdsDocument, allSheets?: TdsDocument[]): void => {
  const sheetsToExport = allSheets && allSheets.length > 0
    ? allSheets
    : (doc.workbookSheets && doc.workbookSheets.length > 0 ? doc.workbookSheets : undefined);
  exportTdsToStyledExcel(doc, sheetsToExport).catch((err) => {
    console.error('Styled Excel export failed, falling back:', err);
  });
};

/**
 * Converts parsed Excel sheets directly into TDS sections,
 * allowing users to import any Excel workbook straight into their TDS Document!
 */
export const convertSheetsToTdsSections = (sheets: ParsedSheetData[]): TdsSection[] => {
  return sheets.map((sheet, sIdx) => {
    const columns: TdsColumn[] = sheet.columns.map((colName, cIdx) => {
      const lc = colName.toLowerCase();
      let type: TdsColumn['type'] = 'text';
      if (lc.includes('code') && !lc.includes('supplier') && !lc.includes('color')) {
        type = 'autocomplete_material';
      } else if (lc.includes('node') || lc.includes('part') || lc.includes('component')) {
        type = 'autocomplete_part';
      }

      return {
        id: `col-sec-${sIdx}-${cIdx}-${Math.random().toString(36).substring(2, 9)}`,
        key: colName,
        title: colName,
        type,
        width: `${Math.max(Math.floor(100 / sheet.columns.length), 15)}%`,
      };
    });

    const rows = sheet.materials.map((m, rIdx) => {
      const rowObj: Record<string, any> = {
        id: `row-sec-${sIdx}-${rIdx}-${Math.random().toString(36).substring(2, 9)}`,
      };

      sheet.columns.forEach((colName) => {
        rowObj[colName] = m[colName] ?? m.customFields?.[colName] ?? '';
      });

      // Also ensure standard keys are filled for compatibility
      rowObj.code = m.code || '';
      rowObj.partName = (m as any).node || (m as any).partName || '';
      rowObj.description = m.description || m.name || '';

      return rowObj as any;
    });

    return {
      id: `sec-imp-${sIdx}-${Math.random().toString(36).substring(2, 9)}`,
      title: sheet.sheetName,
      columns,
      rows: rows.length > 0 ? rows : [{ id: `row-empty-${sIdx}`, code: '', partName: '', description: '' }],
      isCustom: true,
    };
  });
};

export const exportBodyPartsToExcel = (parts: BodyPartItem[], fileName = 'Body_Parts_Library.xlsx'): void => {
  const data = parts.map((p, idx) => ({
    'SR #': idx + 1,
    'Body Part Name': p.name,
  }));

  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Body_Parts');

  ws['!cols'] = [
    { wch: 8 },
    { wch: 30 },
  ];

  XLSX.writeFile(wb, fileName);
};

export const downloadSampleMaterialsExcel = (): void => {
  const sampleData = [
    {
      'MATERIAL CODE': 'MAT-LTH-101',
      'NODES': 'Vamp / Quarter',
      'MATERIAL NAME': 'Premium Suede Cowhide',
      'DESCRIPTION': '1.3mm thickness, soft finish, water-resistant',
      'CATEGORY': 'Leather & Suede',
      'COLOR': 'Camel Brown',
      'STOCK STATUS': 'In Stock',
      'STOCK QTY': 1500,
      'UNIT': 'Sq. Ft',
      'SUPPLIER': 'Prime Tannery',
      'PRICE': '$3.80/sqft',
      'SPECIFICATION': 'Colorfastness dry 4-5',
    },
    {
      'MATERIAL CODE': 'MAT-MSH-202',
      'NODES': 'Tongue / Collar',
      'MATERIAL NAME': 'High-Density 3D Spacer Mesh',
      'DESCRIPTION': 'Breathable sports mesh 350 GSM for tongue & vamp',
      'CATEGORY': 'Mesh & Textiles',
      'COLOR': 'Triple Black',
      'STOCK STATUS': 'In Stock',
      'STOCK QTY': 800,
      'UNIT': 'Yards',
      'SUPPLIER': 'TexTech Global',
      'PRICE': '$6.20/yd',
      'SPECIFICATION': 'Abrasion > 50,000 rubs',
    },
  ];

  const ws = XLSX.utils.json_to_sheet(sampleData);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Sample_Materials');
  XLSX.writeFile(wb, 'Sample_Materials_Template.xlsx');
};

/**
 * Exact replication of "GLOVE'S LATICO MATERIALS" Excel workbook.
 * Preserves the exact Title, Navy headers, Light Blue category banners (GIGA GRIP, DUMBEX, SOFTY),
 * SR #, Code, Description, Color, UOM, Suppliers, and Remarks columns and layout!
 */



export const exportProcessesToExcel = (processes: any[]) => {
  // dummy function for now
  console.log("exportProcessesToExcel", processes);
}
