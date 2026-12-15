import { audioItem } from "./data";
import editorialReplacements from "./rootsEditorialPhrases.json";
import type { AudioItem, PlaybackSettings } from "./types";

export const rootsTypes = ["rootsWord3", "rootsExplanation", "customEn", "customZh"];
export const rootsPrompt = "当我提供一组英语单词时，请你作为一名专业的英语词根词缀教学专家，按照输入顺序，逐个讲解每个单词的词性、中文含义、词根、前缀、后缀、词源及记忆方法。\n\n每个单词严格按照以下三行对话格式输出：\nSpeaker 1: /美式国际音标/\nSpeaker 1: \"单词\"\nSpeaker 2: 词性，中文含义。词根词缀拆解及含义。单词的构成逻辑。词源解释。同根词或相关单词联想。简明记忆方法。\n\n具体要求：\n1. Speaker 1 只朗读英文单词，只朗读一次，使用英文双引号和英文逗号。\n2. Speaker 2 使用自然、通俗易懂的中文进行讲解。\n3. 如果单词包含前缀、词根或后缀，分别说明其拼写、含义及构词作用。\n4. 解释各个组成部分如何结合形成单词的整体含义。\n5. 根据单词有据可查的构词、词源、词形、搭配或记忆方法，选择适用的知识讲解。\n6. 尽可能提供2至3个常见同根词或使用相同词缀的单词，并说明中文含义。\n7. 如果无法找到实用的同根词，可以提供相关词汇，但必须明确区分同根词和相关词。\n8. 最后提供一个简单、生动、容易记忆的联想方法。\n9. 历史来源使用查证过的信息；记忆方法用“可以联想……”自然引入。只输出单词的实际讲解，省略编写提醒、方法说明和自我评价。\n10. 对于存在多个常用含义的单词，说明这些含义之间的联系。\n11. 每个单词的中文讲解控制在80至180个汉字左右，适合通过声音反复收听和记忆。\n12. 讲解时尽量使用自然的口语表达，避免大量特殊符号影响语音朗读。\n13. 严格保持每个单词三行的格式，不得增加额外的 Speaker 行。\n14. 保持输入单词和义项的原始顺序，不遗漏任何记录。同一单词再次出现时，只讲本条义项和搭配，省略第一次已经讲过的构词、词源和公共说明；后续义项可简短于80字。\n15. 不输出标题、编号、表格、Markdown标记、开场白、总结或其他无关内容。\n16. 每组第一行显示美式国际音标（仅显示不朗读），后面为单词和中文讲解，不需要例句。\n直接输出可供双人语音朗读程序使用的纯文本内容。\n\n示例：\nSpeaker 1: /prɪˈdɪkt/\nSpeaker 1: \"predict\"\nSpeaker 2: 动词，预测，预言。前缀 pre 表示提前，词根 dict 表示说。提前说出将要发生的事情，就是预测。同根词有 dictate、contradict。记住提前说就是预测。";

export function normalizeRootsText(text: string) {
  for (const [phrase, replacement] of editorialReplacements) {
    text = text.replaceAll(phrase, replacement);
  }
  return text;
}

export function parseRoots(text: string, settings: PlaybackSettings, phonetics: Record<string, string> = {}) {
  const lines = normalizeRootsText(text).split(/\r?\n/).flatMap((raw, index) => {
    const match = raw.match(/^\s*Speaker\s*([12])\s*[:：]\s*/i);
    const body = raw.slice(match?.[0].length ?? 0).trim();
    return body && !body.startsWith("```") ? [{ index, speaker: match?.[1] as "1" | "2" | undefined, body }] : [];
  });
  const ipa = /^(?:\[[^\]]+\]|\/[^/]+\/)$/;
  const items: AudioItem[] = [];
  let groups = 0, unmatched = 0;
  for (let i = 0; i < lines.length;) {
    const explicitIpa = lines[i].speaker === "1" && ipa.test(lines[i].body) ? lines[i] : undefined;
    const offset = explicitIpa ? 1 : 0;
    const first = lines[i + offset], second = lines[i + offset + 1];
    const parts = first?.body.split(/[,，]/).map(part => part.trim().replace(/^["“]|["”]$/g, "")) ?? [];
    const word = parts[0];
    if (first?.speaker === "1" && second?.speaker === "2" && [1,3].includes(parts.length) && word && parts.every(part => part === word)) {
      const group = "roots-group-" + first.index;
      const pronunciation = explicitIpa?.body ?? phonetics[word.toLowerCase()];
      if (pronunciation) items.push({ ...audioItem("custom-ipa-" + first.index, pronunciation, settings.accent, "ipaUS", settings, group, "1"), speechText: "", repeatCount: 1 });
      items.push({ ...audioItem("custom-" + first.index, `"${word}"`, settings.accent, "rootsWord3", settings, group, "1"), speechText: word, repeatCount: 1 },
        { ...audioItem("custom-" + second.index, second.body, "zh-CN", "rootsExplanation", settings, group, "2"), repeatCount: 1, pauseAfterMs: settings.wordGap });
      groups++; i += offset + 2;
    } else {
      const row = lines[i++], zh = /\p{Script=Han}/u.test(row.body);
      items.push({ ...audioItem("custom-" + row.index, row.body, zh ? "zh-CN" : settings.accent, ipa.test(row.body) ? "ipaUS" : zh ? "customZh" : "customEn", settings, undefined, row.speaker), ...(ipa.test(row.body) ? {speechText:""} : {}) });
      unmatched++;
    }
  }
  return { items, groups, unmatched };
}
