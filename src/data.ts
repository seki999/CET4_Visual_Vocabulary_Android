import { asset, type List, type Manifest } from "./types";

let cachedLists: Promise<List[]> | undefined;

export async function loadLibrary(forceReload = false): Promise<List[]> {
  if (!forceReload && cachedLists) return cachedLists;
  const loader = (async () => {
    const response = await fetch(asset("data/manifest.json"));
    if (!response.ok) throw Error("无法读取内置词库清单");
    const manifest = (await response.json()) as Manifest;
    if (!Array.isArray(manifest.lists) || !manifest.lists.length) {
      throw Error("内置词库清单为空");
    }
    return Promise.all(
      manifest.lists.map(async (entry) => {
        const res = await fetch(asset(entry.file));
        if (!res.ok) throw Error(`无法读取 ${entry.title}`);
        return res.json() as Promise<List>;
      }),
    );
  })();
  cachedLists = loader.catch((err) => {
    cachedLists = undefined;
    throw err;
  });
  return cachedLists;
}

export function safePosition(
  list: List,
  savedIndex = 0,
  savedWordId = "",
): number {
  if (!list.items.length) return 0;
  if (savedWordId) {
    const byId = list.items.findIndex((item) => item.id === savedWordId);
    if (byId >= 0) return byId;
  }
  const n = Number.isFinite(savedIndex) ? Math.trunc(savedIndex) : 0;
  return Math.max(0, Math.min(list.items.length - 1, n));
}
