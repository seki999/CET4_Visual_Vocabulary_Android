// Sequencer that speaks one VisualStep at a time and drives the animation beat bound to it.
// One token guards every callback, so pausing or switching words never lets an old utterance continue.
import { canCancelSpeech, claimSpeech, releaseSpeech } from "../speechChannel.ts";
import type { VisualStep, VisualWord } from "./types.ts";

export type VisualState = "idle" | "playing" | "paused" | "recall" | "completed";
export interface VisualSnapshot {
  state: VisualState;
  /** Index into words (not into the play order). */
  word: number;
  step: number;
  revealed: boolean;
  recallLeft: number;
  /** Character reached by the voice in the current subtitle, -1 when unknown. */
  char: number;
}
export interface VisualOptions {
  speed: number;
  loop: "none" | "word" | "list";
  recall: boolean;
  recallMs: number;
  autoReveal: boolean;
  speakExample: boolean;
}
export interface VoiceChoice {
  lang: string;
  voiceURI: string;
  rate: number;
  volume: number;
}
export const defaultOptions: VisualOptions = {
  speed: 1,
  loop: "none",
  recall: false,
  recallMs: 5000,
  autoReveal: true,
  speakExample: true,
};

export function estimateMs(step: Pick<VisualStep, "text" | "lang">, speed: number) {
  const han = (step.text.match(/\p{Script=Han}/gu) ?? []).length;
  const words = (step.text.match(/[A-Za-z]+/g) ?? []).length;
  return Math.round((han * 230 + words * 380 + 500) / Math.max(0.25, speed));
}

export function speechText(text: string) {
  return text
    .replace(/\([^()]*\)|（[^（）]*）|\[[^\]]*\]|【[^】]*】|\{[^}]*\}/g, " ")
    .replace(/[^\p{L}\p{N}\s.,!?，。！？、；;:'’\-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export class VisualPlayer {
  private token = 0;
  private timers = new Set<ReturnType<typeof setTimeout>>();
  private words: VisualWord[] = [];
  private order: number[] = [];
  private pos = 0;
  private snap: VisualSnapshot = { state: "idle", word: 0, step: 0, revealed: false, recallLeft: 0, char: -1 };
  options: VisualOptions = { ...defaultOptions };
  constructor(
    private synth: SpeechSynthesis | undefined,
    private changed: (snapshot: VisualSnapshot) => void,
    private voice: (lang: "en" | "zh", speaker: "1" | "2") => VoiceChoice,
    private make: () => SpeechSynthesisUtterance = () => new SpeechSynthesisUtterance(),
  ) {}

  get snapshot() {
    return this.snap;
  }
  setWords(words: VisualWord[], order = words.map((_, i) => i)) {
    const current = this.words[this.snap.word]?.id;
    this.words = words;
    this.order = order.length ? order : words.map((_, i) => i);
    const keep = words.findIndex((w) => w.id === current);
    this.pos = Math.max(0, this.order.indexOf(keep >= 0 ? keep : this.order[0]));
    this.emit({ word: this.order[this.pos] ?? 0, step: keep >= 0 ? this.snap.step : 0 });
  }
  setOptions(options: Partial<VisualOptions>) {
    this.options = { ...this.options, ...options };
  }
  private emit(patch: Partial<VisualSnapshot>) {
    this.snap = { ...this.snap, ...patch };
    this.changed(this.snap);
  }
  private wait(fn: () => void, ms: number) {
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      fn();
    }, ms);
    this.timers.add(timer);
  }
  /** Cancel every pending callback, utterance and timer. */
  private halt() {
    this.token++;
    for (const timer of this.timers) clearTimeout(timer);
    this.timers.clear();
    if (this.synth && canCancelSpeech(this, this.synth)) this.synth.cancel();
  }
  private steps(word = this.snap.word) {
    const steps = this.words[word]?.steps ?? [];
    return this.options.speakExample ? steps : steps.filter((s) => s.kind !== "example");
  }
  currentSteps() {
    return this.steps();
  }
  play(word = this.snap.word, step = 0) {
    this.halt();
    if (!this.words.length) return;
    this.pos = Math.max(0, this.order.indexOf(word));
    if (this.synth) claimSpeech(this, () => this.stop(), this.synth);
    const sameWord = word === this.snap.word;
    this.emit({ state: "playing", word, step, char: -1, revealed: sameWord && step > 0 ? this.snap.revealed : false, recallLeft: 0 });
    this.run();
  }
  /** Pause cancels the voice and restarts the same segment on resume: reliable on Android and Windows. */
  pause() {
    if (this.snap.state !== "playing" && this.snap.state !== "recall") return;
    this.halt();
    this.emit({ state: "paused", recallLeft: 0 });
  }
  resume() {
    if (this.snap.state !== "paused") return;
    this.play(this.snap.word, this.snap.step);
  }
  toggle() {
    if (this.snap.state === "playing" || this.snap.state === "recall") this.pause();
    else if (this.snap.state === "paused") this.resume();
    else this.play(this.snap.word, this.snap.state === "completed" ? 0 : this.snap.step);
  }
  stop() {
    this.halt();
    if (this.synth) releaseSpeech(this, this.synth);
    this.emit({ state: "idle", step: 0, char: -1, recallLeft: 0, revealed: false });
  }
  /** Select a word; keeps playing if a word was already playing. */
  select(word: number, step = 0) {
    const active = this.snap.state === "playing" || this.snap.state === "recall";
    if (active) this.play(word, step);
    else {
      this.halt();
      this.pos = Math.max(0, this.order.indexOf(word));
      this.emit({ word, step, char: -1, revealed: false, recallLeft: 0, state: this.snap.state === "completed" ? "idle" : this.snap.state === "paused" ? "paused" : "idle" });
    }
  }
  /** Move to a step of the current word without starting playback (manual exploration). */
  seekStep(step: number) {
    const count = this.steps().length;
    const target = Math.max(0, Math.min(count - 1, step));
    if (this.snap.state === "playing" || this.snap.state === "recall") this.play(this.snap.word, target);
    else {
      this.halt();
      this.emit({ step: target, char: -1, revealed: this.snap.revealed || target > 1 });
    }
  }
  next() {
    this.select(this.order[(this.pos + 1) % this.order.length]);
  }
  prev() {
    this.select(this.order[(this.pos - 1 + this.order.length) % this.order.length]);
  }
  reveal() {
    this.emit({ revealed: true });
    if (this.snap.state === "recall") {
      this.halt();
      this.emit({ state: "playing", recallLeft: 0 });
      this.advance(this.token);
    }
  }

  private run() {
    const token = this.token;
    const steps = this.steps();
    const step = steps[this.snap.step];
    if (!step) {
      this.finishWord(token);
      return;
    }
    const firstExplain = steps.findIndex((s) => s.kind !== "word");
    if (this.options.recall && this.snap.step === firstExplain && !this.snap.revealed) {
      this.recall(token, this.options.recallMs);
      return;
    }
    this.speak(step, token);
  }
  private recall(token: number, left: number) {
    this.emit({ state: "recall", recallLeft: left });
    if (left <= 0) {
      if (this.options.autoReveal) {
        this.emit({ state: "playing", revealed: true, recallLeft: 0 });
        this.speak(this.steps()[this.snap.step], token);
      }
      return;
    }
    this.wait(() => token === this.token && this.recall(token, left - 250), 250);
  }
  private speak(step: VisualStep, token: number) {
    this.emit({ char: -1 });
    const text = speechText(step.text);
    const estimate = estimateMs(step, this.options.speed);
    if (!step.speak || !text || !this.synth) {
      this.wait(() => this.done(token), step.speak && text ? estimate : 1600 / this.options.speed);
      return;
    }
    const choice = this.voice(step.lang, step.speaker);
    const u = this.make();
    u.text = text;
    u.lang = choice.lang;
    const voices = this.synth.getVoices();
    u.voice =
      voices.find((v) => v.voiceURI === choice.voiceURI && v.lang.startsWith(choice.lang.slice(0, 2))) ??
      voices.find((v) => v.lang === choice.lang) ??
      voices.find((v) => v.lang.replace("_", "-").startsWith(choice.lang.slice(0, 2))) ??
      null;
    u.rate = Math.min(4, choice.rate * this.options.speed);
    u.volume = choice.volume;
    let finished = false;
    const finish = () => {
      if (finished || token !== this.token) return;
      finished = true;
      this.done(token);
    };
    u.onend = finish;
    u.onerror = (event) => {
      // "interrupted"/"canceled" come from our own cancel; any other error still moves on.
      if (event.error === "interrupted" || event.error === "canceled") return;
      finish();
    };
    u.onboundary = (event) => {
      if (token === this.token) this.emit({ char: event.charIndex });
    };
    // Watchdog: some engines never fire onend for long or unsupported utterances.
    this.wait(finish, estimate * 2.5 + 4000);
    this.wait(() => {
      if (token !== this.token) return;
      try {
        this.synth!.speak(u);
      } catch {
        this.wait(finish, estimate);
      }
    }, 40);
  }
  private done(token: number) {
    if (token !== this.token) return;
    this.emit({ char: Number.MAX_SAFE_INTEGER });
    this.wait(() => this.advance(token), 260 / this.options.speed);
  }
  private advance(token: number) {
    if (token !== this.token) return;
    const steps = this.steps();
    if (this.snap.step + 1 < steps.length) {
      const next = this.snap.step + 1;
      this.emit({ step: next, revealed: this.snap.revealed || steps[next].kind !== "word" && !this.options.recall });
      this.run();
    } else this.finishWord(token);
  }
  private finishWord(token: number) {
    this.wait(() => {
      if (token !== this.token) return;
      if (this.options.loop === "word") {
        this.emit({ step: 0, revealed: false });
        this.run();
        return;
      }
      const last = this.pos + 1 >= this.order.length;
      if (last && this.options.loop !== "list") {
        if (this.synth) releaseSpeech(this, this.synth);
        this.emit({ state: "completed", step: 0 });
        return;
      }
      this.pos = last ? 0 : this.pos + 1;
      this.emit({ word: this.order[this.pos], step: 0, revealed: false, char: -1 });
      this.run();
    }, 700 / this.options.speed);
  }
  destroy() {
    this.halt();
    if (this.synth) releaseSpeech(this, this.synth);
  }
}
