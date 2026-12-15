import { create } from "zustand";
import { persist } from "zustand/middleware";
import { fields, type Field } from "./types";

export interface Settings {
  mode: "both" | "text" | "image";
  font: number;
  ratio: number;
  visible: Field[];
  overlay: Field[];
  imageIpa: boolean;
  overlayPosition: "top" | "center" | "bottom";
  overlayColor: string;
  overlaySize: number;
  overlayBackground: number;
  reveal: boolean;
  order: Field[];
  enRate: number;
  zhRate: number;
  pitch: number;
  volume: number;
  enVoice: string;
  zhVoice: string;
  accent: "en-US" | "en-GB";
  repeat: number;
  fieldRepeat: number;
  gap: number;
  itemGap: number;
  loop: boolean;
  multiListLoop: boolean;
  loopListIds: string[];
  currentOnly: boolean;
  filterBrackets: boolean;
  filterIpa: boolean;
  autoScroll: boolean;
  scrollPosition: ScrollLogicalPosition;
  pauseFollow: boolean;
  wake: boolean;
  lowPower3d: boolean;
  fallback2d: boolean;
}

export const defaults: Settings = {
  mode: "both",
  font: 18,
  ratio: 55,
  visible: [
    "word",
    "meaning",
    "collocation.en",
    "collocation.zh",
    "example.en",
    "example.zh",
  ],
  overlay: [...fields],
  imageIpa: true,
  overlayPosition: "bottom",
  overlayColor: "#ffffff",
  overlaySize: 24,
  overlayBackground: 0.52,
  reveal: false,
  order: [...fields],
  enRate: 0.8,
  zhRate: 1.2,
  pitch: 1,
  volume: 1,
  enVoice: "",
  zhVoice: "",
  accent: "en-US",
  repeat: 1,
  fieldRepeat: 1,
  gap: 300,
  itemGap: 500,
  loop: false,
  multiListLoop: false,
  loopListIds: [],
  currentOnly: false,
  filterBrackets: true,
  filterIpa: true,
  autoScroll: true,
  scrollPosition: "center",
  pauseFollow: true,
  wake: true,
  lowPower3d: false,
  fallback2d: false,
};

export const STORE_STORAGE_KEY = "cet4-android-settings-v1";

export const useStore = create<{
  listId: string;
  positions: Record<string, number>;
  wordIds: Record<string, string>;
  settings: Settings;
  setList: (id: string) => void;
  setPosition: (id: string, n: number, wordId?: string) => void;
  set: (s: Partial<Settings>) => void;
}>()(
  persist(
    (set) => ({
      listId: "list01",
      positions: {},
      wordIds: {},
      settings: defaults,
      setList: (listId) => set({ listId }),
      setPosition: (id, n, wordId) =>
        set((s) => ({
          positions: { ...s.positions, [id]: n },
          wordIds:
            wordId !== undefined
              ? { ...s.wordIds, [id]: wordId }
              : s.wordIds,
        })),
      set: (settings) =>
        set((s) => ({ settings: { ...s.settings, ...settings } })),
    }),
    {
      name: STORE_STORAGE_KEY,
      version: 1,
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as Partial<typeof current>;
        return {
          ...current,
          ...saved,
          settings: { ...defaults, ...saved.settings },
          positions: saved.positions ?? {},
          wordIds: saved.wordIds ?? {},
        };
      },
    },
  ),
);
