import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { dirname, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { validateResources } from "./validate-resources.mjs";

const DEFAULT_REPO_URL = "https://github.com/seki999/cet4-visual-vocabulary.git";
const DEFAULT_LOCAL_CANDIDATE = resolve("..", "cet4-visual-vocabulary");

function sha256File(filePath) {
  return createHash("sha256").update(readFileSync(filePath)).digest("hex");
}

function walkFiles(dir, baseDir = dir) {
  const out = new Map();
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir)) {
    const full = resolve(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      for (const [k, v] of walkFiles(full, baseDir)) out.set(k, v);
    } else if (stat.isFile()) {
      const rel = relative(baseDir, full).replace(/\\/g, "/");
      if (rel === "data/sync-meta.json") continue;
      out.set(rel, sha256File(full));
    }
  }
  return out;
}

function resolveUpstreamSource(sourceArg, branch = "main") {
  if (sourceArg && existsSync(sourceArg)) {
    return { repoDir: resolve(sourceArg), mode: "local" };
  }
  if (!sourceArg && existsSync(resolve(DEFAULT_LOCAL_CANDIDATE, "public/data/manifest.json"))) {
    return { repoDir: DEFAULT_LOCAL_CANDIDATE, mode: "local" };
  }
  const repoUrl = sourceArg || DEFAULT_REPO_URL;
  const upstreamDir = resolve(".upstream-web");
  if (existsSync(resolve(upstreamDir, ".git"))) {
    execFileSync("git", ["-C", upstreamDir, "fetch", "origin", branch], {
      stdio: "inherit",
    });
    execFileSync("git", ["-C", upstreamDir, "checkout", "-f", `origin/${branch}`], {
      stdio: "inherit",
    });
  } else {
    rmSync(upstreamDir, { recursive: true, force: true });
    execFileSync(
      "git",
      ["clone", "--depth", "1", "--branch", branch, repoUrl, upstreamDir],
      { stdio: "inherit" },
    );
  }
  return { repoDir: upstreamDir, mode: "remote", repoUrl };
}

function readGitSha(repoDir) {
  try {
    return execFileSync("git", ["-C", repoDir, "rev-parse", "HEAD"], {
      encoding: "utf8",
    }).trim();
  } catch {
    return "unknown";
  }
}

export function syncFromWeb({ source, branch = "main", targetPublic = resolve("public") } = {}) {
  const upstream = resolveUpstreamSource(source, branch);
  const srcPublic = resolve(upstream.repoDir, "public");
  if (!existsSync(resolve(srcPublic, "data/manifest.json"))) {
    throw Error(`源仓库缺少 public/data/manifest.json：${srcPublic}`);
  }

  const before = walkFiles(targetPublic);
  const syncDirs = ["data", "images"];
  const srcFiles = new Map();
  for (const dir of syncDirs) {
    const fullSrc = resolve(srcPublic, dir);
    if (!existsSync(fullSrc)) continue;
    for (const [rel, hash] of walkFiles(fullSrc, srcPublic)) {
      srcFiles.set(rel, hash);
    }
  }

  const added = [];
  const updated = [];
  const removed = [];

  for (const [rel, hash] of srcFiles) {
    const prevHash = before.get(rel);
    const dest = resolve(targetPublic, rel);
    if (!prevHash) {
      mkdirSync(dirname(dest), { recursive: true });
      cpSync(resolve(srcPublic, rel), dest, { force: true });
      added.push(rel);
    } else if (prevHash !== hash) {
      mkdirSync(dirname(dest), { recursive: true });
      cpSync(resolve(srcPublic, rel), dest, { force: true });
      updated.push(rel);
    }
  }

  for (const rel of before.keys()) {
    if ((rel.startsWith("data/") || rel.startsWith("images/")) && !srcFiles.has(rel)) {
      rmSync(resolve(targetPublic, rel), { force: true });
      removed.push(rel);
    }
  }

  const validation = validateResources(targetPublic);
  if (validation.errors.length > 0) {
    throw Error(`同步后资源校验失败：\n${validation.errors.join("\n")}`);
  }

  const commitSha = readGitSha(upstream.repoDir);
  const meta = {
    sourceRepository: upstream.repoUrl || "https://github.com/seki999/cet4-visual-vocabulary",
    sourceBranch: branch,
    sourceCommitSha: commitSha,
    syncedAt: new Date().toISOString(),
    summary: {
      lists: validation.lists,
      words: validation.total,
      images: validation.images,
      learningFiles: validation.learningFiles,
      memoryFiles: validation.memoryFiles,
      visualFiles: validation.visualFiles,
    },
    changes: {
      addedCount: added.length,
      updatedCount: updated.length,
      removedCount: removed.length,
      added: added.slice(0, 100),
      updated: updated.slice(0, 100),
      removed: removed.slice(0, 100),
    },
  };

  writeFileSync(
    resolve(targetPublic, "data/sync-meta.json"),
    JSON.stringify(meta, null, 2) + "\n",
    "utf8",
  );

  return { meta, validation };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  const args = process.argv.slice(2);
  let source;
  let branch = "main";
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--source" && args[i + 1]) source = args[++i];
    if (args[i] === "--branch" && args[i + 1]) branch = args[++i];
  }
  try {
    const { meta } = syncFromWeb({ source, branch });
    console.log("CET-4 Web -> Android 同步与校验完成：");
    console.log(JSON.stringify(meta, null, 2));
  } catch (e) {
    console.error(e instanceof Error ? e.message : String(e));
    process.exitCode = 1;
  }
}
