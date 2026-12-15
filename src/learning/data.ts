import { asset, type Word } from "../types";
import type {
  AudioItem,
  BilingualLine,
  LearningData,
  PlaybackSettings,
} from "./types";

export function audioItem(
  id: string,
  text: string,
  language: AudioItem["language"],
  contentType: string,
  settings: PlaybackSettings,
  wordId?: string,
  speaker?: "1" | "2",
): AudioItem {
  return {
    id,
    wordId,
    speaker: speaker ?? (language === "zh-CN" ? "2" : "1"),
    language,
    contentType,
    displayText: text,
    speechText: text,
    repeatCount: settings.repeat,
    pauseAfterMs: settings.gap,
  };
}
export function vocabularyQueue(
  words: Word[],
  settings: PlaybackSettings,
): AudioItem[] {
  return words.flatMap((w) => {
    const values: [string, string, boolean][] = [
      ["word", w.word, false],
      ["ipaUK", w.ipa.uk, false],
      ["ipaUS", w.ipa.us, false],
      ["partOfSpeech", w.partOfSpeech, false],
      ["meaning", w.meaning, true],
      ["collocation", w.collocation.en, false],
      ["collocationZh", w.collocation.zh, true],
      ["example", w.example.en, false],
      ["exampleZh", w.example.zh, true],
    ];
    return values.map(([type, text, zh], index) => ({
      ...audioItem(
        `${w.id}-${type}`,
        text,
        zh ? "zh-CN" : settings.accent,
        type,
        settings,
        w.id,
      ),
      pauseAfterMs:
        index === values.length - 1 ? settings.wordGap : settings.gap,
    }));
  });
}
export function bilingualQueue(
  lines: BilingualLine[],
  settings: PlaybackSettings,
  kind: "dialogue" | "story",
  rolePlay?: "1" | "2",
): AudioItem[] {
  return lines.flatMap((line) => [
    {
      ...audioItem(
        `${line.id}-en`,
        line.en,
        settings.accent,
        kind,
        settings,
        line.wordIds[0],
        line.speaker,
      ),
      practice: line.speaker === rolePlay,
    },
    audioItem(
      `${line.id}-zh`,
      line.zh,
      "zh-CN",
      kind === "dialogue" ? "dialogueZh" : "storyZh",
      settings,
      line.wordIds[0],
      line.speaker,
    ),
  ]);
}
export async function loadLearningData(listId: string): Promise<LearningData> {
  const response = await fetch(asset(`data/learning/${listId}.json`));
  if (response.status === 404)
    return {
      schemaVersion: 1,
      listId,
      reviewed: false,
      roots: [],
      dialogues: [],
      scenarios: [],
      toeic: [],
      notes: ["此 List 的扩展资料尚未生成。声音记忆与跟读仍可使用原词库。"],
    };
  if (!response.ok) throw Error("学习数据暂时无法加载。请回到当前 List 重试。");
  const value = (await response.json()) as LearningData;
  if (
    value.schemaVersion !== 1 ||
    value.listId !== listId ||
    !Array.isArray(value.roots) ||
    !Array.isArray(value.dialogues) ||
    !Array.isArray(value.scenarios) ||
    !Array.isArray(value.toeic)
  )
    throw Error("学习数据格式不受支持。");
  return value;
}
export function wordPattern(word: string) {
  const escaped = wordForms(word)
    .map((value) => value.replace(/[.*+?^\${}()|[\]\\]/g, "\\$&"))
    .join("|");
  return new RegExp(`\\b(?:${escaped})\\b`, "gi");
}
export function wordForms(word: string) {
  const values = new Set([
    word,
    word + "s",
    word + "es",
    word + "d",
    word + "ed",
    word + "ing",
  ]);
  if (word.endsWith("y")) {
    values.add(word.slice(0, -1) + "ies");
    values.add(word.slice(0, -1) + "ied");
  }
  if (word.endsWith("e")) values.add(word.slice(0, -1) + "ing");
  if (word) {
    values.add(word + word.at(-1) + "ed");
    values.add(word + word.at(-1) + "ing");
  }
  for (const form of (
    { weep: ["wept"], grind: ["ground"], sew: ["sewn"] } as Record<
      string,
      string[]
    >
  )[word] ?? [])
    values.add(form);
  return [...values].sort((a, b) => b.length - a.length);
}
export function coverage(words: Word[], data: LearningData) {
  return words.map((word) => {
    const scenes = data.scenarios
      .map((scene) => ({
        id: scene.id,
        title: scene.title,
        count: scene.lines
          .filter((line) => line.wordIds.includes(word.id))
          .reduce(
            (sum, line) =>
              sum + (line.en.match(wordPattern(word.word))?.length ?? 0),
            0,
          ),
      }))
      .filter((scene) => scene.count > 0);
    const dialogues = data.dialogues
      .flatMap((row) => row.lines)
      .filter(
        (line) =>
          line.wordIds.includes(word.id) &&
          wordPattern(word.word).test(line.en),
      ).length;
    const tested = data.toeic.filter((q) =>
      q.testedWordIds.includes(word.id),
    ).length;
    return {
      word,
      scenes,
      dialogues,
      tested,
      root: data.roots.some((row) => row.wordId === word.id && row.reviewed),
    };
  });
}
