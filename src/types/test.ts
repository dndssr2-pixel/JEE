export type ExamType = 'WTM' | 'CTA';

export type SubjectKey = 'maths' | 'physics' | 'chemistry';

export interface SubjectValues {
  maths: number;
  physics: number;
  chemistry: number;
}

export interface AirValues {
  overall?: number;
  maths?: number;
  physics?: number;
  chemistry?: number;
}

export interface TestEntry {
  id: string;
  examType: ExamType;
  examDate: string; // YYYY-MM-DD
  title?: string;
  marks: SubjectValues;
  maxMarks: SubjectValues;
  totalMarks: number;
  totalMaxMarks: number;
  air: AirValues;
  questionPdfId?: string;
  answerPdfId?: string;
  createdAt: number;
  updatedAt: number;
}

export interface StoredPdf {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  blob: Blob;
  data?: ArrayBuffer;
  createdAt: number;
}

export interface MarkPeak {
  value: number;
  maxMarks: number;
  percentage: number;
  examDate: string;
  testId: string;
  title?: string;
}

export interface AirPeak {
  rank: number;
  examDate: string;
  testId: string;
  title?: string;
}

export interface BenchmarkSummary {
  examType: ExamType;
  testCount: number;
  highestTotal: MarkPeak | null;
  subjectMarks: Record<SubjectKey, MarkPeak | null>;
  bestOverallAir: AirPeak | null;
  subjectAirs: Record<SubjectKey, AirPeak | null>;
}

export interface NewBenchmarkHits {
  totalMark: boolean;
  subjects: Record<SubjectKey, boolean>;
  overallAir: boolean;
  subjectAirs: Record<SubjectKey, boolean>;
  anyHit: boolean;
}
