import { Player } from '@remotion/player';
import { motion } from 'framer-motion';
import { Award, Calendar, Medal, Sparkles, Trophy } from 'lucide-react';
import { useState } from 'react';
import { formatExamDate } from '../lib/benchmarks';
import { BenchmarkReel } from '../remotion/BenchmarkReel';
import type { BenchmarkSummary, ExamType, SubjectKey } from '../types/test';

interface BenchmarkViewProps {
  wtmSummary: BenchmarkSummary;
  ctaSummary: BenchmarkSummary;
}

const SUBJECT_ROWS: {
  key: SubjectKey;
  label: string;
  badgeClass: string;
  barClass: string;
}[] = [
  {
    key: 'maths',
    label: 'Maths',
    badgeClass: 'text-cyan-300 border-cyan-500/30 bg-cyan-500/10',
    barClass: 'bg-cyan-400',
  },
  {
    key: 'physics',
    label: 'Physics',
    badgeClass: 'text-violet-300 border-violet-500/30 bg-violet-500/10',
    barClass: 'bg-violet-400',
  },
  {
    key: 'chemistry',
    label: 'Chemistry',
    badgeClass: 'text-emerald-300 border-emerald-500/30 bg-emerald-500/10',
    barClass: 'bg-emerald-400',
  },
];

export function BenchmarkView({
  wtmSummary,
  ctaSummary,
}: BenchmarkViewProps) {
  const [selectedTrack, setSelectedTrack] = useState<ExamType>('WTM');
  const summary = selectedTrack === 'WTM' ? wtmSummary : ctaSummary;

  const hasAnyAir =
    summary.bestOverallAir !== null ||
    summary.subjectAirs.maths !== null ||
    summary.subjectAirs.physics !== null ||
    summary.subjectAirs.chemistry !== null;

  return (
    <div className="space-y-4">
      {/* Separate WTM vs CTA Toggle */}
      <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-slate-800 bg-[#0b101b] p-1">
        {(['WTM', 'CTA'] as const).map((track) => {
          const active = selectedTrack === track;
          const label = track === 'WTM' ? 'WTM (Mains)' : 'CTA (Advance)';
          return (
            <button
              key={track}
              type="button"
              onClick={() => setSelectedTrack(track)}
              className="relative min-h-[44px] rounded-xl text-xs font-bold transition"
            >
              {active && (
                <motion.div
                  layoutId="benchmark-track-pill"
                  transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                  className={`absolute inset-0 rounded-xl ${
                    track === 'WTM'
                      ? 'bg-gradient-to-r from-cyan-500/25 to-blue-600/25 ring-1 ring-cyan-400/50'
                      : 'bg-gradient-to-r from-violet-500/25 to-fuchsia-600/25 ring-1 ring-violet-400/50'
                  }`}
                />
              )}
              <span
                className={`relative z-10 ${
                  active ? 'text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {label}
              </span>
            </button>
          );
        })}
      </div>

      {/* Remotion Motion-Graphics Highlight Reel */}
      <motion.div
        key={selectedTrack}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="overflow-hidden rounded-3xl border border-slate-800 bg-[#070b14] shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-slate-800/80 px-3.5 py-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
            <Sparkles className="h-3.5 w-3.5" />
            Motion Highlight Reel
          </span>
          <span className="text-[10px] font-medium text-slate-400">
            {summary.examType} Personal Bests
          </span>
        </div>
        <Player
          component={BenchmarkReel}
          inputProps={{ summary }}
          durationInFrames={120}
          compositionWidth={720}
          compositionHeight={440}
          fps={30}
          loop
          autoPlay
          clickToPlay
          style={{
            width: '100%',
            aspectRatio: '720 / 440',
          }}
        />
      </motion.div>

      {/* Section 1: Highest Marks */}
      <section className="rounded-3xl border border-slate-800 bg-[#111827]/95 p-4 shadow-lg">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-300">
              <Award className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-sm font-bold text-white">
                Highest Marks
              </h2>
              <p className="text-[11px] text-slate-400">
                {selectedTrack} peak total &amp; subject scores
              </p>
            </div>
          </div>
          <span className="rounded-full bg-slate-800 px-2.5 py-1 text-[10px] font-semibold text-slate-300">
            {summary.testCount} {summary.testCount === 1 ? 'test' : 'tests'}
          </span>
        </div>

        {/* Peak Total */}
        <div className="mt-3 rounded-2xl border border-amber-400/30 bg-gradient-to-br from-amber-500/15 via-[#0b101b] to-cyan-500/10 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-200/80">
                Peak Overall Total
              </div>
              <div className="font-mono-num mt-0.5 text-2xl font-bold text-white">
                {summary.highestTotal
                  ? `${summary.highestTotal.value} / ${summary.highestTotal.maxMarks}`
                  : '—'}
              </div>
            </div>
            {summary.highestTotal && (
              <div className="text-right">
                <div className="font-mono-num text-sm font-bold text-amber-300">
                  {summary.highestTotal.percentage}%
                </div>
                <div className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-slate-400">
                  <Calendar className="h-3 w-3" />
                  {formatExamDate(summary.highestTotal.examDate)}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Subject Peaks */}
        <div className="mt-3 space-y-2">
          {SUBJECT_ROWS.map((sub) => {
            const peak = summary.subjectMarks[sub.key];
            return (
              <div
                key={sub.key}
                className="flex items-center justify-between rounded-2xl border border-slate-800/90 bg-[#0b101b] px-3 py-2.5"
              >
                <div className="flex items-center gap-2.5">
                  <span className={`h-2.5 w-2.5 rounded-full ${sub.barClass}`} />
                  <div>
                    <div className="text-xs font-bold text-white">
                      {sub.label}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {peak ? formatExamDate(peak.examDate) : 'No test yet'}
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-mono-num text-sm font-bold text-white">
                    {peak ? `${peak.value} / ${peak.maxMarks}` : '—'}
                  </div>
                  {peak && (
                    <div className="font-mono-num text-[11px] text-slate-400">
                      {peak.percentage}%
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Section 2: Best All India Rank (AIR) */}
      <section className="rounded-3xl border border-slate-800 bg-[#111827]/95 p-4 shadow-lg">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300">
            <Trophy className="h-4 w-4" />
          </div>
          <div>
            <h2 className="font-display text-sm font-bold text-white">
              Best All India Rank (AIR)
            </h2>
            <p className="text-[11px] text-slate-400">
              Lowest rank achieved in {selectedTrack} overall &amp; per subject
            </p>
          </div>
        </div>

        {!hasAnyAir ? (
          <div className="mt-3 rounded-2xl border border-dashed border-slate-700/80 bg-[#0b101b] p-5 text-center text-xs text-slate-400">
            No AIR recorded yet for {selectedTrack}. Add your Overall or
            Subject AIR in any test to track your best rank here.
          </div>
        ) : (
          <div className="mt-3 space-y-2.5">
            <div className="rounded-2xl border border-emerald-400/30 bg-gradient-to-br from-emerald-500/15 via-[#0b101b] to-amber-500/10 p-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Medal className="h-4 w-4 text-emerald-300" />
                  <span className="text-xs font-bold uppercase tracking-wider text-emerald-200">
                    Best Overall AIR
                  </span>
                </div>
                {summary.bestOverallAir && (
                  <span className="text-[11px] text-slate-400">
                    {formatExamDate(summary.bestOverallAir.examDate)}
                  </span>
                )}
              </div>
              <div className="font-mono-num mt-1 text-2xl font-bold text-white">
                {summary.bestOverallAir
                  ? `#${summary.bestOverallAir.rank.toLocaleString('en-IN')}`
                  : '—'}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {SUBJECT_ROWS.map((sub) => {
                const air = summary.subjectAirs[sub.key];
                return (
                  <div
                    key={sub.key}
                    className={`rounded-2xl border p-2.5 ${sub.badgeClass}`}
                  >
                    <div className="text-[11px] font-bold">{sub.label}</div>
                    <div className="font-mono-num mt-1 text-base font-bold text-white">
                      {air ? `#${air.rank.toLocaleString('en-IN')}` : '—'}
                    </div>
                    <div className="mt-0.5 truncate text-[10px] text-slate-400">
                      {air ? formatExamDate(air.examDate) : 'No AIR'}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
