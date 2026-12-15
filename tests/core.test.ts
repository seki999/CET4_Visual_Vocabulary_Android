import { describe, it, expect } from "vitest";
import {
  asset,
  fields,
  fieldText,
  language,
  meaningWithPartOfSpeech,
  type List,
  type Word,
} from "../src/types";
import { defaults, STORE_STORAGE_KEY } from "../src/store";
import { safePosition } from "../src/data";
import { filterSpeech } from "../src/learning/tts";

const sampleWord: Word = {
  id: "w-abandon",
  sourceKey: "list01:1",
  word: "abandon",
  partOfSpeech: "v.",
  ipa: { uk: "/əˈbændən/", us: "/əˈbændən/" },
  meaning: "放弃（某事）；抛弃",
  collocation: { en: "abandon hope", zh: "放弃希望" },
  example: { en: "Never abandon your dreams.", zh: "永远不要放弃梦想。" },
  images: [],
  notes: "",
  tags: [],
};

describe("CET-4 core types, store defaults, and speech safety", () => {
  it("uses default rates EN=0.8, ZH=1.2 and exact 6-field order", () => {
    expect(defaults.enRate).toBe(0.8);
    expect(defaults.zhRate).toBe(1.2);
    expect(defaults.order).toEqual([
      "word",
      "meaning",
      "collocation.en",
      "collocation.zh",
      "example.en",
      "example.zh",
    ]);
    expect(defaults.filterBrackets).toBe(true);
    expect(defaults.filterIpa).toBe(true);
    expect(STORE_STORAGE_KEY).toBe("cet4-android-settings-v1");
  });

  it("displays POS with meaning without polluting raw speech fields", () => {
    expect(meaningWithPartOfSpeech(sampleWord)).toBe("放弃（某事）；抛弃 v.");
    expect(fieldText(sampleWord, "word")).toBe("abandon");
    expect(fieldText(sampleWord, "meaning")).toBe("放弃（某事）；抛弃");
    expect(language("word")).toBe("en-US");
    expect(language("meaning")).toBe("zh-CN");
    expect(language("collocation.zh")).toBe("zh-CN");
    expect(fields.length).toBe(6);
  });

  it("filters brackets and IPA before TTS speech", () => {
    const cleaned = filterSpeech("放弃（某事） /əˈbændən/ [高频]", {
      ipa: true,
      brackets: true,
      symbols: false,
      exclude: "",
    });
    expect(cleaned).toBe("放弃");
  });

  it("resolves asset paths cleanly for Capacitor WebView base ./", () => {
    expect(asset("/images/list01/a.png", "./")).toBe("./images/list01/a.png");
    expect(asset("data/manifest.json", "./")).toBe("./data/manifest.json");
  });

  it("recovers stable word position by wordId and clamps removed indices", () => {
    const list: List = {
      id: "list01",
      title: "List 01",
      description: "",
      items: [
        { ...sampleWord, id: "w1", word: "first" },
        { ...sampleWord, id: "w2", word: "second" },
      ],
    };
    expect(safePosition(list, 0, "w2")).toBe(1);
    expect(safePosition(list, 99, "deleted")).toBe(1);
    expect(safePosition(list, -5, "")).toBe(0);
  });
});
