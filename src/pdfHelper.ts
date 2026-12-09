import jsPDF from 'jspdf';
import html2canvas from 'html2canvas-pro';
import { TdsDocument } from '../types';

const EXPORT_STYLE = `
  input {
    padding-top: 4px !important;
    padding-bottom: 4px !important;
    font-size: 11.5px !important;
    line-height: 1.5 !important;
  }
  textarea {
    overflow: visible !important;
    overflow-wrap: anywhere !important;
    white-space: pre-wrap !important;
    resize: none !important;
  }
  td, th {
    overflow-wrap: anywhere !important;
  }
  #tds-document-canvas table[data-export-metadata] tbody td {
    vertical-align: middle !important;
  }
`;

const renderTdsCanvas = async (
  element: HTMLElement,
): Promise<{ canvas: HTMLCanvasElement; rowBreaks: number[] }> => {
  let rowBreaks: number[] = [];
  const canvas = await html2canvas(element, {
    scale: 2,
    useCORS: true,
    logging: false,
    backgroundColor: '#ffffff',
    windowWidth: element.scrollWidth,
    onclone: (clonedDoc, clonedElement) => {
      if (!clonedElement) return;

      clonedElement.style.boxShadow = 'none';
      clonedElement.style.transform = 'none';
      clonedElement.style.margin = '0 auto';

      const controlsToHide = clonedDoc.querySelectorAll(
        '.print\\:hidden, [data-export-hidden="true"], button, input[type="file"], .cursor-col-resize'
      );
      controlsToHide.forEach((control) => {
        (control as HTMLElement).style.display = 'none';
      });

      const style = clonedDoc.createElement('style');
      style.textContent = EXPORT_STYLE;
      clonedDoc.head.appendChild(style);

      clonedElement.querySelectorAll('input').forEach((input) => {
        input.setAttribute('value', input.value);
        input.style.border = 'none';
        input.style.outline = 'none';
        input.style.backgroundColor = 'transparent';

        const metadataCell = input.closest(
          'table[data-export-metadata] tbody td'
        );
        if (!metadataCell) return;

        const inputStyle = clonedDoc.defaultView?.getComputedStyle(input);
        const value = input.value || input.placeholder;
        const centeredValue = clonedDoc.createElement('span');
        centeredValue.textContent = value;
        centeredValue.style.cssText = `
          box-sizing: border-box;
          display: flex;
          align-items: center;
          justify-content: center;
          width: 100%;
          min-height: ${input.getBoundingClientRect().height}px;
          text-align: center;
          white-space: pre-wrap;
          overflow-wrap: anywhere;
          word-break: break-word;
          overflow: visible;
          font-family: ${inputStyle?.fontFamily || 'inherit'};
          font-size: ${inputStyle?.fontSize || '11.5px'};
          font-weight: ${inputStyle?.fontWeight || '500'};
          line-height: 1.5;
          letter-spacing: ${inputStyle?.letterSpacing || 'normal'};
          color: ${input.value ? inputStyle?.color || 'inherit' : '#a3a3a3'};
        `;
        input.replaceWith(centeredValue);
      });

      clonedElement.querySelectorAll('textarea').forEach((textarea) => {
        textarea.textContent = textarea.value;
      });

      const clonedBounds = clonedElement.getBoundingClientRect();
      rowBreaks = Array.from(clonedElement.querySelectorAll('tr'))
        .map((row) => (row.getBoundingClientRect().bottom - clonedBounds.top) / clonedBounds.height)
        .filter((bottom) => bottom > 0 && bottom < 1)
        .sort((a, b) => a - b);
    },
  });
  return { canvas, rowBreaks };
};

const addCanvasAsPages = (
  pdf: jsPDF,
  canvas: HTMLCanvasElement,
  rowBreakRatios: number[],
  isFirstPage: boolean,
): void => {
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 12;
  const footerHeight = 10;
  const contentWidth = pageWidth - margin * 2;
  const contentHeight = pageHeight - margin * 2 - footerHeight;
  const scale = contentWidth / canvas.width;
  const maxSliceHeight = Math.max(1, Math.floor(contentHeight / scale));
  const rowBreaks = rowBreakRatios.map((ratio) => Math.round(ratio * canvas.height));
  const slices: Array<{ top: number; height: number }> = [];
  let top = 0;

  while (top < canvas.height) {
    const targetBottom = Math.min(top + maxSliceHeight, canvas.height);
    const preferredBreak = rowBreaks
      .filter((bottom) => bottom > top + maxSliceHeight * 0.65 && bottom <= targetBottom)
      .pop();
    const bottom = preferredBreak || targetBottom;
    slices.push({ top, height: bottom - top });
    top = bottom;
  }

  slices.forEach((slice, index) => {
    if (!isFirstPage || index > 0) pdf.addPage();

    const pageCanvas = document.createElement('canvas');
    pageCanvas.width = canvas.width;
    pageCanvas.height = slice.height;
    const context = pageCanvas.getContext('2d');
    if (!context) throw new Error('Could not create a canvas for PDF pagination');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
    context.drawImage(
      canvas,
      0,
      slice.top,
      canvas.width,
      slice.height,
      0,
      0,
      pageCanvas.width,
      pageCanvas.height,
    );

    pdf.addImage(
      pageCanvas.toDataURL('image/png'),
      'PNG',
      margin,
      margin,
      contentWidth,
      slice.height * scale,
      undefined,
      'FAST',
    );
    pdf.setDrawColor(220, 224, 228);
    pdf.line(margin, pageHeight - margin - 5, pageWidth - margin, pageHeight - margin - 5);
    pdf.setFontSize(8);
    pdf.setTextColor(110, 116, 124);
    pdf.text(`TDS Studio | Page ${pdf.getNumberOfPages()}`, pageWidth / 2, pageHeight - margin, {
      align: 'center',
    });
  });
};

const createPdf = (): jsPDF => new jsPDF({
  orientation: 'portrait',
  unit: 'mm',
  format: 'a4',
});

const savePdf = (pdf: jsPDF, fileName: string): void => {
  pdf.save(fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`);
};

export const exportElementToPdf = async (
  elementId: string,
  fileName: string = 'Technical_Data_Sheet.pdf'
): Promise<void> => {
  const element = document.getElementById(elementId);
  if (!element) {
    throw new Error(`Element with id ${elementId} not found`);
  }

  const originalShadow = element.style.boxShadow;
  element.style.boxShadow = 'none';

  try {
    const { canvas, rowBreaks } = await renderTdsCanvas(element);
    const pdf = createPdf();
    addCanvasAsPages(pdf, canvas, rowBreaks, true);
    savePdf(pdf, fileName);
  } catch (error) {
    console.error('PDF generation error:', error);
    throw error;
  } finally {
    element.style.boxShadow = originalShadow;
  }
};

export const triggerPrint = async (
  fileName: string = 'Technical_Data_Sheet.pdf',
  elementId: string = 'tds-document-canvas'
): Promise<'native' | 'pdf_fallback'> => {
  let beforePrintFired = false;
  const onBeforePrint = () => {
    beforePrintFired = true;
  };
  window.addEventListener('beforeprint', onBeforePrint, { once: true });

  try {
    window.print();
  } catch (error) {
    console.warn('window.print threw an error; attempting print-ready PDF fallback.', error);
  } finally {
    window.removeEventListener('beforeprint', onBeforePrint);
  }

  const isEmbeddedIframe = (() => {
    try {
      return window.self !== window.top;
    } catch {
      return true;
    }
  })();

  if (!beforePrintFired && isEmbeddedIframe) {
    const target = document.getElementById(elementId);
    if (target) {
      await exportElementToPdf(elementId, fileName);
      return 'pdf_fallback';
    }
  }

  return 'native';
};

export const exportAllSheetsToPdf = async (
  sheets: TdsDocument[],
  setActiveSheetIndex: (idx: number) => void,
  fileName: string = 'All_TDS_Sheets_Workbook.pdf'
): Promise<void> => {
  const pdf = createPdf();
  let pageCount = 0;

  for (let i = 0; i < sheets.length; i++) {
    setActiveSheetIndex(i);
    await new Promise((resolve) => setTimeout(resolve, 350));

    const element = document.getElementById('tds-document-canvas');
    if (!element) {
      throw new Error('TDS document canvas not found while exporting all sheets');
    }

    const originalShadow = element.style.boxShadow;
    element.style.boxShadow = 'none';
    try {
      const { canvas, rowBreaks } = await renderTdsCanvas(element);
      addCanvasAsPages(pdf, canvas, rowBreaks, pageCount === 0);
      pageCount++;
    } catch (error) {
      console.error(`Error exporting sheet ${i + 1}:`, error);
      throw error;
    } finally {
      element.style.boxShadow = originalShadow;
    }
  }

  if (pageCount === 0) {
    throw new Error('No TDS sheets were available to export');
  }
  savePdf(pdf, fileName);
};
