/** The map on other services' screens (section 7B; blueprint section 120): LynkMap's one map part (ts/src/mapui.ts on mapdraw.ts) with
 *  LynkMotion's units, zones and the way they went, or LynkCRM's customers on the light world map. A mark with a name of its own is a
 *  button (touch, keys and a mouse alike); marks that would cover each other are one mark until the map is close enough (fmGroups). The page draws its screen again and again; the map stays the same one and only moves into its new
 *  place. A time without positions is a dashed line, never a solid one. It holds no words, names or rules: the host gives them. */
import { MpScene, mpFit, mpProject, mpScale } from "./mapdraw.js";
import type { MpLineIn, MpOver } from "./mapdraw.js";
import { MapUi } from "./mapui.js";
import { locDistanceM } from "./location.js";
import type { LocPlace, LocZone } from "./location.js";

/** The zones LynkMotion draws: round ones and drawn ones. */
export type FmZone = Exclude<LocZone, { shape: "corridor" }>;
export interface FmMark { id: string; at: LocPlace; text: string; look: "moving" | "still" | "silent" | "rough" | "word" | "stop" | "many"; /** What a press on it means, and its name for someone who cannot see it. */ press?: { act: string; name: string; on: boolean | "mixed" } }
export interface FmShow { key: string; label: string; marks: readonly FmMark[]; zones?: readonly FmZone[]; paths?: NonNullable<MpOver["paths"]>; route?: readonly LocPlace[]; fit: readonly LocPlace[]; /** Zooming in with the button goes towards these: first until they fill the picture, then to the first of them. */ toward?: readonly LocPlace[] }
export interface FmHost { t: { in: () => string; out: () => string; all: () => string }; dark: () => boolean; locale: () => string; font: string; still: () => boolean; /** The world instead of one area of streets. */ world?: () => MpScene; /** After every move, so the page can put its marks together again. */ moved?: () => void }

/** A round zone as the points of its edge, so it is drawn to scale at every zoom. */
export function fmEdge(z: FmZone): LocPlace[] {
  if (z.shape === "polygon") return [...z.points];
  const c: LocPlace = [z.lat, z.lon], up = locDistanceM(c, [c[0] + 10_000, c[1]]), side = locDistanceM(c, [c[0], c[1] + 10_000]);
  return Array.from({ length: 36 }, (_, i): LocPlace => { const a = (i * Math.PI) / 18; return [Math.round(c[0] + (Math.cos(a) * z.radius_m * 10_000) / up), Math.round(c[1] + (Math.sin(a) * z.radius_m * 10_000) / side)]; });
}

/** Places that would cover each other on the screen, put together: each group starts at the first place not in one yet. */
export function fmGroups(at: readonly ({ x: number; y: number } | null)[], px = 38): number[][] {
  const out: number[][] = [], done = new Set<number>();
  at.forEach((p, i) => { if (!p || done.has(i)) return; const g = at.flatMap((q, j) => (j >= i && q && !done.has(j) && Math.hypot(q.x - p.x, q.y - p.y) < px ? [j] : [])); for (const j of g) done.add(j); out.push(g); });
  return out;
}

export class FleetMap {
  private box: HTMLElement | null = null; private ui: MapUi | null = null; private on: FmShow | null = null; private key = ""; private drawn = new Map<string, HTMLElement>();
  private city: MpScene; private far: MpScene | null = null;
  /** One area of streets, on dry ground a good way round it: the map part draws sea wherever it is given no land. */
  constructor(private h: FmHost, area: null | { lines: readonly MpLineIn[]; box: readonly [number, number, number, number] }) {
    if (!area) { this.city = new MpScene({}); return; }
    const [s, w, n, e] = area.box, m = 2_000_000; this.city = new MpScene({ lines: area.lines, areas: [{ c: "land", rings: [[[s - m, w - m], [s - m, e + m], [n + m, e + m], [n + m, w - m]]] }] });
  }
  private el(): HTMLElement {
    if (this.box) return this.box;
    const b = document.createElement("div"); b.className = "fm";
    b.innerHTML = `<div class="fm-map" role="img"><canvas tabindex="-1" aria-hidden="true"></canvas><div class="fm-marks" aria-hidden="true"></div><span class="fm-scale" aria-hidden="true"><i></i><b></b></span></div><div class="fm-foot"><div class="fm-tools"><button type="button" class="secondary" data-fm="in">+</button><button type="button" class="secondary" data-fm="out">−</button><button type="button" class="secondary" data-fm="all"></button></div></div>`;
    b.addEventListener("click", (e) => { const k = (e.target as HTMLElement).closest<HTMLElement>("[data-fm]")?.dataset["fm"]; if (k === "in") this.closer(); else if (k === "out") this.ui?.zoomBy(-1); else if (k === "all") this.fit(500); });
    const map = b.querySelector<HTMLElement>(".fm-map")!;
    this.ui = new MapUi(map, map.querySelector("canvas")!, b.querySelector<HTMLElement>(".fm-marks")!, () => ({ style: this.h.dark() ? "dark" : "standard", city: this.city, world: this.h.world ? (this.far ??= this.h.world()) : null, over: this.over(), font: this.h.font }), { move: () => { this.scale(); this.h.moved?.(); } }, { globe: false, zoom: this.h.world ? 2 : 14 }, this.h.still);
    new ResizeObserver(() => { const c = this.ui!.cam, w = c.w, h = c.h; this.ui!.size(); if (this.ui!.cam.w !== w || this.ui!.cam.h !== h) this.fit(0); }).observe(map);
    return (this.box = b);
  }
  private closer(): void { const u = this.ui, to = this.on?.toward; if (!u) return; if (!to?.length) { u.zoomBy(1); return; } const c = mpFit(to, u.cam.w, u.cam.h, 56), all = u.cam.zoom < c.zoom - 0.05; u.go({ at: all ? c.at : to[0]!, zoom: Math.min(16, u.cam.zoom + 1, all ? c.zoom : 16), ms: 250 }); }
  private over(): MpOver { const s = this.on; return s ? { credit: "edge", marks: s.marks.map((m) => m.at), areas: (s.zones ?? []).map((z) => ({ pts: fmEdge(z) })), ...(s.paths ? { paths: s.paths } : {}), ...(s.route ? { route: s.route } : {}) } : { credit: "edge" }; }
  private fit(ms: number): void { const s = this.on, c = this.ui?.cam; if (!s || !c || !s.fit.length || c.w < 2) return; const p = Math.min(56, Math.round(Math.min(c.w, c.h) / 6)); this.ui!.fit(s.fit, { top: p, right: p, bottom: p, left: p }, ms); }
  private scale(): void { const s = this.box?.querySelector<HTMLElement>(".fm-scale"); if (!s || !this.ui) return; const x = mpScale(this.ui.cam, false, 110); s.querySelector<HTMLElement>("i")!.style.inlineSize = `${x.px}px`; s.querySelector("b")!.textContent = new Intl.NumberFormat(this.h.locale(), { style: "unit", unit: x.unit === "km" ? "kilometer" : "meter" }).format(x.value); }
  /** Where places are on the screen now; null when not in the picture. */
  spots(at: readonly LocPlace[]): ({ x: number; y: number } | null)[] { const c = this.ui?.cam; return at.map((p) => { const q = c && c.w > 1 ? mpProject(c, p) : null; return q && q.x >= 24 && q.y >= 24 && q.x <= c!.w - 24 && q.y <= c!.h - 24 ? { x: q.x, y: q.y } : null; }); }
  /** The map on its place of the page and at its first view, before any mark is worked out. */
  ready(slot: HTMLElement | null, key: string, fit: readonly LocPlace[]): boolean { if (!slot) return false; const b = this.el(); if (b.parentElement !== slot) slot.replaceChildren(b); this.ui!.size(); if (this.ui!.cam.w < 2) return false; if (this.key !== key) { this.key = key; this.on = { key, label: "", marks: [], fit }; this.fit(0); } return true; }
  /** Puts the map into this place of the page. The view moves only when `key` changes, so a person's own zoom stays. */
  show(slot: HTMLElement | null, s: FmShow): void {
    if (!slot) return;
    const b = this.el(), ui = this.ui!; this.on = s;
    if (b.parentElement !== slot) slot.replaceChildren(b);
    const map = b.querySelector(".fm-map")!, some = s.marks.some((m) => m.press); map.setAttribute("aria-label", s.label); map.setAttribute("role", some ? "group" : "img"); b.querySelector(".fm-marks")!.toggleAttribute("aria-hidden", !some);
    if (!some) b.querySelector(".fm-marks")!.setAttribute("aria-hidden", "true");
    for (const [k, w] of [["in", this.h.t.in()], ["out", this.h.t.out()]] as const) { const x = b.querySelector(`[data-fm="${k}"]`)!; x.setAttribute("aria-label", w); x.setAttribute("title", w); }
    b.querySelector('[data-fm="all"]')!.textContent = this.h.t.all();
    const have = new Set(s.marks.map((m) => m.id));
    for (const id of this.drawn.keys()) if (!have.has(id)) { ui.mark(id, null); this.drawn.delete(id); }
    for (const m of s.marks) { const e = this.drawn.get(m.id) ?? document.createElement(m.press ? "button" : "span"); e.className = `fm-mark ${m.look}`; e.textContent = m.text; if (m.press) { e.dataset["act"] = m.press.act; e.setAttribute("type", "button"); e.setAttribute("aria-label", m.press.name); e.setAttribute("aria-pressed", String(m.press.on)); e.title = m.press.name; } this.drawn.set(m.id, e); ui.mark(m.id, e, m.at); }
    ui.size(); if (this.key !== s.key) { this.key = s.key; this.fit(0); } ui.paint(); this.scale();
  }
}
