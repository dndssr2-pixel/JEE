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
});
