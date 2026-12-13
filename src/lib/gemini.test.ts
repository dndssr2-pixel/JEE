import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearGeminiApiKey,
  getGeminiApiKey,
  getGeminiModel,
  setGeminiApiKey,
  setGeminiModel,
} from './aiSettings';
import {
  MAX_INLINE_RAW_BYTES,
  arrayBufferToBase64,
  buildSolvePrompt,
  solveQuestionWithGemini,
} from './gemini';

describe('aiSettings & Gemini client', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('aiSettings_trimsAndPersistsKeyAndModelInLocalStorage', () => {
    expect(getGeminiApiKey()).toBe('');
    expect(getGeminiModel()).toBe('gemini-3.5-flash-lite');

    // Legacy deprecated 2.5 values fall back to gemini-3.5-flash-lite
    localStorage.setItem('jee_tracker_gemini_model', 'gemini-2.5-flash');
    expect(getGeminiModel()).toBe('gemini-3.5-flash-lite');

    const saved = setGeminiApiKey('  AIza-test-key \n');
    expect(saved).toBe('AIza-test-key');
    expect(getGeminiApiKey()).toBe('AIza-test-key');

    setGeminiModel('gemini-3.5-flash');
    expect(getGeminiModel()).toBe('gemini-3.5-flash');

    expect(setGeminiApiKey('   ')).toBe('');
    expect(getGeminiApiKey()).toBe('');

    setGeminiApiKey('AIza-another');
    clearGeminiApiKey();
    expect(getGeminiApiKey()).toBe('');
  });

  it('gemini_rejectsCombinedPayloadsAbove12MB', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const eightMb = new ArrayBuffer(8 * 1024 * 1024);
    const fiveMb = new ArrayBuffer(5 * 1024 * 1024);

    await expect(
      solveQuestionWithGemini({
        apiKey: 'AIza-key',
        model: 'gemini-3.5-flash-lite',
        questionNumber: '14',
        mode: 'full_pdf',
        questionPdfBuffer: eightMb,
        answerPdfBuffer: fiveMb,
      }),
    ).rejects.toThrow(/12 MB/i);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(MAX_INLINE_RAW_BYTES).toBe(12 * 1024 * 1024);
  });

  it('gemini_sendsCurrentPageImageAndOptionalAnswerPdfToEndpoint', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [{ text: '### Concept\nConservation of angular momentum' }],
            },
          },
        ],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const ansBuf = new Uint8Array([37, 80, 68, 70]).buffer;
    expect(arrayBufferToBase64(ansBuf)).toBe('JVBERg==');

    const result = await solveQuestionWithGemini({
      apiKey: 'AIza-test-123',
      model: 'gemini-3.5-flash',
      questionNumber: 'Q14',
      mode: 'page',
      pageNumber: 3,
      pageImageDataUrl: 'data:image/jpeg;base64,/9j/4AAQ',
      answerPdfBuffer: ansBuf,
      examContext: { examType: 'CTA', title: 'CTA-04' },
    });

    expect(result.answerText).toContain('Conservation of angular momentum');
    expect(result.model).toBe('gemini-3.5-flash');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent',
    );
    expect(init.headers['x-goog-api-key']).toBe('AIza-test-123');

    const body = JSON.parse(init.body);
    const parts = body.contents[0].parts;
    expect(parts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          inline_data: { mime_type: 'image/jpeg', data: '/9j/4AAQ' },
        }),
        expect.objectContaining({
          inline_data: { mime_type: 'application/pdf', data: 'JVBERg==' },
        }),
      ]),
    );
    expect(
      buildSolvePrompt({
        questionNumber: 'Q14',
        mode: 'page',
        pageNumber: 3,
        hasAnswerSheet: true,
        examContext: { examType: 'CTA', title: 'CTA-04' },
      }),
    ).toContain('Q14');
  });

  it('gemini_mapsInvalidKeyQuotaAndOfflineErrorsClearly', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce({
        ok: false,
        status: 403,
        json: async () => ({ error: { message: 'API key not valid' } }),
      }),
    );

    await expect(
      solveQuestionWithGemini({
        apiKey: 'bad-key',
        model: 'gemini-3.5-flash-lite',
        questionNumber: '1',
        mode: 'page',
        pageImageDataUrl: 'data:image/jpeg;base64,AAA',
      }),
    ).rejects.toThrow(/Invalid Gemini API key/i);

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce({
        ok: false,
        status: 429,
        json: async () => ({ error: { message: 'Quota exceeded' } }),
      }),
    );

    await expect(
      solveQuestionWithGemini({
        apiKey: 'AIza-ok',
        model: 'gemini-3.5-flash-lite',
        questionNumber: '1',
        mode: 'page',
        pageImageDataUrl: 'data:image/jpeg;base64,AAA',
      }),
    ).rejects.toThrow(/Rate limit|quota/i);

    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValueOnce(new TypeError('Failed to fetch')),
    );

    await expect(
      solveQuestionWithGemini({
        apiKey: 'AIza-ok',
        model: 'gemini-3.5-flash-lite',
        questionNumber: '1',
        mode: 'page',
        pageImageDataUrl: 'data:image/jpeg;base64,AAA',
      }),
    ).rejects.toThrow(/internet|offline/i);
  });

  it('gemini_supportsFollowUpConversationHistory', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: 'Step 2 simplified.' }] } }],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const res = await solveQuestionWithGemini({
      apiKey: 'AIza-ok',
      model: 'gemini-3.5-flash-lite',
      questionNumber: '14',
      mode: 'page',
      pageImageDataUrl: 'data:image/jpeg;base64,AAA',
      history: [
        { role: 'user', text: 'Solve Q14' },
        { role: 'model', text: 'Initial derivation...' },
        { role: 'user', text: 'Explain step 2 simpler' },
      ],
    });

    expect(res.answerText).toBe('Step 2 simplified.');
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.contents).toHaveLength(3);
    expect(body.contents[1].role).toBe('model');
    expect(body.contents[2].parts[0].text).toBe('Explain step 2 simpler');
  });

  it('gemini_rejectsBlankKeyAndOfflineNavigatorWithoutCallingFetch', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      solveQuestionWithGemini({
        apiKey: '   ',
        model: 'gemini-3.5-flash-lite',
        questionNumber: '1',
        mode: 'page',
        pageImageDataUrl: 'data:image/jpeg;base64,AAA',
      }),
    ).rejects.toThrow(/Gemini API key/i);

    vi.stubGlobal('navigator', { onLine: false });
    await expect(
      solveQuestionWithGemini({
        apiKey: 'AIza-ok',
        model: 'gemini-3.5-flash-lite',
        questionNumber: '1',
        mode: 'page',
        pageImageDataUrl: 'data:image/jpeg;base64,AAA',
      }),
    ).rejects.toThrow(/offline/i);

    expect(fetchMock).not.toHaveBeenCalled();
  });
});
