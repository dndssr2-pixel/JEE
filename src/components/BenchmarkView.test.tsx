import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BenchmarkView } from './BenchmarkView';
import type { BenchmarkSummary } from '../types/test';

vi.mock('@remotion/player', () => ({
  Player: ({ inputProps }: { inputProps?: { summary?: BenchmarkSummary } }) => (
    <div
      data-testid="remotion-player"
      data-exam-type={inputProps?.summary?.examType ?? ''}
    />
  ),
}));

const wtmSummary: BenchmarkSummary = {
  examType: 'WTM',
  testCount: 3,
  highestTotal: {
    value: 277,
    maxMarks: 300,
    percentage: 92.3,
    examDate: '2026-12-07',
    testId: 'w1',
  },
  subjectMarks: {
    maths: {
      value: 96,
      maxMarks: 100,
      percentage: 96,
      examDate: '2026-11-30',
      testId: 'w2',
    },
    physics: {
      value: 92,
      maxMarks: 100,
      percentage: 92,
      examDate: '2026-12-07',
      testId: 'w1',
    },
    chemistry: {
      value: 91,
      maxMarks: 100,
      percentage: 91,
      examDate: '2026-11-23',
      testId: 'w3',
    },
  },
  bestOverallAir: { rank: 120, examDate: '2026-12-07', testId: 'w1' },
  subjectAirs: {
    maths: { rank: 80, examDate: '2026-11-30', testId: 'w2' },
    physics: { rank: 150, examDate: '2026-12-07', testId: 'w1' },
    chemistry: { rank: 210, examDate: '2026-11-23', testId: 'w3' },
  },
};

const ctaSummary: BenchmarkSummary = {
  examType: 'CTA',
  testCount: 2,
  highestTotal: {
    value: 155,
    maxMarks: 180,
    percentage: 86.1,
    examDate: '2026-12-06',
    testId: 'c1',
  },
  subjectMarks: {
    maths: {
      value: 56,
      maxMarks: 60,
      percentage: 93.3,
      examDate: '2026-12-06',
      testId: 'c1',
    },
    physics: {
      value: 52,
      maxMarks: 60,
      percentage: 86.7,
      examDate: '2026-12-06',
      testId: 'c1',
    },
    chemistry: {
      value: 47,
      maxMarks: 60,
      percentage: 78.3,
      examDate: '2026-11-29',
      testId: 'c2',
    },
  },
  bestOverallAir: { rank: 650, examDate: '2026-12-06', testId: 'c1' },
  subjectAirs: {
    maths: { rank: 420, examDate: '2026-12-06', testId: 'c1' },
    physics: { rank: 700, examDate: '2026-12-06', testId: 'c1' },
    chemistry: { rank: 890, examDate: '2026-11-29', testId: 'c2' },
  },
};

describe('BenchmarkView', () => {
  it('BenchmarkView_separatesWTMAndCTABenchmarks', () => {
    render(<BenchmarkView wtmSummary={wtmSummary} ctaSummary={ctaSummary} />);

    expect(screen.getByTestId('remotion-player')).toHaveAttribute(
      'data-exam-type',
      'WTM',
    );
    expect(screen.getByText('277 / 300')).toBeInTheDocument();
    expect(screen.getByText('#120')).toBeInTheDocument();
    expect(screen.queryByText('155 / 180')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'CTA (Advance)' }));

    expect(screen.getByTestId('remotion-player')).toHaveAttribute(
      'data-exam-type',
      'CTA',
    );
    expect(screen.getByText('155 / 180')).toBeInTheDocument();
    expect(screen.getByText('#650')).toBeInTheDocument();
    expect(screen.queryByText('277 / 300')).not.toBeInTheDocument();
    expect(screen.queryByText('#120')).not.toBeInTheDocument();
  });

  it('BenchmarkView_displaysSeparateMarksAndAirSections', () => {
    render(<BenchmarkView wtmSummary={wtmSummary} ctaSummary={ctaSummary} />);

    expect(screen.getByText('Highest Marks')).toBeInTheDocument();
    expect(screen.getByText('Best All India Rank (AIR)')).toBeInTheDocument();

    expect(screen.getByText('96 / 100')).toBeInTheDocument();
    expect(screen.getByText('92 / 100')).toBeInTheDocument();
    expect(screen.getByText('91 / 100')).toBeInTheDocument();

    expect(screen.getByText('#80')).toBeInTheDocument();
    expect(screen.getByText('#150')).toBeInTheDocument();
    expect(screen.getByText('#210')).toBeInTheDocument();
  });

  it('BenchmarkView_showsGracefulEmptyStateWhenNoAirRecorded', () => {
    const noAirWtm: BenchmarkSummary = {
      ...wtmSummary,
      bestOverallAir: null,
      subjectAirs: { maths: null, physics: null, chemistry: null },
    };

    render(<BenchmarkView wtmSummary={noAirWtm} ctaSummary={ctaSummary} />);

    expect(screen.getByText('277 / 300')).toBeInTheDocument();
    expect(screen.getByText(/No AIR recorded yet/i)).toBeInTheDocument();
  });
});
