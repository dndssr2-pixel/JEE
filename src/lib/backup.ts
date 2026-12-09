import JSZip from 'jszip';
import type { StoredPdf, TestEntry } from '../types/test';
import { normalizeAirInput } from './benchmarks';
import { blobToArrayBuffer, getPdf, listTests, putRestoredRecords } from './db';

interface PdfManifestEntry {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  createdAt: number;
}

interface BackupManifest {
  version: 1;
  exportedAt: string;
  tests: TestEntry[];
  pdfMeta: Record<string, PdfManifestEntry>;
}

export interface ImportSummary {
  addedTests: number;
  skippedTests: number;
  restoredPdfs: number;
}

export async function exportBackupZip(): Promise<Blob> {
  const tests = await listTests();
  const zip = new JSZip();
  const pdfMeta: Record<string, PdfManifestEntry> = {};
  const seenPdfIds = new Set<string>();

  for (const test of tests) {
    const ids = [test.questionPdfId, test.answerPdfId].filter(
      (id): id is string => Boolean(id),
    );
    for (const pdfId of ids) {
      if (seenPdfIds.has(pdfId)) continue;
      seenPdfIds.add(pdfId);
      const pdf = await getPdf(pdfId);
      if (!pdf) continue;
      pdfMeta[pdfId] = {
        id: pdf.id,
        name: pdf.name,
        size: pdf.size,
        mimeType: pdf.mimeType,
        createdAt: pdf.createdAt,
      };
      const bytes = pdf.data ?? (await blobToArrayBuffer(pdf.blob));
      zip.file(`pdfs/${pdfId}.pdf`, bytes);
    }
  }

  const manifest: BackupManifest = {
    version: 1,
    exportedAt: new Date().toISOString(),
    tests,
    pdfMeta,
  };

  zip.file('tests.json', JSON.stringify(manifest, null, 2));
  return zip.generateAsync({ type: 'blob' });
}

export async function importBackupZip(file: Blob): Promise<ImportSummary> {
  const zip = await JSZip.loadAsync(file);
  const manifestFile = zip.file('tests.json');
  if (!manifestFile) {
    throw new Error('Invalid backup archive: missing tests.json');
  }

  const rawText = await manifestFile.async('string');
  const parsed = JSON.parse(rawText) as Partial<BackupManifest>;
  if (!Array.isArray(parsed.tests)) {
    throw new Error('Invalid backup archive: malformed tests list');
  }

  const existingTests = await listTests();
  const existingIds = new Set(existingTests.map((t) => t.id));
  const pdfMeta = parsed.pdfMeta ?? {};

  const testsToAdd: TestEntry[] = [];
  const pdfsToAdd: StoredPdf[] = [];
  const seenRestoredPdfs = new Set<string>();
  let skippedTests = 0;

  async function tryRestorePdf(
    pdfId: string | undefined,
    fallbackName: string,
  ): Promise<string | undefined> {
    if (!pdfId) return undefined;
    const zipEntry = zip.file(`pdfs/${pdfId}.pdf`);
    if (!zipEntry) return undefined;

    if (!seenRestoredPdfs.has(pdfId)) {
      seenRestoredPdfs.add(pdfId);
      const buffer = await zipEntry.async('arraybuffer');
      const meta = pdfMeta[pdfId];
      const mimeType = meta?.mimeType || 'application/pdf';
      const blob = new Blob([buffer], { type: mimeType });
      pdfsToAdd.push({
        id: pdfId,
        name: meta?.name || fallbackName,
        size: meta?.size ?? blob.size,
        mimeType,
        blob,
        data: buffer,
        createdAt: meta?.createdAt ?? Date.now(),
      });
    }
    return pdfId;
  }

function isValidSubjectRecord(obj: unknown, positiveOnly = false): obj is {
  maths: number;
  physics: number;
  chemistry: number;
} {
  if (!obj || typeof obj !== 'object') return false;
  const r = obj as Record<string, unknown>;
  const keys = ['maths', 'physics', 'chemistry'] as const;
  return keys.every((k) => {
    const v = r[k];
    return typeof v === 'number' && Number.isFinite(v) && (!positiveOnly || v > 0);
  });
}

function normalizeImportedAir(val: unknown): number | undefined {
  if (val === undefined || val === null) return undefined;
  if (typeof val === 'number') {
    return Number.isInteger(val) && val > 0 ? val : undefined;
  }
  if (typeof val === 'string') return normalizeAirInput(val);
  return undefined;
}

function sanitizeImportedTest(raw: unknown): TestEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Record<string, unknown>;
  if (typeof item.id !== 'string' || !item.id.trim()) return null;
  if (item.examType !== 'WTM' && item.examType !== 'CTA') return null;
  if (typeof item.examDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(item.examDate)) {
    return null;
  }
  if (!isValidSubjectRecord(item.marks) || !isValidSubjectRecord(item.maxMarks, true)) {
    return null;
  }

  const rawAir =
    item.air && typeof item.air === 'object'
      ? (item.air as Record<string, unknown>)
      : {};

  const totalMarks =
    Math.round((item.marks.maths + item.marks.physics + item.marks.chemistry) * 100) /
    100;
  const totalMaxMarks =
    item.maxMarks.maths + item.maxMarks.physics + item.maxMarks.chemistry;

  const now = Date.now();
  return {
    id: item.id,
    examType: item.examType,
    examDate: item.examDate,
    title: typeof item.title === 'string' && item.title.trim() ? item.title : undefined,
    marks: { ...item.marks },
    maxMarks: { ...item.maxMarks },
    totalMarks,
    totalMaxMarks,
    air: {
      overall: normalizeImportedAir(rawAir.overall),
      maths: normalizeImportedAir(rawAir.maths),
      physics: normalizeImportedAir(rawAir.physics),
      chemistry: normalizeImportedAir(rawAir.chemistry),
    },
    questionPdfId:
      typeof item.questionPdfId === 'string' ? item.questionPdfId : undefined,
    answerPdfId:
      typeof item.answerPdfId === 'string' ? item.answerPdfId : undefined,
    createdAt:
      typeof item.createdAt === 'number' && Number.isFinite(item.createdAt)
        ? item.createdAt
        : now,
    updatedAt:
      typeof item.updatedAt === 'number' && Number.isFinite(item.updatedAt)
        ? item.updatedAt
        : now,
  };
}

  for (const rawIncoming of parsed.tests) {
    const incoming = sanitizeImportedTest(rawIncoming);
    if (!incoming) {
      skippedTests += 1;
      continue;
    }
    if (existingIds.has(incoming.id)) {
      skippedTests += 1;
      continue;
    }
    existingIds.add(incoming.id);

    const questionPdfId = await tryRestorePdf(
      incoming.questionPdfId,
      'question-paper.pdf',
    );
    const answerPdfId = await tryRestorePdf(
      incoming.answerPdfId,
      'answer-sheet.pdf',
    );

    testsToAdd.push({
      ...incoming,
      questionPdfId,
      answerPdfId,
    });
  }

  await putRestoredRecords(testsToAdd, pdfsToAdd);

  return {
    addedTests: testsToAdd.length,
    skippedTests,
    restoredPdfs: pdfsToAdd.length,
  };
}
