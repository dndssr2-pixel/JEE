# JEE Test Tracker (WTM / CTA / Benchmark) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a phone-first, offline-capable JEE test tracker PWA with separate **WTM** (Mains) and **CTA** (Advanced) date-wise test logs, direct-from-phone Question & Answer PDF uploads/viewing, subject-wise & overall marks + AIR tracking, full ZIP backup/restore, and an isolated **Benchmark** view powered by Framer Motion and Remotion `@remotion/player`.

**Architecture:** A pure client-side React + TypeScript + Vite PWA styled for mobile (`max-w-[430px]` desktop frame, full-bleed `100dvh` on phones). Test metadata and binary PDF blobs persist offline in IndexedDB (`jee-tracker-db`), pure domain logic computes track-isolated raw-marks and lowest-AIR benchmarks, `pdfjs-dist` renders multi-page PDFs on canvas, `jszip` handles full backup/merge-restore, and `@remotion/player` + `framer-motion` deliver kinetic motion graphics.

**Architecture Diagram:**

```mermaid
graph TD
    subgraph "Mobile UI Shell (React + Framer Motion)"
        App[App.tsx] --> Shell[MobileShell + Bottom Nav]
        Shell --> WTM[TestFeed: WTM]
        Shell --> CTA[TestFeed: CTA]
        Shell --> BM[BenchmarkView]
        App --> Form[TestFormSheet]
        App --> PdfModal[PdfViewerModal]
        App --> Backup[BackupSheet]
    end

    subgraph "Motion Graphics"
        BM --> Player["@remotion/player"]
        Player --> Reel[BenchmarkReel.tsx]
        Form --> Burst[MilestoneBurst]
    end

    subgraph "Domain & Offline Storage"
        WTM & CTA & BM --> Calc[benchmarks.ts]
        App & Form & PdfModal --> DB["IndexedDB (db.ts: tests + pdfs)"]
        Backup --> Zip["backup.ts (JSZip)"]
        Zip --> DB
        PdfModal --> PdfJS["pdfjs-dist Canvas Renderer"]
    end
```

**Tech Stack:** React 19, TypeScript, Vite, Tailwind CSS v4, Framer Motion, Remotion (`remotion`, `@remotion/player`), `pdfjs-dist`, `jszip`, `lucide-react`, `vite-plugin-pwa`, Vitest + React Testing Library + `fake-indexeddb`.

**Spec:** [2026-12-10-jee-tracker-design.md](file:///C:/Users/Dev/Desktop/JEE/docs/superpowers/specs/2026-12-10-jee-tracker-design.md)

## Global Constraints

- Exam tracks are strictly named **WTM** (Mains) and **CTA** (Advanced), and the third section is **Benchmark**.
- WTM and CTA scores, PDFs, and Benchmarks are strictly isolated (`WTM` never leaks into `CTA` or vice versa).
- All data (test metadata + binary PDF blobs) must persist locally on the phone in `IndexedDB` (`jee-tracker-db`, v1) — never store PDFs in `localStorage`.
- Highest Total Score and Highest Subject Marks benchmarks rank strictly by **raw marks** (highest absolute number wins regardless of differing `maxMarks`; tie-breaker: most recent `examDate`).
- Best Overall AIR and Best Subject AIR benchmarks rank by **lowest positive integer** (tie-breaker: most recent `examDate`).
- Full ZIP backup exports `tests.json` + `pdfs/<id>.pdf` via `jszip`, and import **merges** into IndexedDB without wiping existing tests.
- In-app PDF viewing uses client-side canvas rendering (`pdfjs-dist`) with page navigation, zoom, and download fallback (no `<iframe src="blob:...">` multi-page reliance).
- Remotion compositions in `src/remotion/` must drive all animations via `useCurrentFrame()` and `interpolate()`/`Easing` with zero CSS transitions or Tailwind animation classes inside the composition tree.
- Mobile-first viewport: `100dvh`, safe-area padding, `44px+` touch targets, `inputMode="decimal"` for marks (allowing negatives) and `inputMode="numeric"` for AIRs.

## Review Focus

1. **Negative or zero JEE marks in Benchmark ranking:** Initializing benchmark highs to `0` would drop negative test scores (e.g., `-4`). Benchmarks must initialize comparisons cleanly so `-4` beats `-12` and even a negative-only track records its highest score and date. (Pinned in Task 1)
2. **Blank, zero, or negative AIR inputs:** Empty AIR inputs (`""`) or invalid values (`<= 0`) must normalize to `undefined` so they are never treated as a winning `#0` All India Rank. (Pinned in Task 1 & Task 4)
3. **Orphaned PDF blobs on edit/delete:** Replacing an existing Question/Answer PDF or deleting a test must remove the replaced/old blob from the `pdfs` object store to prevent phone storage bloat. (Pinned in Task 2)
4. **ZIP backup merge conflicts and missing PDF references:** Importing a backup `.zip` must skip/preserve already-existing test IDs rather than wiping device data, and gracefully strip dangling `questionPdfId`/`answerPdfId` pointers if a PDF file is absent in the archive. (Pinned in Task 2)
5. **Cross-track isolation & tied peak dates:** Saving a `300` in `WTM` must not alter `CTA` benchmarks; when two tests in the same track tie for a peak mark or best AIR, the test with the later `examDate` (and later `updatedAt` if same date) must win. (Pinned in Task 1 & Task 6)

---

### Task 1: Project Scaffold, Types & Benchmark Calculation Engine

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/index.css`
- Create: `src/types/test.ts`
- Create: `src/lib/benchmarks.ts`
- Test: `src/lib/benchmarks.test.ts`

**Interfaces:**
- Produces:
  - `src/types/test.ts`: `ExamType` (`'WTM' | 'CTA'`), `SubjectKey` (`'maths' | 'physics' | 'chemistry'`), `TestEntry`, `StoredPdf`, `MarkPeak`, `AirPeak`, `BenchmarkSummary`, `NewBenchmarkHits`
  - `src/lib/benchmarks.ts`: `DEFAULT_MAX_MARKS`, `CTA_MAX_PRESETS`, `normalizeAirInput(raw: string): number | undefined`, `computeBenchmarks(tests: TestEntry[], examType: ExamType): BenchmarkSummary`, `detectNewBenchmarks(priorTests: TestEntry[], savedTest: TestEntry): NewBenchmarkHits`, `formatExamDate(isoDate: string): string`

- [ ] **Step 1: Initialize Vite React-TS project, Git repo, and dependencies**

Run in `c:\Users\Dev\Desktop\JEE`:
```bash
git init
npm init -y
npm install react react-dom framer-motion remotion @remotion/player pdfjs-dist jszip lucide-react
npm install -D vite @vitejs/plugin-react typescript @types/react @types/react-dom tailwindcss @tailwindcss/vite vitest @testing-library/react @testing-library/jest-dom @testing-library/user-event jsdom fake-indexeddb vite-plugin-pwa
```
Create `tsconfig.json`, `vite.config.ts`, `index.html`, and `src/index.css` (Tailwind v4 `@import "tailwindcss";` + mobile `100dvh` safe-area utilities). Add `"test": "vitest run"` to `package.json`.

- [ ] **Step 2: Create `src/types/test.ts` with exact domain interfaces**

Define `ExamType`, `SubjectKey`, `TestEntry`, `StoredPdf`, `MarkPeak` (`{ value: number; maxMarks: number; percentage: number; examDate: string; testId: string; title?: string }`), `AirPeak` (`{ rank: number; examDate: string; testId: string; title?: string }`), `BenchmarkSummary` (`{ examType, testCount, highestTotal: MarkPeak | null, subjectMarks: Record<SubjectKey, MarkPeak | null>, bestOverallAir: AirPeak | null, subjectAirs: Record<SubjectKey, AirPeak | null> }`), and `NewBenchmarkHits` (`{ totalMark: boolean; subjects: Record<SubjectKey, boolean>; overallAir: boolean; subjectAirs: Record<SubjectKey, boolean>; anyHit: boolean }`).

- [ ] **Step 3: Write the failing unit tests in `src/lib/benchmarks.test.ts`**

Write tests covering:
- `computeBenchmarks_isolatesWTMAndCTA`: WTM tests do not appear in CTA summary and vice versa.
- `computeBenchmarks_ranksByRawMarksEvenWhenMaxMarksDiffer`: CTA `200 / 360` beats `150 / 180` for `highestTotal` and subject highs.
- `computeBenchmarks_handlesNegativeMarksProperly`: single test with `-4` total and `-2` maths records `-4` and `-2`; `-4` beats `-12`.
- `computeBenchmarks_tracksIndependentSubjectDates`: Maths peak from `2026-11-02`, Physics peak from `2026-11-16`, Total peak from `2026-11-09`.
- `computeBenchmarks_picksLowestPositiveAirAndIgnoresInvalid`: `#412` beats `#1200`; `0`, `-5`, `undefined` are ignored; `normalizeAirInput("0")` and `normalizeAirInput("")` return `undefined`.
- `computeBenchmarks_breaksTiesByMostRecentExamDate`: equal scores or AIRs on `2026-12-07` vs `2026-11-30` select `2026-12-07`.
- `detectNewBenchmarks_flagsOnlyBeatenMetrics`: flags `totalMark` or specific subject/AIR only when strictly beaten (and flags first valid entry).

- [ ] **Step 4: Run test to verify it fails**

Run: `npx vitest run src/lib/benchmarks.test.ts`
Expected: FAIL (`Cannot find module './benchmarks'`).

- [ ] **Step 5: Implement `src/lib/benchmarks.ts`**

Implement `DEFAULT_MAX_MARKS` (`WTM: { maths: 100, physics: 100, chemistry: 100 }`, `CTA: { maths: 60, physics: 60, chemistry: 60 }`), `CTA_MAX_PRESETS` (`[180, 300, 360]`), `normalizeAirInput`, `computeBenchmarks`, `detectNewBenchmarks`, and `formatExamDate`.

- [ ] **Step 6: Run tests and verify they pass**

Run: `npx vitest run src/lib/benchmarks.test.ts`
Expected: PASS (all benchmark tests passing).

- [ ] **Step 7: Commit**

```bash
git add package.json package-lock.json tsconfig.json vite.config.ts index.html src/index.css src/types/test.ts src/lib/benchmarks.ts src/lib/benchmarks.test.ts
git commit -m "feat: scaffold Vite PWA and implement WTM/CTA benchmark engine"
```

---

### Task 2: IndexedDB Storage & Full ZIP Backup / Merge-Restore

**Files:**
- Create: `src/lib/db.ts`
- Create: `src/lib/backup.ts`
- Test: `src/lib/storage.test.ts`

**Interfaces:**
- Consumes: `TestEntry`, `StoredPdf` from `src/types/test.ts`
- Produces:
  - `src/lib/db.ts`: `openJeeDb(): Promise<IDBDatabase>`, `listTests(): Promise<TestEntry[]>`, `getTest(id: string): Promise<TestEntry | undefined>`, `saveTestWithPdfs(entry: TestEntry, files: { questionPdf?: File | Blob & { name?: string }; answerPdf?: File | Blob & { name?: string }; removeQuestionPdf?: boolean; removeAnswerPdf?: boolean }): Promise<TestEntry>`, `deleteTestWithPdfs(id: string): Promise<void>`, `getPdf(id: string): Promise<StoredPdf | undefined>`
  - `src/lib/backup.ts`: `exportBackupZip(): Promise<Blob>`, `importBackupZip(file: Blob): Promise<{ addedTests: number; skippedTests: number; restoredPdfs: number }>`

- [ ] **Step 1: Write failing tests in `src/lib/storage.test.ts`**

Using `fake-indexeddb/auto` in test setup:
- `saveTestWithPdfs_storesTestAndBlobsAndDeletesReplacedPdf`: saving a test with Question & Answer PDFs stores blobs; editing and replacing Question PDF deletes old PDF blob from `pdfs` store.
- `deleteTestWithPdfs_removesTestAndBothPdfs`: deleting test removes test record and both associated PDFs.
- `exportAndImportBackupZip_mergesNewTestsWithoutWipingExisting`: exports ZIP containing `tests.json` and `pdfs/<id>.pdf`; imports into DB containing an existing test + matching duplicate ID; verifies existing tests remain untouched, new tests & PDF blobs are restored, and missing PDF blob in archive clears dangling ID safely without throwing.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/storage.test.ts`
Expected: FAIL (`Cannot find module './db'`).

- [ ] **Step 3: Implement `src/lib/db.ts` and `src/lib/backup.ts`**

- `db.ts`: Opens `jee-tracker-db` (version `1`) with object stores `tests` (`keyPath: 'id'`) and `pdfs` (`keyPath: 'id'`). Cleans up replaced or deleted PDF blobs cleanly.
- `backup.ts`: Uses `jszip` to bundle `tests.json` (versioned schema `{ version: 1, exportedAt, tests, pdfManifest }`) and `pdfs/<id>.pdf` binaries. On import, reads `tests.json`, checks existing test IDs in IndexedDB, skips existing IDs (preserving local device records), inserts only new tests whose referenced PDFs exist (or strips missing PDF IDs gracefully), and writes new PDF blobs.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/lib/storage.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/db.ts src/lib/backup.ts src/lib/storage.test.ts
git commit -m "feat: add IndexedDB test/PDF persistence and ZIP merge backup"
```

---

### Task 3: Phone-First Shell, Bottom Navigation & Date-Wise Test Feed (WTM & CTA)

**Files:**
- Create: `src/components/MobileShell.tsx`
- Create: `src/components/TestCard.tsx`
- Create: `src/components/TestFeed.tsx`
- Test: `src/components/TestFeed.test.tsx`

**Interfaces:**
- Consumes: `TestEntry`, `ExamType` (`src/types/test.ts`), `formatExamDate` (`src/lib/benchmarks.ts`)
- Produces:
  - `MobileShell`: `{ activeTab: 'WTM' | 'CTA' | 'BENCHMARK'; onTabChange; onAddClick; onBackupClick; counts: { WTM: number; CTA: number }; children }`
  - `TestCard`: `{ test: TestEntry; onEdit: (test: TestEntry) => void; onDelete: (id: string) => void; onViewPdf: (pdfId: string, label: string) => void }`
  - `TestFeed`: `{ examType: ExamType; tests: TestEntry[]; onAddClick: () => void; onEdit: (test: TestEntry) => void; onDelete: (id: string) => void; onViewPdf: (pdfId: string, label: string) => void }`

- [ ] **Step 1: Write failing component tests in `src/components/TestFeed.test.tsx`**

Test:
- `TestFeed_rendersOnlyMatchingExamTypeSortedNewestFirst`: passes mixed WTM & CTA tests out of date order; confirms only active track renders, sorted newest `examDate` first, with Total Score (`242 / 300`), Overall AIR (`#1,420`), subject marks & subject AIRs for Maths, Physics, Chemistry, and Question/Answer PDF buttons.
- `TestFeed_showsEmptyStateWhenNoTests`: shows track-specific empty state and `+ Add WTM Test` / `+ Add CTA Test` button.
- `TestCard_requiresDeleteConfirmation`: clicking Delete prompts confirmation before invoking `onDelete`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/components/TestFeed.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement `MobileShell.tsx`, `TestCard.tsx`, and `TestFeed.tsx`**

Design a crisp high-contrast dark athletic-academic phone theme (deep slate/obsidian canvas, distinct indigo/cyan accent for **WTM**, amber/violet accent for **CTA**, gold/emerald for **Benchmark**, color-coded subject pills for Maths, Physics, Chemistry). Use Framer Motion `layoutId="nav-pill"` on the 3-tab bottom bar (`WTM` | `CTA` | `Benchmark`), staggered `motion.div` list entrances, `44px+` touch targets, and `100dvh` mobile layout.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/components/TestFeed.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/MobileShell.tsx src/components/TestCard.tsx src/components/TestFeed.tsx src/components/TestFeed.test.tsx
git commit -m "feat: build mobile shell, navigation, and date-wise WTM/CTA feed"
```

---

### Task 4: Add / Edit Test Bottom-Sheet Drawer & Milestone Celebration

**Files:**
- Create: `src/components/TestFormSheet.tsx`
- Create: `src/components/MilestoneBurst.tsx`
- Test: `src/components/TestFormSheet.test.tsx`

**Interfaces:**
- Consumes: `TestEntry`, `ExamType`, `NewBenchmarkHits` (`src/types/test.ts`), `DEFAULT_MAX_MARKS`, `CTA_MAX_PRESETS`, `normalizeAirInput` (`src/lib/benchmarks.ts`)
- Produces:
  - `TestFormSheet`: `{ open: boolean; defaultExamType: ExamType; initialTest?: TestEntry | null; onClose: () => void; onSave: (payload: TestFormSubmitPayload) => Promise<void> }`
  - `MilestoneBurst`: `{ hits: NewBenchmarkHits | null; examType: ExamType; onDismiss: () => void }`

- [ ] **Step 1: Write failing tests in `src/components/TestFormSheet.test.tsx`**

Test:
- `TestFormSheet_computesLiveTotalIncludingNegatives`: typing Maths `-4`, Physics `72`, Chemistry `60` displays live total `128 / 300`.
- `TestFormSheet_switchesMaxMarksPresetsForCTA`: selecting `CTA` defaults max marks to `180` (`60` each) and preset buttons `180` / `300` / `360` update subject/total max marks.
- `TestFormSheet_submitsSubjectMarksSubjectAirOverallAirAndPdfs`: fills all 3 subject marks, all 3 subject AIRs, Overall AIR, uploads mocked Question & Answer `File` (`application/pdf`), submits, and verifies `onSave` payload.
- `TestFormSheet_normalizesBlankOrZeroAirToUndefined`: entering `0` or leaving blank passes `undefined` for AIR fields.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/components/TestFormSheet.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement `TestFormSheet.tsx` and `MilestoneBurst.tsx`**

- Slide-up Framer Motion bottom sheet (`max-h-[92dvh]`, sticky header + sticky Save button footer) with WTM/CTA segmented switcher, date input, optional test label, max-marks preset pills + custom edit, Maths/Physics/Chemistry side-by-side Mark (`inputMode="decimal"`) + Subject AIR (`inputMode="numeric"`) rows, live animated Total Score banner, Overall AIR field, and two direct-from-phone PDF upload drop/tap zones (`accept="application/pdf"`).
- `MilestoneBurst`: celebratory Framer Motion particle/badge banner listing beaten records (e.g. `"New WTM Peak Score!"`, `"New Best Physics AIR!"`).

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/components/TestFormSheet.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/TestFormSheet.tsx src/components/MilestoneBurst.tsx src/components/TestFormSheet.test.tsx
git commit -m "feat: add mobile test entry sheet with AIR inputs, PDF uploads, and milestone burst"
```

---

### Task 5: In-App Mobile Canvas PDF Viewer & Full ZIP Backup Sheet

**Files:**
- Create: `src/components/PdfViewerModal.tsx`
- Create: `src/components/BackupSheet.tsx`
- Test: `src/components/PdfViewerModal.test.tsx`

**Interfaces:**
- Consumes: `getPdf` (`src/lib/db.ts`), `exportBackupZip`, `importBackupZip` (`src/lib/backup.ts`)
- Produces:
  - `PdfViewerModal`: `{ pdfId: string | null; label: string; onClose: () => void }`
  - `BackupSheet`: `{ open: boolean; onClose: () => void; onRestored: () => Promise<void> }`

- [ ] **Step 1: Write failing tests in `src/components/PdfViewerModal.test.tsx`**

Mock `pdfjs-dist` (`getDocument`) and `getPdf`:
- `PdfViewerModal_rendersPageControlsAndDownloadFallback`: verifies page `1 / 3` renders, clicking Next advances to `2 / 3`, Zoom changes scale label, and Download link/button is present.
- `PdfViewerModal_handlesMissingOrCorruptPdfGracefully`: displays clear error state with Close button rather than crashing.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/components/PdfViewerModal.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement `PdfViewerModal.tsx` and `BackupSheet.tsx`**

- Configure `pdfjs-dist` worker cleanly for Vite (`new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString()`). Render selected page onto `<canvas>` scaled by `window.devicePixelRatio * zoom` for crisp mobile Retina text, with Previous/Next page buttons, zoom presets (`1x`, `1.25x`, `1.5x`, `2x`), and Download button creating an object URL (`URL.revokeObjectURL` on unmount).
- `BackupSheet`: Two clear phone cards — **Export Full Backup (.zip)** and **Import & Merge Backup (.zip)** showing exact added/skipped/PDF counts.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/components/PdfViewerModal.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/PdfViewerModal.tsx src/components/BackupSheet.tsx src/components/PdfViewerModal.test.tsx
git commit -m "feat: add canvas mobile PDF viewer and ZIP backup sheet"
```

---

### Task 6: Benchmark View & Remotion Motion-Graphics Highlight Reel

**Files:**
- Create: `src/remotion/BenchmarkReel.tsx`
- Create: `src/components/BenchmarkView.tsx`
- Test: `src/components/BenchmarkView.test.tsx`

**Interfaces:**
- Consumes: `BenchmarkSummary`, `ExamType` (`src/types/test.ts`), `formatExamDate` (`src/lib/benchmarks.ts`)
- Produces:
  - `BenchmarkReel`: Remotion composition props `{ summary: BenchmarkSummary }`
  - `BenchmarkView`: `{ wtmSummary: BenchmarkSummary; ctaSummary: BenchmarkSummary }`

- [ ] **Step 1: Write failing tests in `src/components/BenchmarkView.test.tsx`**

Mock `@remotion/player` (`Player`) cleanly in jsdom if needed so DOM assertions run reliably:
- `BenchmarkView_separatesWTMAndCTABenchmarks`: starts on `WTM` showing WTM highest score, subject highs with dates, and WTM AIR benchmarks; clicking `CTA` toggle switches to CTA benchmarks with zero WTM numbers shown.
- `BenchmarkView_displaysSeparateMarksAndAirSections`: renders both the **Highest Marks** section (Total + Maths, Physics, Chemistry) and the **Best All India Rank (AIR)** section (Overall AIR + Maths, Physics, Chemistry AIRs).
- `BenchmarkView_showsGracefulEmptyStateWhenNoAirRecorded`: when tests have marks but no AIRs, marks benchmarks appear and AIR card displays `"No AIR recorded yet"`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/components/BenchmarkView.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement `src/remotion/BenchmarkReel.tsx` and `src/components/BenchmarkView.tsx`**

- In `BenchmarkReel.tsx` (following `remotion-markup` best practices):
  - `120` frames at `30 fps` (`4s` loopable highlight reel, `compositionWidth={720}`, `compositionHeight={440}` so it fits cleanly above the cards on a mobile screen).
  - Sub-components isolate `useCurrentFrame()` and `useVideoConfig()` (`PeakScoreHero`, `SubjectBarsScene`, `AirBadgeShowcase`).
  - Uses `interpolate()` + `Easing.spring()` / `Easing.bezier()`, inline `scale` / `translate` / `opacity` styles (no CSS transitions or Tailwind `animate-*` inside the composition).
- In `BenchmarkView.tsx`:
  - Top animated `WTM (Mains)` / `CTA (Advanced)` toggle with Framer Motion `layoutId`.
  - Embedded `<Player component={BenchmarkReel} inputProps={{ summary }} durationInFrames={120} compositionWidth={720} compositionHeight={440} fps={30} loop autoPlay controls style={{ width: '100%', borderRadius: 20 }} />`.
  - **Highest Marks** card (Total + Maths/Physics/Chemistry with raw score, max marks, %, and date).
  - **Best All India Rank (AIR)** card (Overall AIR + Maths/Physics/Chemistry AIR with dates).

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/components/BenchmarkView.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/remotion/BenchmarkReel.tsx src/components/BenchmarkView.tsx src/components/BenchmarkView.test.tsx
git commit -m "feat: add isolated WTM/CTA Benchmark view with Remotion highlight reel"
```

---

### Task 7: App Integration, PWA Setup, Full Build & Mobile Browser Verification

**Files:**
- Modify: `src/App.tsx`, `src/main.tsx`, `vite.config.ts`, `index.html`
- Create: `public/icon.svg`

**Interfaces:**
- Consumes: All components and libs from Tasks 1–6.

- [ ] **Step 1: Wire `src/App.tsx` and PWA config**

- Load tests from IndexedDB on startup, compute `wtmSummary` and `ctaSummary` via `useMemo`, wire Add/Edit/Delete with `MilestoneBurst` trigger, `PdfViewerModal`, and `BackupSheet`.
- Configure `vite-plugin-pwa` in `vite.config.ts` with `manifest` (`name: "JEE Test Tracker"`, `short_name: "JEE Tracker"`, `display: "standalone"`, `theme_color: "#090d16"`, `background_color: "#090d16"`, `public/icon.svg` SVG/PNG icon).

- [ ] **Step 2: Run full test suite & TypeScript/production build**

Run:
```bash
npx vitest run
npx tsc --noEmit
npm run build
```
Expected: All tests pass, zero TypeScript errors, `dist/` builds cleanly.

- [ ] **Step 3: Live mobile browser verification (`390x844`)**

Start `npm run preview` (or `npm run dev`), open at mobile viewport (`390x844`) via browser subagent, and verify end-to-end:
- Add a WTM test with Maths/Physics/Chemistry marks, subject AIRs, Overall AIR, and generated sample Question & Answer PDFs; verify date card and total score.
- Open Question PDF in the canvas PDF viewer modal and confirm rendering & close.
- Switch to CTA and add a CTA test with `180` max marks.
- Open Benchmark tab, verify WTM & CTA toggle isolation, Highest Marks card, Best AIR card, and Remotion `<Player>` reel rendering without console errors.

- [ ] **Step 4: Commit**

```bash
git add public/icon.svg src/App.tsx src/main.tsx vite.config.ts index.html
git commit -m "feat: wire JEE Tracker app, PWA manifest, and verify production build"
```

---

## Self-Review Check
- **Spec coverage:** WTM & CTA separate tracks (Tasks 1, 3, 4, 6), date-wise separation (Task 3), subject-wise marks + total (Tasks 1, 3, 4), Overall & subject-wise AIR in entry & Benchmark (Tasks 1, 3, 4, 6), direct phone PDF upload & canvas viewer (Tasks 2, 4, 5), separate WTM & CTA Benchmarks with raw-marks ranking (Tasks 1, 6), full ZIP export/merge-restore (Tasks 2, 5), phone-first layout + PWA (Tasks 3, 7), Remotion `<Player>` + Framer Motion (Tasks 3, 4, 6).
- **Type consistency:** `ExamType`, `SubjectKey`, `TestEntry`, `BenchmarkSummary`, `NewBenchmarkHits`, `computeBenchmarks`, `detectNewBenchmarks`, `saveTestWithPdfs`, `deleteTestWithPdfs`, `getPdf` match identically across every task.
