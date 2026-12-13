import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  FileCheck2,
  KeyRound,
  Loader2,
  Maximize2,
  Minimize2,
  Send,
  Settings2,
  Sparkles,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import ReactMarkdown from 'react-markdown';
import rehypeKatex from 'rehype-katex';
import remarkMath from 'remark-math';
import {
  clearGeminiApiKey,
  getGeminiApiKey,
  getGeminiModel,
  setGeminiApiKey,
  setGeminiModel,
  type GeminiModel,
} from '../lib/aiSettings';
import { blobToArrayBuffer, getPdf } from '../lib/db';
import {
  MAX_INLINE_RAW_BYTES,
  buildSolvePrompt,
  isAbortError,
  solveQuestionWithGemini,
  type AiTurn,
} from '../lib/gemini';
import type { ExamType } from '../types/test';

interface AiSolverDrawerProps {
  open: boolean;
  pdfId: string;
  currentPage: number;
  captureCurrentPageJpeg: () => Promise<string>;
  questionPdfSize?: number;
  relatedAnswerPdfId?: string;
  relatedAnswerPdfSize?: number;
  examContext?: { examType: ExamType; title?: string };
  onClose: () => void;
}

interface ConversationMediaContext {
  mode: 'page' | 'full_pdf';
  pageNumber: number;
  checkAnswerPdf: boolean;
  model: GeminiModel;
  pageImageDataUrl?: string;
  questionPdfBuffer?: ArrayBuffer;
  answerPdfBuffer?: ArrayBuffer;
}

interface CachedConversation {
  turns: AiTurn[];
  context: ConversationMediaContext;
}

const sessionSolverCache = new Map<string, CachedConversation>();

export function clearSolverSessionCache(): void {
  sessionSolverCache.clear();
}

export function AiSolverDrawer({
  open,
  pdfId,
  currentPage,
  captureCurrentPageJpeg,
  questionPdfSize,
  relatedAnswerPdfId,
  relatedAnswerPdfSize,
  examContext,
  onClose,
}: AiSolverDrawerProps) {
  const [apiKey, setApiKey] = useState<string>(() => getGeminiApiKey());
  const [keyDraft, setKeyDraft] = useState<string>('');
  const [showKey, setShowKey] = useState<boolean>(false);
  const [showSettings, setShowSettings] = useState<boolean>(false);
  const [model, setModel] = useState<GeminiModel>(() => getGeminiModel());
  const [expanded, setExpanded] = useState<boolean>(false);

  const [questionNumber, setQuestionNumber] = useState<string>('');
  const [mode, setMode] = useState<'page' | 'full_pdf'>('page');
  const [checkAnswerPdf, setCheckAnswerPdf] = useState<boolean>(false);
  const [followUp, setFollowUp] = useState<string>('');

  const [turns, setTurns] = useState<AiTurn[]>([]);
  const [activeQuestion, setActiveQuestion] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean>(false);

  const activeThreadRef = useRef<{
    cacheKey: string;
    context: ConversationMediaContext;
  } | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const requestSeqRef = useRef<number>(0);
  const activePdfRef = useRef<string>(pdfId);

  useEffect(() => {
    activePdfRef.current = pdfId;
    abortRef.current?.abort();
    abortRef.current = null;
    requestSeqRef.current += 1;
    activeThreadRef.current = null;
    setTurns([]);
    setActiveQuestion('');
    setError(null);
    setLoading(false);
    setFollowUp('');
    setCheckAnswerPdf(false);
    setMode('page');
  }, [pdfId]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      requestSeqRef.current += 1;
    };
  }, []);

  const qBytes = questionPdfSize ?? 0;
  const aBytes = relatedAnswerPdfSize ?? 0;

  const fullPdfTooLargeAlone = qBytes > MAX_INLINE_RAW_BYTES;
  const combinedExceedsCap =
    Boolean(relatedAnswerPdfId) && qBytes + aBytes > MAX_INLINE_RAW_BYTES;
  const fullPdfDisabled =
    fullPdfTooLargeAlone || (checkAnswerPdf && combinedExceedsCap);
  const answerPdfTooLargeAlone = aBytes > MAX_INLINE_RAW_BYTES - 1024 * 1024;

  const sizeHint = fullPdfTooLargeAlone
    ? 'PDF exceeds 12 MB inline limit — use This Page.'
    : checkAnswerPdf && combinedExceedsCap
      ? 'Question + Answer PDF exceed 12 MB combined — use This Page.'
      : null;

  const buildCacheKey = (
    qNo: string,
    activeMode: 'page' | 'full_pdf',
    activeModel: GeminiModel,
  ) =>
    `${pdfId}:${activeModel}:${activeMode}:${activeMode === 'page' ? currentPage : 'all'}:${checkAnswerPdf ? 'ans' : 'noans'}:${qNo.trim().toLowerCase()}`;

  const handleSaveKey = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = keyDraft.trim();
    if (!trimmed) {
      if (apiKey) {
        setShowSettings(false);
        setError(null);
        return;
      }
      setError('Please enter a valid Gemini API key.');
      return;
    }

    const saved = setGeminiApiKey(trimmed);
    setApiKey(saved);
    setKeyDraft('');
    setShowSettings(false);
    setError(null);
  };

  const handleClearKey = () => {
    clearGeminiApiKey();
    setApiKey('');
    setKeyDraft('');
    setShowSettings(false);
    setError(null);
  };

  const handleModelChange = (nextModel: GeminiModel) => {
    setModel(nextModel);
    setGeminiModel(nextModel);
  };

  const handleToggleAnswerCheck = () => {
    const next = !checkAnswerPdf;
    setCheckAnswerPdf(next);
    if (next && mode === 'full_pdf' && combinedExceedsCap) {
      setMode('page');
    }
  };

  const loadMediaInputs = async (activeMode: 'page' | 'full_pdf') => {
    let pageImageDataUrl: string | undefined;
    let questionPdfBuffer: ArrayBuffer | undefined;
    let answerPdfBuffer: ArrayBuffer | undefined;

    if (activeMode === 'page') {
      pageImageDataUrl = await captureCurrentPageJpeg();
    } else {
      const qRecord = await getPdf(pdfId);
      if (!qRecord) throw new Error('Could not read Question Paper PDF.');
      questionPdfBuffer = qRecord.data ?? (await blobToArrayBuffer(qRecord.blob));
    }

    if (checkAnswerPdf && relatedAnswerPdfId) {
      const aRecord = await getPdf(relatedAnswerPdfId);
      if (aRecord) {
        answerPdfBuffer = aRecord.data ?? (await blobToArrayBuffer(aRecord.blob));
      }
    }

    return { pageImageDataUrl, questionPdfBuffer, answerPdfBuffer };
  };

  const handleSolve = async (e: FormEvent) => {
    e.preventDefault();
    const qNo = questionNumber.trim();
    if (!qNo) {
      setError('Enter a question number (e.g. 14 or Q14).');
      return;
    }

    const effectiveMode = fullPdfDisabled && mode === 'full_pdf' ? 'page' : mode;
    const cacheKey = buildCacheKey(qNo, effectiveMode, model);
    const cached = sessionSolverCache.get(cacheKey);
    if (cached) {
      setActiveQuestion(qNo);
      setTurns(cached.turns);
      activeThreadRef.current = { cacheKey, context: cached.context };
      setError(null);
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const seq = ++requestSeqRef.current;
    const targetPdfId = pdfId;
    const targetPage = currentPage;
    const targetModel = model;
    const targetCheckAnswer = checkAnswerPdf;

    setLoading(true);
    setError(null);
    setActiveQuestion(qNo);

    try {
      const media = await loadMediaInputs(effectiveMode);
      if (
        controller.signal.aborted ||
        seq !== requestSeqRef.current ||
        activePdfRef.current !== targetPdfId
      ) {
        return;
      }

      const result = await solveQuestionWithGemini({
        apiKey,
        model: targetModel,
        questionNumber: qNo,
        mode: effectiveMode,
        pageNumber: targetPage,
        ...media,
        examContext,
        signal: controller.signal,
      });

      if (
        controller.signal.aborted ||
        seq !== requestSeqRef.current ||
        activePdfRef.current !== targetPdfId
      ) {
        return;
      }

      const initialPrompt = buildSolvePrompt({
        questionNumber: qNo,
        mode: effectiveMode,
        pageNumber: targetPage,
        hasAnswerSheet: Boolean(media.answerPdfBuffer),
        examContext,
      });
      const nextTurns: AiTurn[] = [
        { role: 'user', text: initialPrompt },
        { role: 'model', text: result.answerText },
      ];
      const context: ConversationMediaContext = {
        mode: effectiveMode,
        pageNumber: targetPage,
        checkAnswerPdf: targetCheckAnswer,
        model: targetModel,
        ...media,
      };
      sessionSolverCache.set(cacheKey, { turns: nextTurns, context });
      activeThreadRef.current = { cacheKey, context };
      setTurns(nextTurns);
    } catch (err) {
      if (isAbortError(err)) return;
      if (seq !== requestSeqRef.current || activePdfRef.current !== targetPdfId) {
        return;
      }
      setError(err instanceof Error ? err.message : 'Could not solve question.');
    } finally {
      if (seq === requestSeqRef.current && activePdfRef.current === targetPdfId) {
        setLoading(false);
      }
    }
  };

  const handleFollowUp = async (e: FormEvent) => {
    e.preventDefault();
    const msg = followUp.trim();
    const activeThread = activeThreadRef.current;
    if (!msg || turns.length === 0 || !activeQuestion || !activeThread) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const seq = ++requestSeqRef.current;
    const targetPdfId = pdfId;
    const { context, cacheKey } = activeThread;

    const historyWithNext: AiTurn[] = [...turns, { role: 'user', text: msg }];
    setLoading(true);
    setError(null);
    setFollowUp('');

    try {
      const result = await solveQuestionWithGemini({
        apiKey,
        model: context.model,
        questionNumber: activeQuestion,
        mode: context.mode,
        pageNumber: context.pageNumber,
        pageImageDataUrl: context.pageImageDataUrl,
        questionPdfBuffer: context.questionPdfBuffer,
        answerPdfBuffer: context.answerPdfBuffer,
        examContext,
        history: historyWithNext,
        signal: controller.signal,
      });

      if (
        controller.signal.aborted ||
        seq !== requestSeqRef.current ||
        activePdfRef.current !== targetPdfId
      ) {
        return;
      }

      const updated: AiTurn[] = [
        ...historyWithNext,
        { role: 'model', text: result.answerText },
      ];
      sessionSolverCache.set(cacheKey, { turns: updated, context });
      setTurns(updated);
    } catch (err) {
      if (isAbortError(err)) return;
      if (seq !== requestSeqRef.current || activePdfRef.current !== targetPdfId) {
        return;
      }
      setError(err instanceof Error ? err.message : 'Follow-up request failed.');
    } finally {
      if (seq === requestSeqRef.current && activePdfRef.current === targetPdfId) {
        setLoading(false);
      }
    }
  };

  const latestModelReply =
    [...turns].reverse().find((t) => t.role === 'model')?.text ?? '';

  const handleCopy = async () => {
    if (!latestModelReply) return;
    try {
      await navigator.clipboard?.writeText(latestModelReply);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard errors in non-HTTPS contexts
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.section
          aria-label="AI Question Solver"
          initial={{ y: '100%', opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: '100%', opacity: 0 }}
          transition={{ type: 'spring', stiffness: 320, damping: 30 }}
          className={`relative z-20 flex flex-col border-t border-cyan-500/35 bg-[#0b1120]/98 shadow-[0_-12px_40px_rgba(0,0,0,0.65)] backdrop-blur-xl ${
            expanded ? 'h-[70dvh]' : 'h-[48dvh]'
          }`}
        >
          {/* Drawer Header */}
          <div className="flex items-center justify-between border-b border-slate-800/90 px-4 py-2.5">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-500/25 to-violet-500/25 text-cyan-300">
                <Sparkles className="h-4 w-4" />
              </div>
              <div>
                <h3 className="font-display text-xs font-bold text-white">
                  AI Question Solver
                </h3>
                <p className="text-[10px] text-slate-400">
                  {model === 'gemini-3.5-flash'
                    ? 'Gemini 3.5 Flash'
                    : 'Gemini 3.5 Flash-Lite'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              {apiKey && (
                <button
                  type="button"
                  aria-label="AI settings"
                  onClick={() => {
                    setShowSettings((s) => !s);
                    setError(null);
                  }}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-800/80 text-slate-300 hover:text-white"
                >
                  <Settings2 className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                aria-label={expanded ? 'Collapse AI drawer' : 'Expand AI drawer'}
                onClick={() => setExpanded((e) => !e)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-800/80 text-slate-300 hover:text-white"
              >
                {expanded ? (
                  <Minimize2 className="h-3.5 w-3.5" />
                ) : (
                  <Maximize2 className="h-3.5 w-3.5" />
                )}
              </button>
              <button
                type="button"
                aria-label="Close AI solver"
                onClick={onClose}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-800/80 text-slate-300 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="flex flex-1 flex-col overflow-hidden px-4 py-3">
            {!apiKey || showSettings ? (
              <form
                onSubmit={handleSaveKey}
                className="space-y-3 overflow-y-auto rounded-2xl border border-slate-800 bg-[#070b14] p-3.5"
              >
                <div className="flex items-center gap-2 text-xs font-bold text-white">
                  <KeyRound className="h-4 w-4 text-cyan-400" />
                  <span>{apiKey ? 'AI Solver Settings' : 'Connect Gemini AI'}</span>
                </div>
                <p className="text-[11px] leading-relaxed text-slate-400">
                  Paste your personal Gemini API key (saved only in this phone&apos;s
                  browser). Get a free key at{' '}
                  <a
                    href="https://aistudio.google.com/apikey"
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold text-cyan-300 underline"
                  >
                    Google AI Studio
                  </a>
                  .
                </p>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleModelChange('gemini-3.5-flash-lite')}
                    className={`min-h-[36px] rounded-xl px-2 text-[11px] font-bold ${
                      model === 'gemini-3.5-flash-lite'
                        ? 'bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-400/50'
                        : 'bg-slate-900 text-slate-400'
                    }`}
                  >
                    3.5 Flash-Lite (Fast)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleModelChange('gemini-3.5-flash')}
                    className={`min-h-[36px] rounded-xl px-2 text-[11px] font-bold ${
                      model === 'gemini-3.5-flash'
                        ? 'bg-violet-500/20 text-violet-200 ring-1 ring-violet-400/50'
                        : 'bg-slate-900 text-slate-400'
                    }`}
                  >
                    3.5 Flash (Deep)
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <input
                    aria-label="Gemini API Key"
                    type={showKey ? 'text' : 'password'}
                    placeholder={
                      apiKey ? 'Enter new key to replace saved key' : 'AIza...'
                    }
                    value={keyDraft}
                    onChange={(e) => setKeyDraft(e.target.value)}
                    className="min-h-[42px] min-w-0 flex-1 rounded-xl border border-slate-700 bg-[#0d1322] px-3 text-xs text-white placeholder:text-slate-600 outline-none focus:border-cyan-400"
                  />
                  <button
                    type="button"
                    aria-label={showKey ? 'Hide API key' : 'Show API key'}
                    onClick={() => setShowKey((s) => !s)}
                    className="inline-flex h-[42px] w-10 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-slate-300"
                  >
                    {showKey ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    className="min-h-[40px] flex-1 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-4 text-xs font-bold text-white"
                  >
                    {apiKey && !keyDraft.trim() ? 'Save Settings' : 'Save Key'}
                  </button>
                  {apiKey && (
                    <button
                      type="button"
                      onClick={handleClearKey}
                      className="min-h-[40px] rounded-xl border border-rose-500/40 bg-rose-950/40 px-3 text-xs font-semibold text-rose-200"
                    >
                      Clear Key
                    </button>
                  )}
                </div>

                {error && (
                  <p className="text-[11px] text-rose-300">{error}</p>
                )}
              </form>
            ) : (
              <>
                {/* Question Input */}
                <form onSubmit={handleSolve} className="flex items-center gap-2">
                  <input
                    aria-label="Question Number"
                    type="text"
                    placeholder="Enter Q no. (e.g. 14 or Q14)"
                    value={questionNumber}
                    onChange={(e) => setQuestionNumber(e.target.value)}
                    className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-slate-700 bg-[#070b14] px-3 text-sm text-white placeholder:text-slate-500 outline-none focus:border-cyan-400"
                  />
                  <button
                    type="submit"
                    disabled={loading}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 px-4 text-xs font-bold text-white shadow disabled:opacity-60"
                  >
                    {loading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    <span>Solve</span>
                  </button>
                </form>

                {/* Context Mode Chips */}
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setMode('page')}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                      mode === 'page'
                        ? 'bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-400/50'
                        : 'bg-slate-800/80 text-slate-400'
                    }`}
                  >
                    This Page (p.{currentPage})
                  </button>
                  <button
                    type="button"
                    disabled={fullPdfDisabled}
                    onClick={() => setMode('full_pdf')}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-45 ${
                      mode === 'full_pdf' && !fullPdfDisabled
                        ? 'bg-violet-500/20 text-violet-200 ring-1 ring-violet-400/50'
                        : 'bg-slate-800/80 text-slate-400'
                    }`}
                  >
                    Full PDF
                  </button>
                  {relatedAnswerPdfId && (
                    <button
                      type="button"
                      disabled={answerPdfTooLargeAlone}
                      onClick={handleToggleAnswerCheck}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition disabled:opacity-45 ${
                        checkAnswerPdf
                          ? 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/50'
                          : 'bg-slate-800/80 text-slate-400'
                      }`}
                    >
                      <FileCheck2 className="h-3 w-3" />
                      <span>Check Answer PDF</span>
                    </button>
                  )}
                </div>

                {sizeHint && (
                  <p className="mt-1 text-[10px] text-amber-300/90">
                    {sizeHint}
                  </p>
                )}

                {/* Solution & Follow-up Viewport */}
                <div className="mt-2.5 flex-1 space-y-2.5 overflow-y-auto pr-1">
                  {error && (
                    <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">
                      {error}
                    </div>
                  )}

                  {loading && turns.length === 0 && (
                    <div className="flex items-center gap-2 rounded-2xl border border-slate-800 bg-[#070b14] p-4 text-xs text-slate-300">
                      <Loader2 className="h-4 w-4 animate-spin text-cyan-400" />
                      <span>
                        Solving Q{questionNumber.replace(/^q/i, '')} with Gemini...
                      </span>
                    </div>
                  )}

                  {turns.length > 0 && (
                    <div className="space-y-2.5">
                      {turns.map((turn, idx) => {
                        if (idx === 0) return null;
                        const isModel = turn.role === 'model';
                        return (
                          <div
                            key={`${idx}-${turn.role}`}
                            className={`min-w-0 overflow-x-auto rounded-2xl border p-3 text-xs leading-relaxed ${
                              isModel
                                ? 'border-slate-800 bg-[#070b14] text-slate-100'
                                : 'ml-8 border-cyan-500/30 bg-cyan-950/30 text-cyan-100'
                            }`}
                          >
                            {isModel && idx === turns.length - 1 && (
                              <div className="mb-2 flex items-center justify-between border-b border-slate-800/80 pb-1.5">
                                <span className="font-display text-[11px] font-bold text-cyan-300">
                                  Solution • Q{activeQuestion.replace(/^q/i, '')}
                                </span>
                                <button
                                  type="button"
                                  onClick={handleCopy}
                                  className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2 py-1 text-[10px] font-semibold text-slate-200 hover:bg-slate-700"
                                >
                                  {copied ? (
                                    <>
                                      <Check className="h-3 w-3 text-emerald-400" />
                                      <span>Copied</span>
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="h-3 w-3" />
                                      <span>Copy</span>
                                    </>
                                  )}
                                </button>
                              </div>
                            )}

                            {isModel ? (
                              <div className="max-w-none break-words [&_h3]:mt-2 [&_h3]:mb-1 [&_h3]:text-xs [&_h3]:font-bold [&_h3]:text-cyan-200 [&_p]:my-1.5 [&_ol]:my-1.5 [&_ol]:pl-4 [&_ul]:my-1.5 [&_ul]:pl-4">
                                <ReactMarkdown
                                  remarkPlugins={[remarkMath]}
                                  rehypePlugins={[rehypeKatex]}
                                >
                                  {turn.text}
                                </ReactMarkdown>
                              </div>
                            ) : (
                              <p>{turn.text}</p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {!loading && !error && turns.length === 0 && (
                    <div className="rounded-2xl border border-dashed border-slate-800 bg-[#070b14]/60 p-4 text-center text-xs text-slate-400">
                      Type any question number from this paper (e.g.{' '}
                      <span className="font-semibold text-slate-200">14</span> or{' '}
                      <span className="font-semibold text-slate-200">Q14</span>)
                      for a step-by-step JEE solution.
                    </div>
                  )}
                </div>

                {/* Follow-up Bar */}
                {turns.length > 0 && (
                  <form
                    onSubmit={handleFollowUp}
                    className="mt-2 flex items-center gap-1.5 border-t border-slate-800/80 pt-2"
                  >
                    <input
                      aria-label="Follow-up question"
                      type="text"
                      placeholder={`Ask follow-up on Q${activeQuestion.replace(/^q/i, '')}...`}
                      value={followUp}
                      onChange={(e) => setFollowUp(e.target.value)}
                      className="min-h-[40px] min-w-0 flex-1 rounded-xl border border-slate-700 bg-[#070b14] px-3 text-xs text-white placeholder:text-slate-500 outline-none focus:border-cyan-400"
                    />
                    <button
                      type="submit"
                      aria-label="Send follow-up"
                      disabled={loading || !followUp.trim()}
                      className="inline-flex h-[40px] w-10 items-center justify-center rounded-xl bg-cyan-600 text-white disabled:opacity-45"
                    >
                      <Send className="h-3.5 w-3.5" />
                    </button>
                  </form>
                )}
              </>
            )}
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  );
}
