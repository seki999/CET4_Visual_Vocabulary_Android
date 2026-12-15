import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { estimateMs, speechText } from "../src/visual/engine";
import { buildVisualList } from "../src/visual/build";
import type { List } from "../src/types";
import type { LearningData } from "../src/learning/types";

describe("CET-4 3D dynamic visual engine and data", () => {
  it("sanitizes narration speech text by stripping brackets and special symbols", () => {
    expect(speechText("词根 dict（说）→ predict [预测]")).toBe(
      "词根 dict predict",
    );
    expect(estimateMs({ text: "hello world", lang: "en" }, 1)).toBeGreaterThan(
      500,
    );
  });

  it("builds valid visual scenes and steps from real CET-4 list01 data", () => {
    const list = JSON.parse(
      readFileSync(resolve("public/data/list01.json"), "utf8"),
    ) as List;
    const learning = JSON.parse(
      readFileSync(resolve("public/data/learning/list01.json"), "utf8"),
    ) as LearningData;
    const roots = readFileSync(
      resolve("public/data/memory/list01/roots.txt"),
      "utf8",
    );
    const built = buildVisualList(
      { ...list, items: list.items.slice(0, 5) },
      learning.roots,
      roots,
    );
    expect(built.words).toHaveLength(5);
    for (const w of built.words) {
      expect(w.scenes.length).toBeGreaterThan(0);
      expect(w.steps.length).toBeGreaterThan(0);
    }
  });
});
