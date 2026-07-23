import { useEffect, useMemo, useRef, useState } from 'react';
import { Document, Page } from 'react-pdf';
import { COLOR_HEX } from './pdfSetup';
import {
  api,
  type Annotation,
  type AnnotationColor,
  type Point,
  type ReviewPayload,
} from '../../lib/api';
import { inputClass } from '../../components/Field';

const PAGE_W = 680;
const COLORS: AnnotationColor[] = ['red', 'green', 'blue', 'yellow'];
type Tool = 'pen' | 'highlight' | 'comment';
const clamp = (n: number) => Math.min(1, Math.max(0, n));
const newId = () => crypto.randomUUID();

export function SubmissionReviewModal({
  token,
  submissionId,
  onClose,
  onSaved,
}: {
  token: string;
  submissionId: string;
  onClose: () => void;
  onSaved?: () => void;
}) {
  const [review, setReview] = useState<ReviewPayload | null>(null);
  const [pdfData, setPdfData] = useState<Uint8Array | null>(null);
  const [items, setItems] = useState<Annotation[]>([]);
  const [numPages, setNumPages] = useState(0);
  const [tool, setTool] = useState<Tool>('pen');
  const [color, setColor] = useState<AnnotationColor>('red');
  const [grade, setGrade] = useState('');
  const [feedback, setFeedback] = useState('');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const r = await api.getReview(token, submissionId);
        if (!active) return;
        setReview(r);
        setItems(r.annotations.items ?? []);
        setGrade(r.grade ?? '');
        setFeedback(r.feedback ?? '');
        const buf = await (await fetch(r.fileUrl)).arrayBuffer();
        if (!active) return;
        setPdfData(new Uint8Array(buf));
      } catch (e) {
        if (active) setLoadError(e instanceof Error ? e.message : 'Failed to load submission');
      }
    })();
    return () => {
      active = false;
    };
  }, [token, submissionId]);

  const canAnnotate = review?.canAnnotate ?? false;
  const fileProp = useMemo(() => (pdfData ? { data: pdfData } : null), [pdfData]);

  function addItem(item: Annotation) {
    setItems((prev) => [...prev, item]);
  }

  async function save() {
    if (!grade.trim()) return setSaveError('Grade is required');
    setSaveError(null);
    setSaving(true);
    try {
      await api.markSubmission(token, submissionId, grade.trim(), feedback.trim() || undefined, {
        version: 1,
        items,
      });
      onSaved?.();
      onClose();
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : 'Failed to save');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-2 sm:p-4">
      <div className="bg-white rounded-xl w-full max-w-4xl h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 shrink-0">
          <h2 className="text-sm font-semibold text-slate-900 truncate">
            {review?.fileName ?? 'Submission'}
          </h2>
          <button onClick={onClose} className="text-slate-500 hover:text-slate-900 text-sm font-medium">
            Close ✕
          </button>
        </div>

        {/* Toolbar (tutor only) */}
        {canAnnotate && (
          <div className="flex flex-wrap items-center gap-2 px-4 py-2 border-b border-slate-200 shrink-0">
            {(['pen', 'highlight', 'comment'] as Tool[]).map((t) => (
              <button
                key={t}
                onClick={() => setTool(t)}
                className={`text-xs font-medium rounded-md px-2.5 py-1 capitalize transition ${
                  tool === t ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {t}
              </button>
            ))}
            <span className="mx-1 h-4 w-px bg-slate-200" />
            {COLORS.map((c) => (
              <button
                key={c}
                onClick={() => setColor(c)}
                aria-label={c}
                className={`h-5 w-5 rounded-full border-2 ${
                  color === c ? 'border-slate-900' : 'border-transparent'
                }`}
                style={{ backgroundColor: COLOR_HEX[c] }}
              />
            ))}
            <span className="mx-1 h-4 w-px bg-slate-200" />
            <button
              onClick={() => setItems((p) => p.slice(0, -1))}
              disabled={items.length === 0}
              className="text-xs font-medium rounded-md px-2.5 py-1 bg-slate-100 text-slate-700 hover:bg-slate-200 disabled:opacity-50"
            >
              Undo
            </button>
            <button
              onClick={() => setItems([])}
              disabled={items.length === 0}
              className="text-xs font-medium rounded-md px-2.5 py-1 bg-slate-100 text-slate-700 hover:bg-slate-200 disabled:opacity-50"
            >
              Clear
            </button>
          </div>
        )}

        {/* PDF + overlays */}
        <div className="flex-1 overflow-auto bg-slate-100 p-4">
          {loadError && <p className="text-sm text-red-600">{loadError}</p>}
          {!loadError && !fileProp && <p className="text-sm text-slate-500">Loading…</p>}
          {fileProp && (
            <Document
              file={fileProp}
              onLoadSuccess={({ numPages }) => setNumPages(numPages)}
              loading={<p className="text-sm text-slate-500">Rendering…</p>}
              error={<p className="text-sm text-red-600">Could not render this PDF.</p>}
            >
              {Array.from({ length: numPages }, (_, i) => (
                <PageLayer
                  key={i}
                  pageIndex={i}
                  tool={tool}
                  color={color}
                  canAnnotate={canAnnotate}
                  items={items.filter((it) => it.page === i)}
                  onAdd={addItem}
                />
              ))}
            </Document>
          )}
        </div>

        {/* Footer: grade + feedback + save (tutor) / read-only (tutee) */}
        <div className="border-t border-slate-200 px-4 py-3 shrink-0">
          {canAnnotate ? (
            <div className="space-y-2">
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  className={`${inputClass} sm:max-w-[10rem]`}
                  value={grade}
                  onChange={(e) => setGrade(e.target.value)}
                  placeholder="Grade (e.g. A-)"
                />
                <input
                  className={inputClass}
                  value={feedback}
                  onChange={(e) => setFeedback(e.target.value)}
                  placeholder="Feedback (optional)"
                />
                <button
                  onClick={save}
                  disabled={saving}
                  className="shrink-0 bg-slate-900 text-white rounded-lg px-4 py-2 text-sm font-medium hover:bg-slate-800 disabled:opacity-60 transition"
                >
                  {saving ? 'Saving…' : 'Save marking'}
                </button>
              </div>
              {saveError && <p className="text-xs text-red-600">{saveError}</p>}
            </div>
          ) : review?.status === 'marked' ? (
            <div>
              <p className="text-sm font-medium text-slate-900">Grade: {review.grade}</p>
              {review.feedback && <p className="text-sm text-slate-600 mt-0.5">{review.feedback}</p>}
            </div>
          ) : (
            <p className="text-sm text-slate-500">Awaiting marking.</p>
          )}
        </div>
      </div>
    </div>
  );
}

type Rect = { x: number; y: number; w: number; h: number };
const rectFrom = (a: Point, b: Point): Rect => ({
  x: Math.min(a.x, b.x),
  y: Math.min(a.y, b.y),
  w: Math.abs(a.x - b.x),
  h: Math.abs(a.y - b.y),
});

function PageLayer({
  pageIndex,
  tool,
  color,
  canAnnotate,
  items,
  onAdd,
}: {
  pageIndex: number;
  tool: Tool;
  color: AnnotationColor;
  canAnnotate: boolean;
  items: Annotation[];
  onAdd: (a: Annotation) => void;
}) {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [pen, setPen] = useState<Point[] | null>(null);
  const [hlStart, setHlStart] = useState<Point | null>(null);
  const [hl, setHl] = useState<Rect | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  function at(e: React.PointerEvent): Point {
    const r = ref.current!.getBoundingClientRect();
    return { x: clamp((e.clientX - r.left) / r.width), y: clamp((e.clientY - r.top) / r.height) };
  }

  function down(e: React.PointerEvent) {
    if (!canAnnotate) return;
    const p = at(e);
    ref.current?.setPointerCapture(e.pointerId);
    if (tool === 'pen') setPen([p]);
    else if (tool === 'highlight') {
      setHlStart(p);
      setHl({ x: p.x, y: p.y, w: 0, h: 0 });
    } else if (tool === 'comment') {
      const text = window.prompt('Comment:')?.trim();
      if (text) onAdd({ id: newId(), type: 'comment', page: pageIndex, color, x: p.x, y: p.y, text });
    }
  }
  function move(e: React.PointerEvent) {
    if (!canAnnotate) return;
    if (tool === 'pen' && pen) setPen((prev) => (prev ? [...prev, at(e)] : [at(e)]));
    else if (tool === 'highlight' && hlStart) setHl(rectFrom(hlStart, at(e)));
  }
  function up() {
    if (!canAnnotate) return;
    if (tool === 'pen' && pen) {
      if (pen.length > 1) onAdd({ id: newId(), type: 'pen', page: pageIndex, color, points: pen });
      setPen(null);
    } else if (tool === 'highlight' && hl) {
      if (hl.w > 0.005 && hl.h > 0.005)
        onAdd({ id: newId(), type: 'highlight', page: pageIndex, color, ...hl });
      setHlStart(null);
      setHl(null);
    }
  }

  const w = size?.w ?? PAGE_W;
  const h = size?.h ?? 0;

  return (
    <div className="relative mx-auto mb-4 shadow-sm bg-white" style={{ width: PAGE_W }}>
      <Page
        pageNumber={pageIndex + 1}
        width={PAGE_W}
        renderTextLayer={false}
        renderAnnotationLayer={false}
        onLoadSuccess={(page) =>
          setSize({ w: PAGE_W, h: (PAGE_W * page.originalHeight) / page.originalWidth })
        }
      />
      {size && (
        <div
          ref={ref}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          className="absolute inset-0"
          style={{ cursor: canAnnotate ? 'crosshair' : 'default', touchAction: 'none' }}
        >
          <svg width={w} height={h} className="absolute inset-0 pointer-events-none">
            {items.map((it) =>
              it.type === 'pen' ? (
                <polyline
                  key={it.id}
                  points={it.points.map((p) => `${p.x * w},${p.y * h}`).join(' ')}
                  fill="none"
                  stroke={COLOR_HEX[it.color]}
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ) : it.type === 'highlight' ? (
                <rect
                  key={it.id}
                  x={it.x * w}
                  y={it.y * h}
                  width={it.w * w}
                  height={it.h * h}
                  fill={COLOR_HEX[it.color]}
                  fillOpacity={0.3}
                />
              ) : null,
            )}
            {pen && (
              <polyline
                points={pen.map((p) => `${p.x * w},${p.y * h}`).join(' ')}
                fill="none"
                stroke={COLOR_HEX[color]}
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
            {hl && (
              <rect
                x={hl.x * w}
                y={hl.y * h}
                width={hl.w * w}
                height={hl.h * h}
                fill={COLOR_HEX[color]}
                fillOpacity={0.3}
              />
            )}
          </svg>

          {/* Comment pins */}
          {items
            .filter((it) => it.type === 'comment')
            .map((it) =>
              it.type === 'comment' ? (
                <div
                  key={it.id}
                  title={it.text}
                  className="absolute -translate-x-1/2 -translate-y-1/2 h-5 w-5 rounded-full border border-white text-white text-[10px] font-bold flex items-center justify-center shadow"
                  style={{ left: it.x * w, top: it.y * h, backgroundColor: COLOR_HEX[it.color] }}
                >
                  !
                </div>
              ) : null,
            )}
        </div>
      )}
    </div>
  );
}
