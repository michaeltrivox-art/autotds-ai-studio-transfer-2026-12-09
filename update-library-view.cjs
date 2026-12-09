const fs = require('fs');
let code = fs.readFileSync('src/components/Library/TdsLibraryView.tsx', 'utf8');

// Update props
let propsCode = `interface TdsLibraryViewProps {
  currentDocument: TdsDocument;
  savedDocuments: TdsDocument[];
  onLoadDocument: (doc: TdsDocument) => void;
  onSoftDelete: (doc: TdsDocument) => void;
  onRestore: (doc: TdsDocument) => void;
  onPermanentDelete: (id: string) => void;
  onDuplicateDocument: (doc: TdsDocument) => void;
}`;

code = code.replace(/interface TdsLibraryViewProps \{[\s\S]*?onLoadDocument: \(doc: TdsDocument\) => void;\n\}/, propsCode);

let componentParams = `export function TdsLibraryView({
  currentDocument,
  savedDocuments,
  onLoadDocument,
  onSoftDelete,
  onRestore,
  onPermanentDelete,
  onDuplicateDocument
}: TdsLibraryViewProps) {`;

code = code.replace(/export function TdsLibraryView\(\{[\s\S]*?\}\: TdsLibraryViewProps\) \{/, componentParams);

// Remove fetchLibrary, useEffect, handleSoftDelete, handleRestore, handlePermanentDelete, handleDuplicate
let oldStateRegex = /const \[documents, setDocuments\] = useState<TdsDocument\[\]>\(\[\]\);[\s\S]*?const filteredDocs = \(showTrash \? trashBin \: documents\)\.filter\(\(d\) => \{/m;

let newState = `
  const [searchTerm, setSearchTerm] = useState('');
  const [showTrash, setShowTrash] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const activeDocs = savedDocuments.filter(d => !d.isDeleted).sort((a,b) => new Date(b.lastModified).getTime() - new Date(a.lastModified).getTime());
  const trashDocs = savedDocuments.filter(d => d.isDeleted).sort((a,b) => new Date(b.lastModified).getTime() - new Date(a.lastModified).getTime());

  const handleDuplicate = (doc: TdsDocument) => {
    onDuplicateDocument(doc);
    setCopiedId(doc.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const filteredDocs = (showTrash ? trashDocs : activeDocs).filter((d) => {`;

code = code.replace(oldStateRegex, newState.trim() + " {");

code = code.replace(/handleSoftDelete\(docItem\)/g, "onSoftDelete(docItem)");
code = code.replace(/handleRestore\(docItem\)/g, "onRestore(docItem)");
code = code.replace(/handlePermanentDelete\(docItem\.id\)/g, "onPermanentDelete(docItem.id)");

// Remove setLoading and loading states
code = code.replace(/\{loading \? \([\s\S]*?\) \: filteredDocs/m, "{filteredDocs");
code = code.replace(/const \[loading, setLoading\] = useState\(true\);/, "");

fs.writeFileSync('src/components/Library/TdsLibraryView.tsx', code);
