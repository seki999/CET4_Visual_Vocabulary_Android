import { describe, it, expect } from "vitest";
import { playbackDefaults } from "../src/learning/types";
import { LEARNING_STORAGE_KEY } from "../src/learning/progress";
import { parsePlaybackSettings } from "../src/learning/backup";
import { parseRoots } from "../src/learning/rootsFormat";
import { parseDialogue } from "../src/learning/dialogueFormat";
import { parseListening } from "../src/learning/listeningFormat";
import { parseScenarios } from "../src/learning/scenarioFormat";
import { prepareQueue } from "../src/learning/tts";
import { toNativeQueueItems } from "../src/learning/Player";

describe("CET-4 six-dimension memory parsers & native queue mapping", () => {
  it("uses independent storage namespace and EN=0.8 / ZH=1.2 defaults", () => {
    expect(LEARNING_STORAGE_KEY).toBe("cet4-android-learning-v1");
    expect(playbackDefaults.speakers["1"].rate).toBe(0.8);
    expect(playbackDefaults.speakers["2"].rate).toBe(1.2);
  });

  it("accepts multiList loop mode in backup settings parser", () => {
    const parsed = parsePlaybackSettings({
      ...playbackDefaults,
      loop: "multiList",
    });
    expect(parsed?.loop).toBe("multiList");
  });

  it("parses roots script without speaking IPA lines", () => {
    const script = [
      "Speaker 1: /prɪˈdɪkt/",
      'Speaker 1: "predict"',
      "Speaker 2: 动词，预测。前缀 pre 表示提前，词根 dict 表示说。",
    ].join("\n");
    const parsed = parseRoots(script, playbackDefaults);
    expect(parsed.groups).toBe(1);
    const speakable = prepareQueue(parsed.items, playbackDefaults);
    expect(speakable.map((i) => i.speechText)).toEqual([
      "predict",
      "动词，预测。前缀 pre 表示提前，词根 dict 表示说。",
    ]);
    const nativeItems = toNativeQueueItems(speakable, "list01", "词根词缀");
    expect(nativeItems).toHaveLength(2);
    expect(nativeItems[0].lang).toBe("en-US");
    expect(nativeItems[1].lang).toBe("zh-CN");
  });

  it("parses listening, dialogue, and scenarios scripts cleanly", () => {
    const listening = parseListening(
      [
        "Speaker 1: /ˈtreɪtə/ ,/ˈtreɪtər/",
        'Speaker 1: "Traitor","Traitor","Traitor"',
        "Speaker 2: 名词，叛徒。",
        "Speaker 2: 他背叛了朋友。",
        "Speaker 1: He is a traitor.",
      ].join("\n"),
      playbackDefaults,
    );
    expect(listening.groups).toBe(1);
    expect(
      prepareQueue(listening.items, playbackDefaults).every(
        (i) => !i.contentType.startsWith("ipa"),
      ),
    ).toBe(true);

    const dialogue = parseDialogue(
      [
        "Speaker 1: [əˈkaʊnt]",
        "Speaker 1: account",
        "Speaker 2: 账户；账目",
        "Speaker 2: 开设账户；银行账户",
        "Speaker 1: open an account; bank account",
        "Speaker 2: 我该如何付款？/ 请记在我的账上。",
        "Speaker 1: How can I pay for this?",
        "Speaker 1: Please charge it to my account.",
      ].join("\n"),
      playbackDefaults,
    );
    expect(dialogue.groups).toBe(1);

    const scenarioLines = [
      'Speaker 1: "volcano"',
      "Speaker 2: 名词，火山。",
      ...Array.from({ length: 7 }, (_, i) => [
        `Speaker 2: 场景${i + 1}：${i === 6 ? "TOEIC 商务通知" : "日常情境"}，说明。`,
        "Speaker 1: The volcano erupted yesterday.",
        "Speaker 2: 火山昨天喷发了。",
        "Speaker 1: The volcano erupted yesterday.",
      ]).flat(),
    ].join("\n");
    const scenarios = parseScenarios(scenarioLines, playbackDefaults);
    expect(scenarios.groups).toBe(1);
    expect(scenarios.words[0].scenes).toHaveLength(7);
  });
});
