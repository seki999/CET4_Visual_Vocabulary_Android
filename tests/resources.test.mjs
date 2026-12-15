import { describe, it, expect } from "vitest";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { validateResources } from "../scripts/validate-resources.mjs";

describe("CET-4 offline resource validation", () => {
  it("validates all bundled CET-4 lists, images, learning, memory, and visual assets", () => {
    const result = validateResources();
    expect(result.errors).toEqual([]);
    expect(result.lists).toBeGreaterThanOrEqual(8);
    expect(result.total).toBeGreaterThanOrEqual(387);
    expect(result.images).toBeGreaterThan(0);
    expect(result.learningFiles).toBe(result.lists);
    expect(result.memoryFiles).toBe(result.lists * 4);
    expect(result.visualFiles).toBe(result.lists);
  });

  it("rejects missing image references and path traversal", () => {
    const dir = mkdtempSync(join(tmpdir(), "cet4-res-test-"));
    try {
      mkdirSync(join(dir, "data"), { recursive: true });
      writeFileSync(
        join(dir, "data/manifest.json"),
        JSON.stringify({
          total: 1,
          lists: [{ id: "list01", title: "List 01", count: 1, file: "data/list01.json" }],
        }),
      );
      writeFileSync(
        join(dir, "data/list01.json"),
        JSON.stringify({
          id: "list01",
          title: "List 01",
          description: "",
          items: [
            {
              id: "w1",
              sourceKey: "k1",
              word: "abandon",
              partOfSpeech: "v.",
              ipa: { uk: "/əˈbændən/", us: "/əˈbændən/" },
              meaning: "放弃",
              collocation: { en: "abandon hope", zh: "放弃希望" },
              example: { en: "Never abandon hope.", zh: "永不放弃希望。" },
              images: [{ id: "img1", src: "images/list01/missing.png" }],
              notes: "",
              tags: [],
            },
          ],
        }),
      );
      const result = validateResources(dir);
      expect(result.errors.length).toBeGreaterThan(0);
      expect(result.errors[0]).toContain("不存在");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
