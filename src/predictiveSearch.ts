import {
  BodyPartItem,
  CategoryItem,
  CustomerItem,
  MaterialItem,
  ProcessItem,
  TdsDocument,
} from '../types';

export type SuggestionCategory =
  | 'TDS Title'
  | 'Customer'
  | 'Article / Style'
  | 'Artwork / Graphic'
  | 'Material'
  | 'Process'
  | 'Body Part'
  | 'Category'
  | 'General Term';

export interface PredictiveSuggestion {
  id: string;
  text: string;
  category: SuggestionCategory;
  source?: string;
  frequency: number;
}

interface IndexPayload {
  savedDocuments?: TdsDocument[];
  currentDocument?: TdsDocument | null;
  materials?: MaterialItem[];
  bodyParts?: BodyPartItem[];
  processes?: ProcessItem[];
  customers?: CustomerItem[];
  categories?: CategoryItem[];
}

export function buildPredictiveIndex({
  savedDocuments = [],
  currentDocument = null,
  materials = [],
  bodyParts = [],
  processes = [],
  customers = [],
  categories = [],
}: IndexPayload): PredictiveSuggestion[] {
  const map = new Map<string, PredictiveSuggestion>();

  const addTerm = (
    rawText: string | undefined | null,
    category: SuggestionCategory,
    source?: string,
  ) => {
    if (!rawText) return;
    const text = String(rawText).trim();
    if (text.length < 2) return;
    // Don't index raw numbers, booleans, or URLs
    if (/^https?:\/\//i.test(text) || /^\d+$/.test(text)) return;

    const key = `${category}:${text.toLowerCase()}`;
    const existing = map.get(key);
    if (existing) {
      existing.frequency += 1;
    } else {
      map.set(key, {
        id: `sug-${map.size + 1}-${Math.random().toString(36).slice(2, 7)}`,
        text,
        category,
        source,
        frequency: 1,
      });
    }
  };

  // 1. Index TDS Documents (Saved & Current)
  const allDocs = [...savedDocuments];
  if (currentDocument && !allDocs.some((d) => d.id === currentDocument.id)) {
    allDocs.push(currentDocument);
  }

  for (const doc of allDocs) {
    if (!doc) continue;
    addTerm(doc.title, 'TDS Title', `TDS: ${doc.title}`);

    const docSheets = Array.isArray(doc.workbookSheets) && doc.workbookSheets.length > 0
      ? doc.workbookSheets
      : [doc];

    for (const sheet of docSheets) {
      if (!sheet) continue;
      if (sheet.title && sheet.title !== doc.title) {
        addTerm(sheet.title, 'TDS Title', `Sheet in ${doc.title}`);
      }
      if (sheet.sheetName) addTerm(sheet.sheetName, 'TDS Title', `Sheet in ${doc.title}`);
      if (sheet.articleCode) addTerm(sheet.articleCode, 'Article / Style', `TDS: ${doc.title}`);
      if (sheet.customer) addTerm(sheet.customer, 'Customer', `Customer in ${doc.title}`);
      if (sheet.season) addTerm(sheet.season, 'General Term', `Season in ${doc.title}`);

      // Artwork & Images
      if (sheet.artworkName) addTerm(sheet.artworkName, 'Artwork / Graphic', `Artwork in ${doc.title}`);
      if (Array.isArray(sheet.images)) {
        for (const img of sheet.images) {
          if (img?.name) addTerm(img.name, 'Artwork / Graphic', `Graphic in ${doc.title}`);
        }
      }

      // Metadata entries
      if (Array.isArray(sheet.metadata)) {
        for (const m of sheet.metadata) {
          if (!m?.value) continue;
          const label = (m.label || '').toUpperCase();
          if (label.includes('CUSTOMER') || label.includes('BUYER')) {
            addTerm(m.value, 'Customer', `Metadata in ${doc.title}`);
          } else if (label.includes('ARTICLE') || label.includes('STYLE')) {
            addTerm(m.value, 'Article / Style', `Metadata in ${doc.title}`);
          } else {
            addTerm(m.value, 'General Term', `${m.label} in ${doc.title}`);
          }
        }
      }

      // Table rows & cells
      if (Array.isArray(sheet.sections)) {
        for (const sec of sheet.sections) {
          if (sec.title) addTerm(sec.title, 'General Term', `Section Header`);
          if (Array.isArray(sec.rows)) {
            for (const row of sec.rows) {
              if (row.bodyPart) addTerm(row.bodyPart, 'Body Part', `Row in ${sec.title}`);
              if (row.material) addTerm(row.material, 'Material', `Row in ${sec.title}`);
              if (row.process) addTerm(row.process, 'Process', `Row in ${sec.title}`);
              if (row.comments) addTerm(row.comments, 'General Term', `Remarks`);
              if (row.customValues && typeof row.customValues === 'object') {
                for (const val of Object.values(row.customValues)) {
                  if (typeof val === 'string') addTerm(val, 'General Term');
                }
              }
            }
          }
        }
      }

      // Instructions
      if (Array.isArray(sheet.instructions)) {
        for (const inst of sheet.instructions) {
          if (typeof inst === 'string' && inst.length < 80) {
            addTerm(inst, 'General Term', `Instruction in ${doc.title}`);
          }
        }
      }
    }
  }

  // 2. Index Materials Library
  for (const mat of materials) {
    if (!mat) continue;
    addTerm(mat.code, 'Material', `Material Code: ${mat.code}`);
    addTerm(mat.name, 'Material', `Material: ${mat.name}`);
    if (mat.category) addTerm(mat.category, 'Category', 'Material Category');
    if (mat.color) addTerm(mat.color, 'General Term', `Color for ${mat.code}`);
    if (mat.supplier) addTerm(mat.supplier, 'General Term', `Supplier for ${mat.code}`);
  }

  // 3. Index Product Components
  for (const bp of bodyParts) {
    if (bp?.name) addTerm(bp.name, 'Body Part', 'Master Product Component');
  }

  // 4. Index Processes
  for (const pr of processes) {
    if (pr?.name) addTerm(pr.name, 'Process', 'Master Operational Process');
  }

  // 5. Index Customers
  for (const cust of customers) {
    if (cust?.name) addTerm(cust.name, 'Customer', 'Customer Master');
  }

  // 6. Index Categories
  for (const cat of categories) {
    if (cat?.name) addTerm(cat.name, 'Category', 'Category Master');
  }

  return Array.from(map.values());
}

export function searchPredictiveSuggestions(
  query: string,
  index: PredictiveSuggestion[],
  maxResults = 10,
): PredictiveSuggestion[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];

  const matched = index.filter((item) => {
    return item.text.toLowerCase().includes(q);
  });

  // Sort: startsWith first, then higher frequency, then shorter length
  matched.sort((a, b) => {
    const aLower = a.text.toLowerCase();
    const bLower = b.text.toLowerCase();
    const aStarts = aLower.startsWith(q);
    const bStarts = bLower.startsWith(q);

    if (aStarts && !bStarts) return -1;
    if (!aStarts && bStarts) return 1;

    if (b.frequency !== a.frequency) {
      return b.frequency - a.frequency;
    }

    return a.text.length - b.text.length;
  });

  return matched.slice(0, maxResults);
}
