import { CalendarPlus, Sparkles } from 'lucide-react';
import type { ExamType, TestEntry } from '../types/test';
import { TestCard, type ViewPdfMeta } from './TestCard';

interface TestFeedProps {
  examType: ExamType;
  tests: TestEntry[];
  onAddClick: () => void;
  onEdit: (test: TestEntry) => void;
  onDelete: (id: string) => void;
  onViewPdf: (pdfId: string, label: string, meta?: ViewPdfMeta) => void;
}

export function TestFeed({
  examType,
  tests,
  onAddClick,
  onEdit,
  onDelete,
  onViewPdf,
}: TestFeedProps) {
  const filtered = tests
    .filter((t) => t.examType === examType)
    .sort((a, b) => {
      if (a.examDate !== b.examDate) {
        return b.examDate.localeCompare(a.examDate);
      }
      return b.updatedAt - a.updatedAt;
    });

  const isWtm = examType === 'WTM';

  return (
    <div className="space-y-3">
      {/* Track Summary Strip */}
      <div
        className={`flex items-center justify-between rounded-2xl border px-3.5 py-2.5 ${
          isWtm
            ? 'border-cyan-500/25 bg-cyan-950/25'
            : 'border-violet-500/25 bg-violet-950/25'
        }`}
      >
        <div>
          <h2 className="font-display text-sm font-bold text-white">
            {isWtm ? 'WTM — JEE Mains' : 'CTA — JEE Advance'}
          </h2>
          <p className="text-[11px] text-slate-400">
            {filtered.length}{' '}
            {filtered.length === 1 ? 'exam recorded' : 'exams recorded'} • Date-wise
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
            isWtm
              ? 'bg-cyan-500/20 text-cyan-200'
              : 'bg-violet-500/20 text-violet-200'
          }`}
        >
          <Sparkles className="h-3 w-3" />
          Monday Log
        </span>
      </div>

      {filtered.length === 0 ? (
        <div className="mt-6 flex flex-col items-center rounded-3xl border border-dashed border-slate-700/80 bg-[#0e1422] px-6 py-10 text-center">
          <div
            className={`flex h-14 w-14 items-center justify-center rounded-2xl ${
              isWtm
                ? 'bg-cyan-500/15 text-cyan-300'
                : 'bg-violet-500/15 text-violet-300'
            }`}
          >
            <CalendarPlus className="h-7 w-7" />
          </div>
          <h3 className="mt-4 font-display text-base font-bold text-white">
            No {examType} tests logged yet
          </h3>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
            Add your test date, Maths / Physics / Chemistry scores, All India
            Ranks, and Question &amp; Answer PDFs straight from your phone.
          </p>
          <button
            type="button"
            onClick={onAddClick}
            className={`mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-2xl px-5 text-sm font-semibold text-white shadow-lg ${
              isWtm
                ? 'bg-gradient-to-r from-cyan-500 to-blue-600 shadow-cyan-500/20'
                : 'bg-gradient-to-r from-violet-500 to-fuchsia-600 shadow-violet-500/20'
            }`}
          >
            + Add {examType} Test
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((test, idx) => (
            <TestCard
              key={test.id}
              test={test}
              index={idx}
              onEdit={onEdit}
              onDelete={onDelete}
              onViewPdf={onViewPdf}
            />
          ))}
        </div>
      )}
    </div>
  );
}
