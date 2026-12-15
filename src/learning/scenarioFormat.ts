import { audioItem } from "./data";
import type { AudioItem, PlaybackSettings } from "./types";

export const scenarioTypes = ["sceneWord", "sceneMeaning", "sceneContext", "sceneFirstEn", "sceneTranslation", "sceneSecondEn", "customEn", "customZh"];
export const scenarioPrompt = "当我输入一个或多个英语单词时，请按照以下规则，为每个单词生成多场景中英双语学习内容，用于英语听力训练、单词记忆和口语学习。\n\n一、基础词汇讲解\n每个单词首先输出以下两行：\nSpeaker 1: \"英语单词\"\nSpeaker 2: 词性，中文主要释义。\n如果单词具有多个常用词性或含义，应在后续场景中自然体现。\n\n二、多场景内容生成\n为每个单词生成7个不同的使用场景。场景可以从日常生活、职场商务、新闻报道、旅游出行、学校教育、科学技术、自然环境、社交活动、历史文化、体育运动、医疗健康、影视故事、紧急事件、TOEIC考试等类别中灵活选择。根据实际词义选择，不要生硬套用。至少一个场景符合TOEIC考试的语言风格，并在中文场景名称中明确标注TOEIC。\n每个场景严格四行：\nSpeaker 2: 场景名称，以及简短的中文情境描述。\nSpeaker 1: 包含目标单词的自然英文例句。\nSpeaker 2: 对该英文例句的准确中文翻译。\nSpeaker 1: 再次朗读完全相同的英文例句。\n\n三、内容要求\n1. 每个单词必须生成7个不同的场景。\n2. 每个英文例句必须包含目标单词或其合理的语法变形。\n3. 场景、句型和固定搭配尽量不重复。\n4. 充分体现不同词性、常见含义及固定搭配。\n5. 英文自然，符合母语者的实际表达习惯。\n6. 英文例句通常8至25个单词。\n7. 难度以CEFR B1至C1为主，由简单到复杂。\n8. 优先使用具有画面感、故事性和记忆点的内容。\n9. 中文翻译准确、自然，不机械直译。\n10. 输入重复单词自动去重，保留原始顺序。\n11. 多义词的常见含义合理分配到不同场景。\n12. 不为凑足场景而使用不自然的英文表达。\n\n四、严格输出格式\nSpeaker 1 只负责英文，Speaker 2 只负责中文。每行必须以 Speaker 1: 或 Speaker 2: 开头。每个单词共30行（2行基础讲解加28行场景内容）。不输出Markdown标题、表格、代码块、分隔线、额外说明、国际音标或无关文字。不省略任何场景。直接输出可供双语朗读程序解析的纯文本。\n\n示例：\nSpeaker 1: \"volcano\"\nSpeaker 2: 名词，火山。\nSpeaker 2: 场景一：旅游观光，游客正在参观一座休眠火山。\nSpeaker 1: We visited a dormant volcano during our trip to Japan.\nSpeaker 2: 我们在日本旅行期间参观了一座休眠火山。\nSpeaker 1: We visited a dormant volcano during our trip to Japan.\nSpeaker 2: 场景二：突发新闻，火山突然喷发。\nSpeaker 1: The volcano erupted without warning early this morning.\nSpeaker 2: 今天清晨，这座火山毫无预警地喷发了。\nSpeaker 1: The volcano erupted without warning early this morning.\nSpeaker 2: 场景三：科学研究，科学家正在监测火山活动。\nSpeaker 1: Scientists are monitoring the active volcano for signs of an eruption.\nSpeaker 2: 科学家正在监测这座活火山，寻找喷发的迹象。\nSpeaker 1: Scientists are monitoring the active volcano for signs of an eruption.\nSpeaker 2: 场景四：紧急避难，居民收到撤离通知。\nSpeaker 1: Residents living near the volcano were ordered to evacuate immediately.\nSpeaker 2: 居住在火山附近的居民被要求立即撤离。\nSpeaker 1: Residents living near the volcano were ordered to evacuate immediately.\nSpeaker 2: 场景五：学校教育，老师正在讲解火山的形成。\nSpeaker 1: Our teacher explained how a volcano forms beneath the Earth's surface.\nSpeaker 2: 老师解释了火山是如何在地球表面下方形成的。\nSpeaker 1: Our teacher explained how a volcano forms beneath the Earth's surface.\nSpeaker 2: 场景六：冒险故事，探险队发现了一个神秘洞穴。\nSpeaker 1: The explorers discovered a hidden cave at the foot of the volcano.\nSpeaker 2: 探险者在火山脚下发现了一个隐藏的洞穴。\nSpeaker 1: The explorers discovered a hidden cave at the foot of the volcano.\nSpeaker 2: 场景七：TOEIC商务通知，航空公司发布航班变更通知。\nSpeaker 1: Several flights have been canceled due to ash from a nearby volcano.\nSpeaker 2: 由于附近火山喷出的火山灰，多个航班已被取消。\nSpeaker 1: Several flights have been canceled due to ash from a nearby volcano.";

export interface ParsedScene {
  name: string;
  ids: string[];
  number: number;
}
export interface ParsedScenarioWord {
  word: string;
  group: string;
  scenes: ParsedScene[];
}
export function parseScenarios(text: string, settings: PlaybackSettings) {
  const lines = text.split(/\r?\n/).map((raw, index) => {
    const match = raw.match(/^\s*Speaker\s*([12])\s*[:：]\s*/i);
    return { index, speaker: match?.[1] as "1" | "2" | undefined,
      body: raw.slice(match?.[0].length ?? 0).trim() };
  }).filter(row => row.body && !row.body.startsWith("```"));
  const items: AudioItem[] = [];
  const words: ParsedScenarioWord[] = [];
  let groups = 0, unmatched = 0, mismatches = 0, missingToeic = 0;
  for (let i = 0; i < lines.length;) {
    const block = lines.slice(i, i + 30);
    const word = block[0].body.replace(/^["“]|["”]$/g, "");
    if (block.length === 30 && block.map(row => row.speaker).join("") === "12" + "2121".repeat(7) &&
        /^[a-zA-Z][a-zA-Z'’ -]*$/.test(word) &&
        block.slice(2).filter((_, j) => j % 4 === 0).every(row => /^场景/.test(row.body))) {
      const group = "scenario-group-" + block[0].index;
      const scenes: ParsedScene[] = [];
      for (let j = 0; j < 7; j++) {
        const scene = block.slice(2 + j * 4, 6 + j * 4);
        scenes.push({ name: scene[0].body, number: j + 1, ids: scene.map(row => "custom-" + row.index) });
        if (scene[1].body !== scene[3].body) mismatches++;
      }
      if (!scenes.some(scene => /TOEIC|托业/i.test(scene.name))) missingToeic++;
      words.push({ word, group, scenes });
      block.forEach((row, j) => {
        const type = j === 0 ? "sceneWord" : j === 1 ? "sceneMeaning" :
          ["sceneContext", "sceneFirstEn", "sceneTranslation", "sceneSecondEn"][(j - 2) % 4];
        items.push({
          ...audioItem("custom-" + row.index, row.body, row.speaker === "2" ? "zh-CN" : settings.accent, type, settings, group, row.speaker),
          speechText: j === 0 ? word : row.body, repeatCount: 1,
          pauseAfterMs: j === 29 ? settings.wordGap : settings.gap,
        });
      });
      groups++;
      i += 30;
    } else {
      const row = lines[i++];
      const zh = row.speaker === "2" || (!row.speaker && /\p{Script=Han}/u.test(row.body));
      items.push(audioItem("custom-" + row.index, row.body, zh ? "zh-CN" : settings.accent, zh ? "customZh" : "customEn", settings, undefined, row.speaker));
      unmatched++;
    }
  }
  return { items, groups, unmatched, words, mismatches, missingToeic };
}
