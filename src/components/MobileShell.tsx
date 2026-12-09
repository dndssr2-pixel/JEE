import { Archive, Award, BookOpen, Compass, Plus } from 'lucide-react';
import { motion } from 'framer-motion';
import type { ReactNode } from 'react';

export type ActiveTab = 'WTM' | 'CTA' | 'BENCHMARK';

interface MobileShellProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  onAddClick: () => void;
  onBackupClick: () => void;
  counts: { WTM: number; CTA: number };
  children: ReactNode;
}

const TABS: {
  id: ActiveTab;
  label: string;
  sub: string;
  icon: typeof BookOpen;
  accentClass: string;
}[] = [
  {
    id: 'WTM',
    label: 'WTM',
    sub: 'Mains',
    icon: BookOpen,
    accentClass: 'from-cyan-500/25 to-blue-500/20 border-cyan-400/40 text-cyan-300',
  },
  {
    id: 'CTA',
    label: 'CTA',
    sub: 'Advance',
    icon: Compass,
    accentClass: 'from-violet-500/25 to-fuchsia-500/20 border-violet-400/40 text-violet-300',
  },
  {
    id: 'BENCHMARK',
    label: 'Benchmark',
    sub: 'Peaks',
    icon: Award,
    accentClass: 'from-amber-500/25 to-emerald-500/20 border-amber-400/40 text-amber-300',
  },
];

export function MobileShell({
  activeTab,
  onTabChange,
  onAddClick,
  onBackupClick,
  counts,
  children,
}: MobileShellProps) {
  return (
    <div className="min-h-[100dvh] w-full bg-[#050810] flex justify-center">
      <div className="relative flex h-[100dvh] w-full max-w-[430px] flex-col overflow-hidden bg-[#090d16] sm:border-x sm:border-slate-800/70 sm:shadow-2xl">
        {/* Ambient top glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-1/2 h-56 w-80 -translate-x-1/2 rounded-full bg-gradient-to-tr from-cyan-500/15 via-violet-500/10 to-amber-500/15 blur-3xl"
        />

        {/* Top Header */}
        <header className="safe-pt relative z-10 flex items-center justify-between border-b border-slate-800/80 bg-[#090d16]/85 px-4 pb-3 backdrop-blur-xl">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex h-2 w-2 rounded-full bg-cyan-400 shadow-[0_0_10px_#22d3ee]" />
              <h1 className="font-display text-lg font-bold tracking-tight text-white">
                JEE Tracker
              </h1>
            </div>
            <p className="text-[11px] font-medium tracking-wide text-slate-400">
              WTM Mains • CTA Advance • Benchmark
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onBackupClick}
              aria-label="Backup and Restore"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700/80 bg-slate-900/90 text-slate-300 transition active:scale-95 hover:border-slate-600 hover:text-white"
            >
              <Archive className="h-4 w-4" />
            </button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={onAddClick}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-3.5 text-sm font-semibold text-white shadow-lg shadow-cyan-500/20"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
              <span>Add</span>
            </motion.button>
          </div>
        </header>

        {/* Main Scrollable Viewport */}
        <main className="relative z-10 flex-1 overflow-y-auto px-4 pb-28 pt-3">
          {children}
        </main>

        {/* Sticky Bottom Navigation Bar */}
        <nav
          aria-label="Primary sections"
          className="safe-pb relative z-20 border-t border-slate-800/80 bg-[#0b101b]/95 px-3 pt-2 backdrop-blur-xl"
        >
          <div className="grid grid-cols-3 gap-1.5">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              const badge =
                tab.id === 'WTM'
                  ? counts.WTM
                  : tab.id === 'CTA'
                    ? counts.CTA
                    : null;

              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onTabChange(tab.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className="relative flex min-h-[52px] flex-col items-center justify-center rounded-2xl px-2 py-1.5 text-center transition"
                >
                  {isActive && (
                    <motion.div
                      layoutId="nav-pill"
                      transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                      className={`absolute inset-0 rounded-2xl border bg-gradient-to-br ${tab.accentClass}`}
                    />
                  )}
                  <div className="relative z-10 flex items-center gap-1.5">
                    <Icon
                      className={`h-4 w-4 ${isActive ? 'text-white' : 'text-slate-400'}`}
                    />
                    <span
                      className={`font-display text-xs font-bold ${
                        isActive ? 'text-white' : 'text-slate-400'
                      }`}
                    >
                      {tab.label}
                    </span>
                    {badge !== null && (
                      <span
                        className={`font-mono-num rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                          isActive
                            ? 'bg-white/15 text-white'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {badge}
                      </span>
                    )}
                  </div>
                  <span
                    className={`relative z-10 text-[10px] ${
                      isActive ? 'text-slate-200' : 'text-slate-500'
                    }`}
                  >
                    {tab.sub}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}
