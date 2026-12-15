// Canvas 2D animations for abstract meanings: charts, particles and relationship diagrams.
export interface Palette {
  ink: string;
  muted: string;
  accent: string;
  paper: string;
  good: string;
  bad: string;
  warn: string;
}
type Draw = (ctx: CanvasRenderingContext2D, o: { w: number; h: number; t: number; bt: number; beat: number; labels: Record<string, string>; c: Palette }) => void;

const clamp = (x: number) => Math.max(0, Math.min(1, x));
const ease = (x: number) => { x = clamp(x); return x * x * (3 - 2 * x); };
function text(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, color: string, size = 15, align: CanvasTextAlign = "center", weight = "600") {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px "Segoe UI", "Microsoft YaHei", sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillText(s, x, y);
}
function dot(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}
function personIcon(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, color: string) {
  dot(ctx, x, y - s * 0.9, s * 0.35, color);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, s * 0.5, s * 0.45, 0, Math.PI, 0);
  ctx.fill();
}
function axes(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, c: Palette, label: string) {
  ctx.strokeStyle = c.muted;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x0, y1);
  ctx.lineTo(x0, y0);
  ctx.lineTo(x1, y0);
  ctx.stroke();
  text(ctx, label, x0 + 6, y1 - 12, c.muted, 13, "left");
}

const kinds: Record<string, Draw> = {
  estimate: (ctx, { w, h, t, bt, labels, c }) => {
    const y = h * 0.55, x0 = w * 0.1, x1 = w * 0.9;
    ctx.strokeStyle = c.muted; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke();
    for (let i = 0; i <= 10; i++) { const x = x0 + (i / 10) * (x1 - x0); ctx.beginPath(); ctx.moveTo(x, y - 6); ctx.lineTo(x, y + 6); ctx.stroke(); }
    const exact = x0 + 0.63 * (x1 - x0);
    ctx.strokeStyle = c.ink; ctx.beginPath(); ctx.moveTo(exact, y - 30); ctx.lineTo(exact, y + 30); ctx.stroke();
    text(ctx, labels.exact ?? "", exact, y + 46, c.ink, 13);
    const k = ease(bt / 2), wide = (1 - k * 0.5) * (x1 - x0) * 0.25;
    ctx.fillStyle = "rgba(244,162,97,0.3)"; ctx.fillRect(exact - wide + Math.sin(t * 2) * 4, y - 22, wide * 2, 44);
    text(ctx, labels.guess ?? "", exact, y - 46, c.warn, 18);
  },
  offset: (ctx, { w, h, t, beat, labels, c }) => {
    axes(ctx, w * 0.1, h * 0.85, w * 0.92, h * 0.1, c, "");
    const line = (fn: (x: number) => number, color: string) => { ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.beginPath(); for (let i = 0; i <= 60; i++) { const x = i / 60; const px = w * 0.1 + x * w * 0.82, py = h * 0.47 - fn(x) * h * 0.3; if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); } ctx.stroke(); };
    const risk = (x: number) => Math.sin(x * 9 + t * 0.6) * 0.8;
    line(risk, c.bad);
    text(ctx, labels.a ?? "", w * 0.2, h * 0.1, c.bad, 14);
    if (beat >= 1 || t > 2) {
      line((x) => -risk(x) * 0.7, c.good);
      line((x) => risk(x) * 0.3, c.accent);
      text(ctx, labels.b ?? "", w * 0.5, h * 0.1, c.good, 14);
      text(ctx, "= 风险降低，不是消除", w * 0.78, h * 0.1, c.accent, 13);
    }
  },
  crumble: (ctx, { w, h, bt, beat, labels, c }) => {
    const k = beat >= 1 ? ease(bt / 2) : ease((bt - 1) / 2);
    const x = w / 2, y = h * 0.45, s = Math.min(w, h) * 0.3;
    for (let i = 0; i < 64; i++) {
      const gx = (i % 8) / 8, gy = Math.floor(i / 8) / 8;
      const px = x - s / 2 + gx * s + Math.sin(i * 7) * k * 60, py = y - s / 2 + gy * s + k * k * (h * 0.4 - gy * s) + Math.cos(i * 3) * k * 10;
      ctx.fillStyle = "#e9d8a6"; ctx.fillRect(px, py, s / 8 - 1, s / 8 - 1);
    }
    text(ctx, k < 0.3 ? labels.whole ?? "" : labels.bits ?? "", x, h * 0.08, c.ink, 16);
  },
  infer: (ctx, { w, h, bt, labels, c }) => {
    for (let i = 0; i < 3; i++) { const x = w * 0.12, y = h * (0.28 + i * 0.2); ctx.fillStyle = c.paper; ctx.fillRect(x, y - 16, w * 0.22, 32); text(ctx, "🔍 clue " + (i + 1), x + w * 0.11, y, c.ink, 13); ctx.strokeStyle = c.muted; ctx.beginPath(); ctx.moveTo(x + w * 0.22, y); ctx.lineTo(w * 0.5, h * 0.48); ctx.stroke(); }
    text(ctx, labels.clues ?? "", w * 0.23, h * 0.12, c.muted, 13);
    const k = ease(bt / 2);
    ctx.fillStyle = c.paper; ctx.fillRect(w * 0.55, h * 0.4, w * 0.35, 30);
    ctx.fillStyle = c.warn; ctx.fillRect(w * 0.55, h * 0.4, w * 0.35 * 0.8 * k, 30);
    text(ctx, labels.guess ?? "", w * 0.725, h * 0.32, c.warn, 15);
    text(ctx, labels.sure ?? "", w * 0.725, h * 0.62, c.bad, 14);
  },
  zone: (ctx, { w, h, t, beat, labels, c }) => {
    const x = w / 2, y = h * 0.52;
    const rings = beat >= 1 ? 4 : 1;
    for (let i = rings; i >= 1; i--) { const r = Math.max(1, i * Math.min(w, h) * 0.1 + Math.sin(t * 2 + i) * 3); ctx.fillStyle = `rgba(51,92,190,${0.08 + 0.05 * (rings - i)})`; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
    dot(ctx, x, y, 12, c.accent);
    text(ctx, labels.centre ?? "", x, y + 28, c.ink, 13);
    if (beat >= 1) text(ctx, labels.ring ?? "", x, y - Math.min(w, h) * 0.45, c.accent, 16);
  },
  veto: (ctx, { w, h, bt, labels, c }) => {
    const x = w * 0.3, y = h * 0.12, pw = w * 0.4, ph = h * 0.72;
    ctx.fillStyle = c.paper; ctx.fillRect(x, y, pw, ph);
    text(ctx, labels.plan ?? "", x + pw / 2, y + 30, c.ink, 16);
    for (let i = 0; i < 6; i++) { ctx.fillStyle = c.muted; ctx.fillRect(x + 20, y + 60 + i * 26, pw - 40, 6); }
    const k = ease((bt - 1) / 0.4);
    if (k > 0) {
      ctx.save(); ctx.translate(x + pw / 2, y + ph * 0.6); ctx.rotate(-0.2); ctx.scale(2 - k, 2 - k);
      ctx.strokeStyle = c.bad; ctx.lineWidth = 4; ctx.strokeRect(-90, -28, 180, 56);
      text(ctx, labels.stamp ?? "", 0, 0, c.bad, 22);
      ctx.restore();
    }
  },
  unite: (ctx, { w, h, bt, beat, labels, c }) => {
    const members = (labels.members ?? "").split(";").filter(Boolean);
    const k = beat >= 1 ? 1 : ease(bt / 2.5);
    const topY = h * 0.22;
    ctx.fillStyle = c.accent; ctx.beginPath(); ctx.roundRect(w / 2 - 90, topY - 24, 180, 48, 14); ctx.fill();
    text(ctx, labels.top ?? "", w / 2, topY, "#fff", 17);
    members.forEach((m, i) => {
      const tx = w * (0.15 + (i / Math.max(1, members.length - 1)) * 0.7), ty = h * 0.72;
      const sx = i % 2 ? w * 0.05 : w * 0.95;
      const x = sx + (tx - sx) * k, y = h * 0.9 + (ty - h * 0.9) * k;
      if (k > 0.9) { ctx.strokeStyle = c.muted; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y - 24); ctx.lineTo(w / 2, topY + 24); ctx.stroke(); }
      ctx.fillStyle = c.paper; ctx.beginPath(); ctx.roundRect(x - 50, y - 20, 100, 40, 10); ctx.fill();
      text(ctx, m, x, y, c.ink, 13);
    });
  },
  signal: (ctx, { w, h, t, labels, c }) => {
    const ax = w * 0.15, bx = w * 0.85, y = h * 0.55;
    ctx.strokeStyle = "#e5989b"; ctx.lineWidth = 16; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(ax, y); ctx.bezierCurveTo(w * 0.35, h * 0.2, w * 0.65, h * 0.9, bx, y); ctx.stroke(); ctx.lineCap = "butt";
    dot(ctx, ax, y, 26, c.warn); dot(ctx, bx, y, 30, c.bad);
    text(ctx, labels.from_ ?? "", ax, y + 46, c.ink, 14); text(ctx, labels.to ?? "", bx, y + 50, c.ink, 14);
    for (let i = 0; i < 5; i++) {
      const k = (t * 0.3 + i / 5) % 1, q = 1 - k;
      const x = q * q * q * ax + 3 * q * q * k * w * 0.35 + 3 * q * k * k * w * 0.65 + k * k * k * bx;
      const yy = q * q * q * y + 3 * q * q * k * h * 0.2 + 3 * q * k * k * h * 0.9 + k * k * k * y;
      dot(ctx, x, yy, 7, c.accent);
    }
    if ((t * 0.3) % 1 > 0.85) text(ctx, "!", bx, y - 50, c.bad, 22);
  },
  pie: (ctx, { w, h, bt, beat, labels, c }) => {
    const x = w * 0.38, y = h * 0.52, r = Math.min(w, h) * 0.3;
    for (let i = 0; i < 8; i++) {
      const out = i === 0 ? ease(bt / 1.5) * 24 : 0;
      const a0 = (i / 8) * Math.PI * 2 - Math.PI / 2, a1 = a0 + Math.PI / 4, mid = (a0 + a1) / 2;
      ctx.fillStyle = i === 0 ? c.warn : c.paper; ctx.strokeStyle = c.muted;
      ctx.beginPath(); ctx.moveTo(x + Math.cos(mid) * out, y + Math.sin(mid) * out); ctx.arc(x + Math.cos(mid) * out, y + Math.sin(mid) * out, r, a0, a1); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    text(ctx, labels.frac ?? "", w * 0.78, h * 0.4, c.warn, 34);
    if (beat >= 1 || bt > 2) text(ctx, labels.note ?? "", w * 0.78, h * 0.62, c.ink, 15);
  },
  leap: (ctx, { w, h, bt, labels, c }) => {
    axes(ctx, w * 0.1, h * 0.85, w * 0.92, h * 0.1, c, "");
    const bars = [0.18, 0.22, 0.25, 0.28, 0.8];
    bars.forEach((v, i) => {
      const k = ease(bt / 0.6 - i * 0.4);
      ctx.fillStyle = i === 4 ? c.good : c.muted;
      const bh = v * h * 0.7 * k;
      ctx.fillRect(w * 0.15 + i * w * 0.15, h * 0.85 - bh, w * 0.1, bh);
    });
    text(ctx, labels.before ?? "", w * 0.36, h * 0.92, c.muted, 13);
    if (bt > 2) { text(ctx, labels.after ?? "", w * 0.8, h * 0.08, c.good, 16); ctx.strokeStyle = c.good; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(w * 0.62, h * 0.6); ctx.quadraticCurveTo(w * 0.7, h * 0.05, w * 0.78, h * 0.2); ctx.stroke(); }
  },
  turn: (ctx, { w, h, bt, labels, c }) => {
    const k = ease(bt / 3);
    ctx.strokeStyle = c.accent; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(w * 0.08, h * 0.6);
    const steps = 50;
    let px = 0, py = 0;
    for (let i = 0; i <= steps * k; i++) {
      const x = i / steps;
      px = w * 0.08 + x * w * 0.84;
      py = x < 0.6 ? h * 0.6 - x * h * 0.1 : h * 0.54 - Math.sin((x - 0.6) / 0.4 * Math.PI) * h * 0.4 + (x - 0.6) * h * 0.6;
      ctx.lineTo(px, py);
    }
    ctx.stroke();
    dot(ctx, px, py, 9, c.bad);
    text(ctx, labels.start ?? "", w * 0.2, h * 0.7, c.ink, 14);
    if (k > 0.65) text(ctx, "⟲ " + (labels.end ?? ""), w * 0.75, h * 0.12, c.bad, 16);
  },
  deviate: (ctx, { w, h, t, bt, beat, labels, c }) => {
    const y = h * 0.5;
    ctx.strokeStyle = c.muted; ctx.setLineDash([8, 6]); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(w * 0.05, y); ctx.lineTo(w * 0.95, y); ctx.stroke(); ctx.setLineDash([]);
    text(ctx, labels.norm ?? "", w * 0.12, y - 18, c.muted, 13, "left");
    for (let i = 0; i < 6; i++) dot(ctx, w * 0.1 + (((t * 0.15 + i / 6) % 1) * w * 0.8), y, 7, c.accent);
    const k = beat >= 1 ? 1 : ease(bt / 2.5);
    const x = w * 0.3 + k * w * 0.4, dy = k * k * h * 0.3;
    ctx.strokeStyle = c.bad; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(w * 0.3, y); ctx.quadraticCurveTo(w * 0.5, y, x, y + dy); ctx.stroke();
    dot(ctx, x, y + dy, 9, c.bad);
    if (k > 0.5) text(ctx, labels.off ?? "", x + 20, y + dy, c.bad, 15, "left");
  },
  rescue: (ctx, { w, h, bt, beat, labels, c }) => {
    const pitTop = h * 0.5;
    ctx.fillStyle = "#3d405b"; ctx.fillRect(w * 0.35, pitTop, w * 0.3, h * 0.45);
    ctx.fillStyle = "#cdb98f"; ctx.fillRect(0, pitTop, w * 0.35, h * 0.5); ctx.fillRect(w * 0.65, pitTop, w * 0.35, h * 0.5);
    const k = beat >= 1 ? ease(bt / 2) : 0;
    const py = h * 0.85 - k * (h * 0.85 - pitTop + 4);
    personIcon(ctx, w / 2, py, 22, c.bad);
    ctx.strokeStyle = "#b08968"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(w * 0.72, pitTop - 30); ctx.lineTo(w / 2 + 10, py - 30); ctx.stroke();
    personIcon(ctx, w * 0.75, pitTop - 4, 24, c.accent);
    text(ctx, labels.who ?? "", w / 2, h * 0.94, "#fff", 13);
    text(ctx, labels.help ?? "", w * 0.78, pitTop - 60, c.good, 15);
  },
  curb: (ctx, { w, h, bt, beat, labels, c }) => {
    axes(ctx, w * 0.1, h * 0.85, w * 0.92, h * 0.12, c, labels.line ?? "");
    const k = ease(bt / 3);
    ctx.strokeStyle = c.bad; ctx.lineWidth = 3; ctx.beginPath();
    const steps = 60;
    for (let i = 0; i <= steps * k; i++) {
      const x = i / steps;
      const tamed = beat >= 1 && x > 0.5;
      const y = tamed ? 0.55 + Math.sin(x * 20) * 0.01 : x < 0.5 ? x * 1.1 : 0.55 + (x - 0.5) * 1.2;
      const px = w * 0.1 + x * w * 0.8, py = h * 0.85 - y * h * 0.65;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      if (tamed) ctx.strokeStyle = c.good;
    }
    ctx.stroke();
    if (beat >= 1 && k > 0.6) { text(ctx, labels.flat ?? "", w * 0.75, h * 0.3, c.good, 16); text(ctx, "⟵ tame", w * 0.5, h * 0.42, c.good, 14); }
  },
  tedium: (ctx, { w, h, t, labels, c }) => {
    const rows = 7;
    for (let i = 0; i < rows; i++) {
      const y = h * 0.18 + i * h * 0.09;
      ctx.fillStyle = i % 2 ? c.paper : "transparent"; ctx.fillRect(w * 0.1, y, w * 0.45, h * 0.08);
      for (let j = 0; j < 4; j++) { ctx.fillStyle = c.muted; ctx.fillRect(w * 0.12 + j * w * 0.1, y + h * 0.03, w * 0.07, 4); }
      const checked = (t * 0.6) % rows > i;
      text(ctx, checked ? "✓" : "·", w * 0.53, y + h * 0.04, checked ? c.good : c.muted, 14);
    }
    const cx = w * 0.77, cy = h * 0.48, r = Math.min(w, h) * 0.17;
    ctx.strokeStyle = c.ink; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    const a = t * 0.15 - Math.PI / 2;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * r * 0.8, cy + Math.sin(a) * r * 0.8); ctx.stroke();
    text(ctx, labels.rows ?? "", w * 0.32, h * 0.1, c.ink, 14);
    text(ctx, labels.clock ?? "", cx, cy + r + 24, c.muted, 14);
  },
  trivial: (ctx, { w, h, t, bt, beat, labels, c }) => {
    const x = w * 0.3, y = h * 0.6;
    dot(ctx, x, y, 6, c.muted);
    text(ctx, labels.thing ?? "", x, y + 24, c.ink, 13);
    const k = ease(bt / 2) * (beat >= 1 ? 0.4 : 1);
    ctx.strokeStyle = c.accent; ctx.lineWidth = 4;
    const lx = x + 70 * k, ly = y - 70 * k, lr = 30 + 40 * k;
    ctx.beginPath(); ctx.arc(lx + 60, ly - 30, lr, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(lx + 60 - lr * 0.7, ly - 30 + lr * 0.7); ctx.lineTo(lx + 20, ly + 20); ctx.stroke();
    dot(ctx, lx + 60, ly - 30, 6 + 20 * k, c.warn);
    text(ctx, labels.big ?? "", w * 0.75, h * 0.2 + Math.sin(t * 2) * 3, c.warn, 16);
  },
  vacuum: (ctx, { w, h, t, bt, labels, c }) => {
    const x = w * 0.35, y = h * 0.2, bw = w * 0.3, bh = h * 0.6;
    for (let i = 0; i < 40; i++) {
      const k = ease(bt / 3 - (i % 10) * 0.05);
      const inside = [x + ((i * 53) % 100) / 100 * bw, y + ((i * 31) % 100) / 100 * bh];
      const outside = [i % 2 ? w * 0.08 + ((i * 17) % 40) : w * 0.78 + ((i * 23) % 60), h * 0.2 + ((i * 41) % 100) / 100 * h * 0.6];
      dot(ctx, inside[0] + (outside[0] - inside[0]) * k + Math.sin(t * 3 + i) * 2, inside[1] + (outside[1] - inside[1]) * k, 4, c.muted);
    }
    ctx.strokeStyle = c.accent; ctx.lineWidth = 3; ctx.strokeRect(x, y, bw, bh);
    text(ctx, labels.inside ?? "", x + bw / 2, y + bh / 2, c.accent, 20);
    text(ctx, labels.outside ?? "", w * 0.12, h * 0.12, c.muted, 13);
  },
  cut: (ctx, { w, h, bt, labels, c }) => {
    const items = (labels.items ?? "").split(";");
    items.forEach((item, i) => {
      const y = h * 0.25 + i * h * 0.18, hit = item === labels.hit;
      ctx.fillStyle = c.paper; ctx.fillRect(w * 0.25, y - 22, w * 0.5, 44);
      text(ctx, item, w * 0.3, y, hit && bt > 1.2 ? c.muted : c.ink, 16, "left");
      if (hit) {
        const k = ease((bt - 1) / 0.6);
        ctx.strokeStyle = c.bad; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(w * 0.27, y); ctx.lineTo(w * 0.27 + w * 0.46 * k, y); ctx.stroke();
        if (k >= 1) text(ctx, "✕ axed", w * 0.82, y, c.bad, 16);
      }
    });
  },
  render: (ctx, { w, h, t, bt, beat, labels, c }) => {
    const cx = w / 2, cy = h * 0.5, r = Math.min(w, h) * 0.25;
    const k = beat >= 1 ? ease(bt / 2) : 0;
    const pts = Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2 + t * 0.4; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.5 + Math.sin(i * 1.7) * r * 0.4]; });
    if (k > 0) { const g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, 10, cx, cy, r * 1.1); g.addColorStop(0, "#ffe8cc"); g.addColorStop(1, "#e76f51"); ctx.globalAlpha = k; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; }
    ctx.strokeStyle = c.accent; ctx.lineWidth = 1.5; ctx.globalAlpha = 1 - k * 0.8;
    pts.forEach((p, i) => pts.forEach((q, j) => { if (j > i && (j - i) % 4 === 1) { ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.stroke(); } }));
    ctx.globalAlpha = 1;
    text(ctx, k > 0.5 ? labels.shade ?? "" : labels.wire ?? "", cx, h * 0.92, c.ink, 15);
  },
  loophole: (ctx, { w, h, t, labels, c }) => {
    const x = w * 0.5;
    ctx.fillStyle = c.muted;
    ctx.fillRect(x - 8, h * 0.1, 16, h * 0.38);
    ctx.fillRect(x - 8, h * 0.58, 16, h * 0.32);
    text(ctx, labels.rule ?? "", x, h * 0.06, c.ink, 14);
    for (let i = 0; i < 6; i++) { const y = h * 0.15 + i * h * 0.13; if (y > h * 0.45 && y < h * 0.6) continue; const k = ((t * 0.4 + i / 6) % 1); dot(ctx, w * 0.1 + k * (x - w * 0.1 - 14), y, 7, c.bad); }
    const k = (t * 0.35) % 1;
    dot(ctx, w * 0.1 + k * w * 0.8, h * 0.53, 8, c.good);
    text(ctx, labels.slip ?? "", w * 0.75, h * 0.53, c.good, 15);
  },
  network: (ctx, { w, h, t, bt, labels, c }) => {
    const nodes = [[0.2, 0.3], [0.5, 0.2], [0.8, 0.32], [0.3, 0.72], [0.7, 0.75], [0.5, 0.5]].map(([x, y]) => [x * w, y * h]);
    const links = [[0, 5], [1, 5], [2, 5], [3, 5], [4, 5], [0, 1], [1, 2], [3, 4]];
    links.forEach(([a, b], i) => {
      if (bt < i * 0.25) return;
      ctx.strokeStyle = c.muted; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(nodes[a][0], nodes[a][1]); ctx.lineTo(nodes[b][0], nodes[b][1]); ctx.stroke();
      const k = (t * 0.5 + i / links.length) % 1;
      dot(ctx, nodes[a][0] + (nodes[b][0] - nodes[a][0]) * k, nodes[a][1] + (nodes[b][1] - nodes[a][1]) * k, 4, c.accent);
    });
    nodes.forEach(([x, y], i) => personIcon(ctx, x, y + 10, 16, i === 5 ? c.accent : c.muted));
    [labels.a, labels.b, labels.c].forEach((l, i) => l && text(ctx, l, w * (0.25 + i * 0.25), h * 0.94, c.ink, 14));
  },
  shortfall: (ctx, { w, h, bt, labels, c }) => {
    const base = h * 0.85, top = h * 0.18, need = 0.8, have = 0.5 * ease(bt / 2);
    const y = (v: number) => base - (base - top) * v;
    ctx.fillStyle = c.paper; ctx.fillRect(w * 0.4, y(need), w * 0.2, base - y(need));
    ctx.fillStyle = c.warn; ctx.fillRect(w * 0.4, y(have), w * 0.2, base - y(have));
    ctx.strokeStyle = c.bad; ctx.setLineDash([6, 5]); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(w * 0.3, y(need)); ctx.lineTo(w * 0.7, y(need)); ctx.stroke(); ctx.setLineDash([]);
    text(ctx, labels.need ?? "", w * 0.74, y(need), c.bad, 14, "left");
    text(ctx, labels.have ?? "", w * 0.26, y(have), c.ink, 14, "right");
    if (bt > 2) text(ctx, "↑ 不足 deficient", w / 2, (y(need) + y(have)) / 2, c.bad, 15);
  },
  sharp: (ctx, { w, h, t, beat, labels, c }) => {
    const ox = w * 0.18, oy = h * 0.78;
    ctx.strokeStyle = c.ink; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(ox + w * 0.3, oy); ctx.lineTo(ox, oy); ctx.lineTo(ox + w * 0.25, oy - h * 0.35); ctx.stroke();
    ctx.strokeStyle = c.accent; ctx.beginPath(); ctx.arc(ox, oy, 40, -0.95, 0); ctx.stroke();
    text(ctx, labels.angle ?? "", ox + w * 0.12, oy + 22, c.ink, 14);
    const sx = w * 0.72, sy = h * 0.5, pulse = 1 + Math.sin(t * 6) * 0.15;
    ctx.fillStyle = beat >= 1 ? c.accent : c.bad;
    ctx.beginPath();
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, r = (i % 2 ? 22 : 60) * pulse; ctx.lineTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r); }
    ctx.fill();
    text(ctx, labels.pain ?? "", sx, sy + 86, c.ink, 15);
  },
  scam: (ctx, { w, h, t, beat, labels, c }) => {
    const x = w * 0.3, y = h * 0.15, pw = w * 0.4, ph = h * 0.7;
    ctx.fillStyle = "#1d2733"; ctx.beginPath(); ctx.roundRect(x, y, pw, ph, 18); ctx.fill();
    ctx.fillStyle = c.paper; ctx.fillRect(x + 10, y + 30, pw - 20, ph - 60);
    text(ctx, "🏦 " + (labels.bank ?? ""), x + pw / 2, y + 60, c.ink, 14);
    ctx.fillStyle = c.accent; ctx.beginPath(); ctx.roundRect(x + 30, y + ph * 0.45, pw - 60, 40, 10); ctx.fill();
    text(ctx, labels.link ?? "", x + pw / 2, y + ph * 0.45 + 20, "#fff", 14);
    if (beat >= 1 || Math.sin(t * 2) > 0) {
      ctx.strokeStyle = c.bad; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(x + pw / 2, y + ph * 0.45 + 20, 70, 0, Math.PI * 2); ctx.stroke();
      text(ctx, "⚠ fraud", x + pw + 50, y + ph * 0.45 + 20, c.bad, 18);
    }
  },
  fragile: (ctx, { w, h, t, labels, c }) => {
    const x = w / 2, y = h * 0.55, sway = Math.sin(t * 1.5) * 0.06;
    ctx.save(); ctx.translate(x, y); ctx.rotate(sway);
    ctx.fillStyle = "rgba(160,200,230,0.6)"; ctx.strokeStyle = c.accent; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-40, -90); ctx.lineTo(40, -90); ctx.lineTo(25, 40); ctx.lineTo(-25, 40); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = c.bad; ctx.beginPath(); ctx.moveTo(-10, -60); ctx.lineTo(5, -30); ctx.lineTo(-5, -10); ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = c.muted; ctx.beginPath(); ctx.moveTo(w * 0.2, y + 42); ctx.lineTo(w * 0.8, y + 42); ctx.stroke();
    text(ctx, labels.item ?? "", x, h * 0.12, c.ink, 16);
    text(ctx, "⚠ " + (labels.warn ?? ""), x, y + 70, c.warn, 15);
  },
  deal: (ctx, { w, h, t, bt, beat, labels, c }) => {
    const ax = w * 0.15, bx = w * 0.85, mx = w / 2, y = h * 0.6;
    personIcon(ctx, ax, y, 26, c.muted); personIcon(ctx, bx, y, 26, c.muted);
    personIcon(ctx, mx, y - 20, 30, c.accent);
    text(ctx, labels.a ?? "", ax, y + 30, c.ink, 13); text(ctx, labels.b ?? "", bx, y + 30, c.ink, 13); text(ctx, labels.mid ?? "", mx, y + 14, c.accent, 14);
    const k = beat >= 1 ? 1 : ease(bt / 3);
    ctx.strokeStyle = k >= 1 ? c.good : c.warn; ctx.lineWidth = 3; ctx.setLineDash(k >= 1 ? [] : [6, 6]);
    ctx.beginPath(); ctx.moveTo(ax + 30, y - 30); ctx.lineTo(ax + 30 + (mx - ax - 60) * k, y - 30); ctx.moveTo(bx - 30, y - 30); ctx.lineTo(bx - 30 - (bx - mx - 60) * k, y - 30); ctx.stroke(); ctx.setLineDash([]);
    if (k >= 1) text(ctx, "🤝 deal", mx, h * 0.2 + Math.sin(t * 3) * 3, c.good, 20);
  },
  cause: (ctx, { w, h, bt, beat, labels, c }) => {
    const y = h * 0.5;
    ctx.fillStyle = c.paper; ctx.beginPath(); ctx.roundRect(w * 0.06, y - 40, w * 0.3, 80, 12); ctx.fill();
    text(ctx, labels.cause ?? "", w * 0.21, y, c.ink, 15);
    const k = beat >= 1 ? 1 : ease(bt / 2);
    ctx.strokeStyle = c.accent; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(w * 0.38, y); ctx.lineTo(w * 0.38 + w * 0.22 * k, y); ctx.stroke();
    if (k > 0.95) { ctx.fillStyle = c.accent; ctx.beginPath(); ctx.moveTo(w * 0.62, y); ctx.lineTo(w * 0.59, y - 10); ctx.lineTo(w * 0.59, y + 10); ctx.fill(); }
    text(ctx, labels.word ?? "", w * 0.5, y - 26, c.accent, 18);
    ctx.globalAlpha = k;
    ctx.fillStyle = c.good; ctx.beginPath(); ctx.roundRect(w * 0.64, y - 40, w * 0.3, 80, 12); ctx.fill();
    text(ctx, labels.effect ?? "", w * 0.79, y, "#fff", 15);
    ctx.globalAlpha = 1;
  },
  fair: (ctx, { w, h, bt, beat, labels, c }) => {
    const heights = [0.3, 0.5, 0.7];
    const equitable = beat >= 1;
    const k = ease(bt / 1.5), base = h * 0.82;
    heights.forEach((need, i) => {
      const x = w * (0.22 + i * 0.28);
      const blocks = equitable ? 3 - i : 1;
      personIcon(ctx, x, base - need * h * 0.4 - blocks * 26 * k, 20, c.accent);
      ctx.fillStyle = equitable ? c.good : c.warn;
      for (let b = 0; b < blocks; b++) ctx.fillRect(x - 26, base - (b + 1) * 26 * k, 52, 24);
    });
    ctx.strokeStyle = c.muted; ctx.beginPath(); ctx.moveTo(w * 0.08, h * 0.24); ctx.lineTo(w * 0.92, h * 0.24); ctx.stroke();
    text(ctx, equitable ? labels.fair ?? "" : labels.equal ?? "", w / 2, h * 0.12, equitable ? c.good : c.warn, 17);
  },
  balance: (ctx, { w, h, bt, labels, c }) => {
    const k = ease(bt / 2.5), tilt = k * 0.22, cx = w / 2, cy = h * 0.42, arm = w * 0.3;
    ctx.strokeStyle = c.ink; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(cx, h * 0.85); ctx.lineTo(cx, cy); ctx.stroke();
    const lx = cx - Math.cos(tilt) * arm, ly = cy - Math.sin(tilt) * arm, rx = cx + Math.cos(tilt) * arm, ry = cy + Math.sin(tilt) * arm;
    ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(rx, ry); ctx.stroke();
    for (const [x, y, label, color, size] of [[lx, ly, labels.left, c.muted, 16], [rx, ry, labels.right, c.good, 26]] as const) {
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 40, y + 50); ctx.moveTo(x, y); ctx.lineTo(x + 40, y + 50); ctx.stroke();
      ctx.fillStyle = color; ctx.fillRect(x - 46, y + 50, 92, 8);
      dot(ctx, x, y + 50 - size, size, color);
      text(ctx, label ?? "", x, y + 82, c.ink, 14);
    }
    if (k >= 1) text(ctx, labels.verdict ?? "", cx, h * 0.14, c.good, 20);
  },
  burden: (ctx, { w, h, t, bt, beat, labels, c }) => {
    const x = w / 2, ground = h * 0.85;
    const k = ease(bt / 1.6);
    const squash = beat >= 1 ? 0.15 + Math.sin(t * 3) * 0.02 : 0.08 * k;
    personIcon(ctx, x, ground - 40 + squash * 40, 34 * (1 - squash * 0.4), c.accent);
    text(ctx, labels.who ?? "", x, ground + 18, c.ink, 14);
    const top = h * 0.12 + k * (ground - 130 - h * 0.12);
    ctx.fillStyle = "#8d6e4a"; ctx.fillRect(x - 70, top, 140, 50);
    text(ctx, labels.load ?? "", x, top + 25, "#fff", 15);
    ctx.strokeStyle = c.bad; ctx.lineWidth = 2;
    for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(x + i * 40, top - 26); ctx.lineTo(x + i * 40, top - 6); ctx.lineTo(x + i * 40 - 6, top - 12); ctx.moveTo(x + i * 40, top - 6); ctx.lineTo(x + i * 40 + 6, top - 12); ctx.stroke(); }
  },
  juggle: (ctx, { w, h, bt, beat, labels, c }) => {
    const sorted = beat >= 1;
    const items = 8;
    for (let i = 0; i < items; i++) {
      const target = sorted ? [w * 0.3 + (i % 4) * 70, h * 0.35 + Math.floor(i / 4) * 60] : [w * 0.2 + ((i * 97) % 300) + Math.sin(bt * 3 + i) * 10, h * 0.25 + ((i * 53) % 160) + Math.cos(bt * 2 + i) * 10];
      const visible = sorted || i < Math.min(items, 2 + Math.floor(bt * 2));
      if (!visible) continue;
      ctx.fillStyle = sorted ? c.good : i % 2 ? c.warn : c.bad;
      ctx.beginPath(); ctx.roundRect(target[0], target[1], 58, 40, 8); ctx.fill();
      text(ctx, sorted ? String(i + 1) : "任务", target[0] + 29, target[1] + 20, "#fff", 13);
    }
    text(ctx, sorted ? labels.plan ?? "" : labels.tasks ?? "", w / 2, h * 0.12, sorted ? c.good : c.bad, 17);
    personIcon(ctx, w * 0.12, h * 0.8, 24, c.accent);
  },
  leave: (ctx, { w, h, bt, beat, labels, c }) => {
    const n = 10, y = h * 0.55;
    const out = beat >= 1 ? 3 : 1;
    for (let i = 0; i < n; i++) {
      const leaving = i >= n - out;
      const k = leaving ? ease((bt - (i - (n - out)) * 0.6) / 2) : 0;
      personIcon(ctx, w * 0.1 + i * (w * 0.065) + k * w * 0.15, y + k * h * 0.25, 18, leaving ? c.bad : c.accent);
    }
    ctx.strokeStyle = c.muted; ctx.setLineDash([5, 5]); ctx.strokeRect(w * 0.06, y - 50, w * 0.6, 80); ctx.setLineDash([]);
    text(ctx, "school", w * 0.36, y - 64, c.muted, 13);
    if (beat >= 1) text(ctx, `${labels.rate ?? ""}: ${out}/${n}`, w * 0.82, h * 0.25, c.bad, 16);
  },
  calendar: (ctx, { w, h, bt, beat, labels, c }) => {
    const pages = [labels.a ?? "", labels.b ?? ""];
    pages.forEach((label, i) => {
      const on = i === 0 ? true : beat >= 1 || bt > 2;
      const x = w * (i ? 0.56 : 0.14), y = h * 0.2, pw = w * 0.3, ph = h * 0.6;
      ctx.globalAlpha = on ? 1 : 0.25;
      ctx.fillStyle = c.paper; ctx.fillRect(x, y, pw, ph);
      ctx.fillStyle = i ? c.good : c.warn; ctx.fillRect(x, y, pw, 34);
      text(ctx, label, x + pw / 2, y + 17, "#fff", 14);
      for (let d = 0; d < 20; d++) { ctx.fillStyle = c.muted; ctx.fillRect(x + 12 + (d % 5) * (pw - 24) / 5, y + 50 + Math.floor(d / 5) * (ph - 70) / 4, 12, 12); }
      ctx.globalAlpha = 1;
    });
  },
  ladder: (ctx, { w, h, bt, labels, c }) => {
    const items = [labels.top ?? "", ...(labels.items ?? "").split(";").filter(Boolean)];
    items.forEach((label, i) => {
      const k = ease(bt / 1.2 - i * 0.3);
      const bw = (w * 0.6) * (1 - i * 0.2), x = (w - bw) / 2, y = h * 0.18 + i * h * 0.22;
      ctx.globalAlpha = k;
      ctx.fillStyle = i === 0 ? c.accent : c.paper;
      ctx.beginPath(); ctx.roundRect(x, y, bw, h * 0.16, 10); ctx.fill();
      text(ctx, (i === 0 ? "★ " : "") + label, w / 2, y + h * 0.08, i === 0 ? "#fff" : c.ink, i === 0 ? 18 : 14);
      ctx.globalAlpha = 1;
    });
  },
  gap: (ctx, { w, h, t, bt, labels, c }) => {
    const k = ease(bt / 2);
    const left = w * 0.32 - k * w * 0.1, right = w * 0.68 + k * w * 0.1, y = h * 0.55;
    ctx.fillStyle = "#cdb98f";
    ctx.fillRect(0, y, left, h - y);
    ctx.fillRect(right, y, w - right, h - y);
    const grad = ctx.createLinearGradient(0, y, 0, h);
    grad.addColorStop(0, "#1f3b57"); grad.addColorStop(1, "#05111d");
    ctx.fillStyle = grad;
    ctx.fillRect(left, y, right - left, h - y);
    personIcon(ctx, left - 40, y - 4, 22, c.accent);
    personIcon(ctx, right + 40, y - 4, 22, c.bad);
    text(ctx, labels.left ?? "", left - 40, y - 52, c.ink, 14);
    text(ctx, labels.right ?? "", right + 40, y - 52, c.ink, 14);
    ctx.strokeStyle = c.warn; ctx.lineWidth = 2; ctx.setLineDash([6, 6]);
    ctx.beginPath(); ctx.moveTo(left + 6, y - 20); ctx.lineTo(right - 6, y - 20); ctx.stroke(); ctx.setLineDash([]);
    text(ctx, labels.mid ?? "", w / 2, y - 40 + Math.sin(t * 2) * 3, c.warn, 16);
  },
  collide: (ctx, { w, h, bt, labels, c }) => {
    const period = 2.4, k = (bt % period) / period;
    const hit = k > 0.45 && k < 0.7;
    const d = hit ? 0 : k < 0.45 ? (0.45 - k) / 0.45 : (k - 0.7) / 0.3 * 0.5;
    const r = Math.min(w, h) * 0.12, y = h * 0.55;
    const lx = w / 2 - r - d * w * 0.3, rx = w / 2 + r + d * w * 0.3;
    dot(ctx, lx, y, r, c.accent); dot(ctx, rx, y, r, c.bad);
    text(ctx, labels.left ?? "", lx, y, "#fff", 14);
    text(ctx, labels.right ?? "", rx, y, "#fff", 14);
    if (hit) {
      ctx.strokeStyle = c.warn; ctx.lineWidth = 3;
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; ctx.beginPath(); ctx.moveTo(w / 2 + Math.cos(a) * 10, y + Math.sin(a) * 10); ctx.lineTo(w / 2 + Math.cos(a) * 40, y + Math.sin(a) * 40); ctx.stroke(); }
      text(ctx, labels.hit ?? "", w / 2, y - r - 34, c.warn, 20);
    }
  },
  sound: (ctx, { w, h, t, labels, c }) => {
    const x = w * 0.22, y = h * 0.55;
    ctx.fillStyle = c.accent;
    ctx.beginPath(); ctx.moveTo(x - 30, y - 18); ctx.lineTo(x - 10, y - 18); ctx.lineTo(x + 14, y - 40); ctx.lineTo(x + 14, y + 40); ctx.lineTo(x - 10, y + 18); ctx.lineTo(x - 30, y + 18); ctx.fill();
    for (let i = 0; i < 6; i++) {
      const k = (t * 0.6 + i / 6) % 1;
      ctx.strokeStyle = `rgba(230,111,81,${1 - k})`; ctx.lineWidth = 4 - k * 2;
      ctx.beginPath(); ctx.arc(x + 14, y, 30 + k * w * 0.6, -0.6, 0.6); ctx.stroke();
    }
    text(ctx, labels.source ?? "", x - 8, y + 62, c.ink, 15);
    const bars = 12;
    for (let i = 0; i < bars; i++) {
      const level = 0.4 + 0.6 * Math.abs(Math.sin(t * 6 + i * 0.7));
      ctx.fillStyle = i > bars * 0.7 ? c.bad : c.good;
      ctx.fillRect(w * 0.62 + i * 14, h * 0.85 - level * h * 0.25, 10, level * h * 0.25);
    }
    text(ctx, labels.level ?? "", w * 0.62 + bars * 7, h * 0.92, c.muted, 13);
  },
  empathy: (ctx, { w, h, t, bt, beat, labels, c }) => {
    const ax = w * 0.3, bx = w * 0.7, y = h * 0.62;
    personIcon(ctx, ax, y, 30, c.muted);
    personIcon(ctx, bx, y + (beat >= 1 ? Math.sin(t * 3) * 3 : 0), 30, c.accent);
    text(ctx, labels.speaker ?? "", ax, y + 34, c.ink, 13);
    text(ctx, labels.listener ?? "", bx, y + 34, c.ink, 13);
    ctx.fillStyle = c.paper; ctx.strokeStyle = c.muted; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.roundRect(ax - 70, y - 120, 140, 50, 14); ctx.fill(); ctx.stroke();
    text(ctx, "……", ax, y - 95, c.muted, 18);
    if (beat >= 1 || bt > 2) {
      for (let i = 0; i < 4; i++) {
        const k = (t * 0.35 + i / 4) % 1;
        text(ctx, "♥", bx - k * (bx - ax), y - 60 - Math.sin(k * Math.PI) * 50, "#ff6b8b", 20 - k * 6);
      }
    }
  },
  luck: (ctx, { w, h, bt, labels, c }) => {
    const r = Math.min(w, h) * 0.28, x = w / 2, y = h / 2 + 10;
    const k = ease(bt / 2.5);
    ctx.fillStyle = c.paper;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = c.good;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k); ctx.fill();
    for (let i = 0; i < 4; i++) dot(ctx, x + Math.cos(i * 1.57 + Math.PI / 4) * r * 0.18, y + Math.sin(i * 1.57 + Math.PI / 4) * r * 0.18, r * 0.16, "#ffffffcc");
    text(ctx, `${labels.part ?? ""}`.replace("100", String(Math.round(k * 100))), x, y + r + 26, c.ink, 18);
    if (k >= 1) text(ctx, labels.whole ?? "", x, y - r - 22, c.accent, 18);
  },
  burn: (ctx, { w, h, t, bt, beat, labels, c }) => {
    const barX = w / 2 - 30, barW = 60, top = h * 0.18, bottom = h * 0.85;
    const intake = beat === 0 ? ease(bt / 3) : 1;
    const burned = beat >= 1 ? ease((bt - 0.5) / 4) * 0.6 : 0;
    const level = intake - burned;
    ctx.strokeStyle = c.muted; ctx.lineWidth = 2; ctx.strokeRect(barX, top, barW, bottom - top);
    const grad = ctx.createLinearGradient(0, bottom, 0, top);
    grad.addColorStop(0, "#ffb703"); grad.addColorStop(1, "#fb5607");
    ctx.fillStyle = grad;
    ctx.fillRect(barX + 2, bottom - (bottom - top) * level, barW - 4, (bottom - top) * level - 2);
    text(ctx, "kcal", barX + barW / 2, bottom + 18, c.muted, 13);
    for (let i = 0; i < 5; i++) {
      const k = (t * 0.5 + i / 5) % 1;
      if (beat === 0 || intake < 1) dot(ctx, w * 0.15 + k * (barX - w * 0.15), top + 40 + i * 22, 9, ["#e76f51", "#f4a261", "#e9c46a", "#90be6d", "#d4a373"][i]);
    }
    text(ctx, labels.in ?? "", w * 0.2, top - 6, c.ink, 14);
    if (beat >= 1) {
      const rx = w * 0.82 + Math.sin(t * 4) * 6;
      personIcon(ctx, rx, h * 0.6, 22, c.accent);
      for (let i = 0; i < 8; i++) { const k = (t * 0.8 + i / 8) % 1; dot(ctx, barX + barW + k * (rx - barX - barW - 30), top + 30 + Math.sin(i * 3 + t) * 20, 5 * (1 - k) + 2, "#fb5607"); }
      text(ctx, labels.out ?? "", w * 0.8, top - 6, c.ink, 14);
    }
  },
  minimum: (ctx, { w, h, bt, labels, c }) => {
    const base = h * 0.82, line = h * 0.6;
    const heights = [0.55, 0.45, 0.62, 0.5];
    heights.forEach((v, i) => {
      const x = w * 0.2 + i * w * 0.17;
      const target = base - line;
      const k = ease(bt / 3 - i * 0.15);
      const height = (h * v) * (1 - k) + (base - line) * k;
      ctx.fillStyle = k >= 1 ? c.accent : c.muted;
      ctx.fillRect(x, base - Math.max(height, target * k), w * 0.1, Math.max(height, target * k));
    });
    ctx.setLineDash([8, 6]); ctx.strokeStyle = c.bad; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(w * 0.12, line); ctx.lineTo(w * 0.9, line); ctx.stroke(); ctx.setLineDash([]);
    text(ctx, labels.line ?? "", w * 0.88, line - 14, c.bad, 14, "right");
  },
  sour: (ctx, { w, h, t, bt, beat, labels, c }) => {
    const ax = w * 0.25, bx = w * 0.75, y = h * 0.55;
    const k = beat >= 1 ? ease(bt / 4) : 0;
    const col = `rgb(${Math.round(76 + (192 - 76) * k)},${Math.round(175 - (175 - 57) * k)},${Math.round(80 - (80 - 43) * k)})`;
    ctx.strokeStyle = col; ctx.lineWidth = 8 - k * 4; ctx.lineCap = "round";
    const gap = k > 0.7 ? (k - 0.7) * 60 : 0;
    ctx.beginPath();
    for (let x = ax + 40; x <= w / 2 - gap; x += 4) ctx.lineTo(x, y + Math.sin(x / 12 + t * 5) * 8 * k);
    ctx.stroke();
    ctx.beginPath();
    for (let x = w / 2 + gap; x <= bx - 40; x += 4) ctx.lineTo(x, y + Math.sin(x / 12 + t * 5) * 8 * k);
    ctx.stroke();
    [ax, bx].forEach((x, i) => {
      dot(ctx, x, y, 38, i ? "#7c8fb0" : c.accent);
      text(ctx, i ? labels.b ?? "B" : labels.a ?? "A", x, y + 60, c.ink, 14);
      const mouth = 1 - 2 * k;
      ctx.strokeStyle = "#fff"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x - 12, y + 10); ctx.quadraticCurveTo(x, y + 10 + 10 * mouth, x + 12, y + 10); ctx.stroke();
      dot(ctx, x - 10, y - 8, 3.5, "#fff"); dot(ctx, x + 10, y - 8, 3.5, "#fff");
    });
    text(ctx, k > 0.5 ? labels.bad ?? "" : labels.good ?? "", w / 2, h * 0.22, k > 0.5 ? c.bad : c.good, 17);
  },
  spread: (ctx, { w, h, bt, labels, c }) => {
    const cx = w * 0.2, cy = h * 0.55;
    const team = Array.from({ length: 7 }, (_, i) => ({ x: w * 0.5 + (i % 4) * w * 0.12, y: h * 0.3 + Math.floor(i / 4) * h * 0.32 + (i % 2) * 18 }));
    dot(ctx, cx, cy, 16, c.bad);
    text(ctx, labels.seed ?? "", cx, cy + 34, c.ink, 13);
    team.forEach((p, i) => {
      const arrive = 0.8 + i * 0.45;
      const k = clamp((bt - i * 0.45) / 0.8);
      if (k > 0 && k < 1) text(ctx, "?", cx + (p.x - cx) * k, cy + (p.y - cy) * k - Math.sin(k * Math.PI) * 30, c.warn, 18, "center", "800");
      const doubt = bt > arrive;
      personIcon(ctx, p.x, p.y, 18, doubt ? c.warn : c.good);
      if (doubt) text(ctx, "?", p.x + 16, p.y - 28, c.warn, 16, "center", "800");
    });
    text(ctx, labels.team ?? "", w * 0.68, h * 0.9, c.muted, 13);
  },
  block: (ctx, { w, h, t, bt, labels, c }) => {
    const wall = ease(bt / 1.5);
    const wx = w * 0.55;
    for (let i = 0; i < 60; i++) {
      const k = (t * 0.25 + i / 60) % 1;
      let x = w * 0.08 + k * w * 0.85;
      const y = h * 0.5 + Math.sin(i * 7.3) * h * 0.3 * Math.min(1, k * 2);
      if (wall > 0.8 && x > wx - 8) x = wx - 8 - (i % 5) * 6;
      dot(ctx, x, y, 4, c.bad);
    }
    ctx.fillStyle = c.accent;
    ctx.fillRect(wx, h * 0.5 - h * 0.38 * wall, 12, h * 0.76 * wall);
    text(ctx, labels.spread ?? "", w * 0.22, h * 0.1, c.bad, 14);
    if (wall > 0.5) text(ctx, labels.barrier ?? "", wx + 6, h * 0.94, c.accent, 14);
  },
  filter: (ctx, { w, h, bt, labels, c }) => {
    const scores = [0.9, 0.3, 0.75, 0.2, 0.85, 0.35];
    const phase = bt % 7;
    scores.forEach((s, i) => {
      const x = w * 0.12 + i * w * 0.13, y0 = h * 0.25;
      const poor = s < 0.5;
      const k = poor ? ease((phase - 1.5 - i * 0.2) / 1.2) : 0;
      ctx.globalAlpha = 1 - k * 0.85;
      ctx.fillStyle = c.paper; ctx.strokeStyle = poor && k > 0 ? c.bad : c.muted; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(x, y0 + k * h * 0.45, w * 0.1, h * 0.35, 8); ctx.fill(); ctx.stroke();
      ctx.fillStyle = poor ? c.bad : c.good;
      ctx.fillRect(x + 8, y0 + k * h * 0.45 + h * 0.3 - h * 0.25 * s, w * 0.1 - 16, h * 0.25 * s);
      ctx.globalAlpha = 1;
    });
    text(ctx, labels.keep ?? "", w * 0.5, h * 0.12, c.good, 14);
    text(ctx, labels.drop ?? "", w * 0.5, h * 0.94, c.bad, 14);
  },
  wave: (ctx, { w, h, t, beat, labels, c }) => {
    const x0 = w * 0.08, x1 = w * 0.95, mid = h * 0.52;
    axes(ctx, x0, h * 0.88, x1, h * 0.1, c, labels.y ?? "");
    const amp = beat >= 1 ? h * 0.28 : h * 0.12;
    if (beat >= 1) {
      ctx.setLineDash([6, 6]); ctx.strokeStyle = c.muted;
      [mid - amp, mid + amp].forEach((y) => { ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke(); });
      ctx.setLineDash([]);
      text(ctx, labels.between ?? "", x1, mid - amp - 12, c.muted, 13, "right");
      text(ctx, labels.wide ?? "", x0 + 10, h * 0.94, c.accent, 14, "left");
    }
    ctx.strokeStyle = c.accent; ctx.lineWidth = 3; ctx.beginPath();
    for (let x = x0; x <= x1; x += 3) {
      const p = (x - x0) / 40 + t * 1.5;
      ctx.lineTo(x, mid - Math.sin(p) * amp * (0.7 + 0.3 * Math.sin(p * 0.37)));
    }
    ctx.stroke();
  },
  decline: (ctx, { w, h, bt, beat, labels, c }) => {
    const x0 = w * 0.08, x1 = w * 0.95;
    axes(ctx, x0, h * 0.88, x1, h * 0.1, c, labels.activity ?? "");
    const k = ease(bt / 3);
    if (beat >= 1) {
      ctx.fillStyle = "rgba(192,57,43,0.12)";
      ctx.fillRect(x0 + (x1 - x0) * 0.55, h * 0.1, (x1 - x0) * 0.45, h * 0.78);
      text(ctx, labels.zone ?? "", x0 + (x1 - x0) * 0.78, h * 0.16, c.bad, 14);
    }
    ctx.strokeStyle = c.accent; ctx.lineWidth = 3; ctx.beginPath();
    const end = beat === 0 ? k : 1;
    for (let i = 0; i <= 60 * end; i++) {
      const p = i / 60;
      const y = h * 0.3 + (p < 0.5 ? Math.sin(p * 20) * 8 : (p - 0.5) * h * 0.9 + Math.sin(p * 20) * 6);
      ctx.lineTo(x0 + (x1 - x0) * p, y);
    }
    ctx.stroke();
    if (beat >= 2) {
      text(ctx, labels.jobs ?? "", w * 0.2, h * 0.94, c.muted, 13);
      const n = Math.max(1, 6 - Math.floor(bt * 1.2));
      for (let i = 0; i < 6; i++) personIcon(ctx, w * 0.32 + i * 26, h * 0.95, 10, i < n ? c.good : "rgba(128,128,128,0.25)");
    }
  },
  repeat: (ctx, { w, h, t, labels, c }) => {
    const dx = w * 0.22, dy = h * 0.55, hx = w * 0.75, hy = h * 0.5;
    const beatK = (t * 1.6) % 1;
    ctx.fillStyle = "#b5223b"; ctx.fillRect(dx - 45, dy - 25, 90, 55);
    ctx.fillStyle = "#f5f0e6"; ctx.beginPath(); ctx.ellipse(dx, dy - 25, 45, 12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = c.accent; ctx.lineWidth = 3; ctx.globalAlpha = 1 - beatK;
    ctx.beginPath(); ctx.arc(dx, dy - 25, 50 + beatK * 50, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
    const fill = Math.min(1, (t % 12) / 9);
    ctx.fillStyle = c.paper; ctx.strokeStyle = c.muted; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(hx, hy, 60, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.save(); ctx.beginPath(); ctx.arc(hx, hy, 58, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = c.accent; ctx.globalAlpha = 0.35; ctx.fillRect(hx - 60, hy + 60 - 120 * fill, 120, 120 * fill); ctx.restore(); ctx.globalAlpha = 1;
    text(ctx, labels.message ?? "", dx + (hx - dx) * beatK, hy - 80 + Math.sin(beatK * Math.PI) * -20, c.accent, 14);
    text(ctx, "× " + (1 + Math.floor(t * 1.6)), dx, dy + 55, c.muted, 14);
  },
  longing: (ctx, { w, h, t, labels, c }) => {
    const px = w * 0.2, py = h * 0.62, hx = w * 0.8, hy = h * 0.42;
    ctx.setLineDash([5, 7]); ctx.strokeStyle = c.muted; ctx.beginPath(); ctx.moveTo(px, py - 30); ctx.quadraticCurveTo(w / 2, h * 0.1, hx, hy); ctx.stroke(); ctx.setLineDash([]);
    personIcon(ctx, px, py, 26, c.accent);
    text(ctx, labels.person ?? "", px, py + 26, c.ink, 13);
    ctx.fillStyle = "#c06c3e"; ctx.beginPath(); ctx.moveTo(hx - 34, hy); ctx.lineTo(hx, hy - 30); ctx.lineTo(hx + 34, hy); ctx.fill();
    ctx.fillStyle = "#e9d8b4"; ctx.fillRect(hx - 26, hy, 52, 40);
    text(ctx, labels.home ?? "", hx, hy + 60, c.ink, 13);
    for (let i = 0; i < 6; i++) {
      const k = (t * 0.25 + i / 6) % 1;
      const x = (1 - k) * (1 - k) * px + 2 * (1 - k) * k * (w / 2) + k * k * hx;
      const y = (1 - k) * (1 - k) * (py - 30) + 2 * (1 - k) * k * (h * 0.1) + k * k * hy;
      text(ctx, "♥", x, y, "#ff6b8b", 18 - k * 6);
    }
  },
  inbox: (ctx, { w, h, bt, labels, c }) => {
    text(ctx, labels.inbox ?? "", w * 0.5, h * 0.1, c.muted, 14);
    const n = Math.min(7, 1 + Math.floor(bt * 1.5));
    for (let i = 0; i < n; i++) {
      const junk = i % 3 !== 1;
      ctx.fillStyle = junk ? "rgba(192,57,43,0.12)" : c.paper;
      ctx.fillRect(w * 0.2, h * 0.17 + i * h * 0.1, w * 0.6, h * 0.08);
      text(ctx, junk ? "✉ junk mail" : "✉ mail", w * 0.23, h * 0.21 + i * h * 0.1, junk ? c.bad : c.ink, 13, "left");
    }
  },
};

export function drawAbstract(ctx: CanvasRenderingContext2D, kind: string, o: Parameters<Draw>[1]) {
  ctx.clearRect(0, 0, o.w, o.h);
  (kinds[kind] ?? kinds.wave)(ctx, o);
}
export const drawnKinds = Object.keys(kinds);
