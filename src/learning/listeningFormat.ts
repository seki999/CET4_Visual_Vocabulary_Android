import { audioItem } from "./data";
import type { AudioItem, PlaybackSettings } from "./types";

export const listeningTypes = ["listenWord3", "listenMeaning", "listenExampleZh", "listenExampleEn", "customEn", "customZh"];
export const listeningPrompt = "当我发给你一组英语单词时，请按输入顺序处理全部单词，不可遗漏。每个单词的每种常见含义或用法分别输出一组严格的5行对话：\nSpeaker 1: /英式IPA/ ,/美式IPA/\nSpeaker 1: \"单词\",\"单词\",\"单词\"\nSpeaker 2: 简明中文解释（词性、核心含义、适用语境及常见用法或固定搭配）\nSpeaker 2: 简短、自然、语义完整的中文例句，贴近生活或职场，使用简单词汇。\nSpeaker 1: 上述中文例句的准确、自然英文翻译，必须使用该单词（允许必要的语法屈折变化）。\n第一行只写英式、美式国际音标，英式在前，美式在后，不加UK或US标签。两种音标相同也必须分别标出；按当前词性及词义选择准确读音，保留重音符号，不用中文谐音。第二行仅重复单词3次，不再增加第二组单词重复。多义词的每组解释与例句独立，覆盖主要用法。严格保持每组五行的顺序和Speaker标签，不输出标题、编号、Markdown代码围栏、说明或任何其他内容。\n示例：\nSpeaker 1: /ˈtreɪtə/ ,/ˈtreɪtər/\nSpeaker 1: \"Traitor\",\"Traitor\",\"Traitor\"\nSpeaker 2: 名词，叛徒；卖国贼。\nSpeaker 2: 他背叛了朋友，是个叛徒。\nSpeaker 1: He is a traitor who betrayed his friends.\nSpeaker 1: /dɪˈpɪkts/ ,/dɪˈpɪkts/\nSpeaker 1: \"Depicts\",\"Depicts\",\"Depicts\"\nSpeaker 2: 动词第三人称单数，描绘；刻画。\nSpeaker 2: 这本书描绘了战争的恐怖。\nSpeaker 1: The book depicts the horror of war.\nSpeaker 1: /ˈderəlɪkt/ ,/ˈderəlɪkt/\nSpeaker 1: \"Derelict\",\"Derelict\",\"Derelict\"\nSpeaker 2: 形容词，荒废的；破败的。\nSpeaker 2: 那栋老房子已被废弃。\nSpeaker 1: The old house is now derelict.\nSpeaker 1: /ˈderəlɪkt/ ,/ˈderəlɪkt/\nSpeaker 1: \"Derelict\",\"Derelict\",\"Derelict\"\nSpeaker 2: 名词，被遗弃的人；流浪者（可能带贬义）。\nSpeaker 2: 警察帮助了那位流浪者。\nSpeaker 1: The police helped the derelict.";

export function parseListening(text: string, settings: PlaybackSettings) {
  const lines = text.split(/\r?\n/).map((raw, index) => {
    const match = raw.match(/^\s*Speaker\s*([12])\s*[:：]\s*/i);
    return { index, speaker: match?.[1] as "1" | "2" | undefined,
      body: raw.slice(match?.[0].length ?? 0).trim() };
  }).filter(row => row.body && !/^\s*```/.test(row.body));
  const ipaPattern = /^\/[^/]+\/\s*[,，]\s*\/[^/]+\/$/;
  const repeated = (body: string, count: number) => {
    const parts = body.split(/[,，]/).map(p => p.trim().replace(/^["“]|["”]$/g, ""));
    return parts.length === count && !!parts[0] && parts.every(p => p === parts[0]) ? parts[0] : undefined;
  };
  const items: AudioItem[] = [];
  let groups = 0, unmatched = 0;
  for (let i = 0; i < lines.length;) {
    // Accept saved six-line scripts but omit their second repeated-word line.
    const legacy = lines.slice(i, i + 6);
    const oldWord = legacy[1] && repeated(legacy[1].body, 3);
    const old = legacy.length === 6 && oldWord && repeated(legacy[3].body, 6) === oldWord;
    const block = old ? legacy.filter((_, n) => n !== 3) : lines.slice(i, i + 5);
    const word = block[1] && repeated(block[1].body, 3);
    if (block.length === 5 && ipaPattern.test(block[0].body) &&
        block.map(row => row.speaker).join("") === "11221" && word) {
      const group = "custom-group-" + block[0].index;
      const types = ["ipaUK", "listenWord3", "listenMeaning", "listenExampleZh", "listenExampleEn"];
      block.forEach((row, j) => {
        const item = audioItem("custom-" + row.index, row.body,
          j === 2 || j === 3 ? "zh-CN" : settings.accent, types[j], settings, group, row.speaker);
        items.push({ ...item, speechText: j === 0 ? "" : j === 1 ? word : row.body,
          repeatCount: j === 1 ? 3 : 1,
          repeatPauseMs: settings.gap, pauseAfterMs: j === 4 ? settings.wordGap : settings.gap });
      });
      groups++;
      i += old ? 6 : 5;
    } else {
      const row = lines[i++];
      const zh = /\p{Script=Han}/u.test(row.body);
      const ipa = ipaPattern.test(row.body);
      items.push({ ...audioItem("custom-" + row.index, row.body, zh ? "zh-CN" : settings.accent,
        ipa ? "ipaUK" : zh ? "customZh" : "customEn", settings, undefined, row.speaker),
        ...(ipa ? { speechText: "" } : {}) });
      unmatched++;
    }
  }
  return { items, groups, unmatched };
}
