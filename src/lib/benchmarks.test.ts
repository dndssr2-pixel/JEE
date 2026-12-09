import { describe, expect, it } from 'vitest';
import {
  computeBenchmarks,
  detectNewBenchmarks,
  formatExamDate,
  normalizeAirInput,
} from './benchmarks';
import type { TestEntry } from '../types/test';

function makeTest(overrides: Partial<TestEntry> = {}): TestEntry {
  const marks = overrides.marks ?? { maths: 80, physics: 75, chemistry: 70 };
  const maxMarks = overrides.maxMarks ?? { maths: 100, physics: 100, chemistry: 100 };
  return {
    id: overrides.id ?? 't-1',
    examType: overrides.examType ?? 'WTM',
    examDate: overrides.examDate ?? '2026-12-07',
    title: overrides.title,
    marks,
    maxMarks,
    totalMarks: overrides.totalMarks ?? marks.maths + marks.physics + marks.chemistry,
    totalMaxMarks:
      overrides.totalMaxMarks ?? maxMarks.maths + maxMarks.physics + maxMarks.chemistry,
    air: overrides.air ?? {},
    questionPdfId: overrides.questionPdfId,
    answerPdfId: overrides.answerPdfId,
    createdAt: overrides.createdAt ?? 1000,
    updatedAt: overrides.updatedAt ?? 1000,
  };
}

describe('benchmarks engine', () => {
  it('computeBenchmarks_isolatesWTMAndCTA', () => {
    const tests: TestEntry[] = [
      makeTest({
        id: 'wtm-1',
        examType: 'WTM',
        marks: { maths: 95, physics: 92, chemistry: 90 },
        air: { overall: 120, maths: 80, physics: 150, chemistry: 200 },
      }),
      makeTest({
        id: 'cta-1',
        examType: 'CTA',
        marks: { maths: 48, physics: 42, chemistry: 40 },
        maxMarks: { maths: 60, physics: 60, chemistry: 60 },
        air: { overall: 650, maths: 510, physics: 700, chemistry: 820 },
      }),
    ];

    const wtm = computeBenchmarks(tests, 'WTM');
    const cta = computeBenchmarks(tests, 'CTA');

    expect(wtm.testCount).toBe(1);
    expect(wtm.highestTotal?.value).toBe(277);
    expect(wtm.bestOverallAir?.rank).toBe(120);

    expect(cta.testCount).toBe(1);
    expect(cta.highestTotal?.value).toBe(130);
    expect(cta.bestOverallAir?.rank).toBe(650);
    expect(cta.subjectMarks.maths?.value).toBe(48);
  });

  it('computeBenchmarks_ranksByRawMarksEvenWhenMaxMarksDiffer', () => {
    const tests: TestEntry[] = [
      makeTest({
        id: 'cta-180',
        examType: 'CTA',
        examDate: '2026-11-23',
        marks: { maths: 55, physics: 50, chemistry: 45 }, // 150/180 = 83.3%
        maxMarks: { maths: 60, physics: 60, chemistry: 60 },
      }),
      makeTest({
        id: 'cta-360',
        examType: 'CTA',
        examDate: '2026-11-30',
        marks: { maths: 72, physics: 68, chemistry: 60 }, // 200/360 = 55.6%
        maxMarks: { maths: 120, physics: 120, chemistry: 120 },
      }),
    ];

    const cta = computeBenchmarks(tests, 'CTA');

    expect(cta.highestTotal?.value).toBe(200);
    expect(cta.highestTotal?.maxMarks).toBe(360);
    expect(cta.highestTotal?.testId).toBe('cta-360');
    expect(cta.subjectMarks.maths?.value).toBe(72);
    expect(cta.subjectMarks.physics?.value).toBe(68);
    expect(cta.subjectMarks.chemistry?.value).toBe(60);
  });

  it('computeBenchmarks_handlesNegativeMarksProperly', () => {
    const worse = makeTest({
      id: 'neg-1',
      examDate: '2026-11-16',
      marks: { maths: -6, physics: -4, chemistry: -2 },
    });
    const betterNeg = makeTest({
      id: 'neg-2',
      examDate: '2026-11-23',
      marks: { maths: -2, physics: -1, chemistry: -1 },
    });

    const single = computeBenchmarks([worse], 'WTM');
    expect(single.highestTotal?.value).toBe(-12);
    expect(single.subjectMarks.maths?.value).toBe(-6);

    const both = computeBenchmarks([worse, betterNeg], 'WTM');
    expect(both.highestTotal?.value).toBe(-4);
    expect(both.highestTotal?.testId).toBe('neg-2');
    expect(both.subjectMarks.maths?.value).toBe(-2);
  });

  it('computeBenchmarks_tracksIndependentSubjectDates', () => {
    const tests: TestEntry[] = [
      makeTest({
        id: 't-maths',
        examDate: '2026-11-02',
        marks: { maths: 98, physics: 50, chemistry: 50 }, // 198
      }),
      makeTest({
        id: 't-total',
        examDate: '2026-11-09',
        marks: { maths: 85, physics: 82, chemistry: 88 }, // 255
      }),
      makeTest({
        id: 't-phy',
        examDate: '2026-11-16',
        marks: { maths: 40, physics: 96, chemistry: 40 }, // 176
      }),
    ];

    const summary = computeBenchmarks(tests, 'WTM');
    expect(summary.highestTotal?.examDate).toBe('2026-11-09');
    expect(summary.subjectMarks.maths?.examDate).toBe('2026-11-02');
    expect(summary.subjectMarks.physics?.examDate).toBe('2026-11-16');
    expect(summary.subjectMarks.chemistry?.examDate).toBe('2026-11-09');
  });

  it('computeBenchmarks_picksLowestPositiveAirAndIgnoresInvalid', () => {
    expect(normalizeAirInput('')).toBeUndefined();
    expect(normalizeAirInput('  ')).toBeUndefined();
    expect(normalizeAirInput('0')).toBeUndefined();
    expect(normalizeAirInput('-15')).toBeUndefined();
    expect(normalizeAirInput('1420')).toBe(1420);

    const tests: TestEntry[] = [
      makeTest({
        id: 't-1',
        examDate: '2026-11-23',
        air: { overall: 1200, maths: 900, physics: 0, chemistry: -4 },
      }),
      makeTest({
        id: 't-2',
        examDate: '2026-11-30',
        air: { overall: 412, maths: 1100, physics: 380, chemistry: undefined },
      }),
    ];

    const summary = computeBenchmarks(tests, 'WTM');
    expect(summary.bestOverallAir?.rank).toBe(412);
    expect(summary.subjectAirs.maths?.rank).toBe(900);
    expect(summary.subjectAirs.physics?.rank).toBe(380);
    expect(summary.subjectAirs.chemistry).toBeNull();
  });

  it('computeBenchmarks_breaksTiesByMostRecentExamDate', () => {
    const older = makeTest({
      id: 'older',
      examDate: '2026-11-30',
      marks: { maths: 90, physics: 80, chemistry: 70 },
      air: { overall: 500, maths: 300 },
    });
    const newer = makeTest({
      id: 'newer',
      examDate: '2026-12-07',
      marks: { maths: 90, physics: 80, chemistry: 70 },
      air: { overall: 500, maths: 300 },
    });

    const summary = computeBenchmarks([older, newer], 'WTM');
    expect(summary.highestTotal?.testId).toBe('newer');
    expect(summary.subjectMarks.maths?.testId).toBe('newer');
    expect(summary.bestOverallAir?.testId).toBe('newer');
    expect(summary.subjectAirs.maths?.testId).toBe('newer');
  });

  it('detectNewBenchmarks_flagsOnlyBeatenMetrics', () => {
    const prior = [
      makeTest({
        id: 'p-1',
        examType: 'WTM',
        marks: { maths: 80, physics: 85, chemistry: 75 }, // 240
        air: { overall: 1000, maths: 800, physics: 600 },
      }),
      makeTest({
        id: 'cta-other',
        examType: 'CTA',
        marks: { maths: 99, physics: 99, chemistry: 99 }, // ignored for WTM
      }),
    ];

    const saved = makeTest({
      id: 'p-2',
      examType: 'WTM',
      marks: { maths: 92, physics: 85, chemistry: 70 }, // 247 beats 240; maths beats 80; phy ties 85 (not beaten)
      air: { overall: 1100, maths: 500, chemistry: 420 }, // overall worse; maths beats 800; chem first valid AIR
    });

    const hits = detectNewBenchmarks(prior, saved);
    expect(hits.totalMark).toBe(true);
    expect(hits.subjects.maths).toBe(true);
    expect(hits.subjects.physics).toBe(false);
    expect(hits.subjects.chemistry).toBe(false);
    expect(hits.overallAir).toBe(false);
    expect(hits.subjectAirs.maths).toBe(true);
    expect(hits.subjectAirs.physics).toBe(false);
    expect(hits.subjectAirs.chemistry).toBe(true);
    expect(hits.anyHit).toBe(true);
    expect(formatExamDate('2026-12-07')).toContain('Dec');
  });

  it('detectNewBenchmarks_doesNotFireOnEditWithoutBeatingPriorRecord', () => {
    const existingPeak = makeTest({
      id: 'peak-1',
      examType: 'WTM',
      marks: { maths: 90, physics: 85, chemistry: 75 }, // 250
      air: { overall: 500, maths: 300 },
    });
    const runnerUp = makeTest({
      id: 'runner-2',
      examType: 'WTM',
      marks: { maths: 70, physics: 70, chemistry: 70 }, // 210
      air: { overall: 1200 },
    });

    const editedSame = makeTest({
      ...existingPeak,
      title: 'Attached PDFs',
      questionPdfId: 'q-1',
    });
    expect(detectNewBenchmarks([existingPeak, runnerUp], editedSame).anyHit).toBe(false);

    const editedLower = makeTest({
      ...existingPeak,
      marks: { maths: 85, physics: 85, chemistry: 75 }, // 245 (lower than 250, higher than 210)
    });
    expect(detectNewBenchmarks([existingPeak, runnerUp], editedLower).anyHit).toBe(false);
  });
});
