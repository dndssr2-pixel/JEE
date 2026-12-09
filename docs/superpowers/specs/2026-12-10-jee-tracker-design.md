# JEE Test Tracker (WTM / CTA / Benchmark) — Design Document

**Date:** 2026-12-10  
**Status:** Ready for Approval  
**Target Platform:** Phone-First Offline Web App / PWA (React + TypeScript + Vite)

---

## 1. Intent & Why

The user wants a personal, phone-first JEE preparation tracker for weekly Monday tests and Advanced tests. Instead of juggling spreadsheets and scattered PDF files on a phone, the app keeps **scores, All India Ranks (AIR), Question Paper PDFs, and Answer Sheet PDFs** organized date-wise in one fast, offline-capable mobile app, with a dedicated **Benchmark** section that automatically surfaces personal-best marks and ranks with motion-graphics polish.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- Separate test tracking into two distinct exam tracks:
  - **WTM** (JEE Mains)
  - **CTA** (JEE Advanced)
- Separate **Benchmark** views for **WTM** and **CTA**, automatically computed from recorded tests.
- Date-wise test cards showing Maths, Physics, Chemistry marks, auto-computed Total Score, subject-wise AIRs, overall AIR, and direct Question/Answer PDF viewing.
- Direct-from-phone PDF upload and reliable mobile viewing (working offline via `IndexedDB` and rendering cleanly on Android & iOS mobile browsers without iframe page-1 limitations).
- Rich motion graphics across the app using the environment's **Remotion** motion-graphics stack (`@remotion/player` + `remotion` kinetic Benchmark Motion Reel) paired with **Framer Motion** spring UI transitions and animated score/rank counters.
- Phone-first ergonomics (`100dvh` mobile layout, thumb-friendly bottom navigation, bottom-sheet forms, mobile numeric keyboards, PWA home-screen installability).

### Non-Goals
- Cloud sync, user authentication, multi-user leaderboards, or server-side storage.
- Automatic OCR/PDF parsing of marks from uploaded PDFs (marks and AIRs are entered manually alongside the PDFs).
- Rendering/exporting MP4 video files via server/CLI (Remotion runs interactively in-browser via `@remotion/player`).

### Anti-Goals
- Storing PDFs in `localStorage` (which breaks around ~5 MB).
- Desktop-first multi-column dashboards that feel cramped or awkward on a 375px–430px phone screen.
- Mixing WTM and CTA scores or benchmarks together.

---

## 3. Constraints

- **Timeline:** Must be cleanly architected and fast to build and verify.
- **Offline & Phone Storage:** All data (test metadata + binary PDF blobs) must persist locally on the user's phone via `IndexedDB`.
- **Browser Compatibility:** Mobile Safari and Chrome handle `<iframe src="blob:...">` poorly for multi-page PDFs, so in-app PDF viewing must use client-side PDF rendering (`pdfjs-dist`) with page navigation + a native download/open fallback.
- **Tech Stack Available:** Node `v24.20.0`, npm `11.19.0`, empty workspace `c:\Users\Dev\Desktop\JEE`.

---

## 4. Approaches Considered

1. **Phone-First Offline Web App / PWA (React + Vite + Framer Motion + Remotion Player + IndexedDB)** *(Chosen)*
   - **How it works:** Pure client-side React PWA served over HTTP/HTTPS or installed to the phone's home screen. Scores, AIRs, and PDFs live in `IndexedDB`. Includes full ZIP (`tests.json` + binary PDFs) export/merge-import backup for safety.
   - **Tradeoffs:** Zero backend setup, works anywhere offline on the phone, fastest to build reliably. Data lives on the device unless exported.
2. **Full-Stack Web App (React + Node/Express + SQLite)**
   - **Tradeoffs:** Allows PC-to-phone syncing over Wi-Fi, but requires keeping a server running whenever adding/viewing tests on the phone. Rejected by user.
3. **Native Android App (Expo / React Native)**
   - **Tradeoffs:** Native `.apk`, but requires Android SDK/compilation overhead that slows iteration and testing. Rejected by user.

---

## 5. Product & UX Design (Decided Parts)

### 5.1 Navigation & Mobile Shell
- Phone-optimized layout (`100dvh`, safe-area padding, `max-w-[430px]` centered frame on desktop screens with full-bleed on phones).
- **Sticky Bottom Tab Bar** with animated `layoutId` spring indicator:
  1. **WTM** (Mains tests)
  2. **CTA** (Advanced tests)
  3. **Benchmark** (Separate WTM & CTA personal bests)
- Top app bar shows current section title, quick test count / backup action icon, and a prominent **`+ Add Test`** action (or floating action button) on WTM and CTA tabs.

### 5.2 WTM & CTA Test Lists (Date-Wise)
- Tests are separated strictly by `examType`: `'WTM' | 'CTA'`.
- Sorted chronologically by `examDate` descending (newest test at the top).
- Each date-wise card displays:
  - **Exam Date** (formatted cleanly, e.g., `Mon, 07 Dec 2026`, with optional label/note if entered)
  - **Final Total Score** (`Maths + Physics + Chemistry`, e.g., `242 / 300`) and **Overall AIR** badge (if entered, e.g., `AIR #1,420`)
  - **3 Subject Pills** (Maths, Physics, Chemistry) showing each subject's marks (e.g., `88 / 100`) and its **Subject AIR** (e.g., `AIR #910`)
  - **PDF Action Chips:**
    - `Question Paper PDF` (view in-app or indicator if not yet attached)
    - `Answer Sheet PDF` (view in-app or indicator if not yet attached)
  - **Edit / Delete** controls (with confirmation before deleting).
- Empty state when no tests exist yet for WTM or CTA, with a clear CTA button to log the first Monday test.

### 5.3 Add / Edit Test Flow (Bottom Sheet / Full-Height Mobile Drawer)
- Accessible from WTM or CTA (auto-preselects the active tab's exam type, with toggle if desired).
- Fields:
  - **Exam Date** (`date` input, defaults to today / most recent Monday)
  - **Optional Test Title / Label** (e.g., `"WTM-12 Full Syllabus"`, optional)
  - **Max Marks Preset / Custom:**
    - Defaults to `300` total (`100` each for Maths, Physics, Chemistry) for **WTM**
    - Defaults to `180` total (`60` each) for **CTA**, with quick presets (`180`, `300`, `360`) or custom per-subject/total max marks
  - **Subject-wise Marks + Subject AIR:**
    - **Maths:** Marks (`inputMode="decimal"`, allows negative JEE marks) + Maths AIR (optional positive integer, `inputMode="numeric"`)
    - **Physics:** Marks + Physics AIR (optional)
    - **Chemistry:** Marks + Chemistry AIR (optional)
  - **Live Computed Total Score** banner updating as you type + **Overall AIR** input (optional positive integer).
  - **PDF Uploads (Direct from Phone):**
    - **Question Paper PDF** (`<input type="file" accept="application/pdf">`) showing selected filename, file size, and replace/remove button.
    - **Answer Sheet PDF** (`<input type="file" accept="application/pdf">`) showing selected filename, file size, and replace/remove button.
- Saving a test that beats any prior Benchmark (highest total, highest subject mark, or lowest/best overall or subject AIR) triggers a celebratory new-benchmark toast/confetti-burst animation.

### 5.4 In-App Mobile PDF Viewer
- Tapping `Question Paper PDF` or `Answer Sheet PDF` opens a full-screen mobile PDF modal.
- Renders pages onto `<canvas>` using `pdfjs-dist` with Previous/Next page buttons, page counter (`Page 2 / 14`), pinch/button zoom (`1x`, `1.25x`, `1.5x`, `2x`), and a **Download / Open External** button.

### 5.5 Benchmark Section
- Top **Segmented Toggle**: **`WTM (Mains)`** | **`CTA (Advanced)`** — completely isolates benchmarks between Mains and Advanced.
- **Interactive Remotion Motion Reel (`@remotion/player`):**
  - Embeds a custom Remotion `<Player>` composition (`9:16` or `16:10` mobile card aspect ratio, auto-playing/looping with play/replay controls) built with Remotion's `useCurrentFrame`, `spring`, `interpolate`, kinetic typography, animated SVG rings, and subject score bars showcasing the active track's Peak Total Score, Best Subject Marks, and Best Overall & Subject AIRs.
- **Marks Benchmark Card:**
  - **Highest Total Score:** Ranked strictly by **raw marks** (highest absolute total score wins regardless of differing `maxMarks`, e.g., `200` beats `150`; tie-breaker: most recent `examDate`, builder's call). Displays raw score, max marks, percentage, and date achieved.
  - **Highest Subject Marks:** Ranked strictly by **raw marks** independently for **Maths**, **Physics**, and **Chemistry**, each showing the peak mark, its subject max marks, and the specific test date achieved (tie-breaker: most recent `examDate`, builder's call).
- **All India Rank (AIR) Benchmark Card:**
  - **Best Overall AIR** (lowest positive integer rank recorded across tests with an Overall AIR, plus test date; tie-breaker: most recent `examDate`, builder's call)
  - **Best Subject AIRs** for **Maths AIR**, **Physics AIR**, and **Chemistry AIR** (lowest rank number for each subject independently, plus test date)
  - Graceful empty state (`"No AIR recorded yet"`) when tests exist without rank entries.
- **Full ZIP Backup & Restore (in Header Settings / Benchmark Footer):**
  - **Export:** Bundles `tests.json` (all test records and metadata) + binary PDFs (`pdfs/<id>.pdf`) into a single downloadable `.zip` archive using `jszip` (avoiding single-JSON base64 memory spikes on mobile).
  - **Import:** Reads a `.zip` backup and **merges** into IndexedDB without wiping existing tests (matching test `id`s are skipped or updated safely; new tests and their PDF blobs are inserted into `tests` and `pdfs` stores).

---

## 6. Data Model & Persistence (`IndexedDB`)

Two object stores inside an IndexedDB database (`jee-tracker-db`, v1):

1. `tests` store (keyPath: `id`):
   ```ts
   interface TestEntry {
     id: string; // crypto.randomUUID()
     examType: 'WTM' | 'CTA';
     examDate: string; // YYYY-MM-DD
     title?: string;
     marks: {
       maths: number;
       physics: number;
       chemistry: number;
     };
     maxMarks: {
       maths: number;
       physics: number;
       chemistry: number;
     };
     totalMarks: number; // computed & stored for convenience
     totalMaxMarks: number;
     air: {
       overall?: number;
       maths?: number;
       physics?: number;
       chemistry?: number;
     };
     questionPdfId?: string;
     answerPdfId?: string;
     createdAt: number;
     updatedAt: number;
   }
   ```
2. `pdfs` store (keyPath: `id`):
   ```ts
   interface StoredPdf {
     id: string;
     name: string;
     size: number;
     mimeType: string;
     blob: Blob;
     createdAt: number;
   }
   ```
- Deleting a test also deletes its associated PDF blobs from `pdfs` (and replacing a PDF deletes the orphaned old blob).

---

## 7. Motion Graphics Architecture

- **Remotion (`remotion`, `@remotion/player`):**
  - A dedicated `src/remotion/BenchmarkReel.tsx` composition driven solely by `useCurrentFrame()` and `useVideoConfig()` (`spring()` and `interpolate()`), with zero CSS transitions inside the Remotion tree (per `remotion-markup` best practices).
  - Receives live props (`examType`, `bestTotal`, `subjectBests`, `bestAir`) so the motion-graphics highlight reel dynamically reflects the user's real JEE scores and AIRs.
- **Framer Motion (`framer-motion`):**
  - Animated segmented tab pills (`layoutId`).
  - Staggered spring card entrances (`WTM`, `CTA`, `Benchmark`).
  - Smooth bottom-sheet slide-up/down drawer for Add/Edit Test and PDF Viewer.
  - Animated numeric count-up for total scores, subject bars, and AIR badges.
  - Celebratory Benchmark milestone burst when a new record is saved.

---

## 8. What's Left to the Builder

- Visual color palette, typography pairing (e.g., sleek dark/OLED athletic-academic theme with crisp subject accents for Maths, Physics, Chemistry, and gold/emerald highlights for Benchmarks), and micro-copy.
- Exact `vite.config.ts` PWA manifest / service worker setup (`vite-plugin-pwa` or clean custom SW + manifest) and `pdfjs-dist` worker bundling for Vite.
- Unit tests for benchmark calculation logic (WTM/CTA isolation, negative marks handling, lowest-AIR-wins ranking, independent subject peak date attribution) and IndexedDB storage helpers, plus browser visual & interactive verification at mobile viewport (`390x844`).
