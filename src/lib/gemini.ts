import type { ExamType } from '../types/test';
import type { GeminiModel } from './aiSettings';

export const MAX_INLINE_RAW_BYTES = 12 * 1024 * 1024;

export interface AiTurn {
  role: 'user' | 'model';
  text: string;
}

export interface SolveQuestionParams {
  apiKey: string;
  model: GeminiModel;
  questionNumber: string;
  mode: 'page' | 'full_pdf';
  pageNumber?: number;
  pageImageDataUrl?: string;
  questionPdfBuffer?: ArrayBuffer;
  answerPdfBuffer?: ArrayBuffer;
  examContext?: { examType: ExamType; title?: string };
  history?: AiTurn[];
  signal?: AbortSignal;
}

export interface SolveQuestionResult {
  answerText: string;
  model: GeminiModel;
}

interface InlinePart {
  inline_data: {
    mime_type: string;
    data: string;
  };
}

interface TextPart {
  text: string;
}

type GeminiPart = InlinePart | TextPart;

export function isAbortError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'name' in err &&
    (err as { name?: string }).name === 'AbortError'
  );
}

export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 8192;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function stripDataUrlPrefix(dataUrl: string): { mimeType: string; base64: string } {
  const match = /^data:([^;]+);base64,(.+)$/.exec(dataUrl);
  if (match) {
    return { mimeType: match[1], base64: match[2] };
  }
  return { mimeType: 'image/jpeg', base64: dataUrl };
}

export function buildSolvePrompt(params: {
  questionNumber: string;
  mode: 'page' | 'full_pdf';
  pageNumber?: number;
  hasAnswerSheet: boolean;
  examContext?: { examType: ExamType; title?: string };
}): string {
  const examLabel = params.examContext
    ? `${params.examContext.examType}${params.examContext.title ? ` (${params.examContext.title})` : ''}`
    : 'JEE Exam';

  const scopeNote =
    params.mode === 'page'
      ? `The first attachment is an image of page ${params.pageNumber ?? 1} of the Question Paper.`
      : 'The first attachment is the full Question Paper PDF.';

  const answerNote = params.hasAnswerSheet
    ? 'An Answer Sheet PDF is also attached — verify your final option/numerical value against it and mention whether it matches.'
    : '';

  return [
    `You are an expert IIT-JEE Physics, Chemistry, and Mathematics tutor helping a student review a ${examLabel} question paper.`,
    scopeNote,
    answerNote,
    `Find and solve Question "${params.questionNumber.trim()}" in detail.`,
    'If that question number is NOT visible in the provided page/file, say so clearly and suggest switching to "Full PDF" mode or navigating to the page containing that question — do NOT guess or invent a different question.',
    'Format your solution clearly in Markdown using LaTeX math ($...$ for inline, $$...$$ for display equations) with these sections:',
    '1. **Concept & Formula**',
    '2. **Given Data**',
    '3. **Step-by-Step Solution**',
    '4. **Final Answer**',
  ]
    .filter(Boolean)
    .join('\n\n');
}

export async function solveQuestionWithGemini(
  params: SolveQuestionParams,
): Promise<SolveQuestionResult> {
  const apiKey = params.apiKey.trim();
  if (!apiKey) {
    throw new Error('Please enter your Gemini API key first.');
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error(
      'You are offline. Connect to the internet to solve questions with Gemini.',
    );
  }

  let totalRawBytes = 0;
  const mediaParts: InlinePart[] = [];

  if (params.mode === 'full_pdf') {
    if (!params.questionPdfBuffer) {
      throw new Error('Question PDF data is not available for Full PDF mode.');
    }
    totalRawBytes += params.questionPdfBuffer.byteLength;
  } else {
    if (!params.pageImageDataUrl) {
      throw new Error('Could not capture the current PDF page.');
    }
    const { mimeType, base64 } = stripDataUrlPrefix(params.pageImageDataUrl);
    mediaParts.push({
      inline_data: {
        mime_type: mimeType,
        data: base64,
      },
    });
  }

  if (params.answerPdfBuffer) {
    totalRawBytes += params.answerPdfBuffer.byteLength;
  }

  if (totalRawBytes > MAX_INLINE_RAW_BYTES) {
    throw new Error(
      'Combined PDF size exceeds the 12 MB limit for Gemini inline requests. Switch to "This Page" mode or turn off "Check Answer PDF".',
    );
  }

  if (params.mode === 'full_pdf' && params.questionPdfBuffer) {
    mediaParts.push({
      inline_data: {
        mime_type: 'application/pdf',
        data: arrayBufferToBase64(params.questionPdfBuffer),
      },
    });
  }

  if (params.answerPdfBuffer) {
    mediaParts.push({
      inline_data: {
        mime_type: 'application/pdf',
        data: arrayBufferToBase64(params.answerPdfBuffer),
      },
    });
  }

  const basePrompt = buildSolvePrompt({
    questionNumber: params.questionNumber,
    mode: params.mode,
    pageNumber: params.pageNumber,
    hasAnswerSheet: Boolean(params.answerPdfBuffer),
    examContext: params.examContext,
  });

  const contents: { role: 'user' | 'model'; parts: GeminiPart[] }[] = [];

  if (params.history && params.history.length > 0) {
    const [firstTurn, ...restTurns] = params.history;
    contents.push({
      role: 'user',
      parts: [...mediaParts, { text: firstTurn.text || basePrompt }],
    });
    for (const turn of restTurns) {
      contents.push({
        role: turn.role,
        parts: [{ text: turn.text }],
      });
    }
  } else {
    contents.push({
      role: 'user',
      parts: [...mediaParts, { text: basePrompt }],
    });
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${params.model}:generateContent`;

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({ contents }),
      signal: params.signal,
    });
  } catch (err) {
    if (isAbortError(err)) {
      throw err;
    }
    throw new Error(
      'No internet connection or network error while contacting Gemini.',
    );
  }

  if (!response.ok) {
    let apiMsg = '';
    try {
      const errJson = (await response.json()) as {
        error?: { message?: string };
      };
      apiMsg = errJson.error?.message ?? '';
    } catch {
      // Ignore non-JSON error body
    }

    if (response.status === 401 || response.status === 403) {
      throw new Error(
        'Invalid Gemini API key. Please check or update your key in AI Settings.',
      );
    }
    if (response.status === 429) {
      throw new Error(
        'Rate limit or quota exceeded on your Gemini API key. Wait a moment and try again.',
      );
    }
    throw new Error(apiMsg || `Gemini request failed (HTTP ${response.status}).`);
  }

  const data = (await response.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };

  const text = (data.candidates?.[0]?.content?.parts ?? [])
    .map((p) => p.text ?? '')
    .join('\n')
    .trim();

  if (!text) {
    throw new Error(
      'Gemini returned an empty response. Try switching to "This Page" or rephrasing the question number.',
    );
  }

  return {
    answerText: text,
    model: params.model,
  };
}
