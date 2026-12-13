import { AnimatePresence, motion } from 'framer-motion';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileWarning,
  Loader2,
  Sparkles,
  X,
} from 'lucide-react';
import { GlobalWorkerOptions, getDocument, type PDFDocumentProxy } from 'pdfjs-dist';
import { useCallback, useEffect, useRef, useState } from 'react';
import { blobToArrayBuffer, getPdf } from '../lib/db';
import type { ExamType } from '../types/test';
import { AiSolverDrawer } from './AiSolverDrawer';

GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url,
).toString();

interface PdfViewerModalProps {
  pdfId: string | null;
  label: string;
  relatedAnswerPdfId?: string;
  examContext?: { examType: ExamType; title?: string };
  onClose: () => void;
}

const ZOOM_LEVELS = [1, 1.25, 1.5, 2] as const;

export function PdfViewerModal({
  pdfId,
  label,
  relatedAnswerPdfId,
  examContext,
  onClose,
}: PdfViewerModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [fileName, setFileName] = useState<string>('document.pdf');
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [pageNumber, setPageNumber] = useState<number>(1);
  const [numPages, setNumPages] = useState<number>(0);
  const [zoom, setZoom] = useState<number>(1);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [questionPdfSize, setQuestionPdfSize] = useState<number | undefined>(undefined);
  const [relatedAnswerPdfSize, setRelatedAnswerPdfSize] = useState<number | undefined>(
    undefined,
  );
  const [aiOpen, setAiOpen] = useState<boolean>(false);

  useEffect(() => {
    if (!pdfId) {
      setPdfDoc(null);
      setDownloadUrl(null);
      setError(null);
      return;
    }

    let cancelled = false;
    let activeTask: ReturnType<typeof getDocument> | null = null;
    let createdUrl: string | null = null;

    setLoading(true);
    setError(null);
    setPageNumber(1);
    setNumPages(0);
    setZoom(1);
    setAiOpen(false);
    setQuestionPdfSize(undefined);
    setRelatedAnswerPdfSize(undefined);

    (async () => {
      try {
        const record = await getPdf(pdfId);
        if (!record) {
          throw new Error('Could not load PDF from device storage.');
        }
        if (cancelled) return;

        setFileName(record.name || 'document.pdf');
        setQuestionPdfSize(record.size);
        createdUrl = URL.createObjectURL(record.blob);
        setDownloadUrl(createdUrl);

        if (relatedAnswerPdfId) {
          getPdf(relatedAnswerPdfId)
            .then((ans) => {
              if (!cancelled && ans) setRelatedAnswerPdfSize(ans.size);
            })
            .catch(() => undefined);
        }

        const raw = record.data ?? (await blobToArrayBuffer(record.blob));
        const copy = new Uint8Array(raw.slice(0));
        const task = getDocument({ data: copy });
        activeTask = task;
        const doc = await task.promise;
        if (cancelled) {
          void task.destroy?.();
          return;
        }
        setPdfDoc(doc);
        setNumPages(doc.numPages);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : 'Could not load PDF file.',
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      void activeTask?.destroy?.();
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [pdfId, relatedAnswerPdfId]);

  const captureCurrentPageJpeg = useCallback(async (): Promise<string> => {
    if (!pdfDoc) {
      return canvasRef.current?.toDataURL('image/jpeg', 0.88) ?? '';
    }
    try {
      const page = await pdfDoc.getPage(pageNumber);
      const viewport = page.getViewport({ scale: 1.75 });
      const offscreen = document.createElement('canvas');
      offscreen.width = Math.floor(viewport.width);
      offscreen.height = Math.floor(viewport.height);
      const ctx = offscreen.getContext('2d');
      if (!ctx) {
        return canvasRef.current?.toDataURL('image/jpeg', 0.88) ?? '';
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, offscreen.width, offscreen.height);
      await page.render({ canvasContext: ctx, viewport, canvas: offscreen }).promise;
      return offscreen.toDataURL('image/jpeg', 0.88);
    } catch {
      return canvasRef.current?.toDataURL('image/jpeg', 0.88) ?? '';
    }
  }, [pdfDoc, pageNumber]);

  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return;

    let cancelled = false;
    let activeRenderTask: { cancel?: () => void; promise: Promise<unknown> } | null =
      null;

    (async () => {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled || !canvasRef.current) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const targetCssWidth = Math.min(window.innerWidth - 32, 398);
        const fitScale =
          baseViewport.width > 0 ? targetCssWidth / baseViewport.width : 1;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        const viewport = page.getViewport({ scale: fitScale * zoom * dpr });
        const canvas = canvasRef.current;
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        canvas.style.width = `${Math.floor(viewport.width / dpr)}px`;
        canvas.style.height = `${Math.floor(viewport.height / dpr)}px`;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const renderTask = page.render({ canvasContext: ctx, viewport, canvas });
        activeRenderTask = renderTask;
        await renderTask.promise;
      } catch (err) {
        if (
          err &&
          typeof err === 'object' &&
          'name' in err &&
          (err as { name?: string }).name === 'RenderingCancelledException'
        ) {
          return;
        }
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : 'Could not load PDF page.',
          );
        }
      }
    })();

    return () => {
      cancelled = true;
      activeRenderTask?.cancel?.();
    };
  }, [pdfDoc, pageNumber, zoom]);

  return (
    <AnimatePresence>
      {pdfId && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={label}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex flex-col bg-[#060911]/95 backdrop-blur-xl"
        >
          {/* Top Viewer Bar */}
          <div className="safe-pt flex items-center justify-between gap-2 border-b border-slate-800 bg-[#0b101b] px-4 pb-3">
            <div className="min-w-0">
              <div className="truncate font-display text-sm font-bold text-white">
                {label}
              </div>
              <div className="truncate text-[11px] text-slate-400">
                {fileName}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {pdfDoc && !error && (
                <button
                  type="button"
                  onClick={() => setAiOpen((v) => !v)}
                  className={`inline-flex h-10 items-center gap-1.5 rounded-xl px-2.5 text-xs font-bold transition ${
                    aiOpen
                      ? 'bg-gradient-to-r from-cyan-500 to-violet-600 text-white shadow'
                      : 'border border-cyan-500/40 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25'
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>AI Solve</span>
                </button>
              )}
              {downloadUrl && (
                <a
                  href={downloadUrl}
                  download={fileName}
                  aria-label="Download PDF"
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-2.5 text-xs font-semibold text-white hover:bg-slate-700"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Download</span>
                </a>
              )}
              <button
                type="button"
                aria-label="Close viewer"
                onClick={onClose}
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-slate-800 text-slate-200 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Canvas Scroll Viewport */}
          <div
            data-testid="pdf-scroll-container"
            className="flex-1 overflow-auto p-4"
          >
            {loading ? (
              <div className="mt-20 flex flex-col items-center gap-3 text-slate-300">
                <Loader2 className="h-8 w-8 animate-spin text-cyan-400" />
                <span className="text-xs font-medium">Rendering PDF...</span>
              </div>
            ) : error ? (
              <div className="mx-auto mt-16 max-w-xs rounded-3xl border border-rose-500/30 bg-rose-950/30 p-6 text-center">
                <FileWarning className="mx-auto h-10 w-10 text-rose-400" />
                <p className="mt-3 text-sm font-semibold text-white">
                  Could not load PDF
                </p>
                <p className="mt-1 text-xs text-slate-400">{error}</p>
              </div>
            ) : (
              <canvas
                ref={canvasRef}
                className="mx-auto block rounded-xl bg-white shadow-2xl shadow-black/60"
              />
            )}
          </div>

          {/* AI Question Solver Drawer */}
          {pdfId && (
            <AiSolverDrawer
              open={aiOpen}
              pdfId={pdfId}
              currentPage={pageNumber}
              captureCurrentPageJpeg={captureCurrentPageJpeg}
              questionPdfSize={questionPdfSize}
              relatedAnswerPdfId={relatedAnswerPdfId}
              relatedAnswerPdfSize={relatedAnswerPdfSize}
              examContext={examContext}
              onClose={() => setAiOpen(false)}
            />
          )}

          {/* Bottom Page & Zoom Controls */}
          {!error && numPages > 0 && (
            <div className="safe-pb flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 bg-[#0b101b] px-4 pt-3">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Previous page"
                  disabled={pageNumber <= 1}
                  onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-slate-800 text-white disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span
                  data-testid="pdf-page-indicator"
                  className="font-mono-num px-2 text-xs font-semibold text-slate-200"
                >
                  Page {pageNumber} / {numPages}
                </span>
                <button
                  type="button"
                  aria-label="Next page"
                  disabled={pageNumber >= numPages}
                  onClick={() =>
                    setPageNumber((p) => Math.min(numPages, p + 1))
                  }
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-slate-800 text-white disabled:opacity-40"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              <div className="flex items-center gap-1 rounded-xl bg-slate-900 p-1 ring-1 ring-slate-800">
                {ZOOM_LEVELS.map((z) => {
                  const active = zoom === z;
                  return (
                    <button
                      key={z}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setZoom(z)}
                      className={`font-mono-num rounded-lg px-2 py-1.5 text-[11px] font-bold transition ${
                        active
                          ? 'bg-cyan-500/25 text-cyan-200'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {z}x
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
