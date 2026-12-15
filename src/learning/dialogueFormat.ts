import { audioItem } from "./data";
import type { AudioItem, PlaybackSettings } from "./types";

export const dialogueTypes = ["dialogueWord3", "dialogueMeaning", "dialogueCollocationZh", "dialogueCollocationEn", "dialogueContextZh", "dialogueQuestionEn", "dialogueAnswerEn", "customEn", "customZh"];
export const dialoguePrompt = "核心指令 (Core Instructions)\n1. 多义词拆解\n若一个单词有多个核心词义，必须为每个词义生成独立模块。只选择现代英语、日常英语、商务英语及 TOEIC 中较常见的核心词义，不需要过于生僻、古老或专业性过强的词义。按输入顺序处理所有单词，不遗漏。\n2. 语言分工\nSpeaker 1 仅输出英语内容：美式发音国际音标、单词（只读一次）、英语惯用法、固定用法、常用搭配和情景对话英文部分。\nSpeaker 2 仅输出中文内容：中文核心意思（不输出词性标记）、惯用法和搭配中文意思、情景对话中文翻译。\n3. 惯用法与常用搭配\n针对当前词义提供2～4个最实用、最常见的搭配或惯用法。优先选择TOEIC、商务、日常高频搭配，以及固定介词搭配、动词加名词、形容词加名词、副词加形容词、固定句型和常见语法结构。不要为了凑数量加入生僻、过时或低频搭配。中英文搭配顺序一一对应，避免同一组中重复相同搭配或相同中文解释。\n格式：\nSpeaker 2: 申请庇护；寻求庇护；给予某人庇护\nSpeaker 1: apply for asylum; seek asylum; grant someone asylum\n4. 对话约束\nSpeaker 2 先给出中文问答翻译作为语境引导，用斜杠分隔问答。Speaker 1 随后分别给出英语提问和回答。英语回答必须包含目标单词（允许必要的语法屈折变化），与当前核心词义一致，体现自然用法，总长度不超过7个英语单词，表达自然、现代、常见。\n输出格式：每个核心词义严格8行，不输出标题、开场白、编号、Markdown围栏或额外解释。\nSpeaker 1: [美式发音国际音标]\nSpeaker 1: 单词\nSpeaker 2: 中文核心意思（不输出词性）\nSpeaker 2: 搭配1中文意思；搭配2中文意思；搭配3中文意思\nSpeaker 1: 英语搭配1; 英语搭配2; 英语搭配3\nSpeaker 2: 中文提问？/ 中文回答。\nSpeaker 1: 英语提问句？\nSpeaker 1: 包含目标词的英语回答句，7词以内\n每个核心词义分别使用以上八行结构，问答应直接衔接，避免不同义项照抄相同问答。\n示例：\nSpeaker 1: [əˈkaʊnt]\nSpeaker 1: account\nSpeaker 2: 账户；账目\nSpeaker 2: 开设账户；银行账户；记在某人的账上\nSpeaker 1: open an account; bank account; charge something to someone's account\nSpeaker 2: 我该如何付款？/ 请记在我的账上。\nSpeaker 1: How can I pay for this?\nSpeaker 1: Please charge it to my account.\nSpeaker 1: [əˈkaʊnt]\nSpeaker 1: account\nSpeaker 2: 解释；说明……的原因\nSpeaker 2: 解释某事；解释延误；解释差异\nSpeaker 1: account for something; account for the delay; account for the difference\nSpeaker 2: 什么原因导致了这次延误？/ 天气可以解释这次延误。\nSpeaker 1: What caused the delay?\nSpeaker 1: Weather can account for the delay.";

export function normalizeDialogueText(text: string) {
  return text.replace(/^(\s*Speaker\s*2\s*[:：]\s*)(?:(?:(?:adj|adv|vt|vi|n|v|prep|pron|conj|interj|num|art|aux)\.|(?:及物动词|不及物动词|形容词|副词|名词|动词|介词|代词|连词|感叹词|数词|冠词))\s*[,，、;；/＆&]?\s*)+/gim, "$1");
}

export function parseDialogue(text: string, settings: PlaybackSettings) {
  const lines = normalizeDialogueText(text).split(/\r?\n/).map((raw, index) => {
    const match = raw.match(/^\s*Speaker\s*([12])\s*[:：]\s*/i);
    return { index, speaker: match?.[1] as "1" | "2" | undefined,
      body: raw.slice(match?.[0].length ?? 0).trim() };
  }).filter(row => row.body && !row.body.startsWith("```"));
  const ipa = /^(?:\[[^\]]+\]|\/[^/]+\/)$/;
  const items: AudioItem[] = [];
  let groups = 0, unmatched = 0, longAnswers = 0;
  for (let i = 0; i < lines.length;) {
    const block = lines.slice(i, i + 8);
    const parts = block[1]?.body.split(/[,，]/).map(p => p.trim().replace(/^["“]|["”]$/g, "")) ?? [];
    const word = parts[0];
    if (block.length === 8 && ipa.test(block[0].body) &&
        block.map(row => row.speaker).join("") === "11221211" &&
        [1, 3].includes(parts.length) && word && parts.every(p => p === word)) {
      const group = "dialogue-group-" + block[0].index;
      const types = ["ipaUS", "dialogueWord3", "dialogueMeaning", "dialogueCollocationZh", "dialogueCollocationEn", "dialogueContextZh", "dialogueQuestionEn", "dialogueAnswerEn"];
      block.forEach((row, j) => {
        items.push({
          ...audioItem("custom-" + row.index, j === 1 ? `"${word}"` : row.body, row.speaker === "2" ? "zh-CN" : "en-US", types[j], settings, group, row.speaker),
          speechText: j === 0 ? "" : j === 1 ? word : j === 5 ? row.body.replace(/\s*\/\s*/g, "。 ") : row.body,
          repeatCount: 1, repeatPauseMs: settings.gap,
          pauseAfterMs: j === 7 ? settings.wordGap : settings.gap,
        });
      });
      if ((block[7].body.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu) ?? []).length > 7) longAnswers++;
      groups++;
      i += 8;
    } else {
      const row = lines[i++];
      const zh = row.speaker === "2" || (!row.speaker && /\p{Script=Han}/u.test(row.body));
      const isIpa = row.speaker === "1" && ipa.test(row.body);
      items.push({ ...audioItem("custom-" + row.index, row.body, zh ? "zh-CN" : "en-US",
        isIpa ? "ipaUS" : zh ? "customZh" : "customEn", settings, undefined, row.speaker),
        ...(isIpa ? { speechText: "" } : {}) });
      unmatched++;
    }
  }
  return { items, groups, unmatched, longAnswers };
}
