// Procedural low-poly models built from Three.js primitives. No external model or texture files.
import * as THREE from "three";

import { ball, box, cone, count, cyl, ease, group, mesh, metal, particles, rng, setParticles, std, type Builder, type Model, type Options } from "./prims.ts";
import { moreBuilders } from "./models-more.ts";

export type { Model, ModelState } from "./prims.ts";

function person(options: Options): Model {
  const color = String(options.color ?? "#3f6fb0");
  const body = cyl(0.22, 0.28, 0.9, std(color), 0, 0.85, 0);
  const head = ball(0.2, std("#f1c9a5"), 0, 1.5, 0);
  const legL = cyl(0.08, 0.08, 0.45, std("#333"), -0.1, 0.22, 0);
  const legR = cyl(0.08, 0.08, 0.45, std("#333"), 0.1, 0.22, 0);
  const armL = cyl(0.06, 0.06, 0.6, std(color), -0.32, 0.95, 0);
  const armR = cyl(0.06, 0.06, 0.6, std(color), 0.32, 0.95, 0);
  armL.geometry.translate(0, -0.25, 0); armR.geometry.translate(0, -0.25, 0);
  armL.position.y = armR.position.y = 1.2;
  const notes = particles(10, "#ffd166", 0.14);
  const g = group(body, head, legL, legR, armL, armR, notes);
  // hair: colour of a hair cap; long hair adds a fall at the back.
  if (options.hair) {
    const cap = mesh(new THREE.SphereGeometry(0.215, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), std(String(options.hair)), 0, 1.52, -0.01);
    g.add(cap);
    if (options.long) g.add(box(0.36, 0.45, 0.08, std(String(options.hair)), 0, 1.3, -0.16));
  }
  if (options.halo) {
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.025, 8, 24), std("#ffd166", { emissive: "#ffd166", emissiveIntensity: 0.8 }));
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 1.85;
    g.add(halo);
  }
  return {
    object: g,
    update: ({ action, t, bt }) => {
      const walking = action === "walk" || action === "herd" || action === "carry" || action === "sow";
      legL.rotation.x = walking ? Math.sin(t * 6) * 0.5 : 0;
      legR.rotation.x = walking ? -Math.sin(t * 6) * 0.5 : 0;
      armR.rotation.x = action === "sow" ? -1.2 + Math.sin(t * 5) * 0.6 : action === "sing" ? -2.2 : walking ? Math.sin(t * 6) * 0.4 : 0;
      armL.rotation.x = action === "sing" ? -2.2 : action === "carry" ? -1.4 : walking ? -Math.sin(t * 6) * 0.4 : 0;
      notes.visible = action === "sing";
      if (notes.visible) setParticles(notes, (i) => [Math.sin(i * 2 + bt) * 0.6, 1.8 + ((bt * 0.5 + i / 10) % 1) * 1.4, Math.cos(i) * 0.3]);
    },
  };
}

const builders: Record<string, Builder> = {
  person,
  cliff: () => {
    const rock = std("#8c7f72", { flatShading: true });
    const g = group(box(3.2, 3.6, 2.2, rock, 0.6, 1.8, -0.6), box(2, 0.4, 3.6, std("#6d8f57"), 0.9, 3.8, -0.2));
    const top = new THREE.Mesh(new THREE.DodecahedronGeometry(0.6, 0), rock);
    top.position.set(-0.6, 3.4, -1.3);
    g.add(top);
    return { object: g };
  },
  path: () => ({ object: box(0.5, 0.05, 3.6, std("#c9b38c"), -0.9, 0.03, 0.2) }),
  window: () => {
    const frame = std("#e9e4dc");
    const light = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.6), new THREE.MeshBasicMaterial({ color: "#fff6c8" }));
    light.position.set(0, 1.6, -0.05);
    return { object: group(light, box(2.5, 0.12, 0.15, frame, 0, 0.3, 0), box(2.5, 0.12, 0.15, frame, 0, 2.9, 0), box(0.12, 2.7, 0.15, frame, -1.2, 1.6, 0), box(0.12, 2.7, 0.15, frame, 1.2, 1.6, 0), box(0.08, 2.6, 0.1, frame, 0, 1.6, 0)) };
  },
  curtain: () => {
    const geometry = new THREE.PlaneGeometry(2.4, 2.7, 24, 1);
    const base = Float32Array.from(geometry.getAttribute("position").array);
    const cloth = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: "#f4f0ff", transparent: true, opacity: 0.38, side: THREE.DoubleSide }));
    cloth.position.set(0, 1.6, 0);
    const rod = cyl(0.04, 0.04, 2.8, metal("#b9a27a"), 0, 3, 0);
    rod.rotation.z = Math.PI / 2;
    return {
      object: group(cloth, rod),
      update: ({ t, action }) => {
        const pos = geometry.getAttribute("position") as THREE.BufferAttribute;
        const amp = action === "wave" ? 0.18 : 0.06;
        for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin(base[i * 3] * 4 + t * 2) * amp * (1.35 - base[i * 3 + 1] / 2.7));
        pos.needsUpdate = true;
      },
    };
  },
  sea: (options) => {
    const geometry = new THREE.PlaneGeometry(9, 4, 30, 12);
    geometry.rotateX(-Math.PI / 2);
    // clear: a see-through surface, for scenes that show something below the water.
    const clear = options.clear ? { transparent: true, opacity: 0.45, side: THREE.DoubleSide } : {};
    const water = mesh(geometry, std("#2f7fc1", { roughness: 0.25, metalness: 0.1, flatShading: true, ...clear }), 0, 0.02, 0);
    return {
      object: water,
      update: ({ t }) => {
        const pos = geometry.getAttribute("position") as THREE.BufferAttribute;
        for (let i = 0; i < pos.count; i++) pos.setY(i, Math.sin(pos.getX(i) * 1.4 + t * 1.5) * 0.05 + Math.cos(pos.getZ(i) * 2 + t) * 0.04);
        pos.needsUpdate = true;
      },
    };
  },
  olive: () => {
    const trunk = cyl(0.08, 0.14, 1.1, std("#7b5b3a"), 0, 0.55, 0);
    trunk.rotation.z = 0.15;
    const leaves = std("#7f9a5a", { flatShading: true });
    const r = rng(7);
    const crown = group(...Array.from({ length: 6 }, () => ball(0.38, leaves, (r() - 0.5) * 0.9, 1.25 + r() * 0.35, (r() - 0.5) * 0.7)));
    const fruit = group(...Array.from({ length: 8 }, () => ball(0.05, std("#3d4a1f"), (r() - 0.5) * 1, 1.1 + r() * 0.5, 0.3 + r() * 0.2)));
    return { object: group(trunk, crown, fruit), update: ({ t }) => (crown.rotation.y = Math.sin(t * 0.6) * 0.05) };
  },
  sun: () => {
    const sun = mesh(new THREE.SphereGeometry(0.5, 20, 14), new THREE.MeshBasicMaterial({ color: "#ffd25a" }));
    return { object: sun, update: ({ t }) => sun.scale.setScalar(1 + Math.sin(t * 2) * 0.05) };
  },
  ship: () => {
    const hull = box(1.4, 0.35, 0.5, std("#f4f4f4"), 0, 0.2, 0);
    const cabin = box(0.5, 0.35, 0.4, std("#2d5d8f"), -0.15, 0.55, 0);
    const mast = cyl(0.03, 0.03, 1, std("#6b4b2a"), 0.3, 0.8, 0);
    const sail = mesh(new THREE.ConeGeometry(0.4, 0.8, 3), std("#fff7e6"), 0.42, 0.85, 0);
    const g = group(hull, cabin, mast, sail);
    return {
      object: g,
      update: ({ action, bt, t }) => {
        g.position.x = action === "sail" ? -1.5 + ((bt * 0.5) % 6) : 0;
        g.rotation.z = Math.sin(t * 1.5) * 0.04;
      },
    };
  },
  plate: () => ({ object: cyl(1.1, 0.9, 0.08, std("#f7f3ea"), 0, 0.04, 0, 32) }),
  cracker: () => {
    const crumbs = particles(24, "#d9a85c", 0.06);
    const pieces = group(...[0, 1, 2].map((i) => box(0.55, 0.05, 0.55, std("#e1b26a"), 0, 0.03 + i * 0.06, 0)));
    pieces.children.forEach((c, i) => (c.rotation.y = i * 0.4));
    const dots = group(...Array.from({ length: 9 }, (_, i) => ball(0.02, std("#a0702e"), -0.16 + (i % 3) * 0.16, 0.18, -0.16 + Math.floor(i / 3) * 0.16)));
    return {
      object: group(pieces, dots, crumbs),
      update: ({ action, bt }) => {
        crumbs.visible = action === "crunch";
        const top = pieces.children[2];
        top.position.y = action === "crunch" && bt % 2 < 0.25 ? 0.25 : 0.15;
        if (crumbs.visible) setParticles(crumbs, (i) => { const k = (bt * 1.5) % 1; return [Math.cos(i) * k * 0.8, 0.2 + k * 0.4 - k * k * 0.6, Math.sin(i) * k * 0.8]; });
      },
    };
  },
  cheese: () => {
    const shape = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(0.6, 0), new THREE.Vector2(0, 0.4)]);
    const wedge = mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.25, bevelEnabled: false }), std("#f6c544"));
    wedge.rotation.x = -Math.PI / 2;
    return { object: wedge };
  },
  xcracker: () => {
    const paper = std("#c8102e", { roughness: 0.4 });
    const left = group(cyl(0.18, 0.18, 0.7, paper, 0, 0, 0), cone(0.2, 0.25, std("#e8b923"), 0, -0.47, 0));
    const right = group(cyl(0.18, 0.18, 0.7, paper, 0, 0, 0), cone(0.2, 0.25, std("#e8b923"), 0, 0.47, 0));
    left.children[1].rotation.x = Math.PI;
    left.rotation.z = right.rotation.z = Math.PI / 2;
    left.position.x = -0.35; right.position.x = 0.35;
    const gift = box(0.2, 0.2, 0.2, std("#2a9d8f"), 0, 0, 0);
    const sparks = particles(40, "#ffdd55", 0.09);
    return {
      object: group(left, right, gift, sparks),
      update: ({ action, bt }) => {
        const pull = action === "pull" ? ease(bt / 1.2) : 0;
        left.position.x = -0.35 - pull * 0.9;
        right.position.x = 0.35 + pull * 0.9;
        gift.visible = pull > 0.6;
        gift.position.y = pull > 0.6 ? 0.2 + Math.sin(bt * 3) * 0.05 : 0;
        sparks.visible = pull > 0.95 && bt < 3;
        if (sparks.visible) setParticles(sparks, (i) => { const k = Math.min(1, (bt - 1.2) * 1.2); return [Math.cos(i * 1.7) * k * 1.4, Math.sin(i * 2.3) * k * 1.1, Math.sin(i) * k * 0.6]; });
      },
    };
  },
  pan: () => {
    const pan = cyl(0.8, 0.7, 0.15, metal("#3a3a3a"), 0, 0.3, 0, 32);
    const handle = box(1.1, 0.07, 0.14, std("#222"), 1.3, 0.34, 0);
    const white = mesh(new THREE.CircleGeometry(0.42, 24), std("#ffffff"), 0, 0.39, 0);
    white.rotation.x = -Math.PI / 2;
    const yolk = ball(0.15, std("#ffb400"), 0.04, 0.4, 0.02);
    yolk.scale.y = 0.55;
    const fire = group(...Array.from({ length: 8 }, (_, i) => cone(0.08, 0.3, std("#ff7b1c", { emissive: "#ff4500", emissiveIntensity: 0.8 }), Math.cos(i * 0.8) * 0.5, 0.12, Math.sin(i * 0.8) * 0.5, 6)));
    const steam = particles(30, "#eeeeee", 0.1);
    return {
      object: group(pan, handle, white, yolk, fire, steam),
      update: ({ action, t }) => {
        const frying = action === "fry";
        fire.visible = steam.visible = frying;
        fire.children.forEach((f, i) => (f.scale.y = 0.8 + Math.sin(t * 12 + i) * 0.3));
        if (frying) setParticles(steam, (i) => [Math.sin(i * 3) * 0.5, 0.5 + ((t * 0.5 + i / 30) % 1) * 1.2, Math.cos(i * 2) * 0.4]);
      },
    };
  },
  pond: (options) => {
    const n = count(options, 16);
    const water = mesh(new THREE.CylinderGeometry(1.4, 1.4, 0.1, 36), std("#3b8fc4", { transparent: true, opacity: 0.75 }), 0, 0.12, 0);
    const rim = mesh(new THREE.TorusGeometry(1.45, 0.1, 8, 40), std("#9a9a9a"), 0, 0.15, 0);
    rim.rotation.x = Math.PI / 2;
    const fishMat = std("#f0a35c");
    const fish = Array.from({ length: n }, () => {
      const f = cone(0.04, 0.16, fishMat, 0, 0, 0, 6);
      f.rotation.z = Math.PI / 2;
      return f;
    });
    const school = group(...fish);
    school.position.y = 0.2;
    return {
      object: group(water, rim, school),
      update: ({ t, action, bt }) => {
        const spread = action === "release" ? 1 + Math.min(1.6, bt * 0.6) : 1;
        fish.forEach((f, i) => {
          const a = t * (0.6 + (i % 5) * 0.12) + i;
          const r = (0.3 + ((i * 37) % 10) / 12) * Math.min(spread, 1.25);
          f.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
          f.rotation.y = -a;
        });
      },
    };
  },
  lemon: () => {
    const lemon = ball(0.55, std("#f4d63a", { roughness: 0.5 }), 0, 0, 0);
    lemon.scale.set(1.3, 1, 1);
    const tips = group(cone(0.12, 0.2, std("#e0c020"), 0.75, 0, 0), cone(0.12, 0.2, std("#e0c020"), -0.75, 0, 0));
    tips.children[0].rotation.z = -Math.PI / 2; tips.children[1].rotation.z = Math.PI / 2;
    const drops = particles(16, "#fff59a", 0.1);
    return {
      object: group(lemon, tips, drops),
      update: ({ action, bt }) => {
        const squeeze = action === "squeeze" ? 1 - Math.sin(bt * 3) * 0.06 : 1;
        lemon.scale.set(1.3 * squeeze, 1 / squeeze, 1);
        drops.visible = action === "squeeze";
        if (drops.visible) setParticles(drops, (i) => { const k = (bt * 0.8 + i / 16) % 1; return [Math.cos(i) * 0.6 * k, -k * 0.8, Math.sin(i) * 0.6 * k]; });
      },
    };
  },
  bamboo: (options) => {
    const n = count(options, 1);
    const green = std("#6aa84f"), node = std("#4e7d3a");
    const r = rng(11);
    const stalks = Array.from({ length: n }, (_, k) => {
      const s = new THREE.Group();
      for (let i = 0; i < 6; i++) {
        s.add(cyl(0.09, 0.1, 0.55, green, 0, 0.3 + i * 0.6, 0, 10));
        s.add(cyl(0.11, 0.11, 0.06, node, 0, 0.6 + i * 0.6, 0, 10));
      }
      s.add(cone(0.25, 0.5, std("#7fbf5f"), 0.2, 3.5, 0, 5));
      if (n > 1) s.position.set((k % 3) * 0.7 + r() * 0.2, 0, Math.floor(k / 3) * 0.7 + r() * 0.2);
      return s;
    });
    return {
      object: group(...stalks),
      update: ({ action, bt, t }) => stalks.forEach((s, i) => {
        s.scale.y = action === "grow" ? 0.2 + ease(bt / 2 - i * 0.05) * 0.8 : 1;
        s.rotation.z = Math.sin(t + i) * 0.02;
      }),
    };
  },
  stool: () => {
    const cane = std("#c9a45c");
    return { object: group(cyl(0.45, 0.45, 0.1, cane, 0, 0.7, 0, 20), ...[0, 1, 2, 3].map((i) => cyl(0.05, 0.05, 0.7, cane, Math.cos(i * 1.57 + 0.78) * 0.32, 0.35, Math.sin(i * 1.57 + 0.78) * 0.32, 8))) };
  },
  feet: () => {
    const skin = std("#efc3a0");
    const foot = (x: number) => group(box(0.28, 0.14, 0.6, skin, x, 0.07, 0), ...[0, 1, 2, 3, 4].map((i) => ball(0.045, skin, x - 0.1 + i * 0.05, 0.1, -0.32)));
    const sock = cyl(0.25, 0.25, 0.5, std("#5b7bd5"), 0, 0.3, 0);
    sock.scale.set(1.6, 1, 1.4);
    return {
      object: group(foot(-0.2), foot(0.2), sock),
      update: ({ action, bt }) => {
        sock.position.y = action === "uncover" ? 0.3 + ease(bt / 1.5) * 2.2 : 0.3;
        sock.visible = sock.position.y < 2.4;
      },
    };
  },
  prints: () => ({ object: group(...Array.from({ length: 6 }, (_, i) => { const p = mesh(new THREE.CircleGeometry(0.12, 12), std("#c9ad79"), (i % 2) * 0.3 - 0.15, 0.02, i * -0.45); p.rotation.x = -Math.PI / 2; p.scale.set(1, 1.8, 1); return p; })) }),
  branch: () => {
    const wood = std("#6b4b2e");
    const main = cyl(0.06, 0.1, 2.4, wood, 0, 1.2, 0);
    const twigs = [-0.7, 0.6, -0.5].map((a, i) => { const t = cyl(0.03, 0.05, 1, wood, 0, 0, 0); t.geometry.translate(0, 0.5, 0); t.position.set(0, 1 + i * 0.5, 0); t.rotation.z = a; return t; });
    const buds = twigs.map((t) => { const b = ball(0.09, std("#7bbf4f"), 0, 1, 0); t.add(b); return b; });
    const petals = buds.map((b) => { const p = group(...[0, 1, 2, 3, 4].map((i) => { const s = ball(0.08, std("#f7b6c8"), Math.cos(i * 1.26) * 0.1, 0.04, Math.sin(i * 1.26) * 0.1); s.scale.set(1.2, 0.3, 1.2); return s; })); b.add(p); return p; });
    return {
      object: group(main, ...twigs),
      update: ({ action, bt, t }) => buds.forEach((b, i) => {
        const swell = action === "swell" || action === "warm" ? ease(bt / 2 - i * 0.3) : action === "open" ? 1 : 0.4;
        b.scale.setScalar(0.6 + swell * 0.8 + Math.sin(t * 3 + i) * 0.03);
        petals[i].visible = action === "open" || (action === "warm" && bt > 3);
        petals[i].scale.setScalar(action === "open" ? ease(bt / 1.5) * 1.3 : 1);
      }),
    };
  },
  thermometer: () => {
    const tube = cyl(0.1, 0.1, 1.8, std("#ffffff", { transparent: true, opacity: 0.5 }), 0, 1.1, 0);
    const bulb = ball(0.18, std("#e63946"), 0, 0.2, 0);
    const level = cyl(0.06, 0.06, 1, std("#e63946"), 0, 0.3, 0);
    level.geometry.translate(0, 0.5, 0);
    return { object: group(tube, bulb, level), update: ({ action, bt }) => (level.scale.y = 0.4 + (action === "warm" ? ease(bt / 3) * 1.2 : 0)) };
  },
  cane: () => {
    const wood = std("#8b5a2b");
    const shaft = cyl(0.05, 0.05, 2.2, wood, 0, 1.1, 0, 10);
    const hook = mesh(new THREE.TorusGeometry(0.2, 0.05, 8, 16, Math.PI), wood, 0.2, 2.2, 0);
    return { object: group(shaft, hook) };
  },
  sugarcane: (options) => {
    const n = count(options, 3);
    const r = rng(23);
    const stalk = (x: number, z: number) => {
      const s = new THREE.Group();
      for (let i = 0; i < 6; i++) s.add(cyl(0.07, 0.07, 0.45, std(i % 2 ? "#8c6239" : "#a87a4a"), 0, 0.25 + i * 0.47, 0, 8));
      const leaf = cone(0.3, 1, std("#5f9e3a"), 0, 3.2, 0, 4);
      s.add(leaf);
      s.position.set(x, 0, z);
      return s;
    };
    const stalks = Array.from({ length: n }, (_, i) => stalk((i % 4) * 0.45 - 0.7 + r() * 0.1, Math.floor(i / 4) * 0.5 - 0.3));
    return { object: group(...stalks), update: ({ action, bt, t }) => stalks.forEach((s, i) => { s.scale.y = action === "grow" ? 0.3 + ease(bt / 2 - i * 0.05) * 0.7 : 1; s.rotation.z = Math.sin(t * 1.2 + i) * 0.03; }) };
  },
  chair: () => {
    const cane = std("#c9a45c");
    return { object: group(box(1, 0.12, 0.9, cane, 0, 0.7, 0), box(1, 0.9, 0.1, cane, 0, 1.2, -0.42), ...[[-0.42, -0.38], [0.42, -0.38], [-0.42, 0.38], [0.42, 0.38]].map(([x, z]) => cyl(0.05, 0.05, 0.7, cane, x, 0.35, z, 8))) };
  },
  barn: () => {
    const red = std("#a63d2f");
    const roof = mesh(new THREE.CylinderGeometry(1.3, 1.3, 2.4, 3, 1), std("#5a3a2a"), 0, 2.05, 0);
    roof.rotation.z = Math.PI / 2;
    roof.rotation.y = Math.PI / 2;
    return { object: group(box(2.2, 1.8, 2.4, red, 0, 0.9, 0), roof, box(0.9, 1.2, 0.05, std("#f2e8d5"), 0, 0.6, 1.22)) };
  },
  hay: () => {
    const bale = box(0.9, 0.55, 0.6, std("#e2c35b", { flatShading: true }), 0, 0.28, 0);
    const ties = group(box(0.04, 0.57, 0.62, std("#8a6d1d"), -0.2, 0.28, 0), box(0.04, 0.57, 0.62, std("#8a6d1d"), 0.2, 0.28, 0));
    const g = group(bale, ties);
    return { object: g, update: ({ action, bt }) => { if (action === "carry") { const k = ease(bt / 4); g.position.set(k * 2.6, 0.6 * Math.sin(Math.PI * k), -k * 1.4); } else g.position.set(0, 0, 0); } };
  },
  rope: (options) => {
    const pair = Boolean(options.pair);
    const mat = std("#c8a165", { roughness: 0.9 });
    const knot = mesh(new THREE.TorusKnotGeometry(0.5, 0.12, 120, 12, 2, 3), mat);
    const left = cyl(0.08, 0.08, 1.5, pair ? std("#b5835a") : mat, -1.05, 0, 0, 10);
    const right = cyl(0.08, 0.08, 1.5, mat, 1.05, 0, 0, 10);
    left.rotation.z = right.rotation.z = Math.PI / 2;
    return {
      object: group(knot, left, right),
      update: ({ action, bt, t }) => {
        const k = action === "tie" || action === "join" ? ease(bt / 2) : pair ? 0 : 1;
        knot.scale.setScalar(0.15 + k * 0.85);
        knot.rotation.y = t * 0.6;
        left.position.x = -1.05 - (1 - k) * 0.3;
        right.position.x = 1.05 + (1 - k) * 0.3;
      },
    };
  },
  vase: (options) => {
    const glass = cyl(0.3, 0.22, 0.9, std("#9fd3e6", { transparent: true, opacity: 0.55 }), 0, 0.45, 0, 20);
    const flower = (a: number) => {
      const stem = cyl(0.02, 0.02, 1.2, std("#3f7d3a"), 0, 0.6, 0, 6);
      const head = group(...Array.from({ length: 6 }, (_, i) => { const p = cone(0.08, 0.35, std("#ffffff"), Math.cos(i * 1.05) * 0.1, 1.25, Math.sin(i * 1.05) * 0.1, 6); p.rotation.set(Math.sin(i * 1.05) * 0.8, 0, -Math.cos(i * 1.05) * 0.8); return p; }), ball(0.05, std("#f4c430"), 0, 1.2, 0));
      const f = group(stem, head);
      f.position.y = 0.6;
      f.rotation.set(Math.sin(a) * 0.3, a, Math.cos(a) * 0.3);
      return f;
    };
    const flowers = Array.from({ length: 5 }, (_, i) => flower(i * 1.3));
    const base = count(options, 1);
    return { object: group(glass, ...flowers), update: ({ action, bt }) => flowers.forEach((f, i) => (f.visible = i < (action === "count" ? Math.min(5, 1 + Math.floor(bt / 0.8)) : base))) };
  },
  pine: (options) => {
    const n = count(options, 1);
    const r = rng(31);
    const tree = () => group(cyl(0.1, 0.14, 0.8, std("#6b4b2e"), 0, 0.4, 0), cone(0.8, 1.2, std("#2f6b3a"), 0, 1.2, 0, 10), cone(0.65, 1, std("#357a42"), 0, 1.75, 0, 10), cone(0.45, 0.8, std("#3d8a4a"), 0, 2.25, 0, 10));
    const trees = Array.from({ length: n }, (_, i) => { const t = tree(); if (n > 1) { t.position.set((i % 3) * 1 + r() * 0.3, 0, Math.floor(i / 3) * 0.9); t.scale.setScalar(0.7 + r() * 0.3); } return t; });
    return { object: group(...trees), update: ({ t }) => trees.forEach((tr, i) => (tr.rotation.z = Math.sin(t * 0.8 + i) * 0.015)) };
  },
  frame: () => {
    const wood = std("#7a5230");
    const canvas = document.createElement("canvas");
    canvas.width = 128; canvas.height = 96;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.fillStyle = "#cfe8f7"; ctx.fillRect(0, 0, 128, 96);
      ctx.fillStyle = "#6d8f57"; ctx.fillRect(0, 70, 128, 26);
      for (let i = 0; i < 6; i++) { ctx.fillStyle = "#2f6b3a"; ctx.beginPath(); ctx.moveTo(10 + i * 20, 75); ctx.lineTo(20 + i * 20, 25 + (i % 2) * 10); ctx.lineTo(30 + i * 20, 75); ctx.fill(); }
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const photo = mesh(new THREE.PlaneGeometry(1.2, 0.9), new THREE.MeshBasicMaterial({ map: texture }), 0, 1.2, 0.04);
    const heart = particles(12, "#ff6b8b", 0.12);
    return {
      object: group(box(1.4, 1.1, 0.06, wood, 0, 1.2, 0), photo, box(0.06, 1, 0.06, wood, 0, 0.5, -0.2), heart),
      update: ({ action, bt }) => { heart.visible = action === "long"; if (heart.visible) setParticles(heart, (i) => [Math.sin(i * 2) * 0.5, 1.9 + ((bt * 0.4 + i / 12) % 1), 0.2]); },
    };
  },
  peach: (options) => {
    const ripe = Boolean(options.ripe);
    const mat = std(ripe ? "#f4a261" : "#9cbf5a", { roughness: ripe ? 0.8 : 0.5 });
    const fruit = ball(0.45, mat);
    fruit.scale.set(1, 0.95, 1);
    const leaf = cone(0.1, 0.35, std("#4f8a3a"), 0.1, 0.5, 0, 4);
    leaf.rotation.z = -0.8;
    return {
      object: group(fruit, leaf),
      update: ({ action, bt, t }) => {
        if (action === "ripen" && !ripe) mat.color.lerpColors(new THREE.Color("#9cbf5a"), new THREE.Color("#f4a261"), ease(bt / 3));
        else if (!ripe) mat.color.set("#9cbf5a");
        fruit.scale.y = ripe ? 0.95 + Math.sin(t * 2) * 0.03 : 0.95;
      },
    };
  },
  flower: () => {
    const stem = cyl(0.03, 0.03, 1.2, std("#3f7d3a"), 0, 0.6, 0, 6);
    const head = group(...Array.from({ length: 8 }, (_, i) => { const p = ball(0.16, std("#e76f93"), Math.cos(i * 0.785) * 0.22, 1.25, Math.sin(i * 0.785) * 0.22); p.scale.set(1, 0.35, 1); return p; }), ball(0.12, std("#ffd166"), 0, 1.28, 0));
    const scent = particles(36, "#ffb3d1", 0.09);
    return { object: group(stem, head, scent), update: ({ action, t }) => { scent.visible = action === "scent"; if (scent.visible) setParticles(scent, (i) => { const k = (t * 0.25 + i / 36) % 1; return [Math.sin(i * 1.7 + t) * 0.3 + k * 2, 1.3 + Math.sin(k * 6 + i) * 0.3 + k * 0.5, Math.cos(i * 2.1) * 0.4]; }); } };
  },
  deer: () => {
    const fur = std("#a8743f");
    const body = box(1.1, 0.45, 0.4, fur, 0, 0.95, 0);
    const neck = box(0.18, 0.5, 0.18, fur, 0.5, 1.3, 0);
    neck.rotation.z = -0.4;
    const head = group(box(0.4, 0.2, 0.2, fur, 0.15, 0, 0), ball(0.05, std("#222"), 0.35, 0, 0), cyl(0.02, 0.02, 0.35, std("#5a3a1a"), 0, 0.2, 0.06), cyl(0.02, 0.02, 0.35, std("#5a3a1a"), 0, 0.2, -0.06));
    head.position.set(0.7, 1.55, 0);
    const legs = [[-0.4, -0.12], [-0.4, 0.12], [0.4, -0.12], [0.4, 0.12]].map(([x, z]) => cyl(0.05, 0.04, 0.75, fur, x, 0.38, z, 6));
    const alert = particles(14, "#ff5a5a", 0.1);
    return {
      object: group(body, neck, head, ...legs, alert),
      update: ({ action, bt, t }) => {
        const sniff = action === "sniff";
        head.rotation.z = sniff ? 0.25 + Math.sin(t * 8) * 0.06 : Math.sin(t) * 0.05;
        alert.visible = sniff && bt > 1;
        if (alert.visible) setParticles(alert, (i) => { const k = ((bt - 1) * 0.6 + i / 14) % 1; return [2.6 - k * 1.8, 1.6 + Math.sin(i) * 0.2, -1.2 + k * 1.1]; });
      },
    };
  },
  wolf: () => {
    const fur = std("#55565c");
    const body = box(1, 0.4, 0.35, fur, 0, 0.6, 0);
    const head = group(box(0.35, 0.3, 0.3, fur, 0, 0, 0), cone(0.1, 0.25, fur, 0.25, -0.05, 0, 4), cone(0.06, 0.15, fur, -0.05, 0.2, 0.08, 4), cone(0.06, 0.15, fur, -0.05, 0.2, -0.08, 4));
    head.children[1].rotation.z = -Math.PI / 2;
    head.position.set(0.6, 0.8, 0);
    const legs = [[-0.35, -0.1], [-0.35, 0.1], [0.35, -0.1], [0.35, 0.1]].map(([x, z]) => cyl(0.05, 0.05, 0.45, fur, x, 0.22, z, 6));
    const g = group(body, head, ...legs);
    g.rotation.y = Math.PI * 0.85;
    return { object: g };
  },
  furrows: () => {
    const soil = std("#6b4a2e", { flatShading: true });
    const rows = Array.from({ length: 5 }, (_, i) => box(3.4, 0.18, 0.3, soil, 0, 0.09, -1 + i * 0.5));
    const seeds = particles(40, "#f1d27a", 0.08);
    const sprouts = group(...Array.from({ length: 15 }, (_, i) => cone(0.05, 0.25, std("#6fbf4a"), -1.4 + (i % 5) * 0.7, 0.3, -1 + Math.floor(i / 5) * 1, 4)));
    return {
      object: group(...rows, seeds, sprouts),
      update: ({ action, bt }) => {
        seeds.visible = action === "sow";
        sprouts.visible = action === "sow" && bt > 3;
        sprouts.children.forEach((s) => s.scale.setScalar(ease((bt - 3) / 1.5)));
        if (seeds.visible) setParticles(seeds, (i) => { const k = (bt * 0.7 + i / 40) % 1; return [-1.6 + k * 3.2, 1.2 - k * k * 1.1, -1 + (i % 5) * 0.5]; });
      },
    };
  },
  pig: () => {
    const skin = std("#f2a7b5");
    const body = ball(0.6, skin, 0, 0.75, 0);
    body.scale.set(1.5, 1, 1);
    const head = ball(0.38, skin, 0.95, 0.85, 0);
    const snout = cyl(0.14, 0.14, 0.12, std("#e98a9c"), 1.3, 0.8, 0);
    snout.rotation.z = Math.PI / 2;
    const ears = [0.15, -0.15].map((z) => cone(0.1, 0.2, skin, 0.95, 1.25, z, 4));
    const legs = [[-0.45, -0.25], [-0.45, 0.25], [0.45, -0.25], [0.45, 0.25]].map(([x, z]) => cyl(0.1, 0.1, 0.4, skin, x, 0.2, z, 8));
    const g = group(body, head, snout, ...ears, ...legs);
    return { object: g, update: ({ action, t }) => { g.position.x = action === "walk" ? Math.sin(t * 0.5) * 0.4 : 0; head.rotation.z = Math.sin(t * 2) * 0.05; } };
  },
  stem: () => {
    const stem = cyl(0.06, 0.08, 2.4, std("#4f9a3f", { transparent: true, opacity: 0.85 }), 0, 1.2, 0, 12);
    const leaves = [0.7, 1.4, 1.9].map((y, i) => { const l = ball(0.25, std("#5fae4a"), (i % 2 ? -1 : 1) * 0.3, y, 0); l.scale.set(1.4, 0.25, 0.7); return l; });
    const pot = cyl(0.45, 0.35, 0.5, std("#b5652e"), 0, -0.25, 0);
    const water = particles(20, "#4fc3ff", 0.1);
    return { object: group(pot, stem, ...leaves, water), update: ({ action, t }) => { water.visible = action === "water"; if (water.visible) setParticles(water, (i) => [0, ((t * 0.5 + i / 20) % 1) * 2.4, 0.09]); } };
  },
  strawbale: () => {
    const mat = std("#e8cf7a", { flatShading: true });
    return { object: group(box(1, 0.5, 0.6, mat, 0, 0.25, 0), box(1, 0.5, 0.6, mat, 0.1, 0.75, 0.05), box(1, 0.5, 0.6, mat, 0.2, 0.25, 0.7)) };
  },
  cup: () => {
    const glass = cyl(0.4, 0.32, 1.1, std("#d7eef7", { transparent: true, opacity: 0.45 }), 0, 0.55, 0, 24);
    const drink = cyl(0.36, 0.3, 0.8, std("#f08a4b"), 0, 0.42, 0, 24);
    const straw = cyl(0.04, 0.04, 1.6, std("#f2f2f2"), 0.1, 1.1, 0, 10);
    straw.rotation.z = -0.25;
    const stripe = cyl(0.045, 0.045, 0.1, std("#e63946"), 0.24, 1.6, 0, 10);
    stripe.rotation.z = -0.25;
    return { object: group(glass, drink, straw, stripe), update: ({ action, bt }) => { drink.scale.y = action === "sip" ? Math.max(0.3, 1 - (bt % 6) / 8) : 1; drink.position.y = 0.02 + 0.4 * drink.scale.y; } };
  },
  logs: () => {
    const bark = std("#7a5230");
    const r = rng(5);
    const logs = Array.from({ length: 6 }, (_, i) => { const l = cyl(0.25, 0.25, 2, bark, 0, 0.25 + Math.floor(i / 3) * 0.45, (i % 3) * 0.52 - 0.52 + (i > 2 ? 0.26 : 0), 14); l.rotation.z = Math.PI / 2; l.rotation.y = (r() - 0.5) * 0.1; return l; });
    return { object: group(...logs.slice(0, 5)) };
  },
  planks: () => {
    const wood = std("#d9a86c");
    const planks = Array.from({ length: 5 }, (_, i) => box(2, 0.08, 0.35, wood, 0, 0.05 + i * 0.09, 0));
    const saw = mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.04, 32), metal("#b0b6bd"), -1.3, 0.6, 0);
    saw.rotation.x = Math.PI / 2;
    const dust = particles(20, "#e8cfa0", 0.07);
    return {
      object: group(...planks, saw, dust),
      update: ({ action, bt, t }) => {
        saw.rotation.y = action === "saw" ? t * 10 : 0;
        planks.forEach((p, i) => (p.visible = action !== "saw" || bt > i * 0.6));
        dust.visible = action === "saw";
        if (dust.visible) setParticles(dust, (i) => [-1.3 + Math.cos(i) * ((bt + i / 20) % 1) * 0.6, 0.6 + Math.sin(i * 2) * 0.4, ((bt + i / 20) % 1) * 0.4]);
      },
    };
  },
  garden: () => {
    const bed = box(3, 0.2, 1.6, std("#5b3f28"), 0, 0.1, 0);
    const flowers = Array.from({ length: 4 }, (_, i) => group(cyl(0.02, 0.02, 0.6, std("#3f7d3a"), 0, 0.5, 0, 6), ball(0.12, std(["#e76f51", "#f4a261", "#e9c46a", "#e76f93"][i]), 0, 0.85, 0)));
    flowers.forEach((f, i) => f.position.set(-1.1 + i * 0.75, 0, -0.3));
    const weeds = Array.from({ length: 5 }, () => group(...[0, 1, 2].map((k) => { const b = cone(0.06, 0.5, std("#7a8f2a"), Math.cos(k * 2) * 0.06, 0.45, Math.sin(k * 2) * 0.06, 3); b.rotation.z = (k - 1) * 0.4; return b; })));
    weeds.forEach((w, i) => w.position.set(-1.2 + i * 0.6, 0, 0.45));
    return {
      object: group(bed, ...flowers, ...weeds),
      update: ({ action, bt }) => {
        weeds.forEach((w, i) => { const k = action === "pull" ? ease(bt - i * 0.6) : 0; w.position.y = k * 1.4; w.visible = k < 0.98; w.rotation.z = k * 0.6; });
        flowers.forEach((f) => f.scale.setScalar(action === "pull" ? 1 + ease(bt / 4 - 0.5) * 0.3 : 1));
      },
    };
  },
  cow: (options) => {
    const n = count(options, 1);
    const cow = (i: number) => {
      const white = std("#f4f1ea"), black = std("#2b2b2b");
      const body = box(1, 0.5, 0.45, white, 0, 0.7, 0);
      const spot = box(0.3, 0.3, 0.47, black, -0.15, 0.75, 0);
      const head = group(box(0.35, 0.3, 0.3, white, 0, 0, 0), box(0.12, 0.15, 0.32, std("#f2b8a0"), 0.2, -0.05, 0), cone(0.04, 0.15, std("#ddd"), 0, 0.2, 0.12, 5), cone(0.04, 0.15, std("#ddd"), 0, 0.2, -0.12, 5));
      head.position.set(0.6, 0.85, 0);
      const legs = [[-0.35, -0.15], [-0.35, 0.15], [0.35, -0.15], [0.35, 0.15]].map(([x, z]) => cyl(0.06, 0.06, 0.45, white, x, 0.22, z, 6));
      const g = group(body, spot, head, ...legs);
      g.position.set((i % 3) * 1.1 - 1.1, 0, Math.floor(i / 3) * 0.9 - 0.4);
      g.rotation.y = i * 0.7;
      g.userData.home = g.position.clone();
      g.userData.head = head;
      return g;
    };
    const cows = Array.from({ length: n }, (_, i) => cow(i));
    return {
      object: group(...cows),
      update: ({ action, bt, t }) => cows.forEach((c, i) => {
        const home = c.userData.home as THREE.Vector3;
        (c.userData.head as THREE.Object3D).position.y = action === "graze" ? 0.6 + Math.sin(t * 2 + i) * 0.08 : 0.85;
        if (action === "herd") {
          const k = ease(bt / 5 - i * 0.05);
          c.position.set(home.x + k * 3.2, 0, home.z * (1 - k) - k * 1);
          c.rotation.y = -0.2;
        } else { c.position.copy(home); c.rotation.y = i * 0.7; }
      }),
    };
  },
  fence: () => {
    const wood = std("#a07850");
    const posts = Array.from({ length: 6 }, (_, i) => box(0.1, 0.9, 0.1, wood, Math.cos(i * 0.9) * 1.2, 0.45, Math.sin(i * 0.9) * 1.2));
    const rails = Array.from({ length: 5 }, (_, i) => { const a = i * 0.9 + 0.45, r = box(0.95, 0.08, 0.06, wood, Math.cos(a) * 1.1, 0.6, Math.sin(a) * 1.1); r.rotation.y = -a + Math.PI / 2; return r; });
    return { object: group(...posts, ...rails) };
  },
  junkbox: () => {
    const box1 = box(1.2, 0.6, 0.8, std("#b08a5a"), 0, 0.3, 0);
    const r = rng(3);
    const stuff = Array.from({ length: 7 }, (_, i) => { const geo = i % 3 === 0 ? new THREE.TorusGeometry(0.12, 0.04, 6, 12) : i % 3 === 1 ? new THREE.BoxGeometry(0.25, 0.15, 0.2) : new THREE.CylinderGeometry(0.06, 0.06, 0.35, 8); const m = mesh(geo, std(["#7d8590", "#c44536", "#4a6fa5", "#8a7f6a"][i % 4]), (r() - 0.5) * 0.9, 0.65 + r() * 0.2, (r() - 0.5) * 0.5); m.rotation.set(r() * 3, r() * 3, r() * 3); return m; });
    return { object: group(box1, ...stuff) };
  },
  mailbox: () => {
    const screen = box(1.6, 1.1, 0.08, std("#2a3342"), 0, 1.1, 0);
    const stand = box(0.15, 0.5, 0.15, std("#555"), 0, 0.3, 0);
    const letters = Array.from({ length: 6 }, (_, i) => box(0.5, 0.12, 0.02, std(i % 2 ? "#e9c46a" : "#e76f51"), 0, 1.5 - i * 0.16, 0.06));
    return { object: group(screen, stand, ...letters), update: ({ action, bt }) => letters.forEach((l, i) => { l.visible = action !== "mail" || bt > i * 0.5; l.position.x = action === "mail" ? Math.max(0, 1 - (bt - i * 0.5) * 2) : 0; }) };
  },
  tray: () => {
    const tray = box(1.6, 0.06, 1.1, std("#c0392b"), 0, 0.03, 0);
    const bun = ball(0.32, std("#d9984a"), -0.35, 0.35, 0);
    bun.scale.y = 0.55;
    const patty = cyl(0.33, 0.33, 0.1, std("#5a3420"), -0.35, 0.22, 0, 20);
    const bunLow = cyl(0.32, 0.3, 0.12, std("#d9984a"), -0.35, 0.12, 0, 20);
    const box1 = box(0.4, 0.4, 0.25, std("#e63946"), 0.4, 0.25, 0.1);
    const fries = Array.from({ length: 7 }, (_, i) => box(0.04, 0.35, 0.04, std("#f4d35e"), 0.28 + (i % 4) * 0.08, 0.55, 0.08 + Math.floor(i / 4) * 0.05));
    const warn = particles(10, "#ff4d4d", 0.12);
    return { object: group(tray, bunLow, patty, bun, box1, ...fries, warn), update: ({ action, t }) => { warn.visible = action === "warn"; if (warn.visible) setParticles(warn, (i) => [Math.cos(i * 0.63 + t) * 0.9, 0.9 + Math.sin(t * 3 + i) * 0.1, Math.sin(i * 0.63 + t) * 0.7]); } };
  },
  fitting: () => {
    const brass = metal("#c9a23a");
    const pipe = std("#9aa3ad", { metalness: 0.6, roughness: 0.3 });
    const a = cyl(0.12, 0.12, 1.2, pipe, -0.75, 0, 0, 16);
    const b = cyl(0.12, 0.12, 1.2, pipe, 0.75, 0, 0, 16);
    a.rotation.z = b.rotation.z = Math.PI / 2;
    const nut = cyl(0.2, 0.2, 0.35, brass, 0, 0, 0, 6);
    nut.rotation.z = Math.PI / 2;
    return { object: group(a, b, nut), update: ({ action, t }) => { (nut.material as THREE.MeshStandardMaterial).emissive.set(action === "shine" ? "#4a3500" : "#000000"); (nut.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.5 + Math.sin(t * 4) * 0.5; } };
  },
  trumpet: () => {
    const brass = metal("#d4a72c");
    const tube = cyl(0.05, 0.05, 1.2, brass, 0, 0, 0, 10);
    tube.rotation.z = Math.PI / 2;
    const bell = cone(0.25, 0.45, brass, 0.75, 0, 0, 20);
    bell.rotation.z = Math.PI / 2;
    const loop = mesh(new THREE.TorusGeometry(0.18, 0.04, 8, 20), brass, -0.1, -0.2, 0);
    const valves = [0, 1, 2].map((i) => cyl(0.04, 0.04, 0.25, brass, -0.15 + i * 0.12, 0.13, 0, 8));
    return music(group(tube, bell, loop, ...valves), 0.95, 0);
  },
  trombone: () => {
    const brass = metal("#d4a72c");
    const slide = group(cyl(0.035, 0.035, 1.5, brass, 0, 0, 0.08, 8), cyl(0.035, 0.035, 1.5, brass, 0, 0, -0.08, 8));
    slide.children.forEach((c) => (c.rotation.z = Math.PI / 2));
    const bell = cone(0.28, 0.5, brass, 0.6, 0.25, 0, 20);
    bell.rotation.z = -Math.PI / 2;
    const model = music(group(slide, bell), 0.9, 0.25);
    const update = model.update;
    return { object: model.object, update: (s) => { update?.(s); slide.position.x = s.action === "play" ? -0.3 + Math.sin(s.t * 3) * 0.3 : 0; } };
  },
  tuba: () => {
    const brass = metal("#c99a2e");
    const coil = mesh(new THREE.TorusGeometry(0.4, 0.12, 10, 24), brass, 0, 0.9, 0);
    const bell = cone(0.4, 0.6, brass, 0, 1.7, 0, 20);
    bell.rotation.x = Math.PI;
    return music(group(coil, bell, cyl(0.08, 0.08, 0.5, brass, 0.3, 0.4, 0, 8)), 0, 2.1);
  },
  drum: () => {
    const shell = cyl(0.6, 0.6, 0.6, std("#b5223b", { metalness: 0.3, roughness: 0.4 }), 0, 0.7, 0, 32);
    const head = cyl(0.61, 0.61, 0.02, std("#f5f0e6"), 0, 1.01, 0, 32);
    const legs = [0, 1, 2].map((i) => cyl(0.03, 0.03, 0.5, metal("#aaa"), Math.cos(i * 2.1) * 0.5, 0.2, Math.sin(i * 2.1) * 0.5, 6));
    const sticks = [-1, 1].map((s) => { const k = cyl(0.025, 0.02, 0.8, std("#d9b98c"), s * 0.25, 1.4, 0.3, 6); k.rotation.x = -0.9; return k; });
    const ring = mesh(new THREE.TorusGeometry(0.6, 0.02, 6, 40), new THREE.MeshBasicMaterial({ color: "#ffd166", transparent: true }), 0, 1.03, 0);
    ring.rotation.x = Math.PI / 2;
    return {
      object: group(shell, head, ...legs, ...sticks, ring),
      update: ({ action, t }) => {
        const hit = action === "beat" ? Math.max(0, Math.sin(t * 8)) : 0;
        sticks.forEach((k, i) => (k.rotation.x = -0.9 - (i ? hit : Math.max(0, -Math.sin(t * 8))) * 0.5));
        ring.visible = action === "beat";
        const k = (t * 1.3) % 1;
        ring.scale.setScalar(1 + k * 1.2);
        (ring.material as THREE.MeshBasicMaterial).opacity = 1 - k;
      },
    };
  },
  oildrum: (options) => {
    const n = count(options, 1);
    const drum = (i: number) => {
      const c = ["#2d6a8f", "#3a7d44", "#8f2d2d"][i % 3];
      const g = group(cyl(0.35, 0.35, 1, std(c, { metalness: 0.5, roughness: 0.4 }), 0, 0.5, 0, 24), mesh(new THREE.TorusGeometry(0.355, 0.02, 6, 30), metal("#999"), 0, 0.33, 0), mesh(new THREE.TorusGeometry(0.355, 0.02, 6, 30), metal("#999"), 0, 0.67, 0));
      g.children[1].rotation.x = g.children[2].rotation.x = Math.PI / 2;
      g.position.set((i % 3) * 0.8 - (n > 1 ? 0.8 : 0), 0, Math.floor(i / 3) * 0.8);
      return g;
    };
    const drums = Array.from({ length: n }, (_, i) => drum(i));
    return { object: group(...drums), update: ({ action, bt }) => { const last = drums[drums.length - 1]; if (n > 1) { last.rotation.z = action === "roll" ? Math.PI / 2 : 0; last.position.x = action === "roll" ? 1.6 + (bt % 4) * 0.4 : (drums.length - 1) % 3 * 0.8 - 0.8; last.position.y = action === "roll" ? 0.35 : 0; } } };
  },
  stage: () => {
    const floor = box(4, 0.4, 2.2, std("#6b3e26"), 0, 0.2, 0);
    const back = box(4.4, 2.8, 0.1, std("#3a1020"), 0, 1.8, -1.1);
    const curtainMat = std("#a4161a", { roughness: 0.9 });
    const left = box(0.9, 2.8, 0.15, curtainMat, -1.7, 1.8, -0.8);
    const right = box(0.9, 2.8, 0.15, curtainMat, 1.7, 1.8, -0.8);
    const arch = box(4.4, 0.4, 0.2, std("#d4a72c", { metalness: 0.6 }), 0, 3.25, -0.8);
    const spot = new THREE.SpotLight("#fff2cc", 18, 8, 0.4, 0.5);
    spot.position.set(0, 4, 2);
    return { object: group(floor, back, left, right, arch, spot, spot.target), update: ({ t }) => { left.position.x = -1.7 - Math.sin(t * 0.3) * 0.05; right.position.x = 1.7 + Math.sin(t * 0.3) * 0.05; } };
  },
  building: (options) => {
    const color = String(options.color ?? "#8a9bb5");
    const tower = box(1.2, 2.6, 1.2, std(color), 0, 1.3, 0);
    const windows = group(...Array.from({ length: 12 }, (_, i) => box(0.22, 0.25, 0.02, std("#ffe08a", { emissive: "#55441a" }), -0.3 + (i % 3) * 0.3, 0.6 + Math.floor(i / 3) * 0.55, 0.61)));
    return { object: group(tower, windows) };
  },
  bond: () => {
    const mat = std("#4caf50");
    const line = cyl(0.08, 0.08, 2.8, mat, 0, 0, 0, 10);
    line.rotation.z = Math.PI / 2;
    const crack = group(cone(0.12, 0.3, std("#b71c1c"), -0.1, 0, 0, 3), cone(0.12, 0.3, std("#b71c1c"), 0.1, 0, 0, 3));
    crack.children[1].rotation.z = Math.PI;
    return {
      object: group(line, crack),
      update: ({ action, bt }) => {
        const k = action === "sour" ? ease(bt / 4) : 0;
        mat.color.lerpColors(new THREE.Color("#4caf50"), new THREE.Color("#c0392b"), k);
        line.position.y = -k * 0.35;
        line.scale.y = 1 - k * 0.15;
        crack.visible = k > 0.7;
      },
    };
  },
  chart: () => {
    const bars = [0.6, 1.2, 0.8, 1.5, 0.7].map((h, i) => box(0.3, h, 0.3, std("#4a7fc1"), -0.8 + i * 0.4, h / 2, 0));
    return { object: group(...bars) };
  },
  flame: () => {
    const flame = cone(0.4, 1.1, std("#ff8c1a", { emissive: "#ff5500", emissiveIntensity: 0.7 }), 0, 0.55, 0, 12);
    return { object: flame, update: ({ t }) => (flame.scale.y = 1 + Math.sin(t * 9) * 0.08) };
  },
};

function music(object: THREE.Object3D, x: number, y: number): Model {
  const notes = particles(10, "#ffd166", 0.13);
  return {
    object: group(object, notes),
    update: ({ action, t }) => {
      notes.visible = action === "play" || action === "shine";
      if (notes.visible) setParticles(notes, (i) => { const k = (t * 0.5 + i / 10) % 1; return [x + k * 1.2, y + Math.sin(i + t * 2) * 0.25 + k * 0.6, Math.cos(i) * 0.2]; });
    },
  };
}

Object.assign(builders, moreBuilders);

export function buildModel(kind: string, options: Options = {}): Model {
  const builder = builders[kind];
  if (!builder) throw new Error("Unknown model kind " + kind);
  return builder(options);
}
export const builtKinds = Object.keys(builders);

/** Release every geometry, material and texture under an object. */
export function disposeObject(root: THREE.Object3D) {
  root.traverse((node) => {
    const m = node as THREE.Mesh;
    m.geometry?.dispose();
    const materials = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
    for (const material of materials) {
      for (const value of Object.values(material)) if (value instanceof THREE.Texture) value.dispose();
      material.dispose();
    }
  });
}
