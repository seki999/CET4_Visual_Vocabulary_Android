import { fieldText, language, type Word } from "./types";
import { type Settings } from "./store";
import { filterSpeech, QueuePlayer } from "./learning/tts";
import {
  playbackDefaults,
  type AudioItem,
  type PlaybackSettings,
} from "./learning/types";

export type Status = "stopped" | "playing" | "paused";

/** Desktop browser fallback adapter for the vocabulary reader; Android uses PlaybackService. */
export class SpeechPlayer {
  status: Status = "stopped";
  private player: QueuePlayer;
  private settings: PlaybackSettings | undefined;

  constructor(
    synth: SpeechSynthesis,
    changed: (s: Status) => void,
    focus: (n: number) => void,
    failure: (s: string) => void,
    make = () => new SpeechSynthesisUtterance(),
  ) {
    this.player = new QueuePlayer(
      synth,
      (state, _index, message) => {
        this.status =
          state === "playing"
            ? "playing"
            : state === "paused"
              ? "paused"
              : "stopped";
        changed(this.status);
        if (message) failure(message);
      },
      (item) => {
        const [index, cycle, field] = item.id.split("-").map(Number);
        if (cycle === 0 && field === 0) focus(index);
      },
      undefined,
      make,
    );
  }

  stop() {
    this.player.stop();
    this.settings = undefined;
  }

  pause() {
    this.player.pause();
  }

  resume() {
    this.player.resume();
  }

  setRate(lang: "en" | "zh", rate: number) {
    if (!this.settings) return;
    this.settings.speakers[lang === "zh" ? "2" : "1"].rate = rate;
    this.player.update(this.settings);
  }

  play(items: Word[], start: number, settings: Settings) {
    const c = settings;
    const filters = {
      ipa: c.filterIpa,
      brackets: c.filterBrackets,
      symbols: false,
      exclude: "",
    };
    this.settings = {
      ...playbackDefaults,
      accent: c.accent,
      pitch: c.pitch,
      loop: c.loop || c.multiListLoop ? "list" : "none",
      filters,
      speakers: {
        "1": { voice: c.enVoice, rate: c.enRate, volume: c.volume },
        "2": { voice: c.zhVoice, rate: c.zhRate, volume: c.volume },
      },
    };
    const queue: AudioItem[] = [];
    items.forEach((word, index) => {
      if (c.currentOnly && index !== start) return;
      const fields = c.order.filter((field) =>
        filterSpeech(fieldText(word, field), filters, field),
      );
      for (let cycle = 0; cycle < c.repeat; cycle++) {
        fields.forEach((field, fieldIndex) => {
          const raw = fieldText(word, field);
          const cleaned = filterSpeech(raw, filters, field);
          const zh = language(field) === "zh-CN";
          const boundary = fieldIndex === fields.length - 1;
          const last =
            cycle === c.repeat - 1 &&
            (c.currentOnly || index === items.length - 1);
          const extra =
            boundary && (!last || c.loop || c.multiListLoop)
              ? cycle < c.repeat - 1
                ? c.gap
                : c.itemGap
              : 0;
          queue.push({
            id: `${index}-${cycle}-${fieldIndex}`,
            wordId: word.id,
            speaker: zh ? "2" : "1",
            language: zh ? "zh-CN" : c.accent,
            contentType: field,
            displayText: raw,
            speechText: cleaned,
            repeatCount: c.fieldRepeat,
            repeatPauseMs: c.gap,
            pauseAfterMs: c.gap + extra,
          });
        });
      }
    });
    const first = queue.findIndex((item) => item.id === `${start}-0-0`);
    this.player.play(queue, Math.max(0, first), this.settings);
  }
}
