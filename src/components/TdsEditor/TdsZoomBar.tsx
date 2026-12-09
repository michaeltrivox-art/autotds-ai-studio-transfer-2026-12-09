import { ZoomIn, ZoomOut, RotateCcw, Maximize2 } from 'lucide-react';

interface TdsZoomBarProps {
  zoom: number;
  onZoomChange: (newZoom: number) => void;
  onResetZoom: () => void;
}

export function TdsZoomBar({ zoom, onZoomChange, onResetZoom }: TdsZoomBarProps) {
  const zoomLevels = [0.5, 0.67, 0.75, 0.85, 0.9, 1.0, 1.1, 1.25, 1.5];

  const handleZoomIn = () => {
    const next = zoomLevels.find((z) => z > zoom + 0.01);
    onZoomChange(next !== undefined ? next : Math.min(zoom + 0.1, 1.75));
  };

  const handleZoomOut = () => {
    const prev = [...zoomLevels].reverse().find((z) => z < zoom - 0.01);
    onZoomChange(prev !== undefined ? prev : Math.max(zoom - 0.1, 0.4));
  };

  return (
    <div className="flex items-center gap-1 bg-white border border-neutral-300 rounded-md p-1 shadow-2xs text-xs select-none print:hidden">
      <button
        type="button"
        onClick={handleZoomOut}
        className="p-1 hover:bg-neutral-100 text-neutral-600 hover:text-neutral-900 rounded"
        title="Zoom Out"
      >
        <ZoomOut className="w-3.5 h-3.5" />
      </button>

      <select
        value={zoom.toFixed(2)}
        onChange={(e) => onZoomChange(parseFloat(e.target.value))}
        className="text-[11px] font-bold text-neutral-700 bg-transparent py-0.5 px-1 border border-transparent hover:border-neutral-300 rounded cursor-pointer outline-none"
      >
        {zoomLevels.map((lvl) => (
          <option key={lvl} value={lvl.toFixed(2)}>
            {Math.round(lvl * 100)}%
          </option>
        ))}
      </select>

      <button
        type="button"
        onClick={handleZoomIn}
        className="p-1 hover:bg-neutral-100 text-neutral-600 hover:text-neutral-900 rounded"
        title="Zoom In"
      >
        <ZoomIn className="w-3.5 h-3.5" />
      </button>

      {zoom !== 1 && (
        <button
          type="button"
          onClick={onResetZoom}
          className="p-1 hover:bg-neutral-100 text-neutral-500 hover:text-emerald-700 rounded ml-0.5"
          title="Reset Zoom to 100%"
        >
          <RotateCcw className="w-3 h-3" />
        </button>
      )}
    </div>
  );
}
