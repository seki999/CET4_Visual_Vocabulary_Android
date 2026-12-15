import {
  Capacitor,
  registerPlugin,
  type PluginListenerHandle,
} from "@capacitor/core";
import type { Settings } from "./store";

export interface PlaybackState {
  mode: "vocabulary" | "queue";
  sessionKey: string;
  status: "stopped" | "playing" | "paused";
  listId: string;
  index: number;
  wordId: string;
  itemId: string;
  wordIndex: number;
  stepIndex: number;
  charIndex: number;
  revision: number;
  error: string;
}

export interface Voice {
  id: string;
  language: string;
}

export interface NativeQueueItem {
  id: string;
  listId: string;
  wordId: string;
  wordIndex: number;
  stepIndex: number;
  title: string;
  subtitle: string;
  speechText: string;
  lang: string;
  speaker: "1" | "2";
  repeatCount: number;
  repeatPauseMs: number;
  pauseAfterMs: number;
  speak?: boolean;
  fallbackMs?: number;
}

export interface NativeQueueSettings {
  accent?: "en-US" | "en-GB";
  pitch?: number;
  speed?: number;
  wake?: boolean;
  speakers?: Record<"1" | "2", { voice: string; rate: number; volume: number }>;
}

interface NativeTTS {
  command(options: {
    action: string;
    fullscreen?: boolean;
    listId?: string;
    index?: number;
    wordId?: string;
    sessionKey?: string;
    loopMode?: string;
    queue?: NativeQueueItem[];
    settings?: Settings | NativeQueueSettings;
  }): Promise<void>;
  getState(): Promise<PlaybackState>;
  getVoices(): Promise<{ voices: Voice[] }>;
  requestNotifications(): Promise<void>;
  openTtsSettings(): Promise<void>;
  addListener(
    event: "state",
    callback: (state: PlaybackState) => void,
  ): Promise<PluginListenerHandle>;
}

export const native = registerPlugin<NativeTTS>("VocabularyTTS");
export const isAndroid = Capacitor.getPlatform() === "android";

export const stoppedState: PlaybackState = {
  mode: "vocabulary",
  sessionKey: "reader",
  status: "stopped",
  listId: "",
  index: 0,
  wordId: "",
  itemId: "",
  wordIndex: 0,
  stepIndex: 0,
  charIndex: -1,
  revision: 0,
  error: "",
};

let latestState: PlaybackState = stoppedState;
let latestRevision = -1;
let initialized = false;
const listeners = new Set<(state: PlaybackState) => void>();

function applySnapshot(incoming: PlaybackState) {
  if (incoming.revision < latestRevision) return;
  latestRevision = incoming.revision;
  latestState = {
    ...stoppedState,
    ...incoming,
  };
  for (const fn of [...listeners]) {
    fn(latestState);
  }
}

function ensureNativeBridge() {
  if (!isAndroid || initialized) return;
  initialized = true;
  void native.addListener("state", applySnapshot);
  const sync = () => {
    void native.getState().then(applySnapshot).catch(() => {});
  };
  sync();
  if (typeof window !== "undefined") {
    window.addEventListener("focus", sync);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) sync();
    });
  }
}

export function getNativeStateSnapshot(): PlaybackState {
  return latestState;
}

export function subscribeNativeState(
  listener: (state: PlaybackState) => void,
): () => void {
  ensureNativeBridge();
  listeners.add(listener);
  listener(latestState);
  if (isAndroid) {
    void native.getState().then(applySnapshot).catch(() => {});
  }
  return () => {
    listeners.delete(listener);
  };
}

export async function openAndroidTtsSettings(): Promise<void> {
  if (!isAndroid) return;
  await native.openTtsSettings();
}
