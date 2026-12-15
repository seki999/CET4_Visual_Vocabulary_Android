import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { LearningMode, PlaybackSettings } from "./types";
import { modes, playbackDefaults } from "./types";

export interface PracticeRecord {
  id: string;
  wordId?: string;
  contextId?: string;
  level: string;
  reference: string;
  transcript: string;
  similarity: number;
  completeness: number;
  at: number;
}
export interface ExamRecord {
  id: string;
  listId: string;
  at: number;
  duration: number;
  questionIds: string[];
  answers: Record<string, number>;
  correct: number;
  total: number;
  wrongWordIds: string[];
  wrongQuestionIds: string[];
}
export interface WordProgress {
  mastery: Partial<Record<LearningMode, number>>;
  repetitions: number;
  interval: number;
  last: number;
  due: number;
  favorite: boolean;
}
export interface ProgressData {
  schemaVersion: 1;
  words: Record<string, WordProgress>;
  positions: Record<string, number>;
  practice: PracticeRecord[];
  exams: ExamRecord[];
}
const empty: ProgressData = {
  schemaVersion: 1,
  words: {},
  positions: {},
  practice: [],
  exams: [],
};
const intervals = [1, 3, 7, 14, 30, 60];
export function reviewResult(
  previous: WordProgress | undefined,
  mode: LearningMode,
  score: number,
  now = Date.now(),
): WordProgress {
  const interval =
    score >= 0.8
      ? Math.min((previous?.interval ?? -1) + 1, intervals.length - 1)
      : 0;
  return {
    mastery: { ...previous?.mastery, [mode]: Math.max(0, Math.min(1, score)) },
    repetitions: (previous?.repetitions ?? 0) + 1,
    interval,
    last: now,
    due: now + (score >= 0.8 ? intervals[interval] : 1) * 86400000,
    favorite: previous?.favorite ?? false,
  };
}
export const LEARNING_STORAGE_KEY = "cet4-android-learning-v1";

export const useLearningProgress = create<{
  data: ProgressData;
  settings: PlaybackSettings;
  theme: "light" | "dark";
  grade: (wordId: string, mode: LearningMode, score: number) => void;
  favorite: (wordId: string) => void;
  position: (key: string, value: number) => void;
  addPractice: (record: PracticeRecord) => void;
  addExam: (record: ExamRecord) => void;
  configure: (settings: PlaybackSettings) => void;
  setTheme: (theme: "light" | "dark") => void;
  restore: (data: ProgressData) => void;
}>()(
  persist(
    (set) => ({
      data: empty,
      settings: playbackDefaults,
      theme: "light",
      grade: (id, mode, score) =>
        set((state) => ({
          data: {
            ...state.data,
            words: {
              ...state.data.words,
              [id]: reviewResult(state.data.words[id], mode, score),
            },
          },
        })),
      favorite: (id) =>
        set((state) => {
          const previous = state.data.words[id] ?? {
            mastery: {},
            repetitions: 0,
            interval: 0,
            last: 0,
            due: 0,
            favorite: false,
          };
          return {
            data: {
              ...state.data,
              words: {
                ...state.data.words,
                [id]: { ...previous, favorite: !previous.favorite },
              },
            },
          };
        }),
      position: (key, value) =>
        set((state) => ({
          data: {
            ...state.data,
            positions: { ...state.data.positions, [key]: value },
          },
        })),
      addPractice: (record) =>
        set((state) => ({
          data: {
            ...state.data,
            practice: [...state.data.practice, record].slice(-2000),
          },
        })),
      addExam: (record) =>
        set((state) => ({
          data: {
            ...state.data,
            exams: [...state.data.exams, record].slice(-300),
          },
        })),
      configure: (settings) => set({ settings }),
      setTheme: (theme) => set({ theme }),
      restore: (data) => set({ data }),
    }),
    {
      name: LEARNING_STORAGE_KEY,
      version: 1,
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as Partial<typeof current>;
        return {
          ...current,
          ...saved,
          settings: {
            ...playbackDefaults,
            ...saved.settings,
            speakers: {
              "1": {
                ...playbackDefaults.speakers["1"],
                ...saved.settings?.speakers?.["1"],
              },
              "2": {
                ...playbackDefaults.speakers["2"],
                ...saved.settings?.speakers?.["2"],
              },
            },
            filters: {
              ...playbackDefaults.filters,
              ...saved.settings?.filters,
            },
          },
        };
      },
    },
  ),
);

export function parseLearningBackup(
  text: string,
  validIds: Set<string>,
): ProgressData {
  if (text.length > 10_000_000) throw Error("学习备份超过 10 MB。");
  const value = JSON.parse(text) as ProgressData;
  if (
    value.schemaVersion !== 1 ||
    !value.words ||
    !value.positions ||
    !Array.isArray(value.practice) ||
    !Array.isArray(value.exams)
  )
    throw Error("不是受支持的学习备份。");
  const words: ProgressData["words"] = {};
  for (const [id, row] of Object.entries(value.words)) {
    if (!validIds.has(id)) continue;
    if (
      !row ||
      !row.mastery ||
      !Number.isFinite(row.due) ||
      !Number.isFinite(row.last) ||
      !Number.isInteger(row.interval) ||
      row.interval < 0 ||
      row.interval >= intervals.length ||
      !Number.isInteger(row.repetitions) ||
      row.repetitions < 0
    )
      throw Error("单词进度数据无效。");
    for (const [mode, score] of Object.entries(row.mastery))
      if (
        !modes.some((item) => item.id === mode) ||
        typeof score !== "number" ||
        score < 0 ||
        score > 1
      )
        throw Error("掌握度无效。");
    words[id] = row;
  }
  const positions = Object.fromEntries(
    Object.entries(value.positions).filter(
      ([key, n]) =>
        /^list\d+:[a-z-]+$/.test(key) &&
        Number.isInteger(n) &&
        n >= 0 &&
        n < 100000,
    ),
  );
  const practice = value.practice.filter((row) =>
    row.wordId ? validIds.has(row.wordId) : typeof row.contextId === "string",
  );
  if (
    practice.some(
      (row) =>
        !row.id ||
        !Number.isFinite(row.at) ||
        typeof row.transcript !== "string" ||
        typeof row.reference !== "string" ||
        !Number.isFinite(row.similarity) ||
        row.similarity < 0 ||
        row.similarity > 1 ||
        !Number.isFinite(row.completeness) ||
        row.completeness < 0 ||
        row.completeness > 1,
    )
  )
    throw Error("跟读记录无效。");
  if (
    value.exams.some(
      (row) =>
        !row.id ||
        !/^list\d+$/.test(row.listId) ||
        !Number.isFinite(row.at) ||
        !Number.isFinite(row.duration) ||
        row.duration < 0 ||
        !Array.isArray(row.questionIds) ||
        !Array.isArray(row.wrongWordIds) ||
        !Array.isArray(row.wrongQuestionIds) ||
        !row.answers ||
        !Number.isInteger(row.correct) ||
        !Number.isInteger(row.total) ||
        row.correct < 0 ||
        row.correct > row.total,
    )
  )
    throw Error("考试记录无效。");
  return {
    schemaVersion: 1,
    words,
    positions,
    practice: practice.slice(-2000),
    exams: value.exams.slice(-300),
  };
}
