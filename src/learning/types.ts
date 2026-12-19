export const modes = [
  { id: "listening", title: "Listening Memory", zh: "声音记忆", icon: "◉" },
  { id: "speaking", title: "Speaking Practice", zh: "朗读记忆", icon: "◍" },
  { id: "roots", title: "Word Roots", zh: "词根词缀记忆", icon: "✳" },
  { id: "dialogue", title: "Dialogue Learning", zh: "对话记忆", icon: "◌" },
  { id: "scenarios", title: "Scenario Learning", zh: "多场景记忆", icon: "◇" },
  { id: "toeic", title: "Practice Quiz", zh: "综合实战", icon: "▤" },
] as const;

export type LearningMode = (typeof modes)[number]["id"];
export type PlayerState = "idle" | "playing" | "paused" | "completed" | "error";

export interface AudioItem {
  id: string;
  listId?: string;
  wordId?: string;
  wordIndex?: number;
  stepIndex?: number;
  title?: string;
  subtitle?: string;
  speaker: "1" | "2";
  language: "en-US" | "en-GB" | "zh-CN";
  contentType: string;
  displayText: string;
  speechText: string;
  repeatCount: number;
  pauseAfterMs: number;
  repeatPauseMs?: number;
  practice?: boolean;
  speak?: boolean;
  fallbackMs?: number;
}

export interface VoiceSettings {
  voice: string;
  rate: number;
  volume: number;
}

export interface PlaybackSettings {
  pitch?: number;
  speakers: Record<"1" | "2", VoiceSettings>;
  accent: "en-US" | "en-GB";
  repeat: number;
  gap: number;
  wordGap: number;
  loop: "none" | "word" | "list" | "multiList";
  loopListIds?: string[];
  shuffle: boolean;
  hiddenText: boolean;
  enabled: Record<string, boolean>;
  english: boolean;
  chinese: boolean;
  role: "all" | "1" | "2";
  filters: {
    ipa: boolean;
    brackets: boolean;
    symbols: boolean;
    exclude: string;
  };
}

export const playbackDefaults: PlaybackSettings = {
  speakers: {
    "1": { voice: "", rate: 0.8, volume: 1 },
    "2": { voice: "", rate: 1.2, volume: 1 },
  },
  accent: "en-US",
  repeat: 1,
  gap: 300,
  wordGap: 600,
  loop: "none",
  loopListIds: [],
  shuffle: false,
  hiddenText: false,
  enabled: { partOfSpeech: false },
  english: true,
  chinese: true,
  role: "all",
  filters: { ipa: true, brackets: true, symbols: true, exclude: "" },
};

export interface BilingualLine {
  id: string;
  speaker: "1" | "2";
  en: string;
  zh: string;
  wordIds: string[];
  scene?: string;
}

export interface Question {
  id: string;
  part: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  prompt: string;
  transcript: BilingualLine[];
  passage: string;
  image?: string;
  options: string[];
  answer: number;
  translation: string;
  explanation: string;
  wordIds: string[];
  testedWordIds: string[];
  difficulty: "A2" | "B1" | "B2";
  application: string;
  reviewed: boolean;
}

export interface RootEntry {
  reviewed: boolean;
  wordId: string;
  parts: {
    text: string;
    kind: "prefix" | "root" | "suffix" | "whole";
    meaning: string;
  }[];
  etymology: string;
  mnemonic: string;
  relatives: string[];
  synonyms: string[];
  antonyms: string[];
  sources: { title: string; url: string }[];
}

export interface Dialogue {
  id: string;
  title: string;
  setting: string;
  characters: { speaker: "1" | "2"; name: string; role: string }[];
  lines: BilingualLine[];
}

export interface Scenario {
  id: string;
  title: string;
  kind: string;
  image?: string;
  imagePending?: boolean;
  lines: BilingualLine[];
  notes: { wordId: string; text: string }[];
  questions: {
    prompt: string;
    options: string[];
    answer: number;
    explanation: string;
  }[];
}

export interface LearningData {
  schemaVersion: 1;
  listId: string;
  reviewed: boolean;
  pendingParts?: number[];
  roots: RootEntry[];
  dialogues: Dialogue[];
  scenarios: Scenario[];
  toeic: Question[];
  notes: string[];
}
