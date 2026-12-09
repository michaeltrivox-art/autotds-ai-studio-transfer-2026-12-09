import { useState, useEffect } from 'react';
import { TdsDocument, TdsSection, MaterialItem, BodyPartItem, ProcessItem, TdsImage } from '../../types';
import { TdsHeader } from './TdsHeader';
import { TdsImageGallery } from './TdsImageGallery';
import { TdsSectionTable } from './TdsSectionTable';
import { TdsInstructions } from './TdsInstructions';
import { Plus, Layers } from 'lucide-react';
import { AddCategoryModal } from './AddCategoryModal';
import { normalizeTdsDocumentMaterials } from '../../../server/tdsMaterialsNormalizer.js';

interface TdsSheetProps {
  document: TdsDocument;
  materials: MaterialItem[];
  bodyParts: BodyPartItem[];
  processes: ProcessItem[];
  onChange: (updated: TdsDocument) => void;
  canCreateSection?: boolean;
  canEdit?: boolean;
  canDeleteSection?: boolean;
  canCreateImage?: boolean;
  canEditImage?: boolean;
  canDeleteImage?: boolean;
}

export function TdsSheet({
  document,
  materials,
  bodyParts,
  processes,
  onChange,
  canCreateSection = true,
  canEdit = true,
  canDeleteSection = true,
  canCreateImage = true,
  canEditImage = true,
  canDeleteImage = true,
}: TdsSheetProps) {
  const [showAddSectionModal, setShowAddSectionModal] = useState(false);
  const normalizedDocument = normalizeTdsDocumentMaterials(document);
  const emitChange = (updated: TdsDocument) => onChange(normalizeTdsDocumentMaterials(updated));

  const handleTitleChange = (newTitle: string) => {
    if (!canEdit) return;
    emitChange({ ...normalizedDocument, title: newTitle });
  };

  const handleSheetNameChange = (newSheetName: string) => {
    if (!canEdit) return;
    emitChange({ ...normalizedDocument, sheetName: newSheetName });
  };

  const handleMetadataChange = (newMeta: any[]) => {
    if (!canEdit) return;
    emitChange({ ...normalizedDocument, metadata: newMeta });
  };


  const handleImagesChange = (newImages: TdsImage[]) => {
    emitChange({
      ...normalizedDocument,
      images: newImages,
    });
  };

  const handleUpdateSection = (id: string, updated: TdsSection) => {
    if (!canEdit) return;
    const newSections = normalizedDocument.sections.map(sec => sec.id === id ? updated : sec);
    emitChange({ ...normalizedDocument, sections: newSections });
  };

  const handleDeleteSection = (id: string) => {
    if (!canDeleteSection && !canEdit) return;
    const newSections = normalizedDocument.sections.filter(sec => sec.id !== id);
    emitChange({ ...normalizedDocument, sections: newSections });
  };

  const handleMoveSection = (id: string, direction: 'up' | 'down') => {
    if (!canEdit) return;
    const index = normalizedDocument.sections.findIndex(sec => sec.id === id);
    if (index === -1) return;
    const toIndex = direction === 'up' ? index - 1 : index + 1;
    if (toIndex < 0 || toIndex >= normalizedDocument.sections.length) return;
    
    const newSections = [...normalizedDocument.sections];
    const [moved] = newSections.splice(index, 1);
    newSections.splice(toIndex, 0, moved);
    emitChange({ ...normalizedDocument, sections: newSections });
  };

  const handleAddCustomSection = (newSection: TdsSection) => {
    if (!canCreateSection && !canEdit) return;
    emitChange({
      ...normalizedDocument,
      sections: [...normalizedDocument.sections, newSection],
    });
    setShowAddSectionModal(false);
  };

  return (
    <div className="w-full flex flex-col items-center">
      {!canEdit && (
        <div className="w-full max-w-5xl mb-2 px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold print:hidden">
          Read-Only View: Your assigned permissions allow viewing this TDS sheet without modifying specification fields.
        </div>
      )}
      {/* TDS Paper Canvas (Matches Reference Image Exactly) */}
      <div
        id="tds-document-canvas"
        className="w-full max-w-5xl bg-white shadow-xl border border-neutral-300 rounded-sm overflow-hidden my-4 transition-all"
        style={{ minHeight: 'auto' }}
      >
        {/* Header with Title & Metadata Table */}
        <TdsHeader
          title={normalizedDocument.title}
          sheetName={normalizedDocument.sheetName}
          metadata={normalizedDocument.metadata}
          onTitleChange={handleTitleChange}
          onSheetNameChange={handleSheetNameChange}
          onMetadataChange={handleMetadataChange}
          readOnly={!canEdit}
        />

        {/* Artwork Dropzone / Clipboard Screenshot Area */}
        <TdsImageGallery
          images={normalizedDocument.images || []}
          onChange={handleImagesChange}
          canCreate={canCreateImage}
          canEdit={canEditImage}
          canDelete={canDeleteImage}
        />

        {/* Dynamic TDS Sections (Green Ribbon Tables) */}
        {normalizedDocument.sections.length === 0 ? (
          <div className="p-8 text-center bg-neutral-50/50 border-b border-neutral-300 print:hidden">
            <Layers className="w-10 h-10 text-neutral-300 mx-auto mb-2" />
            <h4 className="font-bold text-sm text-neutral-800 mb-1">No TDS Sections Present</h4>
            <p className="text-xs text-neutral-500 mb-4 max-w-md mx-auto">
              You can create your own custom sections, rows, and categories using the buttons below.
            </p>
            {(canCreateSection || canEdit) && (
              <div className="flex items-center justify-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => setShowAddSectionModal(true)}
                  className="px-4 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg shadow-xs flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Custom TDS Section</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          normalizedDocument.sections.map((section, index) => (
            <TdsSectionTable
              key={section.id}
              section={section}
              themeColor={normalizedDocument.themeColor}
              materials={materials}
              bodyParts={bodyParts}
              processes={processes}
              canEdit={canEdit}
              canDeleteSection={canDeleteSection}
              onUpdateSection={(updated) => handleUpdateSection(section.id, updated)}
              onDeleteSection={() => handleDeleteSection(section.id)}
              onMoveUp={canEdit && index > 0 ? () => handleMoveSection(section.id, 'up') : undefined}
              onMoveDown={
                canEdit && index < normalizedDocument.sections.length - 1
                  ? () => handleMoveSection(section.id, 'down')
                  : undefined
              }
            />
          ))
        )}

        {/* Add Section Button (hidden in print) */}
        {(canCreateSection || canEdit) && (
          <div className="p-3 bg-neutral-50/70 border-b border-neutral-300 flex items-center justify-center gap-2 print:hidden">
            <button
              type="button"
              onClick={() => setShowAddSectionModal(true)}
              className="px-4 py-1.5 text-xs font-semibold text-neutral-700 bg-white hover:bg-neutral-100 border border-neutral-300 rounded-md shadow-2xs flex items-center gap-1.5 hover:text-emerald-700 transition-colors"
            >
              <Plus className="w-3.5 h-3.5 text-emerald-600" />
              <span>Add Custom TDS Section</span>
            </button>
          </div>
        )}

        {/* Instructions Section */}
        <TdsInstructions
          instructions={normalizedDocument.instructions}
          themeColor={normalizedDocument.themeColor}
          notes={normalizedDocument.notes}
          readOnly={!canEdit}
          onUpdateInstructions={(newInst) => {
            if (!canEdit) return;
            emitChange({ ...normalizedDocument, instructions: newInst });
          }}
          onUpdateNotes={(notes) => {
            if (!canEdit) return;
            emitChange({ ...normalizedDocument, notes });
          }}
        />
      </div>

      {/* Add Custom Category / Section Modal with full column, header & row customizer */}
      {(canCreateSection || canEdit) && (
        <AddCategoryModal
          isOpen={showAddSectionModal}
          onClose={() => setShowAddSectionModal(false)}
          onAddSection={handleAddCustomSection}
        />
      )}
    </div>
  );
}
