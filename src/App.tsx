import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, Loader2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { BackupSheet } from './components/BackupSheet';
import { BenchmarkView } from './components/BenchmarkView';
import { MilestoneBurst } from './components/MilestoneBurst';
import { MobileShell, type ActiveTab } from './components/MobileShell';
import { PdfViewerModal } from './components/PdfViewerModal';
import type { ViewPdfMeta } from './components/TestCard';
import { TestFeed } from './components/TestFeed';
import {
  TestFormSheet,
  type TestFormSubmitPayload,
} from './components/TestFormSheet';
import { computeBenchmarks, detectNewBenchmarks } from './lib/benchmarks';
import { deleteTestWithPdfs, listTests, saveTestWithPdfs } from './lib/db';
import type { ExamType, NewBenchmarkHits, TestEntry } from './types/test';

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('WTM');
  const [tests, setTests] = useState<TestEntry[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [storageError, setStorageError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState<boolean>(false);
  const [editingTest, setEditingTest] = useState<TestEntry | null>(null);
  const [backupOpen, setBackupOpen] = useState<boolean>(false);
  const [viewerPdf, setViewerPdf] = useState<{
    id: string;
    label: string;
    meta?: ViewPdfMeta;
  } | null>(null);

  const [milestone, setMilestone] = useState<{
    hits: NewBenchmarkHits;
    examType: ExamType;
  } | null>(null);

  const refreshTests = useCallback(async () => {
    setStorageError(null);
    const all = await listTests();
    setTests(all);
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const all = await listTests();
        if (active) {
          setTests(all);
          setStorageError(null);
        }
      } catch (err) {
        if (active) {
          setStorageError(
            err instanceof Error
              ? `Could not load saved tests: ${err.message}`
              : 'Could not load saved tests from device storage.',
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!milestone) return;
    const timer = window.setTimeout(() => setMilestone(null), 6000);
    return () => window.clearTimeout(timer);
  }, [milestone]);

  const counts = useMemo(
    () => ({
      WTM: tests.filter((t) => t.examType === 'WTM').length,
      CTA: tests.filter((t) => t.examType === 'CTA').length,
    }),
    [tests],
  );

  const wtmSummary = useMemo(() => computeBenchmarks(tests, 'WTM'), [tests]);
  const ctaSummary = useMemo(() => computeBenchmarks(tests, 'CTA'), [tests]);

  const handleOpenAdd = () => {
    setEditingTest(null);
    setFormOpen(true);
  };

  const handleOpenEdit = (test: TestEntry) => {
    setEditingTest(test);
    setFormOpen(true);
  };

  const handleSave = async ({ entry, files }: TestFormSubmitPayload) => {
    const saved = await saveTestWithPdfs(entry, files);
    const hits = detectNewBenchmarks(tests, saved);
    await refreshTests();
    if (hits.anyHit) {
      setMilestone({ hits, examType: saved.examType });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteTestWithPdfs(id);
      await refreshTests();
    } catch (err) {
      setStorageError(
        err instanceof Error
          ? `Could not delete test: ${err.message}`
          : 'Could not delete test from device storage.',
      );
    }
  };

  const defaultFormExamType: ExamType =
    activeTab === 'CTA' ? 'CTA' : 'WTM';

  return (
    <>
      <MobileShell
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onAddClick={handleOpenAdd}
        onBackupClick={() => setBackupOpen(true)}
        counts={counts}
      >
        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 text-slate-400">
            <Loader2 className="h-7 w-7 animate-spin text-cyan-400" />
            <span className="mt-3 text-xs font-medium">
              Loading your JEE tests...
            </span>
          </div>
        ) : storageError ? (
          <div className="mt-6 rounded-3xl border border-rose-500/40 bg-rose-950/35 p-5 text-center">
            <AlertTriangle className="mx-auto h-8 w-8 text-rose-400" />
            <p className="mt-2 text-sm font-semibold text-white">
              {storageError}
            </p>
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                refreshTests()
                  .catch((err) =>
                    setStorageError(
                      err instanceof Error
                        ? `Could not load saved tests: ${err.message}`
                        : 'Could not load saved tests from device storage.',
                    ),
                  )
                  .finally(() => setLoading(false));
              }}
              className="mt-4 inline-flex min-h-[42px] items-center rounded-xl bg-rose-600 px-4 text-xs font-bold text-white"
            >
              Retry
            </button>
          </div>
        ) : (
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
            >
              {activeTab === 'WTM' && (
                <TestFeed
                  examType="WTM"
                  tests={tests}
                  onAddClick={handleOpenAdd}
                  onEdit={handleOpenEdit}
                  onDelete={handleDelete}
                  onViewPdf={(id, label, meta) =>
                    setViewerPdf({ id, label, meta })
                  }
                />
              )}

              {activeTab === 'CTA' && (
                <TestFeed
                  examType="CTA"
                  tests={tests}
                  onAddClick={handleOpenAdd}
                  onEdit={handleOpenEdit}
                  onDelete={handleDelete}
                  onViewPdf={(id, label, meta) =>
                    setViewerPdf({ id, label, meta })
                  }
                />
              )}

              {activeTab === 'BENCHMARK' && (
                <BenchmarkView
                  wtmSummary={wtmSummary}
                  ctaSummary={ctaSummary}
                />
              )}
            </motion.div>
          </AnimatePresence>
        )}
      </MobileShell>

      <TestFormSheet
        open={formOpen}
        defaultExamType={defaultFormExamType}
        initialTest={editingTest}
        onClose={() => {
          setFormOpen(false);
          setEditingTest(null);
        }}
        onSave={handleSave}
      />

      <PdfViewerModal
        pdfId={viewerPdf?.id ?? null}
        label={viewerPdf?.label ?? 'PDF Document'}
        relatedAnswerPdfId={viewerPdf?.meta?.relatedAnswerPdfId}
        examContext={viewerPdf?.meta?.examContext}
        onClose={() => setViewerPdf(null)}
      />

      <BackupSheet
        open={backupOpen}
        onClose={() => setBackupOpen(false)}
        onRestored={refreshTests}
      />

      <MilestoneBurst
        hits={milestone?.hits ?? null}
        examType={milestone?.examType ?? 'WTM'}
        onDismiss={() => setMilestone(null)}
      />
    </>
  );
}

export default App;
