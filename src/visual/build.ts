// Builds VisualWord records from the existing vocabulary, roots data and Speaker 1 / Speaker 2 text.
// Only type imports: this module also runs in Node (scripts/visual-data.ts).
import type { List, Word } from "../types.ts";
import type { RootEntry } from "../learning/types.ts";
import type { RelationGroup, SceneSpec, TemplateId, VisualAuthoring, VisualList, VisualStep, VisualWord } from "./types.ts";

export interface RootsGroup {
  ipa: string;
  word: string;
  explanation: string;
}

/** Parse the published roots text: optional IPA line, quoted word, Chinese explanation. */
export function parseRootsGroups(text: string): RootsGroup[] {
  const lines = text.split(/\r?\n/).flatMap((raw) => {
    const match = raw.match(/^\s*Speaker\s*([12])\s*[:：]\s*/i);
    const body = raw.slice(match?.[0].length ?? 0).trim();
    return match && body ? [{ speaker: match[1], body }] : [];
  });
  const ipa = /^(?:\[[^\]]+\]|\/[^/]+\/)$/;
  const groups: RootsGroup[] = [];
  for (let i = 0; i < lines.length; ) {
    const hasIpa = lines[i].speaker === "1" && ipa.test(lines[i].body);
    const first = lines[i + (hasIpa ? 1 : 0)];
    const second = lines[i + (hasIpa ? 2 : 1)];
    const word = first?.body.replace(/^["“]|["”]$/g, "").trim();
    if (first?.speaker === "1" && second?.speaker === "2" && word && !ipa.test(first.body)) {
      groups.push({ ipa: hasIpa ? lines[i].body : "", word, explanation: second.body });
      i += hasIpa ? 3 : 2;
    } else i++;
  }
  return groups;
}

const hanCount = (text: string) => (text.match(/\p{Script=Han}/gu) ?? []).length;

/** Split a Chinese explanation into semantic segments for subtitles and animation beats. */
export function segmentExplanation(text: string): string[] {
  const sentences = text.match(/[^。！？]+[。！？]?/g)?.map((s) => s.trim()).filter(Boolean) ?? [];
  return sentences.flatMap((sentence) => {
    // Long sentences joined by a semicolon carry two ideas; split when both halves are substantial.
    const parts = sentence.split(/(?<=；)/);
    if (parts.length < 2) return [sentence];
    const out: string[] = [];
    let buffer = "";
    for (const part of parts) {
      buffer += part;
      if (hanCount(buffer) >= 6) {
        out.push(buffer);
        buffer = "";
      }
    }
    if (buffer) {
      if (out.length && hanCount(buffer) < 6) out[out.length - 1] += buffer;
      else out.push(buffer);
    }
    return out.length > 1 && out.every((s) => hanCount(s) >= 6) ? out : [sentence];
  });
}

function sensesOf(list: List, word: Word) {
  const same = list.items.filter((row) => row.word.toLowerCase() === word.word.toLowerCase());
  return { same, index: same.findIndex((row) => row.id === word.id), count: same.length };
}

function autoScenes(list: List, word: Word, entry: RootEntry | undefined): { scenes: SceneSpec[]; binds: VisualAuthoring["binds"] } {
  const scenes: SceneSpec[] = [];
  const { same, index } = sensesOf(list, word);
  const parts = entry?.parts ?? [];
  if (parts.some((part) => part.kind !== "whole")) {
    scenes.push({
      id: "morph",
      template: "morph",
      base: word.word,
      parts,
      steps: [{ result: word.word, rule: parts.map((p) => `${p.text}（${p.meaning}）`).join(" + ") }],
    });
  }
  if (same.length > 1) {
    scenes.push({
      id: "senses",
      template: "polysemy",
      center: word.word,
      senses: same.map((row) => ({ label: row.collocation.en, zh: row.meaning, note: row.partOfSpeech })),
      active: index,
    });
  }
  return { scenes, binds: scenes[0] ? [["", scenes[0].id, 0]] : [] };
}

function relationsText(synonyms: string[], antonyms: string[]) {
  const en: string[] = [], zh: string[] = [];
  if (synonyms.length) { en.push("Synonyms: " + synonyms.join(", ") + "."); zh.push("同义词：" + synonyms.join("、")); }
  if (antonyms.length) { en.push("Antonyms: " + antonyms.join(", ") + "."); zh.push("反义词：" + antonyms.join("、")); }
  return { en: en.join(" "), zh: zh.join("；") };
}

export function buildVisualWord(
  list: List,
  word: Word,
  group: RootsGroup | undefined,
  entry: RootEntry | undefined,
  authoring: VisualAuthoring | undefined,
): VisualWord {
  const { index, count } = sensesOf(list, word);
  const base = authoring ? { scenes: authoring.scenes, binds: authoring.binds } : autoScenes(list, word, entry);
  const { same } = sensesOf(list, word);
  // Polysemy scenes authored with empty senses take every record of the same spelling, in list order.
  const scenes: SceneSpec[] = base.scenes.map((scene) =>
    scene.template === "polysemy" && !scene.senses.length
      ? { ...scene, senses: same.map((row) => ({ label: row.collocation.en, zh: row.meaning, note: row.partOfSpeech })) }
      : scene,
  );
  const synonyms = entry?.synonyms ?? [], antonyms = entry?.antonyms ?? [];
  const relatives = entry?.relatives ?? [];
  if ((synonyms.length || antonyms.length) && !scenes.some((s) => s.template === "relations")) {
    scenes.push({
      id: "relations",
      template: "relations",
      center: word.word,
      zh: word.meaning,
      groups: ([
        { type: "synonym", words: synonyms.map((w) => ({ w })) },
        { type: "antonym", words: antonyms.map((w) => ({ w })) },
        { type: "relative", words: relatives.map((w) => ({ w })) },
      ] satisfies RelationGroup[]).filter((g) => g.words.length),
    });
  }
  scenes.push({
    id: "colloc",
    template: "collocation",
    phrase: word.collocation.en,
    zh: word.collocation.zh,
    example: word.example.en,
    exampleZh: word.example.zh,
    highlight: word.collocation.en,
  });
  const first = scenes[0];
  const intro = authoring?.intro ?? [first.id, 0];
  const steps: VisualStep[] = [];
  const id = (kind: string, n = 0) => `${word.id}-${kind}${n ? "-" + n : ""}`;
  steps.push({ id: id("word"), kind: "word", speaker: "1", lang: "en", text: group?.word ?? word.word, speak: true, scene: intro[0], beat: intro[1] });
  let binding: [string, number] = [base.binds[0]?.[1] ?? first.id, base.binds[0]?.[2] ?? 0];
  segmentExplanation(group?.explanation ?? "").forEach((segment, n) => {
    const hit = base.binds.find(([cue]) => cue && segment.includes(cue));
    if (hit) binding = [hit[1], hit[2]];
    steps.push({ id: id("explain", n + 1), kind: "explain", speaker: "2", lang: "zh", text: segment, speak: true, scene: binding[0], beat: binding[1] });
  });
  if (synonyms.length || antonyms.length) {
    const text = relationsText(synonyms, antonyms);
    steps.push({ id: id("relations"), kind: "relations", speaker: "1", lang: "en", text: text.en, translation: text.zh, speak: true, scene: scenes.find((s) => s.template === "relations")!.id, beat: 0 });
  }
  steps.push({ id: id("collocation"), kind: "collocation", speaker: "1", lang: "en", text: word.collocation.en, translation: word.collocation.zh, speak: true, scene: "colloc", beat: 0 });
  steps.push({ id: id("example"), kind: "example", speaker: "1", lang: "en", text: word.example.en, translation: word.example.zh, speak: true, scene: "colloc", beat: 1 });
  const templates = [...new Set<TemplateId>([...scenes.map((s) => s.template), "quiz", "palace"])];
  return {
    id: `${list.id}-${word.id}`,
    wordId: word.id,
    listId: list.id,
    word: word.word,
    partOfSpeech: word.partOfSpeech,
    ipa: word.ipa,
    sourceIpa: group?.ipa ?? word.ipa.us,
    meaning: word.meaning,
    collocation: word.collocation,
    example: word.example,
    sense: { index, count },
    parts: entry?.parts ?? [{ text: word.word, kind: "whole", meaning: word.meaning }],
    derivatives: authoring?.derivatives ?? [],
    synonyms,
    antonyms,
    relatives,
    etymology: entry?.etymology ?? "",
    templates,
    scenes,
    steps,
    emblem: authoring?.emblem,
    authored: Boolean(authoring),
  };
}

/** Associate every list record with its roots group by order and spelling. */
export function matchGroups(list: List, groups: RootsGroup[]) {
  const result = new Map<string, RootsGroup>();
  let cursor = 0;
  for (const word of list.items) {
    const at = groups.findIndex((g, i) => i >= cursor && g.word.toLowerCase() === word.word.toLowerCase());
    if (at >= 0) {
      result.set(word.id, groups[at]);
      cursor = at + 1;
    }
  }
  return result;
}

export function buildVisualList(
  list: List,
  roots: RootEntry[],
  rootsText: string,
  authoring: Record<string, VisualAuthoring> = {},
): VisualList {
  const groups = matchGroups(list, parseRootsGroups(rootsText));
  return {
    schemaVersion: 1,
    listId: list.id,
    generatedFrom: [`data/${list.id}.json`, `data/learning/${list.id}.json`, `data/memory/${list.id}/roots.txt`],
    words: list.items.map((word) =>
      buildVisualWord(list, word, groups.get(word.id), roots.find((r) => r.wordId === word.id), authoring[word.id]),
    ),
  };
}
