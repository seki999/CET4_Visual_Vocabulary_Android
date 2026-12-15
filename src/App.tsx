import {
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { useNavigate, useParams, Routes, Route } from "react-router-dom";
import {
  BookOpen,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Square,
  Settings2,
  Search,
  Menu,
  X,
  Volume2,
  ArrowUp,
  ArrowDown,
  Maximize2,
  Minimize2,
} from "lucide-react";
import {
  asset,
  fields,
  labels,
  fieldText,
  meaningWithPartOfSpeech,
  type List,
  type Word,
  type Picture,
  type Field,
} from "./types";
import { loadLibrary, safePosition } from "./data";
import { useStore, type Settings } from "./store";
import { SpeechPlayer, type Status } from "./speech";
import { ImageOverlayContent } from "./ImageOverlayContent";
import { LearningEntrances } from "./learning/Entrances";
import {
  isAndroid,
  native,
  openAndroidTtsSettings,
  subscribeNativeState,
  type PlaybackState,
  type Voice,
} from "./native";

const LearningRouter = lazy(() => import("./learning/LearningRouter"));

function PictureView({
  picture,
  onOpen,
  eager = false,
  fit = false,
}: {
  picture: Picture;
  onOpen: () => void;
  eager?: boolean;
  fit?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [picture.src]);

  if (failed) {
    return <div className="empty-picture">图片无法读取 · 仍可正常朗读</div>;
  }
  return (
    <img
      className={
        fit
          ? "fit-image"
          : picture.heightMode === "fixed"
            ? "fixed-height"
            : "auto-height"
      }
      loading={eager ? "eager" : "lazy"}
      onDoubleClick={(e) => {
        e.stopPropagation();
        onOpen();
      }}
      onClick={(e) => {
        e.stopPropagation();
        onOpen();
      }}
      onError={() => setFailed(true)}
      src={asset(picture.src)}
      alt={picture.alt}
      style={
        fit
          ? {
              display: "block",
              width: "auto",
              height: "auto",
              maxWidth: "100vw",
              maxHeight: "100dvh",
              objectFit: "contain",
              objectPosition: "center",
            }
          : {
              display: "block",
              width: `${picture.widthPercent}%`,
              height:
                picture.heightMode === "fixed"
                  ? (picture.height ?? 300)
                  : "auto",
              aspectRatio:
                picture.heightMode === "fixed" ||
                !picture.aspectRatio ||
                picture.aspectRatio === "original"
                  ? undefined
                  : picture.aspectRatio,
              objectFit: "contain",
              objectPosition: picture.objectPosition,
              transform: `rotate(${picture.rotation}deg) scale(${picture.zoom ?? 1})`,
            }
      }
    />
  );
}

function NumericSettingInput({
  value,
  min,
  max,
  step,
  onCommit,
}: {
  value: number;
  min: number;
  max: number;
  step: number;
  onCommit: (value: number) => void;
}) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  function commit() {
    const parsed = Number(draft);
    if (draft.trim() === "" || !Number.isFinite(parsed)) {
      setDraft(String(value));
      return;
    }
    const normalized = Math.min(max, Math.max(min, parsed));
    setDraft(String(normalized));
    if (normalized !== value) onCommit(normalized);
  }
  return (
    <input
      type="number"
      min={min}
      max={max}
      step={step}
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
      }}
    />
  );
}

function Reader() {
  const navigate = useNavigate(),
    params = useParams();
  const {
    settings: c,
    set,
    setList,
    listId,
    positions,
    wordIds,
    setPosition,
  } = useStore();
  const [lists, setLists] = useState<List[]>([]);
  const [status, setStatus] = useState<Status>("stopped");
  const [panel, setPanel] = useState<"speech" | "display" | null>(null);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [controlsActivity, setControlsActivity] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [nativeVoices, setNativeVoices] = useState<Voice[]>([]);
  const [webVoices, setWebVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [query, setQuery] = useState("");
  const [drawer, setDrawer] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [error, setError] = useState("");
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const [following, setFollowing] = useState(true);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxOverlay, setLightboxOverlay] = useState(true);
  const [imageZoomed, setImageZoomed] = useState(false);
  const [fsToolsVisible, setFsToolsVisible] = useState(true);
  const [fsFillCover, setFsFillCover] = useState(false);
  const [fsImgRatio, setFsImgRatio] = useState(2100 / 900);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const fsTouch = useRef<{ x: number; y: number } | null>(null);
  const [compactScreen, setCompactScreen] = useState(
    () => matchMedia("(max-width:1366px)").matches,
  );

  const refs = useRef<Record<string, HTMLElement | null>>({});
  const webPlayer = useRef<SpeechPlayer | null>(null);
  const playbackItems = useRef<{ listId: string; index: number }[]>([]);
  const playbackNavigate = useRef(navigate);
  playbackNavigate.current = navigate;

  useEffect(() => {
    let alive = true;
    loadLibrary()
      .then((all) => {
        if (alive) setLists(all);
      })
      .catch((e) => {
        if (alive) setError(String(e));
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (params.listId && lists.some((l) => l.id === params.listId)) {
      setList(params.listId);
    }
  }, [params.listId, lists, setList]);

  const list = lists.find((l) => l.id === listId) ?? lists[0];
  const activeListId = list?.id ?? listId;
  const items = list?.items ?? [];
  const index = list
    ? safePosition(list, positions[list.id] ?? 0, wordIds[list.id] ?? "")
    : 0;
  const current = items[index];

  // Android immersive fullscreen integration + web fullscreen fallback
  useEffect(() => {
    if (fullscreen) setFsToolsVisible(true);
    if (!isAndroid) {
      const sync = () => setFullscreen(Boolean(document.fullscreenElement));
      document.addEventListener("fullscreenchange", sync);
      return () => document.removeEventListener("fullscreenchange", sync);
    }
    void native.command({ action: "fullscreen", fullscreen });
    return () => {
      void native.command({ action: "fullscreen", fullscreen: false });
    };
  }, [fullscreen]);

  // Preload adjacent word images so fullscreen switching has zero flicker or blank frames.
  useEffect(() => {
    if (!items.length) return;
    for (const offset of [1, 2, -1]) {
      const neighbor = items[index + offset];
      const src = neighbor?.images[0]?.src;
      if (src) {
        const img = new Image();
        img.src = asset(src);
      }
    }
  }, [items, index]);

  async function toggleFullscreen() {
    if (isAndroid) {
      setFullscreen((f) => !f);
      return;
    }
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      setFullscreen((f) => !f);
    }
  }

  useEffect(() => {
    const media = matchMedia("(max-width:1366px)");
    const change = () => {
      setCompactScreen(media.matches);
      setControlsVisible(true);
    };
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);

  const autoHideControls = compactScreen || (fullscreen && c.mode === "image");
  useEffect(() => {
    if (status !== "playing" || !autoHideControls) {
      setControlsVisible(true);
      return;
    }
    if (!controlsVisible || panel) return;
    const timer = setTimeout(() => setControlsVisible(false), 5000);
    return () => clearTimeout(timer);
  }, [status, autoHideControls, controlsVisible, controlsActivity, panel]);

  function showControls() {
    setControlsVisible(true);
    setControlsActivity((n) => n + 1);
  }

  // Escape closes modals, drawers, lightbox, and fullscreen (triggered by Android Back key too).
  useEffect(() => {
    const close = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (lightboxOpen) setLightboxOpen(false);
        else if (panel) setPanel(null);
        else if (drawer) setDrawer(false);
        else if (fullscreen) setFullscreen(false);
      }
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [lightboxOpen, panel, drawer, fullscreen]);

  useEffect(() => {
    setImageZoomed(false);
    if (!lightboxOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [lightboxOpen]);

  // Voices list (offline Android voices or desktop Web Speech voices)
  useEffect(() => {
    if (isAndroid) {
      native
        .getVoices()
        .then((r) => setNativeVoices(r.voices))
        .catch(() => setNativeVoices([]));
      return;
    }
    if (!("speechSynthesis" in window)) return;
    const synth = window.speechSynthesis;
    const refresh = () => setWebVoices(synth.getVoices());
    refresh();
    synth.addEventListener("voiceschanged", refresh);
    return () => synth.removeEventListener("voiceschanged", refresh);
  }, []);

  // Android Native TTS synchronization
  useEffect(() => {
    if (!isAndroid) return;
    return subscribeNativeState((snap: PlaybackState) => {
      if (snap.mode === "vocabulary") {
        setStatus(snap.status);
        if (snap.error) setError(snap.error);
        if (snap.listId) {
          useStore.getState().setPosition(snap.listId, snap.index, snap.wordId);
          if (snap.listId !== useStore.getState().listId) {
            useStore.getState().setList(snap.listId);
            playbackNavigate.current(`/list/${snap.listId}`);
          }
        }
      } else if (snap.status === "playing" || snap.status === "paused") {
        setStatus("stopped");
      }
    });
  }, []);

  // Push Reader settings changes to Android Native service (applied cleanly at next speech boundary)
  useEffect(() => {
    if (!isAndroid) return;
    void native
      .command({ action: "settings", settings: c })
      .catch((e) => setError(String(e)));
  }, [c]);

  // Desktop browser fallback player
  useEffect(() => {
    if (isAndroid || !("speechSynthesis" in window)) return;
    webPlayer.current = new SpeechPlayer(
      window.speechSynthesis,
      setStatus,
      (n) => {
        const item = playbackItems.current[n];
        if (!item) return;
        setPosition(item.listId, item.index);
        if (item.listId !== useStore.getState().listId) {
          setList(item.listId);
          playbackNavigate.current(`/list/${item.listId}`);
        }
      },
      setError,
    );
    return () => {
      webPlayer.current?.stop();
    };
  }, [setPosition, setList]);

  function scrollToWord(id: string) {
    const card = refs.current[id];
    if (!card) return;
    const main = card.closest("main");
    const available =
      main && getComputedStyle(main).overflowY === "auto"
        ? main.clientHeight
        : window.innerHeight - 130;
    card.scrollIntoView({
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
      block: card.clientHeight > available ? "start" : c.scrollPosition,
    });
  }

  useEffect(() => {
    if (c.autoScroll && following && current && status !== "stopped") {
      scrollToWord(current.id);
    }
  }, [current?.id, c.autoScroll, c.scrollPosition, following, status]);

  async function nativeCommand(
    action: string,
    n = index,
    id = activeListId,
  ) {
    try {
      if (action === "play") await native.requestNotifications();
      const targetList = lists.find((l) => l.id === id);
      await native.command({
        action,
        index: n,
        listId: id,
        wordId: targetList?.items[n]?.id,
        settings: useStore.getState().settings,
      });
    } catch (e) {
      setError(String(e));
    }
  }

  function play(n = index) {
    setError("");
    setFollowing(true);
    if (isAndroid) {
      void nativeCommand("play", n, activeListId);
      if (n === index && c.autoScroll && current) scrollToWord(current.id);
      return;
    }
    const selectedIds = c.loopListIds;
    const targetLists =
      c.multiListLoop && !c.currentOnly
        ? lists.filter(
            (l) => selectedIds.length === 0 || selectedIds.includes(l.id),
          )
        : list
          ? [list]
          : [];
    const queue = targetLists.flatMap((entry) =>
      entry.items.map((word, idx) => ({ listId: entry.id, index: idx, word })),
    );
    const start = queue.findIndex(
      (item) => item.listId === activeListId && item.index === n,
    );
    playbackItems.current = queue;
    webPlayer.current?.play(
      queue.map((item) => item.word),
      Math.max(0, start),
      c,
    );
    if (n === index && c.autoScroll && current) scrollToWord(current.id);
  }

  function selectWord(n: number) {
    const next = Math.max(0, Math.min(items.length - 1, n));
    setPosition(activeListId, next, items[next]?.id);
    if (isAndroid) {
      void nativeCommand(status !== "stopped" ? "seek" : "select", next);
    } else if (status !== "stopped") {
      play(next);
    }
  }

  function jump(direction: number) {
    if (isAndroid && status !== "stopped") {
      void nativeCommand(direction > 0 ? "next" : "previous");
      return;
    }
    selectWord(index + direction);
  }

  function toggle() {
    if (isAndroid) {
      if (status === "playing") void nativeCommand("pause");
      else if (status === "paused") void nativeCommand("resume");
      else play();
      return;
    }
    if (status === "playing") webPlayer.current?.pause();
    else if (status === "paused") webPlayer.current?.resume();
    else play();
  }

  function stopPlayback() {
    if (isAndroid) {
      void nativeCommand("stop");
    } else {
      webPlayer.current?.stop();
    }
    setPosition(activeListId, 0, items[0]?.id);
    setFollowing(true);
    const first = items[0];
    if (first) scrollToWord(first.id);
  }

  function toggleOrderField(f: Field) {
    if (!c.order.includes(f)) {
      const canonical = c.order.every(
        (field, i) =>
          i === 0 || fields.indexOf(c.order[i - 1]) < fields.indexOf(field),
      );
      set({
        order: canonical
          ? fields.filter((field) => field === f || c.order.includes(field))
          : [...c.order, f],
      });
    } else {
      set({ order: c.order.filter((x) => x !== f) });
    }
  }

  function renderField(w: Word, f: Field) {
    return (
      <div key={f} className={`field field-${f.replace(".", "-")}`}>
        {f !== "word" && <small>{labels[f]}</small>}
        <span>
          {f === "meaning" ? meaningWithPartOfSpeech(w) : fieldText(w, f)}
        </span>
      </div>
    );
  }

  const results = query
    ? lists.flatMap((l) =>
        l.items
          .filter((w) =>
            `${w.word} ${w.meaning} ${w.example.en}`
              .toLowerCase()
              .includes(query.toLowerCase()),
          )
          .map((w) => ({ l, w })),
      )
    : [];

  const totalWords = lists.reduce((sum, l) => sum + l.items.length, 0);

  const imageFullscreen = fullscreen && c.mode === "image";
  const imageFocus = false;

  useEffect(() => {
    if (fullscreen || !current) return;
    if (c.autoScroll) {
      requestAnimationFrame(() => scrollToWord(current.id));
    }
  }, [fullscreen]);

  return (
    <div
      className={`app ${collapsed ? "collapsed" : ""} ${fullscreen ? "immersive-fullscreen" : ""} ${imageFullscreen ? "image-fullscreen" : ""} ${!controlsVisible ? "player-hidden" : ""}`}
      style={
        {
          "--reading-size": `${c.font}px`,
          "--text-ratio": `${c.ratio}%`,
        } as CSSProperties
      }
    >
      {fullscreen && !imageFullscreen && (
        <button
          className="exit-fullscreen"
          type="button"
          aria-label="退出全屏模式"
          onClick={() => void toggleFullscreen()}
        >
          <Minimize2 size={18} />
        </button>
      )}

      {imageFullscreen && current && (
        <section
          className="fs-stage fullscreen"
          role="dialog"
          aria-modal="true"
          aria-label="纯图片全屏学习"
          onTouchStart={(e) => {
            const t = e.touches[0];
            if (t) fsTouch.current = { x: t.clientX, y: t.clientY };
          }}
          onTouchEnd={(e) => {
            const t = e.changedTouches[0];
            const start = fsTouch.current;
            fsTouch.current = null;
            if (!t || !start) return;
            const dx = t.clientX - start.x;
            const dy = t.clientY - start.y;
            if (Math.abs(dx) > 60 && Math.abs(dy) < 50) {
              jump(dx < 0 ? 1 : -1);
            }
          }}
          onClick={() => {
            if (c.reveal && !revealed.has(current.id)) {
              setRevealed((prev) => new Set(prev).add(current.id));
            } else {
              setFsToolsVisible((v) => !v);
            }
          }}
        >
          {fsToolsVisible && (
            <div
              className="fs-tools"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setFsFillCover((v) => !v)}
              >
                {fsFillCover ? "完整显示" : "铺满全屏"}
              </button>
              <button
                type="button"
                onClick={() => setFsToolsVisible(false)}
              >
                隐藏按钮
              </button>
              <button
                type="button"
                className="fs-exit-btn"
                onClick={() => void toggleFullscreen()}
              >
                退出全屏
              </button>
            </div>
          )}

          <div
            className={`fs-picture-frame ${fsFillCover ? "fill-cover" : ""}`}
            style={{ "--img-ratio": String(fsImgRatio) } as CSSProperties}
          >
            {current.images[0] ? (
              <img
                className="fs-img"
                src={asset(current.images[0].src)}
                alt={current.images[0].alt || current.word}
                loading="eager"
                decoding="sync"
                onLoad={(e) => {
                  const nw = e.currentTarget.naturalWidth;
                  const nh = e.currentTarget.naturalHeight;
                  if (nw > 0 && nh > 0) setFsImgRatio(nw / nh);
                }}
              />
            ) : (
              <div className="fs-empty">此词暂无图片 · 仍可正常朗读</div>
            )}

            {(!c.reveal || revealed.has(current.id)) && (
              <div
                className={`fs-overlay pos-${c.overlayPosition}`}
                style={{
                  color: c.overlayColor,
                  fontSize: `${c.overlaySize}px`,
                  background: `rgba(0, 0, 0, ${c.overlayBackground})`,
                }}
              >
                <ImageOverlayContent
                  word={current}
                  selected={c.overlay}
                  showIpa={c.imageIpa}
                />
              </div>
            )}

            {c.reveal && !revealed.has(current.id) && (
              <button
                type="button"
                className="reveal-button"
                onClick={(e) => {
                  e.stopPropagation();
                  setRevealed((prev) => new Set(prev).add(current.id));
                }}
              >
                点击显示单词与释义
              </button>
            )}
          </div>

          {fsToolsVisible && (
            <div
              className="fs-player"
              onClick={(e) => e.stopPropagation()}
            >
              <span className="fs-progress">
                {list?.title} · {index + 1} / {items.length}
              </span>
              <div className="fs-player-buttons">
                <button
                  type="button"
                  aria-label="上一词"
                  onClick={() => jump(-1)}
                >
                  <SkipBack size={18} />
                </button>
                <button
                  type="button"
                  className="play-button"
                  aria-label={
                    status === "playing"
                      ? "暂停"
                      : status === "paused"
                        ? "恢复播放"
                        : "播放"
                  }
                  onClick={toggle}
                >
                  {status === "playing" ? (
                    <Pause size={20} />
                  ) : (
                    <Play size={20} />
                  )}
                </button>
                <button
                  type="button"
                  aria-label="停止"
                  onClick={stopPlayback}
                >
                  <Square size={16} />
                </button>
                <button
                  type="button"
                  aria-label="下一词"
                  onClick={() => jump(1)}
                >
                  <SkipForward size={18} />
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      <aside className={drawer ? "sidebar open" : "sidebar"}>
        <div className="brand">
          <BookOpen size={25} />
          <div>
            CET-4<span>VISUAL VOCABULARY</span>
          </div>
          <button
            className="mobile"
            onClick={() => setDrawer(false)}
            aria-label="关闭导航"
          >
            <X />
          </button>
        </div>
        <div className="sidebar-caption">离线四级可视化学习空间</div>
        <label className="search">
          <Search size={18} />
          <input
            aria-label="搜索词汇"
            placeholder="搜索单词、释义、例句…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <div className="nav-title">
          VOCABULARY LISTS <span>{lists.length}</span>
        </div>
        <nav>
          {lists.map((l, i) => (
            <button
              key={l.id}
              className={l.id === activeListId ? "nav-item active" : "nav-item"}
              onClick={() => {
                setList(l.id);
                navigate(`/list/${l.id}`);
                if (isAndroid) {
                  const pos = safePosition(
                    l,
                    positions[l.id] ?? 0,
                    wordIds[l.id] ?? "",
                  );
                  void nativeCommand("select", pos, l.id);
                }
                setDrawer(false);
                setQuery("");
              }}
            >
              <span className="list-number">
                {String(i + 1).padStart(2, "0")}
              </span>
              <span>
                {l.title}
                <small>{l.items.length} 个词条</small>
              </span>
              <span className="nav-dot" />
            </button>
          ))}
        </nav>
        <footer>
          <span className="status-dot" /> 完全离线学习
          <br />
          <small>{totalWords} 个词条 · 进度自动保存</small>
        </footer>
      </aside>

      {drawer && <div className="scrim" onClick={() => setDrawer(false)} />}

      <main
        onClickCapture={(e) => {
          if (!controlsVisible) {
            e.stopPropagation();
            e.preventDefault();
            showControls();
          }
        }}
      >
        <header>
          <div className="breadcrumb">
            <button
              aria-label="切换列表菜单"
              onClick={() =>
                window.innerWidth > 1100
                  ? setCollapsed(!collapsed)
                  : setDrawer(!drawer)
              }
            >
              <Menu size={20} />
            </button>
            学习空间 <span>/</span> {list?.title ?? "加载中"}
          </div>
          <div className="header-actions">
            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              aria-label={fullscreen ? "退出全屏" : "进入全屏"}
              title={fullscreen ? "退出全屏" : "进入全屏"}
            >
              {fullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
              {fullscreen ? "退出全屏" : "全屏"}
            </button>
            <button
              type="button"
              onClick={() => setPanel(panel === "display" ? null : "display")}
            >
              <Settings2 size={17} /> 显示设置
            </button>
            <button
              type="button"
              onClick={() => setPanel(panel === "speech" ? null : "speech")}
            >
              <Volume2 size={17} /> 朗读设置
            </button>
          </div>
        </header>

        <section className="intro">
          <div>
            <div className="eyebrow">LEARN IT. SEE IT. REMEMBER IT.</div>
            <h1>
              {list?.title ?? "Vocabulary"} <span>词汇学习</span>
            </h1>
            <p>支持完全离线图文学习、后台原生朗读、六维记忆与 3D 动态讲解。</p>
          </div>
          <div className="progress">
            <strong>
              {String(index + 1).padStart(2, "0")}
              <span> / {items.length}</span>
            </strong>
            <small>当前学习位置</small>
            <div>
              <i
                style={{
                  width: `${items.length ? ((index + 1) / items.length) * 100 : 0}%`,
                }}
              />
            </div>
          </div>
        </section>

        <section className="toolbar">
          <div className="modes">
            {(
              [
                ["both", "图文"],
                ["text", "纯文字"],
                ["image", "纯图片"],
              ] as const
            ).map(([mode, title]) => (
              <button
                key={mode}
                className={c.mode === mode ? "selected" : ""}
                onClick={() => set({ mode })}
              >
                {title}
              </button>
            ))}
          </div>
          <div className="toolbar-settings">
            <button
              type="button"
              onClick={() => setPanel(panel === "display" ? null : "display")}
            >
              <Settings2 size={17} /> 显示设置
            </button>
            <button
              type="button"
              onClick={() => setPanel(panel === "speech" ? null : "speech")}
            >
              <Volume2 size={17} /> 朗读设置
            </button>
          </div>
        </section>

        <LearningEntrances listId={activeListId} />

        {error && (
          <div className="error" role="alert">
            <span>{error}</span>
            <div className="error-actions">
              {isAndroid && error.includes("离线") && (
                <button
                  type="button"
                  onClick={() => void openAndroidTtsSettings()}
                >
                  打开系统语音设置
                </button>
              )}
              <button type="button" onClick={() => setError("")}>
                关闭
              </button>
            </div>
          </div>
        )}

        {panel === "display" && (
          <section className="panel" aria-label="显示设置">
            <div className="panel-head">
              <strong>显示与平板优化设置</strong>
              <button type="button" onClick={() => setPanel(null)}>
                完成
              </button>
            </div>
            <div className="panel-grid">
              <label>
                正文字号（{c.font}px）
                <NumericSettingInput
                  value={c.font}
                  min={14}
                  max={48}
                  step={1}
                  onCommit={(font) => set({ font })}
                />
              </label>
              <label>
                图文文字占比（{c.ratio}%）
                <NumericSettingInput
                  value={c.ratio}
                  min={30}
                  max={75}
                  step={5}
                  onCommit={(ratio) => set({ ratio })}
                />
              </label>
              <label>
                图片覆盖字号（{c.overlaySize}px）
                <NumericSettingInput
                  value={c.overlaySize}
                  min={14}
                  max={64}
                  step={1}
                  onCommit={(overlaySize) => set({ overlaySize })}
                />
              </label>
              <label>
                覆盖背景透明度（{c.overlayBackground}）
                <NumericSettingInput
                  value={c.overlayBackground}
                  min={0}
                  max={1}
                  step={0.05}
                  onCommit={(overlayBackground) => set({ overlayBackground })}
                />
              </label>
              <label>
                覆盖文字颜色
                <input
                  type="color"
                  value={c.overlayColor}
                  onChange={(e) => set({ overlayColor: e.target.value })}
                />
              </label>
              <label>
                覆盖文字位置
                <select
                  value={c.overlayPosition}
                  onChange={(e) =>
                    set({
                      overlayPosition: e.target
                        .value as Settings["overlayPosition"],
                    })
                  }
                >
                  <option value="top">顶部</option>
                  <option value="center">中央</option>
                  <option value="bottom">底部</option>
                </select>
              </label>
            </div>
            <div className="checks">
              <label>
                <input
                  type="checkbox"
                  checked={c.imageIpa}
                  onChange={(e) => set({ imageIpa: e.target.checked })}
                />
                图片覆盖显示音标（仅显示不朗读）
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={c.reveal}
                  onChange={(e) => set({ reveal: e.target.checked })}
                />
                看图猜词模式（点击图片显示答案）
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={c.autoScroll}
                  onChange={(e) => set({ autoScroll: e.target.checked })}
                />
                播放时自动滚动跟随
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={c.wake}
                  onChange={(e) => set({ wake: e.target.checked })}
                />
                朗读时保持屏幕常亮（可手动按电源键锁屏后台朗读）
              </label>
            </div>
            <div className="field-toggles">
              <p>可见字段 / 图片覆盖字段</p>
              {fields.map((f) => (
                <div className="field-row" key={f}>
                  <span>{labels[f]}</span>
                  <label>
                    <input
                      type="checkbox"
                      checked={c.visible.includes(f)}
                      onChange={() =>
                        set({
                          visible: c.visible.includes(f)
                            ? c.visible.filter((x) => x !== f)
                            : [...c.visible, f],
                        })
                      }
                    />
                    文字显示
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={c.overlay.includes(f)}
                      onChange={() =>
                        set({
                          overlay: c.overlay.includes(f)
                            ? c.overlay.filter((x) => x !== f)
                            : [...c.overlay, f],
                        })
                      }
                    />
                    图片覆盖
                  </label>
                </div>
              ))}
            </div>
          </section>
        )}

        {panel === "speech" && (
          <section className="panel" aria-label="朗读设置">
            <div className="panel-head">
              <strong>Android 原生离线朗读设置</strong>
              <button type="button" onClick={() => setPanel(null)}>
                完成
              </button>
            </div>

            <div className="checks">
              <label>
                <input
                  type="checkbox"
                  checked={c.currentOnly}
                  onChange={(e) =>
                    set({
                      currentOnly: e.target.checked,
                      ...(e.target.checked
                        ? { loop: false, multiListLoop: false }
                        : {}),
                    })
                  }
                />
                当前单词循环
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={c.loop}
                  onChange={(e) =>
                    set({
                      loop: e.target.checked,
                      ...(e.target.checked
                        ? { currentOnly: false, multiListLoop: false }
                        : {}),
                    })
                  }
                />
                当前 List 循环
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={c.multiListLoop}
                  onChange={(e) =>
                    set({
                      multiListLoop: e.target.checked,
                      ...(e.target.checked
                        ? {
                            currentOnly: false,
                            loop: false,
                            loopListIds:
                              c.loopListIds.length > 0
                                ? c.loopListIds
                                : lists.map((l) => l.id),
                          }
                        : {}),
                    })
                  }
                />
                多个 List 连续循环
              </label>
            </div>

            {c.multiListLoop && (
              <fieldset className="multi-list-box">
                <legend>选择连续循环的 List</legend>
                <div className="multi-list-actions">
                  <button
                    type="button"
                    onClick={() => set({ loopListIds: lists.map((l) => l.id) })}
                  >
                    全选全部 List
                  </button>
                  <button
                    type="button"
                    onClick={() => set({ loopListIds: [] })}
                  >
                    清空选择
                  </button>
                </div>
                <div className="checks">
                  {lists.map((l) => (
                    <label key={l.id}>
                      <input
                        type="checkbox"
                        checked={c.loopListIds.includes(l.id)}
                        onChange={(e) =>
                          set({
                            loopListIds: e.target.checked
                              ? [...c.loopListIds, l.id]
                              : c.loopListIds.filter((id) => id !== l.id),
                          })
                        }
                      />
                      {l.title}（{l.items.length} 词）
                    </label>
                  ))}
                </div>
                {!lists.some((l) => c.loopListIds.includes(l.id)) && (
                  <p role="alert">请至少选择一个 List。</p>
                )}
              </fieldset>
            )}

            <div className="panel-grid">
              <label>
                英语语速（默认 0.8）
                <NumericSettingInput
                  value={c.enRate}
                  min={0.1}
                  max={3}
                  step={0.1}
                  onCommit={(enRate) => set({ enRate })}
                />
              </label>
              <label>
                中文语速（默认 1.2）
                <NumericSettingInput
                  value={c.zhRate}
                  min={0.1}
                  max={3}
                  step={0.1}
                  onCommit={(zhRate) => set({ zhRate })}
                />
              </label>
              <label>
                音调
                <NumericSettingInput
                  value={c.pitch}
                  min={0.5}
                  max={2}
                  step={0.1}
                  onCommit={(pitch) => set({ pitch })}
                />
              </label>
              <label>
                音量
                <NumericSettingInput
                  value={c.volume}
                  min={0}
                  max={1}
                  step={0.1}
                  onCommit={(volume) => set({ volume })}
                />
              </label>
              <label>
                英语口音
                <select
                  value={c.accent}
                  onChange={(e) =>
                    set({
                      accent: e.target.value as Settings["accent"],
                      enVoice: "",
                    })
                  }
                >
                  <option value="en-US">美式英语 (en-US)</option>
                  <option value="en-GB">英式英语 (en-GB)</option>
                </select>
              </label>
              <label>
                英语离线声音
                <select
                  value={c.enVoice}
                  onChange={(e) => set({ enVoice: e.target.value })}
                >
                  <option value="">自动选择系统离线英语声音</option>
                  {isAndroid
                    ? nativeVoices
                        .filter((v) => v.language.startsWith("en"))
                        .map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.id} · {v.language}
                          </option>
                        ))
                    : webVoices
                        .filter((v) => v.lang.startsWith("en"))
                        .map((v) => (
                          <option key={v.voiceURI} value={v.voiceURI}>
                            {v.name} · {v.lang}
                          </option>
                        ))}
                </select>
              </label>
              <label>
                中文离线声音
                <select
                  value={c.zhVoice}
                  onChange={(e) => set({ zhVoice: e.target.value })}
                >
                  <option value="">自动选择系统离线中文声音</option>
                  {isAndroid
                    ? nativeVoices
                        .filter((v) => v.language.startsWith("zh"))
                        .map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.id} · {v.language}
                          </option>
                        ))
                    : webVoices
                        .filter((v) => v.lang.startsWith("zh"))
                        .map((v) => (
                          <option key={v.voiceURI} value={v.voiceURI}>
                            {v.name} · {v.lang}
                          </option>
                        ))}
                </select>
              </label>
              <label>
                字段重复次数
                <NumericSettingInput
                  value={c.fieldRepeat}
                  min={1}
                  max={20}
                  step={1}
                  onCommit={(fieldRepeat) => set({ fieldRepeat })}
                />
              </label>
              <label>
                单词重复次数
                <NumericSettingInput
                  value={c.repeat}
                  min={1}
                  max={20}
                  step={1}
                  onCommit={(repeat) => set({ repeat })}
                />
              </label>
              <label>
                字段间隔（ms）
                <NumericSettingInput
                  value={c.gap}
                  min={0}
                  max={60000}
                  step={100}
                  onCommit={(gap) => set({ gap })}
                />
              </label>
              <label>
                单词间隔（ms）
                <NumericSettingInput
                  value={c.itemGap}
                  min={0}
                  max={60000}
                  step={100}
                  onCommit={(itemGap) => set({ itemGap })}
                />
              </label>
            </div>

            <div className="checks">
              <label>
                <input
                  type="checkbox"
                  checked={c.filterBrackets}
                  onChange={(e) => set({ filterBrackets: e.target.checked })}
                />
                过滤括号内不需要朗读的内容
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={c.filterIpa}
                  onChange={(e) => set({ filterIpa: e.target.checked })}
                />
                自动跳过国际音标与词性符号
              </label>
            </div>

            <div className="order-box">
              <div className="order-head">
                <span>朗读字段与顺序</span>
                <button
                  type="button"
                  onClick={() => set({ order: [...fields] })}
                >
                  恢复默认六字段顺序
                </button>
              </div>
              <div className="checks">
                {fields.map((f) => (
                  <label key={f}>
                    <input
                      type="checkbox"
                      checked={c.order.includes(f)}
                      onChange={() => toggleOrderField(f)}
                    />
                    {labels[f]}
                  </label>
                ))}
              </div>
              {c.order.map((f, i) => (
                <div className="order-row" key={f}>
                  <span>
                    {i + 1}. {labels[f]}
                  </span>
                  <div>
                    <button
                      type="button"
                      disabled={i === 0}
                      aria-label={`上移 ${labels[f]}`}
                      onClick={() => {
                        const next = [...c.order];
                        [next[i - 1], next[i]] = [next[i], next[i - 1]];
                        set({ order: next });
                      }}
                    >
                      <ArrowUp size={15} />
                    </button>
                    <button
                      type="button"
                      disabled={i === c.order.length - 1}
                      aria-label={`下移 ${labels[f]}`}
                      onClick={() => {
                        const next = [...c.order];
                        [next[i + 1], next[i]] = [next[i], next[i + 1]];
                        set({ order: next });
                      }}
                    >
                      <ArrowDown size={15} />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {isAndroid && (
              <div className="tts-system-tip">
                <small>
                  离线朗读需在 Android 系统文字转语音中安装英语与中文离线语音包。
                </small>
                <button
                  type="button"
                  onClick={() => void openAndroidTtsSettings()}
                >
                  打开系统 TTS 语音设置
                </button>
              </div>
            )}
          </section>
        )}

        {query && (
          <section className="search-results" aria-label="搜索结果">
            <div className="search-results-head">
              <strong>
                搜索 “{query}” · 找到 {results.length} 条
              </strong>
              <button type="button" onClick={() => setQuery("")}>
                清除搜索
              </button>
            </div>
            {results.slice(0, 60).map(({ l, w }) => (
              <button
                key={`${l.id}-${w.id}`}
                className="search-result-item"
                onClick={() => {
                  const idx = l.items.findIndex((item) => item.id === w.id);
                  setList(l.id);
                  setPosition(l.id, Math.max(0, idx), w.id);
                  navigate(`/list/${l.id}`);
                  setQuery("");
                  if (isAndroid) {
                    void nativeCommand(
                      status !== "stopped" ? "seek" : "select",
                      Math.max(0, idx),
                      l.id,
                    );
                  }
                }}
              >
                <strong>{w.word}</strong>
                <span>
                  {l.title} · {meaningWithPartOfSpeech(w)}
                </span>
              </button>
            ))}
          </section>
        )}

        <section
          className={`cards mode-${c.mode}`}
          aria-label="单词列表"
          onWheel={() => {
            if (c.pauseFollow && status === "playing") setFollowing(false);
          }}
          onTouchStart={(e) => {
            const t = e.touches[0];
            if (t) touchStart.current = { x: t.clientX, y: t.clientY };
          }}
          onTouchMove={(e) => {
            const t = e.touches[0];
            const start = touchStart.current;
            if (
              t &&
              start &&
              !imageFullscreen &&
              !imageFocus &&
              c.pauseFollow &&
              status === "playing" &&
              Math.abs(t.clientY - start.y) > 32
            ) {
              setFollowing(false);
            }
          }}
          onTouchEnd={(e) => {
            const t = e.changedTouches[0];
            const start = touchStart.current;
            touchStart.current = null;
            if (!t || !start || (!imageFullscreen && !imageFocus)) return;
            const dx = t.clientX - start.x;
            const dy = t.clientY - start.y;
            if (Math.abs(dx) > 60 && Math.abs(dy) < 50) {
              jump(dx < 0 ? 1 : -1);
            }
          }}
        >
          {items.map((w, i) => {
            const active = i === index;
            const isRevealed = !c.reveal || revealed.has(w.id);
            return (
              <article
                key={w.id}
                ref={(el) => {
                  refs.current[w.id] = el;
                }}
                className={`card ${active ? "active current" : ""} word-transition`}
                onClick={() => selectWord(i)}
              >
                {c.mode !== "image" && (
                  <div className="card-text">
                    <div className="card-meta">
                      <span className="card-index">
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <span className="card-ipa">
                        UK {w.ipa.uk} · US {w.ipa.us}
                      </span>
                      <button
                        type="button"
                        className="card-play"
                        aria-label={`朗读 ${w.word}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          selectWord(i);
                          play(i);
                        }}
                      >
                        <Play size={15} />
                      </button>
                    </div>
                    {c.visible.map((f) => renderField(w, f))}
                  </div>
                )}

                {c.mode !== "text" && (
                  <div
                    className="card-image"
                    onClick={(e) => {
                      if (c.reveal && !isRevealed) {
                        e.stopPropagation();
                        setRevealed((prev) => new Set(prev).add(w.id));
                      }
                    }}
                  >
                    {w.images.length > 0 ? (
                      w.images.map((pic) => (
                        <div className="picture-box" key={pic.id}>
                          <PictureView
                            picture={pic}
                            eager={active}
                            fit={active && (imageFullscreen || imageFocus)}
                            onOpen={() => {
                              if (active && (imageFullscreen || imageFocus)) {
                                if (c.reveal && !isRevealed) {
                                  setRevealed((prev) =>
                                    new Set(prev).add(w.id),
                                  );
                                } else {
                                  setControlsVisible((v) => !v);
                                }
                                return;
                              }
                              if (c.reveal && !isRevealed) {
                                setRevealed((prev) => new Set(prev).add(w.id));
                              } else {
                                selectWord(i);
                                setLightboxOpen(true);
                              }
                            }}
                          />
                          {c.mode === "image" && isRevealed && (
                            <div
                              className={`image-overlay pos-${c.overlayPosition}`}
                              style={{
                                color: c.overlayColor,
                                fontSize: `${c.overlaySize}px`,
                                background: `rgba(0, 0, 0, ${c.overlayBackground})`,
                              }}
                            >
                              <ImageOverlayContent
                                word={w}
                                selected={c.overlay}
                                showIpa={c.imageIpa}
                              />
                            </div>
                          )}
                          {c.mode === "image" && c.reveal && !isRevealed && (
                            <button
                              type="button"
                              className="reveal-button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setRevealed((prev) => new Set(prev).add(w.id));
                              }}
                            >
                              点击显示单词与释义
                            </button>
                          )}
                        </div>
                      ))
                    ) : (
                      <div className="empty-picture">
                        此词暂无图片 · 仍可正常朗读
                        {c.mode === "image" && isRevealed && (
                          <div
                            className={`image-overlay pos-${c.overlayPosition}`}
                            style={{
                              color: c.overlayColor,
                              fontSize: `${c.overlaySize}px`,
                              background: `rgba(0, 0, 0, ${c.overlayBackground})`,
                            }}
                          >
                            <ImageOverlayContent
                              word={w}
                              selected={c.overlay}
                              showIpa={c.imageIpa}
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </section>

        {!following && status === "playing" && (
          <button
            type="button"
            className="resume-follow"
            onClick={() => {
              setFollowing(true);
              if (current) scrollToWord(current.id);
            }}
          >
            回到正在朗读的单词
          </button>
        )}

        <div className="player" role="region" aria-label="播放控制栏">
          <div className="player-current">
            <span className="player-icon">
              <Volume2 size={19} />
            </span>
            <div>
              <strong>{current?.word ?? "准备学习"}</strong>
              <small>
                {list?.title} · {index + 1} / {items.length}
              </small>
              <small role="status" aria-live="polite">
                {status === "playing"
                  ? "原生朗读中"
                  : status === "paused"
                    ? "已暂停，可继续"
                    : "准备学习"}
              </small>
            </div>
          </div>
          <div className="player-buttons">
            <button aria-label="从第一条播放" onClick={() => play(0)}>
              起点
            </button>
            <button aria-label="上一词" onClick={() => jump(-1)}>
              <SkipBack size={20} />
            </button>
            <button
              className="play-button"
              aria-label={
                status === "playing"
                  ? "暂停"
                  : status === "paused"
                    ? "恢复播放"
                    : "播放"
              }
              onClick={toggle}
            >
              {status === "playing" ? <Pause size={22} /> : <Play size={22} />}
            </button>
            <button aria-label="下一词" onClick={() => jump(1)}>
              <SkipForward size={20} />
            </button>
            <button
              aria-label="停止"
              title="结束朗读并回到第 1 条"
              onClick={stopPlayback}
            >
              <Square size={17} />
            </button>
          </div>
          <button
            className="player-config"
            onClick={() => setPanel(panel === "speech" ? null : "speech")}
          >
            EN {c.enRate}× / 中 {c.zhRate}× <Settings2 size={18} />
          </button>
          <button
            className="hide-controls"
            aria-label="隐藏播放控制"
            title="隐藏控制栏（轻触屏幕恢复）"
            onClick={() => setControlsVisible(false)}
          >
            <X size={18} />
          </button>
        </div>
      </main>

      {lightboxOpen && current && current.images[0] && (
        <div
          className="lightbox"
          role="dialog"
          aria-modal="true"
          aria-label="图片大图"
          onClick={() => setLightboxOpen(false)}
        >
          <div
            className="lightbox-toolbar"
            onClick={(e) => e.stopPropagation()}
          >
            <span>
              {current.word} · {index + 1}/{items.length}
            </span>
            <button onClick={() => jump(-1)} aria-label="上一词">
              <SkipBack size={16} />
            </button>
            <button onClick={toggle} aria-label={status === "playing" ? "暂停" : "播放"}>
              {status === "playing" ? <Pause size={16} /> : <Play size={16} />}
            </button>
            <button onClick={() => jump(1)} aria-label="下一词">
              <SkipForward size={16} />
            </button>
            <button onClick={() => setLightboxOverlay((v) => !v)}>
              {lightboxOverlay ? "隐藏文字" : "显示文字"}
            </button>
            <button onClick={() => setImageZoomed(!imageZoomed)}>
              {imageZoomed ? "适应屏幕" : "放大细节"}
            </button>
            <button
              aria-label="关闭大图"
              onClick={() => setLightboxOpen(false)}
            >
              <X />
            </button>
          </div>
          <div
            className={imageZoomed ? "lightbox-stage zoomed" : "lightbox-stage"}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="picture-box" key={current.id}>
              <PictureView
                picture={{
                  ...current.images[0],
                  heightMode: "auto",
                  aspectRatio: "original",
                  widthPercent: 100,
                  objectFit: "contain",
                  zoom: 1,
                  rotation: 0,
                }}
                eager
                fit={!imageZoomed}
                onOpen={() => setImageZoomed((z) => !z)}
              />
              {lightboxOverlay && !imageZoomed && (
                <div
                  className={`image-overlay pos-${c.overlayPosition}`}
                  style={{
                    color: c.overlayColor,
                    fontSize: `${c.overlaySize}px`,
                    background: `rgba(0, 0, 0, ${c.overlayBackground})`,
                  }}
                >
                  <ImageOverlayContent
                    word={current}
                    selected={c.overlay}
                    showIpa={c.imageIpa}
                  />
                </div>
              )}
            </div>
          </div>
          <div className="lightbox-caption">
            {imageZoomed ? "滑动查看画面细节" : "完整显示原图 · 朗读时自动切换下一词"}
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Reader />} />
      <Route path="/list/:listId" element={<Reader />} />
      <Route
        path="/learn/:listId"
        element={
          <Suspense fallback={<p className="route-loading">正在加载学习页面…</p>}>
            <LearningRouter />
          </Suspense>
        }
      />
      <Route
        path="/learn/:listId/:mode"
        element={
          <Suspense fallback={<p className="route-loading">正在加载学习页面…</p>}>
            <LearningRouter />
          </Suspense>
        }
      />
      <Route path="*" element={<Reader />} />
    </Routes>
  );
}
