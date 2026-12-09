import type {
  AirPeak,
  BenchmarkSummary,
  ExamType,
  MarkPeak,
  NewBenchmarkHits,
  SubjectKey,
  SubjectValues,
  TestEntry,
} from '../types/test';

export const SUBJECT_KEYS: SubjectKey[] = ['maths', 'physics', 'chemistry'];

export const DEFAULT_MAX_MARKS: Record<ExamType, SubjectValues> = {
  WTM: { maths: 100, physics: 100, chemistry: 100 },
  CTA: { maths: 60, physics: 60, chemistry: 60 },
};

export const CTA_MAX_PRESETS = [180, 300, 360] as const;

export function normalizeAirInput(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const parsed = Number(trimmed);
  if (!Number.isInteger(parsed) || parsed <= 0) return undefined;
  return parsed;
}

function isValidAir(rank: number | undefined): rank is number {
  return typeof rank === 'number' && Number.isFinite(rank) && rank > 0;
}

function isLaterTest(candidate: TestEntry, incumbentDate: string, incumbentUpdatedAt: number): boolean {
  if (candidate.examDate !== incumbentDate) {
    return candidate.examDate > incumbentDate;
  }
  return candidate.updatedAt > incumbentUpdatedAt;
}

function toMarkPeak(value: number, maxMarks: number, test: TestEntry): MarkPeak {
  const percentage = maxMarks > 0 ? Math.round((value / maxMarks) * 1000) / 10 : 0;
  return {
    value,
    maxMarks,
    percentage,
    examDate: test.examDate,
    testId: test.id,
    title: test.title,
  };
}

function toAirPeak(rank: number, test: TestEntry): AirPeak {
  return {
    rank,
    examDate: test.examDate,
    testId: test.id,
    title: test.title,
  };
}

function pickHigherMark(
  current: { peak: MarkPeak; updatedAt: number } | null,
  value: number,
  maxMarks: number,
  test: TestEntry,
): { peak: MarkPeak; updatedAt: number } {
  if (
    !current ||
    value > current.peak.value ||
    (value === current.peak.value &&
      isLaterTest(test, current.peak.examDate, current.updatedAt))
  ) {
    return { peak: toMarkPeak(value, maxMarks, test), updatedAt: test.updatedAt };
  }
  return current;
}

function pickBetterAir(
  current: { peak: AirPeak; updatedAt: number } | null,
  rank: number | undefined,
  test: TestEntry,
): { peak: AirPeak; updatedAt: number } | null {
  if (!isValidAir(rank)) return current;
  if (
    !current ||
    rank < current.peak.rank ||
    (rank === current.peak.rank &&
      isLaterTest(test, current.peak.examDate, current.updatedAt))
  ) {
    return { peak: toAirPeak(rank, test), updatedAt: test.updatedAt };
  }
  return current;
}

export function computeBenchmarks(
  tests: TestEntry[],
  examType: ExamType,
): BenchmarkSummary {
  const filtered = tests.filter((t) => t.examType === examType);

  let highestTotalState: { peak: MarkPeak; updatedAt: number } | null = null;
  const subjectMarkState: Record<SubjectKey, { peak: MarkPeak; updatedAt: number } | null> = {
    maths: null,
    physics: null,
    chemistry: null,
  };
  let bestOverallAirState: { peak: AirPeak; updatedAt: number } | null = null;
  const subjectAirState: Record<SubjectKey, { peak: AirPeak; updatedAt: number } | null> = {
    maths: null,
    physics: null,
    chemistry: null,
  };

  for (const test of filtered) {
    highestTotalState = pickHigherMark(
      highestTotalState,
      test.totalMarks,
      test.totalMaxMarks,
      test,
    );
    bestOverallAirState = pickBetterAir(bestOverallAirState, test.air.overall, test);

    for (const subject of SUBJECT_KEYS) {
      subjectMarkState[subject] = pickHigherMark(
        subjectMarkState[subject],
        test.marks[subject],
        test.maxMarks[subject],
        test,
      );
      subjectAirState[subject] = pickBetterAir(
        subjectAirState[subject],
        test.air[subject],
        test,
      );
    }
  }

  return {
    examType,
    testCount: filtered.length,
    highestTotal: highestTotalState?.peak ?? null,
    subjectMarks: {
      maths: subjectMarkState.maths?.peak ?? null,
      physics: subjectMarkState.physics?.peak ?? null,
      chemistry: subjectMarkState.chemistry?.peak ?? null,
    },
    bestOverallAir: bestOverallAirState?.peak ?? null,
    subjectAirs: {
      maths: subjectAirState.maths?.peak ?? null,
      physics: subjectAirState.physics?.peak ?? null,
      chemistry: subjectAirState.chemistry?.peak ?? null,
    },
  };
}

export function detectNewBenchmarks(
  priorTests: TestEntry[],
  savedTest: TestEntry,
): NewBenchmarkHits {
  const others = priorTests.filter((t) => t.id !== savedTest.id);
  const prior = computeBenchmarks(others, savedTest.examType);

  const totalMark =
    prior.highestTotal === null || savedTest.totalMarks > prior.highestTotal.value;

  const subjects: Record<SubjectKey, boolean> = {
    maths:
      prior.subjectMarks.maths === null ||
      savedTest.marks.maths > prior.subjectMarks.maths.value,
    physics:
      prior.subjectMarks.physics === null ||
      savedTest.marks.physics > prior.subjectMarks.physics.value,
    chemistry:
      prior.subjectMarks.chemistry === null ||
      savedTest.marks.chemistry > prior.subjectMarks.chemistry.value,
  };

  const overallAir =
    isValidAir(savedTest.air.overall) &&
    (prior.bestOverallAir === null ||
      savedTest.air.overall < prior.bestOverallAir.rank);

  const subjectAirs: Record<SubjectKey, boolean> = {
    maths:
      isValidAir(savedTest.air.maths) &&
      (prior.subjectAirs.maths === null ||
        savedTest.air.maths < prior.subjectAirs.maths.rank),
    physics:
      isValidAir(savedTest.air.physics) &&
      (prior.subjectAirs.physics === null ||
        savedTest.air.physics < prior.subjectAirs.physics.rank),
    chemistry:
      isValidAir(savedTest.air.chemistry) &&
      (prior.subjectAirs.chemistry === null ||
        savedTest.air.chemistry < prior.subjectAirs.chemistry.rank),
  };

  const anyHit =
    totalMark ||
    overallAir ||
    SUBJECT_KEYS.some((s) => subjects[s] || subjectAirs[s]);

  return {
    totalMark,
    subjects,
    overallAir,
    subjectAirs,
    anyHit,
  };
}

export function formatExamDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return isoDate;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = new Date(year, month, day);
  return date.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}
