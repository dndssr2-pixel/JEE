import { AnimatePresence, motion } from 'framer-motion';
import {
  Archive,
  CheckCircle2,
  Download,
  Loader2,
  Upload,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { exportBackupZip, importBackupZip } from '../lib/backup';

interface BackupSheetProps {
  open: boolean;
  onClose: () => void;
  onRestored: () => Promise<void>;
}

export function BackupSheet({ open, onClose, onRestored }: BackupSheetProps) {
  const [busy, setBusy] = useState<'export' | 'import' | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleExport = async () => {
    setBusy('export');
    setStatus(null);
    setError(null);
    try {
      const zipBlob = await exportBackupZip();
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      const dateStr = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `jee-tracker-backup-${dateStr}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setStatus('Full backup (.zip) downloaded with scores, AIRs, and PDFs.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setBusy(null);
    }
  };

  const handleImport = async (file: File | null) => {
    if (!file) return;
    setBusy('import');
    setStatus(null);
    setError(null);
    try {
      const result = await importBackupZip(file);
      await onRestored();
      setStatus(
        `Merged ${result.addedTests} new test(s) and ${result.restoredPdfs} PDF(s) (${result.skippedTests} existing kept).`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setBusy(null);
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
            aria-label="Backup and Restore"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 340, damping: 32 }}
            className="safe-pb relative z-10 w-full max-w-[430px] rounded-t-3xl border border-slate-800 bg-[#0d1322] p-5 shadow-2xl sm:rounded-3xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-cyan-500/15 text-cyan-300">
                  <Archive className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="font-display text-base font-bold text-white">
                    Phone Backup (.zip)
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    Includes WTM/CTA scores, AIRs &amp; all PDFs
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close backup sheet"
                onClick={onClose}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-slate-800 text-slate-300 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <button
                type="button"
                disabled={busy !== null}
                onClick={handleExport}
                className="flex min-h-[54px] w-full items-center justify-between rounded-2xl border border-cyan-500/35 bg-cyan-500/15 px-4 text-left transition active:scale-[0.99] disabled:opacity-60"
              >
                <div>
                  <div className="text-sm font-bold text-white">
                    Export Full Backup (.zip)
                  </div>
                  <div className="text-[11px] text-cyan-200/80">
                    Save scores + Question/Answer PDFs to phone files
                  </div>
                </div>
                {busy === 'export' ? (
                  <Loader2 className="h-5 w-5 animate-spin text-cyan-300" />
                ) : (
                  <Download className="h-5 w-5 text-cyan-300" />
                )}
              </button>

              <label className="flex min-h-[54px] w-full cursor-pointer items-center justify-between rounded-2xl border border-violet-500/35 bg-violet-500/15 px-4 text-left transition active:scale-[0.99]">
                <div>
                  <div className="text-sm font-bold text-white">
                    Import &amp; Merge Backup (.zip)
                  </div>
                  <div className="text-[11px] text-violet-200/80">
                    Adds missing tests &amp; PDFs without wiping existing data
                  </div>
                </div>
                {busy === 'import' ? (
                  <Loader2 className="h-5 w-5 animate-spin text-violet-300" />
                ) : (
                  <Upload className="h-5 w-5 text-violet-300" />
                )}
                <input
                  aria-label="Import ZIP Backup"
                  type="file"
                  accept=".zip,application/zip"
                  disabled={busy !== null}
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0] ?? null;
                    void handleImport(file);
                    e.target.value = '';
                  }}
                />
              </label>

              {status && (
                <div className="flex items-start gap-2 rounded-2xl border border-emerald-500/35 bg-emerald-950/40 p-3 text-xs text-emerald-200">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                  <span>{status}</span>
                </div>
              )}

              {error && (
                <div className="rounded-2xl border border-rose-500/40 bg-rose-950/50 p-3 text-xs text-rose-200">
                  {error}
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
