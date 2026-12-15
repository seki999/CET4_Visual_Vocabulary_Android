// Turns JSON scene specs into Three.js content for the host: entity/action scenes, root trees and the memory palace.
import * as THREE from "three";
import type { HostContent } from "./host.ts";
import { buildModel, type Model } from "./models.ts";
import type { Beat3D, ModelSpec, SceneSpec, VisualWord } from "../types.ts";

export interface Live3D {
  content: HostContent;
  /** Apply a beat; returns the model id to focus (null = overview, undefined = keep). */
  setBeat(beat: number): string | null | undefined;
}

const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
/** Whole-model motions any kind can perform, on top of the kind's own animation. */
export const genericActions = [
  "bounce", "spin", "shake", "sink", "rise", "fade", "pop", "pulse", "tilt", "slide", "fall", "swing",
  "approach", "jump", "pace", "stretch", "squash", "twist", "retreat", "orbit",
];
function moveWrap(wrap: THREE.Group, m: ModelSpec, action: string | undefined, bt: number) {
  const [x, y, z] = m.pos ?? [0, 0, 0];
  const s = m.scale ?? 1;
  wrap.position.set(x, y, z);
  wrap.rotation.set(0, m.rot ?? 0, 0);
  wrap.scale.setScalar(s);
  switch (action) {
    case "bounce": wrap.position.y = y + Math.abs(Math.sin(bt * 5)) * 0.4; break;
    case "spin": wrap.rotation.y += bt * 2; break;
    case "shake": wrap.position.x = x + Math.sin(bt * 30) * 0.06; break;
    case "sink": wrap.position.y = y - ease(bt / 2.5) * 1.4; break;
    case "rise": wrap.position.y = y + ease(bt / 2.5) * 1.4; break;
    case "fade": wrap.scale.setScalar(Math.max(0.001, s * (1 - ease(bt / 2.5)))); break;
    case "pop": wrap.scale.setScalar(Math.max(0.001, s * ease(bt / 0.9))); break;
    case "pulse": wrap.scale.setScalar(s * (1 + Math.sin(bt * 4) * 0.08)); break;
    case "tilt": wrap.rotation.z = Math.sin(bt * 2) * 0.3; break;
    case "slide": wrap.position.x = x + ease(bt / 2.5) * 2.2; break;
    case "fall": wrap.rotation.z = -ease(bt / 1.2) * 1.45; break;
    case "swing": wrap.rotation.z = Math.sin(bt * 3) * 0.5; break;
    case "approach": wrap.position.z = z + ease(bt / 2.5) * 1.8; break;
    case "retreat": wrap.position.z = z - ease(bt / 2.5) * 2.2; break;
    case "jump": wrap.position.set(x + ease(bt / 3) * 2, y + Math.abs(Math.sin(bt * 4)) * 0.8, z); break;
    case "pace": wrap.position.x = x + Math.sin(bt * 1.2) * 1.6; wrap.rotation.y = (m.rot ?? 0) + (Math.cos(bt * 1.2) > 0 ? 0 : Math.PI); break;
    case "stretch": wrap.scale.set(s, s * (1 + ease(bt / 2) * 0.6), s); break;
    case "squash": wrap.scale.set(s * (1 + ease(bt / 1.5) * 0.25), s * (1 - ease(bt / 1.5) * 0.5), s * (1 + ease(bt / 1.5) * 0.25)); break;
    case "twist": wrap.rotation.y = (m.rot ?? 0) + Math.sin(bt * 3) * 1.2; break;
    case "orbit": wrap.position.set(x + Math.cos(bt) * 1.5, y, z + Math.sin(bt) * 1.5); break;
  }
}

export function buildEntityScene(spec: Extract<SceneSpec, { template: "object3d" | "action3d" }>): Live3D {
  const root = new THREE.Group();
  const live: { spec: ModelSpec; model: Model; wrap: THREE.Group }[] = [];
  for (const m of spec.models) {
    const model = buildModel(m.kind, m.options ?? {});
    const wrap = new THREE.Group();
    wrap.add(model.object);
    wrap.position.set(...(m.pos ?? [0, 0, 0]));
    wrap.scale.setScalar(m.scale ?? 1);
    wrap.rotation.y = m.rot ?? 0;
    wrap.userData.pick = { title: m.label || m.kind, info: m.info };
    root.add(wrap);
    live.push({ spec: m, model, wrap });
  }
  let beat: Beat3D = spec.beats[0] ?? {};
  let beatStart = 0;
  let now = 0;
  return {
    content: {
      root,
      ground: spec.ground,
      sky: spec.sky,
      labels: live.map(({ spec: m, wrap }) => ({ object: wrap, text: m.label })),
      pickables: live.map((l) => l.wrap),
      focus: Object.fromEntries(live.map((l) => [l.spec.id, l.wrap])),
      update: (t) => {
        now = t;
        for (const { spec: m, model, wrap } of live) {
          const applies = beat.focus == null || beat.focus === m.id;
          const action = applies ? beat.action : undefined;
          model.update?.({ t, bt: t - beatStart, action, focused: beat.focus === m.id });
          moveWrap(wrap, m, action, t - beatStart);
        }
      },
    },
    setBeat(n) {
      beat = spec.beats[Math.min(n, spec.beats.length - 1)] ?? {};
      beatStart = now;
      return beat.focus ?? null;
    },
  };
}

/** Canvas texture with a word written on it, for pedestals and tree leaves. */
function wordTexture(text: string, sub: string, color: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(6, 6, 500, 180, 36);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.font = "bold 72px 'Segoe UI', sans-serif";
  ctx.fillText(text, 256, 92, 470);
  ctx.font = "40px 'Microsoft YaHei', sans-serif";
  ctx.fillText(sub, 256, 156, 470);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
function card(text: string, sub: string, color: string, width = 1.6) {
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: wordTexture(text, sub, color), transparent: true }));
  sprite.scale.set(width, width * 0.375, 1);
  return sprite;
}

export function buildRootTree(spec: Extract<SceneSpec, { template: "tree3d" }>): Live3D {
  const root = new THREE.Group();
  const bark = new THREE.MeshStandardMaterial({ color: "#7a5432", roughness: 0.9 });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.32, 2.2, 14), bark);
  trunk.position.y = 1.1;
  trunk.castShadow = true;
  root.add(trunk);
  const roots = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const r = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.9, 6), bark);
    r.position.set(Math.cos(i * 1.26) * 0.3, 0.1, Math.sin(i * 1.26) * 0.3);
    r.rotation.set(Math.sin(i * 1.26) * 1.2, 0, -Math.cos(i * 1.26) * 1.2);
    roots.add(r);
  }
  root.add(roots);
  const base = card(spec.root, spec.zh, "#8a5a2b", 1.8);
  base.position.set(0, 2.6, 0);
  root.add(base);
  const branches = spec.branches.map((b, i) => {
    const angle = (i / Math.max(1, spec.branches.length)) * Math.PI * 2 + 0.6;
    const g = new THREE.Group();
    const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.1, 1.8, 8), bark);
    limb.geometry.translate(0, 0.9, 0);
    limb.rotation.z = -0.9;
    const leaves = new THREE.Mesh(new THREE.IcosahedronGeometry(0.45, 0), new THREE.MeshStandardMaterial({ color: "#5fae4a", flatShading: true }));
    leaves.position.set(1.45, 1.05, 0);
    const label = card(b.word, b.zh + (b.rule ? " · " + b.rule : ""), "#2f7a4a", 2);
    label.position.set(1.5, 1.85, 0);
    g.add(limb, leaves, label);
    g.position.y = 1.6 + i * 0.35;
    g.rotation.y = angle;
    g.scale.setScalar(0.001);
    g.userData.pick = { title: b.word, info: `${b.word}：${b.zh}${b.rule ? "（" + b.rule + "）" : ""}` };
    root.add(g);
    return g;
  });
  let shown = 0, highlight = -1;
  return {
    content: {
      root,
      labels: [],
      pickables: branches,
      focus: { root: trunk },
      ground: "#a6c48a",
      zoom: 1.2,
      update: (t, dt) => {
        branches.forEach((g, i) => {
          const goal = i < shown ? (i === highlight ? 1.15 : 1) : 0.001;
          const s = g.scale.x + (goal - g.scale.x) * Math.min(1, dt * 4);
          g.scale.setScalar(s);
        });
        root.rotation.y = Math.sin(t * 0.3) * 0.25;
      },
    },
    setBeat(n) {
      // Revealed branches never shrink within a word; the beat names the highlighted branch.
      shown = Math.max(shown, Math.min(n, spec.branches.length));
      highlight = n - 1;
      return null;
    },
  };
}

/** Memory palace: every record of the list stands on a pedestal along a spiral gallery. */
export function buildPalace(words: VisualWord[], current: number): Live3D & { select(index: number): void } {
  const root = new THREE.Group();
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(14, 14, 0.2, 64), new THREE.MeshStandardMaterial({ color: "#e9e1d3" }));
  floor.position.y = -0.1;
  root.add(floor);
  const colors = ["#335cbe", "#2f7a4a", "#a0522d", "#8a3ea8", "#b5223b"];
  const stands = words.map((w, i) => {
    const angle = i * 0.55;
    const radius = 3 + i * 0.2;
    const g = new THREE.Group();
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 0.8, 16), new THREE.MeshStandardMaterial({ color: "#f8f5ef" }));
    pedestal.position.y = 0.4;
    pedestal.castShadow = true;
    g.add(pedestal);
    if (w.emblem) {
      try {
        const emblem = buildModel(w.emblem).object;
        const box = new THREE.Box3().setFromObject(emblem);
        const size = box.getSize(new THREE.Vector3());
        emblem.scale.setScalar(0.8 / Math.max(size.x, size.y, size.z, 0.01));
        emblem.position.y = 0.8;
        g.add(emblem);
      } catch {
        // An unknown emblem leaves only the word card.
      }
    }
    const label = card(w.word, w.meaning, colors[i % colors.length], 1.5);
    label.position.y = 2.1;
    g.add(label);
    g.position.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
    g.userData.pick = { title: w.word, info: `${w.word} ${w.partOfSpeech} ${w.meaning}`, index: i };
    root.add(g);
    return g;
  });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.05, 8, 40), new THREE.MeshBasicMaterial({ color: "#ffb703" }));
  ring.rotation.x = Math.PI / 2;
  root.add(ring);
  let selected = current;
  const live = {
    content: {
      root,
      labels: [],
      pickables: stands,
      focus: Object.fromEntries(stands.map((s, i) => [String(i), s])),
      ground: null,
      sky: "#f3efe6",
      update: (t: number) => {
        const s = stands[selected];
        if (s) ring.position.set(s.position.x, 0.85 + Math.sin(t * 3) * 0.05, s.position.z);
      },
    } satisfies HostContent,
    setBeat: () => String(selected),
    select(index: number) {
      selected = index;
    },
  };
  return live;
}

const relationStyle: Record<string, { color: string; zh: string; side: number; dashed: boolean }> = {
  synonym: { color: "#2f9e5b", zh: "同义", side: -1, dashed: false },
  antonym: { color: "#c0392b", zh: "反义", side: 1, dashed: true },
  contrast: { color: "#e08a00", zh: "对比区分", side: 1, dashed: true },
  relative: { color: "#5d6b7b", zh: "同源/派生", side: 0, dashed: false },
  related: { color: "#335cbe", zh: "相关", side: 0, dashed: false },
};

/** Beam between two points: solid cylinder, or short segments for antonym / contrast links. */
function beam(from: THREE.Vector3, to: THREE.Vector3, color: string, dashed: boolean) {
  const g = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.25 });
  const length = from.distanceTo(to);
  const pieces = dashed ? Math.max(3, Math.round(length / 0.32)) : 1;
  for (let i = 0; i < pieces; i++) {
    if (dashed && i % 2) continue;
    const a = i / pieces, b = (i + 1) / pieces;
    const p = from.clone().lerp(to, (a + b) / 2);
    const piece = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, length / pieces, 8), material);
    piece.position.copy(p);
    piece.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
    g.add(piece);
  }
  return g;
}

/**
 * Synonym / antonym / contrast network in 3D. The word's own object stands in the centre;
 * synonyms gather on the left with green beams, antonyms and contrasts on the right with red or
 * orange dashed beams, derived words behind. Cards appear group by group, as the narration names them.
 */
export function buildRelations3D(spec: Extract<SceneSpec, { template: "relations" }>, emblem?: string): Live3D {
  const root = new THREE.Group();
  const centre = new THREE.Group();
  centre.position.y = 0;
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.05, 0.5, 32), new THREE.MeshStandardMaterial({ color: "#f8f5ef" }));
  pedestal.position.y = 0.25;
  pedestal.receiveShadow = pedestal.castShadow = true;
  centre.add(pedestal);
  let model: ReturnType<typeof buildModel> | undefined;
  if (emblem) {
    try {
      model = buildModel(emblem);
      const box = new THREE.Box3().setFromObject(model.object);
      const size = box.getSize(new THREE.Vector3());
      const scale = 2.4 / Math.max(size.x, size.y, size.z, 0.01);
      model.object.scale.setScalar(scale);
      model.object.position.y = 0.5 - box.min.y * scale;
      centre.add(model.object);
    } catch {
      model = undefined;
    }
  }
  const title = card(spec.center, spec.zh.length > 14 ? spec.zh.slice(0, 14) + "…" : spec.zh, "#335cbe", 3);
  title.position.y = emblem ? 3.8 : 1.8;
  centre.add(title);
  centre.userData.pick = { title: spec.center, info: spec.zh };
  root.add(centre);

  const hub = new THREE.Vector3(0, emblem ? 1.7 : 1, 0);
  const groups = spec.groups.filter((g) => g.words.length);
  const cards: { object: THREE.Group; group: number }[] = [];
  groups.forEach((g, gi) => {
    const style = relationStyle[g.type] ?? relationStyle.related;
    g.words.forEach((word, i) => {
      const n = g.words.length;
      const spread = (i - (n - 1) / 2) * 1.5;
      const pos = style.side === 0
        ? new THREE.Vector3(spread * 3.4, 0.35, 1.8)
        : new THREE.Vector3(style.side * 4.6, 2.4 - (i - (n - 1) / 2) * 1.5, 0);
      const holder = new THREE.Group();
      const sprite = card(word.w, word.zh ? word.zh : style.zh, style.color, 2.9);
      sprite.position.copy(pos);
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), new THREE.MeshStandardMaterial({ color: style.color, emissive: style.color, emissiveIntensity: 0.5 }));
      const end = pos.clone().add(new THREE.Vector3(-style.side * 1.5, 0, 0));
      if (style.side === 0) end.copy(pos).add(new THREE.Vector3(0, 0.6, 0));
      orb.position.copy(end);
      holder.add(beam(hub, end, style.color, style.dashed), orb, sprite);
      holder.userData.pick = { title: `${style.zh}：${word.w}`, info: `${spec.center} 的${style.zh}词：${word.w}${word.zh ? "（" + word.zh + "）" : ""}` };
      holder.scale.setScalar(0.001);
      root.add(holder);
      cards.push({ object: holder, group: gi });
    });
  });
  const tag = (text: string, color: string, x: number, z: number) => {
    const t = card(text, "", color, 1.8);
    t.position.set(x, 4.6, z);
    root.add(t);
    return t;
  };
  for (const type of new Set(groups.map((g) => g.type))) {
    const style = relationStyle[type] ?? relationStyle.related;
    if (style.side !== 0) tag(style.zh, style.color, style.side * 4.6, 0);
  }

  // Invisible frame so the overview camera fits the cards before they have grown in.
  const frame = new THREE.Mesh(new THREE.BoxGeometry(12, 5, 4), new THREE.MeshBasicMaterial({ visible: false }));
  frame.position.set(0, 2.5, 0.6);
  root.add(frame);
  let start = 0;
  return {
    content: {
      root,
      labels: [],
      pickables: [centre, ...cards.map((c) => c.object)],
      focus: { centre },
      ground: "#e8edf3",
      sky: "#f4f7fb",
      zoom: 0.64,
      view: [0, 0.3, 1],
      update: (t, dt) => {
        if (!start) start = t;
        const elapsed = t - start;
        model?.update?.({ t, bt: elapsed, action: undefined, focused: false });
        cards.forEach((c, i) => {
          const appear = elapsed > 0.4 + c.group * 1.6 + i * 0.15;
          const goal = appear ? 1 : 0.001;
          c.object.scale.setScalar(c.object.scale.x + (goal - c.object.scale.x) * Math.min(1, dt * 5));
          c.object.position.y = Math.sin(t * 1.4 + i) * 0.06;
        });
      },
    },
    setBeat: () => null,
  };
}
