/** LynkMap on the screen (MAP): the one page a person and an organisation use to look at the world, find a way, be guided, follow what moves
 *  and see the plans. It stays on the live map (ts/src/mapui.ts) and takes every rule from the engine (mapgeo, mapnet, maplive, mapnames,
 *  maparrive); nothing is worked out here twice. The page hands in the words, the country facts, the prices and its sample. Nothing here
 *  leaves the device, and no position is ever put in an event. Words: web/map (mp_). Styles: web/shell/map.css. */
import { MpScene } from "./mapdraw.js";
import type { MpOver, MpPicture } from "./mapdraw.js";
import { MAP_REG } from "./map.generated.js";
import { MAP_STYLES } from "./mapstyle.generated.js";
import { mpAlong, mpBearing, mpBorder, mpClock, mpDecimal, mpDegrees, mpGrid, mpHere, mpOffsetMin, mpPlus, mpRead, mpSun, mpTurn } from "./mapgeo.js";
import type { MpHere, MpPack, MpStyle } from "./mapgeo.js";
import { MpGuide } from "./mapnet.js";
import type { MpAsk, MpChoice, MpMode, MpNow, MpReportKind, MpRoute, MpStep } from "./mapnet.js";
import { LiveMap, mpFold } from "./maplive.js";
import { LiveNames } from "./mapnames.js";
import type { MnName } from "./mapnames.js";
import { LiveArrival } from "./maparrive.js";
import type { MaUse } from "./maparrive.js";
import { mpArrive } from "./mapwork.js";
import { MapUi } from "./mapui.js";
import type { MuPad } from "./mapui.js";
import { MapLand, mlNear } from "./mapplace.js";
import { mqRead } from "./mapask.js";
import { MapTeam, MT_PAGES } from "./mapteam.js";
import type { MlRoads, MlSource } from "./mapplace.js";
import { locDistanceM } from "./location.js";
import type { LocPlace } from "./location.js";

export interface MvFacts { currency: string; tz: string; name: string; locale: string }
export interface MvPlan { tier: string; name: string; cents: number; gives: string }
export interface MvHost {
  t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; locale: () => string; lang: () => string; home: () => { country: string; zone: string };
  dark: () => boolean; online: () => boolean; still: () => boolean; facts: (cc: string) => MvFacts | null; plans: () => { currency: string; list: MvPlan[]; year_months: number; api: readonly { name: string; price: string }[]; best: string };
  now: () => number; keep: (k: "style" | "miles", v: string | null) => void; kept: (k: "style" | "miles") => string | null; pictures: Readonly<Record<string, string>>; font: string; voice: { on: () => boolean; set: (on: boolean) => void; say: (text: string) => boolean };
}
type OldName = [string, string | null, string | null, boolean?];
/** A name with the days it was used. */
const named = ([text, from, to, also]: OldName): MnName => ({ lang: "en", text, ...(from ? { from } : {}), ...(to ? { to } : {}), ...(also ? { also: true } : {}) });
type Tab = "explore" | "route" | "track" | "plans"; type End = { name: string; at: LocPlace };
interface Way { r: MpRoute; ask: MpAsk; steps: MpStep[]; line: LocPlace[]; far: boolean; why: MpChoice; gap_m: number; borders: { at: number; cc: string | null; says: string; said?: boolean }[] }
interface Unit { id: string; n: string; kind: "truck" | "moto" | "ship" | "plane"; job: string; line: LocPlace[]; at_m: number; len: number; mms: number; fast: number; held: boolean }
interface Trip { way: Way; g: MpGuide; m: number; t: number; x: number; dark: boolean; off: { line: LocPlace[]; u: number; len: number } | null; now: MpNow | null; turn: number; arr: LiveArrival; stage: string; sec: number; at: LocPlace; shown: boolean; reroutes: number }
const MV_TABS: readonly Tab[] = ["explore", "route", "track", "plans"], MODES: readonly MpMode[] = ["car", "motorbike", "walk", "bicycle", "bus", "truck"], USES: readonly MaUse[] = ["person", "meeting", "delivery", "collection", "field_visit", "booking", "travel", "school_bus", "help"], ROAD: readonly MpReportKind[] = ["flood", "closed", "pothole", "accident"];
/** The map's own signs for a turn and for what moves; they turn and move with the map, so they are part of its drawing. */
const SIGN: Readonly<Record<string, string>> = { roundabout: "M12 21v-4M12 17a5 5 0 1 1 5-5M17 12h4M18 8l4 4-4 4", go_on: "M12 21V4M5 11l7-7 7 7", right: "M6 21v-9q0-4 4-4h9M14 3l5 5-5 5", left: "M18 21v-9q0-4-4-4H5M10 3L5 8l5 5", slight_right: "M9 21v-7l8-8M10 5h8v8", slight_left: "M15 21v-7L7 6M14 5H6v8", turn_round: "M17 21V9q0-5-5-5T7 9v9M3 14l4 4 4-4", arrive: "M6 21V4h12l-3 4 3 4H6",
  truck: "M2 6h12v10H2zM14 9h4l4 4v3h-8M6 19a1 1 0 1 0 .1 0M18 19a1 1 0 1 0 .1 0", moto: "M5 17a3 3 0 1 0 .1 0M19 17a3 3 0 1 0 .1 0M5 17l5-6h6l3 6M14 7h3l2 4", ship: "M3 15h18l-3 5H6zM7 15V9h9l3 6M11 9V4", plane: "M12 2v20M12 9L2 15M12 9l10 6M12 19l-4 3M12 19l4 3" };
/** Coordinates keep their own order inside a right-to-left line. */
const flat = (x: string | null): string | null => (x ? `\u2066${x}\u2069` : null);
const sign = (k: string): string => `<svg class="mp-sign" viewBox="0 0 24 24" aria-hidden="true"><path d="${SIGN[k] ?? SIGN[k.replace("sharp_", "")] ?? SIGN["go_on"]}"/></svg>`;
const CITY: LocPlace = [-1_284_100, 36_821_900], INNER: readonly End[] = [{ name: "Upper Hill", at: [-1_299_000, 36_816_000] }, { name: "Westlands", at: [-1_267_600, 36_810_800] }, { name: "Nairobi", at: CITY }, { name: "Eastleigh", at: [-1_275_000, 36_850_000] }];

export class MapView {
  tab: Tab = "explore"; low = false; private el!: HTMLElement; private ui!: MapUi; private live: LiveMap; private names: LiveNames; private town = new Map<string, { at: LocPlace; zoom: number }>(); private land: MapLand; private city: MpScene; private world: MpScene | null = null; private lang = "";
  private flat = false; private grid = true; private night = false; private style: MpStyle | null; private miles: boolean | null; private styles = false; private pic: Partial<Record<string, MpPicture>> = {};
  private chosen: End | null = null; private said = ""; private answer: { q: string; text: string } | null = null; private readonly typed: Record<string, string> = {}; private blank(): void { for (const k of Object.keys(this.typed)) delete this.typed[k]; } private found: { name: string; by: string; at: LocPlace; zoom: number }[] = []; private query = ""; private road = ""; private who = 1;
  private from: End = INNER[0]!; private to: End = INNER[1]!; private mode: MpMode = "car"; private ways: Way[] = []; private pick = 0; private use: MaUse = "person"; private why = ""; private asking: "from" | "to" | null = null; private team: MapTeam;
  private units: Unit[] = []; private follow: Unit | null = null; private yearly = false; private trip: Trip | null = null; private word = { text: "", until: 0 }; private frame = 0; private then = 0; private live_at = 0; private puck: HTMLElement | null = null;

  constructor(private h: MvHost, src: MlSource, private born = h.now()) {
    this.land = new MapLand(src, (cc) => h.facts(cc)?.tz ?? null); this.city = new MpScene({});
    this.live = new LiveMap([{ id: "me", role: "owner" }], "pro", h.now, { digest: (s) => s, code: () => String(this.born) }); this.names = new LiveNames(h.now, (x) => { let k = 2166136261; for (const c of x) k = Math.imul(k ^ c.codePointAt(0)!, 16777619) >>> 0; return k.toString(36); });
    this.team = new MapTeam({ t: h.t, esc: h.esc, locale: h.locale, now: h.now, money: (p) => h.facts(this.land.country(p) ?? h.home().country)?.currency ?? "", live: this.live, city: () => this.land.city(), km: this.km, long: this.long, clock: (p, t) => this.clock(p, t), btn: (a, x, o) => this.btn(a, x, o), field: (i, l, e) => this.field(i, l, e), select: (i, l, o, x) => this.select(i, l, o, x), typed: this.typed, warn: () => MAP_STYLES[this.look()].trail, show: (pts) => this.around(pts), read: (x) => { const { r, ends } = this.read(x); return { m: r.m, s: r.s, numbers: r.numbers, at: ends[0]?.at ?? null, name: ends[0]?.name ?? "" }; } }, INNER);
    const s = h.kept("style"); this.style = s && s in MAP_STYLES ? (s as MpStyle) : null; const m = h.kept("miles"); this.miles = m === null ? null : m === "1";
    const old = JSON.parse(src.names) as { c: [string, OldName[]][]; t: [string, OldName[]][] }, was = new Map(old.t); this.before = new Map(old.c);
    this.land.towns.forEach((x, i) => { const id = `t${i}`, o = was.get(`${x.name}|${x.cc}`) ?? [...was].find(([k, n]) => k.endsWith(`|${x.cc}`) && n.some((y) => y[0] === x.name))?.[1]; this.names.add({ id, kind: "town", local: "en", names: o ? o.map(named) : [{ lang: "en", text: x.name }] }); this.town.set(id, { at: x.at, zoom: 9 }); });
  }
  // ---- words and figures, all in the reader's language and units
  private T = (k: string, v?: Record<string, string | number>): string => this.h.t(k, v); private X = (k: string, v?: Record<string, string | number>): string => this.h.esc(this.h.t(k, v));
  private num = (n: number, o: Intl.NumberFormatOptions = {}): string => new Intl.NumberFormat(this.h.locale(), o).format(n);
  private get mi(): boolean { return this.miles ?? (MAP_REG.geo.speed_mph as readonly string[]).includes(this.h.home().country); }
  private unit = (n: number, unit: string, d = 0): string => this.num(n, { style: "unit", unit, unitDisplay: "short", maximumFractionDigits: d });
  private km = (m: number): string => (this.mi ? (m < 290 ? this.unit(Math.round((m * 3.28084) / 50) * 50, "foot") : this.unit(m / 1609.344, "mile", m < 16_093 ? 1 : 0)) : m < 950 ? this.unit(Math.round(m / 10) * 10, "meter") : this.unit(m / 1000, "kilometer", m < 10_000 ? 1 : 0));
  private pace = (mms: number): string => (this.mi ? this.unit(Math.round((mms * 0.0036) / 1.609344), "mile-per-hour") : this.unit(Math.round(mms * 0.0036), "kilometer-per-hour"));
  private long = (s: number): string => (s < 3600 ? this.unit(Math.max(1, Math.round(s / 60)), "minute") : `${this.unit(Math.floor(s / 3600), "hour")} ${this.unit(Math.round((s % 3600) / 60), "minute")}`);
  private land_name = (cc: string): string => { try { return new Intl.DisplayNames([this.h.locale(), "en"], { type: "region" }).of(cc) ?? cc; } catch { return this.h.facts(cc)?.name ?? cc; } };
  private cash = (c: string): string => { try { return `${new Intl.DisplayNames([this.h.locale(), "en"], { type: "currency" }).of(c)} (${c})`; } catch { return c; } };
  private here(p: LocPlace, t = this.h.now()): MpHere { return mpHere(p, t, { locale: this.h.locale() }, { country: (q) => this.land.country(q), zone: (q) => this.land.zones(q, t)[0]! }, (cc): MpPack | null => { const f = this.h.facts(cc); return f ? { currency: f.currency, confirmed: false } : null; }); }
  private clock(p: LocPlace, t: number): string { return this.land.zones(p, t).map((z) => new Intl.DateTimeFormat(this.h.locale(), { timeZone: z, hour: "2-digit", minute: "2-digit", ...(t - this.h.now() > 43_200 ? { weekday: "short" } : {}) }).format(new Date(t * 1000))).join(" / "); }
  /** The time at the place, with the reader's own beside it only where the two differ. */
  private both(p: LocPlace, t: number): string { const z = this.land.zones(p, t)[0]!, mine = this.h.home().zone; return mpOffsetMin(z, t) === mpOffsetMin(mine, t) ? this.clock(p, t) : this.T("mp_there", { a: this.clock(p, t), b: mpClock(mine, t, this.h.locale()) }); }
  private apart(min: number): string { const m = Math.abs(min); return [m >= 60 ? this.unit(Math.floor(m / 60), "hour") : "", m % 60 ? this.unit(m % 60, "minute") : ""].filter(Boolean).join(" "); }
  private rows(list: readonly (readonly [string, string | null | undefined | false])[]): string { return `<dl class="mp-dl">${list.filter((r) => r[1]).map(([a, b]) => `<dt>${this.h.esc(a)}</dt><dd>${this.h.esc(b as string)}</dd>`).join("")}</dl>`; }
  private btn(act: string, text: string, o: { main?: boolean; on?: boolean; id?: string } = {}): string { return `<button type="button" data-act="map:${this.h.esc(act)}"${o.id ? ` id="${o.id}"` : ""}${o.main ? ` class="mp-main"` : ""}${o.on === undefined ? "" : ` aria-pressed="${o.on}"`}>${this.h.esc(text)}</button>`; }
  private field(id: string, label: string, hint: string): string { return `<label for="mp-${id}">${this.h.esc(label)}</label><input id="mp-${id}" data-in="map:${id}" class="mp-inp" maxlength="80" placeholder="${this.h.esc(hint)}" value="${this.h.esc(this.typed[id] ?? "")}">`; }
  private select(id: string, label: string, list: readonly (readonly [string, string])[], value: string): string { return `<div><label for="mp-${id}">${this.h.esc(label)}</label><select id="mp-${id}" data-in="map:${id}">${list.map(([v, n]) => `<option value="${this.h.esc(v)}"${v === value ? " selected" : ""}>${this.h.esc(n)}</option>`).join("")}</select></div>`; }

  // ---- the page
  mount(el: HTMLElement): void {
    this.el = el; el.classList.add("mp"); el.innerHTML = `<div class="mp-map" id="mpMap"><canvas tabindex="0"></canvas><div class="mp-marks"></div></div><div class="mp-cross" aria-hidden="true"></div><div class="mp-top"></div><div class="mp-xy" aria-live="off"></div><div class="mp-tools"></div><div class="mp-turn" aria-live="polite" hidden></div><div class="mp-says"></div><section class="mp-panel"><button type="button" class="mp-grab" data-act="map:panel"><i></i></button><div class="mp-body" data-wait-area data-shape="list"></div><div class="mp-tabs" role="tablist"></div></section>`;
    this.ui = new MapUi(this.q(".mp-map"), this.q(".mp-map canvas") as HTMLCanvasElement, this.q(".mp-marks"), () => ({ style: this.look(), city: this.city, world: this.world, over: this.over(), font: this.h.font, picture: this.pic[this.look()] ?? null }), { move: () => this.moved(), tap: (p) => this.tap(p) }, { at: [8_000_000, 24_000_000], zoom: 0.9 }, this.h.still);
    new ResizeObserver(() => { this.ui.size(); this.room(); }).observe(this.q(".mp-map")); this.words(); this.then = performance.now(); const beat = (n: number): void => { if (!this.el.isConnected) return; this.beat(Math.min(100, n - this.then)); this.then = n; this.frame = requestAnimationFrame(beat); }; this.frame = requestAnimationFrame(beat);
  }
  stop(): void { cancelAnimationFrame(this.frame); }
  private q(sel: string): HTMLElement { return this.el.querySelector<HTMLElement>(sel)!; }
  private look(): MpStyle { return this.style ?? (this.h.dark() ? "dark" : "standard"); }
  /** Everything with a word on it again: a new language, country, theme or internet. The map itself stays as it is. */
  words(): void {
    if (this.lang !== this.h.lang()) { this.lang = this.h.lang(); this.world = this.land.scene(this.land_name, this.wide_open ? this.land.wide().lines : []); this.countries(); if (this.units.length) this.fleet(); if (this.chosen && !this.trip) this.said = ""; this.answer = null; if (this.ways.length && !this.trip) this.route(false); }
    const X = this.X, tool = (a: string, k: string, on?: boolean): string => this.btn(a, this.T(k), on === undefined ? {} : { on });
    this.q(".mp-map canvas").setAttribute("aria-label", this.T("mp_map")); this.q(".mp-panel").setAttribute("aria-label", this.T("mp_panel")); this.q(".mp-grab").setAttribute("aria-label", this.T("mp_panel"));
    if (!this.q(".mp-top").contains(document.activeElement) || !this.q(".mp-top input")) this.q(".mp-top").innerHTML = `<form class="mp-find" role="search" data-map-find><input id="mp-q" aria-label="${X("mp_search")}" data-in="map:q" autocomplete="off" enterkeyhint="search" placeholder="${X(this.asking === "from" ? "mp_where_from" : this.asking === "to" ? "mp_where_to" : "mp_search")}" value="${this.h.esc(this.query)}"><button type="button" class="mp-main" data-act="map:find">${X("mp_find")}</button></form><div class="mp-res"></div>`;
    this.q(".mp-tools").innerHTML = tool("look", "mp_style", this.styles) + tool("globe", "mp_globe", !this.flat) + tool("tilt", "mp_tilt", this.ui.cam.tilt > 5) + tool("grid", "mp_grid", this.grid) + tool("night", "mp_night", this.night) + tool("north", "mp_north") + `<button type="button" data-act="map:in" aria-label="${X("mp_in")}">+</button><button type="button" data-act="map:out" aria-label="${X("mp_out")}">−</button>`;
    this.q(".mp-tabs").innerHTML = MV_TABS.map((k) => `<button type="button" role="tab" data-act="map:tab:${k}" aria-selected="${this.tab === k}">${X(`mp_t_${k}`)}</button>`).join(""); this.results(); this.panel(); this.moved(); this.ui.paint(); this.picture();
  }
  private countries(): void { for (const l of this.land.lands) if (l.cc) { const n = this.land_name(l.cc); if (this.names.places.has(l.cc)) continue; this.names.add({ id: l.cc, kind: "country", local: "en", names: this.before.get(l.cc)?.map(named) ?? [{ lang: "en", text: new Intl.DisplayNames(["en"], { type: "region" }).of(l.cc) ?? n }] }); this.town.set(l.cc, { at: l.at, zoom: Math.max(3, Math.min(6, 6.4 - Math.log2(1 + (l.box[3] - l.box[1]) / 1e6) * 0.6)) }); } }
  private picture(): void { const s = this.look(), src = this.h.pictures[s]; if (!src || this.pic[s]) return; const i = new Image(); i.onload = () => { const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; const g = c.getContext("2d", { willReadFrequently: true }); if (!g) return; g.drawImage(i, 0, 0); this.pic[s] = { w: i.width, h: i.height, data: g.getImageData(0, 0, i.width, i.height).data }; this.ui.paint(); }; i.src = src; }
  private over(): MpOver {
    const w = this.tab === "route" ? this.trip?.way ?? this.ways[this.pick] : undefined, T = this.trip, pins = [...(this.chosen && this.tab === "explore" ? [{ id: "chosen", at: this.chosen.at, chosen: true }] : []), ...(this.tab === "explore" ? this.live.places.map((p) => ({ id: p.id, at: p.at, name: p.name })) : []), ...(w && !T ? [{ id: "to", at: w.line[w.line.length - 1]!, chosen: true }] : [])];
    return { grid: this.grid, grid_words: { equator: `${this.T("mp_equator")} 0°`, prime: `${this.T("mp_prime")} 0°` }, night_at: this.night ? this.h.now() : null, credit: false, pins, news: this.live.news().map((n) => this.middleOf(n.road)).filter((p): p is LocPlace => !!p), ...(w ? { route: w.line } : {}), ...(this.follow ? { trail: this.follow.line } : {}), ...(this.tab === "track" && this.team.page ? { areas: this.team.areas(), ...this.team.lines(), pins: this.team.pins() } : {}), me: T?.dark ? { at: T.at, turn: null, acc_m: 60, estimated: true } : null };
  }
  private middleOf(road: string): LocPlace | null { const n = (road[0] === "w" ? this.land.wide() : this.land.city()).net, r = n.roads.get(road); return r ? r.via?.[r.via.length >> 1] ?? mpAlong(n.nodes.get(r.a)!.at, n.nodes.get(r.b)!.at, 0.5) : null; }
  private get large(): boolean { return this.el.clientWidth >= 700; }
  private room(): MuPad { const w = this.large; this.el.dataset["wide"] = String(w); return w ? { top: 0, bottom: 0, left: this.rtl ? 0 : 390, right: this.rtl ? 390 : 0 } : { top: 60, left: 0, right: 0, bottom: Math.min(this.q(".mp-panel").offsetHeight, this.el.clientHeight * 0.55) }; }
  private get rtl(): boolean { return getComputedStyle(this.el).direction === "rtl"; }
  private moved(): void {
    const c = this.ui.cam, T = this.trip, p = c.pad ?? { top: 0, right: 0, bottom: 0, left: 0 }, x = this.q(".mp-cross").style; x.left = `${(p.left + c.w - p.right) / 2}px`; x.top = `${(p.top + c.h - p.bottom) / 2}px`;
    this.tool("tilt", c.tilt > 5); if (!T) this.q(".mp-xy").textContent = `\u2066${mpDecimal(c.at, 5)} · ${this.num(c.zoom, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}×\u2069`; const far = !this.wide_open && c.zoom > 5.5; if (far) this.widen();
    if (c.zoom > 11 && !this.city_open && this.nearCity(c.at)) this.streets(); this.says();
  }
  private before: Map<string, OldName[]>; private wide_open = false; private city_open = false;
  private widen(): void { this.wide_open = true; this.world = this.land.scene(this.land_name, this.land.wide().lines); this.ui.paint(); }
  private streets(): void { this.city_open = true; const c = this.land.city(); this.city = new MpScene({ lines: c.lines, labels: INNER.map((x) => ({ at: x.at, name: x.name, kind: "area", size: 1 })) }); this.ui.paint(); }
  private nearCity(p: LocPlace): boolean { return locDistanceM(p, CITY) < 30_000; }
  private last_says = "";
  private says(): void {
    const T = this.trip, now = performance.now(), html = `${this.ui.cam.zoom >= 8 ? `<div class="mp-credit">${this.h.esc(MAP_REG.credit)}</div>` : ""}${T && (!this.h.online() || this.cut) ? `<div class="mp-net">${this.X("mp_net")}</div>` : ""}${this.word.text && (now < this.word.until || T?.dark) ? `<div class="mp-word" role="status">${this.h.esc(this.word.text)}</div>` : ""}`;
    if (html !== this.last_says) { this.last_says = html; this.q(".mp-says").innerHTML = html; }
  }
  private cut = false;
  private tell(text: string): void { this.word = { text, until: performance.now() + 6_000 }; this.says(); }
  private open(y: boolean): void { this.low = !y; const p = this.q(".mp-panel"); p.classList.toggle("low", this.low); this.q(".mp-grab").setAttribute("aria-expanded", String(y)); }
  private panel(top = false): void {
    const b = this.q(".mp-body"), at = b.scrollTop, had = (document.activeElement as HTMLElement | null)?.id, opened = [...b.querySelectorAll("details[open]")].map((d) => d.id); this.q(".mp-panel").classList.toggle("tall", this.tab === "plans"); this.q(".mp-panel").classList.toggle("low", this.low); this.q(".mp-grab").setAttribute("aria-expanded", String(!this.low));
    b.innerHTML = this.trip ? (this.trip.shown ? this.arrivedHtml() : this.guideHtml()) : this.styles ? this.stylesHtml() : this.tab === "explore" ? (this.chosen ? this.placeHtml(this.chosen) : this.exploreHtml()) : this.tab === "route" ? this.routeHtml() : this.tab === "track" ? this.trackHtml() : this.plansHtml();
    if (!top) { for (const id of opened) if (id) b.querySelector<HTMLDetailsElement>(`#${id}`)?.setAttribute("open", ""); b.scrollTop = at; if (had) b.querySelector<HTMLElement>(`#${CSS.escape(had)}`)?.focus({ preventScroll: true }); } else b.scrollTop = 0; if (this.trip) this.numbers(); this.tool("look", this.styles);
  }

  // ---- looking around
  private exploreHtml(): string {
    const go: readonly [string, LocPlace, number][] = [[this.T("mp_world"), [8_000_000, 24_000_000], this.large ? 1.8 : 0.9], [this.T("mp_africa"), [3_000_000, 18_000_000], 2.8], ["Kigali", [-1_950_000, 30_060_000], 8], ["Douala", [4_050_000, 9_700_000], 8], ["Nairobi", CITY, 14.4]];
    return `<h2>${this.X("mp_world_h")}</h2><p class="mp-sub">${this.X("mp_world_s")}</p><div class="mp-row">${go.map(([n, p, z]) => this.btn(`fly:${p[0]},${p[1]},${z}`, n)).join("")}</div>${this.assistHtml(null)}${this.live.places.length ? `<h2>${this.X("mp_places")}</h2>${this.live.places.map((p) => `<button type="button" class="mp-opt" data-act="map:mine:${p.id}"><span>${this.h.esc(p.name)}<small>${this.h.esc(p.landmark ?? "")}</small></span></button>`).join("")}` : ""}<h3>${this.X("mp_units")}</h3><div class="mp-seg">${this.btn("miles:0", this.T("mp_km"), { on: !this.mi })}${this.btn("miles:1", this.T("mp_mi"), { on: this.mi })}</div><p class="mp-sub">${this.X("mp_sample")}</p>`;
  }
  private facts(p: LocPlace): string {
    const now = this.h.now(), h = this.here(p, now), mine = h.offset_min - mpOffsetMin(this.h.home().zone, now), sun = mpSun(p, now), town = this.land.town(p, 60_000);
    return this.rows([[this.T("mp_decimal"), flat(mpDecimal(p, 5))], [this.T("mp_degrees"), flat(mpDegrees(p))], ["Plus Code", flat(mpPlus(p, 11))], [this.T("mp_ugrid"), flat(mpGrid(p))], [this.T("mp_country"), h.country ? this.land_name(h.country) : this.T("mp_sea")], [this.T("mp_near"), town && `${town.name}, ${this.km(locDistanceM(town.at, p))}`], [this.T("mp_time"), this.clock(p, now)], ["", mine ? this.T(mine > 0 ? "mp_ahead" : "mp_behind", { time: this.apart(mine) }) : this.T("mp_same_time")],
      [this.T("mp_money"), h.money && this.cash(h.money)], [this.T("mp_side"), h.left === null ? null : this.T(h.left ? "mp_left" : "mp_right")], [this.T("mp_signs"), h.sign_unit && this.unit(h.sign_unit === "mi" ? 30 : 50, h.sign_unit === "mi" ? "mile-per-hour" : "kilometer-per-hour")], [this.T("mp_sun"), sun > 0 ? this.T("mp_sun_up", { n: this.num(sun) }) : this.T("mp_sun_down")]]);
  }
  private localHtml(p: LocPlace): string {
    const cc = this.land.country(p), f = cc ? this.h.facts(cc) : null; if (!cc || !f) return ""; const L = f.locale, safe = (x: () => string | undefined): string | null => { try { return x() ?? null; } catch { return null; } }, day = new Date(Date.UTC(2026, 11, 31, 14, 30));
    return `<details id="mpLocal"><summary>${this.X("mp_local")}</summary>${this.rows([[this.T("mp_called"), safe(() => new Intl.DisplayNames([L], { type: "region" }).of(cc))], [this.T("mp_money"), safe(() => new Intl.NumberFormat(L, { style: "currency", currency: f.currency }).format(1234567.5))], [this.T("mp_numbers"), safe(() => new Intl.NumberFormat(L).format(1234567.89))], [this.T("mp_date"), safe(() => new Intl.DateTimeFormat(L, { dateStyle: "short", timeStyle: "short", timeZone: "UTC" }).format(day))]])}<p class="mp-sub">${this.X("mp_unconfirmed")}</p></details>`;
  }
  private placeHtml(c: End): string {
    const p = c.at, mine = this.live.places.find((x) => x.at[0] === p[0] && x.at[1] === p[1]), onland = !!this.land.country(p), hit = this.nameHere(c);
    const door = mine ? `<details id="mpDoor" open><summary>${this.X("mp_yours")}</summary><p>${this.h.esc(mine.landmark ?? "")}</p><div class="mp-row">${this.btn(`forget:${mine.id}`, this.T("mp_remove"))}</div></details>` : `<details id="mpDoor"><summary>${this.X("mp_save")}</summary>${this.field("name", this.T("mp_name"), this.T("mp_name_x"))}${this.field("mark", this.T("mp_mark"), this.T("mp_mark_x"))}<div class="mp-row">${this.btn("save", this.T("mp_save"), { main: true })}</div></details>`;
    const news = this.land.inCity(p) ? `<details id="mpNews"><summary>${this.X("mp_report")}</summary><div class="mp-row">${ROAD.map((k) => this.btn(`report:${k}`, this.T(`mp_r_${k}`))).join("")}</div>${this.road ? `<div class="mp-row">${this.btn("second", this.T("mp_second"))}</div>` : ""}</details>` : "";
    const renamed = hit.length ? `<details id="mpName"><summary>${this.X("mp_renamed")}</summary>${this.select("which", this.T("mp_which"), hit, this.typed["which"] ?? hit[0]![0])}${this.field("now", this.T("mp_new_name"), this.T("mp_new_name_x"))}<div class="mp-row">${this.btn("rename", this.T("mp_tell"), { main: true })}</div></details>` : "";
    const past = hit.flatMap(([id]) => (c.name && this.names.name(id)?.text === c.name || c.name === this.land_name(id) ? this.names.history(id).filter((n) => n.to).map((n) => n.text) : []));
    return `<h2>${this.h.esc(c.name || this.T("mp_point"))}</h2>${past.length ? `<p class="mp-sub">${this.X("mp_once", { name: this.list(past) })}</p>` : ""}${this.said ? `<p role="status" class="mp-said">${this.h.esc(this.said)}</p>` : ""}${this.facts(p)}<div class="mp-row">${this.btn("copy", this.T("mp_copy"), { id: "mpCopy" })}${onland ? this.btn("start", this.T("mp_start_here")) + this.btn("go", this.T("mp_go_here"), { main: true }) : ""}</div>${this.assistHtml(c)}${this.localHtml(p)}${door}${news}${renamed}`;
  }
  /** What may have a new name at this point: its street, its town, its country. */
  private nameHere(c: End): [string, string][] {
    const out: [string, string][] = [], p = c.at; if (this.land.inCity(p)) { const s = this.streetAt(p); if (s) { const id = `s${s}`; if (!this.names.places.has(id)) this.names.add({ id, kind: "street", local: "en", names: [{ lang: "en", text: s }] }); out.push([id, this.names.name(id)!.text]); } }
    const t = this.land.town(p, 15_000), i = t ? this.land.towns.indexOf(t) : -1; if (t) out.push([`t${i}`, this.names.name(`t${i}`)?.text ?? t.name]); const cc = this.land.country(p); if (cc && this.names.places.has(cc)) out.push([cc, this.land_name(cc)]); return out;
  }
  private roadAt(p: LocPlace): string { const n = this.land.city().net; let best = "", m = Infinity; for (const r of n.roads.values()) { const d = locDistanceM(mpAlong(n.nodes.get(r.a)!.at, n.nodes.get(r.b)!.at, 0.5), p); if (d < m && r.name) { m = d; best = r.id; } } return best; }
  private streetAt = (p: LocPlace): string => this.land.city().net.roads.get(this.roadAt(p))?.name ?? "";
  private tap(p: LocPlace): void { if (this.trip) return; if (this.tab === "track" && this.team.page) { if (this.team.tap(p)) { this.open(true); this.panel(); } this.ui.paint(); return; } this.choose({ name: "", at: p }); }
  private choose(c: End): void { this.chosen = c; this.said = ""; this.answer = null; this.road = ""; this.styles = false; this.blank(); this.go("explore"); this.open(true); this.panel(true); this.ui.paint(); }
  private stylesHtml(): string { return `<h2>${this.X("mp_style")}</h2><div class="mp-looks">${(Object.keys(MAP_STYLES) as MpStyle[]).map((k) => { const s = MAP_STYLES[k]; return `<button type="button" class="mp-look" data-act="map:style:${k}" aria-pressed="${this.look() === k}"><svg viewBox="0 0 96 56" aria-hidden="true" preserveAspectRatio="none"><rect width="96" height="56" fill="${s.land}"/><path d="M0 0h52L18 56H0z" fill="${s.sea}"/><path d="M96 0v22L74 0z" fill="${s.park}"/><path d="M30 56L78 0" stroke="${s.main}" stroke-width="7" fill="none"/><path d="M52 24l44 20" stroke="${s.min}" stroke-width="4" fill="none"/></svg>${this.X(`mp_st_${k}`)}</button>`; }).join("")}</div><div class="mp-row">${this.btn("style:", this.T("mp_auto"), { on: !this.style })}${this.btn("look", this.T("mp_close"), { main: true })}</div>`; }

  // ---- search: coordinates in any writing, own places, streets, towns, countries, and names of before
  private search(): void {
    const q = this.query.trim(), out: typeof this.found = [], add = (x: (typeof this.found)[number]): void => { if (!out.some((o) => locDistanceM(o.at, x.at) < 50)) out.push(x); }, read = q ? mpRead(q, this.ui.cam.at) : null; this.found = out; if (!q) return;
    if (read) { add({ name: mpDecimal(read.place, 5), by: this.T("mp_coords"), at: read.place, zoom: 14 }); return; } if (q.length < 2) return; const k = mpFold(q);
    for (const x of this.live.search(q, this.ui.cam.at, 3)) if (x.place) add({ name: x.place.name, by: x.place.landmark ?? this.T("mp_yours"), at: x.at, zoom: 16 });
    for (const l of this.land.lands) if (l.cc && mpFold(this.land_name(l.cc)).startsWith(k)) { const s = this.town.get(l.cc); if (s) add({ name: this.land_name(l.cc), by: this.T("mp_country"), ...s }); }
    for (const x of INNER) if (mpFold(x.name).includes(k)) add({ name: x.name, by: "Nairobi", at: x.at, zoom: 15 });
    for (const x of this.names.find(q, "en", 8)) { const s = this.town.get(x.id); if (s) { const c = this.names.places.get(x.id)!.kind === "country", t = c ? null : this.land.towns[+x.id.slice(1)]; add({ name: c ? this.land_name(x.id) : x.now, by: x.old ? this.T("mp_once", { name: x.by }) : c ? this.T("mp_country") : this.land_name(t!.cc), ...s }); } }
    if (k.length > 2) for (const r of this.land.city().net.roads.values()) if (r.name && mpFold(r.name).includes(k) && !out.some((o) => mpFold(o.name) === mpFold(r.name!))) { if (out.length > 5) break; add({ name: r.name, by: `${this.T("mp_street")}, Nairobi`, at: this.middleOf(r.id)!, zoom: 16 }); }
    this.found = out.slice(0, 6);
  }
  private results(): void { const el = this.el.querySelector<HTMLElement>(".mp-res"); if (el) el.innerHTML = !this.query.trim() ? "" : this.found.length ? this.found.map((x, i) => `<button type="button" data-act="map:hit:${i}">${this.h.esc(x.name)}<small>${this.h.esc(x.by)}</small></button>`).join("") : `<p>${this.X("mp_nothing")}</p>`; }
  private hit(i: number): void {
    const x = this.found[i]; if (!x) return; this.query = ""; this.found = []; const box = this.el.querySelector<HTMLInputElement>(".mp-top input"); if (box) { box.value = ""; box.blur(); } this.results(); const e = { name: x.name, at: x.at };
    if (this.asking) { if (this.asking === "from") this.from = e; else this.to = e; this.asking = null; this.words(); this.go("route"); this.route(true); return; } this.choose(e); this.ui.go({ at: x.at, zoom: x.zoom, fly: true, tilt: 0, turn: 0, pad: this.room() });
  }

  // ---- LynkAssist on the map: it answers from the map and says how it knows; it never moves, stops or follows anyone
  private assistHtml(c: End | null): string {
    const Q = ["far", "change", "leave"] as const, mine = this.from.name, ready = c && this.land.country(c.at) ? `<div class="mp-row">${Q.map((q) => this.btn(`ask:${q}`, this.T(`mp_q_${q}`, { place: mine }), { on: this.answer?.q === q })).join("")}</div>` : "";
    return `<details id="mpAsk"${this.answer ? " open" : ""}><summary>${this.X(c ? "mp_ask" : "mp_ask_map")}</summary>${ready}${this.field("ask", this.T("mp_ask_yours"), this.T("mp_ask_hint"))}<div class="mp-row">${this.btn("asked", this.T("mp_ask_go"), { main: true })}</div>${this.answer ? `<div class="mp-said" role="status">${this.answer.text.split("\n").map((x) => `<p>${this.h.esc(x)}</p>`).join("")}${this.answer.q === "none" ? "" : `<small>${this.X("mp_ask_how")}</small>`}</div>` : ""}</details>`;
  }
  private wayTo(a: End, c: End, mode: MpMode): MpRoute | null { const R = this.land.inCity(a.at) && this.land.inCity(c.at) ? this.land.city() : this.land.wide(), x = mlNear(R, a.at), y = mlNear(R, c.at, R.part.get(x.node) ?? null), r = x.m < 60_000 && y.m < 60_000 && x.node !== y.node ? R.net.route({ from: x.node, to: y.node, mode, at: this.h.now(), news: this.live.news() }) : null; return r?.ok ? r : null; }
  private noWay(a: End, c: End): string { return this.T("mp_ans_none", { km: this.km(locDistanceM(a.at, c.at)) }); }
  private changes(a: End, c: End): string { const d = mpBorder(this.here(a.at), this.here(c.at)), says = d ? [d.to && d.from !== d.to ? this.T("mp_now_in", { country: this.land_name(d.to) }) : "", d.side ? this.T(d.side === "left" ? "mp_keep_left" : "mp_keep_right") : "", d.clock_min ? this.T("mp_clock", { n: `${d.clock_min > 0 ? "+" : "−"}${this.apart(d.clock_min)}` }) : "", d.money ? this.T("mp_pay", { money: this.cash(d.money) }) : ""].filter(Boolean) : []; return says.join(" "); }
  /** When to go, to be there at a time of the day by the clock of the place itself. */
  private leaveAt(a: End, c: End, s: number, min: number): string { const now = this.h.now(), z = this.land.zones(c.at, now)[0]!, off = mpOffsetMin(z, now) * 60; let there = Math.floor((now + off) / 86_400) * 86_400 + min * 60 - off; while (there - s < now) there += 86_400; const f = (p: LocPlace, t: number): string => new Intl.DateTimeFormat(this.h.locale(), { timeZone: this.land.zones(p, t)[0]!, weekday: "long", hour: "2-digit", minute: "2-digit" }).format(new Date(t * 1000)); return this.T("mp_ans_leave", { place: a.name, a: f(a.at, there - s), b: f(c.at, there) }); }
  private ask(q: string, c: End): void {
    const a = this.from, r = this.wayTo(a, c, "car"); let text = this.noWay(a, c);
    if (q === "far" && r) text = this.T("mp_ans_far", { km: this.km(r.m), time: this.long(r.s), place: a.name });
    if (q === "change") text = this.changes(a, c) || this.T("mp_ans_same"); if (q === "leave" && r) text = this.leaveAt(a, c, r.s, 540);
    this.answer = { q, text }; this.panel();
  }
  /** A place as the person wrote it: their own, a part of the city, a town or country by any name it has or had, or a street. */
  private named(text: string): (End & { by: string }) | null {
    const k = mpFold(text); if (k.length < 2) return null; const own = this.live.places.find((p) => mpFold(p.name) === k); if (own) return { name: own.name, at: own.at, by: "" }; const inner = INNER.find((x) => mpFold(x.name) === k); if (inner) return { ...inner, by: "" };
    const l = this.land.lands.find((x) => x.cc && mpFold(this.land_name(x.cc)) === k), at = l ? this.town.get(l.cc) : undefined; if (l && at) return { name: this.land_name(l.cc), at: at.at, by: "" };
    const hit = this.names.find(text, "en", 5).filter((x) => mpFold(x.old ? x.by : x.now) === k || mpFold(x.by) === k).map((x) => ({ x, s: this.town.get(x.id) })).find((x) => x.s); if (hit) { const c = this.names.places.get(hit.x.id)!.kind === "country"; return { name: c ? this.land_name(hit.x.id) : hit.x.now, at: hit.s!.at, by: hit.x.old ? hit.x.by : "" }; }
    if (k.length < 5) return null; const r = [...this.land.city().net.roads.values()].find((x) => x.name && mpFold(x.name) === k); return r ? { name: r.name!, at: this.middleOf(r.id)!, by: "" } : null;
  }
  private read(text: string): { r: ReturnType<typeof mqRead>; ends: (End & { by: string })[] } { const seen = new Map<string, End & { by: string }>(), r = mqRead(text, { locale: this.h.locale(), modes: (["motorbike", "bicycle", "truck", "bus", "walk", "car"] as const).map((m) => [m, this.T(`mp_m_${m}`)] as const), name: (x) => { const e = this.named(x); if (e) seen.set(e.name, e); return e?.name ?? null; } }); return { r, ends: r.places.map((n) => seen.get(n)!) }; }
  private toAnswer(): void { (document.activeElement as HTMLElement | null)?.blur(); this.el.querySelector("#mpAsk .mp-said")?.scrollIntoView({ block: "nearest" }); }
  /** A typed question (catalog/assist.v1.json map_ask): answered from the map on the device, with the places it used named first. */
  private asked(text: string): void {
    this.answer = null; if (!text.trim()) return; const { r, ends } = this.read(text), c = ends.length > 1 ? ends[1]! : ends[0] ?? this.chosen, a = ends.length > 1 ? ends[0]! : this.from; if (!c || (c.at[0] === a.at[0] && c.at[1] === a.at[1])) { this.answer = { q: "none", text: this.T("mp_ask_none") }; this.panel(); this.toAnswer(); return; }
    const mode = (r.mode ?? "car") as MpMode, w = this.wayTo(a, c, mode), old = ends.map((e) => (e.by ? `${e.name}: ${this.T("mp_once", { name: e.by })}` : "")).filter(Boolean);
    const says = [`${a.name} → ${c.name || mpDecimal(c.at, 4)}`, w ? this.T("mp_ask_by", { mode: this.T(`mp_m_${mode}`), km: this.km(w.m), time: this.long(w.s) }) : this.noWay(a, c), ...(w && r.clock_min !== null ? [this.leaveAt(a, c, w.s, r.clock_min)] : []), this.changes(a, c), ...old].filter(Boolean);
    this.answer = { q: "typed", text: says.join("\n") }; this.panel(); this.toAnswer(); this.around([a.at, c.at]);
  }

  // ---- finding a way
  private roads(): MlRoads { return this.land.inCity(this.from.at) && this.land.inCity(this.to.at) ? this.land.city() : this.land.wide(); }
  private route(fit: boolean): void {
    this.ways = []; this.pick = 0; this.why = ""; const R = this.roads(), now = this.h.now(), a = mlNear(R, this.from.at), b0 = mlNear(R, this.to.at), b = R.far && R.part.get(b0.node) !== R.part.get(a.node) ? mlNear(R, this.to.at, R.part.get(a.node)!) : b0; if (R.far && !this.wide_open) this.widen(); if (!R.far && !this.city_open) this.streets();
    if (a.m > 60_000 || b.m > 60_000 || b.node < 0) this.why = "mp_no_road"; else if (a.node === b.node) this.why = "mp_choose";
    else for (const choice of (this.mode === "walk" ? ["shortest"] : ["fastest", "shortest", "avoid_big_roads"]) as MpChoice[]) { const ask: MpAsk = { from: a.node, to: b.node, mode: this.mode, choice, at: now, news: this.live.news() }, r = R.net.route(ask); if (r.ok && !this.ways.some((w) => Math.abs(w.r.m - r.m) < Math.max(20, r.m * 0.004))) this.ways.push(this.dress(r, ask, R, choice, Math.max(a.m, b.m))); }
    if (!this.ways.length && !this.why) this.why = this.mode === "car" ? "mp_no_road" : "mp_no_mode"; if (this.tab === "route") this.panel(!fit ? false : true); if (fit) this.frameWay(); this.ui.paint();
  }
  private around(pts: readonly LocPlace[]): void { this.ui.fit(pts, this.large ? { top: 40, bottom: 40, left: this.rtl ? 70 : 430, right: this.rtl ? 430 : 70 } : { top: 130, bottom: Math.min(this.el.clientHeight * 0.52, 420) + 10, left: 24, right: this.rtl ? 24 : 116, ...(this.rtl ? { left: 116 } : {}) }); }
  private frameWay(): void { const w = this.ways[this.pick]; if (w) this.around(w.line); }
  private dress(r: MpRoute, ask: MpAsk, R: MlRoads, why: MpChoice, gap: number): Way { const line: LocPlace[] = []; for (const l of r.legs) { const p = R.net.line(l); line.push(...(line.length ? p.slice(1) : p)); } const w: Way = { r, ask, steps: R.net.steps(r, ask.mode), line, far: R.far, why, gap_m: R.far ? gap : 0, borders: [] }; if (R.far) this.borders(w, R); return w; }
  /** What changes at every border on the way, worked out by the engine and said once. */
  private borders(w: Way, R: MlRoads): void {
    let m = 0, s = 0, was: MpHere | null = null; for (const l of w.r.legs) { const pts = R.net.line(l); for (const [i, p] of pts.entries()) { if (i && i % 3) continue; const cc = this.land.country(p); if (!cc || cc === was?.country) continue; const h = this.here(p, this.h.now() + Math.round(s)), d = was ? mpBorder(was, h) : null; if (d) { const at = Math.round(m + (l.m * i) / Math.max(1, pts.length - 1)); w.borders.push({ at, cc, says: [this.T("mp_now_in", { country: this.land_name(cc) }), d.side ? this.T(d.side === "left" ? "mp_keep_left" : "mp_keep_right") : "", d.clock_min ? this.T("mp_clock", { n: `${d.clock_min > 0 ? "+" : "−"}${this.apart(d.clock_min)}` }) : "", d.money ? this.T("mp_pay", { money: this.cash(d.money) }) : ""].filter(Boolean).join(" ") }); } was = h; } m += l.m; s += l.ms / 1000; }
    for (let i = 0; i + 1 < w.borders.length; i++) if (w.borders[i + 1]!.at - w.borders[i]!.at < 4_000) { w.borders.splice(i, 2); i = -1; }      // a road that runs along the line is not a crossing
  }
  private step(s: MpStep): string { const k = s.do === "start" ? "head" : ["left", "right", "slight_left", "slight_right", "sharp_left", "sharp_right", "turn_round", "roundabout", "ferry", "arrive"].includes(s.do) ? s.do : "go_on", x = this.T(`mp_d_${k}`, { way: s.toward ? this.T(`mp_c_${s.toward}`) : "", n: this.num(s.exit ?? 1) }); return s.name && k !== "arrive" ? `${x}: ${s.name}` : x; }
  private routeHtml(): string {
    const known = [...INNER, ...["Kigali", "Kampala", "Douala"].flatMap((n) => { const t = this.land.towns.find((x) => x.name === n); return t ? [{ name: t.name, at: t.at }] : []; })], list = (v: End): [string, string][] => { const l = known.map((x): [string, string] => [x.name, x.name]); if (!known.some((x) => x.name === v.name)) l.unshift([v.name, v.name]); return [...l, ["*", this.T("mp_other")]]; }, w = this.ways[this.pick];
    return `<div class="mp-two">${this.select("from", this.T("mp_from"), list(this.from), this.from.name)}${this.select("to", this.T("mp_to"), list(this.to), this.to.name)}</div><div class="mp-row">${MODES.map((m) => this.btn(`mode:${m}`, this.T(`mp_m_${m}`), { on: m === this.mode })).join("")}</div>${this.ways.map((x, i) => `<button type="button" class="mp-opt" data-act="map:way:${i}" aria-pressed="${i === this.pick}"><span>${this.X(`mp_w_${x.why}`)}<small>${this.h.esc(`${this.km(x.r.m)} · ${this.T("mp_changes", { n: this.num(Math.max(0, x.steps.length - 2)) })}`)}</small></span><b class="mp-big">${this.h.esc(this.long(x.r.s))}</b></button>`).join("")}${w ? this.wayHtml(w) : `<p role="status">${this.X(this.why || "mp_choose")}</p>`}`;
  }
  private wayHtml(w: Way): string {
    const end = w.line[w.line.length - 1]!, t = this.h.now() + w.r.s;
    return `<p class="mp-sub">${this.X("mp_leave", { time: this.both(end, t) })}${w.gap_m > 3_000 ? ` ${this.X("mp_last_km", { km: this.km(w.gap_m) })}` : ""}</p><div class="mp-row">${this.btn("nav", this.T("mp_start"), { main: true })}</div>${this.arrivingHtml(w)}${w.borders.length ? `<h3>${this.X("mp_borders")}</h3><ol class="mp-steps" data-order="fixed" data-why="steps">${w.borders.map((b) => `<li><span>${this.h.esc(b.says)}</span><b>${this.h.esc(this.km(b.at))}</b></li>`).join("")}</ol><p class="mp-sub">${this.X("mp_border_note")}</p>` : ""}<ol class="mp-steps" data-order="fixed" data-why="steps">${w.steps.map((s) => `<li>${sign(s.do === "start" ? "go_on" : s.do)}<span>${this.h.esc(this.step(s))}</span><b>${s.m ? this.h.esc(this.km(s.m)) : ""}</b></li>`).join("")}</ol><p class="mp-sub">${this.X(w.far ? "mp_note_far" : "mp_note_city")}</p>`;
  }

  // ---- arriving: each use of the map has its own details (catalog/map.v1.json arrivals)
  private arrival(w: Way): LiveArrival { const at = w.line[w.line.length - 1]!, t = this.h.now(), z = (s: number): number => mpOffsetMin(this.land.zones(at, t)[0]!, t + s), mine = this.live.places.find((p) => locDistanceM(p.at, this.to.at) < 60), a = new LiveArrival(this.use, { at, name: this.to.name, offset_min: z(Math.round(w.r.s)), known: mine?.landmark ? { landmark: mine.landmark } : {} }, mpOffsetMin(this.h.home().zone, t)); a.expect(mpArrive(t, w.r.s, [])); return a; }
  private list = (k: readonly string[]): string => new Intl.ListFormat(this.h.locale(), { type: "unit" }).format(k);
  private miss(v: { missing: string[] }): string { return this.list(v.missing.filter((x) => (MISS as readonly string[]).includes(x)).map((x) => this.T(`mp_p_${x}`))); }
  private told(a: LiveArrival): string { return this.list([...new Set(a.rule.tells.map((x) => x.who))].map((x) => this.T(`mp_o_${x}`))); }
  private arrivingHtml(w: Way): string {
    const a = this.arrival(w), v = a.view(this.h.now()), at = a.end.at; return `<details id="mpArrive"${this.use === "person" ? "" : " open"}><summary>${this.X("mp_arriving", { place: this.to.name })}</summary>${this.select("use", this.T("mp_for"), USES.map((u): [string, string] => [u, this.T(`mp_a_${u}`)]), this.use)}${this.rows([[this.T("mp_between"), `${this.clock(at, v.early!)} – ${this.clock(at, v.late!)}`], [this.T("mp_look_for"), v.shows["landmark"]], [this.T("mp_told"), this.told(a)], [this.T("mp_missing"), this.miss(v)]])}</details>`;
  }
  private arrivedHtml(): string {
    const T = this.trip!, a = T.arr, v = a.view(Math.floor(T.t)), at = a.end.at, cc = this.land.country(at), code = a.rule.proof === "handover_code"; return `<h2>${this.X("mp_arrived_at", { place: a.end.name })}</h2>${this.said ? `<p role="status" class="mp-said">${this.h.esc(this.said)}</p>` : ""}${this.rows([[this.T("mp_time"), this.both(at, Math.floor(T.t))], [this.T("mp_country"), cc && this.land_name(cc)], [this.T("mp_look_for"), v.shows["landmark"]], [this.T("mp_told"), this.told(a)], [this.T("mp_missing"), this.miss(v)]])}${v.stage === "done" ? "" : `${code ? this.field("code", this.T("mp_code"), "K7Q2") : ""}<div class="mp-row">${this.btn("finish", this.T(code ? "mp_hand" : "mp_done"), { main: true })}</div>`}<div class="mp-row">${this.btn("stop", this.T("mp_close"))}</div>`;
  }

  // ---- being guided. A position every second goes to the engine, which decides where the traveller is
  private begin(): void {
    const way = this.ways[this.pick]; if (!way) return; const R = way.far ? this.land.wide() : this.land.city(), t = this.h.now(); this.said = ""; this.trip = { way, g: new MpGuide(R.net, way.ask, way.r), m: 0, t, x: way.far ? 300 : 4, dark: false, off: null, now: null, turn: mpBearing(way.line[0]!, way.line[1]!), arr: this.arrival(way), stage: "", sec: t, at: way.line[0]!, shown: false, reroutes: 0 };
    this.puck = document.createElement("div"); this.puck.className = "mp-puck"; this.puck.innerHTML = `<svg viewBox="0 0 46 46" aria-hidden="true"><circle cx="23" cy="23" r="21"/><path d="M23 7l12 29-12-7-12 7z"/></svg>`; this.el.classList.add("driving"); this.q(".mp-turn").hidden = false; this.open(true); this.panel(true);
  }
  private end(): void { this.trip = null; this.cut = false; this.said = ""; this.word = { text: "", until: 0 }; this.ui.mark("me", null); this.puck = null; this.el.classList.remove("driving"); this.q(".mp-turn").hidden = true; this.ui.go({ tilt: 0, turn: 0, pad: { top: 0, right: 0, bottom: 0, left: 0 } }); this.panel(true); this.moved(); }
  private guideHtml(): string { const T = this.trip!; return `<p><b class="mp-big" id="mpLeft"></b> <span id="mpArr"></span></p><div id="mpNow"></div><div class="mp-row">${this.btn("faster", this.T("mp_faster", { n: this.num(T.x) }))}${this.btn("voice", this.T("mp_voice"), { on: this.h.voice.on() })}${this.btn("cut", this.T("mp_cut"), { on: this.cut })}${this.btn("stop", this.T("mp_stop"), { main: true })}</div><details id="mpTry"><summary>${this.X("mp_try")}</summary><div class="mp-row">${this.btn("flood", this.T("mp_b_flood"))}${this.btn("dark", this.T("mp_b_sat"), { on: T.dark })}${this.btn("wrong", this.T("mp_b_wrong"))}</div></details>`; }
  private numbers(): void {
    const T = this.trip, a = this.el.querySelector("#mpLeft"); if (!T || !a) return; const n = T.now, left_m = n?.left_m ?? T.way.r.m, left_s = n?.left_s ?? T.way.r.s, end = T.way.line[T.way.line.length - 1]!, h = this.here(T.at, Math.floor(T.t)), mms = this.speed();
    a.textContent = left_m < 5 ? this.T("mp_d_arrive") : this.long(left_s); this.q("#mpArr").textContent = `${this.T("mp_left_m", { km: this.km(left_m) })} · ${this.T("mp_arrive", { time: this.both(end, Math.floor(T.t) + left_s) })}`;
    this.q("#mpNow").innerHTML = this.rows([[this.T("mp_speed"), `${this.pace(mms)}${n?.limit_kmh && T.way.ask.mode !== "walk" ? ` (${this.T("mp_limit", { n: this.pace(Math.round(n.limit_kmh / 0.0036)) })})` : ""}`], [this.T("mp_position"), flat(mpDecimal(T.at, 5))], [this.T("mp_heading"), `${this.num(((Math.round(T.turn) % 360) + 360) % 360)}°`], [this.T("mp_here"), T.way.far && (h.country ? `${this.land_name(h.country)}, ${this.clock(T.at, Math.floor(T.t))}` : this.T("mp_sea"))]]);
  }
  private speed(): number { const T = this.trip!; if (T.m >= T.g.route.m - 1) return 0; let m = 0; for (const l of T.g.route.legs) { m += l.m; if (T.m < m) return Math.round((l.m * 1e6) / Math.max(1, l.ms)); } return 0; }
  private along(line: readonly LocPlace[], u: number): LocPlace { let go = u; for (let i = 1; i < line.length; i++) { const d = locDistanceM(line[i - 1]!, line[i]!); if (go <= d) return mpAlong(line[i - 1]!, line[i]!, d ? go / d : 0); go -= d; } return line[line.length - 1]!; }
  private taken(): void { const T = this.trip!, R = T.way.far ? this.land.wide() : this.land.city(); T.way = this.dress(T.g.route, T.g.ask, R, T.way.why, 0); T.reroutes = T.g.rerouted; T.m = 0; T.off = null; this.ui.paint(); }
  private ride(ms: number): void {
    const T = this.trip!, dt = (ms / 1000) * T.x, v = this.speed() / 1000, end = T.g.route.m; T.t += dt; if (T.off) T.off.u = Math.min(T.off.len, T.off.u + dt * (T.way.far ? 20 : 9)); else T.m = Math.min(end, T.m + v * dt); const true_at = T.off ? this.along(T.off.line, T.off.u) : T.g.place(T.m), t = Math.floor(T.t);
    if (t !== T.sec) {
      T.sec = t; T.now = T.dark ? T.g.quiet(t) : T.g.fix({ t, at: true_at, acc_m: 6, speed_mms: Math.round(v * 1000) }); if (T.now.say !== null && !T.dark) this.speak(T.now); if (T.g.rerouted > T.reroutes) { this.taken(); this.tell(this.T("mp_s_new")); }
      if (!T.off && !T.dark && end - T.m < Math.max(2_000, T.arr.rule.near_m)) T.arr.fix({ t, at: true_at, acc_m: 6, speed_mms: T.m >= end - 1 ? 0 : Math.round(v * 1000) }); const g = T.arr.view(t).stage; if (g !== T.stage) { T.stage = g; if (g === "near") this.tell(this.T("mp_s_near", { place: T.arr.end.name })); if (g === "arrived" && !T.shown) { T.shown = true; this.panel(true); } }
      for (const b of T.way.borders) if (!b.said && T.m >= b.at) { b.said = true; this.tell(b.says); }
    }
    const shown = T.dark && T.now ? T.now.at : true_at, ahead = T.off ? this.along(T.off.line, T.off.u + 25) : T.g.place(Math.min(end, T.m + (T.way.far ? 400 : 25))); if (locDistanceM(shown, ahead) > 2) T.turn += mpTurn(T.turn, mpBearing(shown, ahead)) * Math.min(1, ms / 350); T.at = shown; if (this.puck) { this.puck.style.opacity = T.dark ? "0.7" : "1"; this.ui.mark("me", this.puck, shown, { turn: T.turn }); }
    const h = this.el.clientHeight, w = this.large; this.ui.set({ at: shown, zoom: T.way.far ? 11.5 : T.way.ask.mode === "walk" ? 17 : 16, turn: T.turn, tilt: this.h.still() ? 0 : T.way.far ? 45 : 60, pad: w ? { top: h * 0.4, bottom: 0, left: this.rtl ? 0 : 390, right: this.rtl ? 390 : 0 } : { top: h * 0.28, bottom: this.q(".mp-panel").offsetHeight, left: 0, right: 0 } });
    const now = performance.now(); if (now - this.live_at > 250) { this.live_at = now; const s = T.way.steps, i = T.now ? Math.min(T.now.step, s.length - 1) : 0, x = s[Math.min(i + 1, s.length - 1)]!, html = `${sign(x.do)}<div><b>${this.h.esc(T.now ? this.km(T.now.next_m) : "")}</b><span>${this.h.esc(this.step(x))}</span></div>`, el = this.q(".mp-turn"); if (el.innerHTML !== html) el.innerHTML = html; if (!T.shown) this.numbers(); }
  }
  /** The next turn said aloud with the device's own voice, at the distances the engine gives; the same words are on the screen. */
  private speak(n: MpNow): void { const s = this.trip!.way.steps, x = s[Math.min(n.step + 1, s.length - 1)]!; if (this.h.voice.on()) this.h.voice.say(n.next_m > 60 && x.do !== "arrive" ? this.T("mp_say_in", { km: this.km(n.next_m), what: this.step(x) }) : this.step(x)); }
  private flood(): void {
    const T = this.trip!, L = T.g.route.legs; let k = 0, m = L[0]!.m; while (k < L.length - 1 && m <= T.m) m += L[++k]!.m; const f = L[k + 3]; if (!f || k + 4 >= L.length) { this.tell(this.T("mp_s_end")); return; } for (let i = 0; i < 2; i++) this.live.report({ road: f.road, kind: "flood", by: `sample-${this.who++}` }); const add = T.g.hear(this.live.news(), Math.floor(T.t)); if (add === null) { this.tell(this.T("mp_s_noway")); return; } this.taken(); this.tell(this.T("mp_s_flood")); }
  private wrong(): void {
    const T = this.trip!, R = T.way.far ? this.land.wide() : this.land.city(), L = T.g.route.legs; let m = 0; for (const [i, l] of L.entries()) { m += l.m; if (m <= T.m || i >= L.length - 2) continue; for (const r of R.net.roads.values()) { if ((r.a !== l.to && r.b !== l.to) || r.id === l.road || r.id === L[i + 1]!.road || r.oneway && r.a !== l.to) continue; const to = r.a === l.to ? r.b : r.a, p = R.net.nodes.get(to)!.at, line = R.net.line({ road: r.id, from: l.to, to, m: 0, ms: 0, wait_ms: 0 }), len = line.slice(1).reduce((s, q, j) => s + locDistanceM(line[j]!, q), 0); if (len < 90 || T.way.line.some((q) => locDistanceM(q, p) < 60)) continue; T.m = m; T.off = { line, u: 0, len }; this.tell(this.T("mp_s_wrong")); return; } } this.tell(this.T("mp_s_end")); }

  // ---- what moves: sample vehicles, ships and flights, faster than in real life
  private fleet(): void {
    const c = this.land.city(), way = (a: LocPlace, b: LocPlace, mode: MpMode): { line: LocPlace[]; mms: number } | null => { const r = c.net.route({ from: mlNear(c, a).node, to: mlNear(c, b).node, mode, at: this.h.now() }); return r.ok ? { line: this.dress(r, { from: 0, to: 0, mode, at: 0 }, c, "fastest", 0).line, mms: Math.round((r.m * 1000) / Math.max(1, r.s)) } : null; }, old = this.units;
    const arc = (a: LocPlace, b: LocPlace): LocPlace[] => { const D = Math.PI / 180e6, v = (p: LocPlace): number[] => [Math.cos(p[0] * D) * Math.cos(p[1] * D), Math.cos(p[0] * D) * Math.sin(p[1] * D), Math.sin(p[0] * D)], A = v(a), B = v(b), w = Math.acos(A[0]! * B[0]! + A[1]! * B[1]! + A[2]! * B[2]!); return Array.from({ length: 61 }, (_, i): LocPlace => { const k = Math.sin((1 - i / 60) * w) / Math.sin(w), l = Math.sin((i / 60) * w) / Math.sin(w), q = A.map((x, j) => x * k + B[j]! * l); return [Math.round(Math.atan2(q[2]!, Math.hypot(q[0]!, q[1]!)) / D), Math.round(Math.atan2(q[1]!, q[0]!) / D)]; }); };
    const add = (id: string, n: string, kind: Unit["kind"], a: string, b: string, g: { line: LocPlace[]; mms: number } | null, fast: number, part: number): Unit[] => { if (!g) return []; const len = g.line.slice(1).reduce((s, p, i) => s + locDistanceM(g.line[i]!, p), 0); return [{ id, n, kind, job: this.T("mp_ab", { a, b }), line: g.line, len, at_m: old.find((u) => u.id === id)?.at_m ?? len * part, mms: g.mms, fast, held: false }]; };
    const sea: LocPlace[] = [[3_800_000, 9_400_000], [3_000_000, 7_000_000], [4_000_000, 2_000_000], [3_400_000, -8_000_000], [7_000_000, -14_000_000], [14_000_000, -18_300_000], [21_000_000, -18_400_000], [29_500_000, -14_500_000], [37_000_000, -10_200_000], [43_400_000, -9_900_000], [48_800_000, -5_800_000], [50_900_000, 1_300_000], [52_000_000, 3_900_000]];
    this.units = [...add("a", this.T("mp_u_truck", { n: this.num(4) }), "truck", INNER[0]!.name, INNER[1]!.name, way(INNER[0]!.at, INNER[1]!.at, "truck"), 4, 0.2), ...add("b", this.T("mp_u_moto", { n: this.num(12) }), "moto", INNER[2]!.name, INNER[3]!.name, way(INNER[2]!.at, INNER[3]!.at, "motorbike"), 4, 0.4), ...add("c", this.T("mp_u_ship"), "ship", "Douala", "Rotterdam", { line: sea, mms: 8_231 }, 120, 0.55), ...add("d", this.T("mp_u_flight"), "plane", "Kigali", "Douala", { line: arc([-1_968_600, 30_139_500], [4_006_100, 9_719_500]), mms: 225_000 }, 120, 0.4), ...add("e", this.T("mp_u_flight"), "plane", "Nairobi", "London", { line: arc([-1_319_200, 36_927_800], [51_470_000, -454_300]), mms: 244_000 }, 120, 0.6)];
    if (this.follow) this.follow = this.units.find((u) => u.id === this.follow!.id) ?? null; for (const u of this.units) this.mark(u);
  }
  private marks = new Map<string, HTMLButtonElement>();
  private mark(u: Unit): void { let b = this.marks.get(u.id); if (!b) { b = document.createElement("button"); b.type = "button"; b.className = `mp-unit ${u.kind}`; b.dataset["act"] = `map:unit:${u.id}`; b.innerHTML = sign(u.kind); this.marks.set(u.id, b); } b.setAttribute("aria-label", `${u.n}, ${u.job}`); this.ui.mark(u.id, b, this.along(u.line, u.at_m)); }
  private move(ms: number): void { if (this.team.page) return; for (const u of this.units) { if (!u.held) { u.at_m += (u.mms / 1000) * (ms / 1000) * u.fast; if (u.at_m >= u.len) u.at_m = 0; this.mark(u); } } const f = this.follow; if (!f) return; if (!f.held && !this.ui.moving && !this.team.page) this.ui.set({ at: this.along(f.line, f.at_m) }); const n = performance.now(); if (n - this.live_at > 250) { this.live_at = n; const el = this.el.querySelector("#mpUnit"), r = this.el.querySelector<HTMLInputElement>("#mp-replay"); if (el) el.innerHTML = this.unitRows(f); if (r && !f.held) r.value = String(Math.round((f.at_m / f.len) * 1000)); } }
  private unitRows(u: Unit): string { const p = this.along(u.line, u.at_m), q = this.along(u.line, Math.min(u.len, u.at_m + 50)); return this.rows([[this.T("mp_speed"), `${this.pace(u.mms)}${u.kind === "ship" ? ` (${this.num(Math.round(u.mms / 514.444))} kn)` : ""}`], [this.T("mp_position"), flat(mpDecimal(p, 5))], [this.T("mp_heading"), `${this.num(mpBearing(p, q))}°`], [this.T("mp_time"), this.clock(p, this.h.now())], [this.T("mp_left_go"), this.km(u.len - u.at_m)]]); }
  private trackHtml(): string {
    const u = this.follow; if (this.team.page) return this.team.html(); if (!u) return `${this.team.menu()}<h2>${this.X("mp_track_h")}</h2><p class="mp-sub">${this.X("mp_track_s")}</p>${this.units.map((x) => `<button type="button" class="mp-opt" data-act="map:unit:${x.id}"><span>${this.h.esc(x.n)}<small>${this.h.esc(x.job)}</small></span><span class="mp-sub">${this.h.esc(this.pace(x.mms))}</span></button>`).join("")}`;
    return `<h2>${this.h.esc(u.n)}</h2><p class="mp-sub">${this.h.esc(u.job)}</p><div id="mpUnit">${this.unitRows(u)}</div><label for="mp-replay">${this.X("mp_replay")}</label><input type="range" id="mp-replay" data-in="map:replay" min="0" max="1000" value="${Math.round((u.at_m / u.len) * 1000)}"><div class="mp-row">${this.btn("live", this.T("mp_live"), { on: !u.held })}${this.btn("units", this.T("mp_all"))}</div>`;
  }
  // ---- the plans, from the price list only
  private plansHtml(): string {
    const P = this.h.plans(), usd = (c: number): string => new Intl.NumberFormat(this.h.locale(), { style: "currency", currency: P.currency, minimumFractionDigits: c % 100 ? 2 : 0 }).format(c / 100);
    return `<h2>${this.X("mp_plans_h")}</h2><div class="mp-free"><h3>${this.X("mp_free_h")}</h3><p>${this.X("mp_free_s")}</p></div><p class="mp-sub">${this.X("mp_org")}</p><div class="mp-seg">${this.btn("year:0", this.T("mp_monthly"), { on: !this.yearly })}${this.btn("year:1", this.T("mp_yearly", { n: this.num(12 - P.year_months) }), { on: this.yearly })}</div>${P.list.map((p) => `<div class="mp-plan${p.tier === P.best ? " best" : ""}"><h3>${this.h.esc(p.name)}<span><b>${usd(p.cents * (this.yearly ? P.year_months : 1))}</b>${p.cents ? ` <small>${this.X(this.yearly ? "mp_a_year" : "mp_a_month")}</small>` : ""}</span></h3>${p.gives}</div>`).join("")}<div class="mp-plan"><h3>${this.X("mp_dev")}</h3>${this.rows(P.api.map((a) => [a.name, a.price] as const))}</div><p class="mp-sub">${this.X("mp_plan_note")}</p>`;
  }

  // ---- what a button, a box and time do
  private go(t: Tab): void { this.tab = t; this.styles = false; if (t !== "track") { this.follow = null; for (const id of this.marks.keys()) this.ui.mark(id, null); } for (const b of this.el.querySelectorAll<HTMLElement>(".mp-tabs button")) b.setAttribute("aria-selected", String(b.dataset["act"] === `map:tab:${t}`)); }
  private tool(k: string, on: boolean): void { this.el.querySelector(`.mp-tools [data-act="map:${k}"]`)?.setAttribute("aria-pressed", String(on)); }
  where(): string { return this.trip ? (this.trip.shown ? "arrived" : "guide") : this.styles ? "style" : this.tab === "explore" && this.chosen ? "place" : this.tab === "track" && this.team.page ? this.team.page : this.tab === "track" && this.follow ? "unit" : this.tab; }
  /** Where the person is, small enough to come back to: the tab, a chosen place, a followed vehicle. Being guided is never brought back. */
  spot(): string { const c = this.chosen; return JSON.stringify([this.tab, this.styles, this.tab === "explore" && c ? [c.name, c.at[0], c.at[1]] : null, this.follow?.id ?? null, this.tab === "track" ? this.team.page : ""]); }
  toSpot(x: string): void { const [tab, styles, c, unit, page] = JSON.parse(x) as [Tab, boolean, [string, number, number] | null, string | null, string]; this.team.act("page", page); if (this.trip) this.end(); if (tab === "track" && !this.units.length) this.fleet(); this.go(tab); this.styles = styles; this.chosen = c ? { name: c[0], at: [c[1], c[2]] } : null; if (tab === "track" && !page) for (const u of this.units) this.mark(u); this.follow = this.units.find((u) => u.id === unit) ?? null; if (tab === "route" && !this.ways.length) this.route(false); this.panel(true); this.ui.paint(); }
  /** Back inside the page: a step up from where the person is; false when there is nothing above. */
  back(): boolean { const w = this.where(); if (w === "explore") return false; if (w === "guide" || w === "arrived") this.end(); else if (this.tab === "track" && this.team.page) this.act("map:w-page:"); else if (w === "unit") { this.follow = null; this.panel(true); } else if (w === "style") { this.styles = false; this.tool("look", false); this.panel(true); } else { this.chosen = null; this.go("explore"); this.panel(true); } this.ui.paint(); return true; }
  act(a: string): boolean {
    if (!a.startsWith("map:")) return false; const [, k = "", v = ""] = a.split(":"), c = this.chosen, T = this.trip;
    if (k === "tab") { if (T) this.end(); if (this.asking) { this.asking = null; this.words(); } this.team.act("page", ""); const t = v as Tab; if (t === "explore" && this.tab === "explore") this.chosen = null; this.go(t); this.open(true); if (t === "track") { if (!this.units.length) this.fleet(); else for (const u of this.units) this.mark(u); this.ui.go({ at: [18_000_000, 16_000_000], zoom: this.large ? 2 : 1, tilt: 0, turn: 0, fly: true, pad: this.room() }); } if (t === "route") { if (this.ways.length) { this.panel(true); this.frameWay(); } else this.route(true); } else this.panel(true); if (t === "plans") return true; }
    else if (k === "panel") this.open(this.low); else if (k === "find") { this.search(); this.results(); if (this.found.length) this.hit(0); } else if (k === "hit") this.hit(+v);
    else if (k === "fly") { const [y, x, z] = v.split(",").map(Number) as [number, number, number]; this.ui.go({ at: [y, x], zoom: z, tilt: 0, turn: 0, fly: true, pad: this.room() }); } else if (k === "in" || k === "out") this.ui.zoomBy(k === "in" ? 1 : -1);
    else if (k === "look") { if (T) return true; this.styles = !this.styles; this.tool("look", this.styles); this.open(true); this.panel(true); } else if (k === "style") { this.style = v ? (v as MpStyle) : null; this.h.keep("style", v || null); this.panel(); this.picture(); }
    else if (k === "globe") { this.flat = !this.flat; this.tool(k, !this.flat); this.ui.set({ globe: !this.flat }); } else if (k === "tilt") { const y = this.ui.cam.tilt <= 5; this.tool(k, y); this.ui.go({ tilt: y ? 60 : 0 }); } else if (k === "grid") { this.grid = !this.grid; this.tool(k, this.grid); } else if (k === "night") { this.night = !this.night; this.tool(k, this.night); } else if (k === "north") this.ui.go({ turn: 0 });
    else if (k === "miles") { this.miles = v === "1"; this.h.keep("miles", v); this.panel(); }
    else if (k === "mine") { const p = this.live.place(v); if (p) { this.choose({ name: p.name, at: p.at }); this.ui.go({ at: p.at, zoom: Math.max(16, this.ui.cam.zoom), fly: true, pad: this.room() }); } }
    else if (k === "copy" && c) { const b = this.el.querySelector("#mpCopy"), done = (y: boolean): void => { if (b) b.textContent = this.T(y ? "mp_copied" : "mp_no_copy"); }; if (navigator.clipboard) navigator.clipboard.writeText(mpDecimal(c.at, 5)).then(() => done(true), () => done(false)); else done(false); }
    else if ((k === "start" || k === "go") && c) { const e = { name: c.name || mpDecimal(c.at, 4), at: c.at }; if (k === "go") this.to = e; else this.from = e; this.suit(k === "go"); this.go("route"); this.route(true); }
    else if (k === "save" && c) { const r = this.live.add({ kind: "home", name: this.typed["name"] ?? "", at: c.at, landmark: this.typed["mark"] ?? "", by: "me" }); this.said = this.T(r.ok ? "mp_saved" : r.why === "name" ? "mp_name_first" : "mp_name_used"); if (r.ok) this.chosen = { name: (this.typed["name"] ?? "").trim(), at: c.at }; this.panel(r.ok); }
    else if (k === "forget" && c) { this.live.remove(v, "me"); this.blank(); this.said = ""; this.chosen = { name: "", at: c.at }; this.panel(true); }
    else if (k === "report" && c) { this.road = `${this.roadAt(c.at)}:${v}`; this.live.report({ road: this.road.split(":")[0]!, kind: v as MpReportKind, by: "me" }); this.said = this.T("mp_reported", { what: this.T(`mp_r_${v}`), road: this.streetAt(c.at) }); this.ways = []; this.panel(true); }
    else if (k === "second" && this.road) { const [road = "", kind = ""] = this.road.split(":"); this.live.report({ road, kind: kind as MpReportKind, by: `sample-${this.who++}` }); this.road = ""; this.said = this.T("mp_agreed"); this.panel(true); }
    else if (k === "ask" && c) this.ask(v, c); else if (k === "asked") this.asked(this.typed["ask"] ?? "");
    else if (k === "rename" && c) this.rename(c);
    else if (k === "mode") { this.mode = v as MpMode; this.route(true); } else if (k === "way") { this.pick = +v; this.panel(); this.frameWay(); } else if (k === "nav") this.begin(); else if (k === "stop") this.end();
    else if (k === "faster" && T) { const s = T.way.far ? [60, 300, 1200] : [1, 4, 12]; T.x = s[(s.indexOf(T.x) + 1) % 3]!; this.panel(); } else if (k === "voice") { const y = !this.h.voice.on(); this.h.voice.set(y); if (y && !this.h.voice.say(this.T("mp_voice_on"))) this.tell(this.T("mp_no_voice")); this.panel(); } else if (k === "cut") { this.cut = !this.cut; this.panel(); this.says(); } else if (k === "flood" && T) this.flood(); else if (k === "wrong" && T) this.wrong(); else if (k === "dark" && T) { T.dark = !T.dark; this.tell(this.T(T.dark ? "mp_s_sat" : "mp_s_back")); this.panel(); }
    else if (k === "finish" && T) { const r = T.arr.rule, q = T.arr.finish(r.done_by, Math.floor(T.t), r.proof ? { kind: r.proof, ref: r.proof === "handover_code" ? this.typed["code"] ?? "" : "sample" } : null); this.said = this.T(q.ok ? (r.proof === "handover_code" ? "mp_handed" : "mp_finished") : q.why === "proof" ? "mp_ask_code" : "mp_not_there"); this.panel(true); }
    else if (k.startsWith("w-")) { const was = this.team.page; this.team.act(k.slice(2), v); if (this.team.page && !was) { this.follow = null; for (const id of this.marks.keys()) this.ui.mark(id, null); if (!this.city_open) this.streets(); } else if (!this.team.page && was) for (const u of this.units) this.mark(u); this.open(true); this.panel(this.team.page !== was || k === "w-drafted" || k === "w-save"); }
    else if (k === "unit") { const u = this.units.find((x) => x.id === v); if (u) { this.go("track"); this.follow = u; for (const x of this.units) this.mark(x); this.open(true); this.panel(true); this.ui.go({ at: this.along(u.line, u.at_m), zoom: u.fast > 9 ? 4 : 14.5, tilt: u.fast > 9 ? 0 : 45, fly: true, pad: this.room() }); if (u.fast < 9 && !this.city_open) this.streets(); } } else if (k === "units") { if (this.follow) this.follow.held = false; this.follow = null; this.panel(true); } else if (k === "live" && this.follow) { this.follow.held = false; this.panel(); }
    else if (k === "year") { this.yearly = v === "1"; this.panel(); } else return false; this.ui.paint(); return true;
  }
  /** Both ends on one map: streets for a trip inside the city, main roads for any other. */
  private suit(kept_to: boolean): void { const o = kept_to ? this.to : this.from, me = kept_to ? this.from : this.to; if (this.land.inCity(o.at)) { if (!this.land.inCity(me.at)) { if (kept_to) this.from = INNER[0]!; else this.to = INNER[1]!; } return; } if (!this.land.inCity(me.at)) return; const t = this.land.towns.filter((x) => { const m = Math.abs(x.at[0] - o.at[0]) + Math.abs(x.at[1] - o.at[1]); return m > 300_000 && m < 9_000_000; }).sort((a, b) => locDistanceM(a.at, o.at) - locDistanceM(b.at, o.at))[0]; if (t) { if (kept_to) this.from = { name: t.name, at: t.at }; else this.to = { name: t.name, at: t.at }; } }
  private rename(c: End): void {
    const list = this.nameHere(c), id = this.typed["which"] ?? list[0]?.[0]; if (!id) return; const r = this.names.propose({ id, lang: "en", text: this.typed["now"] ?? "", source: "person", by: "me" }), why: Record<string, string> = { source: "mp_n_official", name: "mp_n_only", already_right: "mp_n_already", asked_twice: "mp_n_twice" };
    this.said = this.T(r.ok ? (id[0] === "s" ? "mp_n_five" : "mp_n_check") : why[r.why] ?? "mp_n_only"); this.panel(true); }
  /** What is typed is kept, and the page is not drawn again under the person's fingers. */
  /** A map file the person chose, looked at before anything is added. */
  file(text: string, name: string): void { this.team.file(text, name); this.panel(); }
  input(k: string, value: string): boolean {
    if (!k.startsWith("map:")) return false; const id = k.slice(4); if (id === "q") { this.query = value; this.search(); this.results(); }
    else if (id === "from" || id === "to") { if (value === "*") { this.asking = id; this.words(); this.el.querySelector<HTMLInputElement>(".mp-top input")?.focus(); return true; } const t = INNER.find((x) => x.name === value) ?? this.land.towns.filter((x) => x.name === value).map((x) => ({ name: x.name, at: x.at }))[0]; if (t) { if (id === "from") this.from = t; else this.to = t; this.suit(id === "to"); this.route(true); } }
    else if (id === "use") { this.use = value as MaUse; this.panel(); } else if (id === "replay" && this.follow) { const f = this.follow; f.held = true; f.at_m = (f.len * Number(value)) / 1000; this.mark(f); this.ui.set({ at: this.along(f.line, f.at_m) }); const el = this.el.querySelector("#mpUnit"); if (el) el.innerHTML = this.unitRows(f); this.el.querySelector('[data-act="map:live"]')?.setAttribute("aria-pressed", "false"); } else { this.typed[id] = value; if (id.startsWith("w-") && this.team.input(id.slice(2), value)) this.panel(); } return true;
  }
  private beat(ms: number): void { if (this.trip) { if (!this.trip.shown) this.ride(ms); } else if (this.tab === "track") this.move(ms); if (this.word.text && performance.now() > this.word.until) this.says(); }
  /** A sample moment for a review of the page; every one is reached by the page's own steps. */
  show(k: string): void {
    if (this.trip) this.end(); this.team.act("page", ""); if ((MT_PAGES as readonly string[]).includes(k)) { this.act("map:tab:track"); this.act(`map:w-page:${k}`); return; } this.styles = false; this.chosen = null; this.use = "person"; this.go("explore"); if (k === "place") { this.choose({ name: "Nairobi", at: CITY }); this.ui.go({ at: CITY, zoom: 13, tilt: 0, turn: 0, fly: true, pad: this.room() }); } else if (k === "style") this.act("map:look"); else if (k === "route" || k === "track" || k === "plans") this.act(`map:tab:${k}`);
    else if (k === "border") { const f = (n: string): End => { const t = this.land.towns.find((x) => x.name === n)!; return { name: n, at: t.at }; }; this.from = f("Kigali"); this.to = f("Nairobi"); this.go("route"); this.route(true); } else if (k === "guide" || k === "arrived" || k === "lost") { this.from = INNER[0]!; this.to = INNER[1]!; if (k === "arrived") this.use = "delivery"; this.go("route"); this.route(true); this.begin(); const T = this.trip as Trip | null; if (k === "lost") this.act("map:dark"); if (k === "arrived" && T) { T.m = T.g.route.m; T.x = 4; for (let i = 0; i < 6 && !T.shown; i++) this.ride(300); } } else if (k === "unit") { this.act("map:tab:track"); this.act("map:unit:c"); } else { this.panel(true); this.ui.go({ at: [8_000_000, 24_000_000], zoom: 0.9, tilt: 0, turn: 0, pad: this.room() }); }
    this.panel(true); this.ui.paint();
  }
}
/** What a person can still be told is not known about an arrival. */
const MISS = ["door", "parking", "gate", "floor", "note", "contact", "dock", "open", "terminal", "stop", "entrance"] as const;
