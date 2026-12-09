import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { TestFormSheet } from './TestFormSheet';

describe('TestFormSheet', () => {
  it('TestFormSheet_computesLiveTotalIncludingNegatives', () => {
    render(
      <TestFormSheet
        open
        defaultExamType="WTM"
        onClose={vi.fn()}
        onSave={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByLabelText('Maths Marks'), {
      target: { value: '-4' },
    });
    fireEvent.change(screen.getByLabelText('Physics Marks'), {
      target: { value: '72' },
    });
    fireEvent.change(screen.getByLabelText('Chemistry Marks'), {
      target: { value: '60' },
    });

    expect(screen.getByTestId('live-total-score')).toHaveTextContent('128 / 300');
  });

  it('TestFormSheet_switchesMaxMarksPresetsForCTA', () => {
    render(
      <TestFormSheet
        open
        defaultExamType="WTM"
        onClose={vi.fn()}
        onSave={vi.fn()}
      />,
    );

    expect(screen.getByTestId('live-total-score')).toHaveTextContent('0 / 300');

    fireEvent.click(screen.getByRole('button', { name: 'CTA (Advance)' }));
    expect(screen.getByTestId('live-total-score')).toHaveTextContent('0 / 180');

    fireEvent.click(screen.getByRole('button', { name: '360' }));
    expect(screen.getByTestId('live-total-score')).toHaveTextContent('0 / 360');
  });

  it('TestFormSheet_submitsSubjectMarksSubjectAirOverallAirAndPdfs', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);

    render(
      <TestFormSheet
        open
        defaultExamType="WTM"
        onClose={vi.fn()}
        onSave={onSave}
      />,
    );

    fireEvent.change(screen.getByLabelText('Exam Date'), {
      target: { value: '2026-12-07' },
    });
    fireEvent.change(screen.getByLabelText('Test Title (optional)'), {
      target: { value: 'WTM-14' },
    });
    fireEvent.change(screen.getByLabelText('Maths Marks'), {
      target: { value: '88' },
    });
    fireEvent.change(screen.getByLabelText('Physics Marks'), {
      target: { value: '82' },
    });
    fireEvent.change(screen.getByLabelText('Chemistry Marks'), {
      target: { value: '72' },
    });

    fireEvent.change(screen.getByLabelText('Maths AIR'), {
      target: { value: '910' },
    });
    fireEvent.change(screen.getByLabelText('Physics AIR'), {
      target: { value: '1640' },
    });
    fireEvent.change(screen.getByLabelText('Chemistry AIR'), {
      target: { value: '2350' },
    });
    fireEvent.change(screen.getByLabelText('Overall AIR'), {
      target: { value: '1420' },
    });

    const qFile = new File(['%PDF-q'], 'wtm14-q.pdf', { type: 'application/pdf' });
    const aFile = new File(['%PDF-a'], 'wtm14-a.pdf', { type: 'application/pdf' });

    fireEvent.change(screen.getByLabelText('Upload Question Paper PDF'), {
      target: { files: [qFile] },
    });
    fireEvent.change(screen.getByLabelText('Upload Answer Sheet PDF'), {
      target: { files: [aFile] },
    });

    fireEvent.click(screen.getByRole('button', { name: /Save Test/i }));

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));

    const payload = onSave.mock.calls[0][0];
    expect(payload.entry.examType).toBe('WTM');
    expect(payload.entry.examDate).toBe('2026-12-07');
    expect(payload.entry.title).toBe('WTM-14');
    expect(payload.entry.marks).toEqual({ maths: 88, physics: 82, chemistry: 72 });
    expect(payload.entry.totalMarks).toBe(242);
    expect(payload.entry.air).toEqual({
      overall: 1420,
      maths: 910,
      physics: 1640,
      chemistry: 2350,
    });
    expect(payload.files.questionPdf).toBe(qFile);
    expect(payload.files.answerPdf).toBe(aFile);
  });

  it('TestFormSheet_normalizesBlankOrZeroAirToUndefined', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);

    render(
      <TestFormSheet
        open
        defaultExamType="CTA"
        onClose={vi.fn()}
        onSave={onSave}
      />,
    );

    fireEvent.change(screen.getByLabelText('Maths Marks'), {
      target: { value: '45' },
    });
    fireEvent.change(screen.getByLabelText('Overall AIR'), {
      target: { value: '0' },
    });
    fireEvent.change(screen.getByLabelText('Maths AIR'), {
      target: { value: '-10' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Save Test/i }));

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave.mock.calls[0][0].entry.air).toEqual({
      overall: undefined,
      maths: undefined,
      physics: undefined,
      chemistry: undefined,
    });
  });

  it('TestFormSheet_allowsClearingMaxMarksAndTogglingNegativeSign', () => {
    render(
      <TestFormSheet
        open
        defaultExamType="WTM"
        onClose={vi.fn()}
        onSave={vi.fn()}
      />,
    );

    const mathsMax = screen.getByLabelText('Maths Max Marks') as HTMLInputElement;
    fireEvent.change(mathsMax, { target: { value: '' } });
    expect(mathsMax.value).toBe('');
    fireEvent.change(mathsMax, { target: { value: '120' } });
    expect(mathsMax.value).toBe('120');
    expect(screen.getByTestId('live-total-score')).toHaveTextContent('0 / 320');

    fireEvent.change(screen.getByLabelText('Maths Marks'), {
      target: { value: '4' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Toggle Maths negative sign' }));
    expect((screen.getByLabelText('Maths Marks') as HTMLInputElement).value).toBe('-4');
    expect(screen.getByTestId('live-total-score')).toHaveTextContent('-4 / 320');
  });
});
