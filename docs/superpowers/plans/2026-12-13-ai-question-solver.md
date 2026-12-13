# AI Question Solver for PDF Viewer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add an inline **AI Question Solver** inside `PdfViewerModal` powered by the user's own Gemini API key (`localStorage`), allowing the student to enter a question number from a Question Paper PDF and get a detailed step-by-step KaTeX-formatted JEE solution (with optional Answer Sheet cross-check and follow-ups).

**Architecture:** A pure client-side Gemini REST module (`src/lib/gemini.ts`) + `localStorage` settings helper (`src/lib/aiSettings.ts`) pairs with an animated collapsible `AiSolverDrawer` component mounted inside `PdfViewerModal.tsx`. `This Page` mode renders the active `pdfjs-dist` page to an offscreen JPEG (`~1.75x`), `Full PDF` mode sends the Question PDF bytes (`<= 12 MB` combined raw cap), and `TestCard`/`App` pass `relatedAnswerPdfId` and `examContext` when opening Question PDFs.

**Architecture Diagram:**

```mermaid
graph TD
    subgraph "PDF & AI UI (Mobile 390px)"
        App[App.tsx] -->|pdfId, relatedAnswerPdfId, examContext| Modal[PdfViewerModal.tsx]
        Modal -->|page snapshot / PDF blobs| Drawer[AiSolverDrawer.tsx]
        Drawer -->|Markdown + LaTeX| Katex["react-markdown + remark-math + rehype-katex"]
    end

    subgraph "Client AI & Storage"
        Drawer --> Settings["aiSettings.ts (localStorage key & model)"]
        Drawer --> Client["gemini.ts (REST + 12MB cap + error map)"]
        Modal --> DB["db.ts (IndexedDB PDFs)"]
        Client -->|HTTPS POST :generateContent| Gemini["Google Gemini API"]
    end
```

**Tech Stack:** React 19, TypeScript, Framer Motion, `pdfjs-dist`, `react-markdown`, `remark-math`, `rehype-katex`, `katex`, Google Gemini REST API (`gemini-2.5-flash` / `gemini-2.5-pro`), Vitest + React Testing Library.

**Spec:** [2026-12-13-ai-question-solver-design.md](file:///C:/Users/Dev/Desktop/JEE/docs/superpowers/specs/2026-12-13-ai-question-solver-design.md)

## Global Constraints

- Runs 100% client-side on static GitHub Pages (zero backend server).
- User's Gemini API key (`jee_tracker_gemini_api_key`) and model choice (`jee_tracker_gemini_model`) are stored only in `localStorage` and never committed to Git or included in `.zip` backups.
- Default model is `gemini-2.5-flash`; user can switch to `gemini-2.5-pro` in the AI drawer settings.
- Combined raw inline bytes per Gemini `:generateContent` request must not exceed **12 MB** (`12 * 1024 * 1024` bytes) so base64 (~33% expansion) + JSON stays safely below Gemini's 20 MB limit.
- Offline PDF canvas viewing in `PdfViewerModal` must remain completely functional with zero internet access.
- Math formulas (`$...$` and `$$...$$`) render via KaTeX with `overflow-x-auto` containers so wide equations never break `390px` mobile width.
- Workbox `globPatterns` in `vite.config.ts` must include `woff2,woff,ttf,css` so KaTeX stylesheets/fonts work offline.

## Review Focus

1. **API key whitespace or blank save:** Pasting a Gemini key with spaces/newlines or saving empty text must trim via `setGeminiApiKey` and reject blank values before calling Gemini. (Pinned in Task 1 & Task 2)
2. **Oversized combined PDF payload (`> 12 MB` raw):** Combining `Full PDF` + `Check Answer PDF` above `12 MB` raw must be blocked both in `gemini.ts` and in `AiSolverDrawer` UI with clear guidance toward `This Page` mode. (Pinned in Task 1 & Task 2)
3. **Stale in-flight Gemini responses on close/PDF switch:** Switching `pdfId` or closing `PdfViewerModal` while Gemini is loading must abort/ignore stale responses via `AbortController` / request ID guard. (Pinned in Task 2)
4. **Wide KaTeX display math on `390px` phones:** Long equations must scroll horizontally inside `.katex-display` / wrapper (`overflow-x-auto`) without overflowing `body` horizontally. (Pinned in Task 2 & Task 3)
5. **Offline AI call vs offline PDF viewing:** Trying to solve while offline (`fetch` network error / `!navigator.onLine`) must surface a clear offline message inside the AI drawer while leaving the PDF canvas unaffected. (Pinned in Task 1 & Task 2)

---

### Task 1: AI Dependencies, Settings (`localStorage`) & Gemini Multimodal Client

**Files:**
- Modify: `package.json`, `vite.config.ts`, `src/main.tsx`
- Create: `src/lib/aiSettings.ts`
- Create: `src/lib/gemini.ts`
- Test: `src/lib/gemini.test.ts`

**Interfaces:**
- Consumes: `ExamType` (`src/types/test.ts`), `blobToArrayBuffer` (`src/lib/db.ts`)
- Produces:
  - `src/lib/aiSettings.ts`: `GeminiModel` (`'gemini-2.5-flash' | 'gemini-2.5-pro'`), `getGeminiApiKey(): string`, `setGeminiApiKey(key: string): string`, `clearGeminiApiKey(): void`, `getGeminiModel(): GeminiModel`, `setGeminiModel(model: GeminiModel): void`
  - `src/lib/gemini.ts`: `MAX_INLINE_RAW_BYTES` (`12 * 1024 * 1024`), `AiTurn` (`{ role: 'user' | 'model'; text: string }`), `SolveQuestionParams`, `SolveQuestionResult` (`{ answerText: string; model: GeminiModel }`), `arrayBufferToBase64(buffer: ArrayBuffer): string`, `buildSolvePrompt(params: { questionNumber: string; mode: 'page' | 'full_pdf'; pageNumber?: number; hasAnswerSheet: boolean; examContext?: { examType: ExamType; title?: string } }): string`, `solveQuestionWithGemini(params: SolveQuestionParams): Promise<SolveQuestionResult>`

- [ ] **Step 1: Install `react-markdown`, `remark-math`, `rehype-katex`, `katex` and update `vite.config.ts` & `src/main.tsx`**

Run:
```bash
npm install react-markdown remark-math rehype-katex katex
```
Import `'katex/dist/katex.min.css'` in `src/main.tsx` (and add `.katex-display { overflow-x: auto; overflow-y: hidden; padding: 0.25rem 0; max-width: 100%; }` to `src/index.css`). Update `workbox.globPatterns` in `vite.config.ts` to `['**/*.{js,css,html,mjs,svg,png,ico,woff2,woff,ttf}']`.

- [ ] **Step 2: Write failing tests in `src/lib/gemini.test.ts`**

Test:
- `aiSettings_trimsAndPersistsKeyAndModelInLocalStorage`: `setGeminiApiKey('  AIza-test \n')` stores `'AIza-test'`; empty/whitespace clears/ignores; `getGeminiModel()` defaults to `'gemini-2.5-flash'` and persists `'gemini-2.5-pro'`.
- `gemini_rejectsCombinedPayloadsAbove12MB`: sending `Full PDF` (`8 MB`) + `Answer PDF` (`5 MB`) throws descriptive size error without calling `fetch`.
- `gemini_sendsCurrentPageImageAndOptionalAnswerPdfToEndpoint`: verifies URL includes selected model, `x-goog-api-key` header (or `?key=` — use `x-goog-api-key` header so key never hits URL query logs!), inline image `mime_type: 'image/jpeg'`, optional answer `mime_type: 'application/pdf'`, and returns extracted candidate text.
- `gemini_mapsInvalidKeyQuotaAndOfflineErrorsClearly`: `401/403` -> `"Invalid Gemini API key..."`, `429` -> `"Rate limit / quota exceeded..."`, network `TypeError` -> `"No internet connection..."`.
- `gemini_supportsFollowUpConversationHistory`: includes prior user/model turns alongside media context.

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run src/lib/gemini.test.ts`
Expected: FAIL (`Cannot find module './aiSettings'`).

- [ ] **Step 4: Implement `src/lib/aiSettings.ts` and `src/lib/gemini.ts`**

- `aiSettings.ts`: safe `localStorage` wrappers under keys `jee_tracker_gemini_api_key` and `jee_tracker_gemini_model`.
- `gemini.ts`: builds JEE-focused prompt instructing Gemini to locate the exact question number, admit clearly if that question isn't on the active page (suggesting **Full PDF** or flipping pages), and provide **Concept & Formula**, **Step-by-Step Solution** in Markdown + LaTeX (`$...$`/`$$...$$`), and **Final Answer** (verified against Answer Sheet PDF if attached). Uses `x-goog-api-key` header on `POST https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent` with `AbortSignal`.

- [ ] **Step 5: Run tests to verify they pass**

Run: `npx vitest run src/lib/gemini.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json vite.config.ts src/main.tsx src/index.css src/lib/aiSettings.ts src/lib/gemini.ts src/lib/gemini.test.ts
git commit -m "feat: add Gemini API client and local key/model settings"
```

---

### Task 2: `AiSolverDrawer` UI Component with KaTeX Math Rendering

**Files:**
- Create: `src/components/AiSolverDrawer.tsx`
- Test: `src/components/AiSolverDrawer.test.tsx`

**Interfaces:**
- Consumes: `aiSettings.ts`, `gemini.ts`, `ExamType` (`src/types/test.ts`), `getPdf`, `blobToArrayBuffer` (`src/lib/db.ts`)
- Produces:
  - `AiSolverDrawer`: `{ open: boolean; pdfId: string; currentPage: number; captureCurrentPageJpeg: () => Promise<string>; questionPdfSize?: number; relatedAnswerPdfId?: string; relatedAnswerPdfSize?: number; examContext?: { examType: ExamType; title?: string }; onClose: () => void }`

- [ ] **Step 1: Write failing tests in `src/components/AiSolverDrawer.test.tsx`**

Mock `../lib/gemini`, `../lib/db`, and `localStorage`:
- `AiSolverDrawer_onboardsApiKeyAndSolvesQuestionNumber`: opens without a saved key -> shows API key input -> saves trimmed key -> enters `14` -> clicks `Solve` -> calls `solveQuestionWithGemini` with `questionNumber: '14'` and renders solution + Copy button.
- `AiSolverDrawer_disablesFullPdfWhenQuestionOrCombinedExceeds12MB`: when `questionPdfSize` is `13 MB`, `Full PDF` button is disabled with clear size guidance (`This Page` stays active); when `questionPdfSize` is `8 MB` and `relatedAnswerPdfSize` is `5 MB`, turning on `Check Answer PDF` disables `Full PDF` (or blocks invalid combo) cleanly.
- `AiSolverDrawer_supportsFollowUpAndCachesSameQuestion`: after solving `14`, entering `"Explain step 2"` sends follow-up turn; closing/re-solving `14` in same mode hits in-memory cache without re-fetching.
- `AiSolverDrawer_ignoresStaleResponseAfterPdfSwitch`: changing `pdfId` while request is pending discards old solution.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/components/AiSolverDrawer.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement `src/components/AiSolverDrawer.tsx`**

Implement collapsible mobile drawer with:
- Key setup view (`https://aistudio.google.com/apikey`, password input + show/hide eye toggle + Save).
- Header with title `AI Question Solver`, active model badge (`Flash` / `Pro`), Settings toggle (model selector + Change/Clear Key), and Close button.
- Input row (`Enter Q no. (e.g. 14 or Q14)`) + `Solve` button (`44px+`).
- Mode chips: `This Page (p.N)` | `Full PDF` + optional `Check Answer PDF`.
- Markdown + KaTeX (`ReactMarkdown` + `remarkMath` + `rehypeKatex`) response area + Copy button + Follow-up chat bar.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/components/AiSolverDrawer.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/AiSolverDrawer.tsx src/components/AiSolverDrawer.test.tsx
git commit -m "feat: add mobile AiSolverDrawer with KaTeX math rendering"
```

---

### Task 3: Integrate AI Solver into `PdfViewerModal`, `TestCard`, `TestFeed`, & `App` + Full Verification

**Files:**
- Modify: `src/components/PdfViewerModal.tsx`, `src/components/TestCard.tsx`, `src/components/TestFeed.tsx`, `src/App.tsx`
- Modify: `src/components/PdfViewerModal.test.tsx`, `src/components/TestFeed.test.tsx`

**Interfaces:**
- Consumes: `AiSolverDrawer` (`src/components/AiSolverDrawer.tsx`)
- Produces:
  - Updated `PdfViewerModalProps`: adds optional `relatedAnswerPdfId?: string` and `examContext?: { examType: ExamType; title?: string }`
  - Updated `onViewPdf` callback: `(pdfId: string, label: string, meta?: { relatedAnswerPdfId?: string; examContext?: { examType: ExamType; title?: string } }) => void`

- [ ] **Step 1: Update failing tests in `PdfViewerModal.test.tsx` and `TestFeed.test.tsx`**

- In `PdfViewerModal.test.tsx`: add `PdfViewerModal_togglesAiSolverDrawerFromHeader` checking the `AI Solve` button opens `AiSolverDrawer` inside the viewer while keeping the PDF canvas intact.
- In `TestFeed.test.tsx`: assert `onViewPdf` for `Question PDF` receives `{ relatedAnswerPdfId: 'a-pdf-1', examContext: { examType: 'WTM', title: 'Newer WTM' } }`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/components/PdfViewerModal.test.tsx src/components/TestFeed.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Wire `PdfViewerModal.tsx`, `TestCard.tsx`, `TestFeed.tsx`, and `App.tsx`**

- In `PdfViewerModal.tsx`: store `questionPdfSize` and `relatedAnswerPdfSize` (`getPdf`), implement `captureCurrentPageJpeg` using an offscreen `<canvas>` rendered at `1.75x` scale (`canvas.toDataURL('image/jpeg', 0.88)`), add `AI Solve` button in the header, and mount `<AiSolverDrawer />`.
- In `TestCard.tsx`, `TestFeed.tsx`, and `App.tsx`: pass `relatedAnswerPdfId` and `examContext` when opening a Question Paper PDF.

- [ ] **Step 4: Run full test suite, typecheck, and build**

Run:
```bash
npm test; if ($LASTEXITCODE -eq 0) { npx tsc --noEmit }; if ($LASTEXITCODE -eq 0) { npm run build }
```
Expected: All tests pass, zero TypeScript errors, `dist/` builds cleanly with KaTeX CSS/fonts precached in `dist/sw.js`.

- [ ] **Step 5: Live mobile (`390x844`) browser verification**

Start `vite preview`, open at `390x844` via `browser` subagent, add a test with Question PDF, open the PDF viewer, click `AI Solve`, enter a mock/test key and confirm the AI Question Solver UI (`This Page` / `Full PDF`, Q no. input, no horizontal overflow at `390px`, zero console errors), then clean up and commit.

- [ ] **Step 6: Commit**

```bash
git add src/components/PdfViewerModal.tsx src/components/PdfViewerModal.test.tsx src/components/TestCard.tsx src/components/TestFeed.tsx src/components/TestFeed.test.tsx src/App.tsx
git commit -m "feat: integrate AI Question Solver into PDF viewer and test cards"
```

---

## Self-Review Check
- **Spec coverage:** Question number input inside Question Paper PDF viewer (Tasks 2, 3), direct Gemini API with `localStorage` key & Flash/Pro toggle (Task 1, 2), `This Page` JPEG + `Full PDF` bytes + `12 MB` combined raw cap (Tasks 1, 2, 3), optional `Check Answer PDF` cross-check (Tasks 1, 2, 3), KaTeX math rendering & follow-ups (Task 2), offline safety & PWA precaching (Task 1, 3).
- **Type consistency:** `GeminiModel`, `SolveQuestionParams`, `SolveQuestionResult`, `AiSolverDrawer`, `PdfViewerModalProps` match identically across all tasks.
