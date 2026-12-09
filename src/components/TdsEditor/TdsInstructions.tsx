import { useState } from 'react';
import { Plus, Trash2, Edit3 } from 'lucide-react';

interface TdsInstructionsProps {
  instructions: string[];
  themeColor: string;
  notes?: string;
  onUpdateInstructions: (instructions: string[]) => void;
  onUpdateNotes?: (notes: string) => void;
  readOnly?: boolean;
}

export function TdsInstructions({
  instructions,
  themeColor,
  notes,
  onUpdateInstructions,
  onUpdateNotes,
  readOnly = false,
}: TdsInstructionsProps) {
  const [showNotes, setShowNotes] = useState(false);

  const handleInstructionChange = (index: number, value: string) => {
    const updated = [...instructions];
    updated[index] = value;
    onUpdateInstructions(updated);
  };

  const handleAddInstruction = () => {
    onUpdateInstructions([...instructions, '']);
  };

  const handleDeleteInstruction = (index: number) => {
    if (instructions.length <= 1) {
      onUpdateInstructions(['']);
      return;
    }
    const updated = instructions.filter((_, idx) => idx !== index);
    onUpdateInstructions(updated);
  };

  return (
    <div className="w-full border-b border-neutral-300 bg-white">
      {/* Green Header Bar */}
      <div
        className="px-4 py-2 flex items-center justify-between text-white font-black tracking-wider uppercase text-xs sm:text-sm select-none"
        style={{ backgroundColor: themeColor || '#195b24' }}
      >
        <span>INSTRUCTIONS</span>
        <div className="flex items-center gap-2 print:hidden text-xs">
          {(!readOnly || Boolean(notes)) && (
            <button
              type="button"
              onClick={() => setShowNotes(!showNotes)}
              className="hover:underline text-[11px] text-white/90 flex items-center gap-1"
            >
              <Edit3 className="w-3 h-3" />
              {showNotes ? 'Hide Footnotes' : readOnly ? 'View Footnotes' : 'Add Footnotes'}
            </button>
          )}
        </div>
      </div>

      {/* Instruction Bullet Points */}
      <div className="p-4 space-y-2">
        {instructions.map((inst, index) => (
          <div
            key={index}
            className="flex items-start gap-2 group/inst text-xs text-neutral-800"
          >
            <span className="text-neutral-900 font-bold select-none text-base leading-none mt-0.5">•</span>
            <textarea
              rows={1}
              value={inst}
              readOnly={readOnly}
              placeholder="Type Instruction..."
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) e.preventDefault();
              }}
              onChange={(e) => {
                if (readOnly) return;
                e.currentTarget.style.height = 'auto';
                e.currentTarget.style.height = `${e.currentTarget.scrollHeight}px`;
                handleInstructionChange(index, e.target.value);
              }}
              ref={(element) => {
                if (element) {
                  element.style.height = 'auto';
                  element.style.height = `${element.scrollHeight}px`;
                }
              }}
              className="block min-w-0 flex-1 resize-none overflow-hidden whitespace-pre-wrap break-words text-xs leading-5 text-neutral-800 placeholder-neutral-400 outline-none bg-transparent py-0.5 border-b border-transparent focus:border-emerald-600 transition-colors"
            />
            {!readOnly && (
              <button
                type="button"
                onClick={() => handleDeleteInstruction(index)}
                className="opacity-0 group-hover/inst:opacity-100 text-neutral-400 hover:text-rose-600 p-1 rounded transition-opacity print:hidden"
                title="Delete instruction"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        ))}

        {/* Bottom "+ Add Instruction" Button */}
        {!readOnly && (
          <div className="pt-2 print:hidden">
            <button
              type="button"
              onClick={handleAddInstruction}
              className="text-xs font-bold flex items-center gap-1 hover:opacity-80 transition-opacity select-none py-0.5"
              style={{ color: themeColor || '#195b24' }}
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Add Instruction</span>
            </button>
          </div>
        )}

        {/* Optional Notes Section */}
        {showNotes && (onUpdateNotes || notes) && (
          <div className="mt-4 pt-3 border-t border-neutral-200">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-600 mb-1">
              Approval Notes & Sign-off:
            </label>
            <textarea
              value={notes || ''}
              readOnly={readOnly}
              onChange={(e) => {
                if (readOnly || !onUpdateNotes) return;
                e.currentTarget.style.height = 'auto';
                e.currentTarget.style.height = `${e.currentTarget.scrollHeight}px`;
                onUpdateNotes(e.target.value);
              }}
              ref={(element) => {
                if (element) {
                  element.style.height = 'auto';
                  element.style.height = `${element.scrollHeight}px`;
                }
              }}
              placeholder="Enter quality sign-off, revision approvals, or special factory notes..."
              rows={2}
              className="w-full resize-none overflow-hidden whitespace-pre-wrap break-words text-xs text-neutral-800 border border-neutral-300 rounded p-2 outline-none focus:border-emerald-600"
            />
          </div>
        )}
      </div>

      {/* Print Signature Box (Visible on print & PDF) */}
      <div className="hidden print:flex px-6 py-4 border-t border-neutral-300 justify-between items-end text-[11px] text-neutral-700">
        <div>
          <p className="font-semibold">Prepared By:</p>
          <div className="w-36 border-b border-neutral-800 mt-6"></div>
        </div>
        <div>
          <p className="font-semibold">Checked By / QA:</p>
          <div className="w-36 border-b border-neutral-800 mt-6"></div>
        </div>
        <div>
          <p className="font-semibold">Factory Approval:</p>
          <div className="w-36 border-b border-neutral-800 mt-6"></div>
        </div>
      </div>
    </div>
  );
}
