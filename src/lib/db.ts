import type { StoredPdf, TestEntry } from '../types/test';

const DB_NAME = 'jee-tracker-db';
const DB_VERSION = 1;
const TESTS_STORE = 'tests';
const PDFS_STORE = 'pdfs';

interface StoredPdfRecord {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  data?: ArrayBuffer;
  blob?: Blob;
  createdAt: number;
}

export interface SavePdfFiles {
  questionPdf?: Blob & { name?: string };
  answerPdf?: Blob & { name?: string };
  removeQuestionPdf?: boolean;
  removeAnswerPdf?: boolean;
}

export function openJeeDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(TESTS_STORE)) {
        db.createObjectStore(TESTS_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(PDFS_STORE)) {
        db.createObjectStore(PDFS_STORE, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };

    request.onerror = () => reject(request.error);
  });
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('Transaction aborted'));
  });
}

async function withDb<T>(fn: (db: IDBDatabase) => Promise<T>): Promise<T> {
  const db = await openJeeDb();
  try {
    return await fn(db);
  } finally {
    db.close();
  }
}

export async function blobToArrayBuffer(blob: Blob): Promise<ArrayBuffer> {
  if (typeof blob.arrayBuffer === 'function') {
    return blob.arrayBuffer();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read blob'));
    reader.readAsArrayBuffer(blob);
  });
}

export async function listTests(): Promise<TestEntry[]> {
  return withDb(async (db) => {
    const tx = db.transaction(TESTS_STORE, 'readonly');
    const store = tx.objectStore(TESTS_STORE);
    const items = await requestToPromise<TestEntry[]>(store.getAll());
    await transactionDone(tx);
    return items;
  });
}

export async function getTest(id: string): Promise<TestEntry | undefined> {
  return withDb(async (db) => {
    const tx = db.transaction(TESTS_STORE, 'readonly');
    const item = await requestToPromise<TestEntry | undefined>(
      tx.objectStore(TESTS_STORE).get(id),
    );
    await transactionDone(tx);
    return item;
  });
}

export async function getPdf(id: string): Promise<StoredPdf | undefined> {
  return withDb(async (db) => {
    const tx = db.transaction(PDFS_STORE, 'readonly');
    const record = await requestToPromise<StoredPdfRecord | undefined>(
      tx.objectStore(PDFS_STORE).get(id),
    );
    await transactionDone(tx);
    if (!record) return undefined;

    const mimeType = record.mimeType || 'application/pdf';
    const blob = record.data
      ? new Blob([record.data], { type: mimeType })
      : record.blob ?? new Blob([], { type: mimeType });

    return {
      id: record.id,
      name: record.name,
      size: record.size,
      mimeType,
      blob,
      data: record.data,
      createdAt: record.createdAt,
    };
  });
}

async function buildStoredPdfRecord(
  file: Blob & { name?: string },
  fallbackName: string,
): Promise<StoredPdfRecord> {
  const data = await blobToArrayBuffer(file);
  return {
    id: crypto.randomUUID(),
    name: file.name || fallbackName,
    size: file.size || data.byteLength,
    mimeType: file.type || 'application/pdf',
    data,
    createdAt: Date.now(),
  };
}

export async function saveTestWithPdfs(
  entry: TestEntry,
  files: SavePdfFiles,
): Promise<TestEntry> {
  const existing = await getTest(entry.id);

  const pdfsToPut: StoredPdfRecord[] = [];
  const pdfIdsToDelete: string[] = [];

  let questionPdfId = entry.questionPdfId ?? existing?.questionPdfId;
  if (files.removeQuestionPdf) {
    if (questionPdfId) pdfIdsToDelete.push(questionPdfId);
    questionPdfId = undefined;
  }
  if (files.questionPdf) {
    if (questionPdfId) pdfIdsToDelete.push(questionPdfId);
    const stored = await buildStoredPdfRecord(files.questionPdf, 'question-paper.pdf');
    pdfsToPut.push(stored);
    questionPdfId = stored.id;
  }

  let answerPdfId = entry.answerPdfId ?? existing?.answerPdfId;
  if (files.removeAnswerPdf) {
    if (answerPdfId) pdfIdsToDelete.push(answerPdfId);
    answerPdfId = undefined;
  }
  if (files.answerPdf) {
    if (answerPdfId) pdfIdsToDelete.push(answerPdfId);
    const stored = await buildStoredPdfRecord(files.answerPdf, 'answer-sheet.pdf');
    pdfsToPut.push(stored);
    answerPdfId = stored.id;
  }

  const nextEntry: TestEntry = {
    ...entry,
    questionPdfId,
    answerPdfId,
  };

  return withDb(async (db) => {
    const tx = db.transaction([TESTS_STORE, PDFS_STORE], 'readwrite');
    const testsStore = tx.objectStore(TESTS_STORE);
    const pdfsStore = tx.objectStore(PDFS_STORE);

    for (const pdf of pdfsToPut) {
      pdfsStore.put(pdf);
    }
    for (const oldId of pdfIdsToDelete) {
      pdfsStore.delete(oldId);
    }
    testsStore.put(nextEntry);

    await transactionDone(tx);
    return nextEntry;
  });
}

export async function deleteTestWithPdfs(id: string): Promise<void> {
  const existing = await getTest(id);
  return withDb(async (db) => {
    const tx = db.transaction([TESTS_STORE, PDFS_STORE], 'readwrite');
    tx.objectStore(TESTS_STORE).delete(id);
    if (existing?.questionPdfId) {
      tx.objectStore(PDFS_STORE).delete(existing.questionPdfId);
    }
    if (existing?.answerPdfId) {
      tx.objectStore(PDFS_STORE).delete(existing.answerPdfId);
    }
    await transactionDone(tx);
  });
}

export async function putRestoredRecords(
  tests: TestEntry[],
  pdfs: StoredPdf[],
): Promise<void> {
  if (tests.length === 0 && pdfs.length === 0) return;

  const pdfRecords: StoredPdfRecord[] = await Promise.all(
    pdfs.map(async (pdf) => ({
      id: pdf.id,
      name: pdf.name,
      size: pdf.size,
      mimeType: pdf.mimeType,
      data: pdf.data ?? (await blobToArrayBuffer(pdf.blob)),
      createdAt: pdf.createdAt,
    })),
  );

  return withDb(async (db) => {
    const tx = db.transaction([TESTS_STORE, PDFS_STORE], 'readwrite');
    const testsStore = tx.objectStore(TESTS_STORE);
    const pdfsStore = tx.objectStore(PDFS_STORE);

    for (const pdf of pdfRecords) {
      pdfsStore.put(pdf);
    }
    for (const test of tests) {
      testsStore.put(test);
    }
    await transactionDone(tx);
  });
}
