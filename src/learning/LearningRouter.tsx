import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { asset, type List } from "../types";
import { loadLibrary } from "../data";
import { modes, type AudioItem, type LearningData } from "./types";
import { useLearningProgress } from "./progress";
import { audioItem, loadLearningData } from "./data";
import { PlayerPanel, useLearningPlayer } from "./Player";
import {
  listeningPrompt,
  listeningTypes,
  parseListening,
} from "./listeningFormat";
import {
  rootsPrompt,
  rootsTypes,
  parseRoots,
  normalizeRootsText,
} from "./rootsFormat";
import {
  dialoguePrompt,
  dialogueTypes,
  parseDialogue,
  normalizeDialogueText,
} from "./dialogueFormat";
import { Dashboard, LearningReport } from "./Dashboard";
import { Speaking } from "./Speaking";
import { ScenarioLearning } from "./Scenarios";
import {
  parseScenarios,
  scenarioPrompt,
  scenarioTypes,
} from "./scenarioFormat";
import { ToeicPractice } from "./Toeic";
import "./learning.css";

const VisualRoots = lazy(() => import("../visual/VisualRoots"));

function RootsViews({ listId, visual }: { listId: string; visual: boolean }) {
  return (
    <nav className="roots-view-switch" aria-label="词根词缀记忆方式">
      <Link className={visual ? "" : "selected"} to={`/learn/${listId}/roots`}>
        文本朗读
      </Link>
      <Link
        className={visual ? "selected" : ""}
        to={`/learn/${listId}/roots-visual`}
      >
        3D 动态可视化记忆
      </Link>
    </nav>
  );
}

async function resources(listId: string) {
  const lists = await loadLibrary();
  if (!lists.some((entry) => entry.id === listId)) {
    throw Error("此 List 不存在。");
  }
  const data = await loadLearningData(listId);
  return { lists, data };
}

type MemoryMode = "listening" | "roots" | "dialogue" | "scenarios";

const modeNames: Record<MemoryMode, string> = {
  listening: "声音记忆",
  roots: "词根词缀",
  dialogue: "对话记忆",
  scenarios: "多场景记忆",
};

function parseMemoryText(
  mode: MemoryMode,
  rawText: string,
  settings: ReturnType<typeof useLearningProgress.getState>["settings"],
  phonetics: Record<string, string>,
  listId: string,
  listTitle: string,
) {
  const text =
    mode === "dialogue"
      ? normalizeDialogueText(rawText)
      : mode === "roots"
        ? normalizeRootsText(rawText)
        : rawText;
  const scenes =
    mode === "scenarios" ? parseScenarios(text, settings) : undefined;
  const parsed =
    mode === "listening"
      ? parseListening(text, settings)
      : mode === "roots"
        ? parseRoots(text, settings, phonetics)
        : mode === "dialogue"
          ? parseDialogue(text, settings)
          : scenes;

  const tagItems = (items: AudioItem[]) =>
    items.map((item) => ({
      ...item,
      id: `${listId}:${item.id}`,
      listId,
      title: item.displayText.replace(/^["“]|["”]$/g, "").slice(0, 36),
      subtitle: `${modeNames[mode]} · ${listTitle}`,
    }));

  if (parsed) {
    return {
      text,
      scenes,
      parsed,
      items: tagItems(parsed.items),
    };
  }
  let speaker: "1" | "2" = "1";
  const fallback = text.split(/\r?\n/).flatMap((raw, index) => {
    const match = raw.match(/^\s*Speaker\s*([12])\s*[:：]\s*/i);
    if (match) speaker = match[1] === "2" ? "2" : "1";
    const body = raw.slice(match?.[0].length ?? 0).trim();
    if (!body) return [];
    const ipa =
      /^(?:(?:UK|US)\s*)?\/[^/]+\/(?:\s*[,，·]?\s*(?:(?:UK|US)\s*)?\/[^/]+\/)*\s*$/i.test(
        body,
      );
    const zh = /\p{Script=Han}/u.test(body);
    return [
      audioItem(
        "custom-" + index,
        body,
        zh ? "zh-CN" : settings.accent,
        ipa ? "ipaUK" : zh ? "customZh" : "customEn",
        settings,
        undefined,
        match || /^\s*Speaker/i.test(text) ? speaker : zh ? "2" : "1",
      ),
    ];
  });
  return { text, scenes, parsed, items: tagItems(fallback) };
}

function CustomText({
  listId,
  mode,
  lists,
  words = [],
  phonetics = {},
}: {
  listId: string;
  mode: MemoryMode;
  lists: List[];
  words?: string[];
  phonetics?: Record<string, string>;
}) {
  const key = "cet4-android-custom-text:" + listId + ":" + mode;
  const [draft, setDraft] = useState<string | null>(() => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  });
  const [published, setPublished] = useState<string | null>(null);
  const [multiTexts, setMultiTexts] = useState<Record<string, string>>({});
  const [contentState, setContentState] = useState<
    "loading" | "available" | "missing" | "error"
  >("loading");
  const [error, setError] = useState("");
  const settings = useLearningProgress((state) => state.settings);
  const [sceneFilter, setSceneFilter] = useState(0);

  const currentList = lists.find((l) => l.id === listId);

  // Load current list memory text
  useEffect(() => {
    const request = new AbortController();
    void (async () => {
      try {
        const response = await fetch(asset(`data/memory/${listId}/${mode}.txt`), {
          signal: request.signal,
        });
        if (request.signal.aborted) return;
        if (response.status === 404) {
          setContentState("missing");
          return;
        }
        if (!response.ok) throw new Error("无法加载内置学习内容");
        const content = await response.text();
        if (request.signal.aborted) return;
        if (!/^\s*Speaker\s*1[:：]/i.test(content))
          throw new Error("内置学习内容格式无效");
        setPublished(content.trim());
        setContentState("available");
      } catch {
        if (!request.signal.aborted) setContentState("error");
      }
    })();
    return () => request.abort();
  }, [listId, mode]);

  // When multiList loop is active, preload selected Lists so playback crosses Lists natively!
  const targetMultiListIds = useMemo(() => {
    if (settings.loop !== "multiList") return [];
    const selected = settings.loopListIds ?? [];
    const valid = lists
      .map((l) => l.id)
      .filter((id) => selected.length === 0 || selected.includes(id));
    return valid.length ? valid : lists.map((l) => l.id);
  }, [settings.loop, settings.loopListIds, lists]);

  useEffect(() => {
    if (settings.loop !== "multiList" || !targetMultiListIds.length) return;
    const request = new AbortController();
    void (async () => {
      const loaded: Record<string, string> = {};
      await Promise.all(
        targetMultiListIds.map(async (id) => {
          try {
            const res = await fetch(asset(`data/memory/${id}/${mode}.txt`), {
              signal: request.signal,
            });
            if (res.ok) {
              const txt = (await res.text()).trim();
              if (/^\s*Speaker\s*1[:：]/i.test(txt)) loaded[id] = txt;
            }
          } catch {
            // Skip unavailable list in multi-list loop.
          }
        }),
      );
      if (!request.signal.aborted) setMultiTexts(loaded);
    })();
    return () => request.abort();
  }, [settings.loop, targetMultiListIds, mode]);

  const sourceText = draft ?? published ?? "";
  const currentParsed = useMemo(
    () =>
      parseMemoryText(
        mode,
        sourceText,
        settings,
        phonetics,
        listId,
        currentList?.title ?? listId,
      ),
    [mode, sourceText, settings, phonetics, listId, currentList?.title],
  );

  const queue = useMemo(() => {
    if (settings.loop === "multiList" && targetMultiListIds.length > 0) {
      return targetMultiListIds.flatMap((id) => {
        const listObj = lists.find((l) => l.id === id);
        const listPhonetics = Object.fromEntries(
          (listObj?.items ?? []).map((w) => [w.word.toLowerCase(), w.ipa.us]),
        );
        const raw =
          id === listId ? sourceText : (multiTexts[id] ?? "");
        if (!raw) return [];
        const result = parseMemoryText(
          mode,
          raw,
          settings,
          listPhonetics,
          id,
          listObj?.title ?? id,
        );
        if (result.scenes && sceneFilter) {
          const ids = new Set(
            result.scenes.words.flatMap((word) =>
              word.scenes
                .filter((scene) => scene.number === sceneFilter)
                .flatMap((scene) => scene.ids.map((s) => `${id}:${s}`)),
            ),
          );
          return result.items.filter((item) => ids.has(item.id));
        }
        return result.items;
      });
    }
    if (currentParsed.scenes && sceneFilter) {
      const ids = new Set(
        currentParsed.scenes.words.flatMap((word) =>
          word.scenes
            .filter((scene) => scene.number === sceneFilter)
            .flatMap((scene) => scene.ids.map((s) => `${listId}:${s}`)),
        ),
      );
      return currentParsed.items.filter((item) => ids.has(item.id));
    }
    return currentParsed.items;
  }, [
    settings,
    targetMultiListIds,
    lists,
    listId,
    sourceText,
    multiTexts,
    mode,
    sceneFilter,
    currentParsed,
  ]);

  const sessionKey =
    settings.loop === "multiList" ? `multi:${mode}` : `${listId}:${mode}`;
  const control = useLearningPlayer(
    queue,
    sessionKey,
    `${modeNames[mode]} · ${currentList?.title ?? listId}`,
  );

  function change(value: string) {
    control.stop();
    setDraft(value);
    try {
      localStorage.setItem(key, value);
      setError("");
    } catch {
      setError("本地存储空间不足，无法保存自定义修改。");
    }
  }

  function restorePublished() {
    if (
      draft !== null &&
      !window.confirm("恢复内置离线学习内容并清除本机修改？")
    )
      return;
    control.stop();
    try {
      localStorage.removeItem(key);
      setDraft(null);
      setError("");
    } catch {
      setError("无法清除本地自定义内容。");
    }
  }

  const queueIndex = new Map(
    control.queue.map((item, index) => [item.id, index]),
  );
  const { parsed, scenes, text } = currentParsed;

  return (
    <>
      <section className="learning-card" hidden={settings.hiddenText}>
        <p className="content-status">
          {draft !== null
            ? "当前使用本机自定义学习文本"
            : contentState === "available"
              ? `已加载离线内置内容 · ${currentList?.title ?? listId}`
              : contentState === "loading"
                ? "正在加载离线内置内容…"
                : contentState === "missing"
                  ? "该 List 暂无此模式的内置内容。"
                  : "加载内置内容失败，请重试。"}
          {settings.loop === "multiList" &&
            ` · 多 List 连续循环已开启（共 ${targetMultiListIds.length} 个 List）`}
        </p>

        {parsed && text.trim() && (
          <p role="status" className="muted-note">
            已识别 {parsed.groups} 组内容。
            {mode === "roots"
              ? "音标仅显示，自动连续讲解每个单词的词根词缀并进入下一词。"
              : mode === "dialogue"
                ? "音标仅显示，自动连续朗读全部单词搭配与情景对话。"
                : mode === "scenarios"
                  ? "每个单词自动连续朗读 7 个使用场景并进入下一词。"
                  : "音标仅显示，单词重复朗读 3 次后自动讲解释义与例句。"}
          </p>
        )}

        {scenes && (
          <p>
            <Link to={"/learn/" + listId + "/scenarios-legacy"}>
              查看图文场景与理解测试 ↗
            </Link>
          </p>
        )}

        {scenes && text.trim() && (
          <div className="scenario-controls">
            <label>
              场景播放范围
              <select
                value={sceneFilter}
                onChange={(event) => {
                  control.stop();
                  setSceneFilter(Number(event.target.value));
                }}
              >
                <option value={0}>全部 7 个场景与基础讲解</option>
                {Array.from({ length: 7 }, (_, i) => (
                  <option key={i} value={i + 1}>
                    仅各单词的场景 {i + 1}
                  </option>
                ))}
              </select>
            </label>
            {scenes.words.length > 0 && (
              <details>
                <summary>按单词和场景快速定位（{scenes.words.length} 词）</summary>
                {scenes.words.map((word) => (
                  <section key={word.group} className="scene-jump-group">
                    <h3>{word.word}</h3>
                    <div className="learn-actions">
                      {word.scenes.map((scene) => {
                        const prefixed = scene.ids.map((s) => `${listId}:${s}`);
                        const targetIdx = control.queue.findIndex((item) =>
                          prefixed.includes(item.id),
                        );
                        return (
                          <button
                            key={scene.number}
                            disabled={targetIdx < 0}
                            onClick={() => {
                              if (targetIdx >= 0) control.play(targetIdx);
                            }}
                          >
                            {scene.name}
                          </button>
                        );
                      })}
                    </div>
                  </section>
                ))}
              </details>
            )}
          </div>
        )}

        <details className="memory-editor-drawer">
          <summary>查看 / 编辑原始文本与提示词</summary>
          <details>
            <summary>{modeNames[mode]} · AI 内容生成提示词</summary>
            <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
              {mode === "roots"
                ? rootsPrompt
                : mode === "dialogue"
                  ? dialoguePrompt
                  : mode === "scenarios"
                    ? scenarioPrompt
                    : listeningPrompt}
            </pre>
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(
                    (mode === "roots"
                      ? rootsPrompt
                      : mode === "dialogue"
                        ? dialoguePrompt
                        : mode === "scenarios"
                          ? scenarioPrompt
                          : listeningPrompt) +
                      "\n\n本次单词：\n" +
                      words.join("\n"),
                  );
                  setError("");
                } catch {
                  setError("复制失败，请手动复制提示词。");
                }
              }}
            >
              复制提示词和当前 List 单词
            </button>
          </details>
          <label htmlFor="custom-learning-text">学习脚本内容</label>
          <textarea
            id="custom-learning-text"
            value={text}
            rows={10}
            onChange={(event) => change(event.target.value)}
            style={{
              width: "100%",
              boxSizing: "border-box",
              resize: "vertical",
            }}
          />
          <div className="learn-actions">
            <button
              disabled={!text}
              onClick={() => {
                if (window.confirm("清空当前页面的学习内容？")) change("");
              }}
            >
              清空
            </button>
            {published !== null && draft !== null && (
              <button onClick={restorePublished}>恢复内置内容</button>
            )}
          </div>
        </details>

        {error && <p role="alert">{error}</p>}

        <div className="memory-lines">
          {currentParsed.items.map((item) => {
            const qIdx = queueIndex.get(item.id);
            const isReading =
              control.state !== "idle" && control.active?.id === item.id;
            return (
              <p
                key={item.id}
                id={"learning-" + item.id}
                className={`memory-line ${isReading ? "reading" : ""}`}
              >
                <button
                  onClick={() => {
                    if (qIdx !== undefined) control.play(qIdx);
                  }}
                  disabled={qIdx === undefined}
                  aria-label="从此条开始朗读"
                >
                  ▶
                </button>
                <span className="speaker-badge">S{item.speaker}</span>
                <span>{item.displayText}</span>
              </p>
            );
          })}
        </div>
      </section>

      <PlayerPanel
        control={control}
        lists={lists}
        types={
          mode === "listening"
            ? listeningTypes
            : mode === "roots"
              ? rootsTypes
              : mode === "dialogue"
                ? dialogueTypes
                : mode === "scenarios"
                  ? scenarioTypes
                  : ["customEn", "customZh", "ipaUK"]
        }
      />
    </>
  );
}

function Workspace({ listId, mode }: { listId: string; mode: string }) {
  const navigate = useNavigate();
  const { theme, setTheme } = useLearningProgress();
  const [loaded, setLoaded] = useState<{ lists: List[]; data: LearningData }>();
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    void resources(listId)
      .then((value) => {
        if (alive) setLoaded(value);
      })
      .catch((reason) => {
        if (alive) setError(String(reason));
      });
    return () => {
      alive = false;
    };
  }, [listId]);

  const list = loaded?.lists.find((row) => row.id === listId);
  const phonetics = useMemo(
    () =>
      Object.fromEntries(
        (list?.items ?? []).map((word) => [
          word.word.toLowerCase(),
          word.ipa.us,
        ]),
      ),
    [list],
  );
  const selected = modes.find(
    (row) => row.id === (mode === "roots-visual" ? "roots" : mode),
  );
  const index = loaded?.lists.findIndex((row) => row.id === listId) ?? -1;
  const route = (id: string) => `/learn/${id}${mode ? "/" + mode : ""}`;

  return (
    <div className="learning-shell" data-theme={theme}>
      <header className="learning-topbar">
        <Link to={`/learn/${listId}`} className="learning-brand">
          CET-4 <span>STUDIO</span>
        </Link>
        <nav aria-label="学习导航">
          <Link to={`/list/${listId}`}>返回词汇页</Link>
          <Link to={`/learn/${listId}`}>学习首页</Link>
          <Link to={`/learn/${listId}/report`}>学习报告</Link>
        </nav>
        <button
          onClick={() => setTheme(theme === "light" ? "dark" : "light")}
          aria-label="切换深浅主题"
        >
          {theme === "light" ? "深色" : "浅色"}
        </button>
      </header>
      <main className="learning-main">
        <div className="learning-breadcrumb">
          <span>
            {list?.title ?? listId} {selected ? " / " + selected.zh : ""}
          </span>
          {loaded && (
            <div
              className="learning-list-switcher"
              role="group"
              aria-label="切换 List"
            >
              <button
                disabled={index <= 0}
                onClick={() => navigate(route(loaded.lists[index - 1].id))}
              >
                上一组
              </button>
              <label className="learning-list-select">
                <select
                  aria-label="切换 List"
                  value={listId}
                  onChange={(e) => navigate(route(e.target.value))}
                >
                  {loaded.lists.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.title}
                    </option>
                  ))}
                </select>
              </label>
              <button
                disabled={index >= loaded.lists.length - 1}
                onClick={() => navigate(route(loaded.lists[index + 1].id))}
              >
                下一组
              </button>
            </div>
          )}
        </div>
        {mode && (
          <nav className="learning-mode-nav" aria-label="切换学习模式">
            {modes.map((row) => (
              <Link
                key={row.id}
                className={
                  (mode === "roots-visual" ? "roots" : mode) === row.id
                    ? "selected"
                    : ""
                }
                to={`/learn/${listId}/${row.id}`}
              >
                {row.zh}
              </Link>
            ))}
          </nav>
        )}
        {selected && (
          <header className="mode-heading">
            <p>{selected.title}</p>
            <h1>{selected.zh}</h1>
          </header>
        )}
        {error ? (
          <p role="alert">{error}</p>
        ) : !list || !loaded ? (
          <p role="status">正在加载离线学习内容…</p>
        ) : mode === "" ? (
          <Dashboard list={list} data={loaded.data} />
        ) : mode === "report" ? (
          <LearningReport
            list={list}
            lists={loaded.lists}
            data={loaded.data}
          />
        ) : mode === "listening" ? (
          <CustomText
            listId={list.id}
            mode="listening"
            lists={loaded.lists}
            words={list.items.map((word) => word.word)}
          />
        ) : mode === "speaking" ? (
          <Speaking list={list} lists={loaded.lists} />
        ) : mode === "roots" ? (
          <>
            <RootsViews listId={list.id} visual={false} />
            <CustomText
              listId={list.id}
              mode="roots"
              lists={loaded.lists}
              words={list.items.map((word) => word.word)}
              phonetics={phonetics}
            />
          </>
        ) : mode === "roots-visual" ? (
          <>
            <RootsViews listId={list.id} visual />
            <Suspense
              fallback={<p role="status">正在加载 3D 动态可视化引擎…</p>}
            >
              <VisualRoots
                list={list}
                lists={loaded.lists}
                data={loaded.data}
              />
            </Suspense>
          </>
        ) : mode === "dialogue" ? (
          <CustomText
            listId={list.id}
            mode="dialogue"
            lists={loaded.lists}
            words={list.items.map((word) => word.word)}
          />
        ) : mode === "scenarios" ? (
          <CustomText
            listId={list.id}
            mode="scenarios"
            lists={loaded.lists}
            words={[...new Set(list.items.map((word) => word.word))]}
          />
        ) : mode === "scenarios-legacy" ? (
          <ScenarioLearning
            list={list}
            lists={loaded.lists}
            data={loaded.data}
          />
        ) : mode === "toeic" ? (
          <ToeicPractice list={list} lists={loaded.lists} data={loaded.data} />
        ) : (
          <p role="alert">学习模式不存在，请使用上方入口。</p>
        )}
      </main>
    </div>
  );
}

export default function LearningRouter() {
  const { listId = "list01", mode = "" } = useParams();
  return <Workspace key={listId + ":" + mode} listId={listId} mode={mode} />;
}
