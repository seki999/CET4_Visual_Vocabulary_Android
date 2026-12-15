// More procedural models, added for the lists after List07. Same rules: Three.js primitives only.
import * as THREE from "three";
import { ball, box, cone, cyl, ease, group, mesh, metal, particles, rng, setParticles, std, type Builder } from "./prims.ts";

/** Flat plane with text painted on it, for signs, screens and readouts. */
function textPlane(text: string, w: number, h: number, bg = "#ffffff", fg = "#1d2733") {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = Math.round((256 * h) / w);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = fg;
  ctx.font = `bold ${Math.round(canvas.height * 0.5)}px "Segoe UI", sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, canvas.width / 2, canvas.height / 2, canvas.width * 0.9);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: texture }));
}
const at = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
  o.position.set(x, y, z);
  o.rotation.set(rx, ry, rz);
  return o;
};
function torus(r: number, tube: number, mat: THREE.Material, arc = Math.PI * 2) {
  return mesh(new THREE.TorusGeometry(r, tube, 10, 32, arc), mat);
}
/** Lathe solid from a [radius, height] profile. */
function lathe(points: [number, number][], mat: THREE.Material) {
  return mesh(new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), 24), mat);
}
function fishBody(color: string) {
  const body = ball(0.4, std(color));
  body.scale.set(1.6, 0.7, 0.45);
  const tail = cone(0.25, 0.4, std(color), -0.75, 0, 0);
  tail.rotation.z = Math.PI / 2;
  const eye = ball(0.05, std("#111"), 0.45, 0.08, 0.16);
  return group(body, tail, eye);
}
function wheel(r: number, x: number, y: number, z: number) {
  const w = cyl(r, r, 0.22, std("#222"), x, y, z, 18);
  w.rotation.x = Math.PI / 2;
  return w;
}

export const moreBuilders: Record<string, Builder> = {
  flag: (o) => {
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.6, 12, 1), std(String(o.color ?? "#e63946"), { side: THREE.DoubleSide }));
    cloth.position.set(0.52, 2.2, 0);
    const base = Float32Array.from(cloth.geometry.getAttribute("position").array);
    return {
      object: group(cyl(0.04, 0.04, 2.6, metal("#999"), 0, 1.3, 0), cloth),
      update: ({ t }) => {
        const pos = cloth.geometry.getAttribute("position") as THREE.BufferAttribute;
        for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin(base[i * 3] * 5 + t * 4) * 0.08 * (base[i * 3] + 0.5));
        pos.needsUpdate = true;
      },
    };
  },
  wind: () => {
    const streaks = particles(40, "#9bb7d4", 0.07);
    return { object: streaks, update: ({ t }) => setParticles(streaks, (i) => [2 - ((t * 1.5 + i / 40) % 1) * 5, (i % 5) * 0.3 - 0.4, ((i * 7) % 11) / 11 - 0.5]) };
  },
  crates: (o) => {
    const wood = std(String(o.color ?? "#c8a26b"));
    const g = group(box(1.8, 0.15, 1.4, std("#8d6e4a"), 0, 0.08, 0));
    for (let i = 0; i < 6; i++) g.add(box(0.55, 0.5, 0.6, wood, (i % 3 - 1) * 0.6, 0.42 + Math.floor(i / 3) * 0.52, (Math.floor(i / 3) - 0.5) * 0.1));
    return { object: g };
  },
  weighscale: (o) => {
    const screen = textPlane(String(o.reading ?? "1000 kg"), 0.9, 0.3, "#0b2d3a", "#7fffd4");
    at(screen, 1.4, 1.25, 0.08);
    return { object: group(box(2.4, 0.2, 2, metal("#9aa3ad"), 0, 0.1, 0), cyl(0.05, 0.05, 1.1, metal("#666"), 1.4, 0.6, 0), box(1, 0.4, 0.1, std("#333"), 1.4, 1.25, 0), screen) };
  },
  bayshore: (o) => {
    const wide = Boolean(o.wide);
    const land = std("#d9c48f", { flatShading: true });
    const water = mesh(new THREE.CircleGeometry(wide ? 2.4 : 1.8, 40), std("#2f7fc1", { roughness: 0.3 }));
    water.rotation.x = -Math.PI / 2;
    water.position.y = 0.03;
    const shore = torus(wide ? 2.6 : 2, 0.35, land, Math.PI * 1.4);
    shore.rotation.set(-Math.PI / 2, 0, Math.PI * 0.8);
    shore.position.y = 0.05;
    return { object: group(water, shore) };
  },
  signboard: (o) => {
    const sign = textPlane(String(o.text ?? "SIGN"), 1.4, 0.6, "#f6e7c1", "#5a3d1e");
    at(sign, 0, 1.4, 0.06);
    return { object: group(cyl(0.05, 0.05, 1.4, std("#7b5b3a"), -0.6, 0.7, 0), cyl(0.05, 0.05, 1.4, std("#7b5b3a"), 0.6, 0.7, 0), box(1.5, 0.7, 0.08, std("#7b5b3a"), 0, 1.4, 0), sign) };
  },
  warehouse: () => {
    const wall = std("#b8c1cc");
    const g = group(box(4, 2, 2, wall, 0, 1, 0), box(4.2, 0.15, 2.2, std("#6c7a89"), 0, 2.05, 0), box(4, 0.5, 0.6, std("#7d7d7d"), 0, 0.25, 1.3));
    for (let i = 0; i < 3; i++) g.add(box(0.9, 1.2, 0.05, std(i === 1 ? "#f2c14e" : "#56636f"), (i - 1) * 1.3, 0.95, 1.01));
    return { object: g };
  },
  truck: (o) => {
    const color = String(o.color ?? "#d64545");
    return { object: group(box(1.1, 1.2, 1.2, std(color), 0, 0.85, 1.3), box(1.3, 1.5, 2.2, std("#eeeeee"), 0, 1, -0.4), box(0.9, 0.4, 0.05, std("#9fd3f2"), 0, 1.15, 1.91), wheel(0.3, -0.6, 0.3, 1.2), wheel(0.3, 0.6, 0.3, 1.2), wheel(0.3, -0.6, 0.3, -1), wheel(0.3, 0.6, 0.3, -1)) };
  },
  spraybottle: () => {
    const mist = particles(40, "#a8dadc", 0.06);
    const trigger = box(0.1, 0.25, 0.08, std("#333"), 0.2, 1.05, 0);
    return {
      object: group(cyl(0.25, 0.28, 0.9, std("#4ea8de", { transparent: true, opacity: 0.8 }), 0, 0.45, 0), cyl(0.1, 0.12, 0.25, std("#eee"), 0, 1.02, 0), box(0.4, 0.15, 0.15, std("#eee"), 0.15, 1.2, 0), trigger, mist),
      update: ({ action, bt }) => {
        mist.visible = action === "spray";
        trigger.rotation.z = action === "spray" ? Math.sin(bt * 8) * 0.3 : 0;
        if (mist.visible) setParticles(mist, (i) => { const k = (bt * 0.9 + i / 40) % 1; return [0.4 + k * 2, 1.2 + Math.sin(i * 3) * k * 0.5, Math.cos(i * 5) * k * 0.5]; });
      },
    };
  },
  pot: () => {
    const leaves = std("#4c9a2a", { flatShading: true });
    return { object: group(lathe([[0.3, 0], [0.42, 0.6], [0.45, 0.62], [0, 0.62]], std("#c0703a")), ball(0.4, leaves, 0, 1, 0), ball(0.3, leaves, 0.3, 1.25, 0.1), ball(0.3, leaves, -0.25, 1.3, -0.1)) };
  },
  submarine: () => {
    const hull = ball(0.5, std("#f2c14e"));
    hull.scale.set(2.4, 0.9, 0.9);
    const bubbles = particles(16, "#e0f7ff", 0.1);
    return {
      object: group(hull, box(0.5, 0.45, 0.35, std("#f2c14e"), 0.1, 0.6, 0), cyl(0.04, 0.04, 0.5, metal("#777"), 0.2, 1, 0), bubbles),
      update: ({ action, bt }) => {
        bubbles.visible = action === "sink";
        if (bubbles.visible) setParticles(bubbles, (i) => [-1.1 + Math.sin(i) * 0.2, ((bt * 0.6 + i / 16) % 1) * 1.6, Math.cos(i * 2) * 0.2]);
      },
    };
  },
  rod: () => {
    const pole = cyl(0.03, 0.05, 2.6, std("#5a3d1e"), 0, 0, 0);
    at(pole, 0.6, 1.2, 0, 0, 0, -0.9);
    const line = cyl(0.008, 0.008, 1.3, std("#ddd"), 1.65, 1.15, 0);
    const bait = ball(0.08, std("#d9534f"), 1.65, 0.48, 0);
    return { object: group(pole, line, bait, torus(0.06, 0.012, metal("#bbb"), Math.PI * 1.4).translateX(1.65).translateY(0.42)), update: ({ action, t }) => { bait.position.y = 0.48 + (action === "bounce" ? Math.sin(t * 6) * 0.08 : Math.sin(t * 2) * 0.03); } };
  },
  fish: (o) => {
    const f = fishBody(String(o.color ?? "#4f86c6"));
    return { object: group(f), update: ({ t }) => { f.rotation.y = Math.sin(t * 2) * 0.2; f.children[1].rotation.y = Math.sin(t * 8) * 0.4; } };
  },
  egg: () => {
    const shell = std("#f3e5c8");
    const top = ball(0.5, shell);
    top.scale.set(0.8, 1.1, 0.8);
    top.position.y = 0.6;
    const yolk = ball(0.25, std("#f4a300"), 0, 0.5, 0);
    return { object: group(top, yolk, cyl(0.45, 0.45, 0.05, std("#ffffff"), 0, 0.02, 0)), update: ({ action, bt }) => { top.position.y = action === "pulse" ? 0.6 + Math.max(0, Math.sin(bt * 3)) * 0.1 : 0.6; } };
  },
  seashell: () => {
    const sh = std("#f7c8b0", { flatShading: true });
    const g = group();
    for (let i = 0; i < 7; i++) { const rib = cone(0.12, 0.8, sh, 0, 0.15, 0, 4); rib.rotation.set(-1.3, 0, (i - 3) * 0.28); g.add(rib); }
    return { object: g };
  },
  peapod: () => {
    const green = std("#7cb342");
    const halfA = ball(0.35, green), halfB = ball(0.35, green);
    for (const h of [halfA, halfB]) { h.scale.set(2.6, 0.5, 0.6); h.position.y = 0.5; }
    const peas = Array.from({ length: 5 }, (_, i) => ball(0.14, std("#9ccc65"), (i - 2) * 0.32, 0.5, 0));
    return {
      object: group(halfA, halfB, ...peas),
      update: ({ action, bt }) => {
        const k = action === "open" ? ease(bt / 1.5) : 0;
        halfA.rotation.x = -k * 0.9; halfB.rotation.x = k * 0.9;
        halfA.position.z = -0.12 - k * 0.2; halfB.position.z = 0.12 + k * 0.2;
        peas.forEach((p, i) => (p.position.y = 0.5 + k * Math.abs(Math.sin(bt * 3 + i)) * 0.25));
      },
    };
  },
  cannon: () => {
    const barrel = cyl(0.18, 0.26, 1.8, metal("#3a3a3a"), 0.4, 0.95, 0);
    barrel.rotation.z = -1.1;
    const shell = ball(0.14, metal("#b08d57"), 1.2, 1.4, 0);
    return {
      object: group(barrel, wheel(0.4, 0, 0.4, 0.4), wheel(0.4, 0, 0.4, -0.4), box(1.2, 0.2, 0.5, std("#6b4f2e"), 0, 0.4, 0), shell),
      update: ({ action, bt }) => { const k = action === "fire" ? (bt % 2) / 2 : 0; shell.visible = action === "fire"; shell.position.set(1.2 + k * 4, 1.4 + k * 2 - k * k * 2, 0); },
    };
  },
  bowl: (o) => {
    const fill = mesh(new THREE.CircleGeometry(0.58, 24), std(String(o.fill ?? "#f6f1e6")));
    fill.rotation.x = -Math.PI / 2;
    fill.position.y = 0.42;
    return { object: group(lathe([[0.25, 0], [0.5, 0.15], [0.65, 0.45], [0.6, 0.46], [0.45, 0.2], [0, 0.18]], std("#ffffff")), fill) };
  },
  bush: () => {
    const leaves = std("#3d7d3a", { flatShading: true });
    const r = rng(11);
    const g = group();
    for (let i = 0; i < 6; i++) g.add(ball(0.5, leaves, (r() - 0.5) * 1.2, 0.5 + r() * 0.5, (r() - 0.5) * 0.9));
    for (let i = 0; i < 22; i++) g.add(ball(0.08, std(i % 3 ? "#5b2a86" : "#c1121f"), (r() - 0.5) * 1.6, 0.4 + r() * 0.9, (r() - 0.5) * 1.3 + 0.3));
    return { object: g };
  },
  wheat: () => {
    const gold = std("#e0b84c");
    const g = group();
    for (let i = 0; i < 9; i++) {
      const x = (i % 3 - 1) * 0.35, z = (Math.floor(i / 3) - 1) * 0.35;
      const stalk = group(cyl(0.02, 0.02, 1.4, gold, 0, 0.7, 0), cyl(0.07, 0.04, 0.4, gold, 0, 1.55, 0));
      at(stalk, x, 0, z, 0, 0, (i % 2 ? 1 : -1) * 0.06);
      g.add(stalk);
    }
    return { object: g, update: ({ t }) => g.children.forEach((c, i) => (c.rotation.z = Math.sin(t * 1.5 + i) * 0.07)) };
  },
  knife: (o) => {
    const blade = box(1.2, 0.3, 0.03, metal(o.dull ? "#8a8a8a" : "#e8eef2"), 0.4, 0, 0);
    const knife = group(blade, box(0.6, 0.14, 0.08, std("#3b2a1a"), -0.5, 0, 0));
    at(knife, 0, 0.5, 0);
    return { object: group(knife), update: ({ action, t }) => { knife.position.y = action === "chop" ? 0.35 + Math.abs(Math.sin(t * 6)) * 0.4 : 0.5; } };
  },
  board: () => {
    const g = group(box(1.8, 0.1, 1, std("#c89b65"), 0, 0.05, 0));
    for (let i = 0; i < 6; i++) g.add(box(0.12, 0.08, 0.12, std(i % 2 ? "#e76f51" : "#90be6d"), -0.7 + i * 0.12, 0.14, 0.2));
    return { object: g };
  },
  meat: () => {
    const m = ball(0.45, std("#a0522d"));
    m.scale.set(1.3, 0.3, 0.9);
    m.position.y = 0.15;
    return { object: group(m, cyl(0.05, 0.05, 0.7, std("#f5f0e6"), 0.75, 0.15, 0).rotateZ(Math.PI / 2)) };
  },
  bread: (o) => {
    const crust = std(String(o.color ?? "#c68642"));
    const loaf = ball(0.5, crust);
    loaf.scale.set(1.8, 0.8, 0.9);
    loaf.position.y = 0.4;
    const slices = Array.from({ length: 4 }, (_, i) => {
      const s = cyl(0.35, 0.35, 0.08, std("#f3dfb2"), 1.1 + i * 0.15, 0.36, 0);
      s.rotation.z = Math.PI / 2;
      return s;
    });
    const inner = cyl(0.36, 0.36, 0.02, std("#f3dfb2"), 0.9, 0.38, 0);
    inner.rotation.z = Math.PI / 2;
    inner.visible = Boolean(o.cut);
    // mouldy: green mould spots on the crust.
    const spots = o.mouldy ? Array.from({ length: 9 }, (_, i) => { const spot = ball(0.09 + (i % 3) * 0.03, std(i % 2 ? "#6a994e" : "#a7c957"), -0.7 + i * 0.17, 0.74 + Math.sin(i * 2) * 0.04, Math.cos(i * 3) * 0.2); spot.scale.y = 0.4; return spot; }) : [];
    return { object: group(loaf, inner, ...slices, ...spots), update: ({ action, bt }) => slices.forEach((s, i) => { s.visible = action === "slice" && bt > i * 0.6; s.position.x = 1.1 + i * 0.18 + (action === "slice" ? ease(bt - i * 0.6) * 0.3 : 0); }) };
  },
  globe: () => {
    // Crust with a wedge cut away, so the mantle and core show inside.
    const crust = mesh(new THREE.SphereGeometry(1, 32, 20, 0, Math.PI * 1.5), std("#5f8f4e", { side: THREE.DoubleSide, flatShading: true }));
    const mantle = mesh(new THREE.SphereGeometry(0.9, 32, 20), std("#e76f51", { emissive: "#7a1f0a", emissiveIntensity: 0.35 }));
    const core = ball(0.45, std("#ffd166", { emissive: "#c77d00", emissiveIntensity: 0.5 }));
    const g = group(crust, mantle, core);
    g.position.y = 1.2;
    return { object: group(g), update: ({ t }) => { g.rotation.y = t * 0.3; } };
  },
  flourbag: () => {
    const sack = lathe([[0.5, 0], [0.6, 0.4], [0.55, 1], [0.3, 1.25], [0.15, 1.3], [0, 1.3]], std("#efe6d2"));
    const dust = particles(20, "#ffffff", 0.06);
    return { object: group(sack, dust), update: ({ action, bt }) => { dust.visible = action === "tilt"; if (dust.visible) setParticles(dust, (i) => [0.5 + ((bt * 0.5 + i / 20) % 1) * 0.6, 1.2 - ((bt * 0.5 + i / 20) % 1) * 1.1, Math.sin(i) * 0.1]); } };
  },
  dough: () => {
    const d = ball(0.45, std("#f1deb6"));
    d.scale.set(1.2, 0.7, 1.2);
    d.position.y = 0.3;
    return { object: group(d) };
  },
  garlic: () => {
    const skin = std("#f3eee2");
    const cloves = Array.from({ length: 6 }, (_, i) => {
      const c = ball(0.22, skin);
      c.scale.set(0.8, 1.4, 0.8);
      c.position.set(Math.cos(i * 1.05) * 0.2, 0.32, Math.sin(i * 1.05) * 0.2);
      c.rotation.z = Math.cos(i * 1.05) * 0.3;
      return c;
    });
    return {
      object: group(...cloves, cone(0.08, 0.3, std("#d8cfb6"), 0, 0.75, 0)),
      update: ({ action, bt }) => { const c = cloves[0]; c.position.x = 0.2 + (action === "split" ? ease(bt / 1.2) * 0.9 : 0); c.position.y = 0.32; },
    };
  },
  sandpile: (o) => {
    const pile = cone(1, 0.7, std(String(o.color ?? "#e3c88b"), { flatShading: true }), 0, 0.35, 0, 18);
    const grain = ball(0.07, std("#c9a35c"), 0.9, 0.9, 0.4);
    return { object: group(pile, grain), update: ({ action, t }) => { grain.position.y = action === "pulse" ? 1 + Math.sin(t * 2) * 0.2 : 0.9; grain.scale.setScalar(action === "pulse" ? 2 : 1); } };
  },
  lamb: () => {
    const wool = std("#f7f4ea", { flatShading: true });
    const g = group(...[-0.25, 0, 0.25].map((x) => ball(0.3, wool, x, 0.65, 0)), ball(0.18, std("#3a3a3a"), 0.5, 0.8, 0));
    for (const [x, z] of [[-0.25, -0.12], [-0.25, 0.12], [0.25, -0.12], [0.25, 0.12]]) g.add(cyl(0.04, 0.04, 0.45, std("#3a3a3a"), x, 0.22, z));
    return { object: g };
  },
  peppermill: () => {
    const top = cyl(0.18, 0.2, 0.3, std("#4a2c1a"), 0, 1.1, 0);
    const grains = particles(14, "#222", 0.05);
    return { object: group(lathe([[0.2, 0], [0.24, 0.1], [0.15, 0.5], [0.2, 0.95], [0, 0.95]], std("#6b3f22")), top, grains), update: ({ action, bt }) => { top.rotation.y = action === "twist" ? bt * 4 : 0; grains.visible = action === "twist"; if (grains.visible) setParticles(grains, (i) => [Math.sin(i) * 0.15, -((bt * 0.8 + i / 14) % 1) * 0.3, Math.cos(i) * 0.15]); } };
  },
  bellpepper: (o) => {
    const p = ball(0.4, std(String(o.color ?? "#e63946"), { roughness: 0.3 }));
    p.scale.set(1, 1.1, 1);
    p.position.y = 0.45;
    return { object: group(p, cyl(0.04, 0.05, 0.25, std("#2d6a4f"), 0, 0.95, 0)) };
  },
  grill: () => {
    const g = group(box(1.8, 0.1, 1.1, metal("#444"), 0, 0.9, 0), box(1.7, 0.5, 1, std("#222"), 0, 0.6, 0));
    for (const [x, z] of [[-0.75, -0.4], [0.75, -0.4], [-0.75, 0.4], [0.75, 0.4]]) g.add(cyl(0.04, 0.04, 0.4, metal("#555"), x, 0.2, z));
    const sausages = Array.from({ length: 3 }, (_, i) => { const s = cyl(0.09, 0.09, 1, std("#a0412d"), 0, 1.02, (i - 1) * 0.3); s.rotation.z = Math.PI / 2; return s; });
    const smoke = particles(18, "#cccccc", 0.12);
    return { object: group(g, ...sausages, smoke), update: ({ action, t }) => { smoke.visible = action === "sizzle"; if (smoke.visible) setParticles(smoke, (i) => [Math.sin(i * 2 + t) * 0.5, 1.1 + ((t * 0.4 + i / 18) % 1) * 1.4, Math.cos(i * 3) * 0.3]); sausages.forEach((s, i) => (s.rotation.x = action === "sizzle" ? t + i : 0)); } };
  },
  bottle: (o) => ({ object: group(lathe([[0.25, 0], [0.27, 0.7], [0.1, 0.95], [0.08, 1.2], [0, 1.2]], std(String(o.color ?? "#8c6d3f"), { transparent: true, opacity: 0.8, roughness: 0.2 })), cyl(0.09, 0.09, 0.12, std("#c1121f"), 0, 1.25, 0), box(0.4, 0.3, 0.02, std("#fff"), 0, 0.4, 0.26)) }),
  road: () => {
    const g = group(box(7, 0.04, 1.8, std("#4a4a4a"), 0, 0.02, 0));
    for (let i = 0; i < 7; i++) g.add(box(0.5, 0.05, 0.08, std("#ffffff"), -3 + i, 0.03, 0));
    return { object: g };
  },
  car: (o) => {
    const color = String(o.color ?? "#2b6cb0");
    const lid = box(0.45, 0.06, 0.76, std(color), 0, 0, 0);
    lid.geometry.translate(0.22, 0, 0);
    lid.position.set(-0.8, 0.62, 0);
    const skid = group(box(1.4, 0.01, 0.08, std("#111"), -1.4, 0.01, 0.4), box(1.4, 0.01, 0.08, std("#111"), -1.4, 0.01, -0.4));
    const body = group(box(1.6, 0.4, 0.8, std(color), 0, 0.4, 0), box(0.9, 0.35, 0.7, std(color), -0.1, 0.78, 0), box(0.05, 0.25, 0.6, std("#9fd3f2"), 0.36, 0.8, 0), wheel(0.18, -0.5, 0.2, 0.4), wheel(0.18, 0.5, 0.2, 0.4), wheel(0.18, -0.5, 0.2, -0.4), wheel(0.18, 0.5, 0.2, -0.4), lid);
    return {
      object: o.blur ? group(body, skid, ...[1, 2, 3].map((k) => { const ghost = box(1.6, 0.7, 0.8, std(color, { transparent: true, opacity: 0.35 - k * 0.08 }), -k * 0.45, 0.5, 0); return ghost; })) : group(body, skid),
      update: ({ action, bt }) => {
        const braking = action === "brake";
        // Brake: drive in fast, then stop sharply with skid marks behind.
        const k = braking ? Math.min(1, bt / 1.6) : 0;
        body.position.x = braking ? 3.2 * (1 - (1 - k) * (1 - k)) : 0;
        body.rotation.z = braking && k >= 1 && bt < 2 ? -0.05 : 0;
        skid.visible = braking && k > 0.6;
        skid.position.x = body.position.x;
        lid.rotation.z = action === "open" || o.trunk === "open" ? -ease(bt / 1.2) * 1.4 : 0;
      },
    };
  },
  netcage: () => {
    const net = std("#9aa5b1", { wireframe: true });
    const g = group(torus(1.2, 0.06, std("#f2c14e")), mesh(new THREE.CylinderGeometry(1.2, 1.2, 1, 16, 2, true), net, 0, -0.5, 0));
    g.children[0].rotation.x = Math.PI / 2;
    g.position.y = 0.3;
    const fish = Array.from({ length: 5 }, (_, i) => { const f = fishBody(i % 2 ? "#f08a5d" : "#c0c0c0"); f.scale.setScalar(0.4); return f; });
    return { object: group(g, ...fish), update: ({ t }) => fish.forEach((f, i) => { const a = t * 0.6 + i * 1.25; f.position.set(Math.cos(a) * 0.7, -0.1 - (i % 2) * 0.25, Math.sin(a) * 0.7); f.rotation.y = -a - Math.PI / 2; }) };
  },
  lectern: () => ({ object: group(box(0.8, 1.1, 0.5, std("#7b5b3a"), 0, 0.55, 0), box(0.9, 0.08, 0.6, std("#8d6e4a"), 0, 1.15, 0.05).rotateX(-0.25), box(0.6, 0.1, 0.6, std("#5a3d1e"), 0, 0.05, 0)) }),
  lamp: (o) => {
    const glow = std("#fff3b0", { emissive: o.dim ? "#3a3420" : "#ffe066", emissiveIntensity: o.dim ? 0.3 : o.harsh ? 2.5 : 1 });
    const g = group(cyl(0.3, 0.35, 0.08, std("#333"), 0, 0.04, 0), cyl(0.03, 0.03, 1.4, metal("#888"), 0, 0.75, 0), cone(0.4, 0.4, std("#f6e7c1", { side: THREE.DoubleSide }), 0, 1.55, 0), ball(0.12, glow, 0, 1.4, 0));
    // harsh: hard white rays spiking out of the shade.
    const rays = group();
    if (o.harsh) for (let i = 0; i < 8; i++) { const r = cyl(0.015, 0.015, 0.9, std("#ffffff", { emissive: "#ffffff", emissiveIntensity: 1 }), 0, 0, 0); r.geometry.translate(0, -0.45, 0); r.rotation.z = -0.9 + i * 0.25; rays.add(r); }
    rays.position.y = 1.35;
    g.add(rays);
    return { object: g, update: ({ action, bt, t }) => {
      const m = g.children[3] as THREE.Mesh;
      const mat = m.material as THREE.MeshStandardMaterial;
      if (o.dim && action === "dimdown") mat.emissiveIntensity = 1 - Math.min(0.75, bt * 0.3);
      rays.scale.setScalar(1 + Math.sin(t * 6) * 0.08);
    } };
  },
  tube: () => {
    const outer = mesh(new THREE.CylinderGeometry(0.5, 0.5, 2, 24, 1, true), std("#9aa5b1", { side: THREE.DoubleSide, metalness: 0.6, roughness: 0.3 }));
    outer.rotation.z = Math.PI / 2;
    outer.position.y = 0.6;
    const rim = torus(0.5, 0.04, metal("#ccc"));
    rim.rotation.y = Math.PI / 2;
    rim.position.set(1, 0.6, 0);
    return { object: group(outer, rim) };
  },
  giftbox: () => {
    const lid = group(box(1.05, 0.2, 1.05, std("#e63946"), 0, 0, 0), box(0.15, 0.22, 1.07, std("#ffd166")));
    lid.position.y = 1.1;
    const g = group(box(1, 1, 1, std("#e63946", { side: THREE.DoubleSide }), 0, 0.5, 0), box(0.15, 1.02, 1.02, std("#ffd166"), 0, 0.5, 0), lid);
    return { object: g, update: ({ action, bt }) => { const k = action === "open" ? ease(bt / 1.2) : 0; lid.position.set(k * 0.9, 1.1 + k * 0.8, 0); lid.rotation.z = -k * 0.8; } };
  },
  field: () => {
    const g = group(box(6, 0.03, 3.6, std("#5e9e4a"), 0, 0.01, 0));
    const line = std("#ffffff");
    g.add(box(0.05, 0.04, 3.6, line, 0, 0.02, 0), box(6, 0.04, 0.05, line, 0, 0.02, 1.8), box(6, 0.04, 0.05, line, 0, 0.02, -1.8), torus(0.6, 0.025, line).rotateX(Math.PI / 2).translateZ(-0.02));
    for (const x of [-3, 3]) g.add(box(0.05, 0.8, 0.05, line, x, 0.4, -0.6), box(0.05, 0.8, 0.05, line, x, 0.4, 0.6), box(0.05, 0.05, 1.25, line, x, 0.8, 0));
    return { object: g };
  },
  ball: (o) => ({ object: ball(0.22, std(String(o.color ?? "#ffffff")), 0, 0.22, 0) }),
  bulb: () => {
    const glass = ball(0.4, std("#fff6b0", { emissive: "#ffd166", emissiveIntensity: 0.8, transparent: true, opacity: 0.9 }), 0, 0.75, 0);
    return { object: group(glass, cyl(0.18, 0.15, 0.3, metal("#aaa"), 0, 0.25, 0)), update: ({ t }) => ((glass.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.6 + Math.sin(t * 3) * 0.3) };
  },
  lion: () => {
    const fur = std("#d9a441");
    const mane = ball(0.45, std("#8b4513", { flatShading: true }), 0.75, 1, 0);
    const head = ball(0.3, fur, 0.9, 1, 0);
    const jaw = box(0.2, 0.08, 0.25, std("#5a2d0c"), 1.15, 0.88, 0);
    const body = ball(0.5, fur, 0, 0.8, 0);
    body.scale.set(1.5, 0.8, 0.8);
    const g = group(body, mane, head, jaw);
    for (const [x, z] of [[-0.45, -0.2], [-0.45, 0.2], [0.45, -0.2], [0.45, 0.2]]) g.add(cyl(0.09, 0.09, 0.6, fur, x, 0.3, z));
    const waves = Array.from({ length: 3 }, () => { const w = torus(0.3, 0.02, std("#ffd166", { emissive: "#ffd166" }), Math.PI / 1.5); w.rotation.set(0, Math.PI / 2, -Math.PI / 3); return w; });
    waves.forEach((w) => g.add(w));
    return { object: g, update: ({ action, t }) => { const roar = action === "roar"; jaw.position.y = roar ? 0.8 + Math.abs(Math.sin(t * 5)) * -0.05 : 0.88; waves.forEach((w, i) => { w.visible = roar; const k = (t + i / 3) % 1; w.position.set(1.4 + k * 1.2, 0.95, 0); w.scale.setScalar(0.6 + k * 1.5); }); } };
  },
  windmill: () => {
    const sails = group();
    for (let i = 0; i < 4; i++) { const blade = box(0.25, 1.5, 0.04, std("#f6f1e6"), 0, 0.75, 0); const arm = group(blade); arm.rotation.z = (i * Math.PI) / 2; sails.add(arm); }
    sails.position.set(0, 2.6, 0.62);
    return { object: group(cyl(0.5, 0.8, 2.6, std("#d9c4a0"), 0, 1.3, 0), cone(0.65, 0.7, std("#8b4513"), 0, 2.95, 0), box(0.4, 0.6, 0.05, std("#5a3d1e"), 0, 0.3, 0.72), sails), update: ({ t, action }) => (sails.rotation.z = t * (action === "spin" ? 2.5 : 0.8)) };
  },
  factory: () => {
    const smoke = particles(24, "#9e9e9e", 0.18);
    return { object: group(box(2.4, 1.2, 1.6, std("#8d99ae"), 0, 0.6, 0), box(2.4, 0.4, 1.6, std("#6c757d"), 0, 1.4, 0).rotateX(0.0), cyl(0.18, 0.22, 2.2, std("#a4161a"), 0.8, 1.9, -0.4), cyl(0.18, 0.22, 1.8, std("#a4161a"), 0.2, 1.7, -0.4), box(0.6, 0.6, 0.05, std("#f4a261", { emissive: "#f4a261", emissiveIntensity: 0.6 }), -0.6, 0.6, 0.81), smoke), update: ({ t }) => setParticles(smoke, (i) => { const k = (t * 0.3 + i / 24) % 1; return [(i % 2 ? 0.8 : 0.2) + k * 0.8, 3 + k * 1.5, -0.4 + Math.sin(i) * 0.2]; }) };
  },
  millstone: () => {
    const top = cyl(0.9, 0.9, 0.3, std("#8e8e8e", { flatShading: true }), 0, 0.75, 0, 20);
    const flour = particles(24, "#fffaf0", 0.06);
    return { object: group(cyl(1, 1, 0.5, std("#7a7a7a", { flatShading: true }), 0, 0.25, 0, 20), top, cyl(0.06, 0.06, 1.2, std("#5a3d1e"), 0.7, 1.2, 0), flour), update: ({ action, t }) => { top.rotation.y = action === "grind" ? t * 1.5 : 0; flour.visible = action === "grind"; if (flour.visible) setParticles(flour, (i) => { const a = i * 0.26 + t; return [Math.cos(a) * 1.05, 0.5 - ((t * 0.3 + i / 24) % 1) * 0.5, Math.sin(a) * 1.05]; }); } };
  },
  bunting: () => {
    const g = group(cyl(0.01, 0.01, 4, std("#555"), 0, 0, 0).rotateZ(Math.PI / 2));
    const colors = ["#e63946", "#f4a261", "#2a9d8f", "#ffd166", "#457b9d"];
    for (let i = 0; i < 11; i++) { const f = cone(0.15, 0.35, std(colors[i % 5], { side: THREE.DoubleSide }), -1.9 + i * 0.38, -0.2 - Math.sin((i / 10) * Math.PI) * -0.0, 0, 3); f.rotation.x = Math.PI; g.add(f); }
    return { object: g, update: ({ t }) => g.children.forEach((c, i) => i && (c.rotation.z = Math.sin(t * 3 + i) * 0.15)) };
  },
  hatchdoor: () => {
    const lid = cyl(0.6, 0.6, 0.1, metal("#7d8b99"), 0, 0, 0, 24);
    lid.geometry.translate(0.6, 0, 0);
    lid.position.set(-0.6, 0.55, 0);
    return { object: group(box(2.4, 0.5, 2.4, std("#c9b38c"), 0, 0.25, 0), cyl(0.65, 0.65, 0.12, std("#333"), 0, 0.5, 0, 24), lid, torus(0.62, 0.05, metal("#999")).rotateX(Math.PI / 2).translateZ(-0.56)), update: ({ action, bt }) => (lid.rotation.z = action === "open" ? ease(bt / 1.5) * 1.6 : 0) };
  },
  nest: () => {
    const twig = std("#8b6b43", { flatShading: true });
    const nest = torus(0.6, 0.22, twig);
    nest.rotation.x = Math.PI / 2;
    nest.position.y = 0.25;
    const eggs = Array.from({ length: 3 }, (_, i) => { const e = ball(0.2, std("#f3e5c8"), Math.cos(i * 2.1) * 0.25, 0.35, Math.sin(i * 2.1) * 0.25); e.scale.set(0.85, 1.15, 0.85); return e; });
    const chick = group(ball(0.2, std("#ffd60a"), 0, 0, 0), cone(0.06, 0.12, std("#f77f00"), 0.2, 0.02, 0).rotateZ(-Math.PI / 2));
    chick.position.set(0.25, 0.4, 0);
    return { object: group(nest, ...eggs, chick), update: ({ action, bt, t }) => { const h = action === "hatch"; chick.visible = h && bt > 1.2; chick.position.y = 0.4 + (chick.visible ? ease((bt - 1.2) / 0.8) * 0.3 + Math.abs(Math.sin(t * 6)) * 0.05 : 0); eggs[0].visible = !(h && bt > 1.2); eggs[0].rotation.z = h && bt < 1.2 ? Math.sin(bt * 30) * 0.15 : 0; } };
  },
  horse: () => {
    const coat = std("#8b5a2b");
    const body = ball(0.5, coat, 0, 1.2, 0);
    body.scale.set(1.8, 0.8, 0.7);
    const neck = cyl(0.15, 0.22, 0.8, coat, 0.8, 1.6, 0);
    neck.rotation.z = -0.6;
    const g = group(body, neck, box(0.5, 0.22, 0.25, coat, 1.15, 1.95, 0), box(0.6, 0.12, 0.75, std("#5a2e0e"), 0, 1.62, 0), box(0.1, 0.5, 0.08, std("#222"), -1, 1.3, 0));
    for (const [x, z] of [[-0.55, -0.2], [-0.55, 0.2], [0.55, -0.2], [0.55, 0.2]]) g.add(cyl(0.08, 0.07, 0.95, coat, x, 0.48, z));
    return { object: g };
  },
  bicycle: () => {
    const frame = metal("#d62828");
    const g = group(torus(0.38, 0.04, std("#222")).translateX(-0.6).translateY(0.4), torus(0.38, 0.04, std("#222")).translateX(0.6).translateY(0.4));
    const bar = (x1: number, y1: number, x2: number, y2: number) => { const len = Math.hypot(x2 - x1, y2 - y1); const c = cyl(0.03, 0.03, len, frame, (x1 + x2) / 2, (y1 + y2) / 2, 0); c.rotation.z = Math.atan2(x1 - x2, y2 - y1); return c; };
    g.add(bar(-0.6, 0.4, 0, 0.45), bar(0, 0.45, 0.45, 0.9), bar(-0.15, 0.95, 0.45, 0.9), bar(-0.6, 0.4, -0.15, 0.95), bar(0.6, 0.4, 0.45, 0.9), bar(0, 0.45, -0.15, 0.95));
    g.add(box(0.3, 0.06, 0.14, std("#222"), -0.15, 1, 0), cyl(0.02, 0.02, 0.5, metal("#888"), 0.45, 1, 0).rotateX(Math.PI / 2));
    return { object: g };
  },
  tree: (o) => {
    const leaves = std("#3f8f3a", { flatShading: true });
    const g = group(cyl(0.22, 0.32, 2, std("#7a5432"), 0, 1, 0), ball(0.9, leaves, 0, 2.6, 0), ball(0.6, leaves, 0.6, 2.2, 0.2), ball(0.6, leaves, -0.6, 2.3, -0.1));
    if (o.fruit) for (let i = 0; i < 9; i++) { const a = i * 0.7; g.add(ball(0.12, std("#e63946"), Math.cos(a) * 0.85, 2.1 + (i % 3) * 0.35, Math.sin(a) * 0.85)); }
    return { object: g };
  },
  elephant: () => {
    const skin = std("#8d99ae");
    const body = ball(0.8, skin, 0, 1.5, 0);
    body.scale.set(1.5, 1, 1);
    const trunk = group(cyl(0.12, 0.07, 1.1, skin, 0, -0.55, 0));
    trunk.position.set(1.65, 1.6, 0);
    const g = group(body, ball(0.5, skin, 1.3, 1.85, 0), trunk, ball(0.42, skin, 1.15, 1.95, 0.42), ball(0.42, skin, 1.15, 1.95, -0.42), ball(0.05, std("#111"), 1.7, 2, 0.22), ball(0.05, std("#111"), 1.7, 2, -0.22));
    for (const [x, z] of [[-0.7, -0.4], [-0.7, 0.4], [0.7, -0.4], [0.7, 0.4]]) g.add(cyl(0.22, 0.22, 1, skin, x, 0.5, z));
    return { object: g, update: ({ action, t }) => (trunk.rotation.z = action === "swing" ? Math.sin(t * 2) * 0.6 + 0.3 : 0.15) };
  },
  tyre: () => {
    const g = group(torus(0.7, 0.28, std("#1f1f1f", { roughness: 0.9 })), cyl(0.45, 0.45, 0.3, metal("#c0c0c0"), 0, 0, 0).rotateX(Math.PI / 2));
    g.position.y = 1;
    return { object: group(g) };
  },
  girder: () => {
    const steel = metal("#8a9bb0");
    const beam = group(box(3.4, 0.08, 0.6, steel, 0, 0.4, 0), box(3.4, 0.08, 0.6, steel, 0, -0.4, 0), box(3.4, 0.8, 0.08, steel, 0, 0, 0));
    beam.position.y = 2;
    return { object: group(beam, box(0.3, 1.6, 0.3, steel, -1.5, 0.8, 0), box(0.3, 1.6, 0.3, steel, 1.5, 0.8, 0)) };
  },
  torch: () => {
    const light = mesh(new THREE.ConeGeometry(0.9, 3.2, 24, 1, true), new THREE.MeshBasicMaterial({ color: "#fff3a8", transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }));
    light.rotation.z = Math.PI / 2;
    light.position.set(1.95, 0.6, 0);
    light.castShadow = false;
    const body = cyl(0.14, 0.14, 0.7, std("#333"), 0, 0.6, 0);
    body.rotation.z = Math.PI / 2;
    const head = cyl(0.24, 0.16, 0.25, metal("#aaa"), 0.45, 0.6, 0);
    head.rotation.z = Math.PI / 2;
    return { object: group(body, head, light), update: ({ action, t }) => (((light.material as THREE.MeshBasicMaterial).opacity = action === "pulse" ? 0.3 + Math.sin(t * 4) * 0.12 : 0.35)) };
  },
  face: (o) => {
    const mood = String(o.mood ?? "smile");
    const skin = std(mood === "angry" ? "#f08080" : "#ffd166");
    const head = ball(0.8, skin, 0, 1.2, 0);
    const eyeL = ball(0.09, std("#222"), -0.28, 1.4, 0.72), eyeR = ball(0.09, std("#222"), 0.28, 1.4, 0.72);
    const browL = box(0.32, 0.06, 0.06, std("#3a2a1a"), -0.28, 1.6, 0.72), browR = box(0.32, 0.06, 0.06, std("#3a2a1a"), 0.28, 1.6, 0.72);
    const tilt = { angry: 0.45, frown: 0.3, cry: -0.3 }[mood] ?? 0;
    browL.rotation.z = -tilt; browR.rotation.z = tilt;
    const g = group(head, eyeL, eyeR, browL, browR);
    const happy = mood === "smile" || mood === "grin" || mood === "beam";
    if (mood === "bored") { eyeL.scale.y = eyeR.scale.y = 0.35; }
    const mouth = torus(happy ? 0.3 : 0.25, 0.05, std("#7a1f1f"), Math.PI);
    mouth.position.set(0, happy ? 1.02 : 0.82, 0.72);
    mouth.rotation.z = happy ? Math.PI : 0;
    if (mood === "grin" || mood === "beam") g.add(box(0.5, 0.1, 0.05, std("#ffffff"), 0, 0.95, 0.76));
    const chewing = mood === "chew";
    if (mood === "yell") { const open = ball(0.22, std("#7a1f1f"), 0, 0.92, 0.66); open.scale.set(1, 1.3, 0.4); g.add(open); }
    else if (mood === "bored" || chewing) { mouth.geometry.dispose(); g.add(box(0.4, 0.07, 0.05, std("#7a1f1f"), 0, 0.9, 0.76)); }
    else g.add(mouth);
    const jaw = chewing ? g.children[g.children.length - 1] : null;
    const tears = particles(10, "#4ea8de", 0.1);
    const rays = particles(16, "#ffd166", 0.12);
    g.add(tears, rays);
    return {
      object: g,
      update: ({ t }) => {
        tears.visible = mood === "cry";
        if (tears.visible) setParticles(tears, (i) => [(i % 2 ? 0.3 : -0.3), 1.3 - ((t * 0.7 + i / 10) % 1) * 1.2, 0.75]);
        rays.visible = mood === "beam";
        if (rays.visible) setParticles(rays, (i) => { const a = (i / 16) * Math.PI * 2 + t * 0.5; return [Math.cos(a) * 1.15, 1.2 + Math.sin(a) * 1.15, 0]; });
        if (mood === "angry") head.scale.setScalar(1 + Math.sin(t * 6) * 0.015);
        if (jaw) { jaw.position.y = 0.88 + Math.abs(Math.sin(t * 5)) * 0.06; jaw.scale.x = 1 + Math.sin(t * 5) * 0.2; }
      },
    };
  },
  hands: () => {
    const skin = std("#f1c9a5");
    // Palm with four fingers and a thumb, plus a sleeve, so each hand reads as a hand.
    const hand = (side: number) => {
      const g = group(box(0.14, 0.5, 0.45, skin, 0, 0, 0), cyl(0.13, 0.15, 0.7, std("#3f6fb0"), side * 0.12, -0.6, 0));
      for (let i = 0; i < 4; i++) g.add(box(0.12, 0.3, 0.09, skin, 0, 0.38, -0.16 + i * 0.11));
      g.add(box(0.1, 0.22, 0.09, skin, -side * 0.08, 0.05, 0.28).rotateX(-0.6));
      return g;
    };
    const left = hand(-1), right = hand(1);
    left.position.y = right.position.y = 1.2;
    const ring = torus(0.3, 0.02, std("#ffd166", { emissive: "#ffd166" }));
    ring.rotation.y = Math.PI / 2;
    ring.position.y = 1.2;
    return { object: group(left, right, ring), update: ({ action, t }) => { const clap = action === "clap"; const k = clap ? Math.abs(Math.sin(t * 5)) : 1; left.position.x = -0.07 - k * 0.5; right.position.x = 0.07 + k * 0.5; left.rotation.z = -k * 0.3; right.rotation.z = k * 0.3; ring.visible = clap && k < 0.25; ring.scale.setScalar(1 + (0.25 - k) * 8); } };
  },
  clown: () => {
    const body = cyl(0.3, 0.42, 1, std("#ffd166"), 0, 0.9, 0);
    const g = group(body, ball(0.28, std("#ffffff"), 0, 1.65, 0), ball(0.08, std("#e63946"), 0, 1.65, 0.27), cone(0.22, 0.5, std("#457b9d"), 0, 2.1, 0), ball(0.18, std("#e76f51"), -0.25, 1.75, 0), ball(0.18, std("#e76f51"), 0.25, 1.75, 0), cyl(0.09, 0.09, 0.45, std("#e63946"), -0.12, 0.22, 0), cyl(0.09, 0.09, 0.45, std("#e63946"), 0.12, 0.22, 0));
    for (let i = 0; i < 3; i++) g.add(ball(0.06, std("#e63946"), 0, 0.7 + i * 0.25, 0.4));
    return { object: g };
  },
  table: () => {
    const wood = std("#c89b65");
    const g = group(box(2.2, 0.08, 1.1, wood, 0, 0.78, 0));
    for (const [x, z] of [[-1, -0.45], [1, -0.45], [-1, 0.45], [1, 0.45]]) g.add(cyl(0.05, 0.05, 0.78, std("#7a5432"), x, 0.39, z));
    return { object: g };
  },
  scroll: () => {
    const paper = cyl(0.12, 0.12, 1.1, std("#fbf3df"), 0, 0.15, 0);
    paper.rotation.z = Math.PI / 2;
    return { object: group(paper, torus(0.13, 0.025, std("#c1121f")).rotateY(Math.PI / 2).translateY(0.15)) };
  },
  gradcap: () => {
    const tassel = cyl(0.015, 0.015, 0.4, std("#ffd166"), 0.45, 1.05, 0.45);
    return { object: group(cyl(0.38, 0.4, 0.3, std("#1d1d1d"), 0, 1.1, 0), box(1.1, 0.05, 1.1, std("#1d1d1d"), 0, 1.27, 0), tassel, box(0.6, 0.6, 0.05, std("#f5f5f5"), 0, 0.3, 0).rotateY(0), cyl(0.04, 0.04, 0.7, std("#999"), 0, 0.6, 0)), update: ({ t }) => (tassel.rotation.x = Math.sin(t * 2) * 0.2) };
  },
  bunkbed: () => {
    const wood = std("#a47148");
    const g = group();
    for (const y of [0.4, 1.4]) g.add(box(2, 0.12, 0.9, wood, 0, y, 0), box(1.9, 0.12, 0.85, std("#f1f1f1"), 0, y + 0.1, 0), box(0.5, 0.1, 0.6, std("#a8dadc"), -0.65, y + 0.2, 0));
    for (const [x, z] of [[-1, -0.45], [1, -0.45], [-1, 0.45], [1, 0.45]]) g.add(box(0.08, 2, 0.08, wood, x, 1, z));
    return { object: g };
  },
  hoop: () => ({ object: group(cyl(0.06, 0.08, 3, metal("#666"), 0, 1.5, 0), box(1.2, 0.8, 0.05, std("#ffffff"), 0, 3, 0.1), torus(0.25, 0.025, std("#f77f00")).rotateX(Math.PI / 2).translateY(0.4).translateZ(-2.7)) }),
  train: () => {
    const g = group();
    for (let i = 0; i < 3; i++) {
      g.add(box(1.6, 0.9, 0.9, std(i === 0 ? "#2a9d8f" : "#e9f5f2"), -i * 1.75, 0.65, 0), box(1.3, 0.25, 0.92, std("#9fd3f2"), -i * 1.75, 0.8, 0));
      g.add(wheel(0.15, -i * 1.75 - 0.5, 0.18, 0.45), wheel(0.15, -i * 1.75 + 0.5, 0.18, 0.45), wheel(0.15, -i * 1.75 - 0.5, 0.18, -0.45), wheel(0.15, -i * 1.75 + 0.5, 0.18, -0.45));
    }
    g.add(box(6, 0.04, 0.12, metal("#777"), -1.5, 0.02, 0.4), box(6, 0.04, 0.12, metal("#777"), -1.5, 0.02, -0.4));
    return { object: g };
  },
  stairs: () => {
    const g = group();
    for (let i = 0; i < 6; i++) g.add(box(0.5, 0.3 * (i + 1), 1.4, std(i % 2 ? "#d9cbb3" : "#cbbba0"), -0.8 + i * 0.5, 0.15 * (i + 1), 0));
    return { object: g };
  },
  book: () => {
    const cover = std("#7b2d26");
    const left = group(box(0.9, 0.06, 1.2, cover, -0.45, 0, 0), box(0.85, 0.08, 1.12, std("#fbf3df"), -0.45, 0.06, 0));
    const right = group(box(0.9, 0.06, 1.2, cover, 0.45, 0, 0), box(0.85, 0.08, 1.12, std("#fbf3df"), 0.45, 0.06, 0));
    left.rotation.z = 0.12; right.rotation.z = -0.12;
    const g = group(left, right);
    g.position.y = 0.15;
    for (let i = 0; i < 5; i++) g.add(box(0.6, 0.005, 0.03, std("#9e9e9e"), (i % 2 ? 0.45 : -0.45), 0.13, -0.35 + Math.floor(i / 2) * 0.25));
    return { object: group(g) };
  },
  door: () => {
    const leaf = box(1, 2, 0.1, std("#8b5a2b"), 0, 1, 0);
    return { object: group(box(1.3, 2.2, 0.08, std("#e9e4dc"), 0, 1.1, -0.1), leaf, ball(0.06, metal("#d4a72c"), 0.38, 1, 0.08)) };
  },
  castle: () => {
    const stone = std("#b0a99f", { flatShading: true });
    const g = group(box(2.4, 1.4, 2.4, stone, 0, 0.7, 0), box(0.7, 0.9, 0.1, std("#5a3d1e"), 0, 0.45, 1.21));
    for (const [x, z] of [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]]) g.add(cyl(0.4, 0.45, 2.2, stone, x, 1.1, z), cone(0.5, 0.7, std("#8b2e2e"), x, 2.55, z));
    return { object: g };
  },
  house: (o) => {
    const g = group(box(2.2, 1.3, 1.6, std("#f1e3c6"), 0, 0.65, 0), mesh(new THREE.ConeGeometry(1.7, 0.9, 4), std("#b5543c"), 0, 1.75, 0).rotateY(Math.PI / 4), box(0.45, 0.8, 0.05, std("#7b5b3a"), 0, 0.4, 0.81), box(0.4, 0.35, 0.05, std("#9fd3f2"), -0.6, 0.85, 0.81), box(0.4, 0.35, 0.05, std("#9fd3f2"), 0.6, 0.85, 0.81));
    if (o.pool) { const pool = box(1.6, 0.06, 0.9, std("#48cae4", { roughness: 0.2 }), 0, 0.03, 1.7); g.add(box(1.8, 0.04, 1.1, std("#e9ecef"), 0, 0.02, 1.7), pool); }
    return { object: g };
  },
  brain: () => {
    const pink = std("#f4a6b6", { flatShading: true });
    const halfL = ball(0.6, pink, -0.32, 1.2, 0), halfR = ball(0.6, pink, 0.32, 1.2, 0);
    halfL.scale.set(0.8, 0.8, 1.1); halfR.scale.set(0.8, 0.8, 1.1);
    const sparks = particles(24, "#ffd166", 0.09);
    return { object: group(halfL, halfR, cyl(0.12, 0.08, 0.5, pink, 0, 0.6, -0.2), sparks), update: ({ action, t }) => { sparks.visible = action === "pulse"; if (sparks.visible) setParticles(sparks, (i) => { const a = i * 0.9 + t * 2; return [Math.cos(a) * 0.55, 1.2 + Math.sin(a * 1.3) * 0.4, Math.sin(a) * 0.65]; }); } };
  },
  bird: (o) => {
    const color = String(o.color ?? "#222222");
    const body = ball(0.25, std(color), 0, 0, 0);
    body.scale.set(1.4, 1, 1);
    const wingL = box(0.4, 0.04, 0.3, std(color), 0, 0.05, 0.25), wingR = box(0.4, 0.04, 0.3, std(color), 0, 0.05, -0.25);
    const g = group(body, ball(0.15, std(color), 0.3, 0.15, 0), cone(0.05, 0.18, std("#f4a300"), 0.5, 0.13, 0).rotateZ(-Math.PI / 2), wingL, wingR, box(0.3, 0.03, 0.15, std(color), -0.4, 0.05, 0));
    return { object: g, update: ({ t }) => { wingL.rotation.x = Math.sin(t * 8) * 0.5; wingR.rotation.x = -Math.sin(t * 8) * 0.5; } };
  },
  fox: () => {
    const fur = std("#e76f2c");
    const body = ball(0.35, fur, 0, 0.55, 0);
    body.scale.set(1.6, 0.8, 0.8);
    const tail = cone(0.16, 0.8, fur, -0.85, 0.6, 0);
    tail.rotation.z = Math.PI / 2 + 0.3;
    const g = group(body, ball(0.22, fur, 0.6, 0.8, 0), cone(0.1, 0.25, std("#f8f9fa"), 0.85, 0.75, 0).rotateZ(-Math.PI / 2), cone(0.07, 0.18, fur, 0.55, 1.05, 0.1), cone(0.07, 0.18, fur, 0.55, 1.05, -0.1), tail, ball(0.07, std("#f8f9fa"), -1.2, 0.72, 0));
    for (const [x, z] of [[-0.3, -0.12], [-0.3, 0.12], [0.3, -0.12], [0.3, 0.12]]) g.add(cyl(0.05, 0.05, 0.4, std("#3a2a1a"), x, 0.2, z));
    return { object: g };
  },
  fairy: () => {
    const wing = std("#cde8ff", { transparent: true, opacity: 0.6, side: THREE.DoubleSide });
    const wings = [-1, 1].map((side) => { const w = mesh(new THREE.CircleGeometry(0.45, 16), wing, side * 0.3, 1.3, -0.15); w.scale.set(0.6, 1, 1); w.rotation.y = side * 0.5; return w; });
    const dust = particles(20, "#ffd166", 0.08);
    const g = group(cone(0.3, 0.8, std("#f4acb7"), 0, 0.8, 0), ball(0.17, std("#f1c9a5"), 0, 1.38, 0), ...wings, cyl(0.015, 0.015, 0.5, std("#ffd166"), 0.3, 1, 0).rotateZ(-0.6), ball(0.06, std("#ffd166", { emissive: "#ffd166" }), 0.48, 1.22, 0), dust);
    return { object: g, update: ({ t }) => { wings.forEach((w, i) => (w.rotation.y = (i ? 1 : -1) * (0.5 + Math.sin(t * 10) * 0.4))); setParticles(dust, (i) => [Math.sin(i + t) * 0.6, 0.4 + ((t * 0.3 + i / 20) % 1) * 1.4, Math.cos(i * 2 + t) * 0.6]); } };
  },
  justice: () => {
    const brass = metal("#c9a227");
    const beam = group(cyl(0.03, 0.03, 1.8, brass, 0, 0, 0).rotateZ(Math.PI / 2));
    beam.position.y = 1.8;
    const pans = [-0.9, 0.9].map((x) => { const p = group(cyl(0.008, 0.008, 0.5, brass, 0, -0.25, 0), cyl(0.3, 0.2, 0.05, brass, 0, -0.5, 0)); p.position.x = x; beam.add(p); return p; });
    return { object: group(cyl(0.4, 0.5, 0.15, brass, 0, 0.08, 0), cyl(0.05, 0.05, 1.8, brass, 0, 0.9, 0), beam), update: ({ t }) => { beam.rotation.z = Math.sin(t * 0.8) * 0.1; pans.forEach((p) => (p.rotation.z = -beam.rotation.z)); } };
  },
  document: () => {
    const page = box(0.9, 1.2, 0.02, std("#ffffff"), 0, 0.8, 0);
    const g = group(page);
    for (let i = 0; i < 7; i++) g.add(box(0.65, 0.03, 0.01, std(i === 0 ? "#1d3557" : "#adb5bd"), 0, 1.25 - i * 0.12, 0.015));
    g.add(box(0.25, 0.08, 0.01, std("#c1121f"), 0.2, 0.35, 0.015));
    g.rotation.x = -0.3;
    return { object: group(g) };
  },
  kettle: () => {
    const steam = particles(18, "#e9ecef", 0.14);
    const spout = cyl(0.06, 0.1, 0.5, metal("#c0c0c0"), 0.5, 0.65, 0);
    spout.rotation.z = -0.9;
    return { object: group(lathe([[0.45, 0], [0.5, 0.3], [0.4, 0.75], [0.15, 0.85], [0, 0.85]], metal("#c0c0c0")), spout, torus(0.25, 0.04, std("#222"), Math.PI).translateY(0.9), cyl(0.5, 0.5, 0.08, std("#222"), 0, 0.04, 0), steam), update: ({ action, t }) => { steam.visible = action === "boil"; if (steam.visible) setParticles(steam, (i) => { const k = (t * 0.5 + i / 18) % 1; return [0.75 + k * 0.4, 0.9 + k * 1.2, Math.sin(i + t) * 0.15]; }); } };
  },
  teapot: () => {
    const china = std("#f8f9fa");
    const spout = cyl(0.05, 0.09, 0.45, china, 0.5, 0.45, 0);
    spout.rotation.z = -0.8;
    return { object: group(ball(0.42, china, 0, 0.4, 0), spout, torus(0.18, 0.04, china, Math.PI * 1.2).translateX(-0.45).translateY(0.45), ball(0.1, std("#2a9d8f"), 0, 0.85, 0), cyl(0.2, 0.25, 0.05, std("#2a9d8f"), 0, 0.78, 0)) };
  },
  cookpot: () => {
    const lid = group(cyl(0.62, 0.62, 0.05, metal("#9aa5b1"), 0, 0, 0, 24), ball(0.08, std("#222"), 0, 0.06, 0));
    lid.position.y = 0.92;
    const steam = particles(20, "#e9ecef", 0.14);
    return {
      object: group(cyl(0.6, 0.55, 0.9, metal("#7d8b99"), 0, 0.45, 0, 24), box(0.3, 0.06, 0.1, std("#222"), 0.72, 0.75, 0), box(0.3, 0.06, 0.1, std("#222"), -0.72, 0.75, 0), lid, steam),
      update: ({ action, bt, t }) => {
        const k = action === "open" ? ease(bt / 1.2) : 0;
        lid.position.set(k * 0.25, 0.92 + k * 0.35, 0);
        lid.rotation.z = -k * 0.5;
        steam.visible = k > 0.3;
        if (steam.visible) setParticles(steam, (i) => { const q = (t * 0.5 + i / 20) % 1; return [Math.sin(i * 2) * 0.4, 1 + q * 1.4, Math.cos(i * 3) * 0.3]; });
      },
    };
  },
  mug: (o) => ({ object: group(cyl(0.35, 0.33, 0.8, std(String(o.color ?? "#e76f51")), 0, 0.4, 0, 24), torus(0.2, 0.05, std(String(o.color ?? "#e76f51")), Math.PI).rotateZ(-Math.PI / 2).translateY(0.42).translateX(0.0), mesh(new THREE.CircleGeometry(0.3, 20), std("#5a3d1e"), 0, 0.78, 0).rotateX(-Math.PI / 2)) }),
  rug: () => {
    const g = group(box(2.6, 0.03, 1.6, std("#9d4edd"), 0, 0.015, 0), box(2.2, 0.035, 1.2, std("#e0aaff"), 0, 0.02, 0), box(1.6, 0.04, 0.7, std("#7b2cbf"), 0, 0.025, 0));
    for (let i = 0; i < 10; i++) g.add(box(0.03, 0.02, 0.15, std("#f8f9fa"), -1.2 + i * 0.27, 0.01, 0.87));
    return { object: g };
  },
  sofa: () => {
    const fabric = std("#457b9d");
    return { object: group(box(2.4, 0.45, 0.9, fabric, 0, 0.35, 0), box(2.4, 0.7, 0.25, fabric, 0, 0.8, -0.35), box(0.25, 0.6, 0.9, fabric, -1.2, 0.55, 0), box(0.25, 0.6, 0.9, fabric, 1.2, 0.55, 0)) };
  },
  testtube: () => ({ object: group(cyl(0.15, 0.15, 1, std("#e9f5ff", { transparent: true, opacity: 0.5 }), 0, 0.9, 0), cyl(0.13, 0.13, 0.4, std("#8d6e4a"), 0, 0.6, 0), cyl(0.17, 0.17, 0.12, std("#c1121f"), 0, 1.45, 0), box(0.8, 0.3, 0.5, std("#adb5bd"), 0, 0.15, 0), box(0.25, 0.15, 0.01, std("#ffffff"), 0, 1, 0.16)) }),
  telescope: () => {
    const tube = cyl(0.12, 0.2, 1.6, std("#1d3557"), 0, 1.5, 0);
    tube.rotation.z = -0.9;
    const legs = [0, 2.1, 4.2].map((a) => { const l = cyl(0.03, 0.03, 1.3, std("#555"), Math.cos(a) * 0.3, 0.6, Math.sin(a) * 0.3); l.rotation.set(Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3); return l; });
    return { object: group(tube, ...legs) };
  },
  baby: () => {
    const cradle = group(mesh(new THREE.SphereGeometry(0.8, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), std("#f6e7c1", { side: THREE.DoubleSide })));
    cradle.position.y = 0.8;
    cradle.scale.set(1.3, 0.8, 0.8);
    const baby = group(ball(0.26, std("#f8d7c4"), 0.4, 0.95, 0), ball(0.32, std("#bde0fe"), -0.15, 0.85, 0));
    baby.children[1].scale.set(1.4, 0.8, 0.9);
    return { object: group(cradle, baby, cyl(0.04, 0.04, 0.9, std("#a47148"), -0.9, 0.45, 0), cyl(0.04, 0.04, 0.9, std("#a47148"), 0.9, 0.45, 0)), update: ({ t, action }) => { const k = action === "swing" ? Math.sin(t * 2) * 0.2 : 0; cradle.rotation.x = k; baby.rotation.x = k; } };
  },
  candle: () => {
    const flame = ball(0.1, std("#ffb703", { emissive: "#ff8800", emissiveIntensity: 1.2 }), 0, 1.25, 0);
    flame.scale.set(0.7, 1.6, 0.7);
    const smoke = particles(14, "#adb5bd", 0.1);
    const snuffer = cone(0.25, 0.4, metal("#8d99ae"), 0, 2.2, 0);
    snuffer.rotation.x = Math.PI;
    return { object: group(cyl(0.18, 0.2, 1, std("#fff8e7"), 0, 0.5, 0), cyl(0.01, 0.01, 0.15, std("#222"), 0, 1.07, 0), flame, smoke, snuffer, cyl(0.35, 0.35, 0.05, metal("#c9a227"), 0, 0.02, 0)), update: ({ action, bt, t }) => { const s = action === "snuff"; const k = s ? ease(bt / 1.2) : 0; snuffer.visible = s; snuffer.position.y = 2.2 - k * 0.9; flame.visible = !(s && k > 0.95); flame.scale.y = 1.6 + Math.sin(t * 9) * 0.15; smoke.visible = s && k > 0.95; if (smoke.visible) setParticles(smoke, (i) => [Math.sin(i + t) * 0.15, 1.3 + ((t * 0.4 + i / 14) % 1) * 1.4, Math.cos(i) * 0.1]); } };
  },
  extinguisher: () => {
    const foam = particles(36, "#f1faee", 0.1);
    return { object: group(cyl(0.25, 0.25, 1.2, std("#d62828"), 0, 0.6, 0), cone(0.12, 0.2, std("#222"), 0, 1.3, 0), box(0.4, 0.06, 0.08, std("#222"), 0.15, 1.35, 0), cyl(0.04, 0.04, 0.5, std("#222"), 0.3, 1.1, 0).rotateZ(-0.6), foam), update: ({ action, bt }) => { foam.visible = action === "spray"; if (foam.visible) setParticles(foam, (i) => { const k = (bt * 0.8 + i / 36) % 1; return [0.5 + k * 2, 1 - k * 0.8 + Math.sin(i * 3) * k * 0.3, Math.cos(i * 5) * k * 0.4]; }); } };
  },
  chest: () => {
    const lid = box(1.4, 0.3, 0.9, std("#8b5a2b"), 0, 0, 0.45);
    lid.geometry.translate(0, 0.15, -0.45);
    lid.position.set(0, 0.8, -0.45);
    const gold = group(...Array.from({ length: 8 }, (_, i) => ball(0.12, metal("#ffd166"), -0.5 + (i % 4) * 0.33, 0.82, -0.2 + Math.floor(i / 4) * 0.35)));
    return { object: group(box(1.4, 0.8, 0.9, std("#8b5a2b"), 0, 0.4, 0), box(1.45, 0.1, 0.95, metal("#c9a227"), 0, 0.75, 0), gold, lid), update: ({ action, bt }) => { lid.rotation.x = action === "open" ? -ease(bt / 1.2) * 1.8 : 0; gold.visible = action === "open"; } };
  },
  fog: () => {
    const fog = particles(80, "#eceff1", 0.6);
    (fog.material as THREE.PointsMaterial).opacity = 0.5;
    return { object: fog, update: ({ t }) => setParticles(fog, (i) => [((i * 37) % 60) / 10 - 3 + Math.sin(t * 0.3 + i) * 0.3, 0.3 + ((i * 13) % 20) / 10, ((i * 7) % 30) / 10 - 1.5]) };
  },
  heart: (o) => {
    const red = std("#c1121f", { emissive: o.alarm ? "#600000" : "#000000" });
    const g = group(ball(0.5, red, -0.28, 1.4, 0), ball(0.5, red, 0.28, 1.4, 0), cone(0.72, 1, red, 0, 0.8, 0, 24).rotateZ(Math.PI));
    const vessels = std("#e85d04");
    for (let i = 0; i < 3; i++) g.add(torus(0.6 + i * 0.05, 0.035, vessels, Math.PI * 1.2).rotateY(i * 0.6).translateY(1.25));
    return { object: g, update: ({ action, t }) => g.scale.setScalar(1 + (action === "pulse" || o.alarm ? Math.max(0, Math.sin(t * (o.alarm ? 12 : 6))) * 0.06 : 0)) };
  },
  volcano: () => {
    const ash = particles(60, "#6c757d", 0.2);
    return { object: group(cone(1.6, 1.8, std("#6b4f3a", { flatShading: true }), 0, 0.9, 0, 12), cyl(0.3, 0.3, 0.05, std("#f77f00", { emissive: "#f77f00" }), 0, 1.79, 0), ash), update: ({ action, t }) => { const e = action === "erupt"; setParticles(ash, (i) => { const k = (t * (e ? 0.4 : 0.15) + i / 60) % 1; return [Math.sin(i * 2.3) * k * (e ? 1.6 : 0.5), 1.8 + k * (e ? 2.6 : 1), Math.cos(i * 1.7) * k * (e ? 1.6 : 0.5)]; }); } };
  },
  mop: () => {
    const head = group(...Array.from({ length: 10 }, (_, i) => cyl(0.03, 0.03, 0.35, std("#f1faee"), Math.cos(i * 0.63) * 0.12, 0.17, Math.sin(i * 0.63) * 0.12)));
    const handle = cyl(0.03, 0.03, 1.8, std("#457b9d"), 0, 1.2, 0);
    const g = group(handle, head);
    return { object: group(g), update: ({ action, t }) => { g.rotation.z = action === "mop" ? Math.sin(t * 3) * 0.35 : 0.1; g.position.x = action === "mop" ? Math.sin(t * 3) * 0.3 : 0; } };
  },
  bucket: () => ({ object: group(lathe([[0.3, 0], [0.4, 0.6], [0.38, 0.6], [0.28, 0.02], [0, 0.02]], std("#4361ee", { side: THREE.DoubleSide })), mesh(new THREE.CircleGeometry(0.36, 20), std("#90e0ef"), 0, 0.5, 0).rotateX(-Math.PI / 2), torus(0.4, 0.015, metal("#999"), Math.PI).translateY(0.6)) }),
  vacuumcleaner: () => {
    const dust = particles(24, "#9c8b74", 0.06);
    const body = ball(0.35, std("#e63946"), 0.8, 0.35, 0);
    body.scale.set(1.3, 0.9, 0.9);
    const hose = cyl(0.04, 0.04, 1.3, std("#333"), 0.1, 0.8, 0);
    hose.rotation.z = 0.9;
    const head = box(0.6, 0.1, 0.25, std("#333"), -0.7, 0.05, 0);
    return { object: group(body, hose, head, cyl(0.03, 0.03, 0.9, metal("#aaa"), -0.55, 0.5, 0).rotateZ(-0.35), dust), update: ({ action, t }) => { dust.visible = action === "suck"; head.position.x = action === "suck" ? -0.7 + Math.sin(t * 3) * 0.3 : -0.7; if (dust.visible) setParticles(dust, (i) => { const k = (t * 0.8 + i / 24) % 1; return [-1.4 + k * (head.position.x + 1.4), 0.05 + Math.sin(i) * 0.05, Math.cos(i * 2) * (1 - k) * 0.4]; }); } };
  },
  basin: () => {
    const towel = box(0.7, 0.06, 0.5, std("#f4a261"), 0, 0.55, 0);
    return { object: group(lathe([[0.5, 0], [0.75, 0.45], [0.72, 0.46], [0.48, 0.03], [0, 0.03]], std("#e9ecef", { side: THREE.DoubleSide })), mesh(new THREE.CircleGeometry(0.68, 24), std("#48cae4", { transparent: true, opacity: 0.8 }), 0, 0.38, 0).rotateX(-Math.PI / 2), towel), update: ({ action, bt }) => { const k = action === "soak" ? ease(bt / 2.5) : 0; towel.position.y = 0.55 - k * 0.25; (towel.material as THREE.MeshStandardMaterial).color.set(k > 0.5 ? "#c9752b" : "#f4a261"); } };
  },
  bathtub: () => ({ object: group(box(2.2, 0.7, 1, std("#f8f9fa"), 0, 0.35, 0), box(2, 0.05, 0.8, std("#48cae4"), 0, 0.6, 0), ...[0, 1, 2, 3].map((i) => ball(0.12, std("#ffffff"), -0.6 + i * 0.4, 0.68, Math.sin(i) * 0.2)), cyl(0.04, 0.04, 0.5, metal("#ccc"), -1, 0.9, 0)) }),
  axe: () => {
    const g = group(cyl(0.05, 0.06, 1.6, std("#8b5a2b"), 0, 0, 0), box(0.5, 0.45, 0.06, metal("#adb5bd"), 0.22, 0.6, 0));
    g.position.set(0, 1, 0);
    return { object: group(g), update: ({ action, t }) => (g.rotation.z = action === "chop" ? -0.3 - Math.abs(Math.sin(t * 3)) * 1 : -0.2) };
  },
  barrel: () => {
    const wood = std("#a0612b");
    return { object: group(lathe([[0.45, 0], [0.55, 0.3], [0.58, 0.6], [0.55, 0.9], [0.45, 1.2], [0, 1.2]], wood), torus(0.5, 0.025, metal("#555")).rotateX(Math.PI / 2).translateZ(-0.15), torus(0.5, 0.025, metal("#555")).rotateX(Math.PI / 2).translateZ(-1.05), torus(0.58, 0.025, metal("#555")).rotateX(Math.PI / 2).translateZ(-0.6)) };
  },
  fan: () => {
    const blades = group(...[0, 1, 2].map((i) => { const b = box(0.7, 0.04, 0.25, std("#a8dadc"), 0.4, 0, 0); const arm = group(b); arm.rotation.y = (i * Math.PI * 2) / 3; return arm; }));
    blades.rotation.x = Math.PI / 2;
    blades.position.set(0, 1.6, 0.15);
    return { object: group(cyl(0.35, 0.4, 0.08, std("#333"), 0, 0.04, 0), cyl(0.04, 0.04, 1.5, metal("#888"), 0, 0.8, 0), ball(0.12, std("#333"), 0, 1.6, 0), blades), update: ({ action, t }) => (blades.rotation.y = t * (action === "spin" ? 12 : 3)) };
  },
  grass: (o) => {
    const g = group();
    const r = rng(5);
    for (let i = 0; i < 14; i++) { const b = cone(0.05, 0.6 + r() * 0.5, std(o.frost ? "#b7d3c4" : i === 0 ? "#2d6a4f" : "#52b788"), (r() - 0.5) * 0.8, 0.35, (r() - 0.5) * 0.8, 4); b.scale.z = 0.3; b.rotation.z = (r() - 0.5) * 0.4; g.add(b); }
    // frost: ice crystals glinting on the blades.
    if (o.frost) { const ice = particles(40, "#ffffff", 0.07); setParticles(ice, (i) => [((i * 37) % 80) / 100 - 0.4, 0.2 + ((i * 13) % 70) / 100, ((i * 29) % 80) / 100 - 0.4]); g.add(ice); }
    return { object: g, update: ({ t }) => g.children.forEach((c, i) => (c.rotation.x = Math.sin(t * 2 + i) * 0.08)) };
  },
  bolt: () => {
    const bolt = group(cyl(0.1, 0.1, 1.2, metal("#adb5bd"), 0, 0.6, 0), cyl(0.22, 0.22, 0.14, metal("#8d99ae"), 0, 1.25, 0, 6));
    for (let i = 0; i < 8; i++) bolt.add(torus(0.105, 0.015, metal("#ced4da")).rotateX(Math.PI / 2).translateZ(-0.15 - i * 0.1));
    const nut = cyl(0.2, 0.2, 0.15, metal("#6c757d"), 0, 0.4, 0, 6);
    return { object: group(bolt, nut), update: ({ action, bt }) => { const k = action === "tighten" ? ease(bt / 2.5) : 0; nut.position.y = 0.2 + k * 0.85; nut.rotation.y = k * 12; } };
  },
  gluebottle: () => {
    const drop = ball(0.06, std("#fff8dc"), 0.32, 1.3, 0);
    return { object: group(cyl(0.22, 0.25, 0.8, std("#f8f9fa"), 0, 0.4, 0), box(0.3, 0.3, 0.01, std("#ffb703"), 0, 0.45, 0.25), cone(0.1, 0.35, std("#f77f00"), 0, 0.97, 0), drop), update: ({ action, bt }) => { drop.visible = action === "tilt"; drop.position.y = 1.2 - ((bt * 0.8) % 1) * 1.1; } };
  },
  coffeegrinder: () => {
    const handle = group(cyl(0.025, 0.025, 0.5, metal("#555"), 0.25, 0, 0).rotateZ(Math.PI / 2), ball(0.06, std("#5a3d1e"), 0.5, 0.08, 0));
    handle.position.y = 1.35;
    const beans = Array.from({ length: 6 }, (_, i) => { const bean = ball(0.06, std("#4a2c1a"), Math.cos(i) * 0.15, 1.2, Math.sin(i) * 0.15); bean.scale.set(1, 0.7, 1.3); return bean; });
    const powder = particles(16, "#6f4e37", 0.05);
    return { object: group(box(0.7, 0.7, 0.7, std("#8b5a2b"), 0, 0.35, 0), cyl(0.3, 0.2, 0.4, metal("#c0c0c0"), 0, 0.9, 0), cyl(0.03, 0.03, 0.3, metal("#555"), 0, 1.2, 0), handle, ...beans, box(0.3, 0.15, 0.05, metal("#c9a227"), 0, 0.3, 0.36), powder), update: ({ action, t, bt }) => { const g = action === "grind"; handle.rotation.y = g ? t * 4 : 0; beans.forEach((b, i) => (b.visible = !g || bt < 1 + i * 0.4)); powder.visible = g; if (g) setParticles(powder, (i) => [Math.sin(i) * 0.12, 0.25 + ((t * 0.3 + i / 16) % 1) * 0.15, 0.4]); } };
  },
  windturbine: () => {
    const rotor = group(ball(0.12, std("#f8f9fa"), 0, 0, 0), ...[0, 1, 2].map((i) => { const blade = box(0.12, 1.4, 0.03, std("#f8f9fa"), 0, 0.7, 0); const arm = group(blade); arm.rotation.z = (i * Math.PI * 2) / 3; return arm; }));
    rotor.position.set(0, 3.2, 0.2);
    return { object: group(cyl(0.08, 0.15, 3.2, std("#e9ecef"), 0, 1.6, 0), box(0.4, 0.25, 0.25, std("#f8f9fa"), 0, 3.2, 0), rotor), update: ({ t, action }) => (rotor.rotation.z = -t * (action === "spin" ? 3 : 1)) };
  },
  spade: () => {
    const g = group(cyl(0.03, 0.03, 1.2, std("#8b5a2b"), 0, 1, 0), box(0.25, 0.05, 0.05, std("#8b5a2b"), 0, 1.6, 0), box(0.35, 0.45, 0.03, metal("#8d99ae"), 0, 0.2, 0));
    const soil = particles(12, "#7a5c3e", 0.1);
    return { object: group(g, soil), update: ({ action, bt, t }) => { const d = action === "dig"; const k = d ? (bt % 2) / 2 : 0; g.position.y = d ? -Math.max(0, Math.sin(k * Math.PI * 2)) * 0.2 : 0; g.rotation.z = d ? Math.max(0, Math.sin(k * Math.PI * 2 - 1)) * 0.6 : 0; soil.visible = d && k > 0.55; if (soil.visible) setParticles(soil, (i) => [0.3 + (k - 0.55) * 2 + Math.sin(i) * 0.1, 0.4 + Math.sin((k - 0.55) * 7) * 0.4 + Math.cos(i + t) * 0.05, Math.cos(i) * 0.1]); } };
  },
  mouldtray: () => {
    const g = group(box(1.6, 0.1, 1, metal("#c0c0c0"), 0, 0.05, 0));
    const fills = [-0.5, 0, 0.5].map((x) => { g.add(cyl(0.22, 0.18, 0.3, metal("#9aa5b1"), x, 0.2, 0, 6)); const f = cyl(0.2, 0.17, 0.25, std("#f4a261"), x, 0.2, 0, 6); f.scale.y = 0.01; g.add(f); return f; });
    const stream = cyl(0.03, 0.03, 1, std("#f4a261"), -0.5, 0.9, 0);
    g.add(stream, cyl(0.12, 0.15, 0.3, metal("#888"), -0.5, 1.5, 0).rotateZ(-0.7));
    return { object: g, update: ({ action, bt }) => { const p = action === "pour"; stream.visible = p; fills.forEach((f, i) => { const k = p ? ease(bt / 1.2 - i) : 0; f.scale.y = Math.max(0.01, k); if (p && k < 1 && k > 0) stream.position.x = -0.5 + i * 0.5; }); } };
  },
  wall: () => {
    const stone = std("#a8a29e", { flatShading: true });
    return { object: group(box(1.4, 2.4, 0.6, stone, -1.1, 1.2, 0), box(1.4, 2.4, 0.6, stone, 1.1, 1.2, 0), box(0.8, 0.9, 0.6, stone, 0, 0.45, 0), box(0.8, 0.9, 0.6, stone, 0, 1.95, 0), box(0.6, 0.6, 0.6, stone, -1.2, 2.7, 0), box(0.6, 0.6, 0.6, stone, 1.2, 2.7, 0), box(0.6, 0.6, 0.6, stone, 0, 2.7, 0), box(0.3, 0.6, 0.62, std("#1d1d1d"), 0, 1.2, 0)) };
  },
  computer: () => {
    const screen = box(1.8, 1.1, 0.05, std("#0b2d3a"), 0, 1.3, 0.03);
    const wire = mesh(new THREE.IcosahedronGeometry(0.35, 1), std("#7fffd4", { wireframe: true }), 0, 1.3, 0.3);
    const solid = mesh(new THREE.IcosahedronGeometry(0.35, 3), std("#f4a261", { flatShading: false }), 0, 1.3, 0.3);
    return { object: group(box(2, 1.3, 0.1, std("#333"), 0, 1.3, -0.03), screen, cyl(0.05, 0.05, 0.5, std("#333"), 0, 0.5, 0), box(0.8, 0.05, 0.4, std("#333"), 0, 0.25, 0), wire, solid), update: ({ action, bt, t }) => { const k = action === "render" ? ease((bt % 4) / 2) : 0; wire.visible = k < 0.5; solid.visible = !wire.visible; wire.rotation.y = solid.rotation.y = t * 0.6; solid.scale.setScalar(Math.max(0.01, k)); } };
  },
  stoneblock: (o) => {
    const face = textPlane(String(o.text ?? ""), 0.7, 0.3, "#c9c1b6", "#5a524a");
    at(face, 0, 0.4, 0.41);
    return { object: group(box(0.8, 0.8, 0.8, std("#c9c1b6", { flatShading: true }), 0, 0.4, 0), face) };
  },
  paddy: () => {
    const water = box(4, 0.06, 3, std("#7fb8d6", { roughness: 0.15, metalness: 0.2 }), 0, 0.03, 0);
    const g = group(water, box(4.2, 0.15, 0.15, std("#8d6e4a"), 0, 0.07, 1.55), box(4.2, 0.15, 0.15, std("#8d6e4a"), 0, 0.07, -1.55));
    for (let r = 0; r < 6; r++) for (let c = 0; c < 10; c++) { const s = cone(0.05, 0.35, std("#7cb342"), -1.8 + c * 0.4, 0.2, -1.2 + r * 0.48, 4); g.add(s); }
    return { object: g, update: ({ t }) => g.children.forEach((c, i) => i > 2 && (c.rotation.z = Math.sin(t * 1.5 + i * 0.3) * 0.08)) };
  },
  apple: (o) => {
    const rotten = Boolean(o.rotten);
    const fruit = ball(0.45, std(rotten ? "#7a5c3e" : "#d62828", { roughness: rotten ? 1 : 0.35 }), 0, 0.45, 0);
    const g = group(fruit, cyl(0.025, 0.025, 0.2, std("#5a3d1e"), 0, 0.95, 0), box(0.18, 0.02, 0.1, std("#52b788"), 0.1, 0.95, 0));
    if (rotten) { fruit.scale.y = 0.8; for (let i = 0; i < 5; i++) g.add(ball(0.1, std("#3d2b1f"), Math.cos(i * 1.3) * 0.38, 0.35 + Math.sin(i) * 0.1, Math.sin(i * 1.3) * 0.38)); }
    const flies = particles(6, "#222", 0.06);
    if (rotten) g.add(flies);
    return { object: g, update: ({ t }) => rotten && setParticles(flies, (i) => [Math.cos(t * 3 + i) * 0.6, 1 + Math.sin(t * 4 + i * 2) * 0.2, Math.sin(t * 3 + i) * 0.6]) };
  },
  needle: () => {
    const clothA = box(1.2, 0.03, 1.2, std("#e76f51"), -0.62, 0.02, 0), clothB = box(1.2, 0.03, 1.2, std("#2a9d8f"), 0.62, 0.02, 0);
    const needle = group(cyl(0.035, 0.015, 0.9, metal("#e9ecef"), 0, 0, 0), torus(0.04, 0.012, metal("#e9ecef")).translateY(0.42));
    needle.rotation.z = 0.6;
    const stitches = Array.from({ length: 8 }, (_, i) => box(0.08, 0.04, 0.1, std("#ffd166"), 0, 0.05, -0.5 + i * 0.14));
    return { object: group(clothA, clothB, needle, ...stitches), update: ({ action, bt, t }) => { const s = action === "sew"; const n = s ? Math.min(8, Math.floor(bt / 0.4)) : 8; stitches.forEach((st, i) => (st.visible = i < n)); needle.position.set(0, 0.3 + (s ? Math.sin(t * 8) * 0.2 : 0), -0.5 + (s ? (n / 8) * 1.1 : 1.1)); } };
  },
  palace: () => {
    const red = std("#9d0208"), roof = std("#e9c46a", { flatShading: true });
    const g = group(box(4, 0.4, 2.4, std("#e9ecef"), 0, 0.2, 0), box(3.2, 1.2, 1.6, red, 0, 1, 0));
    for (let i = 0; i < 6; i++) g.add(cyl(0.08, 0.08, 1.2, red, -1.4 + i * 0.56, 1, 0.9));
    g.add(mesh(new THREE.ConeGeometry(2.6, 0.8, 4), roof, 0, 2, 0).rotateY(Math.PI / 4), box(1.6, 0.5, 0.9, red, 0, 2.6, 0), mesh(new THREE.ConeGeometry(1.4, 0.6, 4), roof, 0, 3.1, 0).rotateY(Math.PI / 4));
    g.children.slice(-3).forEach((c) => (c.scale.z = 0.7));
    return { object: g };
  },
  ghost: () => {
    const sheet = lathe([[0.45, 0], [0.42, 0.5], [0.35, 0.9], [0.2, 1.1], [0, 1.15]], std("#f8f9fa", { transparent: true, opacity: 0.75, side: THREE.DoubleSide }));
    return { object: group(sheet, ball(0.06, std("#222"), -0.12, 0.85, 0.32), ball(0.06, std("#222"), 0.12, 0.85, 0.32)), update: ({ t }) => (sheet.parent!.position.y = Math.sin(t * 2) * 0.15) };
  },
  oilpump: () => {
    const beam = group(box(2, 0.15, 0.2, std("#212529"), 0, 0, 0), box(0.25, 0.6, 0.3, std("#ffb703"), 1, -0.2, 0));
    beam.position.y = 1.7;
    return { object: group(box(2.4, 0.15, 1, std("#6c757d"), 0, 0.08, 0), box(0.15, 1.6, 0.15, std("#212529"), 0, 0.85, 0.2), box(0.15, 1.6, 0.15, std("#212529"), 0, 0.85, -0.2), beam, cyl(0.04, 0.04, 1.2, metal("#999"), 1.1, 0.7, 0), box(0.5, 0.4, 0.5, std("#495057"), -0.9, 0.35, 0)), update: ({ action, t }) => (beam.rotation.z = Math.sin(t * (action === "pump" ? 2.5 : 1)) * 0.25) };
  },
  tooth: (o) => {
    const enamel = std("#fbfbf7");
    const g = group(ball(0.5, enamel, 0, 1.1, 0), cone(0.18, 0.8, enamel, -0.22, 0.45, 0).rotateZ(Math.PI), cone(0.18, 0.8, enamel, 0.22, 0.45, 0).rotateZ(Math.PI));
    g.children[0].scale.set(1, 0.8, 0.9);
    if (o.decay) g.add(ball(0.14, std("#3d2b1f"), 0.15, 1.42, 0.2), ball(0.1, std("#5c4033"), -0.2, 1.3, 0.35));
    return { object: g };
  },
  reeds: () => {
    const g = group();
    const r = rng(9);
    for (let i = 0; i < 12; i++) { const x = (r() - 0.5) * 1.2, z = (r() - 0.5) * 1.2, h = 1.2 + r() * 0.8; g.add(cyl(0.02, 0.02, h, std("#6b8f4e"), x, h / 2, z), cyl(0.06, 0.05, 0.3, std("#7a5432"), x, h + 0.1, z)); }
    return { object: g, update: ({ t }) => (g.rotation.z = Math.sin(t) * 0.03) };
  },
  mountain: () => {
    const rock = std("#7d8a6a", { flatShading: true });
    const g = group(cone(1.6, 2.6, rock, -1, 1.3, 0, 6), cone(1.4, 2.2, rock, 0.6, 1.1, -0.3, 6), cone(1.2, 1.8, rock, 1.8, 0.9, 0.2, 6), cone(0.5, 0.6, std("#f8f9fa"), -1, 2.35, 0, 6));
    const ridge = std("#ffd166", { emissive: "#ffd166", emissiveIntensity: 0.5 });
    const pts = [[-2.4, 0.6], [-1, 2.6], [0.6, 2.2], [1.8, 1.8], [2.9, 0.4]];
    for (let i = 0; i < pts.length - 1; i++) { const [x1, y1] = pts[i], [x2, y2] = pts[i + 1]; const len = Math.hypot(x2 - x1, y2 - y1); const c = cyl(0.03, 0.03, len, ridge, (x1 + x2) / 2, (y1 + y2) / 2, 0.05); c.rotation.z = Math.atan2(x1 - x2, y2 - y1); g.add(c); }
    return { object: g };
  },
  temple: () => {
    const stone = std("#ede0d4");
    const g = group(box(3, 0.3, 2, stone, 0, 0.15, 0), box(2.8, 0.2, 1.8, stone, 0, 0.4, 0));
    for (let i = 0; i < 5; i++) g.add(cyl(0.12, 0.14, 1.6, stone, -1.1 + i * 0.55, 1.3, 0.7), cyl(0.12, 0.14, 1.6, stone, -1.1 + i * 0.55, 1.3, -0.7));
    const tri = new THREE.Shape([new THREE.Vector2(-1.6, 0), new THREE.Vector2(1.6, 0), new THREE.Vector2(0, 0.7)]);
    const pediment = mesh(new THREE.ExtrudeGeometry(tri, { depth: 1.9, bevelEnabled: false }), stone, 0, 2.32, -0.95);
    g.add(box(3, 0.25, 2, stone, 0, 2.2, 0), pediment);
    return { object: g };
  },
  tulipbulb: () => {
    const bulb = ball(0.3, std("#c8a27a"), 0, 0.3, 0);
    bulb.scale.set(1, 1.2, 1);
    const stem = cyl(0.03, 0.03, 0.9, std("#52b788"), 0, 1, 0);
    const flower = cone(0.2, 0.35, std("#e63946"), 0, 1.5, 0, 6);
    flower.rotation.x = Math.PI;
    return { object: group(bulb, cone(0.06, 0.2, std("#c8a27a"), 0, 0.68, 0), stem, flower, ...[0, 1, 2].map((i) => cyl(0.01, 0.01, 0.3, std("#e9d8a6"), Math.cos(i * 2) * 0.1, 0.02, Math.sin(i * 2) * 0.1))), update: ({ action, bt }) => { const k = action === "grow" ? ease(bt / 2) : 0.0; stem.scale.y = Math.max(0.01, k); stem.position.y = 0.68 + 0.45 * k; flower.visible = k > 0.95; } };
  },
  coil: (o) => {
    const color = String(o.color ?? "#d4a373");
    const curve = new THREE.CatmullRomCurve3(Array.from({ length: 80 }, (_, i) => new THREE.Vector3(Math.cos(i * 0.5) * 0.5, 0.2 + i * 0.018, Math.sin(i * 0.5) * 0.5)));
    const spring = mesh(new THREE.TubeGeometry(curve, 240, 0.05, 8), metal(color));
    if (o.color) (spring.material as THREE.MeshStandardMaterial).metalness = 0.2;
    return { object: group(spring), update: ({ action, t }) => (spring.scale.y = action === "coil" ? 0.6 + Math.abs(Math.sin(t * 1.5)) * 0.6 : 1) };
  },
  utilitypole: () => {
    const g = group(cyl(0.1, 0.13, 4, std("#7a5432"), 0, 2, 0), box(1.6, 0.1, 0.1, std("#7a5432"), 0, 3.6, 0));
    for (const x of [-0.7, 0, 0.7]) g.add(cyl(0.05, 0.05, 0.15, std("#dee2e6"), x, 3.72, 0), cyl(0.01, 0.01, 4, std("#222"), x, 3.76, 0).rotateX(Math.PI / 2));
    return { object: g };
  },
  net: () => {
    const mesh_ = mesh(new THREE.PlaneGeometry(3.6, 0.8, 18, 4), std("#f8f9fa", { wireframe: true }), 0, 1.15, 0);
    mesh_.rotation.y = Math.PI / 2;
    return { object: group(mesh_, cyl(0.03, 0.03, 1.6, metal("#999"), 0, 0.8, 1.8), cyl(0.03, 0.03, 1.6, metal("#999"), 0, 0.8, -1.8), box(0.02, 0.05, 3.6, std("#ffffff"), 0, 1.55, 0)) };
  },
  shuttlecock: () => {
    const g = group(ball(0.08, std("#ffffff"), 0, 0, 0), mesh(new THREE.ConeGeometry(0.16, 0.3, 12, 1, true), std("#ffffff", { side: THREE.DoubleSide }), 0, 0.18, 0));
    g.children[1].rotation.x = Math.PI;
    const holder = group(g);
    return { object: holder, update: ({ action, t }) => { if (action === "volley") { const k = Math.sin(t * 1.6); g.position.set(k * 1.8, 0.4 - k * k * 0.4, 0); g.rotation.z = (Math.cos(t * 1.6) > 0 ? 1 : -1) * Math.PI / 2; } else { g.position.set(0, 0, 0); g.rotation.z = 0; } } };
  },
  racket: () => {
    const head = torus(0.25, 0.02, std("#1d3557"));
    head.scale.y = 1.3;
    head.position.y = 0.75;
    const strings = mesh(new THREE.CircleGeometry(0.24, 16), std("#f8f9fa", { wireframe: true }), 0, 0.75, 0);
    strings.scale.y = 1.3;
    return { object: group(head, strings, cyl(0.02, 0.02, 0.5, std("#1d3557"), 0, 0.25, 0), cyl(0.04, 0.04, 0.2, std("#e63946"), 0, 0.05, 0)) };
  },
  towel: () => {
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(-1, 1, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 1, 0)]);
    const towel = mesh(new THREE.TubeGeometry(curve, 30, 0.18, 6), std("#90e0ef", { flatShading: true }));
    const drops = particles(14, "#48cae4", 0.08);
    // spiral stripe: makes the wringing visible as the coil tightens.
    const helix = (turns: number) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 60 }, (_, i) => { const k = i / 59, a = k * turns * Math.PI * 2; return new THREE.Vector3(-1 + k * 2, 1 + Math.cos(a) * 0.19, Math.sin(a) * 0.19); })), 120, 0.03, 6);
    const stripe = mesh(helix(2), std("#0077b6"));
    const hands = [-1.1, 1.1].map((x) => ball(0.2, std("#f1c27d"), x, 1, 0));
    return { object: group(towel, stripe, ...hands, drops), update: ({ action, t, bt }) => { const w = action === "wring"; const turns = w ? 2 + Math.min(5, bt * 1.5) : 2; if (Math.abs(((stripe.userData.turns as number) ?? 0) - turns) > 0.2) { stripe.geometry.dispose(); stripe.geometry = helix(turns); stripe.userData.turns = turns; } towel.scale.y = towel.scale.z = w ? 1 - Math.min(0.3, bt * 0.08) : 1; hands[0].rotation.x = w ? -bt * 3 : 0; hands[1].rotation.x = w ? bt * 3 : 0; drops.visible = w; if (w) setParticles(drops, (i) => [(i / 14) * 1.6 - 0.8, 0.9 - ((t * 0.8 + i / 14) % 1) * 0.9, 0]); } };
  },
  sickle: () => ({ object: group(torus(0.4, 0.04, metal("#adb5bd"), Math.PI * 1.1).translateY(1).rotateZ(0.3), cyl(0.04, 0.05, 0.6, std("#8b5a2b"), 0.35, 0.5, 0).rotateZ(0.3)) }),
  generator: () => {
    const lamp = ball(0.08, std("#52b788", { emissive: "#52b788", emissiveIntensity: 1 }), 0.5, 1.05, 0.46);
    return { object: group(box(1.4, 0.9, 0.9, std("#ffb703"), 0, 0.55, 0), box(1.5, 0.1, 1, std("#333"), 0, 0.05, 0), box(0.8, 0.5, 0.05, std("#333"), -0.2, 0.6, 0.46), lamp, cyl(0.06, 0.06, 0.4, metal("#888"), 0.5, 1.2, -0.2)), update: ({ action, t }) => ((lamp.material as THREE.MeshStandardMaterial).emissiveIntensity = action === "pulse" ? 0.5 + Math.abs(Math.sin(t * 4)) : 0.6) };
  },
  jail: () => {
    const g = group(box(2.4, 0.15, 1.6, std("#6c757d"), 0, 0.08, 0), box(2.4, 2, 0.1, std("#adb5bd"), 0, 1, -0.8), box(0.1, 2, 1.6, std("#adb5bd"), -1.2, 1, 0), box(0.1, 2, 1.6, std("#adb5bd"), 1.2, 1, 0), box(2.4, 0.1, 1.6, std("#868e96"), 0, 2.05, 0));
    for (let i = 0; i < 9; i++) g.add(cyl(0.035, 0.035, 1.95, metal("#343a40"), -1.05 + i * 0.26, 1, 0.78));
    g.add(box(0.8, 0.2, 0.5, std("#8d6e4a"), -0.6, 0.3, -0.4));
    return { object: g };
  },
  belt: () => {
    const strap = std("#5a3d1e");
    const left = box(1.4, 0.2, 0.04, strap, -0.95, 1, 0), right = box(1.4, 0.2, 0.04, strap, 0.95, 1, 0);
    const buckle = group(box(0.34, 0.3, 0.05, metal("#d4a72c"), 0, 0, 0), box(0.24, 0.2, 0.06, std("#5a3d1e"), 0, 0, 0), box(0.03, 0.22, 0.07, metal("#d4a72c"), -0.02, 0, 0.01));
    buckle.position.set(-0.2, 1, 0);
    return { object: group(left, right, buckle), update: ({ action, bt }) => { const k = action === "fasten" ? ease(bt / 1.5) : 1; right.position.x = 0.95 + (1 - k) * 0.8; } };
  },
  gown: (o) => {
    const color = String(o.color ?? "#9d0208");
    return { object: group(lathe([[0.7, 0], [0.55, 0.5], [0.3, 1.1], [0.22, 1.4], [0.25, 1.6], [0.2, 1.75], [0, 1.75]], std(color, { side: THREE.DoubleSide })), cyl(0.02, 0.02, 0.3, metal("#999"), 0, 1.9, 0), torus(0.12, 0.015, metal("#999"), Math.PI).translateY(2.05)) };
  },
  pants: (o) => {
    const color = String(o.color ?? "#264653");
    const legLen = o.short ? 0.35 : 1.2;
    return { object: group(box(0.8, 0.3, 0.4, std(color), 0, legLen + 0.15, 0), box(0.36, legLen, 0.36, std(color), -0.2, legLen / 2, 0), box(0.36, legLen, 0.36, std(color), 0.2, legLen / 2, 0), box(0.82, 0.06, 0.42, std("#5a3d1e"), 0, legLen + 0.28, 0)) };
  },
  rag: () => {
    const geometry = new THREE.PlaneGeometry(0.9, 0.7, 8, 6);
    const pos = geometry.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin(i * 1.7) * 0.05);
    const cloth = mesh(geometry, std("#adb5bd", { side: THREE.DoubleSide, flatShading: true }), 0, 0.06, 0);
    cloth.rotation.x = -Math.PI / 2;
    return { object: group(cloth, box(1.6, 0.05, 1, std("#c89b65"), 0, 0.02, 0)) };
  },
  ribbon: () => {
    const left = box(1.2, 0.2, 0.02, std("#e63946"), -0.65, 1.2, 0), right = box(1.2, 0.2, 0.02, std("#e63946"), 0.65, 1.2, 0);
    const scissors = group(box(0.5, 0.06, 0.03, metal("#ccc"), 0.2, 0.05, 0), box(0.5, 0.06, 0.03, metal("#ccc"), 0.2, -0.05, 0), torus(0.08, 0.02, std("#ffb703")).translateX(-0.12).translateY(0.08), torus(0.08, 0.02, std("#ffb703")).translateX(-0.12).translateY(-0.08));
    scissors.position.set(-0.4, 1.2, 0.2);
    return { object: group(cyl(0.05, 0.05, 1.3, metal("#d4a72c"), -1.3, 0.65, 0), cyl(0.05, 0.05, 1.3, metal("#d4a72c"), 1.3, 0.65, 0), left, right, scissors, torus(0.12, 0.04, std("#e63946")).translateY(1.2)), update: ({ action, bt }) => { const c = action === "cut" && bt > 1; scissors.rotation.z = action === "cut" ? Math.sin(bt * 8) * 0.15 : 0; left.rotation.z = c ? -ease(bt - 1) * 1.2 : 0; right.rotation.z = c ? ease(bt - 1) * 1.2 : 0; left.position.x = c ? -0.65 - ease(bt - 1) * 0.2 : -0.65; right.position.x = c ? 0.65 + ease(bt - 1) * 0.2 : 0.65; } };
  },
  shirt: (o) => {
    const color = String(o.color ?? "#4895ef");
    const cloth = std(color);
    const g = group(box(0.9, 1, 0.3, cloth, 0, 1, 0), box(0.3, 0.12, 0.31, std("#f8f9fa"), 0, 1.5, 0));
    if (!o.sleeveless) for (const side of [-1, 1]) { const sl = box(0.25, 0.8, 0.25, cloth, side * 0.6, 1.1, 0); sl.rotation.z = side * 0.35; g.add(sl); }
    if (o.stripes) for (let i = 0; i < 5; i++) g.add(box(0.91, 0.06, 0.31, std("#f8f9fa"), 0, 0.65 + i * 0.18, 0));
    if (o.stain) { const s = mesh(new THREE.CircleGeometry(0.14, 12), std("#6f4e37"), 0.15, 0.9, 0.16); s.scale.set(1.2, 0.8, 1); g.add(s); }
    return { object: g };
  },
  stocking: () => {
    const g = group(box(2.4, 1.6, 0.6, std("#a4161a"), 0, 0.8, 0), box(1.2, 0.9, 0.62, std("#212529"), 0, 0.55, 0), box(2.7, 0.15, 0.8, std("#f8f9fa"), 0, 1.65, 0.05));
    const flame = ball(0.2, std("#ffb703", { emissive: "#f77f00", emissiveIntensity: 1 }), 0, 0.3, 0.1);
    g.add(flame);
    for (const x of [-0.8, 0.8]) { const sock = group(box(0.3, 0.6, 0.12, std(x < 0 ? "#d62828" : "#2a9d8f"), 0, -0.3, 0), box(0.45, 0.22, 0.12, std(x < 0 ? "#d62828" : "#2a9d8f"), 0.08, -0.6, 0), box(0.32, 0.12, 0.13, std("#f8f9fa"), 0, 0, 0)); sock.position.set(x, 1.55, 0.45); g.add(sock); }
    return { object: g, update: ({ t }) => flame.scale.set(1, 1.2 + Math.sin(t * 8) * 0.2, 1) };
  },
  balloon: () => {
    const rubber = ball(0.5, std("#ff006e", { roughness: 0.25 }), 0, 1.6, 0);
    rubber.scale.set(1, 1.2, 1);
    const shards = particles(24, "#ff006e", 0.1);
    const ring = torus(0.4, 0.02, std("#ffd166", { emissive: "#ffd166" }));
    ring.position.y = 1.6;
    return { object: group(rubber, cyl(0.005, 0.005, 1, std("#555"), 0, 0.6, 0), shards, ring), update: ({ action, bt }) => { const pop = action === "burst" && bt > 0.8; rubber.visible = !pop; shards.visible = pop; ring.visible = pop && bt < 1.4; ring.scale.setScalar(1 + (bt - 0.8) * 4); if (pop) setParticles(shards, (i) => { const a = i * 0.8, k = Math.min(1, (bt - 0.8) * 2); return [Math.cos(a) * k * 1.2, 1.6 + Math.sin(i * 1.3) * k - k * k * 0.5, Math.sin(a) * k * 1.2]; }); } };
  },
  cloud: (o) => {
    const grey = std(o.storm ? "#495057" : "#f8f9fa", { flatShading: true });
    const g = group(ball(0.7, grey, 0, 0, 0), ball(0.55, grey, -0.7, -0.1, 0), ball(0.55, grey, 0.7, -0.1, 0), ball(0.5, grey, 0.3, 0.4, 0));
    const bolt = group(box(0.1, 0.6, 0.05, std("#ffd166", { emissive: "#ffd166", emissiveIntensity: 1 }), 0, -0.9, 0), box(0.1, 0.6, 0.05, std("#ffd166", { emissive: "#ffd166", emissiveIntensity: 1 }), 0.15, -1.4, 0));
    bolt.children[0].rotation.z = 0.4;
    if (o.storm) g.add(bolt);
    const rain = particles(30, "#90e0ef", 0.06);
    if (o.storm) g.add(rain);
    return { object: g, update: ({ t }) => { bolt.visible = Math.sin(t * 3) > 0.8; if (o.storm) setParticles(rain, (i) => [((i * 37) % 160) / 100 - 0.8, -0.5 - ((t + i / 30) % 1) * 2, ((i * 13) % 60) / 100 - 0.3]); } };
  },
  solar: () => {
    const sun = ball(0.6, std("#ffb703", { emissive: "#ff9e00", emissiveIntensity: 1 }), 0, 1.5, 0);
    const planets = [["#adb5bd", 1.2, 0.12], ["#e9c46a", 1.8, 0.18], ["#4ea8de", 2.5, 0.2], ["#e76f51", 3.2, 0.15]].map(([c, r, s]) => ({ m: ball(Number(s), std(String(c)), 0, 1.5, 0), r: Number(r) }));
    const rings = planets.map(({ r }) => torus(r, 0.008, std("#5c677d")).rotateX(Math.PI / 2).translateZ(-1.5));
    const stars = particles(80, "#ffffff", 0.05);
    setParticles(stars, (i) => [((i * 97) % 140) / 10 - 7, ((i * 31) % 50) / 10 + 0.5, ((i * 57) % 100) / 10 - 8]);
    return { object: group(sun, ...planets.map((p) => p.m), ...rings, stars), update: ({ t }) => planets.forEach((p, i) => { const a = t * (0.8 - i * 0.15) + i; p.m.position.set(Math.cos(a) * p.r, 1.5, Math.sin(a) * p.r); }) };
  },
  puddle: () => {
    const water = mesh(new THREE.CircleGeometry(0.9, 24), std("#a2d2ff", { roughness: 0.05, metalness: 0.3 }), 0.4, 0.02, 0.3);
    water.rotation.x = -Math.PI / 2;
    water.scale.set(1.4, 1, 1);
    return { object: group(water) };
  },
  hedge: () => {
    const leaves = std("#2d6a4f", { flatShading: true });
    const g = group(box(3.6, 1.1, 0.7, leaves, 0, 0.55, 0));
    const r = rng(3);
    for (let i = 0; i < 14; i++) g.add(ball(0.25, std("#40916c", { flatShading: true }), -1.7 + r() * 3.4, 0.4 + r() * 0.8, 0.3));
    return { object: g };
  },
  plane: () => {
    const white = std("#f1f3f5");
    const body = cyl(0.25, 0.18, 2.4, white, 0, 0, 0);
    body.rotation.z = Math.PI / 2;
    return { object: group(body, box(0.6, 0.05, 2.6, white, 0.1, 0, 0), box(0.3, 0.5, 0.05, white, -1.1, 0.3, 0), box(0.3, 0.05, 0.9, white, -1.1, 0.05, 0)) };
  },
  clock: () => {
    const face = mesh(new THREE.CircleGeometry(0.6, 32), std("#f8f9fa"), 0, 0.8, 0.06);
    const hour = box(0.05, 0.3, 0.02, std("#222"), 0, 0, 0), minute = box(0.035, 0.45, 0.02, std("#222"), 0, 0, 0);
    hour.geometry.translate(0, 0.15, 0); minute.geometry.translate(0, 0.22, 0);
    const hands = group(hour, minute); hands.position.set(0, 0.8, 0.09);
    const g = group(cyl(0.65, 0.65, 0.1, std("#e63946"), 0, 0.8, 0).rotateX(Math.PI / 2), face, hands);
    for (let i = 0; i < 12; i++) g.add(box(0.03, 0.08, 0.02, std("#222"), Math.sin(i * Math.PI / 6) * 0.5, 0.8 + Math.cos(i * Math.PI / 6) * 0.5, 0.08));
    return { object: g, update: ({ t }) => { minute.rotation.z = -t * 1.5; hour.rotation.z = -t * 0.125 - 0.5; } };
  },
  trophy: () => {
    const gold = metal("#d4a72c");
    return { object: group(box(0.6, 0.15, 0.6, std("#5a3d1e"), 0, 0.08, 0), cyl(0.06, 0.06, 0.5, gold, 0, 0.4, 0), lathe([[0.08, 0], [0.35, 0.3], [0.4, 0.6], [0.38, 0.62]], std("#d4a72c", { metalness: 0.8, roughness: 0.25, side: THREE.DoubleSide })).translateY(0.65), torus(0.15, 0.03, gold).translateX(0.42).translateY(1), torus(0.15, 0.03, gold).translateX(-0.42).translateY(1)) };
  },
  radar: () => {
    const dish = mesh(new THREE.SphereGeometry(0.9, 24, 12, 0, Math.PI * 2, 0, Math.PI / 3.5), std("#e9ecef", { side: THREE.DoubleSide }), 0, 0, 0);
    dish.rotation.x = -Math.PI / 2.6;
    const head = group(dish, cyl(0.03, 0.03, 0.7, metal("#888"), 0, 0.2, 0.35).rotateX(0.9));
    head.position.y = 1.8;
    const ring = torus(1, 0.03, std("#80ffdb", { emissive: "#80ffdb", emissiveIntensity: 1, transparent: true, opacity: 0.8 }));
    ring.position.y = 2;
    return { object: group(box(1.2, 0.3, 1.2, std("#6c757d"), 0, 0.15, 0), cyl(0.15, 0.2, 1.5, std("#adb5bd"), 0, 1, 0), head, ring), update: ({ action, t }) => { head.rotation.y = t * (action === "sweep" ? 1.2 : 0.4); const k = (t * 0.6) % 1; ring.visible = action === "sweep"; ring.scale.setScalar(1 + k * 3); (ring.material as THREE.MeshStandardMaterial).opacity = 0.8 * (1 - k); } };
  },
  tombstone: () => {
    const stone = std("#8d99ae", { flatShading: true });
    const top = cyl(0.5, 0.5, 0.25, stone, 0, 1.2, 0).rotateX(Math.PI / 2);
    const mound = ball(0.9, std("#6b5d43"), 0, -0.4, 1.1);
    mound.scale.set(0.8, 0.6, 1.4);
    return { object: group(box(1, 1.2, 0.25, stone, 0, 0.6, 0), top, mound, box(1.2, 0.15, 0.4, stone, 0, 0.07, 0)) };
  },
  stake: () => {
    const wood = std("#a47148", { flatShading: true });
    const post = group(cyl(0.12, 0.12, 1.4, wood, 0, 0.7, 0), cone(0.12, 0.35, wood, 0, -0.17, 0).rotateZ(Math.PI));
    const holder = group(post);
    return { object: holder, update: ({ action, bt }) => (post.position.y = action === "drive" ? 0.6 * (1 - ease(bt / 1.5)) - 0.15 * ease(bt / 1.5) : 0) };
  },
  paperstack: () => {
    const sheets = Array.from({ length: 30 }, (_, i) => { const p = box(0.9, 0.05, 0.65, std(i % 5 === 0 ? "#fff3b0" : "#f8f9fa"), Math.sin(i * 2.1) * 0.06, 0.03 + i * 0.06, Math.cos(i * 1.3) * 0.05); p.rotation.y = Math.sin(i) * 0.15; return p; });
    return { object: group(...sheets), update: ({ action, bt }) => { const n = action === "grow" ? Math.min(30, 6 + Math.floor(bt * 8)) : 30; sheets.forEach((p, i) => (p.visible = i < n)); } };
  },
  dimmer: () => {
    const knob = cyl(0.18, 0.18, 0.12, std("#adb5bd"), 0, 0, 0.1);
    knob.rotation.x = Math.PI / 2;
    const mark = box(0.03, 0.12, 0.02, std("#e63946"), 0, 0.1, 0.17);
    const dial = group(knob, mark);
    return { object: group(box(0.5, 0.7, 0.06, std("#f8f9fa"), 0, 0, 0), dial), update: ({ action, bt }) => (dial.rotation.z = action === "turn" ? Math.min(2, bt) : 0) };
  },
  rack: () => {
    const steel = metal("#868e96");
    const g = group();
    for (const x of [-1, 1]) for (const z of [-0.35, 0.35]) g.add(cyl(0.04, 0.04, 2, steel, x, 1, z));
    const colors = ["#e76f51", "#2a9d8f", "#e9c46a", "#264653"];
    for (let s = 0; s < 4; s++) { g.add(box(2.1, 0.05, 0.8, steel, 0, 0.2 + s * 0.55, 0)); for (let b = 0; b < 3; b++) g.add(box(0.5, 0.3, 0.5, std(colors[(s + b) % 4]), -0.6 + b * 0.6, 0.38 + s * 0.55, 0)); }
    return { object: g };
  },
  masks: () => {
    const make = (color: string, happy: boolean) => {
      const face = ball(0.45, std(color, { side: THREE.DoubleSide }), 0, 0, 0);
      face.scale.set(0.8, 1, 0.35);
      const eyes = [-0.15, 0.15].map((x) => ball(0.07, std("#111"), x, 0.12, 0.14));
      const mouth = torus(0.15, 0.025, std("#111"), Math.PI);
      mouth.position.set(0, happy ? -0.08 : -0.2, 0.15);
      if (happy) mouth.rotation.z = Math.PI;
      return group(face, ...eyes, mouth);
    };
    const sad = make("#4ea8de", false), happy = make("#ffd166", true);
    sad.position.set(-0.4, 0, 0); sad.rotation.z = 0.2;
    happy.position.set(0.4, 0.1, -0.1); happy.rotation.z = -0.2;
    return { object: group(sad, happy) };
  },
};
