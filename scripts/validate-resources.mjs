import { readFileSync, existsSync, realpathSync } from "node:fs";
import { resolve, relative, isAbsolute } from "node:path";
import { pathToFileURL } from "node:url";

const MEMORY_MODES = ["listening", "roots", "dialogue", "scenarios"];

export function validateResources(root = resolve("public")) {
  const errors = [];
  const warnings = [];
  const ids = new Set();
  let total = 0;
  let images = 0;
  let missingImages = 0;
  let learningFiles = 0;
  let memoryFiles = 0;
  let visualFiles = 0;

  const inside = (path, prefix) => {
    if (
      typeof path !== "string" ||
      !path.startsWith(prefix) ||
      path.includes("\\") ||
      path.includes("..") ||
      /[?#:]/.test(path)
    ) {
      throw Error(`非法资源路径 ${path}`);
    }
    const full = resolve(root, path);
    if (!existsSync(full)) {
      throw Error(`资源不存在 ${path}`);
    }
    const r = relative(realpathSync(root), realpathSync(full));
    if (r.startsWith("..") || isAbsolute(r)) {
      throw Error(`资源越界 ${path}`);
    }
    return full;
  };

  const readJson = (p) =>
    JSON.parse(readFileSync(p, "utf8").replace(/^\uFEFF/, ""));

  const manifest = readJson(inside("data/manifest.json", "data/"));
  if (!Array.isArray(manifest.lists) || !manifest.lists.length) {
    throw Error("manifest 没有 List");
  }

  const listIds = new Set();
  for (const entry of manifest.lists) {
    try {
      if (listIds.has(entry.id)) throw Error(`重复 List ID ${entry.id}`);
      listIds.add(entry.id);
      const list = readJson(inside(entry.file, "data/"));
      if (
        list.id !== entry.id ||
        !Array.isArray(list.items) ||
        list.items.length !== entry.count ||
        !list.items.length
      ) {
        throw Error(`${entry.id} ID/数量不匹配或空 List`);
      }

      for (const w of list.items) {
        if (!w.id || ids.has(w.id)) throw Error(`无效或重复词汇 ID ${w.id}`);
        ids.add(w.id);
        for (const key of [
          "word",
          "meaning",
          "partOfSpeech",
          "sourceKey",
          "notes",
        ]) {
          if (typeof w[key] !== "string") throw Error(`${w.id} 缺少 ${key}`);
        }
        for (const [key, keys] of [
          ["ipa", ["uk", "us"]],
          ["collocation", ["en", "zh"]],
          ["example", ["en", "zh"]],
        ]) {
          for (const k of keys) {
            if (typeof w[key]?.[k] !== "string") {
              throw Error(`${w.id} 缺少 ${key}.${k}`);
            }
          }
        }
        if (!Array.isArray(w.images) || !Array.isArray(w.tags)) {
          throw Error(`${w.id} 图片/标签非数组`);
        }
        if (!w.images.length) {
          missingImages++;
          warnings.push(`${entry.id}/${w.id} 无图片，允许`);
        }
        for (const picture of w.images) {
          if (!existsSync(resolve(root, picture.src))) {
            throw Error(`${w.id} 引用图片不存在：${picture.src}`);
          }
          inside(picture.src, `images/${entry.id}/`);
          images++;
        }
      }
      total += list.items.length;

      // Validate learning data (if present)
      const learningRel = `data/learning/${entry.id}.json`;
      if (existsSync(resolve(root, learningRel))) {
        const learning = readJson(inside(learningRel, "data/learning/"));
        if (
          learning.schemaVersion !== 1 ||
          learning.listId !== entry.id ||
          !Array.isArray(learning.roots) ||
          !Array.isArray(learning.dialogues) ||
          !Array.isArray(learning.scenarios) ||
          !Array.isArray(learning.toeic)
        ) {
          throw Error(`${learningRel} 格式无效`);
        }
        learningFiles++;
      } else {
        warnings.push(`缺少扩展学习数据 ${learningRel}`);
      }

      // Validate memory texts (listening, roots, dialogue, scenarios)
      for (const mode of MEMORY_MODES) {
        const memRel = `data/memory/${entry.id}/${mode}.txt`;
        if (existsSync(resolve(root, memRel))) {
          const content = readFileSync(
            inside(memRel, `data/memory/${entry.id}/`),
            "utf8",
          ).trim();
          if (!/^\s*Speaker\s*1\s*[:：]/i.test(content)) {
            throw Error(`${memRel} 缺少 Speaker 1 开头`);
          }
          memoryFiles++;
        } else {
          warnings.push(`缺少六维记忆脚本 ${memRel}`);
        }
      }

      // Validate 3D visual JSON
      const visualRel = `data/visual/${entry.id}.json`;
      if (existsSync(resolve(root, visualRel))) {
        const visual = readJson(inside(visualRel, "data/visual/"));
        if (!Array.isArray(visual.words) || !visual.words.length) {
          throw Error(`${visualRel} 缺少 words 数组`);
        }
        visualFiles++;
      } else {
        warnings.push(`缺少动态可视化数据 ${visualRel}`);
      }
    } catch (e) {
      errors.push(e instanceof Error ? e.message : String(e));
    }
  }

  if (total !== manifest.total) {
    errors.push(`manifest.total=${manifest.total}，实际 ${total}`);
  }

  return {
    errors,
    warnings,
    total,
    lists: manifest.lists.length,
    images,
    missingImages,
    learningFiles,
    memoryFiles,
    visualFiles,
  };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  try {
    const r = validateResources();
    r.warnings.forEach((w) => console.warn("WARN:", w));
    console.log(
      JSON.stringify({ ...r, warnings: r.warnings.length }, null, 2),
    );
    if (r.errors.length) process.exitCode = 1;
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  }
}
