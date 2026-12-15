import { claimSpeech, canCancelSpeech, releaseSpeech } from "../speechChannel";
import type { AudioItem, PlaybackSettings, PlayerState } from "./types";

export function filterSpeech(
  text: string,
  filters: PlaybackSettings["filters"],
  contentType = "",
) {
  if (filters.ipa) {
    if (contentType.startsWith("ipa")) return "";
    text = text.replace(
      /(?:\b(?:UK|US)\s*)?\/([a-zA-Z\u00c0-\u02ffˈˌ.()\s]+)\//g,
      (whole, body: string) =>
        /[\u0250-\u02ffˈˌ]/.test(body) || /^(?:UK|US)\s/.test(whole)
          ? " "
          : whole,
    );
  }
  if (filters.brackets) {
    text = text.replace(
      /\([^()]*\)|（[^（）]*）|\[[^\]]*\]|【[^】]*】|\{[^}]*\}/g,
      " ",
    );
  }
  if (filters.symbols)
    text = text.replace(/[^\p{L}\p{N}\s.,!?，。！？、；;:'’\-]/gu, " ");
  for (const term of filters.exclude
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean)) {
    const escaped = term.replace(/[.*+?^\${}()|[\]\\]/g, "\\$&");
    text = text.replace(new RegExp(escaped, "gi"), " ");
  }
  return text.replace(/\s+/g, " ").trim();
}

export function prepareQueue(
  queue: AudioItem[],
  settings: PlaybackSettings,
): AudioItem[] {
  return queue
    .filter((item) => settings.enabled[item.contentType] !== false)
    .filter((item) =>
      item.language === "zh-CN" ? settings.chinese : settings.english,
    )
    .filter((item) => settings.role === "all" || item.speaker === settings.role)
    .map((item) => ({
      ...item,
      speechText: filterSpeech(
        item.speechText,
        settings.filters,
        item.contentType,
      ),
    }))
    .filter((item) => item.speechText.length > 0);
}

/** One cancellable queue for every learning mode. Ownership also excludes the legacy reader. */
export class QueuePlayer {
  state: PlayerState = "idle";
  index = 0;
  private token = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private deadline = 0;
  private remaining = 0;
  private continuation: (() => void) | undefined;
  private utterance: SpeechSynthesisUtterance | undefined;
  private queue: AudioItem[] = [];
  private settings: PlaybackSettings | undefined;
  private repetition = 0;
  constructor(
    private synth: SpeechSynthesis,
    private changed: (
      state: PlayerState,
      index: number,
      error?: string,
    ) => void,
    private focused: (item: AudioItem, index: number) => void,
    private practice: (item: AudioItem, index: number) => void = () => {},
    private make = () => new SpeechSynthesisUtterance(),
  ) {}
  private emit(state: PlayerState, error?: string) {
    this.state = state;
    this.changed(state, this.index, error);
  }
  stop(state: PlayerState = "idle") {
    this.token++;
    clearTimeout(this.timer);
    this.timer = undefined;
    this.continuation = undefined;
    this.remaining = 0;
    if (this.utterance) {
      this.utterance.onend = null;
      this.utterance.onerror = null;
      this.utterance = undefined;
    }
    if (canCancelSpeech(this, this.synth)) {
      this.synth.cancel();
      if (this.synth.paused) this.synth.resume();
    }
    releaseSpeech(this, this.synth);
    this.emit(state);
  }
  update(settings: PlaybackSettings) {
    this.settings = settings;
  }
  play(queue: AudioItem[], start: number, settings: PlaybackSettings) {
    this.stop();
    this.queue = queue;
    this.settings = settings;
    this.index = Math.max(0, Math.min(start, queue.length - 1));
    this.repetition = 0;
    if (!queue.length) {
      this.emit("completed");
      return;
    }
    claimSpeech(this, () => this.stop(), this.synth);
    this.emit("playing");
    this.speak();
  }
  pause() {
    if (this.state !== "playing") return;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = undefined;
      this.remaining = Math.max(0, this.deadline - Date.now());
    }
    this.synth.pause();
    this.emit("paused");
  }
  resume() {
    if (this.state !== "paused") return;
    this.emit("playing");
    this.synth.resume();
    if (this.continuation) this.schedule(this.continuation, this.remaining);
  }
  private schedule(fn: () => void, delay: number) {
    this.continuation = fn;
    this.remaining = delay;
    if (this.state === "paused") return;
    this.deadline = Date.now() + delay;
    this.timer = setTimeout(() => {
      this.timer = undefined;
      this.continuation = undefined;
      fn();
    }, delay);
  }
  private speak() {
    const item = this.queue[this.index],
      settings = this.settings;
    if (!item || !settings) {
      this.stop("completed");
      return;
    }
    const token = this.token;
    if (this.repetition === 0) this.focused(item, this.index);
    if (item.practice && this.repetition === 0) {
      this.emit("paused");
      this.practice(item, this.index);
      return;
    }
    const u = this.make();
    this.utterance = u;
    const voice = settings.speakers[item.speaker];
    const lang = item.language === "zh-CN" ? "zh-CN" : settings.accent;
    const voices = this.synth.getVoices();
    u.text = item.speechText;
    u.lang = lang;
    u.voice =
      voices.find(
        (v) =>
          v.voiceURI === voice.voice && v.lang.startsWith(lang.slice(0, 2)),
      ) ??
      voices.find((v) => v.lang === lang) ??
      voices.find((v) => v.lang.startsWith(lang.slice(0, 2))) ??
      null;
    u.rate = voice.rate;
    u.volume = voice.volume;
    u.pitch = settings.pitch ?? 1;
    u.onend = () => {
      if (token !== this.token) return;
      this.utterance = undefined;
      this.repetition++;
      this.schedule(
        () => {
          if (token !== this.token) return;
          if (this.repetition >= Math.max(1, item.repeatCount)) {
            this.repetition = 0;
            const next = this.queue[this.index + 1];
            if (
              settings.loop === "word" &&
              (!next || !item.wordId || next.wordId !== item.wordId)
            ) {
              this.index = this.queue.findIndex((row) =>
                item.wordId ? row.wordId === item.wordId : row.id === item.id,
              );
            } else this.index++;
            if (this.index >= this.queue.length) {
              if (settings.loop === "list" || settings.loop === "multiList")
                this.index = 0;
              else {
                this.stop("completed");
                return;
              }
            }
          }
          this.speak();
        },
        this.repetition >= Math.max(1, item.repeatCount)
          ? item.pauseAfterMs
          : (item.repeatPauseMs ?? item.pauseAfterMs),
      );
    };
    u.onerror = (event) => {
      if (token !== this.token) return;
      this.stop("error");
      this.changed(
        "error",
        this.index,
        `朗读失败（${event.error}），可重新播放。`,
      );
    };
    try {
      this.synth.speak(u);
    } catch (error) {
      this.stop("error");
      this.changed("error", this.index, String(error));
    }
  }
}
