/** A first draft of a layout from a drawing of the hall seen from above (LynkLayout 22; owner 25 December 2026; section 8; blueprint 64.12.12). The picture is read on this device
 *  alone: nothing is kept or sent, and no name or word in it is read. It finds round and long tables, the chairs around them, rows of seats and a stage, and guesses the size from
 *  the chairs. It is only a draft: the person looks at it, changes it and confirms it like any other layout. */
export interface PrShape { x: number; y: number; w: number; h: number; /** How much of its box it fills: a circle about 0.79, a rectangle about 1. */ fill: number }
export interface PrDraft { tables: { x: number; y: number; w: number; h: number; round: boolean; chairs: number }[]; rows: { x: number; y: number; seats: number[] }[]; stage: { x: number; y: number; w: number; h: number } | null; /** Chairs drawn at the tables and in the rows; 0 when the drawing has none. */ chairs: number; /** Where the drawing itself lies under the draft, and how wide. */ sheet: { x: number; y: number; w: number } }
const PR_CHAIR = 30, PR_TABLE = 90, PR_LEAST = 5;

/** The grey level that parts ink from paper best. */
export function prInk(g: Uint8Array): number {
  const n = new Array<number>(256).fill(0); for (const v of g) n[v]!++; let sum = 0; n.forEach((c, i) => { sum += c * i; }); let a = 0, b = 0, best = -1, at = 128;
  for (let i = 0; i < 255; i++) { a += n[i]!; if (!a) continue; const z = g.length - a; if (!z) break; b += i * n[i]!; const d = b / a - (sum - b) / z, w = a * z * d * d; if (w > best) { best = w; at = i; } } return at;
}
/** Every closed shape: an outline by what it encloses, a filled one by itself. */
export function prShapes(g: Uint8Array, w: number, h: number): PrShape[] {
  let ink = 0; const cut = prInk(g), dark = new Uint8Array(w * h); for (let i = 0; i < dark.length; i++) if (g[i]! <= cut) { dark[i] = 1; ink++; } if (ink > dark.length / 2) for (let i = 0; i < dark.length; i++) dark[i] = dark[i] ? 0 : 1;     // white lines on a dark sheet
  const seen = new Uint8Array(w * h), q = new Int32Array(w * h), out: PrShape[] = [];
  for (let s = 0; s < seen.length; s++) {
    if (seen[s]) continue; const kind = dark[s]!; let a = 0, z = 0, x0 = w, x1 = 0, y0 = h, y1 = 0; q[z++] = s; seen[s] = 1;
    while (a < z) { const i = q[a++]!, x = i % w, y = (i - x) / w; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (x > 0 && !seen[i - 1] && dark[i - 1] === kind) { seen[i - 1] = 1; q[z++] = i - 1; } if (x < w - 1 && !seen[i + 1] && dark[i + 1] === kind) { seen[i + 1] = 1; q[z++] = i + 1; } if (y > 0 && !seen[i - w] && dark[i - w] === kind) { seen[i - w] = 1; q[z++] = i - w; } if (y < h - 1 && !seen[i + w] && dark[i + w] === kind) { seen[i + w] = 1; q[z++] = i + w; } }
    const W = x1 - x0 + 1, H = y1 - y0 + 1, fill = z / (W * H); if (x0 === 0 || y0 === 0 || x1 === w - 1 || y1 === h - 1 || W < PR_LEAST || H < PR_LEAST || W > w * 0.6 || H > h * 0.6 || fill < 0.62) continue; out.push({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: W, h: H, fill });
  }
  // a number inside a table, or the filled middle of an outline, belongs to the shape around it
  return out.filter((s) => !out.some((o) => o !== s && o.w * o.h > s.w * s.h && Math.abs(o.x - s.x) + s.w / 2 <= o.w / 2 && Math.abs(o.y - s.y) + s.h / 2 <= o.h / 2));
}
const prMid = (l: number[]): number => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)]!;
/** The shapes as a layout, in the units of ts/src/placeplan.ts, its middle at 0; null when nothing could be read. */
export function prDraft(shapes: readonly PrShape[], width = 0): PrDraft | null {
  if (!shapes.length) return null; const size = (s: PrShape): number => Math.sqrt(s.w * s.h), l = [...shapes].sort((a, b) => size(a) - size(b)); let at = 0, gap = 1.6; for (let i = 1; i < l.length; i++) { const r = size(l[i]!) / size(l[i - 1]!); if (r > gap && i >= 3) { gap = r; at = i; } }
  const same = !at && l.length >= 12 && size(l.at(-1)!) / size(l[0]!) < 1.6, small = at ? l.slice(0, at) : same ? l : [], big = at ? l.slice(at) : same ? [] : l, chair = small.length ? prMid(small.map(size)) : 0, tables = big.map((s) => ({ s, chairs: 0 })), free: PrShape[] = [];
  const stageAt = tables.length ? tables.reduce((b, x, i) => (size(x.s) > size(tables[b]!.s) ? i : b), 0) : -1, mid = tables.length ? prMid(tables.map((x) => size(x.s))) : 0, top = stageAt >= 0 ? tables[stageAt]! : null, long = top ? Math.max(top.s.w, top.s.h) / Math.min(top.s.w, top.s.h) : 0, ys = shapes.map((s) => s.y), edge = top ? top.s.y <= Math.min(...ys) + top.s.h || top.s.y >= Math.max(...ys) - top.s.h : false;
  let stage: PrShape | null = null; if (top && top.s.fill > 0.88 && edge && (tables.length === 1 ? small.length >= 12 : (size(top.s) > mid * 1.5 && long > 1.4) || (long > 2.5 && size(top.s) > mid * 1.1 && !small.some((c) => Math.max(Math.abs(c.x - top.s.x) - top.s.w / 2, Math.abs(c.y - top.s.y) - top.s.h / 2) < chair * 1.3)))) { stage = top.s; tables.splice(stageAt, 1); }
  for (const c of small) { let best: (typeof tables)[number] | null = null, d = chair * 1.3; for (const t of tables) { const dx = Math.max(0, Math.abs(c.x - t.s.x) - t.s.w / 2), dy = Math.max(0, Math.abs(c.y - t.s.y) - t.s.h / 2), far = Math.hypot(dx, dy); if (far < d) { d = far; best = t; } } if (best) best.chairs++; else free.push(c); }
  const k = chair ? PR_CHAIR / chair : PR_TABLE / (mid || size(l[0]!)), x0 = Math.min(...shapes.map((s) => s.x - s.w / 2)), x1 = Math.max(...shapes.map((s) => s.x + s.w / 2)), y0 = Math.min(...shapes.map((s) => s.y - s.h / 2)), cx = (x0 + x1) / 2, X = (x: number): number => Math.round((x - cx) * k), Y = (y: number): number => Math.round((y - y0) * k), rows: PrDraft["rows"] = [];
  // chairs without a table: lines of at least three, and lines that lie under each other are one block
  const lines: { y: number; x0: number; x1: number; n: number }[] = []; for (const c of [...free].sort((a, b) => a.y - b.y || a.x - b.x)) { const m = lines.find((q) => Math.abs(q.y - c.y) < chair * 0.6 && c.x - q.x1 < chair * 3 && q.x0 - c.x < chair * 3); if (m) { m.x0 = Math.min(m.x0, c.x); m.x1 = Math.max(m.x1, c.x); m.n++; } else lines.push({ y: c.y, x0: c.x, x1: c.x, n: 1 }); }
  const blocks: (typeof lines)[] = []; for (const q of lines.filter((x) => x.n >= 3)) { const b = blocks.find((x) => { const z = x.at(-1)!; return q.y - z.y < chair * 3 && q.x0 < z.x1 && q.x1 > z.x0; }); if (b) b.push(q); else blocks.push([q]); }
  for (const b of blocks) rows.push({ x: X((Math.min(...b.map((q) => q.x0)) + Math.max(...b.map((q) => q.x1))) / 2), y: Y((b[0]!.y + b.at(-1)!.y) / 2), seats: b.map((q) => q.n) });
  const T = tables.map(({ s, chairs }) => ({ x: X(s.x), y: Y(s.y), w: Math.round(s.w * k), h: Math.round(s.h * k), round: s.fill < 0.88 && s.w / s.h < 1.35 && s.h / s.w < 1.35, chairs })).sort((a, b) => a.y - b.y || a.x - b.x); if (!T.length && !rows.length) return null;
  return { tables: T, rows, stage: stage ? { x: X(stage.x), y: Y(stage.y), w: Math.round(stage.w * k), h: Math.round(stage.h * k) } : null, sheet: { x: X(0), y: Y(0), w: Math.round(width * k) }, chairs: T.reduce((n, t) => n + t.chairs, 0) + rows.reduce((n, r) => n + r.seats.reduce((a, x) => a + x, 0), 0) };
}
/** The picture in grey, at most this many points wide or high: read on the device and thrown away. */
export function prGrey(im: CanvasImageSource & { width: number; height: number }, most = 900): { g: Uint8Array; w: number; h: number } | null {
  const k = Math.min(1, most / Math.max(im.width, im.height)), w = Math.round(im.width * k), h = Math.round(im.height * k), c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d", { willReadFrequently: true }); if (!x || w < 20 || h < 20) return null; x.fillStyle = "white"; x.fillRect(0, 0, w, h); x.drawImage(im, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data, g = new Uint8Array(w * h); for (let i = 0; i < g.length; i++) g[i] = (d[i * 4]! * 77 + d[i * 4 + 1]! * 151 + d[i * 4 + 2]! * 28) >> 8; return { g, w, h };
}
