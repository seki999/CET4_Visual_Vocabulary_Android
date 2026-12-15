// SVG / D3 / Canvas / CSS visualisation templates. 3D templates live in Stage (shared WebGL host).
import { useEffect, useMemo, useRef, useState } from "react";
import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, linkHorizontal, type SimulationNodeDatum } from "d3";
import { drawAbstract, type Palette } from "./abstract.ts";
import type { SceneSpec, VisualWord } from "./types.ts";

type Of<T extends SceneSpec["template"]> = Extract<SceneSpec, { template: T }>;
export interface TemplateProps<T extends SceneSpec["template"]> {
  scene: Of<T>;
  beat: number;
  word: VisualWord;
  playing: boolean;
}

function palette(el: Element | null): Palette {
  const style = el ? getComputedStyle(el) : undefined;
  const v = (name: string, fallback: string) => style?.getPropertyValue(name).trim() || fallback;
  return { ink: v("--learn-ink", "#202d3d"), muted: v("--learn-muted", "#5d6b7b"), accent: v("--learn-accent", "#335cbe"), paper: v("--learn-paper", "#ffffff"), good: "#2f9e5b", bad: "#c0392b", warn: "#e08a00" };
}

/** 1. Prefix / root / suffix split and recombination with letter tiles. */
export function Morph({ scene, beat }: TemplateProps<"morph">) {
  const index = Math.min(beat, scene.steps.length - 1);
  const step = scene.steps[index];
  const previous = index > 0 ? scene.steps[index - 1].result : scene.base;
  let prefix = 0;
  while (prefix < previous.length && previous[prefix] === step.result[prefix]) prefix++;
  const at = step.highlight ? step.result.lastIndexOf(step.highlight) : -1;
  const removed = previous.slice(prefix);
  return (
    <div className="tpl-morph">
      {scene.parts && scene.parts.some((p) => p.kind !== "whole") && (
        <div className="morph-parts">
          {scene.parts.map((p, i) => <span key={i} className={"part-" + p.kind}><b className="en">{p.text}</b><small className="zh">{p.meaning}</small></span>)}
        </div>
      )}
      <div className="morph-tiles en" aria-label={step.result} key={index}>
        {[...step.result].map((ch, i) => (
          <span key={i} className={"tile" + (i >= prefix ? " tile-new" : "") + (at >= 0 && i >= at && i < at + (step.highlight?.length ?? 0) ? " tile-hi" : "")} style={{ animationDelay: (i >= prefix ? (i - prefix) * 90 + 250 : i * 30) + "ms" }}>{ch}</span>
        ))}
        {removed && index > 0 && removed !== step.result.slice(prefix) && [...removed].map((ch, i) => <span key={"x" + i} className="tile tile-out" style={{ animationDelay: i * 60 + "ms" }}>{ch}</span>)}
      </div>
      <p className="morph-rule zh">{index > 0 && <span className="en">{previous} → {step.result}　</span>}{step.rule}</p>
      {scene.steps.length > 1 && <ol className="morph-track">{scene.steps.map((s, i) => <li key={i} className={i <= index ? "on" : ""}><span className="en">{s.result}</span></li>)}</ol>}
    </div>
  );
}

/** 3. Spelling and inflection flow chart: layered layout, edges drawn with d3 link paths. */
export function Flow({ scene, beat }: TemplateProps<"flow">) {
  const layout = useMemo(() => {
    const depth = new Map<string, number>();
    const incoming = new Set(scene.edges.map((e) => e.to));
    scene.nodes.filter((n) => !incoming.has(n.id)).forEach((n) => depth.set(n.id, 0));
    for (let pass = 0; pass < scene.nodes.length; pass++)
      for (const e of scene.edges) if (depth.has(e.from)) depth.set(e.to, Math.max(depth.get(e.to) ?? 0, depth.get(e.from)! + 1));
    const columns = new Map<number, string[]>();
    scene.nodes.forEach((n) => columns.set(depth.get(n.id) ?? 0, [...(columns.get(depth.get(n.id) ?? 0) ?? []), n.id]));
    const cols = Math.max(...columns.keys()) + 1;
    const pos = new Map<string, { x: number; y: number }>();
    columns.forEach((ids, d) => ids.forEach((id, i) => pos.set(id, { x: cols > 1 ? 120 + d * (560 / (cols - 1)) : 400, y: 200 + (i - (ids.length - 1) / 2) * 120 })));
    return pos;
  }, [scene]);
  const shownEdges = scene.edges.slice(0, beat);
  const visible = new Set([...scene.nodes.filter((n) => !scene.edges.some((e) => e.to === n.id)).map((n) => n.id), ...shownEdges.map((e) => e.to)]);
  const link = linkHorizontal<{ source: [number, number]; target: [number, number] }, [number, number]>();
  return (
    <svg className="tpl-flow" viewBox="0 0 800 400" role="img" aria-label="拼写与词形变化流程图">
      <defs><marker id="flow-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="currentColor" /></marker></defs>
      {shownEdges.map((e, i) => {
        const a = layout.get(e.from)!, b = layout.get(e.to)!;
        const d = link({ source: [a.x + 85, a.y], target: [b.x - 85, b.y] }) ?? "";
        return (
          <g key={i} className="flow-edge">
            <path d={d} pathLength={1} markerEnd="url(#flow-arrow)" />
            <text x={(a.x + b.x) / 2} y={(a.y + b.y) / 2 - 12} className="zh">{e.label}</text>
          </g>
        );
      })}
      {scene.nodes.map((n) => {
        const p = layout.get(n.id)!;
        return (
          <g key={n.id} className={"flow-node" + (visible.has(n.id) ? " on" : "")} transform={`translate(${p.x},${p.y})`}>
            <rect x={-85} y={-34} width={170} height={68} rx={14} />
            <text y={n.zh ? -4 : 6} className="en flow-word">{n.text}</text>
            {n.zh && <text y={20} className="zh flow-zh">{n.zh}</text>}
          </g>
        );
      })}
    </svg>
  );
}

/** 4. Polysemy: one spelling branching into the separately recorded senses. */
export function Polysemy({ scene, beat }: TemplateProps<"polysemy">) {
  const n = scene.senses.length;
  return (
    <svg className="tpl-poly" viewBox="0 0 800 420" role="img" aria-label="多义词分支图">
      {scene.senses.map((s, i) => {
        const angle = -Math.PI / 2 + ((i + 0.5) / n) * Math.PI * 2 - Math.PI / n + (n === 2 ? Math.PI / 2 : 0);
        const x = 400 + Math.cos(angle) * 250, y = 210 + Math.sin(angle) * 150;
        const lit = beat >= 1 || i === scene.active;
        return (
          <g key={i} className={"poly-branch" + (lit ? " on" : "") + (i === scene.active ? " active" : "")} style={{ animationDelay: i * 180 + "ms" }}>
            <path d={`M400,210 Q${(400 + x) / 2 + Math.sin(angle) * 40},${(210 + y) / 2 - Math.cos(angle) * 40} ${x},${y}`} pathLength={1} />
            <g transform={`translate(${x},${y})`}>
              <rect x={-120} y={-40} width={240} height={80} rx={16} />
              <text y={-12} className="zh poly-zh">{s.note ? s.note + " " : ""}{s.zh}</text>
              <text y={18} className="en poly-en">{s.label}</text>
            </g>
          </g>
        );
      })}
      <g className="poly-center">
        <circle cx={400} cy={210} r={62} />
        <text x={400} y={218} className="en" style={{ fontSize: Math.min(24, 200 / Math.max(1, scene.center.length) * 1.6) }}>{scene.center}</text>
      </g>
      {beat >= 2 && <text x={400} y={405} className="zh poly-note">同一拼写 · {n} 个独立义项 · 按搭配区分</text>}
    </svg>
  );
}

/** 5. Homophones / different pronunciations: animated wave per pronunciation. */
export function Homophone({ scene, beat }: TemplateProps<"homophone">) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let frame = 0;
    const start = performance.now();
    const c = palette(canvas);
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      const t = (now - start) / 1000;
      const w = (canvas.width = canvas.clientWidth * devicePixelRatio), h = (canvas.height = canvas.clientHeight * devicePixelRatio);
      ctx.clearRect(0, 0, w, h);
      scene.cards.forEach((card, i) => {
        if (t < i * 1.2) return;
        const freq = scene.same ? 0.035 : 0.035 + i * 0.022;
        ctx.strokeStyle = i ? "#e08a00" : c.accent;
        ctx.lineWidth = 3 * devicePixelRatio;
        ctx.globalAlpha = scene.same && i ? 0.7 : 1;
        ctx.beginPath();
        const offset = scene.same ? 0 : (i - 0.5) * h * 0.25;
        for (let x = 0; x < w; x += 4) {
          const env = Math.sin((x / w) * Math.PI);
          ctx.lineTo(x, h / 2 + offset + Math.sin(x * freq / devicePixelRatio + t * 4) * h * 0.18 * env);
        }
        ctx.stroke();
        ctx.globalAlpha = 1;
      });
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [scene]);
  return (
    <div className={"tpl-homo" + (scene.same ? " same" : " diff")}>
      <div className="homo-cards">
        {scene.cards.map((card, i) => (
          <div key={i} className={"homo-card" + (beat >= 2 ? " compare" : "")} style={{ animationDelay: i * 1.2 + "s" }}>
            <strong className="en">{card.text}</strong>
            <span className="ipa">{card.ipa}</span>
            <small className="zh">{card.zh}</small>
          </div>
        ))}
        <div className="homo-sign" aria-hidden>{scene.same ? "=" : "≠"}</div>
      </div>
      <canvas ref={ref} className="homo-wave" aria-label={scene.same ? "相同读音的声波重合" : "不同读音的声波不同"} />
      <p className="homo-note zh">{scene.note}</p>
    </div>
  );
}

/** 6. Synonym / antonym / contrast graph laid out with d3-force. */
export function Relations({ scene }: TemplateProps<"relations">) {
  const nodes = useMemo(() => {
    type N = SimulationNodeDatum & { id: string; w: string; zh?: string; type: string };
    const list: N[] = [{ id: "c", w: scene.center, zh: scene.zh, type: "center", fx: 400, fy: 210 }];
    scene.groups.forEach((g, gi) => g.words.forEach((word, i) => list.push({ id: `${gi}-${i}`, w: word.w, zh: word.zh, type: g.type, x: 400 + Math.cos(gi * 2.1 + i) * 200, y: 210 + Math.sin(gi * 2.1 + i) * 120 })));
    const links = list.slice(1).map((n) => ({ source: "c", target: n.id }));
    const side = (type: string) => (type === "antonym" || type === "contrast" ? 600 : type === "synonym" ? 200 : 400);
    const sim = forceSimulation(list)
      .force("link", forceLink(links).id((d) => (d as N).id).distance(190))
      .force("charge", forceManyBody().strength(-500))
      .force("collide", forceCollide(80))
      .force("x", forceX<N>((d) => side(d.type)).strength(0.25))
      .force("y", forceY(210).strength(0.08))
      .stop();
    for (let i = 0; i < 240; i++) sim.tick();
    list.forEach((n) => { n.x = Math.max(90, Math.min(710, n.x ?? 400)); n.y = Math.max(50, Math.min(370, n.y ?? 210)); });
    return list;
  }, [scene]);
  const label: Record<string, string> = { synonym: "同义", antonym: "反义", relative: "同源/派生", contrast: "对比区分", related: "相关" };
  const center = nodes[0];
  return (
    <svg className="tpl-rel" viewBox="0 0 800 420" role="img" aria-label="词汇关系图">
      {nodes.slice(1).map((n, i) => (
        <g key={n.id} className={"rel-edge rel-" + n.type} style={{ animationDelay: i * 150 + "ms" }}>
          <line x1={center.x} y1={center.y} x2={n.x} y2={n.y} />
          <text x={((center.x ?? 0) + (n.x ?? 0)) / 2} y={((center.y ?? 0) + (n.y ?? 0)) / 2 - 8} className="zh">{label[n.type]}</text>
        </g>
      ))}
      {nodes.map((n, i) => (
        // The CSS entry animation animates transform, so position on an outer group.
        <g key={n.id} transform={`translate(${n.x},${n.y})`}>
          <g className={"rel-node rel-" + n.type} style={{ animationDelay: i * 150 + "ms" }}>
            <rect x={-78} y={n.zh ? -30 : -20} width={156} height={n.zh ? 60 : 40} rx={12} />
            <text y={n.zh ? -6 : 6} className="en">{n.w}</text>
            {n.zh && <text y={18} className="zh rel-zh">{n.zh.length > 12 ? n.zh.slice(0, 12) + "…" : n.zh}</text>}
          </g>
        </g>
      ))}
    </svg>
  );
}

/** 9. Abstract concept chart / particle animation on Canvas. */
export function Abstract({ scene, beat }: TemplateProps<"abstract">) {
  const ref = useRef<HTMLCanvasElement>(null);
  const beatRef = useRef({ beat, since: performance.now() });
  if (beatRef.current.beat !== beat) beatRef.current = { beat, since: performance.now() };
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    let frame = 0;
    const start = performance.now();
    const c = palette(canvas);
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (canvas.width !== w * devicePixelRatio) { canvas.width = w * devicePixelRatio; canvas.height = h * devicePixelRatio; }
      ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
      drawAbstract(ctx, scene.kind, { w, h, t: (now - start) / 1000, bt: (now - beatRef.current.since) / 1000, beat: beatRef.current.beat, labels: scene.labels, c });
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [scene]);
  return (
    <div className="tpl-abstract">
      <h3 className="abstract-title">{scene.labels.title}</h3>
      <canvas ref={ref} aria-label={scene.labels.title} />
    </div>
  );
}

/** Highlight the collocation's words (or their inflected forms) inside the example sentence. */
function markExample(example: string, phrase: string) {
  const keys = phrase.toLowerCase().split(/\s+/).filter((w) => w.length > 2 && !["the", "and", "of", "for"].includes(w));
  return example.split(/(\s+)/).map((token, i) => {
    const bare = token.toLowerCase().replace(/[^a-z]/g, "");
    // Inflected forms: fry → fried, sour → soured, knot → knotted, lily → lilies.
    const hit = keys.some((k) => [k, k.replace(/y$/, "i"), k.replace(/e$/, "")].some((stem) => bare.startsWith(stem) && bare.length - stem.length <= 4));
    return hit ? <mark key={i}>{token}</mark> : <span key={i}>{token}</span>;
  });
}

/** 10. Collocation and example sentence scene. */
export function Collocation({ scene, beat, word }: TemplateProps<"collocation">) {
  return (
    <div className="tpl-colloc">
      <div className="colloc-phrase en" key={"p" + word.id}>
        {scene.phrase.split(/\s+/).map((w, i) => <span key={i} style={{ animationDelay: i * 220 + "ms" }} className={w.toLowerCase().startsWith(word.word.toLowerCase().slice(0, 3)) ? "core" : ""}>{w}</span>)}
      </div>
      <p className="colloc-zh zh">{scene.zh}</p>
      {beat >= 1 && (
        <div className="colloc-example">
          <p className="en">{markExample(scene.example, scene.phrase)}</p>
          <p className="zh">{scene.exampleZh}</p>
        </div>
      )}
    </div>
  );
}

/** 12. Memory test: choose the meaning; the answer is revealed automatically after the countdown. */
export function Quiz({ word, words, left, total, revealed, onAnswer }: { word: VisualWord; words: VisualWord[]; left: number; total: number; revealed: boolean; onAnswer?: () => void }) {
  const options = useMemo(() => {
    const others = [...new Set(words.filter((w) => w.word.toLowerCase() !== word.word.toLowerCase()).map((w) => w.meaning))];
    let seed = [...word.id].reduce((a, ch) => a + ch.charCodeAt(0), 0);
    const pick: string[] = [];
    while (pick.length < 3 && others.length) pick.push(others.splice((seed = (seed * 9301 + 49297) % 233280) % others.length, 1)[0]);
    const all = [...pick];
    all.splice(seed % 4, 0, word.meaning);
    return all;
  }, [word, words]);
  const [chosen, setChosen] = useState<number>();
  useEffect(() => setChosen(undefined), [word.id]);
  const show = revealed || chosen !== undefined;
  const ratio = total ? left / total : 0;
  return (
    <div className="tpl-quiz">
      <p className="quiz-q"><strong className="en">{word.word}</strong> <span className="ipa">{word.ipa.us}</span> 是什么意思？</p>
      <svg className="quiz-ring" viewBox="0 0 44 44" aria-label={`剩余 ${Math.ceil(left / 1000)} 秒`}>
        <circle cx="22" cy="22" r="18" />
        <circle cx="22" cy="22" r="18" className="ring-left" style={{ strokeDashoffset: 113 * (1 - ratio) }} />
        <text x="22" y="27">{show ? "✓" : Math.ceil(left / 1000)}</text>
      </svg>
      <ol className="quiz-options">
        {options.map((o, i) => (
          <li key={i}>
            <button className={"zh" + (show && o === word.meaning ? " right" : "") + (chosen === i && o !== word.meaning ? " wrong" : "")} onClick={() => { setChosen(i); onAnswer?.(); }}>
              {String.fromCharCode(65 + i)}. {o}
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** SVG fallback for 3D scenes when WebGL is unavailable: same models, labels and beat focus. */
export function Fallback3D({ scene, beat }: TemplateProps<"object3d" | "action3d">) {
  const focus = scene.beats[Math.min(beat, scene.beats.length - 1)]?.focus;
  const models = scene.models;
  return (
    <svg className="tpl-fallback" viewBox="0 0 800 400" role="img" aria-label="场景示意图（设备不支持 WebGL）">
      <rect x="0" y="300" width="800" height="100" fill={scene.ground ?? "#cfd8c4"} />
      {models.map((m, i) => {
        const x = 400 + (m.pos?.[0] ?? 0) * 110, y = 250 + (m.pos?.[2] ?? 0) * 25 - (m.pos?.[1] ?? 0) * 40;
        const on = focus == null || focus === m.id;
        return (
          <g key={m.id} transform={`translate(${x},${y})`}><g className={"fb-model" + (on ? " on" : "")} style={{ animationDelay: i * 200 + "ms" }}>
            <ellipse cx="0" cy="48" rx={50 * (m.scale ?? 1)} ry="10" opacity="0.2" />
            <rect x={-45 * (m.scale ?? 1)} y={-50 * (m.scale ?? 1)} width={90 * (m.scale ?? 1)} height={95 * (m.scale ?? 1)} rx="18" />
            <text y="4" className="fb-kind">{m.kind}</text>
            {m.label && <text y={-62 * (m.scale ?? 1)} className="fb-label">{m.label}</text>}
          </g></g>
        );
      })}
    </svg>
  );
}
