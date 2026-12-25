/** The map on LynkMotion's own screens (section 7B; blueprint section 120): LynkMap's one map part (ts/src/mapui.ts on mapdraw.ts) with
 *  units, zones and the way they went. The page draws its screen again and again; the map stays the same one and only moves into its new
 *  place. A time without positions is a dashed line, never a solid one. It holds no words, names or rules: the host gives them. */
import { MpScene, mpScale } from "./mapdraw.js";
import type { MpLineIn, MpOver } from "./mapdraw.js";
import { MapUi } from "./mapui.js";
import { locDistanceM } from "./location.js";
import type { LocPlace, LocZone } from "./location.js";

/** The zones LynkMotion draws: round ones and drawn ones. */
export type FmZone = Exclude<LocZone, { shape: "corridor" }>;
export interface FmMark { id: string; at: LocPlace; text: string; look: "moving" | "still" | "silent" | "rough" | "word" | "stop" }
export interface FmShow { key: string; label: string; marks: readonly FmMark[]; zones?: readonly FmZone[]; paths?: NonNullable<MpOver["paths"]>; route?: readonly LocPlace[]; fit: readonly LocPlace[] }
export interface FmHost { t: { in: () => string; out: () => string; all: () => string }; dark: () => boolean; locale: () => string; font: string; still: () => boolean }

/** A round zone as the points of its edge, so it is drawn to scale at every zoom. */
export function fmEdge(z: FmZone): LocPlace[] {
  if (z.shape === "polygon") return [...z.points];
  const c: LocPlace = [z.lat, z.lon], up = locDistanceM(c, [c[0] + 10_000, c[1]]), side = locDistanceM(c, [c[0], c[1] + 10_000]);
  return Array.from({ length: 36 }, (_, i): LocPlace => { const a = (i * Math.PI) / 18; return [Math.round(c[0] + (Math.cos(a) * z.radius_m * 10_000) / up), Math.round(c[1] + (Math.sin(a) * z.radius_m * 10_000) / side)]; });
}

export class FleetMap {
  private box: HTMLElement | null = null; private ui: MapUi | null = null; private on: FmShow | null = null; private key = ""; private drawn = new Map<string, HTMLElement>();
  private city: MpScene;
  /** One area of streets, on dry ground a good way round it: the map part draws sea wherever it is given no land. */
  constructor(private h: FmHost, area: { lines: readonly MpLineIn[]; box: readonly [number, number, number, number] }) {
    const [s, w, n, e] = area.box, m = 2_000_000; this.city = new MpScene({ lines: area.lines, areas: [{ c: "land", rings: [[[s - m, w - m], [s - m, e + m], [n + m, e + m], [n + m, w - m]]] }] });
  }
  private el(): HTMLElement {
    if (this.box) return this.box;
    const b = document.createElement("div"); b.className = "fm";
    b.innerHTML = `<div class="fm-map" role="img"><canvas tabindex="-1" aria-hidden="true"></canvas><div class="fm-marks" aria-hidden="true"></div><span class="fm-scale" aria-hidden="true"><i></i><b></b></span></div><div class="fm-foot"><div class="fm-tools"><button type="button" class="secondary" data-fm="in">+</button><button type="button" class="secondary" data-fm="out">−</button><button type="button" class="secondary" data-fm="all"></button></div></div>`;
    b.addEventListener("click", (e) => { const k = (e.target as HTMLElement).closest<HTMLElement>("[data-fm]")?.dataset["fm"]; if (k === "in") this.ui?.zoomBy(1); else if (k === "out") this.ui?.zoomBy(-1); else if (k === "all") this.fit(500); });
    const map = b.querySelector<HTMLElement>(".fm-map")!;
    this.ui = new MapUi(map, map.querySelector("canvas")!, b.querySelector<HTMLElement>(".fm-marks")!, () => ({ style: this.h.dark() ? "dark" : "standard", city: this.city, world: null, over: this.over(), font: this.h.font }), { move: () => this.scale() }, { globe: false, zoom: 14 }, this.h.still);
    new ResizeObserver(() => { const c = this.ui!.cam, w = c.w, h = c.h; this.ui!.size(); if (this.ui!.cam.w !== w || this.ui!.cam.h !== h) this.fit(0); }).observe(map);
    return (this.box = b);
  }
  private over(): MpOver { const s = this.on; return s ? { areas: (s.zones ?? []).map((z) => ({ pts: fmEdge(z) })), ...(s.paths ? { paths: s.paths } : {}), ...(s.route ? { route: s.route } : {}) } : {}; }
  private fit(ms: number): void { const s = this.on, c = this.ui?.cam; if (!s || !c || !s.fit.length || c.w < 2) return; const p = Math.min(56, Math.round(Math.min(c.w, c.h) / 6)); this.ui!.fit(s.fit, { top: p, right: p, bottom: p, left: p }, ms); }
  private scale(): void { const s = this.box?.querySelector<HTMLElement>(".fm-scale"); if (!s || !this.ui) return; const x = mpScale(this.ui.cam, false, 110); s.querySelector<HTMLElement>("i")!.style.inlineSize = `${x.px}px`; s.querySelector("b")!.textContent = new Intl.NumberFormat(this.h.locale(), { style: "unit", unit: x.unit === "km" ? "kilometer" : "meter" }).format(x.value); }
  /** Puts the map into this place of the page. The view moves only when `key` changes, so a person's own zoom stays. */
  show(slot: HTMLElement | null, s: FmShow): void {
    if (!slot) return;
    const b = this.el(), ui = this.ui!; this.on = s;
    if (b.parentElement !== slot) slot.replaceChildren(b);
    b.querySelector(".fm-map")!.setAttribute("aria-label", s.label);
    for (const [k, w] of [["in", this.h.t.in()], ["out", this.h.t.out()]] as const) { const x = b.querySelector(`[data-fm="${k}"]`)!; x.setAttribute("aria-label", w); x.setAttribute("title", w); }
    b.querySelector('[data-fm="all"]')!.textContent = this.h.t.all();
    const have = new Set(s.marks.map((m) => m.id));
    for (const id of this.drawn.keys()) if (!have.has(id)) { ui.mark(id, null); this.drawn.delete(id); }
    for (const m of s.marks) { const e = this.drawn.get(m.id) ?? document.createElement("span"); e.className = `fm-mark ${m.look}`; e.textContent = m.text; this.drawn.set(m.id, e); ui.mark(m.id, e, m.at); }
    ui.size(); if (this.key !== s.key) { this.key = s.key; this.fit(0); } ui.paint(); this.scale();
  }
}
