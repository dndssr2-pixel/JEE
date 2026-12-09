import { AnimatePresence, motion } from 'framer-motion';
import {
  Calendar,
  CheckCircle2,
  FileUp,
  Sparkles,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import {
  CTA_MAX_PRESETS,
  DEFAULT_MAX_MARKS,
  normalizeAirInput,
} from '../lib/benchmarks';
import type { SavePdfFiles } from '../lib/db';
import type {
  ExamType,
  SubjectKey,
  SubjectValues,
  TestEntry,
} from '../types/test';

export interface TestFormSubmitPayload {
  entry: TestEntry;
  files: SavePdfFiles;
}

interface TestFormSheetProps {
  open: boolean;
  defaultExamType: ExamType;
  initialTest?: TestEntry | null;
  onClose: () => void;
  onSave: (payload: TestFormSubmitPayload) => Promise<void>;
}

const SUBJECTS: { key: SubjectKey; label: string; accent: string }[] = [
  { key: 'maths', label: 'Maths', accent: 'text-cyan-300 border-cyan-500/30' },
  {
    key: 'physics',
    label: 'Physics',
    accent: 'text-violet-300 border-violet-500/30',
  },
  {
    key: 'chemistry',
    label: 'Chemistry',
    accent: 'text-emerald-300 border-emerald-500/30',
  },
];

function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseMarkValue(raw: string): number {
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function TestFormSheet({
  open,
  defaultExamType,
  initialTest,
  onClose,
  onSave,
}: TestFormSheetProps) {
  const [examType, setExamType] = useState<ExamType>(defaultExamType);
  const [examDate, setExamDate] = useState<string>(todayIso());
  const [title, setTitle] = useState<string>('');
  const [marks, setMarks] = useState<{
    maths: string;
    physics: string;
    chemistry: string;
  }>({ maths: '', physics: '', chemistry: '' });
  const [maxMarksInput, setMaxMarksInput] = useState<{
    maths: string;
    physics: string;
    chemistry: string;
  }>({
    maths: String(DEFAULT_MAX_MARKS[defaultExamType].maths),
    physics: String(DEFAULT_MAX_MARKS[defaultExamType].physics),
    chemistry: String(DEFAULT_MAX_MARKS[defaultExamType].chemistry),
  });
  const [air, setAir] = useState<{
    overall: string;
    maths: string;
    physics: string;
    chemistry: string;
  }>({ overall: '', maths: '', physics: '', chemistry: '' });

  const [questionPdfFile, setQuestionPdfFile] = useState<File | null>(null);
  const [answerPdfFile, setAnswerPdfFile] = useState<File | null>(null);
  const [removeQuestionPdf, setRemoveQuestionPdf] = useState(false);
  const [removeAnswerPdf, setRemoveAnswerPdf] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setSaving(false);
    setQuestionPdfFile(null);
    setAnswerPdfFile(null);
    setRemoveQuestionPdf(false);
    setRemoveAnswerPdf(false);

    if (initialTest) {
      setExamType(initialTest.examType);
      setExamDate(initialTest.examDate);
      setTitle(initialTest.title ?? '');
      setMarks({
        maths: String(initialTest.marks.maths),
        physics: String(initialTest.marks.physics),
        chemistry: String(initialTest.marks.chemistry),
      });
      setMaxMarksInput({
        maths: String(initialTest.maxMarks.maths),
        physics: String(initialTest.maxMarks.physics),
        chemistry: String(initialTest.maxMarks.chemistry),
      });
      setAir({
        overall: initialTest.air.overall ? String(initialTest.air.overall) : '',
        maths: initialTest.air.maths ? String(initialTest.air.maths) : '',
        physics: initialTest.air.physics ? String(initialTest.air.physics) : '',
        chemistry: initialTest.air.chemistry
          ? String(initialTest.air.chemistry)
          : '',
      });
    } else {
      setExamType(defaultExamType);
      setExamDate(todayIso());
      setTitle('');
      setMarks({ maths: '', physics: '', chemistry: '' });
      setMaxMarksInput({
        maths: String(DEFAULT_MAX_MARKS[defaultExamType].maths),
        physics: String(DEFAULT_MAX_MARKS[defaultExamType].physics),
        chemistry: String(DEFAULT_MAX_MARKS[defaultExamType].chemistry),
      });
      setAir({ overall: '', maths: '', physics: '', chemistry: '' });
    }
  }, [open, defaultExamType, initialTest]);

  const handleExamTypeSwitch = (next: ExamType) => {
    setExamType(next);
    if (!initialTest) {
      setMaxMarksInput({
        maths: String(DEFAULT_MAX_MARKS[next].maths),
        physics: String(DEFAULT_MAX_MARKS[next].physics),
        chemistry: String(DEFAULT_MAX_MARKS[next].chemistry),
      });
    }
  };

  const applyTotalPreset = (total: number) => {
    const perSubject = String(Math.round(total / 3));
    setMaxMarksInput({
      maths: perSubject,
      physics: perSubject,
      chemistry: perSubject,
    });
  };

  const parsePositiveMax = (raw: string): number => {
    const n = Number(raw);
    return Number.isFinite(n) && n >= 1 ? n : 1;
  };

  const maxMarks: SubjectValues = {
    maths: parsePositiveMax(maxMarksInput.maths),
    physics: parsePositiveMax(maxMarksInput.physics),
    chemistry: parsePositiveMax(maxMarksInput.chemistry),
  };

  const toggleMarkSign = (subject: SubjectKey) => {
    setMarks((prev) => {
      const current = prev[subject].trim();
      if (!current) return { ...prev, [subject]: '-' };
      if (current.startsWith('-')) {
        return { ...prev, [subject]: current.slice(1) };
      }
      return { ...prev, [subject]: `-${current}` };
    });
  };

  const numericMarks: SubjectValues = {
    maths: parseMarkValue(marks.maths),
    physics: parseMarkValue(marks.physics),
    chemistry: parseMarkValue(marks.chemistry),
  };

  const totalMarks =
    Math.round(
      (numericMarks.maths + numericMarks.physics + numericMarks.chemistry) * 100,
    ) / 100;
  const totalMaxMarks =
    maxMarks.maths + maxMarks.physics + maxMarks.chemistry;

  const hasExistingQuestionPdf =
    Boolean(initialTest?.questionPdfId) && !removeQuestionPdf && !questionPdfFile;
  const hasExistingAnswerPdf =
    Boolean(initialTest?.answerPdfId) && !removeAnswerPdf && !answerPdfFile;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!examDate) {
      setError('Please select an exam date.');
      return;
    }

    setSaving(true);
    setError(null);
    const now = Date.now();

    const entry: TestEntry = {
      id: initialTest?.id ?? crypto.randomUUID(),
      examType,
      examDate,
      title: title.trim() || undefined,
      marks: numericMarks,
      maxMarks,
      totalMarks,
      totalMaxMarks,
      air: {
        overall: normalizeAirInput(air.overall),
        maths: normalizeAirInput(air.maths),
        physics: normalizeAirInput(air.physics),
        chemistry: normalizeAirInput(air.chemistry),
      },
      questionPdfId: initialTest?.questionPdfId,
      answerPdfId: initialTest?.answerPdfId,
      createdAt: initialTest?.createdAt ?? now,
      updatedAt: now,
    };

    try {
      await onSave({
        entry,
        files: {
          questionPdf: questionPdfFile ?? undefined,
          answerPdf: answerPdfFile ?? undefined,
          removeQuestionPdf,
          removeAnswerPdf,
        },
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save test');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/75 backdrop-blur-sm"
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={initialTest ? 'Edit Test Entry' : 'Add Test Entry'}
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 340, damping: 32 }}
            className="relative z-10 flex max-h-[92dvh] w-full max-w-[430px] flex-col overflow-hidden rounded-t-3xl border border-slate-800 bg-[#0d1322] shadow-2xl sm:rounded-3xl"
          >
            {/* Sticky Sheet Header */}
            <div className="flex items-center justify-between border-b border-slate-800/90 px-4 py-3.5">
              <div>
                <h2 className="font-display text-base font-bold text-white">
                  {initialTest ? 'Edit Test' : 'Log Weekly Test'}
                </h2>
                <p className="text-[11px] text-slate-400">
                  Marks, All India Rank &amp; Question/Answer PDFs
                </p>
              </div>
              <button
                type="button"
                aria-label="Close form"
                onClick={onClose}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-slate-800/80 text-slate-300 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleSubmit}
              className="flex flex-1 flex-col overflow-hidden"
            >
              <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
                {/* Exam Track Switcher */}
                <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-[#070b14] p-1 ring-1 ring-slate-800">
                  <button
                    type="button"
                    onClick={() => handleExamTypeSwitch('WTM')}
                    className={`min-h-[42px] rounded-xl text-xs font-bold transition ${
                      examType === 'WTM'
                        ? 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    WTM (Mains)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExamTypeSwitch('CTA')}
                    className={`min-h-[42px] rounded-xl text-xs font-bold transition ${
                      examType === 'CTA'
                        ? 'bg-gradient-to-r from-violet-500 to-fuchsia-600 text-white shadow'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    CTA (Advance)
                  </button>
                </div>

                {/* Date + Optional Title */}
                <div className="grid grid-cols-1 gap-3">
                  <label className="block">
                    <span className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                      <Calendar className="h-3.5 w-3.5 text-cyan-400" />
                      Exam Date
                    </span>
                    <input
                      aria-label="Exam Date"
                      type="date"
                      value={examDate}
                      onChange={(e) => setExamDate(e.target.value)}
                      required
                      className="min-h-[44px] w-full rounded-xl border border-slate-700/90 bg-[#080c16] px-3 text-sm text-white outline-none focus:border-cyan-400"
                    />
                  </label>

                  <label className="block">
                    <span className="mb-1 block text-xs font-semibold text-slate-300">
                      Test Title (optional)
                    </span>
                    <input
                      aria-label="Test Title (optional)"
                      type="text"
                      placeholder={
                        examType === 'WTM'
                          ? 'e.g. Monday WTM-14 Full Syllabus'
                          : 'e.g. CTA Paper 1 + 2'
                      }
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className="min-h-[44px] w-full rounded-xl border border-slate-700/90 bg-[#080c16] px-3 text-sm text-white placeholder:text-slate-600 outline-none focus:border-cyan-400"
                    />
                  </label>
                </div>

                {/* Max Marks Presets */}
                <div className="rounded-2xl border border-slate-800 bg-[#080c16] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-300">
                      Total Max Marks
                    </span>
                    <div className="flex items-center gap-1.5">
                      {(examType === 'CTA' ? CTA_MAX_PRESETS : [300]).map(
                        (preset) => {
                          const active = totalMaxMarks === preset;
                          return (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => applyTotalPreset(preset)}
                              className={`font-mono-num rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                                active
                                  ? 'bg-violet-500/25 text-violet-200 ring-1 ring-violet-400/50'
                                  : 'bg-slate-800 text-slate-400 hover:text-white'
                              }`}
                            >
                              {preset}
                            </button>
                          );
                        },
                      )}
                    </div>
                  </div>
                </div>

                {/* Live Total Banner + Overall AIR */}
                <div className="rounded-2xl border border-cyan-500/30 bg-gradient-to-br from-cyan-950/40 via-[#0d1424] to-violet-950/30 p-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
                        <Sparkles className="h-3 w-3" />
                        Final Score
                      </div>
                      <div
                        data-testid="live-total-score"
                        className="font-mono-num mt-0.5 text-2xl font-bold text-white"
                      >
                        {totalMarks} / {totalMaxMarks}
                      </div>
                    </div>

                    <label className="w-36">
                      <span className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-amber-300">
                        <Trophy className="h-3 w-3" />
                        Overall AIR
                      </span>
                      <input
                        aria-label="Overall AIR"
                        type="number"
                        inputMode="numeric"
                        placeholder="Optional"
                        value={air.overall}
                        onChange={(e) =>
                          setAir((prev) => ({ ...prev, overall: e.target.value }))
                        }
                        className="font-mono-num min-h-[42px] w-full rounded-xl border border-amber-500/30 bg-[#080c16] px-2.5 text-sm font-semibold text-white placeholder:text-slate-600 outline-none focus:border-amber-400"
                      />
                    </label>
                  </div>
                </div>

                {/* Subject Marks + Subject AIR */}
                <div className="space-y-2.5">
                  <div className="text-xs font-semibold text-slate-300">
                    Subject Marks &amp; All India Rank
                  </div>
                  {SUBJECTS.map((sub) => (
                    <div
                      key={sub.key}
                      className={`rounded-2xl border bg-[#080c16] p-3 ${sub.accent}`}
                    >
                      <div className="mb-2 flex items-center justify-between">
                        <span className="font-display text-xs font-bold">
                          {sub.label}
                        </span>
                        <label className="flex items-center gap-1 text-[11px] text-slate-400">
                          <span>Max:</span>
                          <input
                            aria-label={`${sub.label} Max Marks`}
                            type="number"
                            inputMode="numeric"
                            value={maxMarksInput[sub.key]}
                            onChange={(e) =>
                              setMaxMarksInput((prev) => ({
                                ...prev,
                                [sub.key]: e.target.value,
                              }))
                            }
                            onBlur={() =>
                              setMaxMarksInput((prev) => ({
                                ...prev,
                                [sub.key]: String(parsePositiveMax(prev[sub.key])),
                              }))
                            }
                            className="font-mono-num w-14 rounded-lg border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-center text-xs text-slate-200 outline-none"
                          />
                        </label>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <label className="block">
                          <span className="mb-1 block text-[11px] text-slate-400">
                            Marks
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              aria-label={`Toggle ${sub.label} negative sign`}
                              onClick={() => toggleMarkSign(sub.key)}
                              className="font-mono-num inline-flex min-h-[42px] w-9 shrink-0 items-center justify-center rounded-xl border border-slate-700/90 bg-slate-900 text-sm font-bold text-slate-200 transition active:scale-95 hover:border-cyan-400"
                            >
                              ±
                            </button>
                            <input
                              aria-label={`${sub.label} Marks`}
                              type="number"
                              step="any"
                              inputMode="decimal"
                              placeholder="0"
                              value={marks[sub.key]}
                              onChange={(e) =>
                                setMarks((prev) => ({
                                  ...prev,
                                  [sub.key]: e.target.value,
                                }))
                              }
                              className="font-mono-num min-h-[42px] w-full rounded-xl border border-slate-700/90 bg-[#0d1322] px-2.5 text-sm font-bold text-white placeholder:text-slate-600 outline-none focus:border-cyan-400"
                            />
                          </div>
                        </label>

                        <label className="block">
                          <span className="mb-1 block text-[11px] text-slate-400">
                            Subject AIR
                          </span>
                          <input
                            aria-label={`${sub.label} AIR`}
                            type="number"
                            inputMode="numeric"
                            placeholder="Optional"
                            value={air[sub.key]}
                            onChange={(e) =>
                              setAir((prev) => ({
                                ...prev,
                                [sub.key]: e.target.value,
                              }))
                            }
                            className="font-mono-num min-h-[42px] w-full rounded-xl border border-slate-700/90 bg-[#0d1322] px-3 text-sm font-semibold text-white placeholder:text-slate-600 outline-none focus:border-amber-400"
                          />
                        </label>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Direct Phone PDF Uploads */}
                <div className="space-y-2.5">
                  <div className="text-xs font-semibold text-slate-300">
                    Upload PDFs from Phone
                  </div>

                  {/* Question Paper PDF */}
                  <div className="rounded-2xl border border-slate-800 bg-[#080c16] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <label className="flex min-h-[44px] flex-1 cursor-pointer items-center gap-2.5">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-300">
                          <FileUp className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white">
                            Question Paper PDF
                          </div>
                          <div className="truncate text-[11px] text-slate-400">
                            {questionPdfFile
                              ? `${questionPdfFile.name} (${formatBytes(questionPdfFile.size)})`
                              : hasExistingQuestionPdf
                                ? 'Attached on device (tap to replace)'
                                : 'Tap to choose PDF from phone'}
                          </div>
                        </div>
                        <input
                          aria-label="Upload Question Paper PDF"
                          type="file"
                          accept="application/pdf,.pdf"
                          className="sr-only"
                          onChange={(e) => {
                            const file = e.target.files?.[0] ?? null;
                            setQuestionPdfFile(file);
                            if (file) setRemoveQuestionPdf(false);
                          }}
                        />
                      </label>
                      {(questionPdfFile || hasExistingQuestionPdf) && (
                        <button
                          type="button"
                          aria-label="Remove Question PDF"
                          onClick={() => {
                            setQuestionPdfFile(null);
                            setRemoveQuestionPdf(true);
                          }}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-slate-800 text-slate-400 hover:text-rose-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Answer Sheet PDF */}
                  <div className="rounded-2xl border border-slate-800 bg-[#080c16] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <label className="flex min-h-[44px] flex-1 cursor-pointer items-center gap-2.5">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300">
                          <CheckCircle2 className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white">
                            Answer Sheet PDF
                          </div>
                          <div className="truncate text-[11px] text-slate-400">
                            {answerPdfFile
                              ? `${answerPdfFile.name} (${formatBytes(answerPdfFile.size)})`
                              : hasExistingAnswerPdf
                                ? 'Attached on device (tap to replace)'
                                : 'Tap to choose PDF from phone'}
                          </div>
                        </div>
                        <input
                          aria-label="Upload Answer Sheet PDF"
                          type="file"
                          accept="application/pdf,.pdf"
                          className="sr-only"
                          onChange={(e) => {
                            const file = e.target.files?.[0] ?? null;
                            setAnswerPdfFile(file);
                            if (file) setRemoveAnswerPdf(false);
                          }}
                        />
                      </label>
                      {(answerPdfFile || hasExistingAnswerPdf) && (
                        <button
                          type="button"
                          aria-label="Remove Answer PDF"
                          onClick={() => {
                            setAnswerPdfFile(null);
                            setRemoveAnswerPdf(true);
                          }}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-slate-800 text-slate-400 hover:text-rose-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {error && (
                  <p className="rounded-xl border border-rose-500/40 bg-rose-950/50 px-3 py-2 text-xs text-rose-200">
                    {error}
                  </p>
                )}
              </div>

              {/* Sticky Footer */}
              <div className="safe-pb border-t border-slate-800/90 bg-[#0d1322]/95 px-4 pt-3">
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[48px] w-full rounded-2xl bg-gradient-to-r from-cyan-500 via-blue-600 to-violet-600 text-sm font-bold text-white shadow-lg shadow-cyan-500/20 transition active:scale-[0.99] disabled:opacity-60"
                >
                  {saving ? 'Saving to Phone...' : 'Save Test'}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
