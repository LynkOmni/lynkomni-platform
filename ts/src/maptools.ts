/** The settings LynkMap and the services' maps share (MAP; catalog/map-places.v1.json own_settings), built once: measuring distance and area,
 *  an area kept on the device for no internet, a heat map (a square with fewer than five is never shown), layers on and off, what is near
 *  the person (only after they asked for their position) and a trip played again. LynkMap's own page (ts/src/mapmore.ts, mapteam.ts) and
 *  every service's map (ts/src/fleetmap.ts) use these same parts. Nothing here leaves the device. Words: web/map (mp_). */
import { mpAreaM2, mpLengthM } from "./mapgeo.js";
import { msCut, msDays, msMiddle, msOld } from "./mapsave.js";
import type { MsArea, MsBox } from "./mapsave.js";
import { mpReplay } from "./mapwork.js";
import type { MpSeen } from "./mapwork.js";
import type { MpNet, MpReportKind } from "./mapnet.js";
import { locDistanceM, locInZone, locZoneProblems } from "./location.js";
import type { LocPlace } from "./location.js";

type Named = { name: string; at: LocPlace };
export const MT_CELL = 4_000, MT_LEAST = 5;
const AREA_MAX = 30_000;
/** The most areas a person draws and keeps on one device, and the longest name of one. */
const DRAWN_MOST = 20, DRAWN_NAME = 60;
export interface MtDrawn { name: string; pts: LocPlace[] }
/** What stands on the map, for "who is in this area". act: the page's own press for several of them at once; left out, they are only counted. */
export interface MtInside { items: readonly { id: string; at: LocPlace; on?: boolean }[]; act?: string }
/** True when two sides of a drawn area cross each other: then nobody can say what is inside. */
export function mtCrosses(p: readonly LocPlace[]): boolean {
  const n = p.length, side = (a: LocPlace, b: LocPlace, c: LocPlace): number => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) { if (i === 0 && j === n - 1) continue; const a = p[i]!, b = p[(i + 1) % n]!, c = p[j]!, d = p[(j + 1) % n]!; if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return true; }
  return false;
}

/** Squares with how many are in each. n: how many people or things one place stands for. Every one is counted once. */
export function mtHeat(at: readonly LocPlace[], cell = MT_CELL, n: readonly number[] = []): { pts: LocPlace[]; n: number }[] {
  const g = new Map<string, { a: number; b: number; n: number }>(); at.forEach((p, i) => { const a = Math.floor(p[0] / cell), b = Math.floor(p[1] / cell), k = `${a},${b}`, m = n[i] ?? 1, x = g.get(k); if (x) x.n += m; else g.set(k, { a, b, n: m }); });
  return [...g.values()].map((x) => ({ n: x.n, pts: [[x.a * cell, x.b * cell], [x.a * cell, (x.b + 1) * cell], [(x.a + 1) * cell, (x.b + 1) * cell], [(x.a + 1) * cell, x.b * cell]] }));
}
/** Only squares with enough in them, from 1 (fewest) to 5 (most); how many squares were left out is told, never which. */
export function mtShown(heat: readonly { pts: LocPlace[]; n: number }[]): { squares: { pts: LocPlace[]; dark: number }[]; left_out: number } {
  const ok = heat.filter((x) => x.n >= MT_LEAST), most = Math.max(0, ...ok.map((x) => x.n)); return { squares: ok.map((x) => ({ pts: x.pts, dark: Math.max(1, Math.ceil((x.n * 5) / most)) })), left_out: heat.length - ok.length };
}
/** The size of a heat square for a picture this wide, so that about sixteen stand side by side; one of a few fixed sizes, so they do not jump. */
export function mtCellFor(wide: number): number { let c = MT_CELL; while (c * 16 < wide && c < 32_000_000) c *= 2; return c; }

export interface MtToolsHost {
  t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; locale: () => string; now: () => number; km: (m: number) => string; btn: (act: string, text: string, o?: { main?: boolean; on?: boolean; id?: string }) => string;
  net: () => MpNet; box: () => MsBox; look: (at: LocPlace, zoom: number) => void; /** The whole of these in the picture. */ fit?: (pts: readonly LocPlace[]) => void; keep: (k: "areas", v: string) => void; kept: (k: "areas") => string | null; places: readonly Named[];
}
/** Measuring and kept areas, with their state. */
export class MapTools {
  measuring = false; drawing = false; name = ""; points: LocPlace[] = []; saved: MsArea[] = []; drawn: MtDrawn[] = []; private draw_says = ""; private area_says = "";
  constructor(private h: MtToolsHost) { this.again(); }
  /** What is kept on the device now: another map may have kept an area since. */
  again(): void { try { const all = JSON.parse(this.h.kept("areas") ?? "[]") as (MsArea | MtDrawn)[]; this.saved = all.filter((a): a is MsArea => "text" in a && typeof a.text === "string"); this.drawn = all.filter((a): a is MtDrawn => "pts" in a && Array.isArray(a.pts) && !locZoneProblems({ shape: "polygon", points: a.pts }).length); } catch { this.saved = []; this.drawn = []; } }
  private write(): void { this.h.keep("areas", JSON.stringify([...this.saved, ...this.drawn])); }
  private X = (k: string, v?: Record<string, string | number>): string => this.h.esc(this.h.t(k, v));
  private num = (n: number): string => new Intl.NumberFormat(this.h.locale()).format(n);
  private square = (m2: number): string => (m2 < 100_000 ? `${this.num(Math.round(m2))} m²` : `${new Intl.NumberFormat(this.h.locale(), { maximumFractionDigits: 2 }).format(m2 / 1e6)} km²`);
  get told(): boolean { return !!this.area_says; }
  quiet(): void { this.area_says = ""; this.draw_says = ""; }
  /** While an area is drawn: its points, its size, and from the third point on its name. */
  drawHtml(): string {
    const P = this.points, size = P.length > 2 ? `<p class="mp-sub">${this.h.esc(this.square(mpAreaM2(P)))}</p><label for="mp-x-name">${this.X("mp_name")}</label><input id="mp-x-name" class="mp-inp" data-in="map:x-name" maxlength="${DRAWN_NAME}" value="${this.h.esc(this.name)}" placeholder="${this.X("mp_d_x")}">` : "";
    return `<p class="mp-sub">${this.X("mp_k_draw_s")}</p>${size}${this.draw_says ? `<p role="status" class="mp-said">${this.h.esc(this.draw_says)}</p>` : ""}<div class="mp-row">${P.length > 2 ? this.h.btn("x-dsave", this.h.t("mp_k_save_area"), { main: true }) : ""}${P.length ? this.h.btn("x-undo", this.h.t("mp_k_undo")) : ""}${this.h.btn("x-clear", this.h.t("mp_k_cancel"))}</div>`;
  }
  inside(a: MtDrawn, o: MtInside): MtInside["items"] { return o.items.filter((x) => locInZone(x.at, { shape: "polygon", points: a.pts })); }
  /** The person's own areas: how many of the page's things are in each, and all of them chosen with one press where the page can. */
  drawnHtml(o: MtInside): string {
    return `<div class="mp-row">${this.h.btn("x-draw", this.h.t("mp_k_draw"), { main: true })}</div>${this.draw_says ? `<p role="status" class="mp-said">${this.h.esc(this.draw_says)}</p>` : ""}${this.drawn.map((a, i) => { const x = this.inside(a, o); return `<div class="mp-line"><span><b>${this.h.esc(a.name)}</b><small>${this.X("mp_d_n", { n: this.num(x.length) })}</small></span>${o.act && x.length ? `<button type="button" data-act="${this.h.esc(`${o.act}:${x.map((y) => y.id).join("+")}`)}" aria-pressed="${x.every((y) => y.on)}">${this.X("mp_d_all")}</button>` : ""}${this.h.btn(`x-dsee:${i}`, this.h.t("mp_v_show"))}${this.h.btn(`x-ddrop:${i}`, this.h.t("mp_k_remove"))}</div>`; }).join("")}`;
  }
  measureHtml(): string { const P = this.points; return `<div class="mp-row">${this.h.btn("x-measure", this.h.t("mp_x_h"), { on: this.measuring })}${P.length ? this.h.btn("x-undo", this.h.t("mp_k_undo")) + this.h.btn("x-clear", this.h.t("mp_k_cancel")) : ""}</div>${this.measuring ? `<p class="mp-sub">${this.X("mp_x_s")}</p>` : ""}${P.length > 1 ? `<p role="status" class="mp-said">${this.h.esc(this.h.km(mpLengthM(P)))}${P.length > 2 ? `<br>${this.h.esc(this.square(mpAreaM2(P)))}` : ""}</p>` : ""}`; }
  areasHtml(): string {
    const now = this.h.now(), day = (t: number): string => new Intl.DateTimeFormat(this.h.locale(), { dateStyle: "medium", timeStyle: "short" }).format(new Date(t * 1000));
    return `<div class="mp-row">${this.h.btn("x-area", this.h.t("mp_o_save"), { main: true })}</div>${this.area_says ? `<p role="status" class="mp-said">${this.h.esc(this.area_says)}</p>` : ""}${this.saved.map((a, i) => `<div class="mp-line"><span><b>${this.h.esc(a.name)}</b><small>${this.h.esc(`${this.h.t("mp_o_row", { n: this.num(a.roads), date: day(a.saved) })}${msOld(a, now) ? ` ${this.h.t("mp_o_old", { n: this.num(msDays(a, now)) })}` : ""}`)}</small></span>${this.h.btn(`x-see:${i}`, this.h.t("mp_v_show"))}${this.h.btn(`x-anew:${i}`, this.h.t("mp_o_update"))}${this.h.btn(`x-aname:${i}`, this.h.t("mp_l_edit"))}${this.h.btn(`x-drop:${i}`, this.h.t("mp_k_remove"))}</div>${this.naming === i ? `<label for="mp-x-area">${this.X("mp_name")}</label><input id="mp-x-area" class="mp-inp" data-in="map:x-area" maxlength="${DRAWN_NAME}" value="${this.h.esc(this.name)}" placeholder="${this.X("mp_e_new_x")}"><div class="mp-row">${this.h.btn(`x-anamed:${i}`, this.h.t("mp_k_save_area"), { main: true })}</div>` : ""}`).join("")}`;
  }
  private naming = -1;
  tap(p: LocPlace): boolean { if (!this.measuring) return false; this.points.push(p); return true; }
  /** k without its "x-". False when it is not one of these. */
  act(k: string, v: string): boolean {
    if (k === "measure") this.measuring = !this.measuring; else if (k === "undo") this.points.pop(); else if (k === "clear") { this.points = []; this.name = ""; this.measuring = this.drawing = false; }
    else if (k === "draw") { this.points = []; this.name = ""; this.measuring = this.drawing = true; }
    else if (k === "dsave") {
      this.again(); const name = this.name.trim().slice(0, DRAWN_NAME), a = { name, pts: [...this.points] }, room = AREA_MAX - this.saved.reduce((s, x) => s + x.text.length, 0) - JSON.stringify([...this.drawn, a]).length;
      const bad = !name ? "mp_d_name" : this.drawn.length >= DRAWN_MOST || room < 0 ? "mp_d_many" : locZoneProblems({ shape: "polygon", points: a.pts }).length || mtCrosses(a.pts) ? "mp_d_cross" : "";
      if (bad) this.draw_says = this.h.t(bad, bad === "mp_d_many" ? { n: this.num(DRAWN_MOST) } : undefined); else { this.drawn.push(a); this.write(); this.points = []; this.name = ""; this.measuring = this.drawing = false; this.draw_says = this.h.t("mp_k_saved_area"); }
    } else if (k === "dsee") { const a = this.drawn[Number(v)]; if (a) this.h.fit?.(a.pts); } else if (k === "ddrop") { this.drawn.splice(Number(v), 1); this.write(); }
    else if (k === "aname") { const a = this.saved[Number(v)]; this.naming = Number(v); this.name = a?.name ?? ""; } else if (k === "anamed") { const a = this.saved[Number(v)], n = this.name.trim().slice(0, DRAWN_NAME); if (a && n) { a.name = n; this.naming = -1; this.name = ""; this.write(); this.area_says = this.h.t("mp_k_saved_area"); } }
    else if (k === "anew") { const i = Number(v), a = this.saved[i]; if (a) { const r = msCut(this.h.net(), a.box, a.name, this.h.now(), AREA_MAX); if (typeof r === "string") this.area_says = this.h.t(r === "empty" ? "mp_o_empty" : "mp_o_big"); else { this.saved[i] = r; this.write(); this.area_says = this.h.t("mp_k_saved_area"); } } }
    else if (k === "area") {
      this.again(); const b = this.h.box(), mid = msMiddle(b), near = [...this.h.places].sort((p, q) => locDistanceM(p.at, mid) - locDistanceM(q.at, mid))[0]!, r = msCut(this.h.net(), b, near.name, this.h.now(), AREA_MAX - this.saved.reduce((s, a) => s + a.text.length, 0) - JSON.stringify(this.drawn).length);
      if (typeof r === "string") this.area_says = this.h.t(r === "empty" ? "mp_o_empty" : "mp_o_big"); else { this.saved.push(r); this.write(); this.area_says = this.h.t("mp_k_saved_area"); }
    } else if (k === "see") { const a = this.saved[Number(v)]; if (a) this.h.look(msMiddle(a.box), 14.5); } else if (k === "drop") { this.saved.splice(Number(v), 1); this.write(); } else return false;
    return true;
  }
}

export interface MtNews { at: LocPlace; kind: MpReportKind; t: number; /** Two people, or a checker, say so. */ sure: boolean }
/** What a service's map may offer besides its marks. Each one shows only when the service gives it. */
export interface MtOffer {
  /** Where many things are, for a heat map; `n` is how many one place stands for. */ heat?: readonly { at: LocPlace; n?: number }[];
  /** Parts of the map a person may switch off and on; marks, zones and ways name theirs. */ layers?: readonly { id: string; name: string }[];
  /** Listed by distance from the person: these places one by one, or simply the marks a person can press. */ near?: boolean | readonly { at: LocPlace; name: string; act: string }[];
  /** A person may draw areas of their own and see what is in them. */ inside?: MtInside;
  /** What people reported on the road (mapnet.ts mpNews keeps and ends it), each at its place. */ news?: readonly MtNews[];
  /** A trip to play again; `say` adds the service's own words for a moment. */ replay?: { track: readonly MpSeen[]; gap_s?: number; say?: (seen: MpSeen) => string };
}
/** What is switched on, and the panel's words for it. Its presses begin with "x-" like the tools above. */
export class MapOffer {
  heat = false; near = false; road = true; off = new Set<string>(); at: number | null = null;
  constructor(private h: Pick<MtToolsHost, "t" | "esc" | "locale" | "km" | "btn"> & { me: () => LocPlace | null; clock: (t: number) => string; when: (t: number) => string }) {}
  private X = (k: string, v?: Record<string, string | number>): string => this.h.esc(this.h.t(k, v));
  shows(layer?: string): boolean { return !layer || !this.off.has(layer); }
  /** The heat squares over the picture. */
  squares(o: MtOffer, wide: number): { squares: { pts: LocPlace[]; dark: number }[]; left_out: number } { return this.heat && o.heat ? mtShown(mtHeat(o.heat.map((x) => x.at), mtCellFor(wide), o.heat.map((x) => x.n ?? 1))) : { squares: [], left_out: 0 }; }
  /** Where the trip was at the moment of the slider; null while nobody plays it, or when it is not known. */
  moment(o: MtOffer): ReturnType<typeof mpReplay> | null { const t = o.replay?.track; return t?.length && this.at !== null ? mpReplay(t, [], this.at, o.replay!.gap_s) : null; }
  nearest<M extends { at: LocPlace }>(marks: readonly M[], most = 8): { mark: M; m: number }[] { const me = this.h.me(); return me ? marks.map((mark) => ({ mark, m: locDistanceM(me, mark.at) })).sort((a, b) => a.m - b.m).slice(0, most) : []; }
  /** near: the marks a person can press, with their names. */
  html(o: MtOffer, near: readonly { at: LocPlace; name: string; act: string }[]): string {
    const heat = o.heat ? `<div class="mp-row">${this.h.btn("x-heat", this.h.t("mp_heat"), { on: this.heat })}</div>${this.heat ? `<p class="mp-sub">${this.X("mp_heat_s", { n: MT_LEAST })}</p>` : ""}` : "";
    const layers = o.layers?.length ? `<h3>${this.X("mp_layers")}</h3><div class="mp-row">${o.layers.map((l) => this.h.btn(`x-layer:${l.id}`, l.name, { on: !this.off.has(l.id) })).join("")}</div>` : "";
    const list = this.near ? this.nearest(near) : [], by = o.near ? `<div class="mp-row">${this.h.btn("x-near", this.h.t("mp_near_me"), { on: this.near })}</div>${list.map(({ mark, m }) => `<button type="button" class="mp-opt" data-near="${mark.at[0]},${mark.at[1]}" data-act="${this.h.esc(mark.act)}"><span>${this.h.esc(mark.name)}</span><span class="mp-sub">${this.h.esc(this.h.km(m))}</span></button>`).join("")}` : "";
    return `${by}${heat}${this.newsHtml(o)}${layers}${this.replayHtml(o)}`;
  }
  /** Road news, the newest first: what it is, who says so and since when. A press goes there. */
  private newsHtml(o: MtOffer): string { return !o.news ? "" : `<div class="mp-row">${this.h.btn("x-news", this.h.t("mp_news"), { on: this.road })}</div>${this.road ? [...o.news].sort((a, b) => b.t - a.t).map((n) => `<button type="button" class="mp-opt" data-near="${n.at[0]},${n.at[1]}"><span>${this.X(`mp_r_${n.kind}`)}</span><span class="mp-sub">${this.X(n.sure ? "mp_news_sure" : "mp_news_one", { time: this.h.when(n.t) })}</span></button>`).join("") : ""}`; }
  private replayHtml(o: MtOffer): string { const t = o.replay?.track; if (!t?.length) return ""; const a = t[0]!.t, b = t[t.length - 1]!.t; return `<h3>${this.X("mp_replay")}</h3><input type="range" data-in="map:x-at" min="${a}" max="${b}" value="${this.at ?? a}" aria-label="${this.X("mp_replay")}"><p class="mp-said" data-replay>${this.saysHtml(o)}</p>`; }
  /** The line under the slider; it alone is written again while the slider moves. */
  saysHtml(o: MtOffer): string { const at = this.at ?? o.replay!.track[0]!.t, m = mpReplay(o.replay!.track, [], at, o.replay!.gap_s), more = m.at && m.seen && !m.between ? o.replay!.say?.(m.seen) : ""; return this.h.esc([this.h.clock(at), m.at === null ? this.h.t("mp_unknown") : m.between ? this.h.t("mp_worked") : more ?? ""].filter(Boolean).join(" · ")); }
  act(k: string, v: string): boolean { if (k === "heat") this.heat = !this.heat; else if (k === "near") this.near = !this.near; else if (k === "news") this.road = !this.road; else if (k === "layer") { if (this.off.has(v)) this.off.delete(v); else this.off.add(v); } else return false; return true; }
}
