import JSZip from 'jszip';
import type { StoredPdf, TestEntry } from '../types/test';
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

  for (const incoming of parsed.tests) {
    if (!incoming || typeof incoming.id !== 'string') continue;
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
