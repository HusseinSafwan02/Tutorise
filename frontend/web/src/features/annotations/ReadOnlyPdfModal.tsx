import { useEffect, useMemo, useState } from 'react';
import { Document, Page } from 'react-pdf';
import './pdfSetup';

const PAGE_WIDTH = 760;

export function ReadOnlyPdfModal({
  fileUrl,
  fileName,
  onClose,
}: {
  fileUrl: string;
  fileName: string;
  onClose: () => void;
}) {
  const [pdfData, setPdfData] = useState<Uint8Array | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch(fileUrl)
      .then((response) => {
        if (!response.ok) throw new Error('Failed to download PDF');
        return response.arrayBuffer();
      })
      .then((buffer) => active && setPdfData(new Uint8Array(buffer)))
      .catch((reason) =>
        active &&
        setError(reason instanceof Error ? reason.message : 'Failed to load PDF'),
      );
    return () => {
      active = false;
    };
  }, [fileUrl]);

  const file = useMemo(() => (pdfData ? { data: pdfData } : null), [pdfData]);

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-2 sm:p-4">
      <div className="flex h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl bg-white">
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-3">
          <h2 className="truncate text-sm font-semibold text-slate-900">{fileName}</h2>
          <button
            type="button"
            onClick={onClose}
            className="text-sm font-medium text-slate-500 hover:text-slate-900"
          >
            Close ✕
          </button>
        </div>
        <div className="flex-1 overflow-auto bg-slate-100 p-4">
          {error && <p className="text-sm text-red-600">{error}</p>}
          {!error && !file && <p className="text-sm text-slate-500">Loading…</p>}
          {file && (
            <Document
              file={file}
              onLoadSuccess={({ numPages: count }) => setNumPages(count)}
              loading={<p className="text-sm text-slate-500">Rendering…</p>}
              error={<p className="text-sm text-red-600">Could not render this PDF.</p>}
            >
              {Array.from({ length: numPages }, (_, index) => (
                <div
                  key={index}
                  className="mx-auto mb-4 w-fit bg-white shadow-sm"
                >
                  <Page
                    pageNumber={index + 1}
                    width={PAGE_WIDTH}
                    renderTextLayer={false}
                    renderAnnotationLayer={false}
                  />
                </div>
              ))}
            </Document>
          )}
        </div>
      </div>
    </div>
  );
}
