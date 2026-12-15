import JSZip from "jszip";
import { getRecording, saveRecordings } from "./capture";
import { parseLearningBackup, type ProgressData } from "./progress";
import { playbackDefaults, type PlaybackSettings } from "./types";

export function parsePlaybackSettings(
  value: unknown,
): PlaybackSettings | undefined {
  if (value === undefined) return;
  if (!value || typeof value !== "object") throw Error("朗读设置无效。");
  const row = value as PlaybackSettings;
  const number = (n: number, min: number, max: number) => {
    if (!Number.isFinite(n) || n < min || n > max)
      throw Error("朗读设置数值超出范围。");
    return n;
  };
  if (
    !row.speakers ||
    !row.filters ||
    !["en-US", "en-GB"].includes(row.accent) ||
    !["none", "word", "list", "multiList"].includes(row.loop) ||
    !["all", "1", "2"].includes(row.role)
  )
    throw Error("朗读设置格式无效。");
  const speakers = { ...playbackDefaults.speakers };
  for (const id of ["1", "2"] as const) {
    const s = row.speakers[id];
    if (!s || typeof s.voice !== "string") throw Error("角色语音设置无效。");
    speakers[id] = {
      voice: s.voice,
      rate: number(s.rate, 0.5, 2),
      volume: number(s.volume, 0, 1),
    };
  }
  if (
    typeof row.filters.exclude !== "string" ||
    row.filters.exclude.length > 10000
  )
    throw Error("过滤文本过长。");
  return {
    speakers,
    accent: row.accent,
    repeat: Math.round(number(row.repeat, 1, 10)),
    gap: number(row.gap, 0, 10000),
    wordGap: number(row.wordGap, 0, 10000),
    loop: row.loop,
    role: row.role,
    shuffle: !!row.shuffle,
    hiddenText: !!row.hiddenText,
    english: !!row.english,
    chinese: !!row.chinese,
    enabled: Object.fromEntries(
      Object.entries(row.enabled ?? {}).filter(
        ([key, value]) =>
          /^[a-zA-Z][\w-]*$/.test(key) && typeof value === "boolean",
      ),
    ),
    filters: {
      ipa: !!row.filters.ipa,
      brackets: !!row.filters.brackets,
      symbols: !!row.filters.symbols,
      exclude: row.filters.exclude,
    },
  };
}
export async function exportBackup(
  data: ProgressData,
  settings: PlaybackSettings,
  theme: "light" | "dark",
) {
  const zip = new JSZip();
  zip.file(
    "progress.json",
    JSON.stringify({ ...data, settings, theme }, null, 2),
  );
  for (const row of data.practice.slice(-100)) {
    const blob = await getRecording(row.id);
    if (blob) zip.file("recordings/" + row.id + ".audio", blob);
  }
  const blob = await zip.generateAsync({ type: "blob" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "cet4-learning-backup.zip";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export async function importBackup(
  file: File,
  validIds: Set<string>,
  current: ProgressData,
) {
  if (file.size > 100 * 1024 * 1024) throw Error("备份超过 100 MB。");
  let text: string, zip: JSZip | undefined;
  if (file.name.toLowerCase().endsWith(".zip")) {
    zip = await JSZip.loadAsync(file);
    const entry = zip.file("progress.json");
    if (!entry) throw Error("ZIP 中缺少 progress.json。");
    text = await entry.async("string");
  } else text = await file.text();
  const incoming = parseLearningBackup(text, validIds);
  const settings = parsePlaybackSettings(JSON.parse(text).settings);
  const theme = JSON.parse(text).theme;
  if (theme !== undefined && theme !== "light" && theme !== "dark")
    throw Error("主题设置无效。");
  for (const row of incoming.practice) {
    if (!/^[a-zA-Z0-9-]{1,100}$/.test(row.id))
      throw Error("练习记录 ID 无效。");
  }
  let bytes = 0;
  const recordings: { id: string; blob: Blob }[] = [];
  if (zip)
    for (const row of incoming.practice.slice(-100)) {
      const entry = zip.file("recordings/" + row.id + ".audio");
      if (!entry) continue;
      const blob = await entry.async("blob");
      bytes += blob.size;
      if (blob.size > 10 * 1024 * 1024 || bytes > 100 * 1024 * 1024)
        throw Error("录音数据超过容量限制。");
      recordings.push({ id: row.id, blob });
    }
  if (recordings.length) await saveRecordings(recordings);
  const words = { ...current.words };
  for (const [id, row] of Object.entries(incoming.words))
    if (!words[id] || row.last >= words[id].last) words[id] = row;
  const merge = <T extends { id: string; at: number }>(a: T[], b: T[]) =>
    [...new Map([...a, ...b].map((row) => [row.id, row])).values()].sort(
      (a, b) => a.at - b.at,
    );
  return {
    data: {
      schemaVersion: 1 as const,
      words,
      positions: { ...current.positions, ...incoming.positions },
      practice: merge(current.practice, incoming.practice).slice(-2000),
      exams: merge(current.exams, incoming.exams).slice(-300),
    },
    settings,
    theme: theme as "light" | "dark" | undefined,
  };
}
