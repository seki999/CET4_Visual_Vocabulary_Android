// 「3D 动态可视化记忆」: narrated, animated word roots study page with Android Native TTS & multi-list loop.
import { useEffect, useMemo, useRef, useState } from "react";
import { asset, type List } from "../types";
import type { LearningData } from "../learning/types";
import { loadLearningData } from "../learning/data";
import { useLearningProgress } from "../learning/progress";
import { normalizeRootsText } from "../learning/rootsFormat";
import { useStore } from "../store";
import {
  isAndroid,
  native,
  openAndroidTtsSettings,
  subscribeNativeState,
  type NativeQueueItem,
  type PlaybackState,
} from "../native";
import { buildVisualList } from "./build.ts";
import {
  VisualPlayer,
  defaultOptions,
  estimateMs,
  speechText,
  type VisualOptions,
  type VisualSnapshot,
} from "./engine.ts";
import { Stage, stageVariance, type StageView } from "./Stage.tsx";
import { detectLowPowerDevice } from "./three/host.ts";
import { Quiz } from "./templates.tsx";
import { templateFor } from "./registry.ts";
import type { VisualList, VisualWord } from "./types.ts";
import "./visual.css";

interface Prefs extends Omit<VisualOptions, "loop"> {
  loop: "none" | "word" | "list" | "multiList";
  shuffle: boolean;
  hideZh: boolean;
  hideEn: boolean;
  auto: boolean;
  view: StageView;
  lowPower3d: boolean;
  fallback2d: boolean;
}

const prefsKey = "cet4-android-visual-v1";

function loadPrefs(): Prefs {
  const base: Prefs = {
    ...defaultOptions,
    loop: "none",
    shuffle: false,
    hideZh: false,
    hideEn: false,
    auto: true,
    view: "narration",
    lowPower3d: detectLowPowerDevice(),
    fallback2d: false,
  };
  try {
    return { ...base, ...JSON.parse(localStorage.getItem(prefsKey) ?? "{}") };
  } catch {
    return base;
  }
}

async function loadVisual(list: List, data?: LearningData): Promise<VisualList> {
  const response = await fetch(asset(`data/visual/${list.id}.json`));
  const published =
    response.ok &&
    (response.headers.get("content-type") ?? "").includes("json")
      ? ((await response.json().catch(() => undefined)) as
          | VisualList
          | undefined)
      : undefined;
  if (published?.words) {
    if (
      published.words.length === list.items.length &&
      published.words.every((w, i) => w.wordId === list.items[i].id)
    )
      return published;
  }
  const learning = data ?? (await loadLearningData(list.id));
  const roots = await fetch(asset(`data/memory/${list.id}/roots.txt`));
  const text = roots.ok ? normalizeRootsText(await roots.text()) : "";
  return buildVisualList(list, learning.roots, text);
}

function shuffled(n: number) {
  const order = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

interface VisualWordEntry {
  listId: string;
  listTitle: string;
  word: VisualWord;
}

export default function VisualRoots({
  list,
  lists = [],
  data,
}: {
  list: List;
  lists?: List[];
  data: LearningData;
}) {
  const [visual, setVisual] = useState<VisualList>();
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    loadVisual(list, data)
      .then((v) => alive && setVisual(v))
      .catch((e) => alive && setError(String(e)));
    return () => {
      alive = false;
    };
  }, [list, data]);
  if (error) return <p role="alert">{error}</p>;
  if (!visual) return <p role="status">正在准备 3D 动态可视化内容…</p>;
  return (
    <VisualPlayerView list={list} lists={lists} words={visual.words} />
  );
}

function VisualPlayerView({
  list,
  lists,
  words,
}: {
  list: List;
  lists: List[];
  words: VisualWord[];
}) {
  const settings = useLearningProgress((s) => s.settings);
  const wake = useStore((s) => s.settings.wake);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const [prefs, setPrefs] = useState(loadPrefs);
  const [snap, setSnap] = useState<VisualSnapshot>({
    state: "idle",
    word: 0,
    step: 0,
    revealed: false,
    recallLeft: 0,
    char: -1,
  });
  const [nativeError, setNativeError] = useState("");
  const [quiz, setQuiz] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [more, setMore] = useState(false);
  const [multiEntries, setMultiEntries] = useState<VisualWordEntry[]>([]);

  // Preload all visual lists when multiList loop is chosen.
  useEffect(() => {
    if (prefs.loop !== "multiList" || !lists.length) {
      setMultiEntries([]);
      return;
    }
    let alive = true;
    void (async () => {
      const selectedIds = settings.loopListIds ?? [];
      const targetLists = lists.filter(
        (l) => selectedIds.length === 0 || selectedIds.includes(l.id),
      );
      const effective = targetLists.length ? targetLists : lists;
      const all: VisualWordEntry[] = [];
      for (const l of effective) {
        try {
          const v =
            l.id === list.id ? { words } : await loadVisual(l);
          for (const w of v.words) {
            all.push({ listId: l.id, listTitle: l.title, word: w });
          }
        } catch {
          // Skip failed list in multi-list mode.
        }
      }
      if (alive) setMultiEntries(all);
    })();
    return () => {
      alive = false;
    };
  }, [prefs.loop, lists, list.id, words, settings.loopListIds]);

  const activeEntries = useMemo<VisualWordEntry[]>(() => {
    if (prefs.loop === "multiList" && multiEntries.length > 0) {
      return multiEntries;
    }
    return words.map((word) => ({
      listId: list.id,
      listTitle: list.title,
      word,
    }));
  }, [prefs.loop, multiEntries, words, list.id, list.title]);

  const activeWords = useMemo(
    () => activeEntries.map((e) => e.word),
    [activeEntries],
  );

  const order = useMemo(
    () =>
      prefs.shuffle
        ? shuffled(activeWords.length)
        : activeWords.map((_, i) => i),
    [prefs.shuffle, activeWords],
  );

  const sessionKey =
    prefs.loop === "multiList" ? "visual:multi" : `visual:${list.id}`;

  // Build flat native queue for Android PlaybackService so 3D narration runs natively even on lock screen.
  const nativeQueueBundle = useMemo(() => {
    const items: NativeQueueItem[] = [];
    const lookup = new Map<string, number>();
    for (const wordIdx of order) {
      const entry = activeEntries[wordIdx];
      if (!entry) continue;
      const w = entry.word;
      const wSteps = prefs.speakExample
        ? w.steps
        : w.steps.filter((s) => s.kind !== "example");
      wSteps.forEach((st, stepIdx) => {
        const id = `${entry.listId}:${w.id}:s${stepIdx}`;
        lookup.set(`${wordIdx}:${stepIdx}`, items.length);
        const cleaned = speechText(st.text);
        items.push({
          id,
          listId: entry.listId,
          wordId: `${entry.listId}:${w.id}`,
          wordIndex: wordIdx,
          stepIndex: stepIdx,
          title: w.word,
          subtitle: `3D 动态讲解 · ${entry.listTitle}`,
          speechText: cleaned,
          lang: st.lang === "zh" ? "zh-CN" : settings.accent,
          speaker: st.speaker,
          repeatCount: 1,
          repeatPauseMs: 260,
          pauseAfterMs: stepIdx === wSteps.length - 1 ? 700 : 260,
          speak: st.speak && cleaned.length > 0,
          fallbackMs: estimateMs(st, 1),
        });
      });
    }
    return { items, lookup };
  }, [activeEntries, order, prefs.speakExample, settings.accent]);

  // Web fallback player when running in desktop browser.
  const [webPlayer] = useState(() =>
    !isAndroid
      ? new VisualPlayer(
          typeof window !== "undefined" && "speechSynthesis" in window
            ? window.speechSynthesis
            : undefined,
          setSnap,
          (lang, speaker) => {
            const s = settingsRef.current;
            const voice = s.speakers[speaker];
            return {
              lang: lang === "zh" ? "zh-CN" : s.accent,
              voiceURI: voice.voice,
              rate: voice.rate,
              volume: voice.volume,
            };
          },
        )
      : undefined,
  );

  useEffect(() => {
    const start = Number(
      new URLSearchParams(location.hash.split("?")[1] ?? "").get("word") ?? -1,
    );
    if (!isAndroid && webPlayer) {
      webPlayer.setWords(activeWords, order);
      if (start >= 0 && start < activeWords.length) webPlayer.select(start);
    } else if (start >= 0 && start < activeWords.length) {
      setSnap((prev) => ({ ...prev, word: start, step: 0, char: -1 }));
    }
  }, [webPlayer, activeWords, order]);

  useEffect(() => {
    if (!isAndroid && webPlayer) {
      webPlayer.setOptions({
        ...prefs,
        loop: prefs.loop === "multiList" ? "list" : prefs.loop,
      });
    }
    try {
      localStorage.setItem(prefsKey, JSON.stringify(prefs));
    } catch {
      // Ignore storage quota errors.
    }
  }, [webPlayer, prefs]);

  useEffect(() => () => webPlayer?.destroy(), [webPlayer]);

  // Subscribe to Android Native PlaybackService snapshots to drive 3D camera focus & subtitle highlight!
  useEffect(() => {
    if (!isAndroid) return;
    return subscribeNativeState((state: PlaybackState) => {
      if (state.mode === "queue" && state.sessionKey === sessionKey) {
        if (state.error) setNativeError(state.error);
        const mappedState: VisualSnapshot["state"] =
          state.status === "playing"
            ? "playing"
            : state.status === "paused"
              ? "paused"
              : "idle";
        setSnap((prev) => {
          const nextWord = Math.max(
            0,
            Math.min(activeWords.length - 1, state.wordIndex),
          );
          const nextStep = Math.max(0, state.stepIndex);
          const char =
            state.charIndex === 2147483647
              ? Number.MAX_SAFE_INTEGER
              : state.charIndex;
          return {
            ...prev,
            state: mappedState,
            word: state.status === "stopped" ? prev.word : nextWord,
            step: state.status === "stopped" ? 0 : nextStep,
            char: state.status === "stopped" ? -1 : char,
            revealed:
              state.status === "stopped"
                ? false
                : nextWord === prev.word
                  ? prev.revealed || nextStep > 0
                  : nextStep > 0,
            recallLeft: 0,
          };
        });
      } else if (state.status === "playing" || state.status === "paused") {
        setSnap((prev) => ({ ...prev, state: "idle", char: -1 }));
      }
    });
  }, [sessionKey, activeWords.length]);

  // Push live speed/loop updates to Android native service.
  useEffect(() => {
    if (!isAndroid || snap.state === "idle") return;
    void native
      .command({
        action: "queueSettings",
        loopMode: prefs.loop,
        settings: {
          accent: settings.accent,
          pitch: settings.pitch ?? 1,
          speed: prefs.speed,
          wake,
          speakers: settings.speakers,
        },
      })
      .catch(() => {});
  }, [prefs.speed, prefs.loop, settings.accent, settings.pitch, settings.speakers, wake, snap.state]);

  function startNativeAt(wordIdx: number, stepIdx = 0) {
    setNativeError("");
    const startQueueIdx =
      nativeQueueBundle.lookup.get(`${wordIdx}:${stepIdx}`) ?? 0;
    if (!nativeQueueBundle.items.length) return;
    void native
      .requestNotifications()
      .then(() =>
        native.command({
          action: "playQueue",
          sessionKey,
          index: startQueueIdx,
          loopMode: prefs.loop,
          queue: nativeQueueBundle.items,
          settings: {
            accent: settings.accent,
            pitch: settings.pitch ?? 1,
            speed: prefs.speed,
            wake,
            speakers: settings.speakers,
          },
        }),
      )
      .catch((e) => setNativeError(String(e)));
  }

  function handleToggle() {
    if (isAndroid) {
      if (snap.state === "playing") {
        void native.command({ action: "pause" }).catch((e) => setNativeError(String(e)));
      } else if (snap.state === "paused") {
        void native.command({ action: "resume" }).catch((e) => setNativeError(String(e)));
      } else {
        startNativeAt(snap.word, snap.state === "completed" ? 0 : snap.step);
      }
      return;
    }
    webPlayer?.toggle();
  }

  function handleStop() {
    if (isAndroid) {
      void native.command({ action: "stop" }).catch((e) => setNativeError(String(e)));
      setSnap((prev) => ({
        ...prev,
        state: "idle",
        step: 0,
        char: -1,
        revealed: false,
      }));
      return;
    }
    webPlayer?.stop();
  }

  function handleSelectWord(wordIdx: number, stepIdx = 0) {
    const safeWord = Math.max(0, Math.min(activeWords.length - 1, wordIdx));
    if (isAndroid) {
      if (snap.state === "playing") {
        startNativeAt(safeWord, stepIdx);
      } else {
        setSnap((prev) => ({
          ...prev,
          word: safeWord,
          step: stepIdx,
          char: -1,
          revealed: stepIdx > 0,
        }));
      }
      return;
    }
    webPlayer?.select(safeWord, stepIdx);
  }

  function handleSeekStep(stepIdx: number) {
    if (isAndroid) {
      if (snap.state === "playing") {
        startNativeAt(snap.word, stepIdx);
      } else {
        setSnap((prev) => ({
          ...prev,
          step: stepIdx,
          char: -1,
          revealed: prev.revealed || stepIdx > 1,
        }));
      }
      return;
    }
    webPlayer?.seekStep(stepIdx);
  }

  function handleNextWord() {
    const pos = Math.max(0, order.indexOf(snap.word));
    const nextWord = order[(pos + 1) % order.length] ?? 0;
    handleSelectWord(nextWord, 0);
  }

  function handlePrevWord() {
    const pos = Math.max(0, order.indexOf(snap.word));
    const prevWord = order[(pos - 1 + order.length) % order.length] ?? 0;
    handleSelectWord(prevWord, 0);
  }

  const safeWordIdx = Math.max(
    0,
    Math.min(activeWords.length - 1, snap.word),
  );
  const currentEntry = activeEntries[safeWordIdx] ?? activeEntries[0];
  const word = currentEntry.word;
  const steps = useMemo(
    () =>
      prefs.speakExample
        ? word.steps
        : word.steps.filter((s) => s.kind !== "example"),
    [word, prefs.speakExample],
  );
  const step = steps[Math.min(snap.step, steps.length - 1)] ?? steps[0];
  const scene =
    word.scenes.find((s) => s.id === step.scene) ?? word.scenes[0];
  const playing = snap.state === "playing" || snap.state === "recall";
  const masked = (hide: boolean) => hide && !snap.revealed;
  const set = (patch: Partial<Prefs>) => setPrefs((p) => ({ ...p, ...patch }));

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (
        (event.target as HTMLElement).closest("input,select,textarea,button")
      )
        return;
      if (event.code === "Space") {
        event.preventDefault();
        handleToggle();
      } else if (event.key === "ArrowRight") handleNextWord();
      else if (event.key === "ArrowLeft") handlePrevWord();
      else if (event.key === "Escape") handleStop();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  useEffect(() => {
    document
      .getElementById("vword-" + word.id)
      ?.scrollIntoView({ block: "nearest" });
  }, [word.id]);

  useEffect(() => {
    (window as unknown as Record<string, unknown>).__visual = {
      snapshot: () => snap,
      variance: () => stageVariance(document.querySelector(".visual-stage")),
      player: webPlayer,
    };
  }, [snap, webPlayer]);

  const position = Math.max(0, order.indexOf(safeWordIdx)) + 1;
  const subtitle = step.text;
  const spoken =
    snap.char < 0
      ? 0
      : Math.min(
          subtitle.length,
          snap.char === Number.MAX_SAFE_INTEGER ? subtitle.length : snap.char,
        );

  return (
    <div
      className={
        "visual-app" +
        (masked(prefs.hideZh) ? " mask-zh" : "") +
        (masked(prefs.hideEn) ? " mask-en" : "")
      }
    >
      <div className="v-top">
        <div className="v-word">
          <h2 className="en">{word.word}</h2>
          <span className="v-pos">{word.partOfSpeech}</span>
          {word.sense.count > 1 && (
            <span className="v-sense">
              义项 {word.sense.index + 1}/{word.sense.count}
            </span>
          )}
        </div>
        <div className="v-ipa">
          <span>英 {word.ipa.uk}</span>
          <span>美 {word.ipa.us}</span>
        </div>
        <div
          className="v-progress"
          aria-label={`学习进度 ${position}/${activeWords.length}`}
        >
          <span>
            {currentEntry.listTitle} · {position}/{activeWords.length}
          </span>
          <progress max={activeWords.length} value={position} />
        </div>
      </div>

      {nativeError && (
        <div className="learning-error" role="alert">
          <span>{nativeError}</span>
          {isAndroid && nativeError.includes("离线") && (
            <button
              type="button"
              onClick={() => void openAndroidTtsSettings()}
            >
              打开系统语音设置
            </button>
          )}
          <button type="button" onClick={() => setNativeError("")}>
            关闭
          </button>
        </div>
      )}

      <nav
        className={"v-list" + (listOpen ? " open" : "")}
        aria-label="当前词库单词"
      >
        <button
          className="v-list-toggle"
          onClick={() => setListOpen(!listOpen)}
          aria-expanded={listOpen}
        >
          单词列表 ({activeWords.length})
        </button>
        <ol>
          {activeEntries.map((entry, i) => (
            <li key={`${entry.listId}-${entry.word.id}`} id={"vword-" + entry.word.id}>
              <button
                className={i === safeWordIdx ? "on" : ""}
                onClick={() => {
                  handleSelectWord(i);
                  setListOpen(false);
                }}
              >
                <span className="en">{entry.word.word}</span>
                <small className="zh">
                  {prefs.loop === "multiList" ? `${entry.listId} · ` : ""}
                  {entry.word.partOfSpeech} {entry.word.meaning}
                </small>
              </button>
            </li>
          ))}
        </ol>
      </nav>

      <div className="v-center">
        <Stage
          word={word}
          words={activeWords}
          index={safeWordIdx}
          scene={scene}
          beat={step.beat}
          playing={playing}
          auto={prefs.auto}
          view={prefs.view}
          lowPower={prefs.lowPower3d}
          fallback2d={prefs.fallback2d}
          onSelect={(i) => handleSelectWord(i)}
        />
        {(snap.state === "recall" || quiz) && (
          <div className="v-quiz-layer">
            <Quiz
              word={word}
              words={activeWords}
              left={snap.state === "recall" ? snap.recallLeft : 0}
              total={prefs.recallMs}
              revealed={snap.state === "recall" && snap.revealed}
              onAnswer={() =>
                snap.state === "recall" && webPlayer?.reveal()
              }
            />
            {quiz && (
              <button className="v-quiz-close" onClick={() => setQuiz(false)}>
                关闭测试
              </button>
            )}
          </div>
        )}
        <ol className="v-steps" aria-label="讲解片段">
          {steps.map((s, i) => (
            <li key={s.id}>
              <button
                className={
                  (i === snap.step ? "on" : "") + (i < snap.step ? " done" : "")
                }
                title={s.text}
                onClick={() => handleSeekStep(i)}
              >
                {i + 1}
              </button>
            </li>
          ))}
        </ol>
      </div>

      <section className="v-info" aria-label="词汇信息">
        <section>
          <h3>构词</h3>
          <div className="v-parts">
            {word.parts.map((p, i) => (
              <span key={i} className={"part-" + p.kind}>
                <b className="en">{p.text}</b>
                <small>
                  {{
                    prefix: "前缀",
                    root: "词根",
                    suffix: "后缀",
                    whole: "完整词形",
                  }[p.kind] ?? p.kind}
                </small>
                <em className="zh">{p.meaning}</em>
              </span>
            ))}
          </div>
          {word.etymology && <p className="v-ety zh">词源 · {word.etymology}</p>}
        </section>
        <section>
          <h3>词性与释义</h3>
          <p>
            <b>{word.partOfSpeech}</b> <span className="zh">{word.meaning}</span>
          </p>
        </section>
        {word.derivatives.length > 0 && (
          <section>
            <h3>派生 / 词形</h3>
            <ul className="v-derive">
              {word.derivatives.map((d) => (
                <li key={d.word}>
                  <b className="en">{d.word}</b> <span className="zh">{d.zh}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
        <section>
          <h3>固定搭配</h3>
          <p>
            <b className="en">{word.collocation.en}</b>{" "}
            <span className="zh">{word.collocation.zh}</span>
          </p>
          <p className="en v-example">{word.example.en}</p>
          <p className="zh v-example">{word.example.zh}</p>
        </section>
        {(word.synonyms.length > 0 || word.antonyms.length > 0) && (
          <section>
            <h3>近反义</h3>
            {word.synonyms.length > 0 && (
              <p>
                同义 <span className="en">{word.synonyms.join(", ")}</span>
              </p>
            )}
            {word.antonyms.length > 0 && (
              <p>
                反义 <span className="en">{word.antonyms.join(", ")}</span>
              </p>
            )}
          </section>
        )}
        <section>
          <h3>本词动画</h3>
          <p className="v-templates">
            {word.templates.map((t) => (
              <span key={t}>{templateFor(t).zh}</span>
            ))}
          </p>
        </section>
      </section>

      <div className="v-bottom">
        <div className="v-subtitle" aria-live="polite">
          <span className="v-speaker">
            {step.speaker === "1" ? "Speaker 1" : "Speaker 2"}
          </span>
          <p
            className={step.lang === "zh" ? "zh" : "en"}
            data-testid="visual-subtitle"
          >
            <span className="said">{subtitle.slice(0, spoken)}</span>
            {subtitle.slice(spoken)}
          </p>
          {step.translation && (
            <p className="v-translation zh">{step.translation}</p>
          )}
          {step.kind === "word" && (
            <p className="v-translation">{word.sourceIpa}</p>
          )}
        </div>
        <div className="v-controls" role="toolbar" aria-label="播放控制">
          <button onClick={handlePrevWord} aria-label="上一词">
            ⏮ 上一词
          </button>
          <button
            className="primary"
            onClick={handleToggle}
            aria-label={
              playing ? "暂停" : snap.state === "paused" ? "继续" : "播放"
            }
          >
            {playing ? "⏸ 暂停" : snap.state === "paused" ? "▶ 继续" : "▶ 播放"}
          </button>
          <button onClick={handleStop} aria-label="停止">
            ⏹ 停止
          </button>
          <button onClick={handleNextWord} aria-label="下一词">
            下一词 ⏭
          </button>
          <button
            className="v-more"
            onClick={() => setMore(!more)}
            aria-expanded={more}
          >
            {more ? "收起设置" : "更多设置"}
          </button>
          <div className={"v-extra" + (more ? " open" : "")}>
            <label>
              循环
              <select
                value={prefs.loop}
                onChange={(e) =>
                  set({ loop: e.target.value as Prefs["loop"] })
                }
              >
                <option value="none">不循环</option>
                <option value="word">单词循环</option>
                <option value="list">当前 List 循环</option>
                <option value="multiList">多个 List 连续循环</option>
              </select>
            </label>
            <label>
              倍速
              <select
                value={prefs.speed}
                onChange={(e) => set({ speed: Number(e.target.value) })}
              >
                {[0.6, 0.8, 1, 1.25, 1.5, 2].map((v) => (
                  <option key={v} value={v}>
                    {v}×
                  </option>
                ))}
              </select>
            </label>
            <label>
              <input
                type="checkbox"
                checked={prefs.shuffle}
                onChange={(e) => set({ shuffle: e.target.checked })}
              />
              随机
            </label>
            <label>
              <input
                type="checkbox"
                checked={prefs.hideZh}
                onChange={(e) => set({ hideZh: e.target.checked })}
              />
              隐藏中文
            </label>
            <label>
              <input
                type="checkbox"
                checked={prefs.hideEn}
                onChange={(e) => set({ hideEn: e.target.checked })}
              />
              隐藏拼写
            </label>
            <label>
              <input
                type="checkbox"
                checked={prefs.speakExample}
                onChange={(e) => set({ speakExample: e.target.checked })}
              />
              朗读例句
            </label>
            <label>
              <input
                type="checkbox"
                checked={prefs.lowPower3d}
                onChange={(e) => set({ lowPower3d: e.target.checked })}
              />
              低功耗 3D
            </label>
            <label>
              <input
                type="checkbox"
                checked={prefs.fallback2d}
                onChange={(e) => set({ fallback2d: e.target.checked })}
              />
              2D 降级视图
            </label>
            <button
              onClick={() => set({ auto: !prefs.auto })}
              aria-pressed={!prefs.auto}
            >
              {prefs.auto ? "自动聚焦" : "手动探索"}
            </button>
            <button
              onClick={() =>
                set({ view: prefs.view === "palace" ? "narration" : "palace" })
              }
              aria-pressed={prefs.view === "palace"}
            >
              {prefs.view === "palace" ? "返回讲解场景" : "记忆宫殿"}
            </button>
            <button
              onClick={() => {
                if (playing) handleToggle();
                setQuiz(true);
              }}
            >
              测试本词
            </button>
          </div>
          <span className="v-state" role="status">
            {
              {
                idle: "未播放",
                playing: "播放中",
                paused: "已暂停",
                recall: "回忆中…",
                completed: "已播完",
              }[snap.state]
            }
          </span>
        </div>
      </div>
    </div>
  );
}
