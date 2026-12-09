import { AnimatePresence, motion } from 'framer-motion';
import { Award, Sparkles, X } from 'lucide-react';
import type { ExamType, NewBenchmarkHits } from '../types/test';

interface MilestoneBurstProps {
  hits: NewBenchmarkHits | null;
  examType: ExamType;
  onDismiss: () => void;
}

export function MilestoneBurst({
  hits,
  examType,
  onDismiss,
}: MilestoneBurstProps) {
  if (!hits || !hits.anyHit) return null;

  const labels: string[] = [];
  if (hits.totalMark) labels.push(`New ${examType} Highest Total Score`);
  if (hits.subjects.maths) labels.push('New Peak Maths Marks');
  if (hits.subjects.physics) labels.push('New Peak Physics Marks');
  if (hits.subjects.chemistry) labels.push('New Peak Chemistry Marks');
  if (hits.overallAir) labels.push(`New Best ${examType} Overall AIR`);
  if (hits.subjectAirs.maths) labels.push('New Best Maths AIR');
  if (hits.subjectAirs.physics) labels.push('New Best Physics AIR');
  if (hits.subjectAirs.chemistry) labels.push('New Best Chemistry AIR');

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: -24, scale: 0.92 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -20, scale: 0.94 }}
        transition={{ type: 'spring', stiffness: 360, damping: 24 }}
        className="fixed left-1/2 top-16 z-50 w-[calc(100%-2rem)] max-w-[398px] -translate-x-1/2 overflow-hidden rounded-3xl border border-amber-400/45 bg-gradient-to-br from-amber-500/20 via-[#151b2b] to-emerald-500/20 p-4 shadow-2xl backdrop-blur-xl"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <motion.div
              animate={{ rotate: [0, -10, 10, -5, 0], scale: [1, 1.12, 1] }}
              transition={{ duration: 0.7 }}
              className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-400/20 text-amber-300"
            >
              <Award className="h-5 w-5" />
            </motion.div>
            <div>
              <div className="flex items-center gap-1 font-display text-sm font-bold text-amber-200">
                <Sparkles className="h-3.5 w-3.5" />
                Benchmark Broken!
              </div>
              <p className="text-[11px] text-slate-300">
                Recorded in {examType} Benchmark
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Dismiss milestone"
            onClick={onDismiss}
            className="rounded-xl p-1.5 text-slate-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {labels.map((label) => (
            <span
              key={label}
              className="rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-0.5 text-[11px] font-semibold text-amber-100"
            >
              {label}
            </span>
          ))}
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
