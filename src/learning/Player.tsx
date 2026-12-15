import { useEffect, useMemo, useRef, useState } from "react";
import { QueuePlayer, prepareQueue } from "./tts";
import { useLearningProgress } from "./progress";
import type { AudioItem, PlaybackSettings, PlayerState } from "./types";
import type { List } from "../types";
import { useStore } from "../store";
import {
  isAndroid,
  native,
  openAndroidTtsSettings,
  subscribeNativeState,
  type NativeQueueItem,
  type PlaybackState,
  type Voice,
} from "../native";

export const contentLabels: Record<string, string> = {
  sceneWord: "场景目标单词",
  sceneMeaning: "基础中文释义",
  sceneContext: "中文场景描述",
  sceneFirstEn: "英文例句第一次",
  sceneTranslation: "例句中文翻译",
  sceneSecondEn: "英文例句第二次",
  dialogueWord3: "对话单词 × 1",
  dialogueMeaning: "中文核心词义",
  dialogueCollocationZh: "中文搭配",
  dialogueCollocationEn: "英文搭配",
  dialogueContextZh: "中文问答",
  dialogueQuestionEn: "英文提问",
  dialogueAnswerEn: "英文回答",
  rootsWord3: "词根单词 × 1",
  rootsExplanation: "中文词根词缀与词源讲解",
  listenWord3: "单词 × 3",
  listenMeaning: "中文词义解释",
  listenWord6: "单词 × 6",
  listenExampleZh: "中文例句",
  listenExampleEn: "英文例句",
  customEn: "输入的英文内容",
  customZh: "输入的中文内容",
  word: "英语单词",
  ipaUK: "英式音标",
  ipaUS: "美式音标",
  partOfSpeech: "词性",
  meaning: "中文释义",
  collocation: "英语搭配",
  collocationZh: "搭配翻译",
  example: "英文例句",
  exampleZh: "例句翻译",
  etymology: "词源",
  parts: "构词成分",
  mnemonic: "联想技巧",
  relatives: "同源词",
  synonyms: "同义词",
  antonyms: "反义词",
  dialogue: "英文台词",
  dialogueZh: "台词翻译",
  story: "英文场景",
  storyZh: "场景翻译",
  notes: "重点讲解",
  question: "题目",
  transcript: "听力原文",
  option: "选项",
  answer: "答案",
  translation: "中文翻译",
  explanation: "解析",
  passage: "阅读材料",
};

function shuffleGroups(queue: AudioItem[]) {
  const groups = new Map<string, AudioItem[]>();
  for (const item of queue) {
    const key = `${item.listId ?? ""}:${item.wordId ?? item.id}`;
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  const rows = [...groups.values()];
  for (let i = rows.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [rows[i], rows[j]] = [rows[j], rows[i]];
  }
  return rows.flat();
}

export function toNativeQueueItems(
  items: AudioItem[],
  fallbackListId: string,
  fallbackSubtitle: string,
): NativeQueueItem[] {
  return items.map((item, idx) => ({
    id: item.id,
    listId: item.listId ?? fallbackListId,
    wordId: item.wordId ?? item.id,
    wordIndex: item.wordIndex ?? idx,
    stepIndex: item.stepIndex ?? 0,
    title: item.title || item.displayText.slice(0, 40) || "CET-4",
    subtitle: item.subtitle || fallbackSubtitle,
    speechText: item.speechText,
    lang: item.language,
    speaker: item.speaker,
    repeatCount: Math.max(1, item.repeatCount || 1),
    repeatPauseMs: item.repeatPauseMs ?? item.pauseAfterMs ?? 300,
    pauseAfterMs: item.pauseAfterMs ?? 300,
    speak: item.speak ?? true,
    fallbackMs: item.fallbackMs ?? 1600,
  }));
}

export function useLearningPlayer(
  baseQueue: AudioItem[],
  key: string,
  moduleLabel = "CET-4 学习",
) {
  const settings = useLearningProgress((state) => state.settings);
  const wake = useStore((state) => state.settings.wake);
  const [state, setState] = useState<PlayerState>("idle");
  const [cursor, setCursor] = useState(
    () => useLearningProgress.getState().data.positions[key] ?? 0,
  );
  const [active, setActive] = useState<AudioItem>();
  const [error, setError] = useState("");
  const [turn, setTurn] = useState<{ item: AudioItem; index: number }>();
  const customQueue = useRef(false);

  const [webPlayer] = useState(() =>
    !isAndroid && typeof window !== "undefined" && "speechSynthesis" in window
      ? new QueuePlayer(
          window.speechSynthesis,
          (status, index, message) => {
            setState(status);
            if (!customQueue.current) setCursor(index);
            if (message) setError(message);
          },
          (item, index) => {
            setActive(item);
            if (!customQueue.current) {
              setCursor(index);
              useLearningProgress.getState().position(key, index);
            }
          },
          (item, index) => setTurn({ item, index }),
        )
      : undefined,
  );

  const ordered = useMemo(
    () => (settings.shuffle ? shuffleGroups(baseQueue) : baseQueue),
    [baseQueue, settings.shuffle],
  );
  const queue = useMemo(
    () => prepareQueue(ordered, settings),
    [ordered, settings],
  );
  const queueRef = useRef(queue);
  queueRef.current = queue;

  // Android Native TTS state synchronization (sole playback owner across all modules).
  useEffect(() => {
    if (!isAndroid) return;
    return subscribeNativeState((snap: PlaybackState) => {
      if (snap.mode === "queue" && snap.sessionKey === key) {
        const mapped: PlayerState =
          snap.status === "playing"
            ? "playing"
            : snap.status === "paused"
              ? "paused"
              : "idle";
        setState(mapped);
        if (snap.error) setError(snap.error);
        if (!customQueue.current) {
          const list = queueRef.current;
          const byId = snap.itemId
            ? list.findIndex((row) => row.id === snap.itemId)
            : -1;
          const idx =
            byId >= 0
              ? byId
              : Math.max(0, Math.min(list.length - 1, snap.index));
          setCursor(idx);
          if (snap.status !== "stopped" && list[idx]) {
            setActive(list[idx]);
            useLearningProgress.getState().position(key, idx);
          } else if (snap.status === "stopped") {
            setActive(undefined);
          }
        }
      } else if (snap.status === "playing" || snap.status === "paused") {
        // Another module took ownership of the single native player.
        setState("idle");
        setActive(undefined);
      }
    });
  }, [key]);

  // Forward queue speed/voice/loop adjustments to Android Native service at next speech boundary.
  useEffect(() => {
    if (!isAndroid || state === "idle") return;
    void native
      .command({
        action: "queueSettings",
        loopMode: settings.loop,
        settings: {
          accent: settings.accent,
          pitch: settings.pitch ?? 1,
          wake,
          speakers: settings.speakers,
        },
      })
      .catch(() => {});
  }, [
    settings.accent,
    settings.pitch,
    settings.speakers,
    settings.loop,
    wake,
    state,
  ]);

  // Web-only cleanup and restart on queue changes.
  useEffect(() => () => webPlayer?.stop(), [webPlayer]);
  useEffect(() => {
    if (isAndroid) return;
    const resume = webPlayer?.state === "playing";
    const id = active?.id;
    webPlayer?.stop();
    setTurn(undefined);
    customQueue.current = false;
    const nextIndex = Math.max(
      0,
      queue.findIndex((item) => item.id === id),
    );
    if (resume) webPlayer?.play(queue, nextIndex, settings);
    else setCursor(nextIndex);
  }, [queue, settings, webPlayer]);

  // Keep spoken line smoothly visible without fighting user scroll when paused.
  useEffect(() => {
    if (!active || settings.hiddenText || state !== "playing") return;
    const line = document.getElementById(`learning-${active.id}`);
    if (!line) return;
    line.scrollIntoView({
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
      block: "center",
    });
  }, [active, settings.hiddenText, state]);

  const listPrefix = key.split(":")[0] || "list01";

  const play = (index = cursor) => {
    setError("");
    setTurn(undefined);
    customQueue.current = false;
    const start = Math.max(0, Math.min(index, Math.max(0, queue.length - 1)));
    if (!queue.length) return;
    if (isAndroid) {
      const payload = toNativeQueueItems(queue, listPrefix, moduleLabel);
      void native
        .requestNotifications()
        .then(() =>
          native.command({
            action: "playQueue",
            sessionKey: key,
            index: start,
            loopMode: settings.loop,
            queue: payload,
            settings: {
              accent: settings.accent,
              pitch: settings.pitch ?? 1,
              wake,
              speakers: settings.speakers,
            },
          }),
        )
        .catch((err) => setError(String(err)));
      return;
    }
    webPlayer?.play(queue, start, settings);
  };

  const stop = () => {
    customQueue.current = false;
    setTurn(undefined);
    setActive(undefined);
    if (isAndroid) {
      void native.command({ action: "stop" }).catch((err) => setError(String(err)));
      setState("idle");
      return;
    }
    webPlayer?.stop();
  };

  const toggle = () => {
    if (isAndroid) {
      if (state === "playing") {
        void native.command({ action: "pause" }).catch((err) => setError(String(err)));
      } else if (state === "paused" && !turn) {
        void native.command({ action: "resume" }).catch((err) => setError(String(err)));
      } else {
        play();
      }
      return;
    }
    if (state === "playing") webPlayer?.pause();
    else if (state === "paused" && !turn) webPlayer?.resume();
    else play();
  };

  const step = (direction: number) => {
    if (!queue.length) return;
    if (isAndroid && state !== "idle") {
      void native
        .command({ action: direction > 0 ? "nextGroup" : "previousGroup" })
        .catch((err) => setError(String(err)));
      return;
    }
    const starts = queue
      .map((item, index) => ({ item, index }))
      .filter(
        ({ item, index }) =>
          index === 0 ||
          item.wordId !== queue[index - 1].wordId ||
          item.listId !== queue[index - 1].listId ||
          !item.wordId,
      );
    const group = Math.max(
      0,
      starts.filter((row) => row.index <= cursor).length - 1,
    );
    const next =
      starts[Math.max(0, Math.min(starts.length - 1, group + direction))];
    if (next) play(next.index);
  };

  const finishTurn = () => {
    if (!turn) return;
    const next = turn.index + 1;
    setTurn(undefined);
    if (next >= queue.length) {
      if (settings.loop === "list" || settings.loop === "multiList") play(0);
      else stop();
    } else play(next);
  };

  useEffect(() => {
    const keyboard = (event: KeyboardEvent) => {
      if (
        (event.target as HTMLElement)?.closest(
          "input,textarea,select,button,a,[contenteditable]",
        )
      )
        return;
      if (event.code === "Space") {
        event.preventDefault();
        toggle();
      }
      if (event.key === "ArrowRight") {
        event.preventDefault();
        step(1);
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        step(-1);
      }
      if (event.key === "Escape") stop();
    };
    window.addEventListener("keydown", keyboard);
    return () => window.removeEventListener("keydown", keyboard);
  });

  const playCustom = (items: AudioItem[], override = settings) => {
    setError("");
    customQueue.current = true;
    if (isAndroid) {
      const payload = toNativeQueueItems(items, listPrefix, moduleLabel);
      void native
        .requestNotifications()
        .then(() =>
          native.command({
            action: "playQueue",
            sessionKey: key,
            index: 0,
            loopMode: override.loop,
            queue: payload,
            settings: {
              accent: override.accent,
              pitch: override.pitch ?? 1,
              wake,
              speakers: override.speakers,
            },
          }),
        )
        .catch((err) => setError(String(err)));
      return;
    }
    webPlayer?.play(items, 0, override);
  };

  return {
    queue,
    state,
    cursor,
    active,
    error,
    turn,
    play,
    playCustom,
    stop,
    toggle,
    step,
    finishTurn,
    supported: isAndroid || !!webPlayer,
  };
}

export type LearningPlayer = ReturnType<typeof useLearningPlayer>;

const stateLabels: Record<PlayerState, string> = {
  idle: "待播放",
  playing: "正在播放",
  paused: "已暂停",
  completed: "已完成",
  error: "朗读异常",
};

export function PlayerPanel({
  control,
  types,
  locked = false,
  lists = [],
}: {
  control: LearningPlayer;
  types: string[];
  locked?: boolean;
  lists?: List[];
}) {
  const { settings, configure } = useLearningProgress();
  const [nativeVoices, setNativeVoices] = useState<Voice[]>([]);
  const [webVoices, setWebVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [barHidden, setBarHidden] = useState(false);

  useEffect(() => {
    if (isAndroid) {
      native
        .getVoices()
        .then((r) => setNativeVoices(r.voices))
        .catch(() => setNativeVoices([]));
      return;
    }
    if (!("speechSynthesis" in window)) return;
    const update = () => setWebVoices(window.speechSynthesis.getVoices());
    update();
    window.speechSynthesis.addEventListener("voiceschanged", update);
    return () =>
      window.speechSynthesis.removeEventListener("voiceschanged", update);
  }, []);

  const change = (patch: Partial<PlaybackSettings>) =>
    configure({ ...settings, ...patch });

  const selectedLists = settings.loopListIds ?? [];
  const missingVoiceError = control.error.includes("离线");

  return (
    <>
      <details className="learn-settings" hidden={locked}>
        <summary>朗读、循环与过滤设置</summary>
        <div className="learn-grid two">
          {(["1", "2"] as const).map((speaker) => (
            <fieldset key={speaker}>
              <legend>
                Speaker {speaker}（{speaker === "1" ? "英语默认 0.8×" : "中文默认 1.2×"}）
              </legend>
              <label>
                {isAndroid ? "离线语音" : "语音"}
                <select
                  value={settings.speakers[speaker].voice}
                  onChange={(e) =>
                    change({
                      speakers: {
                        ...settings.speakers,
                        [speaker]: {
                          ...settings.speakers[speaker],
                          voice: e.target.value,
                        },
                      },
                    })
                  }
                >
                  <option value="">按语言自动选择离线声音</option>
                  {isAndroid
                    ? nativeVoices.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.id} ({v.language})
                        </option>
                      ))
                    : webVoices.map((v) => (
                        <option key={v.voiceURI} value={v.voiceURI}>
                          {v.name} ({v.lang})
                        </option>
                      ))}
                </select>
              </label>
              <label>
                语速 {settings.speakers[speaker].rate}×
                <input
                  type="range"
                  min=".5"
                  max="2"
                  step=".1"
                  value={settings.speakers[speaker].rate}
                  onChange={(e) =>
                    change({
                      speakers: {
                        ...settings.speakers,
                        [speaker]: {
                          ...settings.speakers[speaker],
                          rate: Math.max(
                            0.5,
                            Math.min(2, +e.target.value || 0.5),
                          ),
                        },
                      },
                    })
                  }
                />
              </label>
              <label>
                音量 {Math.round(settings.speakers[speaker].volume * 100)}%
                <input
                  type="range"
                  min="0"
                  max="1"
                  step=".05"
                  value={settings.speakers[speaker].volume}
                  onChange={(e) =>
                    change({
                      speakers: {
                        ...settings.speakers,
                        [speaker]: {
                          ...settings.speakers[speaker],
                          volume: +e.target.value,
                        },
                      },
                    })
                  }
                />
              </label>
            </fieldset>
          ))}
        </div>
        <div className="learn-grid three">
          <label>
            英语发音
            <select
              value={settings.accent}
              onChange={(e) =>
                change({ accent: e.target.value as PlaybackSettings["accent"] })
              }
            >
              <option value="en-US">美式英语</option>
              <option value="en-GB">英式英语</option>
            </select>
          </label>
          <label>
            重复次数
            <input
              type="number"
              min="1"
              max="10"
              value={settings.repeat}
              onChange={(e) =>
                change({
                  repeat: Math.max(1, Math.min(10, +e.target.value || 1)),
                })
              }
            />
          </label>
          <label>
            循环模式
            <select
              value={settings.loop}
              onChange={(e) =>
                change({ loop: e.target.value as PlaybackSettings["loop"] })
              }
            >
              <option value="none">不循环</option>
              <option value="word">当前单词循环</option>
              <option value="list">当前 List 循环</option>
              <option value="multiList">多个 List 连续循环</option>
            </select>
          </label>
          <label>
            句子间隔 ms
            <input
              type="number"
              min="0"
              max="10000"
              step="100"
              value={settings.gap}
              onChange={(e) =>
                change({
                  gap: Math.max(0, Math.min(10000, +e.target.value || 0)),
                })
              }
            />
          </label>
          <label>
            单词间隔 ms
            <input
              type="number"
              min="0"
              max="10000"
              step="100"
              value={settings.wordGap}
              onChange={(e) =>
                change({
                  wordGap: Math.max(0, Math.min(10000, +e.target.value || 0)),
                })
              }
            />
          </label>
          <label>
            朗读角色
            <select
              value={settings.role}
              onChange={(e) =>
                change({ role: e.target.value as PlaybackSettings["role"] })
              }
            >
              <option value="all">全部角色</option>
              <option value="1">仅 Speaker 1</option>
              <option value="2">仅 Speaker 2</option>
            </select>
          </label>
        </div>

        {settings.loop === "multiList" && lists.length > 0 && (
          <fieldset>
            <legend>选择连续循环的 List（不勾选则自动循环全部 List）</legend>
            <div className="learn-actions">
              <button
                type="button"
                onClick={() => change({ loopListIds: lists.map((l) => l.id) })}
              >
                全选全部 List
              </button>
              <button type="button" onClick={() => change({ loopListIds: [] })}>
                默认全部
              </button>
            </div>
            <div className="learn-checks">
              {lists.map((l) => (
                <label key={l.id}>
                  <input
                    type="checkbox"
                    checked={selectedLists.includes(l.id)}
                    onChange={(e) =>
                      change({
                        loopListIds: e.target.checked
                          ? [...selectedLists, l.id]
                          : selectedLists.filter((id) => id !== l.id),
                      })
                    }
                  />
                  {l.title}
                </label>
              ))}
            </div>
          </fieldset>
        )}

        <div className="learn-checks">
          <label>
            <input
              type="checkbox"
              checked={settings.english}
              onChange={(e) => change({ english: e.target.checked })}
            />
            朗读英文
          </label>
          <label>
            <input
              type="checkbox"
              checked={settings.chinese}
              onChange={(e) => change({ chinese: e.target.checked })}
            />
            朗读中文
          </label>
          <label>
            <input
              type="checkbox"
              checked={settings.shuffle}
              onChange={(e) => change({ shuffle: e.target.checked })}
            />
            随机单词 / 条目顺序
          </label>
          <label>
            <input
              type="checkbox"
              checked={settings.hiddenText}
              onChange={(e) => change({ hiddenText: e.target.checked })}
            />
            隐藏学习文本 · 纯听力
          </label>
        </div>
        <fieldset>
          <legend>选择朗读内容</legend>
          <div className="learn-checks">
            {types.map((type) => (
              <label key={type}>
                <input
                  type="checkbox"
                  checked={settings.enabled[type] !== false}
                  onChange={(e) =>
                    change({
                      enabled: {
                        ...settings.enabled,
                        [type]: e.target.checked,
                      },
                    })
                  }
                />
                {contentLabels[type] ?? type}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend>仅过滤朗读文本</legend>
          <div className="learn-checks">
            {(["ipa", "brackets", "symbols"] as const).map((key) => (
              <label key={key}>
                <input
                  type="checkbox"
                  checked={settings.filters[key]}
                  onChange={(e) =>
                    change({
                      filters: { ...settings.filters, [key]: e.target.checked },
                    })
                  }
                />
                {
                  {
                    ipa: "跳过国际音标",
                    brackets: "跳过括号内容",
                    symbols: "跳过特殊符号",
                  }[key]
                }
              </label>
            ))}
          </div>
          <label>
            指定不读内容，每行一项
            <textarea
              value={settings.filters.exclude}
              onChange={(e) =>
                change({
                  filters: { ...settings.filters, exclude: e.target.value },
                })
              }
            />
          </label>
        </fieldset>
        {!settings.hiddenText && (
          <details>
            <summary>
              查看过滤后的实际朗读文本（{control.queue.length} 条）
            </summary>
            <ol className="speech-preview">
              {control.queue.map((item) => (
                <li key={item.id}>
                  {item.listId ? `[${item.listId}] ` : ""}Speaker {item.speaker} ·{" "}
                  {item.speechText}
                </li>
              ))}
            </ol>
          </details>
        )}
      </details>

      {!control.supported && (
        <p role="alert">当前环境不支持系统朗读，请安装 Android APK 使用原生离线朗读。</p>
      )}
      {control.error && (
        <div className="learning-error" role="alert">
          <span>{control.error}</span>
          {isAndroid && missingVoiceError && (
            <button
              type="button"
              onClick={() => void openAndroidTtsSettings()}
            >
              打开系统语音设置
            </button>
          )}
        </div>
      )}

      {!locked && barHidden && (
        <button
          type="button"
          className="learning-show-bar"
          onClick={() => setBarHidden(false)}
        >
          显示播放控制栏
        </button>
      )}

      {!locked && !barHidden && (
        <footer className="learning-player" aria-label="统一学习播放器">
          <div className="learning-player-info">
            <strong>
              {settings.hiddenText
                ? "纯听力模式"
                : (control.active?.displayText ?? "准备学习")}
            </strong>
            <small role="status">
              {control.active?.listId ? `${control.active.listId} · ` : ""}
              {stateLabels[control.state]} ·{" "}
              {Math.min(control.cursor + 1, control.queue.length)} /{" "}
              {control.queue.length}
            </small>
          </div>
          <div className="learn-actions">
            <button
              onClick={() => control.step(-1)}
              disabled={!control.queue.length}
            >
              上一词
            </button>
            <button
              className="primary"
              onClick={control.toggle}
              disabled={
                !control.supported || !control.queue.length || !!control.turn
              }
            >
              {control.state === "playing"
                ? "暂停"
                : control.state === "paused"
                  ? "继续"
                  : "播放"}
            </button>
            <button onClick={control.stop}>停止</button>
            <button
              onClick={() => control.step(1)}
              disabled={!control.queue.length}
            >
              下一词
            </button>
            <button
              type="button"
              aria-label="隐藏播放控制栏"
              onClick={() => setBarHidden(true)}
            >
              隐藏
            </button>
          </div>
        </footer>
      )}
    </>
  );
}
