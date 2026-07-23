import { pdfjs } from 'react-pdf';

// Point pdf.js at its worker, bundled by Vite. Imported once (side effect)
// before any <Document> renders.
pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url,
).toString();

export const COLOR_HEX: Record<'red' | 'green' | 'blue' | 'yellow', string> = {
  red: '#ef4444',
  green: '#22c55e',
  blue: '#3b82f6',
  yellow: '#eab308',
};
