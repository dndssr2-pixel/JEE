import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { TestFeed } from './TestFeed';
import type { TestEntry } from '../types/test';

function makeTest(overrides: Partial<TestEntry> = {}): TestEntry {
  const marks = overrides.marks ?? { maths: 88, physics: 82, chemistry: 72 };
  const maxMarks = overrides.maxMarks ?? { maths: 100, physics: 100, chemistry: 100 };
  return {
    id: overrides.id ?? 'wtm-1',
    examType: overrides.examType ?? 'WTM',
    examDate: overrides.examDate ?? '2026-12-07',
    title: overrides.title,
    marks,
    maxMarks,
    totalMarks: overrides.totalMarks ?? 242,
    totalMaxMarks: overrides.totalMaxMarks ?? 300,
    air: overrides.air ?? { overall: 1420, maths: 910, physics: 1640, chemistry: 2350 },
    questionPdfId: overrides.questionPdfId,
    answerPdfId: overrides.answerPdfId,
    createdAt: overrides.createdAt ?? 1000,
    updatedAt: overrides.updatedAt ?? 1000,
  };
}

describe('TestFeed & TestCard', () => {
  it('TestFeed_rendersOnlyMatchingExamTypeSortedNewestFirst', () => {
    const tests: TestEntry[] = [
      makeTest({
        id: 'wtm-old',
        examType: 'WTM',
        examDate: '2026-11-30',
        title: 'Older WTM',
        totalMarks: 210,
      }),
      makeTest({
        id: 'cta-skip',
        examType: 'CTA',
        examDate: '2026-12-08',
        title: 'Should Not Appear',
        totalMarks: 155,
        totalMaxMarks: 180,
      }),
      makeTest({
        id: 'wtm-new',
        examType: 'WTM',
        examDate: '2026-12-07',
        title: 'Newer WTM',
        totalMarks: 242,
        questionPdfId: 'q-pdf-1',
        answerPdfId: 'a-pdf-1',
      }),
    ];

    const onViewPdf = vi.fn();

    render(
      <TestFeed
        examType="WTM"
        tests={tests}
        onAddClick={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        onViewPdf={onViewPdf}
      />,
    );

    expect(screen.queryByText('Should Not Appear')).not.toBeInTheDocument();

    const cards = screen.getAllByTestId('test-card');
    expect(cards).toHaveLength(2);
    expect(cards[0]).toHaveTextContent('Newer WTM');
    expect(cards[1]).toHaveTextContent('Older WTM');

    expect(cards[0]).toHaveTextContent('242 / 300');
    expect(cards[0]).toHaveTextContent('#1,420');
    expect(cards[0]).toHaveTextContent('Maths');
    expect(cards[0]).toHaveTextContent('88');
    expect(cards[0]).toHaveTextContent('#910');
    expect(cards[0]).toHaveTextContent('Physics');
    expect(cards[0]).toHaveTextContent('82');
    expect(cards[0]).toHaveTextContent('#1,640');
    expect(cards[0]).toHaveTextContent('Chemistry');
    expect(cards[0]).toHaveTextContent('72');
    expect(cards[0]).toHaveTextContent('#2,350');

    const qBtn = cards[0].querySelector('[data-testid="view-question-pdf"]')!;
    const aBtn = cards[0].querySelector('[data-testid="view-answer-pdf"]')!;
    fireEvent.click(qBtn);
    expect(onViewPdf).toHaveBeenCalledWith('q-pdf-1', 'Question Paper PDF', {
      relatedAnswerPdfId: 'a-pdf-1',
      examContext: { examType: 'WTM', title: 'Newer WTM' },
    });
    fireEvent.click(aBtn);
    expect(onViewPdf).toHaveBeenCalledWith('a-pdf-1', 'Answer Sheet PDF', {
      examContext: { examType: 'WTM', title: 'Newer WTM' },
    });
  });

  it('TestFeed_showsEmptyStateWhenNoTests', () => {
    const onAddClick = vi.fn();
    render(
      <TestFeed
        examType="CTA"
        tests={[makeTest({ examType: 'WTM' })]}
        onAddClick={onAddClick}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        onViewPdf={vi.fn()}
      />,
    );

    expect(screen.getByText(/No CTA tests logged yet/i)).toBeInTheDocument();
    const addBtn = screen.getByRole('button', { name: /Add CTA Test/i });
    fireEvent.click(addBtn);
    expect(onAddClick).toHaveBeenCalledTimes(1);
  });

  it('TestCard_requiresDeleteConfirmation', () => {
    const onDelete = vi.fn();
    render(
      <TestFeed
        examType="WTM"
        tests={[makeTest({ id: 'wtm-del' })]}
        onAddClick={vi.fn()}
        onEdit={vi.fn()}
        onDelete={onDelete}
        onViewPdf={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Delete test/i }));
    expect(onDelete).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Confirm/i }));
    expect(onDelete).toHaveBeenCalledWith('wtm-del');
  });
});
