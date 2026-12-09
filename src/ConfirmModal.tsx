import React from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  isDanger?: boolean;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  onConfirm,
  onCancel,
  isDanger = false,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div 
        className="relative bg-white dark:bg-[#161b22] w-full max-w-md rounded-2xl border border-neutral-200 dark:border-[#30363d] shadow-2xl overflow-hidden scale-in-95 duration-200 flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-neutral-100 dark:border-[#30363d]">
          <div className="flex items-center gap-2">
            {isDanger && <AlertTriangle className="w-5 h-5 text-rose-500 shrink-0" />}
            <h3 className="font-bold text-sm text-neutral-900 dark:text-[#f0f6fc] uppercase tracking-wide">
              {title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="p-1 rounded-lg text-neutral-400 hover:text-neutral-600 dark:hover:text-[#f0f6fc] hover:bg-neutral-100 dark:hover:bg-[#21262d] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Message */}
        <div className="p-5 text-xs text-neutral-600 dark:text-[#8b949e] leading-relaxed whitespace-pre-wrap">
          {message}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 p-3 bg-neutral-50 dark:bg-[#0d1117] border-t border-neutral-100 dark:border-[#30363d]">
          <button
            type="button"
            onClick={onCancel}
            className="px-3.5 py-1.5 text-xs font-semibold text-neutral-700 dark:text-[#c9d1d9] bg-white dark:bg-[#21262d] border border-neutral-200 dark:border-[#30363d] rounded-xl hover:bg-neutral-50 dark:hover:bg-[#30363d] transition-all cursor-pointer"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={() => {
              onConfirm();
              onCancel();
            }}
            className={`px-3.5 py-1.5 text-xs font-bold text-white rounded-xl shadow-sm transition-all cursor-pointer ${
              isDanger
                ? 'bg-rose-600 hover:bg-rose-500 shadow-rose-500/10'
                : 'bg-emerald-700 hover:bg-emerald-600 shadow-emerald-500/10'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
