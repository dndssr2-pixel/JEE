import 'fake-indexeddb/auto';
import JSZip from 'jszip';
import { beforeEach, describe, expect, it } from 'vitest';
import { exportBackupZip, importBackupZip } from './backup';
import {
  deleteTestWithPdfs,
  getPdf,
  getTest,
  listTests,
  saveTestWithPdfs,
} from './db';
import type { TestEntry } from '../types/test';

function makeEntry(overrides: Partial<TestEntry> = {}): TestEntry {
  return {
    id: overrides.id ?? 'test-1',
    examType: overrides.examType ?? 'WTM',
    examDate: overrides.examDate ?? '2026-12-07',
    title: overrides.title,
    marks: overrides.marks ?? { maths: 80, physics: 75, chemistry: 70 },
    maxMarks: overrides.maxMarks ?? { maths: 100, physics: 100, chemistry: 100 },
    totalMarks: overrides.totalMarks ?? 225,
    totalMaxMarks: overrides.totalMaxMarks ?? 300,
    air: overrides.air ?? { overall: 1200, maths: 900 },
    questionPdfId: overrides.questionPdfId,
    answerPdfId: overrides.answerPdfId,
    createdAt: overrides.createdAt ?? 1000,
    updatedAt: overrides.updatedAt ?? 1000,
  };
}

function makePdfFile(name: string, bytes = '%PDF-1.4 test'): File {
  return new File([bytes], name, { type: 'application/pdf' });
}

describe('IndexedDB storage and ZIP backup', () => {
  beforeEach(async () => {
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.deleteDatabase('jee-tracker-db');
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
      req.onblocked = () => resolve();
    });
  });

  it('saveTestWithPdfs_storesTestAndBlobsAndDeletesReplacedPdf', async () => {
    const saved1 = await saveTestWithPdfs(makeEntry({ id: 't1' }), {
      questionPdf: makePdfFile('q1.pdf', '%PDF-q1'),
      answerPdf: makePdfFile('a1.pdf', '%PDF-a1'),
    });

    expect(saved1.questionPdfId).toBeTruthy();
    expect(saved1.answerPdfId).toBeTruthy();

    const oldQId = saved1.questionPdfId!;
    const q1 = await getPdf(oldQId);
    expect(q1?.name).toBe('q1.pdf');

    const saved2 = await saveTestWithPdfs(saved1, {
      questionPdf: makePdfFile('q2.pdf', '%PDF-q2'),
    });

    expect(saved2.questionPdfId).toBeTruthy();
    expect(saved2.questionPdfId).not.toBe(oldQId);
    expect(await getPdf(oldQId)).toBeUndefined();
    expect((await getPdf(saved2.questionPdfId!))?.name).toBe('q2.pdf');
    expect((await getPdf(saved2.answerPdfId!))?.name).toBe('a1.pdf');
  });

  it('deleteTestWithPdfs_removesTestAndBothPdfs', async () => {
    const saved = await saveTestWithPdfs(makeEntry({ id: 't-del' }), {
      questionPdf: makePdfFile('q.pdf'),
      answerPdf: makePdfFile('a.pdf'),
    });

    await deleteTestWithPdfs('t-del');

    expect(await getTest('t-del')).toBeUndefined();
    expect(await getPdf(saved.questionPdfId!)).toBeUndefined();
    expect(await getPdf(saved.answerPdfId!)).toBeUndefined();
    expect(await listTests()).toHaveLength(0);
  });

  it('exportAndImportBackupZip_mergesNewTestsWithoutWipingExisting', async () => {
    const sourceTest = await saveTestWithPdfs(
      makeEntry({ id: 'shared-id', title: 'From Backup', totalMarks: 250 }),
      {
        questionPdf: makePdfFile('shared-q.pdf', '%PDF-shared'),
      },
    );
    const extraTest = await saveTestWithPdfs(
      makeEntry({
        id: 'extra-id',
        examType: 'CTA',
        title: 'CTA Backup',
        totalMarks: 140,
        totalMaxMarks: 180,
      }),
      {
        answerPdf: makePdfFile('extra-a.pdf', '%PDF-extra'),
      },
    );

    const zipBlob = await exportBackupZip();

    // Reset DB and create an existing local test with 'shared-id' (modified locally) plus another local-only test
    await deleteTestWithPdfs(sourceTest.id);
    await deleteTestWithPdfs(extraTest.id);

    await saveTestWithPdfs(
      makeEntry({ id: 'shared-id', title: 'Local Version', totalMarks: 210 }),
      {},
    );
    await saveTestWithPdfs(
      makeEntry({ id: 'local-only', title: 'Keep Me', totalMarks: 199 }),
      {},
    );

    // Also add a test with a missing PDF blob in a crafted archive
    const zip = await JSZip.loadAsync(zipBlob);
    const jsonText = await zip.file('tests.json')!.async('string');
    const parsed = JSON.parse(jsonText);
    parsed.tests.push(
      makeEntry({
        id: 'dangling-pdf-test',
        questionPdfId: 'nonexistent-pdf-id',
      }),
    );
    zip.file('tests.json', JSON.stringify(parsed));
    const modifiedZip = await zip.generateAsync({ type: 'blob' });

    const summary = await importBackupZip(modifiedZip);

    expect(summary.addedTests).toBe(2); // extra-id + dangling-pdf-test
    expect(summary.skippedTests).toBe(1); // shared-id preserved
    expect(summary.restoredPdfs).toBe(1); // extra-a.pdf restored

    const all = await listTests();
    expect(all).toHaveLength(4);
    expect((await getTest('shared-id'))?.title).toBe('Local Version');
    expect((await getTest('local-only'))?.title).toBe('Keep Me');

    const restoredExtra = await getTest('extra-id');
    expect(restoredExtra?.answerPdfId).toBeTruthy();
    expect((await getPdf(restoredExtra!.answerPdfId!))?.name).toBe('extra-a.pdf');

    const restoredDangling = await getTest('dangling-pdf-test');
    expect(restoredDangling?.questionPdfId).toBeUndefined();
  });

  it('importBackupZip_skipsMalformedTestsAndNormalizesInvalidAir', async () => {
    const zip = new JSZip();
    zip.file(
      'tests.json',
      JSON.stringify({
        version: 1,
        exportedAt: new Date().toISOString(),
        tests: [
          { id: 'broken-1', examType: 'WTM', examDate: '2026-12-07' }, // missing marks & maxMarks
          { id: 'broken-2', examType: 'UNKNOWN', examDate: '2026-12-07', marks: { maths: 1, physics: 1, chemistry: 1 }, maxMarks: { maths: 100, physics: 100, chemistry: 100 } },
          makeEntry({
            id: 'valid-norm',
            air: { overall: -5, maths: 0, physics: 400 },
          }),
        ],
        pdfMeta: {},
      }),
    );

    const blob = await zip.generateAsync({ type: 'blob' });
    const summary = await importBackupZip(blob);

    expect(summary.addedTests).toBe(1);
    expect(summary.skippedTests).toBe(2);

    const stored = await getTest('valid-norm');
    expect(stored?.air).toEqual({
      overall: undefined,
      maths: undefined,
      physics: 400,
      chemistry: undefined,
    });
    expect(await getTest('broken-1')).toBeUndefined();
  });
});
