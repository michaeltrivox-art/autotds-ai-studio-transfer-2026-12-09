import React, { useRef, useState, useEffect } from 'react';
import { Upload, Maximize, Image as ImageIcon, Trash2, Plus } from 'lucide-react';
import { TdsImage } from '../../types';

const BLOCKED_ARTWORK_NAME = /(?:placeholder|dummy|thumbnail|watermark|(?:^|[\s_.-])icon(?:$|[\s_.-])|(?:company|corporate|header|footer|brand)[\s_.-]*logo|logo[\s_.-]*(?:company|corporate|header|footer|brand))/i;
const isAllowedArtworkName = (name = '') => !BLOCKED_ARTWORK_NAME.test(name);

interface TdsImageGalleryProps {
  images: TdsImage[];
  onChange: (images: TdsImage[]) => void;
  canCreate?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
}

export function TdsImageGallery({
  images,
  onChange,
  canCreate = true,
  canEdit = true,
  canDelete = true,
}: TdsImageGalleryProps) {
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const addMoreInputRef = useRef<HTMLInputElement>(null);
  const [replacingId, setReplacingId] = useState<string | null>(null);
  const visibleImages = images.filter((image) => isAllowedArtworkName(image.name));
  const blockedImages = images.filter((image) => !isAllowedArtworkName(image.name));

  // Global Paste Handler
  useEffect(() => {
    if (!canCreate) return;
    const handlePaste = (e: ClipboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.indexOf('image') !== -1) {
          const blob = items[i].getAsFile();
          if (blob) {
            handleFile(blob);
            e.preventDefault();
          }
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [images, canCreate]);

  const handleFile = (file: File, replaceId?: string | null) => {
    if (!file.type.startsWith('image/')) {
      alert('Please select a valid image file.');
      return;
    }
    if (!isAllowedArtworkName(file.name)) {
      alert('This file appears to be a placeholder or unrelated logo and cannot be added as artwork.');
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => alert('The selected artwork could not be read. Please choose another image.');
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        alert('The selected artwork could not be read. Please choose another image.');
        return;
      }

      const imageUrl = reader.result;
      const preview = new Image();
      preview.onerror = () => alert('The selected file is not a valid, readable image.');
      preview.onload = () => {
        if (preview.naturalWidth === 0 || preview.naturalHeight === 0) {
          alert('The selected file is not a valid, readable image.');
          return;
        }
        if (replaceId) {
          const newImages = images.map((img) =>
            img.id === replaceId ? { ...img, url: imageUrl, name: file.name } : img
          );
          onChange(newImages);
        } else {
          const newImage: TdsImage = {
            id: `img-${Math.random().toString(36).substring(2, 9)}-${Math.random().toString(36).substr(2, 9)}`,
            url: imageUrl,
            name: file.name,
            height: 440,
          };
          onChange([...images, newImage]);
        }
        setReplacingId(null);
      };
      preview.src = imageUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleDelete = (id: string) => {
    onChange(images.filter((img) => img.id !== id));
  };

  const handleFit = (id: string) => {
    onChange(
      images.map((img) => (img.id === id ? { ...img, height: 440 } : img))
    );
  };

  const handleResize = (id: string, newHeight: number) => {
    onChange(
      images.map((img) => (img.id === id ? { ...img, height: newHeight } : img))
    );
  };

  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };
  const onDragLeave = () => setIsDragging(false);
  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFile(file);
  };

  return (
    <div className="w-full flex flex-col items-center">
      <input
        type="file"
        ref={fileInputRef}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleFile(file);
          if (fileInputRef.current) fileInputRef.current.value = '';
        }}
        accept="image/*"
        className="hidden"
      />
      <input
        type="file"
        ref={addMoreInputRef}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleFile(file, replacingId);
          if (addMoreInputRef.current) addMoreInputRef.current.value = '';
        }}
        accept="image/*"
        className="hidden"
      />

      {visibleImages.length > 0 ? (
        <div className="w-full flex flex-col gap-4 py-4 px-4 bg-white border-b border-neutral-300 print:p-0 print:border-none">
          {blockedImages.length > 0 && (
            <div className="text-center text-xs text-amber-800 print:hidden">
              {blockedImages.length} unrelated logo or placeholder image{blockedImages.length === 1 ? '' : 's'} hidden from artwork.
              {canDelete && blockedImages.map((image) => (
                <button
                  key={image.id}
                  type="button"
                  onClick={() => handleDelete(image.id)}
                  className="ml-2 underline"
                >
                  Remove {image.name || 'image'}
                </button>
              ))}
            </div>
          )}
          {visibleImages.map((img) => (
            <ImageBlock
              key={img.id}
              image={img}
              canEdit={canEdit}
              canDelete={canDelete}
              onDelete={() => handleDelete(img.id)}
              onFit={() => handleFit(img.id)}
              onReplace={() => {
                setReplacingId(img.id);
                addMoreInputRef.current?.click();
              }}
              onResize={(newHeight) => handleResize(img.id, newHeight)}
            />
          ))}
          {canCreate && (
            <div className="flex justify-center mt-2 print:hidden">
              <button
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-2 px-4 py-2 text-sm font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg border border-emerald-200 transition-colors"
              >
                <Plus className="w-4 h-4" /> Add Another Image
              </button>
            </div>
          )}
        </div>
      ) : blockedImages.length > 0 ? (
        <div className="w-full border-b border-neutral-300 bg-amber-50 px-4 py-3 text-center text-xs text-amber-800">
          {blockedImages.length} unrelated logo or placeholder image{blockedImages.length === 1 ? '' : 's'} hidden from artwork.
          {canDelete && blockedImages.map((image) => (
            <button
              key={image.id}
              type="button"
              onClick={() => handleDelete(image.id)}
              className="ml-2 underline"
            >
              Remove {image.name || 'image'}
            </button>
          ))}
        </div>
      ) : canCreate ? (
          <div
            onDragOver={onDragOver}
            onDragLeave={onDragLeave}
            onDrop={onDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`w-full py-16 flex flex-col items-center justify-center cursor-pointer transition-colors border-b border-neutral-300 outline-none ${
              isDragging ? 'bg-emerald-50' : 'bg-white hover:bg-neutral-50/50'
            }`}
          >
            <div className="w-12 h-12 bg-white border border-neutral-200 shadow-sm rounded-full flex items-center justify-center mb-3 text-emerald-600">
              <ImageIcon className="w-6 h-6" />
            </div>
            <p className="text-sm font-semibold text-neutral-800">
              Click to add image, or drag & drop
            </p>
            <p className="text-xs text-neutral-500 mt-1 flex items-center gap-1">
              You can also paste an image directly with <kbd className="bg-neutral-200 px-1.5 py-0.5 rounded font-mono text-[10px] text-neutral-700">Ctrl+V</kbd>
            </p>
          </div>
        ) : (
          <div className="w-full py-14 flex flex-col items-center justify-center border-b border-neutral-300 bg-neutral-50/50">
            <ImageIcon className="w-6 h-6 text-neutral-400 mb-2" />
            <p className="text-xs font-medium text-neutral-500">No artwork images attached.</p>
          </div>
      )}
    </div>
  );
}

function ImageBlock({ 
  image,
  canEdit,
  canDelete,
  onDelete,
  onFit,
  onReplace,
  onResize,
}: {
  key?: string;
  image: TdsImage;
  canEdit: boolean;
  canDelete: boolean;
  onDelete: () => void;
  onFit: () => void;
  onReplace: () => void;
  onResize: (height: number) => void;
}) {
  const [currentHeight, setCurrentHeight] = useState(Math.max(image.height, 260));
  const currentHeightRef = useRef(currentHeight);
  const isResizingRef = useRef(false);
  const startYRef = useRef(0);
  const startHeightRef = useRef(0);

  // Sync prop changes
  useEffect(() => {
    const nextHeight = Math.max(image.height, 260);
    setCurrentHeight(nextHeight);
    currentHeightRef.current = nextHeight;
  }, [image.height]);

  const startResize = (e: React.MouseEvent) => {
    if (!canEdit) return;
    e.preventDefault();
    e.stopPropagation();
    isResizingRef.current = true;
    startYRef.current = e.clientY;
    startHeightRef.current = currentHeight;

    const onMouseMove = (moveEvent: MouseEvent) => {
      if (!isResizingRef.current) return;
      const diffY = moveEvent.clientY - startYRef.current;
      const newH = Math.max(100, Math.round(startHeightRef.current + diffY));
      currentHeightRef.current = newH;
      setCurrentHeight(newH);
    };

    const onMouseUp = () => {
      if (isResizingRef.current) {
        isResizingRef.current = false;
        onResize(currentHeightRef.current);
      }
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  return (
    <div className="relative group w-full flex flex-col bg-white border border-neutral-200 rounded-lg overflow-hidden shadow-sm print:border-none print:shadow-none print:break-inside-avoid">
      {/* Action Toolbar */}
      {(canEdit || canDelete) && (
        <div className="absolute top-2 right-2 flex items-center gap-2 bg-neutral-900/90 backdrop-blur-sm text-white p-1.5 rounded-lg shadow-xl opacity-0 group-hover:opacity-100 transition-opacity z-30 print:hidden">
          {canEdit && (
            <>
              <button
                onClick={onReplace}
                className="px-2 py-1.5 hover:bg-white/20 rounded flex items-center gap-1.5 text-xs font-medium transition-colors"
                title="Replace Image"
              >
                <Upload className="w-3.5 h-3.5" /> Replace
              </button>
              <button
                onClick={onFit}
                className="px-2 py-1.5 hover:bg-white/20 rounded flex items-center gap-1.5 text-xs font-medium transition-colors"
                title="Fit to Area"
              >
                <Maximize className="w-3.5 h-3.5" /> Fit
              </button>
            </>
          )}
          {canEdit && canDelete && <div className="w-px h-4 bg-white/20 mx-1"></div>}
          {canDelete && (
            <button
              onClick={onDelete}
              className="px-2 py-1.5 bg-rose-600 hover:bg-rose-500 rounded flex items-center gap-1.5 text-xs font-bold shadow-sm transition-colors"
              title="Delete Image"
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete
            </button>
          )}
        </div>
      )}

      <div
        className="w-full flex items-center justify-center p-2"
        style={{ height: `${currentHeight}px` }}
      >
        <img
          src={image.url}
          alt={image.name || 'Artwork'}
          className="max-w-full max-h-full object-contain select-none pointer-events-none"
        />
      </div>

      {canEdit && (
        <div
          onMouseDown={startResize}
          className="absolute bottom-0 left-0 right-0 h-4 bg-emerald-500/0 hover:bg-emerald-500/20 cursor-ns-resize flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all z-20 print:hidden"
          title="Drag to resize height"
        >
          <div className="w-12 h-1 bg-emerald-600/50 rounded-full"></div>
        </div>
      )}
    </div>
  );
}
