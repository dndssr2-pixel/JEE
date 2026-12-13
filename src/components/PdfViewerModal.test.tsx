import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PdfViewerModal } from './PdfViewerModal';

const mockGetPdf = vi.fn();
const mockGetDocument = vi.fn();

vi.mock('../lib/db', () => ({
  getPdf: (id: string) => mockGetPdf(id),
  blobToArrayBuffer: async (blob: Blob) => {
    if (typeof blob.arrayBuffer === 'function') return blob.arrayBuffer();
    return new ArrayBuffer(8);
  },
}));

vi.mock('pdfjs-dist', () => ({
  GlobalWorkerOptions: { workerSrc: '' },
  getDocument: (arg: unknown) => mockGetDocument(arg),
}));

describe('PdfViewerModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    HTMLCanvasElement.prototype.getContext = vi.fn(() => ({})) as unknown as typeof HTMLCanvasElement.prototype.getContext;
    URL.createObjectURL = vi.fn(() => 'blob:mock-pdf');
    URL.revokeObjectURL = vi.fn();
  });

  it('PdfViewerModal_rendersPageControlsAndDownloadFallback', async () => {
    const mockPage = {
      getViewport: ({ scale }: { scale: number }) => ({
        width: 400 * scale,
        height: 600 * scale,
      }),
      render: () => ({ promise: Promise.resolve() }),
    };

    mockGetPdf.mockResolvedValue({
      id: 'pdf-1',
      name: 'wtm-q.pdf',
      size: 1024,
      mimeType: 'application/pdf',
      blob: new Blob(['%PDF-1.4'], { type: 'application/pdf' }),
      data: new ArrayBuffer(8),
      createdAt: 1000,
    });

    mockGetDocument.mockReturnValue({
      promise: Promise.resolve({
        numPages: 3,
        getPage: vi.fn().mockResolvedValue(mockPage),
        destroy: vi.fn(),
      }),
    });

    render(
      <PdfViewerModal
        pdfId="pdf-1"
        label="Question Paper PDF"
        onClose={vi.fn()}
      />,
    );

    await waitFor(() =>
      expect(screen.getByTestId('pdf-page-indicator')).toHaveTextContent('Page 1 / 3'),
    );

    fireEvent.click(screen.getByRole('button', { name: /Next page/i }));
    await waitFor(() =>
      expect(screen.getByTestId('pdf-page-indicator')).toHaveTextContent('Page 2 / 3'),
    );

    fireEvent.click(screen.getByRole('button', { name: '1.5x' }));
    expect(screen.getByRole('button', { name: '1.5x' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    const downloadLink = screen.getByRole('link', { name: /Download/i });
    expect(downloadLink).toHaveAttribute('href', 'blob:mock-pdf');
    expect(downloadLink).toHaveAttribute('download', 'wtm-q.pdf');
  });

  it('PdfViewerModal_handlesMissingOrCorruptPdfGracefully', async () => {
    mockGetPdf.mockResolvedValue(undefined);

    const onClose = vi.fn();
    render(
      <PdfViewerModal
        pdfId="missing-id"
        label="Answer Sheet PDF"
        onClose={onClose}
      />,
    );

    await waitFor(() =>
      expect(screen.getByText('Could not load PDF')).toBeInTheDocument(),
    );

    fireEvent.click(screen.getByRole('button', { name: /Close viewer/i }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('PdfViewerModal_cancelsInFlightRenderTaskAndAvoidsJustifyCenterClipping', async () => {
    let rejectFirstRender: ((err: unknown) => void) | null = null;
    const cancelFirst = vi.fn(() => {
      rejectFirstRender?.({ name: 'RenderingCancelledException' });
    });

    const renderPage1 = vi.fn(() => ({
      promise: new Promise<void>((_, reject) => {
        rejectFirstRender = reject;
      }),
      cancel: cancelFirst,
    }));
    const renderPage2 = vi.fn(() => ({
      promise: Promise.resolve(),
      cancel: vi.fn(),
    }));

    mockGetPdf.mockResolvedValue({
      id: 'pdf-race',
      name: 'race.pdf',
      size: 512,
      mimeType: 'application/pdf',
      blob: new Blob(['%PDF-1.4'], { type: 'application/pdf' }),
      data: new ArrayBuffer(8),
      createdAt: 1000,
    });

    mockGetDocument.mockReturnValue({
      promise: Promise.resolve({
        numPages: 2,
        getPage: vi.fn(async (num: number) => ({
          getViewport: ({ scale }: { scale: number }) => ({
            width: 400 * scale,
            height: 600 * scale,
          }),
          render: num === 1 ? renderPage1 : renderPage2,
        })),
        destroy: vi.fn(),
      }),
    });

    render(
      <PdfViewerModal
        pdfId="pdf-race"
        label="Question Paper PDF"
        onClose={vi.fn()}
      />,
    );

    await waitFor(() => expect(renderPage1).toHaveBeenCalledTimes(1));

    const scrollContainer = screen.getByTestId('pdf-scroll-container');
    expect(scrollContainer.className).not.toContain('justify-center');

    fireEvent.click(screen.getByRole('button', { name: /Next page/i }));

    await waitFor(() => expect(cancelFirst).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(screen.getByTestId('pdf-page-indicator')).toHaveTextContent('Page 2 / 2'),
    );
    expect(screen.queryByText('Could not load PDF')).not.toBeInTheDocument();
  });

  it('PdfViewerModal_togglesAiSolverDrawerFromHeader', async () => {
    mockGetPdf.mockResolvedValue({
      id: 'pdf-ai',
      name: 'question.pdf',
      size: 2048,
      mimeType: 'application/pdf',
      blob: new Blob(['%PDF-1.4'], { type: 'application/pdf' }),
      data: new ArrayBuffer(8),
      createdAt: 1000,
    });

    mockGetDocument.mockReturnValue({
      promise: Promise.resolve({
        numPages: 1,
        getPage: vi.fn().mockResolvedValue({
          getViewport: ({ scale }: { scale: number }) => ({
            width: 300 * scale,
            height: 400 * scale,
          }),
          render: () => ({ promise: Promise.resolve(), cancel: vi.fn() }),
        }),
        destroy: vi.fn(),
      }),
    });

    render(
      <PdfViewerModal
        pdfId="pdf-ai"
        label="Question Paper PDF"
        relatedAnswerPdfId="ans-ai"
        examContext={{ examType: 'WTM', title: 'WTM-15' }}
        onClose={vi.fn()}
      />,
    );

    await waitFor(() =>
      expect(screen.getByTestId('pdf-page-indicator')).toHaveTextContent('Page 1 / 1'),
    );

    fireEvent.click(screen.getByRole('button', { name: /AI Solve/i }));

    expect(
      screen.getByRole('region', { name: /AI Question Solver/i }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('pdf-page-indicator')).toHaveTextContent('Page 1 / 1');
  });

  it('PdfViewerModal_keepsPdfCanvasIntactWhenAiSolverErrorsOffline', async () => {
    localStorage.setItem('jee_tracker_gemini_api_key', 'AIza-ok');
    const origOnLine = navigator.onLine;
    Object.defineProperty(navigator, 'onLine', {
      configurable: true,
      get: () => false,
    });

    try {
      mockGetPdf.mockResolvedValue({
        id: 'pdf-offline',
        name: 'question.pdf',
        size: 2048,
        mimeType: 'application/pdf',
        blob: new Blob(['%PDF-1.4'], { type: 'application/pdf' }),
        data: new ArrayBuffer(8),
        createdAt: 1000,
      });

      mockGetDocument.mockReturnValue({
        promise: Promise.resolve({
          numPages: 1,
          getPage: vi.fn().mockResolvedValue({
            getViewport: ({ scale }: { scale: number }) => ({
              width: 300 * scale,
              height: 400 * scale,
            }),
            render: () => ({ promise: Promise.resolve(), cancel: vi.fn() }),
          }),
          destroy: vi.fn(),
        }),
      });

      render(
        <PdfViewerModal
          pdfId="pdf-offline"
          label="Question Paper PDF"
          onClose={vi.fn()}
        />,
      );

      await waitFor(() =>
        expect(screen.getByTestId('pdf-page-indicator')).toHaveTextContent('Page 1 / 1'),
      );

      fireEvent.click(screen.getByRole('button', { name: /AI Solve/i }));
      fireEvent.change(screen.getByLabelText('Question Number'), {
        target: { value: '3' },
      });
      fireEvent.click(screen.getByRole('button', { name: /^Solve$/i }));

      await waitFor(() =>
        expect(screen.getByText(/offline/i)).toBeInTheDocument(),
      );
      expect(screen.getByTestId('pdf-page-indicator')).toHaveTextContent('Page 1 / 1');
      expect(screen.queryByText('Could not load PDF')).not.toBeInTheDocument();
    } finally {
      Object.defineProperty(navigator, 'onLine', {
        configurable: true,
        get: () => origOnLine,
      });
      localStorage.clear();
    }
  });
});
