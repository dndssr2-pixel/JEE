import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';

const mockListTests = vi.fn();

vi.mock('./lib/db', () => ({
  listTests: () => mockListTests(),
  saveTestWithPdfs: vi.fn(),
  deleteTestWithPdfs: vi.fn(),
  getPdf: vi.fn(),
  blobToArrayBuffer: vi.fn(),
}));

vi.mock('@remotion/player', () => ({
  Player: () => <div data-testid="remotion-player" />,
}));

describe('App storage error handling', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('App_showsErrorBannerWhenStorageLoadFails', async () => {
    mockListTests
      .mockRejectedValueOnce(new Error('IndexedDB blocked'))
      .mockResolvedValueOnce([]);

    render(<App />);

    await waitFor(() =>
      expect(screen.getByText(/Could not load saved tests/i)).toBeInTheDocument(),
    );

    fireEvent.click(screen.getByRole('button', { name: /Retry/i }));

    await waitFor(() =>
      expect(screen.getByText(/No WTM tests logged yet/i)).toBeInTheDocument(),
    );
  });
});
