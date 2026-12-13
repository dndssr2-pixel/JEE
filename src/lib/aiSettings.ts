export type GeminiModel = 'gemini-3.5-flash-lite' | 'gemini-3.5-flash';

const API_KEY_STORAGE_KEY = 'jee_tracker_gemini_api_key';
const MODEL_STORAGE_KEY = 'jee_tracker_gemini_model';

export function getGeminiApiKey(): string {
  try {
    return localStorage.getItem(API_KEY_STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

export function setGeminiApiKey(rawKey: string): string {
  const trimmed = rawKey.trim();
  try {
    if (!trimmed) {
      localStorage.removeItem(API_KEY_STORAGE_KEY);
      return '';
    }
    localStorage.setItem(API_KEY_STORAGE_KEY, trimmed);
  } catch {
    // Ignore storage quota / privacy-mode errors
  }
  return trimmed;
}

export function clearGeminiApiKey(): void {
  try {
    localStorage.removeItem(API_KEY_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function getGeminiModel(): GeminiModel {
  try {
    const stored = localStorage.getItem(MODEL_STORAGE_KEY);
    if (stored === 'gemini-3.5-flash' || stored === 'gemini-3.5-flash-lite') {
      return stored;
    }
  } catch {
    // Ignore
  }
  return 'gemini-3.5-flash-lite';
}

export function setGeminiModel(model: GeminiModel): void {
  try {
    localStorage.setItem(MODEL_STORAGE_KEY, model);
  } catch {
    // Ignore
  }
}
