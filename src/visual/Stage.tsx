// Centre stage: shows the scene bound to the current step. 3D scenes share one WebGL host.
import { useEffect, useRef, useState } from "react";
import { ThreeHost, webglAvailable } from "./three/host.ts";
import {
  buildEntityScene,
  buildPalace,
  buildRelations3D,
  buildRootTree,
  type Live3D,
} from "./three/scenes.ts";
import { Fallback3D } from "./templates.tsx";
import { isThree, templateFor } from "./registry.ts";
import type { SceneSpec, VisualWord } from "./types.ts";

export type StageView = "narration" | "palace";
let webgl: boolean | undefined;

export function Stage({
  word,
  words,
  index,
  scene,
  beat,
  playing,
  auto,
  view,
  lowPower = false,
  fallback2d = false,
  onSelect,
}: {
  word: VisualWord;
  words: VisualWord[];
  index: number;
  scene: SceneSpec;
  beat: number;
  playing: boolean;
  auto: boolean;
  view: StageView;
  lowPower?: boolean;
  fallback2d?: boolean;
  onSelect: (index: number) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const host = useRef<ThreeHost>(undefined);
  const live = useRef<Live3D & { select?: (i: number) => void }>(undefined);
  const [info, setInfo] = useState<{ title: string; info: string }>();
  const [failed, setFailed] = useState(false);
  webgl ??= webglAvailable();
  const three = view === "palace" || isThree(scene);
  const useThree = three && webgl && !failed && !fallback2d;
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  const sceneKey = view === "palace" ? "palace" : word.id + ":" + scene.id;
  useEffect(() => {
    if (!useThree || !box.current) {
      host.current?.clearContent();
      live.current = undefined;
      return;
    }
    try {
      host.current ??= new ThreeHost(box.current, { lowPower });
      host.current.setLowPower(lowPower);
      host.current.onContextLost = () => setFailed(true);
      host.current.onPick = (payload) => {
        const p = payload as { title: string; info: string; index?: number };
        if (p.index !== undefined) onSelectRef.current(p.index);
        else setInfo(p);
      };
      const next =
        view === "palace"
          ? buildPalace(words, index)
          : scene.template === "tree3d"
            ? buildRootTree(scene)
            : scene.template === "relations"
              ? buildRelations3D(scene, word.emblem)
              : scene.template === "object3d" || scene.template === "action3d"
                ? buildEntityScene(scene)
                : undefined;
      if (!next) return;
      live.current = next;
      host.current.setContent(next.content);
      setInfo(undefined);
    } catch (error) {
      console.warn("3D scene failed, using the 2D/SVG fallback", error);
      setFailed(true);
    }
  }, [sceneKey, useThree, view === "palace" ? words : undefined]);

  useEffect(() => {
    host.current?.setLowPower(lowPower);
  }, [lowPower]);

  useEffect(() => {
    if (!useThree || !live.current || !host.current) return;
    if (view === "palace") {
      live.current.select?.(index);
      host.current.focus(String(index));
      return;
    }
    const focus = live.current.setBeat(beat);
    if (focus !== undefined) host.current.focus(focus);
  }, [sceneKey, beat, index, useThree, view]);

  useEffect(
    () => host.current?.setAuto(auto, playing || view === "palace"),
    [auto, playing, view, sceneKey],
  );
  useEffect(
    () => () => {
      host.current?.dispose();
      host.current = undefined;
    },
    [],
  );

  const entry = templateFor(view === "palace" ? "palace" : scene.template);
  const Component = entry.component;
  return (
    <div
      className="visual-stage"
      data-template={view === "palace" ? "palace" : scene.template}
    >
      <div
        ref={box}
        className="visual-three"
        hidden={!useThree}
        data-testid="visual-three"
      />
      {!useThree &&
        three &&
        view !== "palace" &&
        (scene.template === "object3d" || scene.template === "action3d") && (
          <Fallback3D scene={scene} beat={beat} word={word} playing={playing} />
        )}
      {!useThree && three && scene.template === "tree3d" && view !== "palace" && (
        <div className="tpl-tree-fallback">
          <strong className="en">{scene.root}</strong>{" "}
          <span className="zh">{scene.zh}</span>
          <ul>
            {scene.branches.slice(0, Math.max(1, beat)).map((b) => (
              <li key={b.word}>
                <b className="en">{b.word}</b>{" "}
                <span className="zh">
                  {b.zh} {b.rule}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {!useThree && view === "palace" && (
        <ol className="palace-fallback">
          {words.map((w, i) => (
            <li key={w.id}>
              <button
                className={i === index ? "on" : ""}
                onClick={() => onSelect(i)}
              >
                {w.word} · {w.meaning}
              </button>
            </li>
          ))}
        </ol>
      )}
      {!useThree && view !== "palace" && Component && (
        <Component
          key={word.id + scene.id}
          scene={scene}
          beat={beat}
          word={word}
          playing={playing}
        />
      )}
      <span className="stage-chip">
        {entry.zh}
        {useThree
          ? lowPower
            ? " · 低功耗 3D · 拖动旋转 · 双指缩放"
            : " · 拖动旋转 · 双指缩放 · 点击物体"
          : fallback2d || failed
            ? " · 2D 节能视图"
            : ""}
      </span>
      {info && (
        <div className="stage-info" role="dialog" aria-label={info.title}>
          <strong>{info.title}</strong>
          <p>{info.info}</p>
          <button onClick={() => setInfo(undefined)} aria-label="关闭说明">
            ×
          </button>
        </div>
      )}
    </div>
  );
}

/** Test hook: brightness variance of the current 3D frame (0 means a blank canvas, -1 no canvas). */
export function stageVariance(el: Element | null) {
  const canvas = el?.querySelector(
    "canvas.visual-webgl",
  ) as HTMLCanvasElement | null;
  if (!canvas || canvas.closest("[hidden]")) return -1;
  const probe = document.createElement("canvas");
  probe.width = probe.height = 32;
  const ctx = probe.getContext("2d");
  if (!ctx) return -1;
  ctx.drawImage(canvas, 0, 0, 32, 32);
  const pixels = ctx.getImageData(0, 0, 32, 32).data;
  let sum = 0,
    sq = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const y = pixels[i] * 0.3 + pixels[i + 1] * 0.59 + pixels[i + 2] * 0.11;
    sum += y;
    sq += y * y;
  }
  const n = pixels.length / 4;
  return sq / n - (sum / n) ** 2;
}
