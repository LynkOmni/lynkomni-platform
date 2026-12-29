/** Watching a camera (LynkCCTV, CCTV UPDATE 89; claude/lynkomni-options-lynkcctv.md piece 1): the full screen, zooming into the picture, a
 *  still picture, any day and time, faster and slower, what happened before and next, the other cameras at the same moment, movement in
 *  one part of the picture, and each person's own arrangement of cameras. It decides nothing about who may look: the desk asks
 *  ts/src/camlive.ts. Zooming changes only what the screen shows, never the video. Words in web/cctv (cv_pl_). */
import type { CvPoint } from "./cctv.js";

export const PL_SPEEDS = [1, 2, 4, 8, 16] as const;
export const PL_ROW = [1, 2, 3, 4] as const;
/** The parts of a picture somebody may choose to search. */
export const PL_COLS = 4, PL_ROWS = 3;
/** Every digit of any script as 0 to 9: the ten of a script stand in a row. */
const plDigits = (text: string): string => text.replace(/\p{Nd}/gu, (d) => { let c = d.codePointAt(0)!, n = 0; while (n < 9 && /\p{Nd}/u.test(String.fromCodePoint(c - 1))) { c--; n++; } return String(n); });
const PL_FULL = 10_000, PL_MOST = 8, PL_TURN_S = 10, PL_SHOWN = 4;
export interface PlArrange { order: string[]; off: string[]; row: number; turn: boolean }

export class CamPlay {
  /** Where the picture is; 0 is now. While it plays, the moment it began and the clock then. */
  private at0 = 0;
  private since = 0;
  playing = false;
  speed = 1;
  full = false;
  zoom = 1;
  cx = PL_FULL / 2;
  cy = PL_FULL / 2;
  beside = false;
  strip = false;
  /** The parts of the picture that were tapped, or null when nobody is choosing. */
  parts: number[] | null = null;
  arranging = false;
  readonly mine: Record<string, PlArrange> = {};
  constructor(private readonly now: () => number) {}

  /** The moment shown now; a picture that catches up with the clock is live again. */
  at(): number {
    if (!this.at0) return 0; if (!this.playing) return this.at0;
    const t = this.at0 + Math.max(0, this.now() - this.since) * this.speed; if (t >= this.now()) { this.at0 = 0; this.playing = false; return 0; } return t;
  }
  go(at: number): void { this.at0 = at && this.now() - at >= 2 ? at : 0; this.since = this.now(); if (!this.at0) this.playing = false; }
  play(): void { if (!this.at0) return; const t = this.at(); this.playing = !this.playing; this.at0 = t; this.since = this.now(); }
  setSpeed(n: number): void { if (!(PL_SPEEDS as readonly number[]).includes(n)) return; const t = this.at(); this.speed = n; this.at0 = t; this.since = this.now(); }
  step(s: number): void { this.go((this.at() || this.now()) + s); }
  /** Another camera or nobody: everything about this picture starts again; what a person arranged stays. */
  shut(): void { this.go(0); this.speed = 1; this.full = false; this.zoom = 1; this.cx = this.cy = PL_FULL / 2; this.beside = false; this.strip = false; this.parts = null; }

  closer(by: number): void { this.zoom = Math.max(1, Math.min(PL_MOST, by > 0 ? this.zoom * 2 : this.zoom / 2)); this.fit(); }
  whole(): void { this.zoom = 1; this.fit(); }
  pan(x: number, y: number): void { const s = PL_FULL / this.zoom / 4; this.cx += x * s; this.cy += y * s; this.fit(); }
  private fit(): void { const h = PL_FULL / this.zoom / 2, k = (n: number): number => Math.round(Math.max(h, Math.min(PL_FULL - h, n))); this.cx = k(this.cx); this.cy = k(this.cy); }
  /** The part of the picture shown, from the top left corner, in the same 0 to 10 000 as every place in a picture. */
  box(): [number, number, number] | null { const w = PL_FULL / this.zoom; return this.zoom === 1 ? null : [this.cx - w / 2, this.cy - w / 2, w]; }

  /** The start of the day a moment is in, by the clock of the place. */
  dayOf(t: number, offset: number): number { return Math.floor((t + offset) / 86_400) * 86_400 - offset; }
  /** "14:30" in any digits, on the day that is shown; null when it is no time. */
  typed(text: string, day: number): number | null { const m = /^(\d{1,2})[:.hH٫](\d{2})$/.exec(plDigits(text).replace(/\s/g, "")); return !m || Number(m[1]) > 23 || Number(m[2]) > 59 ? null : day + Number(m[1]) * 3600 + Number(m[2]) * 60; }
  /** The moment something happened before or after the one shown. */
  near(times: readonly number[], way: 1 | -1): number | null { const t = this.at() || this.now(), s = [...new Set(times)].sort((a, b) => a - b); return (way > 0 ? s.find((x) => x > t + 1) : s.reverse().find((x) => x < t - 1)) ?? null; }

  /** The square of a chosen part, for the search. */
  static square(i: number): CvPoint[] { const w = PL_FULL / PL_COLS, h = PL_FULL / PL_ROWS, x = (i % PL_COLS) * w, y = Math.floor(i / PL_COLS) * h, k = Math.round; return [[k(x), k(y)], [k(x + w), k(y)], [k(x + w), k(y + h)], [k(x), k(y + h)]]; }
  tapPart(i: number): void { if (this.parts && Number.isInteger(i) && i >= 0 && i < PL_COLS * PL_ROWS) this.parts = this.parts.includes(i) ? this.parts.filter((x) => x !== i) : [...this.parts, i]; }

  // ---- each person's own arrangement
  arrange(who: string): PlArrange { return (this.mine[who] ??= { order: [], off: [], row: 0, turn: false }); }
  /** The cameras in this person's order, then the ones that came later. */
  ordered(who: string, ids: readonly string[]): string[] { const m = this.arrange(who); return [...m.order.filter((x) => ids.includes(x)), ...ids.filter((x) => !m.order.includes(x))]; }
  forward(who: string, id: string, ids: readonly string[]): void { const l = this.ordered(who, ids), i = l.indexOf(id); if (i > 0) { l.splice(i, 1); l.splice(i - 1, 0, id); } this.arrange(who).order = l; }
  toggle(who: string, id: string, ids: readonly string[]): void { const m = this.arrange(who), on = ids.filter((x) => !m.off.includes(x)); if (m.off.includes(id)) m.off = m.off.filter((x) => x !== id); else if (on.length > 1) m.off = [...m.off, id]; }
  /** What is on the screen now. A camera with an alarm always is, first, whatever was arranged; while one is open nothing changes by itself. */
  shown(who: string, ids: readonly string[], alarm: (id: string) => boolean): string[] {
    const m = this.arrange(who), l = this.ordered(who, ids), bad = l.filter(alarm), rest = l.filter((x) => !alarm(x) && !m.off.includes(x)), all = [...bad, ...rest];
    if (!m.turn || bad.length || all.length <= PL_SHOWN) return all; const pages = Math.ceil(all.length / PL_SHOWN), p = Math.floor(this.now() / PL_TURN_S) % pages; return all.slice(p * PL_SHOWN, (p + 1) * PL_SHOWN);
  }
  static readonly turnS = PL_TURN_S;
  static readonly each = PL_SHOWN;
}
/** A drawn picture as a real picture file, with the colours it has on the screen. Nothing is fetched and nothing leaves the device. */
export function plFile(svg: SVGSVGElement, name: string, done: (ok: boolean) => void): void {
  const copy = svg.cloneNode(true) as SVGSVGElement, from = [svg, ...svg.querySelectorAll("*")], to = [copy, ...copy.querySelectorAll("*")];
  from.forEach((e, i) => { const c = getComputedStyle(e); to[i]!.setAttribute("style", ["fill", "stroke", "stroke-width", "opacity", "filter"].map((k) => `${k}:${c.getPropertyValue(k)}`).join(";")); });
  copy.setAttribute("xmlns", "http://www.w3.org/2000/svg"); copy.setAttribute("width", "1600"); copy.setAttribute("height", "900");
  const img = new Image(), back = getComputedStyle(svg.parentElement ?? svg).backgroundColor;
  img.onerror = () => done(false);
  img.onload = () => {
    const c = document.createElement("canvas"); c.width = 1600; c.height = 900; const x = c.getContext("2d"); if (!x) { done(false); return; } x.fillStyle = back; x.fillRect(0, 0, 1600, 900); x.drawImage(img, 0, 0, 1600, 900);
    c.toBlob((b) => { if (!b) { done(false); return; } const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = `${name}.png`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30_000); done(true); }, "image/png");
  };
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`;
}
