// Data model of the dynamic visual memory engine. Pure types: safe to import from Node scripts.

export const templateIds = [
  "morph", // 1 prefix / root / suffix split and recombination
  "tree3d", // 2 3D root growth tree with derived words
  "flow", // 3 spelling and inflection flow chart
  "polysemy", // 4 polysemy branches
  "homophone", // 5 homophones and different pronunciations
  "relations", // 6 synonym / antonym / contrast graph
  "object3d", // 7 3D entity noun scene
  "action3d", // 8 3D action scene
  "abstract", // 9 abstract concept chart / particles
  "collocation", // 10 collocation and example sentence scene
  "palace", // 11 3D memory palace (list level)
  "quiz", // 12 memory test
] as const;
export type TemplateId = (typeof templateIds)[number];

export interface ModelSpec {
  id: string;
  kind: string;
  pos?: [number, number, number];
  scale?: number;
  rot?: number;
  /** Short caption drawn next to the model. */
  label: string;
  /** Explanation shown when the learner clicks the model. */
  info: string;
  options?: Record<string, string | number | boolean>;
}
export interface Beat3D {
  focus?: string | null;
  action?: string;
  caption?: string;
}
export interface MorphStep {
  /** Word shown after this step. */
  result: string;
  /** Rule explained under the tiles. */
  rule: string;
  /** Letters highlighted in the result. */
  highlight?: string;
}
export interface FlowNode {
  id: string;
  text: string;
  zh?: string;
}
export interface FlowEdge {
  from: string;
  to: string;
  label: string;
}
export interface SenseBranch {
  label: string;
  zh: string;
  note?: string;
}
export interface SoundCard {
  text: string;
  ipa: string;
  zh: string;
}
export interface RelationGroup {
  type: "synonym" | "antonym" | "relative" | "contrast" | "related";
  words: { w: string; zh?: string }[];
}

export type SceneParams =
  | { template: "morph"; base: string; parts?: { text: string; kind: string; meaning: string }[]; steps: MorphStep[] }
  | { template: "tree3d"; root: string; zh: string; branches: { word: string; zh: string; rule?: string }[] }
  | { template: "flow"; nodes: FlowNode[]; edges: FlowEdge[] }
  | { template: "polysemy"; center: string; senses: SenseBranch[]; active: number }
  | { template: "homophone"; cards: SoundCard[]; same: boolean; note: string }
  | { template: "relations"; center: string; zh: string; groups: RelationGroup[] }
  | { template: "object3d" | "action3d"; models: ModelSpec[]; beats: Beat3D[]; ground?: string; sky?: string }
  | { template: "abstract"; kind: string; labels: Record<string, string> }
  | { template: "collocation"; phrase: string; zh: string; example: string; exampleZh: string; highlight: string }
  | { template: "palace" }
  | { template: "quiz" };

export type SceneSpec = SceneParams & { id: string };

export interface VisualStep {
  id: string;
  kind: "word" | "explain" | "relations" | "collocation" | "example";
  speaker: "1" | "2";
  lang: "en" | "zh";
  /** Subtitle text, unchanged from the source. */
  text: string;
  /** Translation shown under an English subtitle. */
  translation?: string;
  speak: boolean;
  scene: string;
  beat: number;
}

export interface VisualWord {
  id: string;
  wordId: string;
  listId: string;
  word: string;
  partOfSpeech: string;
  ipa: { uk: string; us: string };
  /** IPA line from Speaker 1 of the roots text. */
  sourceIpa: string;
  meaning: string;
  collocation: { en: string; zh: string };
  example: { en: string; zh: string };
  sense: { index: number; count: number };
  parts: { text: string; kind: string; meaning: string }[];
  derivatives: { word: string; zh: string }[];
  synonyms: string[];
  antonyms: string[];
  relatives: string[];
  etymology: string;
  templates: TemplateId[];
  scenes: SceneSpec[];
  steps: VisualStep[];
  /** Main 3D model kind for the memory palace pedestal. */
  emblem?: string;
  authored: boolean;
}

export interface VisualList {
  schemaVersion: 1;
  listId: string;
  generatedFrom: string[];
  words: VisualWord[];
}

/** Authored overrides for one word, kept in data-source/visual/<list>.visual.json. */
export interface VisualAuthoring {
  scenes: SceneSpec[];
  /** [cue text found in a narration segment, scene id, beat]. */
  binds: [string, string, number][];
  derivatives?: { word: string; zh: string }[];
  emblem?: string;
  /** Scene used while the English word is read. Defaults to the first scene. */
  intro?: [string, number];
}
