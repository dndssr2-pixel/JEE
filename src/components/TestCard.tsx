import { motion } from 'framer-motion';
import {
  Calendar,
  CheckCircle2,
  FileText,
  Pencil,
  Trash2,
  Trophy,
} from 'lucide-react';
import { useState } from 'react';
import { formatExamDate } from '../lib/benchmarks';
import type { ExamType, SubjectKey, TestEntry } from '../types/test';

export interface ViewPdfMeta {
  relatedAnswerPdfId?: string;
  examContext?: { examType: ExamType; title?: string };
}

interface TestCardProps {
  test: TestEntry;
  index?: number;
  onEdit: (test: TestEntry) => void;
  onDelete: (id: string) => void;
  onViewPdf: (pdfId: string, label: string, meta?: ViewPdfMeta) => void;
}

const SUBJECT_META: {
  key: SubjectKey;
  label: string;
  pillClass: string;
  barClass: string;
}[] = [
  {
    key: 'maths',
    label: 'Maths',
    pillClass: 'border-cyan-500/25 bg-cyan-500/10 text-cyan-200',
    barClass: 'bg-cyan-400',
  },
  {
    key: 'physics',
    label: 'Physics',
    pillClass: 'border-violet-500/25 bg-violet-500/10 text-violet-200',
    barClass: 'bg-violet-400',
  },
  {
    key: 'chemistry',
    label: 'Chemistry',
    pillClass: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-200',
    barClass: 'bg-emerald-400',
  },
];

export function TestCard({
  test,
  index = 0,
  onEdit,
  onDelete,
  onViewPdf,
}: TestCardProps) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const pct =
    test.totalMaxMarks > 0
      ? Math.max(0, Math.min(100, Math.round((test.totalMarks / test.totalMaxMarks) * 100)))
      : 0;

  const isWtm = test.examType === 'WTM';
  const accentBorder = isWtm
    ? 'border-cyan-500/25 hover:border-cyan-400/40'
    : 'border-violet-500/25 hover:border-violet-400/40';

  return (
    <motion.article
      data-testid="test-card"
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay: Math.min(index * 0.04, 0.2) }}
      className={`rounded-3xl border bg-[#111827]/95 p-4 shadow-lg shadow-black/30 ${accentBorder}`}
    >
      {/* Top Row: Date & Actions */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-800/90 px-2.5 py-1 text-xs font-semibold text-slate-200">
              <Calendar className="h-3.5 w-3.5 text-cyan-400" />
              {formatExamDate(test.examDate)}
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold tracking-wider ${
                isWtm
                  ? 'bg-cyan-500/15 text-cyan-300'
                  : 'bg-violet-500/15 text-violet-300'
              }`}
            >
              {test.examType}
            </span>
          </div>
          {test.title && (
            <h3 className="mt-1.5 truncate font-display text-sm font-semibold text-white">
              {test.title}
            </h3>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {confirmingDelete ? (
            <div className="flex items-center gap-1 rounded-xl bg-rose-950/70 p-1 ring-1 ring-rose-500/40">
              <button
                type="button"
                onClick={() => onDelete(test.id)}
                className="rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-semibold text-white"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmingDelete(false)}
                className="rounded-lg px-2 py-1.5 text-xs font-medium text-slate-300"
              >
                Cancel
              </button>
            </div>
          ) : (
            <>
              <button
                type="button"
                aria-label="Edit test"
                onClick={() => onEdit(test)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-slate-800/70 text-slate-300 transition active:scale-95 hover:text-white"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="Delete test"
                onClick={() => setConfirmingDelete(true)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-slate-800/70 text-slate-400 transition active:scale-95 hover:text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Final Total Score + Overall AIR */}
      <div className="mt-3 rounded-2xl bg-[#0b101b] p-3 ring-1 ring-slate-800/90">
        <div className="flex items-end justify-between gap-2">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Final Total Score
            </p>
            <p className="font-mono-num mt-0.5 text-2xl font-bold text-white">
              {test.totalMarks} / {test.totalMaxMarks}
            </p>
          </div>

          {test.air.overall ? (
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-500/15 px-3 py-1.5 text-right">
              <Trophy className="h-3.5 w-3.5 text-amber-300" />
              <div>
                <div className="text-[10px] font-semibold uppercase leading-none text-amber-200/80">
                  Overall AIR
                </div>
                <div className="font-mono-num text-sm font-bold text-amber-200">
                  #{test.air.overall.toLocaleString('en-IN')}
                </div>
              </div>
            </div>
          ) : (
            <span className="rounded-xl bg-slate-800/70 px-2.5 py-1 text-[11px] text-slate-400">
              AIR not added
            </span>
          )}
        </div>

        <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className={`h-full rounded-full ${
              isWtm
                ? 'bg-gradient-to-r from-cyan-400 to-blue-500'
                : 'bg-gradient-to-r from-violet-400 to-fuchsia-500'
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {/* Subject-wise Marks + Subject AIRs */}
      <div className="mt-3 grid grid-cols-3 gap-2">
        {SUBJECT_META.map((sub) => {
          const mark = test.marks[sub.key];
          const max = test.maxMarks[sub.key];
          const air = test.air[sub.key];

          return (
            <div
              key={sub.key}
              className={`rounded-2xl border p-2.5 ${sub.pillClass}`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold">{sub.label}</span>
                <span className={`h-1.5 w-1.5 rounded-full ${sub.barClass}`} />
              </div>
              <div className="font-mono-num mt-1 text-base font-bold text-white">
                {mark}
                <span className="text-[11px] font-normal text-slate-400">
                  /{max}
                </span>
              </div>
              <div className="font-mono-num mt-1 text-[11px] font-medium text-slate-300">
                {air ? `AIR #${air.toLocaleString('en-IN')}` : 'AIR —'}
              </div>
            </div>
          );
        })}
      </div>

      {/* PDF Buttons */}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          data-testid="view-question-pdf"
          disabled={!test.questionPdfId}
          onClick={() =>
            test.questionPdfId &&
            onViewPdf(test.questionPdfId, 'Question Paper PDF', {
              relatedAnswerPdfId: test.answerPdfId,
              examContext: { examType: test.examType, title: test.title },
            })
          }
          className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border px-3 text-xs font-semibold transition active:scale-[0.98] ${
            test.questionPdfId
              ? 'border-cyan-500/35 bg-cyan-500/15 text-cyan-100 hover:bg-cyan-500/25'
              : 'cursor-not-allowed border-slate-800 bg-slate-900/70 text-slate-500'
          }`}
        >
          <FileText className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">
            {test.questionPdfId ? 'Question PDF' : 'No Question PDF'}
          </span>
        </button>

        <button
          type="button"
          data-testid="view-answer-pdf"
          disabled={!test.answerPdfId}
          onClick={() =>
            test.answerPdfId &&
            onViewPdf(test.answerPdfId, 'Answer Sheet PDF', {
              examContext: { examType: test.examType, title: test.title },
            })
          }
          className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border px-3 text-xs font-semibold transition active:scale-[0.98] ${
            test.answerPdfId
              ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-100 hover:bg-emerald-500/25'
              : 'cursor-not-allowed border-slate-800 bg-slate-900/70 text-slate-500'
          }`}
        >
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">
            {test.answerPdfId ? 'Answer PDF' : 'No Answer PDF'}
          </span>
        </button>
      </div>
    </motion.article>
  );
}
