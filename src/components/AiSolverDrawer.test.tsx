import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AiSolverDrawer, clearSolverSessionCache } from './AiSolverDrawer';

const mockSolve = vi.fn();
const mockGetPdf = vi.fn();

vi.mock('../lib/gemini', async () => {
  const actual = await vi.importActual<typeof import('../lib/gemini')>(
    '../lib/gemini',
  );
  return {
    ...actual,
    solveQuestionWithGemini: (...args: unknown[]) => mockSolve(...args),
  };
});

vi.mock('../lib/db', () => ({
  getPdf: (id: string) => mockGetPdf(id),
  blobToArrayBuffer: async (blob: Blob) => {
    if (typeof blob.arrayBuffer === 'function') return blob.arrayBuffer();
    return new ArrayBuffer(16);
  },
}));

describe('AiSolverDrawer', () => {
  beforeEach(() => {
    localStorage.clear();
    clearSolverSessionCache();
    vi.resetAllMocks();
  });

  it('AiSolverDrawer_onboardsApiKeyAndSolvesQuestionNumber', async () => {
    mockSolve.mockResolvedValue({
      answerText: '### Final Answer\n$v = \\sqrt{2gh}$',
      model: 'gemini-3.5-flash-lite',
    });

    const captureCurrentPageJpeg = vi
      .fn()
      .mockResolvedValue('data:image/jpeg;base64,ABC');

    render(
      <AiSolverDrawer
        open
        pdfId="q-pdf-1"
        currentPage={2}
        captureCurrentPageJpeg={captureCurrentPageJpeg}
        questionPdfSize={500_000}
        examContext={{ examType: 'WTM', title: 'WTM-14' }}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByText(/Connect Gemini AI/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Gemini API Key'), {
      target: { value: '  AIza-live-key  ' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Key/i }));

    expect(localStorage.getItem('jee_tracker_gemini_api_key')).toBe(
      'AIza-live-key',
    );

    fireEvent.change(screen.getByLabelText('Question Number'), {
      target: { value: '14' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Solve$/i }));

    await waitFor(() => expect(mockSolve).toHaveBeenCalledTimes(1));
    expect(mockSolve.mock.calls[0][0]).toMatchObject({
      apiKey: 'AIza-live-key',
      model: 'gemini-3.5-flash-lite',
      questionNumber: '14',
      mode: 'page',
      pageNumber: 2,
      pageImageDataUrl: 'data:image/jpeg;base64,ABC',
    });

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Copy/i })).toBeInTheDocument(),
    );
    expect(screen.getByText(/Final Answer/i)).toBeInTheDocument();
  });

  it('AiSolverDrawer_disablesFullPdfWhenQuestionOrCombinedExceeds12MB', () => {
    localStorage.setItem('jee_tracker_gemini_api_key', 'AIza-ok');

    const { rerender } = render(
      <AiSolverDrawer
        open
        pdfId="big-q"
        currentPage={1}
        captureCurrentPageJpeg={vi.fn()}
        questionPdfSize={13 * 1024 * 1024}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByRole('button', { name: /Full PDF/i })).toBeDisabled();
    expect(screen.getByText(/12 MB/i)).toBeInTheDocument();

    rerender(
      <AiSolverDrawer
        open
        pdfId="combo-q"
        currentPage={1}
        captureCurrentPageJpeg={vi.fn()}
        questionPdfSize={8 * 1024 * 1024}
        relatedAnswerPdfId="ans-1"
        relatedAnswerPdfSize={5 * 1024 * 1024}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByRole('button', { name: /Full PDF/i })).not.toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: /Check Answer PDF/i }));
    expect(screen.getByRole('button', { name: /Full PDF/i })).toBeDisabled();
  });

  it('AiSolverDrawer_supportsFollowUpAndCachesSameQuestion', async () => {
    localStorage.setItem('jee_tracker_gemini_api_key', 'AIza-ok');
    mockSolve
      .mockResolvedValueOnce({
        answerText: 'Initial solution for Q14',
        model: 'gemini-2.5-flash',
      })
      .mockResolvedValueOnce({
        answerText: 'Step 2 uses conservation of energy.',
        model: 'gemini-2.5-flash',
      });

    render(
      <AiSolverDrawer
        open
        pdfId="q-cache"
        currentPage={1}
        captureCurrentPageJpeg={vi
          .fn()
          .mockResolvedValue('data:image/jpeg;base64,XYZ')}
        questionPdfSize={100_000}
        onClose={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByLabelText('Question Number'), {
      target: { value: '14' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Solve$/i }));

    await waitFor(() =>
      expect(screen.getByText('Initial solution for Q14')).toBeInTheDocument(),
    );
    expect(mockSolve).toHaveBeenCalledTimes(1);

    fireEvent.change(screen.getByLabelText('Follow-up question'), {
      target: { value: 'Explain step 2' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Send follow-up/i }));

    await waitFor(() =>
      expect(
        screen.getByText('Step 2 uses conservation of energy.'),
      ).toBeInTheDocument(),
    );
    expect(mockSolve).toHaveBeenCalledTimes(2);
    expect(mockSolve.mock.calls[1][0].history).toHaveLength(3);

    // Solve another question and then return to Q14 -> hits cache without re-fetching
    mockSolve.mockResolvedValueOnce({
      answerText: 'Solution for Q15',
      model: 'gemini-2.5-flash',
    });
    fireEvent.change(screen.getByLabelText('Question Number'), {
      target: { value: '15' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Solve$/i }));
    await waitFor(() =>
      expect(screen.getByText('Solution for Q15')).toBeInTheDocument(),
    );
    expect(mockSolve).toHaveBeenCalledTimes(3);

    fireEvent.change(screen.getByLabelText('Question Number'), {
      target: { value: '14' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Solve$/i }));
    await waitFor(() =>
      expect(screen.getByText('Initial solution for Q14')).toBeInTheDocument(),
    );
    expect(mockSolve).toHaveBeenCalledTimes(3);
  });

  it('AiSolverDrawer_ignoresStaleResponseAfterPdfSwitch', async () => {
    localStorage.setItem('jee_tracker_gemini_api_key', 'AIza-ok');
    let resolvePending!: (val: { answerText: string; model: 'gemini-2.5-flash' }) => void;

    mockSolve.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolvePending = resolve;
        }),
    );

    const capture = vi.fn().mockResolvedValue('data:image/jpeg;base64,AAA');

    const { rerender } = render(
      <AiSolverDrawer
        open
        pdfId="pdf-A"
        currentPage={1}
        captureCurrentPageJpeg={capture}
        onClose={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByLabelText('Question Number'), {
      target: { value: '5' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Solve$/i }));

    await waitFor(() => expect(mockSolve).toHaveBeenCalledTimes(1));

    rerender(
      <AiSolverDrawer
        open
        pdfId="pdf-B"
        currentPage={1}
        captureCurrentPageJpeg={capture}
        onClose={vi.fn()}
      />,
    );

    resolvePending({
      answerText: 'STALE SOLUTION FROM PDF A',
      model: 'gemini-2.5-flash',
    });

    await new Promise((r) => setTimeout(r, 20));
    expect(
      screen.queryByText('STALE SOLUTION FROM PDF A'),
    ).not.toBeInTheDocument();
  });

  it('AiSolverDrawer_preservesExistingKeyWhenSavingModelChangeWithBlankInput', () => {
    localStorage.setItem('jee_tracker_gemini_api_key', 'AIza-keep-me');

    render(
      <AiSolverDrawer
        open
        pdfId="pdf-settings"
        currentPage={1}
        captureCurrentPageJpeg={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /AI settings/i }));
    fireEvent.click(screen.getByRole('button', { name: /3\.5 Flash \(Deep\)/i }));
    fireEvent.click(screen.getByRole('button', { name: /Save/i }));

    expect(localStorage.getItem('jee_tracker_gemini_api_key')).toBe(
      'AIza-keep-me',
    );
    expect(localStorage.getItem('jee_tracker_gemini_model')).toBe(
      'gemini-3.5-flash',
    );
    expect(screen.getByLabelText('Question Number')).toBeInTheDocument();
  });

  it('AiSolverDrawer_reusesCacheAcrossUnmountAndSeparatesModels', async () => {
    localStorage.setItem('jee_tracker_gemini_api_key', 'AIza-ok');
    mockSolve
      .mockResolvedValueOnce({
        answerText: 'Flash-Lite answer for Q14',
        model: 'gemini-3.5-flash-lite',
      })
      .mockResolvedValueOnce({
        answerText: 'Flash-Deep answer for Q14',
        model: 'gemini-3.5-flash',
      });

    const capture = vi.fn().mockResolvedValue('data:image/jpeg;base64,AAA');

    const { unmount } = render(
      <AiSolverDrawer
        open
        pdfId="pdf-reopen"
        currentPage={1}
        captureCurrentPageJpeg={capture}
        onClose={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByLabelText('Question Number'), {
      target: { value: '14' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Solve$/i }));
    await waitFor(() =>
      expect(screen.getByText('Flash-Lite answer for Q14')).toBeInTheDocument(),
    );
    expect(mockSolve).toHaveBeenCalledTimes(1);

    // Unmount (simulate closing PdfViewerModal) and remount
    unmount();

    render(
      <AiSolverDrawer
        open
        pdfId="pdf-reopen"
        currentPage={1}
        captureCurrentPageJpeg={capture}
        onClose={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByLabelText('Question Number'), {
      target: { value: '14' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Solve$/i }));
    await waitFor(() =>
      expect(screen.getByText('Flash-Lite answer for Q14')).toBeInTheDocument(),
    );
    expect(mockSolve).toHaveBeenCalledTimes(1);

    // Switch to Gemini 3.5 Flash (Deep) and re-solve Q14 -> must bypass Flash-Lite cache
    fireEvent.click(screen.getByRole('button', { name: /AI settings/i }));
    fireEvent.click(screen.getByRole('button', { name: /3\.5 Flash \(Deep\)/i }));
    fireEvent.click(screen.getByRole('button', { name: /Save/i }));

    fireEvent.click(screen.getByRole('button', { name: /^Solve$/i }));
    await waitFor(() =>
      expect(screen.getByText('Flash-Deep answer for Q14')).toBeInTheDocument(),
    );
    expect(mockSolve).toHaveBeenCalledTimes(2);
  });

  it('AiSolverDrawer_followUpReplaysOriginatingPageEvenAfterPageFlip', async () => {
    localStorage.setItem('jee_tracker_gemini_api_key', 'AIza-ok');
    mockSolve
      .mockResolvedValueOnce({
        answerText: 'Solved from page 1',
        model: 'gemini-2.5-flash',
      })
      .mockResolvedValueOnce({
        answerText: 'Follow-up still using page 1',
        model: 'gemini-2.5-flash',
      });

    const capture = vi
      .fn()
      .mockResolvedValueOnce('data:image/jpeg;base64,PAGE1')
      .mockResolvedValueOnce('data:image/jpeg;base64,PAGE2');

    const { rerender } = render(
      <AiSolverDrawer
        open
        pdfId="pdf-flip"
        currentPage={1}
        captureCurrentPageJpeg={capture}
        onClose={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByLabelText('Question Number'), {
      target: { value: '14' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Solve$/i }));
    await waitFor(() =>
      expect(screen.getByText('Solved from page 1')).toBeInTheDocument(),
    );

    // User flips PDF to page 2 before asking follow-up
    rerender(
      <AiSolverDrawer
        open
        pdfId="pdf-flip"
        currentPage={2}
        captureCurrentPageJpeg={capture}
        onClose={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByLabelText('Follow-up question'), {
      target: { value: 'Why is g negative?' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Send follow-up/i }));

    await waitFor(() =>
      expect(screen.getByText('Follow-up still using page 1')).toBeInTheDocument(),
    );
    expect(mockSolve).toHaveBeenCalledTimes(2);
    expect(mockSolve.mock.calls[1][0].pageNumber).toBe(1);
    expect(mockSolve.mock.calls[1][0].pageImageDataUrl).toBe(
      'data:image/jpeg;base64,PAGE1',
    );
  });

  it('AiSolverDrawer_abortsInFlightRequestOnUnmountAndSkipsFetchIfAbortedDuringCapture', async () => {
    localStorage.setItem('jee_tracker_gemini_api_key', 'AIza-ok');
    let resolveCapture!: (val: string) => void;
    const capture = vi.fn(
      () =>
        new Promise<string>((resolve) => {
          resolveCapture = resolve;
        }),
    );

    const { unmount } = render(
      <AiSolverDrawer
        open
        pdfId="pdf-abort"
        currentPage={1}
        captureCurrentPageJpeg={capture}
        onClose={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByLabelText('Question Number'), {
      target: { value: '9' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Solve$/i }));

    await waitFor(() => expect(capture).toHaveBeenCalledTimes(1));
    unmount();
    resolveCapture('data:image/jpeg;base64,LATE');

    await new Promise((r) => setTimeout(r, 20));
    expect(mockSolve).not.toHaveBeenCalled();
  });
});
