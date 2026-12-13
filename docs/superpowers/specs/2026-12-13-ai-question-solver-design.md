# AI Question Solver for PDF Viewer — Design Document

**Date:** 2026-12-13  
**Status:** Ready for Approval  
**Target:** Existing Phone-First JEE Test Tracker PWA (`PdfViewerModal` + Gemini API)

---

## 1. Intent & Why

When reviewing a Question Paper PDF inside the app on a phone, the student wants an integrated **AI Assistant** where they simply type a **question number** (e.g., `14`, `Q14`, or `Section II Q3`) and receive a **detailed step-by-step JEE solution** without leaving the app, taking screenshots, or re-typing physics/chemistry/maths formulas into another tool.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- Add an **AI Solve** assistant directly inside `PdfViewerModal` so the user can view the PDF page and read the solution side-by-side/stacked on a `390px` phone screen.
- Support multimodal reading of JEE diagrams, circuits, graphs, chemical structures, and equations directly from the uploaded PDF via Google's **Gemini API**.
- Offer two PDF context modes:
  - **Current Page** *(default, fast)*: captures the active rendered PDF page image so solving is quick on mobile data.
  - **Full Question PDF** *(toggle)*: sends the full Question PDF bytes when combined raw request size is `<= 12 MB` so the AI can locate a question number across all pages.
- Optionally cross-check against the test's **Answer Sheet PDF** (`answerPdfId`) when one is attached to the same `TestEntry` (toggleable when available).
- Render mathematical formulas cleanly (`$...$` / `$$...$$`) using KaTeX (`katex` / `remark-math` + `rehype-katex`), and support one-tap follow-up questions (e.g. `"Explain step 2 simpler"`) on the active question.
- Work 100% on static **GitHub Pages** hosting with zero backend server.

### Non-Goals
- Server-side proxy, user accounts, or centralized API key billing.
- Batch-solving an entire 75-question paper in one click.
- Persisting chat histories permanently inside IndexedDB or `.zip` backups.

### Anti-Goals
- Never store or export the user's Gemini API key inside `.zip` backups or git commits.
- Relying on plain text extraction (`page.getTextContent()`) alone, which breaks on scanned PDFs and loses diagrams/math layout.
- Blocking offline PDF viewing when the device has no internet connection.

---

## 3. Constraints

- **Hosting:** Static GitHub Pages PWA — Gemini API calls must go directly from the browser to `https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent`.
- **Payload Size (Builder's Call):** Gemini's `:generateContent` inline request ceiling is 20 MB *after* ~33% base64 expansion. Therefore, total combined raw binary bytes per request (`Question PDF` when in `Full PDF` mode + `Answer PDF` when `Check Answer PDF` is enabled) is capped at **12 MB raw** (~16 MB base64 + JSON overhead, safely below 20 MB). If the Question PDF alone is > 12 MB, `Full PDF` mode is disabled with a prompt to use `This Page` mode; if `Full PDF` + `Answer PDF` together exceed 12 MB, the UI disables combining both in one request and guides the user to use `This Page` + `Check Answer PDF` (or `Full PDF` without Answer PDF).
- **Mobile Viewport:** Must fit cleanly on a `390x844` phone screen without hiding the top PDF controls or causing horizontal overflow.

---

## 4. Approaches Considered

1. **Direct Client-Side Gemini API (BYOK in `localStorage`)** *(Chosen)*
   - **How it works:** User pastes their own Gemini API key once in an inline setup prompt (saved only in `localStorage`). Calls Gemini `gemini-2.5-flash` (default) or `gemini-2.5-pro` directly from the browser with the rendered page image or full PDF bytes.
   - **Tradeoffs:** Zero server setup, works immediately on GitHub Pages, reads diagrams/equations natively. Requires the user to supply their own key on their phone.
2. **OpenAI / OpenRouter Client-Side BYOK**
   - **Tradeoffs:** Similar browser-key model, but standard chat completions lack Gemini's native direct PDF binary support and free tier for students. Rejected.
3. **Separate Serverless Proxy (Cloudflare Worker / Vercel)**
   - **Tradeoffs:** Hides the API key from the browser, but requires deploying and maintaining external backend infrastructure outside GitHub Pages. Rejected by user.

---

## 5. Product & UX Design

### 5.1 Opening AI Solve from a Question Paper (or any PDF)
- `App.tsx` passes the full context to `PdfViewerModal`:
  - `pdfId: string | null`
  - `label: string`
  - `relatedAnswerPdfId?: string` (when opening a test's Question Paper PDF and that test also has an `answerPdfId`)
  - `examContext?: { examType: 'WTM' | 'CTA'; title?: string }`
- Inside `PdfViewerModal`'s top bar, add an **`AI Solve`** button (sparkle icon).
- Tapping **`AI Solve`** toggles an animated Framer Motion bottom panel (`height ~48dvh`, expandable/collapsible) anchored above the page/zoom bar so the user can still scroll/zoom the PDF page above while reading the solution below.

### 5.2 First-Time API Key Setup & Settings
- Reads `geminiApiKey` and `geminiModel` (`'gemini-2.5-flash' | 'gemini-2.5-pro'`, default `'gemini-2.5-flash'`) from `localStorage`.
- If no key is saved, the AI Solve panel shows a clean setup card:
  - Link to Google AI Studio (`https://aistudio.google.com/apikey`) to get a free key.
  - Password-masked API key input + Show/Hide toggle + **Save Key** button.
  - Note explaining the key stays only in this phone's browser (`localStorage`).
- Once saved, a compact gear icon in the AI panel header lets the user switch between `Gemini 2.5 Flash` (Fast) and `Gemini 2.5 Pro` (Deep Reasoning) or change/clear their key.

### 5.3 Question Lookup & Solution Flow
- **Input Row:**
  - Text input (`placeholder="Enter Q no. (e.g. 14 or Q14)"`) + **`Solve`** submit button (44px touch target).
  - Compact option chips below input:
    - Context toggle: **`This Page`** *(default)* | **`Full PDF`** (disabled with clear note if Question PDF > 12 MB, or if combining with Answer PDF would exceed 12 MB raw).
    - Optional chip **`Check Answer PDF`** (shown only when `relatedAnswerPdfId` is present; if `This Page` is active, allows Answer PDF up to 11 MB raw; if combined with `Full PDF`, enforces 12 MB combined raw cap).
- **Prompt & Output:**
  - Sends structured instructions asking Gemini to locate the exact requested question number, state if the question isn't visible on the selected page (suggesting **Full PDF** mode or turning the page), and otherwise return:
    1. **Concept & Formula**
    2. **Step-by-Step Solution** (with `$...$` / `$$...$$` LaTeX math)
    3. **Final Answer** (plus verification against Answer Sheet PDF if enabled)
  - Solution area renders Markdown + KaTeX math cleanly with horizontal-scroll safety for wide equations (`overflow-x-auto` on display math blocks).
  - Includes a **Copy** button, **Follow-up** input (`"Ask follow-up on Q14..."`) preserving conversation turns for that question in memory, and clear error banners (offline, invalid/expired API key, rate limit/quota).
- **Session Cache:** Caches solved results in memory by `${pdfId}:${mode}:${normalizedQuestion}` while the modal stays open (and across modal reopens during the session) to avoid redundant API calls.

---

## 6. Architecture & Files

- `src/lib/gemini.ts`: Pure Gemini REST client (`solveQuestionFromPdf`, `validateGeminiKeyFormat`, base64 conversion helpers, structured prompt builder, clean error mapping for 400/401/403/429/network offline).
- `src/lib/aiSettings.ts`: `localStorage` helpers (`getGeminiApiKey`, `setGeminiApiKey`, `clearGeminiApiKey`, `getGeminiModel`, `setGeminiModel`).
- `src/components/AiSolverDrawer.tsx`: Mobile drawer UI inside `PdfViewerModal` (API key setup, question number input, page/full-PDF & answer-check toggles, KaTeX solution renderer, follow-up input).
- `src/components/PdfViewerModal.tsx`: Passes current page canvas snapshot (`renderPageDataUrl`) or raw PDF blob (`getPdf`), `relatedAnswerPdfId`, and hosts `AiSolverDrawer`.
- `src/App.tsx` & `src/components/TestCard.tsx`: Passes `relatedAnswerPdfId` & `examContext` when opening a Question Paper PDF.

---

## 7. What's Left to the Builder

- Exact Markdown + KaTeX rendering library choice (`react-markdown` + `remark-math` + `rehype-katex` + `katex/dist/katex.min.css`, making sure `katex` fonts/CSS work in Vite + PWA `globPatterns`).
- Exact canvas capture scale/quality for Current Page mode (e.g., rendering the active `PDFPageProxy` to an offscreen canvas at ~1.75x scale JPEG `0.88` so even if the user hasn't zoomed in, Gemini still gets crisp readable equations without sending a huge PNG).
- Unit & component tests mocking `fetch` and `pdfjs-dist` covering key storage, prompt/multimodal payload building, error handling (invalid key / offline / question not on page), and `AiSolverDrawer` rendering.
