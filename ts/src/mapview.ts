/** LynkMap on the screen (MAP): the one page a person and an organisation use to look at the world, find a way, be guided, follow what moves
 *  and see the plans. It stays on the live map (ts/src/mapui.ts) and takes every rule from the engine (mapgeo, mapnet, maplive, mapnames,
 *  maparrive); nothing is worked out here twice. The page hands in the words, the country facts, the prices and its sample. Nothing here
 *  leaves the device, and no position is ever put in an event. Words: web/map (mp_). Styles: web/shell/map.css. */
import { copyFieldHtml } from "./copyfield.js";
import { mpMppOf } from "./mapdraw.js";
import type { MpOver, MpPin } from "./mapdraw.js";
import { MAP_REG } from "./map.generated.js";
import { MAP_STYLES } from "./mapstyle.generated.js";
import { mpAlong, mpFold, mpBearing, mpBorder, mpMinorRate, mpMoney, mpClock, mpDecimal, mpDegrees, mpGrid, mpHere, mpOffsetMin, mpPlus, mpRead, mpSun, mpTurn } from "./mapgeo.js";
import type { MpHere, MpPack } from "./mapgeo.js";
import { mpExhaust, MpGuide } from "./mapnet.js";
import type { MpAsk, MpChoice, MpMode, MpNow, MpReport, MpReportKind, MpRoute, MpStep, MpVehicle } from "./mapnet.js";
import { LiveMap } from "./maplive.js";
import type { MpSpot } from "./maplive.js";
import { MapMore } from "./mapmore.js";
import type { MwDoor, MwSays } from "./mapwhere.js";
import { msDaylight } from "./mapsave.js";
import { noticeHtml } from "./errorbox.js";
import { LiveNames } from "./mapnames.js";
import type { MnName } from "./mapnames.js";
import { LiveArrival } from "./maparrive.js";
import type { MaUse } from "./maparrive.js";
import { mpArrive, mpText } from "./mapwork.js";
import { MapFrame, MF_CITY, MF_INNER } from "./mapframe.js";
import type { MfEnd, MfHit, MfHost } from "./mapframe.js";
import type { MuPad } from "./mapui.js";
import { MapLand, mlNear } from "./mapplace.js";
import { mcFacts, mcHoliday, mcPlugs } from "./mapcountry.js";
import { mqDigits, mqRead } from "./mapask.js";
import { MstDrive, mstBeside, mstOrder, mstPoints } from "./mapstops.js";
import { MapTeam, MT_PAGES, mtAmount } from "./mapteam.js";
import type { MlRoads, MlSource } from "./mapplace.js";
import { locDistanceM } from "./location.js";
import type { LocPlace } from "./location.js";
import { LiveTimes, mtDay, mtWay } from "./maptime.js";
import type { MtDay } from "./maptime.js";
import { MtfTeacher } from "./maptraffic.js";
import { mdDriest } from "./mapdry.js";
import { LiveWarnings } from "./mapwarn.js";
import { InsideView } from "./insideview.js";
import { MapCloudSide, mcBox } from "./mapcloud.js";
import type { McCall } from "./mapcloud.js";
import { LiveBusy } from "./maplocal.js";
import type { MjBusy, MjClock, MjKind } from "./maplocal.js";
import type { MdForecast } from "./mapdry.js";
import { LiveDays } from "./mapday.js";
import { mbAsked, mbFind } from "./mapshops.js";
import type { MbFound, MbShop } from "./mapshops.js";
import { markedPictureHtml, pictureProblemsHtml, pictureRulesHtml } from "./brandview.js";
import { pfFix, pfRead } from "./picturefile.js";
import type { PfRead } from "./picturefile.js";
import { pictureHtml, showPictures, uploadHtml } from "./placeholder.js";

export interface MvFacts { currency: string; tz: string; name: string; locale: string }
export interface MvPlan { tier: string; name: string; cents: number; gives: string }
export interface MvHost extends MfHost {
  /** The cloud's door for this person in this business (services/map_door.py) and what this device keeps until it has it; left out, everything stays on this device. */
  cloud?: { call: McCall; who: string };
  /** How often arrival times were right in a country, as the cloud publishes it; null where it is not measured yet. */
  /** Businesses that put themselves on the map; left out, the page shows its sample. */
  shops?: () => readonly MbShop[];
  /** The rain expected around a way, from the signed weather partner; left out or null, the rain is said to be not known. */
  rain?: (line: readonly LocPlace[]) => MdForecast | null;
  exact?: (country: string) => { within: number; trips: number } | null;
  /** A finished trip of a person who shares their speed. */
  finished?: (country: string, planned_s: number, took_s: number) => void;
  /** One road driven by a person who shares their speed, for the cloud: never who, never where they are. */
  passed?: (road: string, on: boolean, mode: MpMode, trip: string, mms: number, t: number) => void;
  store?: (k: "areas" | "mine", v: string) => void; stored?: (k: "areas" | "mine") => string | null; online: () => boolean;
  facts: (cc: string) => MvFacts | null; /** Units of `to` for one unit of `from`, with the time and the source of the rate; null when no real one is known. */ rate: (from: string, to: string) => { num: number; den: number; t: number; source: string } | null; plans: () => { currency: string; list: MvPlan[]; year_months: number; api: readonly { name: string; price: string }[]; best: string };
  voice: { on: () => boolean; set: (on: boolean) => void; say: (text: string) => boolean };
}
type OldName = [string, string | null, string | null, boolean?];
/** A name with the days it was used. */
const named = ([text, from, to, also]: OldName): MnName => ({ lang: "en", text, ...(from ? { from } : {}), ...(to ? { to } : {}), ...(also ? { also: true } : {}) });
type Tab = "explore" | "route" | "track" | "plans"; type End = MfEnd;
interface Way { /** With stops: each part of the way, in order. */ parts?: Way[]; r: MpRoute; ask: MpAsk; steps: MpStep[]; line: LocPlace[]; far: boolean; why: MpChoice; gap_m: number; borders: { at: number; cc: string | null; /** The crossing itself, for its usual wait: out of one country into the other. */ way: string; says: string; said?: boolean }[] }
interface Unit { id: string; n: string; kind: "truck" | "moto" | "ship" | "plane"; job: string; line: LocPlace[]; at_m: number; len: number; mms: number; fast: number; held: boolean }
interface Trip { /** When it began and what was planned then, so a finished trip can teach how long this way takes. */ began: { t: number; way: string; min: number; day: MtDay; busy: readonly MjKind[]; planned_s: number }; way: Way; g: MpGuide; m: number; t: number; x: number; dark: boolean; fake: number; off: { line: LocPlace[]; u: number; len: number } | null; now: MpNow | null; turn: number; arr: LiveArrival; stage: string; sec: number; at: LocPlace; shown: boolean; reroutes: number; real: boolean; fixed: number; teach: MtfTeacher; from: LocPlace; been: LocPlace[] }
const MV_TABS: readonly Tab[] = ["explore", "route", "track", "plans"], MODES: readonly MpMode[] = ["car", "motorbike", "tricycle", "walk", "bicycle", "bus", "truck", "wheelchair"], USES: readonly MaUse[] = ["person", "meeting", "delivery", "collection", "field_visit", "booking", "travel", "school_bus", "help"], ROAD: readonly MpReportKind[] = ["flood", "closed", "bridge_out", "accident", "jam", "pothole", "mud", "checkpoint", "lights_out", "works", "lane_closed", "object", "low_sight", "ice"];
/** Sample shops of the page: made-up names, and what they offer comes from the example in the search box, so it is found in every language. */
const MV_WEEK = [0, 1, 2, 3, 4, 5, 6], MV_SHOPS = [["s1", "Safi", [-1_282_500, 36_819_500], 0, MV_WEEK, 6, 21, 38, 171], ["s2", "Baraka", [-1_286_000, 36_824_500], 1, [1, 2, 3, 4, 5, 6], 8, 19, 12, 57], ["s3", "Nyota", [-1_291_000, 36_828_000], 2, [1, 2, 3, 4, 5], 7, 17, 3, 15], ["s4", "Tumaini", [-1_279_000, 36_815_000], 0, MV_WEEK, 0, 24, 9, 37]] as const;
/** Where a way starts and where it ends, on every way the map draws. */
const ends = (from: LocPlace | undefined, line: readonly LocPlace[] | undefined): MpPin[] => (from && line?.length ? [{ id: "from", at: from, end: "start" }, { id: "to", at: line[line.length - 1]!, end: "end" }] : []);
/** The map's own signs for a turn and for what moves; they turn and move with the map, so they are part of its drawing. */
const SIGN: Readonly<Record<string, string>> = { roundabout: "M12 21v-4M12 17a5 5 0 1 1 5-5M17 12h4M18 8l4 4-4 4", go_on: "M12 21V4M5 11l7-7 7 7", right: "M6 21v-9q0-4 4-4h9M14 3l5 5-5 5", left: "M18 21v-9q0-4-4-4H5M10 3L5 8l5 5", slight_right: "M9 21v-7l8-8M10 5h8v8", slight_left: "M15 21v-7L7 6M14 5H6v8", turn_round: "M17 21V9q0-5-5-5T7 9v9M3 14l4 4 4-4", arrive: "M6 21V4h12l-3 4 3 4H6",
  truck: "M2 6h12v10H2zM14 9h4l4 4v3h-8M6 19a1 1 0 1 0 .1 0M18 19a1 1 0 1 0 .1 0", moto: "M5 17a3 3 0 1 0 .1 0M19 17a3 3 0 1 0 .1 0M5 17l5-6h6l3 6M14 7h3l2 4", ship: "M3 15h18l-3 5H6zM7 15V9h9l3 6M11 9V4", plane: "M12 2v20M12 9L2 15M12 9l10 6M12 19l-4 3M12 19l4 3" };
/** Coordinates keep their own order inside a right-to-left line. */
const flat = (x: string | null): string | null => (x ? `\u2066${x}\u2069` : null);
const sign = (k: string): string => `<svg class="mp-sign" viewBox="0 0 24 24" aria-hidden="true"><path d="${SIGN[k] ?? SIGN[k.replace("sharp_", "")] ?? SIGN["go_on"]}"/></svg>`;
const CITY = MF_CITY, INNER = MF_INNER;

const PREFER: readonly MpChoice[] = ["fastest", "shortest", "avoid_big_roads", "cheapest", "least_fuel", "safest_at_night", "paved_only", "easiest"], MV_ME = "@me";
/** The mark of a link kept on this page instead of the link itself; the cloud keeps a proper digest. */
const mvMark = (s: string): string => { let a = 2166136261, b = 40389; for (const c of s) { a = Math.imul(a ^ c.codePointAt(0)!, 16777619) >>> 0; b = Math.imul(b ^ a, 2246822519) >>> 0; } return a.toString(36) + b.toString(36); };
export class MapView extends MapFrame<MvHost> {
  tab: Tab = "explore"; low = false; private live: LiveMap; private names: LiveNames; private town = new Map<string, { at: LocPlace; zoom: number }>();
  private chosen: End | null = null; private said = ""; private answer: { q: string; text: string } | null = null; private readonly typed: Record<string, string> = {}; private blank(): void { for (const k of Object.keys(this.typed)) delete this.typed[k]; } private road = ""; private who = 1;
  private from: End = INNER[0]!; private to: End = INNER[1]!; private mode: MpMode = "car"; private ways: Way[] = []; private pick = 0; private use: MaUse = "person"; private why = ""; private asking: "from" | "to" | "stop" | null = null; private team: MapTeam; private prefer: MpChoice = "fastest"; private readonly mx: MapMore; private want: "" | "from" | "nav" = "";
  private units: Unit[] = []; private follow: Unit | null = null; private yearly = false; private trip: Trip | null = null; private word = { text: "", until: 0 }; private frame = 0; private then = 0; private live_at = 0; private puck: HTMLElement | null = null;

  constructor(h: MvHost, src: MlSource, private born = h.now()) {
    super(h, new MapLand(src, (cc) => h.facts(cc)?.tz ?? null));
    this.live = new LiveMap([{ id: "me", role: "owner" }], "pro", h.now, { digest: (s) => mvMark(s), code: () => [...crypto.getRandomValues(new Uint8Array(16))].map((x) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[x % 32]).join("") }); this.names = new LiveNames(h.now, (x) => { let k = 2166136261; for (const c of x) k = Math.imul(k ^ c.codePointAt(0)!, 16777619) >>> 0; return k.toString(36); });
    this.team = new MapTeam({ style: () => this.look(), inside: (l) => this.inside.own(l), sampleInside: (id) => this.inside.sample(id, h.t), t: h.t, esc: h.esc, locale: h.locale, now: h.now, money: (p) => h.facts(this.land.country(p) ?? h.home().country)?.currency ?? "", also: (n, c) => this.also(n, c), live: this.live, city: () => this.land.city(), km: this.km, long: this.long, clock: (p, t) => this.clock(p, t), more: () => this.mx.learn(this.live.places.find((p) => p.kind === "shop")), btn: (a, x, o) => this.btn(a, x, o), field: (i, l, e) => this.field(i, l, e), select: (i, l, o, x) => this.select(i, l, o, x), typed: this.typed, warn: () => MAP_STYLES[this.look()].trail, show: (pts) => this.around(pts), offset: (p) => mpOffsetMin(this.land.zones(p, h.now())[0]!, h.now()), view: () => { const c = this.ui.cam, half = (px: number): number => ((px / 2) * mpMppOf(c)) / 0.111195, wide = Math.max(0.05, Math.cos((c.at[0] * Math.PI) / 180e6)); return { south: Math.round(c.at[0] - half(c.h)), north: Math.round(c.at[0] + half(c.h)), west: Math.round(c.at[1] - half(c.w) / wide), east: Math.round(c.at[1] + half(c.w) / wide), w: c.w, h: c.h }; }, read: (x) => { const { r, ends } = this.read(x); return { m: r.m, s: r.s, numbers: r.numbers, at: ends[0]?.at ?? null, name: ends[0]?.name ?? "" }; } }, INNER);
    this.mx = new MapMore({ t: h.t, esc: h.esc, locale: h.locale, now: h.now, live: this.live, km: this.km, long: this.long, pace: this.pace, money: (p) => h.facts(this.land.country(p) ?? h.home().country)?.currency ?? "", about: (n, c) => this.mine(n, c), clock: (t) => new Intl.DateTimeFormat(h.locale(), { timeZone: h.home().zone, hour: "2-digit", minute: "2-digit" }).format(new Date(t * 1000)), btn: (a, x, o) => this.btn(a, x, o), field: (i, l, e) => this.field(i, l, e), select: (i, l, o, x) => this.select(i, l, o, x), typed: this.typed,
      me: () => (this.whereI.near && this.whereI.fix ? this.myPlace().at : null), find: () => { this.act("map:me"); }, seconds: (a, b) => this.wayTo({ name: "", at: a }, { name: "", at: b }, "car")?.s ?? null, net: () => this.land.city().net, road: (p) => this.roadAt(p), roadName: (id) => this.land.city().net.roads.get(id)?.name ?? "", box: () => { const c = this.ui.cam, v = (px: number): number => ((px / 2) * mpMppOf(c)) / 0.111195, w = Math.max(0.05, Math.cos((c.at[0] * Math.PI) / 180e6)); return { south: Math.round(c.at[0] - v(c.h)), north: Math.round(c.at[0] + v(c.h)), west: Math.round(c.at[1] - v(c.w) / w), east: Math.round(c.at[1] + v(c.w) / w) }; },
      look: (at, zoom) => { this.ui.go({ at, zoom, tilt: 0, turn: 0, fly: true, pad: this.room() }); }, mark: mvMark, keep: (k, v) => h.store?.(k, v), kept: (k) => h.stored?.(k) ?? null, places: INNER });
    this.src_day = src.made;
    const old = JSON.parse(src.names) as { c: [string, OldName[]][]; t: [string, OldName[]][] }, was = new Map(old.t); this.before = new Map(old.c);
    this.land.towns.forEach((x, i) => { const id = `t${i}`, o = was.get(`${x.name}|${x.cc}`) ?? [...was].find(([k, n]) => k.endsWith(`|${x.cc}`) && n.some((y) => y[0] === x.name))?.[1]; this.names.add({ id, kind: "town", local: "en", names: o ? o.map(named) : [{ lang: "en", text: x.name }] }); this.town.set(id, { at: x.at, zoom: 9 }); });
    for (const b of MAP_REG.names.before) this.names.add({ id: b.id, kind: b.kind as "country" | "town", local: "en", names: b.names.map((text) => ({ lang: "en", text })) });
  }
  // ---- words and figures, all in the reader's language and units
  private pace = (mms: number): string => (this.mi ? this.unit(Math.round((mms * 0.0036) / 1.609344), "mile-per-hour") : this.unit(Math.round(mms * 0.0036), "kilometer-per-hour"));
  private long = (s: number): string => (s < 3600 ? this.unit(Math.max(1, Math.round(s / 60)), "minute") : `${this.unit(Math.floor(Math.round(s / 60) / 60), "hour")}${Math.round(s / 60) % 60 ? ` ${this.unit(Math.round(s / 60) % 60, "minute")}` : ""}`);
  private cash = (c: string): string => { try { return `${new Intl.DisplayNames([this.h.locale(), "en"], { type: "currency" }).of(c)} (${c})`; } catch { return c; } };
  private here(p: LocPlace, t = this.h.now()): MpHere { return mpHere(p, t, { locale: this.h.locale() }, { country: (q) => this.land.country(q), zone: (q) => this.land.zones(q, t)[0]! }, (cc): MpPack | null => { const f = this.h.facts(cc); return f ? { currency: f.currency, confirmed: false } : null; }); }
  private clock(p: LocPlace, t: number): string { return this.land.zones(p, t).map((z) => new Intl.DateTimeFormat(this.h.locale(), { timeZone: z, hour: "2-digit", minute: "2-digit", ...(t - this.h.now() > 43_200 ? { weekday: "short" } : {}) }).format(new Date(t * 1000))).join(" / "); }
  /** The time at the place, with the reader's own beside it only where the two differ. */
  private both(p: LocPlace, t: number): string { const z = this.land.zones(p, t)[0]!, mine = this.h.home().zone; return mpOffsetMin(z, t) === mpOffsetMin(mine, t) ? this.clock(p, t) : this.T("mp_there", { a: this.clock(p, t), b: mpClock(mine, t, this.h.locale()) }); }
  private apart(min: number): string { const m = Math.abs(min); return [m >= 60 ? this.unit(Math.floor(m / 60), "hour") : "", m % 60 ? this.unit(m % 60, "minute") : ""].filter(Boolean).join(" "); }
  private rows(list: readonly (readonly [string, string | null | undefined | false])[]): string { return `<dl class="mp-dl">${list.filter((r) => r[1]).map(([a, b]) => `<dt>${this.h.esc(a)}</dt><dd>${this.h.esc(b as string)}</dd>`).join("")}</dl>`; }
  private field(id: string, label: string, hint: string): string { return `<label for="mp-${id}">${this.h.esc(label)}</label><input id="mp-${id}" data-in="map:${id}" class="mp-inp" maxlength="80" placeholder="${this.h.esc(hint)}" value="${this.h.esc(this.typed[id] ?? "")}">`; }
  private select(id: string, label: string, list: readonly (readonly [string, string])[], value: string): string { return `<div><label for="mp-${id}">${this.h.esc(label)}</label><select id="mp-${id}" data-in="map:${id}">${list.map(([v, n]) => `<option value="${this.h.esc(v)}"${v === value ? " selected" : ""}>${this.h.esc(n)}</option>`).join("")}</select></div>`; }

  // ---- the page
  mount(el: HTMLElement): void {
    this.build(el, `<div class="mp-turn" aria-live="polite" hidden></div><div class="mp-hand"></div>`, `<div class="mp-tabs" role="tablist"></div>`); this.q(".mp-map").id = "mpMap"; this.q(".mp-tabs").setAttribute("aria-orientation", "horizontal");
    new ResizeObserver(() => { this.ui.size(); this.room(); }).observe(this.q(".mp-map")); this.words(); this.join(); this.then = performance.now(); const beat = (n: number): void => { if (!this.el.isConnected) return; this.beat(Math.min(100, n - this.then)); this.then = n; this.frame = requestAnimationFrame(beat); }; this.frame = requestAnimationFrame(beat);
  }
  stop(): void { cancelAnimationFrame(this.frame); }
  /** Everything with a word on it again: a new language, country, theme or internet. The map itself stays as it is. */
  words(): void {
    if (this.names_again()) { this.countries(); if (this.units.length) this.fleet(); if (this.chosen && !this.trip) this.said = ""; this.answer = null; if (this.ways.length && !this.trip) this.route(false); }
    this.dress_frame(this.T(this.asking === "from" ? "mp_where_from" : this.asking === "to" ? "mp_where_to" : this.asking === "stop" ? "mp_sp_add" : "mp_search")); this.q(".mp-q").id = "mp-q";
    this.q(".mp-tabs").innerHTML = MV_TABS.map((k) => `<button type="button" role="tab" data-act="map:tab:${k}" aria-selected="${this.tab === k}">${this.X(`mp_t_${k}`)}</button>`).join(""); this.results(); this.panel(); this.hand(); this.moved(); this.ui.paint(); this.picture();
  }
  private countries(): void { for (const l of this.land.lands) if (l.cc) { const n = this.land_name(l.cc); if (this.names.places.has(l.cc)) continue; this.names.add({ id: l.cc, kind: "country", local: "en", names: this.before.get(l.cc)?.map(named) ?? [{ lang: "en", text: new Intl.DisplayNames(["en"], { type: "region" }).of(l.cc) ?? n }] }); this.town.set(l.cc, { at: l.at, zoom: Math.max(3, Math.min(6, 6.4 - Math.log2(1 + (l.box[3] - l.box[1]) / 1e6) * 0.6)) }); } this.ended(); }
  /** While the page leads the map: zoom, the whole route, and the way back. The person may hold the map at any moment and for as long as
   *  they like; guidance, the voice and arriving go on meanwhile. */
  private hand(): void { const T = this.trip, F = this.ui.free; this.q(".mp-hand").innerHTML = T ? `<div><button type="button" data-act="map:in" aria-label="${this.X("mp_in")}">+</button><button type="button" data-act="map:out" aria-label="${this.X("mp_out")}">−</button></div>${this.btn("whole", this.T("mp_see_all"))}${F ? this.btn("follow", this.T("mp_see_me"), { main: true }) : ""}` : ""; if (!T && this.follow) this.panel(false); }
  /** Everything from the start to the end, what was already travelled before a new route included. */
  private whole(): void { const T = this.trip, f = this.follow, w = this.ways[this.pick], pts = T ? [T.from, ...T.been, ...T.way.line] : f ? f.line : w?.line; if (!pts) return; if (T || f) this.ui.hold(); if (T && !this.large) { this.open(false); this.card(); } this.around(pts); }
  /** How far down the turn card reaches: what stands under it moves with it, whatever the length of the words. */
  private under(): number { const c = this.q(".mp-turn"); return c.offsetTop + c.offsetHeight; }
  private card(): void {
    const T = this.trip!, s = T.way.steps, i = T.now ? Math.min(T.now.step, s.length - 1) : 0, x = s[Math.min(i + 1, s.length - 1)]!, n = T.now, end = T.way.line[T.way.line.length - 1]!;
    const html = `${sign(x.do)}<div><b>${this.h.esc(n ? this.km(n.next_m) : "")}</b><span>${this.h.esc(this.step(x))}</span>${this.low && n && !this.large ? `<small>${this.h.esc(`${this.long(n.left_s)} · ${this.km(n.left_m)} · ${this.clock(end, Math.floor(T.t) + n.left_s)}`)}</small>` : ""}</div>`, el = this.q(".mp-turn"); if (el.innerHTML !== html) el.innerHTML = html; this.el.style.setProperty("--mp-under", `${this.under() + 8}px`);
  }
  /** One turn of the way, close by. */
  private spotOf(w: Way, i: number): void { const m = w.steps.slice(0, i).reduce((s, x) => s + x.m, 0); if (this.trip) this.ui.hold(); this.ui.go({ at: this.along(w.line, m), zoom: w.far ? 12 : 17, tilt: 0, turn: 0, pad: { ...this.room(), ...(this.trip && !this.large ? { top: this.under() } : {}) } }); if (!w.far && !this.city_open) this.streets(); }
  private stepsHtml(w: Way): string { return `<ol class="mp-steps go" data-order="fixed" data-why="steps">${w.steps.map((s, i) => `<li><button type="button" data-act="map:spot:${i}">${sign(s.do === "start" ? "go_on" : s.do)}<span>${this.h.esc(this.step(s))}</span><b>${s.m ? this.h.esc(this.km(s.m)) : ""}</b></button></li>`).join("")}</ol>`; }
  protected over(): MpOver {
    const line = this.mx.points, w = this.tab === "route" ? this.trip?.way ?? this.ways[this.pick] : undefined, T = this.trip, pins = [...(T ? [] : line.map((at, i) => ({ id: `p${i}`, at, n: 2, name: this.num(i + 1) }))), ...(this.chosen && this.tab === "explore" ? [{ id: "chosen", at: this.chosen.at, chosen: true }] : []), ...(this.tab === "explore" ? this.live.places.map((p) => ({ id: p.id, at: p.at, name: p.name })) : []), ...(this.tab === "explore" && !this.chosen ? this.sold().map((x) => ({ id: `b-${x.shop.id}`, at: x.shop.at, name: x.shop.name })) : []), ...ends(T?.from ?? w?.line[0], w?.line), ...(w ? this.stops.map((x, i) => ({ id: `s${i}`, at: x.at, n: 2, name: this.num(i + 1) })).slice(T ? 1 : 0) : []), ...(this.mx.parked && !T ? [{ id: "car", at: this.mx.parked.at, name: this.T("mp_v_title") }] : []), ...(this.tab === "track" && this.follow ? ends(this.follow.line[0], this.follow.line) : [])];
    return { ...this.always(), pins, news: this.live.news().map((n) => this.middleOf(n.road)).filter((p): p is LocPlace => !!p), ...(w ? { route: w.line } : {}), ...(this.follow ? { trail: this.follow.line } : {}), ...(this.tab === "track" && this.team.page ? { areas: this.team.areas(), ...this.team.lines(), pins: this.team.pins() } : {}), me: T?.dark ? { at: T.at, turn: null, acc_m: 60, estimated: true } : !T && this.whereI.fix && this.whereI.near ? { at: this.myPlace().at, turn: null, acc_m: this.whereI.fix.acc_m, ...(this.whereI.guides ? {} : { estimated: true }) } : null, ...(this.mx.points.length && !T ? { trail: this.mx.points } : {}), ...(T?.been.length ? { trail: T.been } : {}) };
  }
  private middleOf(road: string): LocPlace | null { const n = (road[0] === "w" ? this.land.wide() : this.land.city()).net, r = n.roads.get(road); return r ? r.via?.[r.via.length >> 1] ?? mpAlong(n.nodes.get(r.a)!.at, n.nodes.get(r.b)!.at, 0.5) : null; }
  protected room(): MuPad { const w = this.large; this.el.dataset["wide"] = String(w); return w ? { top: 0, bottom: 0, left: this.rtl ? 0 : 390, right: this.rtl ? 390 : 0 } : { top: 60, left: 0, right: 0, bottom: Math.min(this.q(".mp-panel").offsetHeight, this.el.clientHeight * 0.55) }; }
  private before: Map<string, OldName[]>;
  protected override moreSays(): string { const T = this.trip; return `${T && (!this.h.online() || this.cut) ? `<div class="mp-net">${this.X("mp_net")}</div>` : ""}${this.word.text && (performance.now() < this.word.until || T?.dark) ? `<div class="mp-word" role="status">${this.h.esc(this.word.text)}</div>` : ""}`; }
  private cut = false;
  private tell(text: string): void { this.word = { text, until: performance.now() + 6_000 }; this.says(); }
  private open(y: boolean): void { this.low = !y; const p = this.q(".mp-panel"); p.classList.toggle("low", this.low); this.q(".mp-grab").setAttribute("aria-expanded", String(y)); }
  protected panel(top = false): void {
    const b = this.q(".mp-body"), at = b.scrollTop, had = (document.activeElement as HTMLElement | null)?.id, opened = [...b.querySelectorAll("details[open]")].map((d) => d.id); this.q(".mp-panel").classList.toggle("tall", this.tab === "plans"); this.q(".mp-panel").classList.toggle("low", this.low); this.el.dataset["visit"] = String(this.tab === "track" && this.team.page === "visit"); this.q(".mp-grab").setAttribute("aria-expanded", String(!this.low));
    b.innerHTML = (this.side?.waits ? `<p class="mp-sub" role="status">${this.h.esc(this.h.t("waiting_send", { n: this.num(this.side.waits) }))}</p>` : "") + (this.trip?.shown ? "" : this.whereHtml()) + (this.trip ? (this.trip.shown ? this.arrivedHtml() : this.guideHtml()) : this.styles ? this.stylesHtml() : this.tab === "explore" ? (this.chosen ? this.placeHtml(this.chosen) : this.exploreHtml()) : this.tab === "route" ? this.routeHtml() : this.tab === "track" ? this.trackHtml() : this.plansHtml());
    if (!top) { for (const id of opened) if (id) b.querySelector<HTMLDetailsElement>(`#${id}`)?.setAttribute("open", ""); b.scrollTop = at; if (had) b.querySelector<HTMLElement>(`#${CSS.escape(had)}`)?.focus({ preventScroll: true }); } else b.scrollTop = 0; if (this.trip) this.numbers(); this.tool("look", this.styles); showPictures(b);
  }

  // ---- looking around
  // ---- help near a place, open ones first, and the same lines as a basic phone gets them
  private need: "" | "clinic" | "pharmacy" | "fuel" = ""; private near: LiveMap | null = null;
  private nearHtml(): string {
    const kinds = ["clinic", "pharmacy", "fuel"] as const, name = { clinic: this.T("mp_h_clinic"), pharmacy: this.T("mp_h_pharmacy"), fuel: this.T("mp_h_fuel") };
    if (!this.near) { const all = (o: number, c: number, d: readonly number[]): { day: number; open: number; close: number }[] => d.map((day) => ({ day, open: o * 60, close: c * 60 })), M = (this.near = new LiveMap([{ id: "me", role: "owner" }], "pro", this.h.now, { digest: (s) => s, code: () => "" })), week = [0, 1, 2, 3, 4, 5, 6]; for (const [kind, n, at, hours] of [["clinic", "A", [-1_290_000, 36_822_000], all(0, 24, week)], ["clinic", "B", [-1_271_000, 36_812_000], all(8, 17, [1, 2, 3, 4, 5])], ["clinic", "C", [-1_301_000, 36_818_000], null], ["pharmacy", "A", [-1_285_000, 36_825_000], all(7, 22, week)], ["pharmacy", "B", [-1_269_000, 36_808_000], null], ["fuel", "A", [-1_295_000, 36_830_000], all(0, 24, week)], ["fuel", "B", [-1_278_000, 36_846_000], all(6, 21, week)]] as const) M.add({ kind, name: `Sample ${n}`, at: at as unknown as LocPlace, by: "me", ...(hours ? { hours } : {}) }); }
    const me = this.whereI.near && this.whereI.fix ? this.myPlace() : this.from, off = mpOffsetMin(this.land.zones(me.at, this.h.now())[0]!, this.h.now()), got = this.need ? this.near.help(this.need, me.at, off) : [], open = (x: boolean | null): string => this.T(x === null ? "mp_h_unknown" : x ? "mp_v_open" : "mp_v_closed"), way = (p: LocPlace): string => this.T(`mp_c_${["n", "ne", "e", "se", "s", "sw", "w", "nw"][Math.round(mpBearing(me.at, p) / 45) % 8]!}`);
    const text = got.length ? mpText(got.map((x) => ({ name: x.place.name, m: x.m, toward: way(x.place.at), open: x.open, code: mpPlus(x.place.at, 10) })), { open: open(true), closed: open(false), unknown: open(null), km: "km", m: "m" }) : [];
    return `<details id="mpNear"${this.need ? " open" : ""}><summary>${this.X("mp_h_near")} (${this.h.esc(me.name)})</summary><div class="mp-row">${kinds.map((k) => this.btn(`near:${k}`, name[k], { on: this.need === k })).join("")}</div>${got.map((x) => `<div class="mp-line"><span><b>${this.h.esc(`${name[this.need as "clinic"]} · ${x.place.name}`)}</b><small>${this.h.esc(`${this.km(x.m)}, ${way(x.place.at)} · ${open(x.open)}`)}</small></span></div>`).join("")}${text.length ? `<h3>${this.X("mp_h_text")}</h3>${text.map((t: string) => `<p class="mp-said mp-text">${this.h.esc(t)}</p>`).join("")}` : ""}</details>`;
  }
  // ---- shops and services that put themselves on the map
  private look_for: { on: boolean; text: string; open: boolean } = { on: false, text: "", open: false };
  private middle(): LocPlace { return this.whereI.near && this.whereI.fix ? this.myPlace().at : this.land.inCity(this.ui.cam.at) ? this.ui.cam.at : CITY; }
  private sampleShops(): MbShop[] { const what = this.T("mp_bz_hint").split(/[,،、，]\s*/); return MV_SHOPS.map(([id, name, at, n, days, o, c, reviews, stars_sum]) => ({ id, name, at: at as unknown as LocPlace, offers: [what[n] ?? ""], hours: days.map((day) => ({ day, open: o * 60, close: c * 60 })), reviews, stars_sum })); }
  private sold(): MbFound[] { const now = this.h.now(); return this.look_for.on ? mbFind(this.h.shops?.() ?? this.sampleShops(), this.middle(), { ...(this.look_for.text ? { text: this.look_for.text } : {}), ...(this.look_for.open ? { open: true } : {}), at: now, offset: (p) => mpOffsetMin(this.land.zones(p, now)[0]!, now) }) : []; }
  private shopLine(x: MbFound): string { const n = x.now, open = n.open === null ? this.T("mp_h_unknown") : n.open ? (n.until ? this.T("mp_bz_until", { time: this.clock(x.shop.at, n.until) }) : this.T("mp_v_open")) : n.opens ? this.T("mp_bz_opens", { time: this.clock(x.shop.at, n.opens) }) : this.T("mp_v_closed"); return `${x.shop.offers.join(", ")} · ${this.km(x.m)} · ${open} · ${x.stars === null ? this.T("mp_bz_few") : this.T("mp_bz_stars", { x: this.num(x.stars / 10, { minimumFractionDigits: 1 }), n: this.num(x.shop.reviews!) })}`; }
  private shopsHtml(): string {
    const F = this.look_for, got = this.sold(); return `<details id="mpShops"${F.on ? " open" : ""}><summary>${this.X("mp_bz_h")}</summary>${this.field("shop", this.T("mp_bz_what"), this.T("mp_bz_hint"))}<div class="mp-row">${this.btn("shops", this.T("mp_find"), { main: true })}${this.btn("shops-open", this.T("mp_bz_now"), { on: F.open })}</div>${got.map((x) => `<button type="button" class="mp-opt" data-act="map:shop:${this.h.esc(x.shop.id)}"><span>${this.h.esc(x.shop.name)}<small>${this.h.esc(this.shopLine(x))}</small></span></button>`).join("")}${F.on && !got.length ? `<p role="status">${this.X("mp_bz_none")}</p>` : ""}<p class="mp-sub">${this.X("mp_bz_rule")}</p></details>`;
  }
  private src_day = "";
  private exploreHtml(): string {
    const go: readonly [string, LocPlace, number][] = [[this.T("mp_world"), [8_000_000, 24_000_000], this.large ? 1.8 : 0.9], [this.T("mp_africa"), [3_000_000, 18_000_000], 2.8], ["Kigali", [-1_950_000, 30_060_000], 8], ["Douala", [4_050_000, 9_700_000], 8], ["Nairobi", CITY, 14.4]];
    return `<h2>${this.X("mp_world_h")}</h2><p class="mp-sub">${this.X("mp_world_s")}</p>${this.carHtml()}<div class="mp-row">${go.map(([n, p, z]) => this.btn(`fly:${p[0]},${p[1]},${z}`, n)).join("")}</div>${this.shopsHtml()}${this.assistHtml(null)}${this.live.places.length ? `<h2>${this.X("mp_places")}</h2>${this.live.places.map((p) => `<button type="button" class="mp-opt" data-act="map:mine:${p.id}"><span>${this.h.esc(p.name)}<small>${this.h.esc(p.landmark ?? "")}</small></span></button>`).join("")}` : ""}<h3>${this.X("mp_units")}</h3><div class="mp-seg">${this.btn("miles:0", this.T("mp_km"), { on: !this.mi })}${this.btn("miles:1", this.T("mp_mi"), { on: this.mi })}</div>${this.nearHtml()}${this.mx.html()}<p class="mp-sub">${this.X("mp_age", { date: new Intl.DateTimeFormat(this.h.locale(), { dateStyle: "long", timeZone: "UTC" }).format(new Date(Date.parse(`${this.src_day}T00:00:00Z`))) })}</p><p class="mp-sub">${this.X("mp_sample")}</p>`;
  }
  private facts(p: LocPlace): string {
    const now = this.h.now(), h = this.here(p, now), mine = h.offset_min - mpOffsetMin(this.h.home().zone, now), sun = mpSun(p, now), town = this.land.town(p, 60_000);
    return this.rows([[this.T("mp_decimal"), flat(mpDecimal(p, 5))], [this.T("mp_degrees"), flat(mpDegrees(p))], ["Plus Code", flat(mpPlus(p, 11))], [this.T("mp_ugrid"), flat(mpGrid(p))], [this.T("mp_country"), h.country ? this.land_name(h.country) : this.T("mp_sea")], [this.T("mp_near"), town && `${town.name}, ${this.km(locDistanceM(town.at, p))}`], [this.T("mp_time"), this.clock(p, now)], ["", mine ? this.T(mine > 0 ? "mp_ahead" : "mp_behind", { time: this.apart(mine) }) : this.T("mp_same_time")],
      [this.T("mp_money"), h.money && this.cash(h.money)], [this.T("mp_side"), h.left === null ? null : this.T(h.left ? "mp_left" : "mp_right")], [this.T("mp_signs"), h.sign_unit && this.unit(h.sign_unit === "mi" ? 30 : 50, h.sign_unit === "mi" ? "mile-per-hour" : "kilometer-per-hour")], [this.T("mp_sun"), sun > 0 ? this.T("mp_sun_up", { n: this.num(sun) }) : this.T("mp_sun_down")]]);
  }
  private power = (c: { volts: number; hertz: number[] }): string => `${this.num(c.volts)} V · ${c.hertz.map((h) => this.num(h)).join("/")} Hz`;
  /** What living there means: power, weekend, holidays, another calendar and shared transport. What no source gives is left out. */
  private living(p: LocPlace, cc: string): [string, string | null][] {
    const c = mcFacts(cc); if (!c) return []; const L = this.h.locale(), now = this.h.now(), zone = this.land.zones(p, now)[0]!, wd = (n: number): string => new Intl.DateTimeFormat(L, { weekday: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2026, 5, n))), next = mcHoliday(cc, now, zone);
    const cal = ((): string | null => { try { return c.calendar && new Intl.DateTimeFormat(L, { calendar: c.calendar, dateStyle: "long", timeZone: zone }).format(new Date(now * 1000)); } catch { return null; } })();
    return [[this.T("mp_c_power"), c.power && `${this.list(c.power.plugs)} · ${this.power(c.power)}`], [this.T("mp_c_weekend"), this.list(c.weekend.map(wd))], [this.T("mp_c_holiday"), next && `${next.days === 0 ? `${this.T("mp_c_today")} · ` : ""}${new Intl.DateTimeFormat(L, { weekday: "short", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(next.day)}${next.estimated ? ` · ${this.T("mp_c_est")}` : ""}`], [this.T("mp_c_cal"), cal], [this.T("mp_c_shared"), c.shared.length ? this.list(c.shared) : null]];
  }
  private exactly(cc: string): string { const x = this.h.exact?.(cc); return x ? this.T("mp_ex_yes", { p: this.num(Math.round((x.within * 100) / x.trips)), n: this.num(x.trips), w: this.num(MAP_REG.exact.within_bp / 100) }) : this.T("mp_ex_no"); }
  private localHtml(p: LocPlace): string {
    const cc = this.land.country(p), f = cc ? this.h.facts(cc) : null; if (!cc || !f) return ""; const L = f.locale, safe = (x: () => string | undefined): string | null => { try { return x() ?? null; } catch { return null; } }, day = new Date(Date.UTC(2026, 11, 31, 14, 30));
    return `<details id="mpLocal"><summary>${this.X("mp_local")}</summary>${this.rows([[this.T("mp_called"), safe(() => new Intl.DisplayNames([L], { type: "region" }).of(cc))], [this.T("mp_money"), safe(() => new Intl.NumberFormat(L, { style: "currency", currency: f.currency }).format(1234567.5))], [this.T("mp_numbers"), safe(() => new Intl.NumberFormat(L).format(1234567.89))], [this.T("mp_date"), safe(() => new Intl.DateTimeFormat(L, { dateStyle: "short", timeStyle: "short", timeZone: "UTC" }).format(day))], ...this.living(p, cc), [this.T("mp_ex"), this.exactly(cc)]])}<p class="mp-sub">${this.X("mp_c_given")}</p><p class="mp-sub">${this.X("mp_unconfirmed")}</p></details>`;
  }
  // ---- a photo of the gate: checked on the device, shown to the owner, to whoever gets the place's link, and on arrival
  private refused: PfRead | null = null;
  /** The photo last sent, and a refused one that waits for a person at LynkOmni: hidden until they decide. */
  private sending: { id: string; name: string; held: boolean } | null = null;
  private photoHtml(p: MpSpot): string {
    const why = this.refused ? `${markedPictureHtml(this.h.t, this.refused.src, this.refused.problems)}${pictureProblemsHtml(this.h.t, this.refused.problems, "map:gate", "mpGate")}` : "";
    return `<details id="mpPhoto"${p.photo || this.refused ? " open" : ""}><summary>${this.X("mp_ph")}</summary>${p.photo ? `${pictureHtml(p.photo, this.T("mp_ph_of", { name: p.name }), "4 / 3")}<div class="mp-row">${this.btn(`gate-off:${p.id}`, this.T("mp_remove"))}</div>` : ""}${this.sending?.id === p.id ? uploadHtml(this.sending.name, 100, this.h.online() ? "sent" : "queued", this.h.t) + (this.sending.held ? noticeHtml(this.h.t, { level: "info", text: this.T("bd_asked") }) : "") : ""}${why}${p.photo ? "" : `<p class="mp-sub">${this.X("mp_ph_why")}</p>${pictureRulesHtml(this.h.t, "gate_photo")}`}<label class="mp-file"><span>${this.X(p.photo ? "bd_change" : "bd_add")}</span><input type="file" id="mpGate" accept="image/png,image/jpeg,image/webp" capture="environment" data-map-photo aria-describedby="mpGate-msg"></label></details>`;
  }
  private photographed(r: PfRead): void {
    const mine = this.chosen && this.live.places.find((x) => x.at[0] === this.chosen!.at[0] && x.at[1] === this.chosen!.at[1]); if (!mine) return;
    this.refused = r.problems.length ? r : null; this.sending = r.problems.length ? null : { id: mine.id, name: r.name, held: false }; if (!r.problems.length) this.live.change(mine.id, { photo: r.src }, "me", mine.v); this.panel();
  }
  photo(f: Blob, name: string): void { pfRead("gate_photo", f, name, [], (r) => this.photographed(r)); }
  private placeHtml(c: End): string {
    const p = c.at, mine = this.live.places.find((x) => x.at[0] === p[0] && x.at[1] === p[1]), onland = !!this.land.country(p), hit = this.nameHere(c);
    const door = mine ? `<details id="mpDoor" open><summary>${this.X("mp_yours")}</summary><p>${this.h.esc(mine.landmark ?? "")}</p><div class="mp-row">${this.btn(`share:${mine.id}`, this.T("mp_s_share"))}${this.btn(`forget:${mine.id}`, this.T("mp_remove"))}</div></details>${this.photoHtml(mine)}` : `<details id="mpDoor"><summary>${this.X("mp_save")}</summary>${this.field("name", this.T("mp_name"), this.T("mp_name_x"))}${this.field("mark", this.T("mp_mark"), this.T("mp_mark_x"))}<div class="mp-row">${this.btn("save", this.T("mp_save"), { main: true })}</div></details>`;
    const news = this.land.inCity(p) ? `<details id="mpNews"><summary>${this.X("mp_report")}</summary><div class="mp-row">${ROAD.map((k) => this.btn(`report:${k}`, this.T(`mp_r_${k}`))).join("")}</div>${this.road ? `<div class="mp-row">${this.btn("second", this.T("mp_second"))}</div>` : ""}</details>${this.comingHtml(p)}${this.busyForm(p)}` : "";
    const what = this.typed["what"] ?? "renamed";
    const renamed = hit.length ? `<details id="mpName"><summary>${this.X("mp_renamed")}</summary>${this.select("which", this.T("mp_which"), hit, this.typed["which"] ?? hit[0]![0])}${this.select("what", this.T("mp_e_what"), MAP_REG.names.what_happened.map((k) => [k, this.T(`mp_e_${k}_now`)] as const), what)}${what === "removed" ? "" : this.field("now", this.T(what === "split" ? "mp_e_names" : what === "merged" ? "mp_e_into" : "mp_new_name"), what === "split" ? "" : this.T("mp_new_name_x"))}<div class="mp-row">${this.btn("rename", this.T("mp_tell"), { main: true })}</div></details>` : "";
    const past = hit.flatMap(([id]) => (c.name && this.names.name(id)?.text === c.name || c.name === this.land_name(id) ? this.names.history(id).filter((n) => n.to).map((n) => n.text) : []));
    return `<h2>${this.h.esc(c.name || this.T("mp_point"))}</h2>${past.length ? `<p class="mp-sub">${this.X("mp_once", { name: this.list(past) })}</p>` : ""}${hit.filter(([id]) => c.name && this.placeName(id) === c.name).flatMap(([id]) => this.names.before(id)).map((b) => `<p class="mp-sub mp-became">${this.h.esc(this.becameText(b.name, b))}</p>`).join("")}${this.said ? `<p role="status" class="mp-said">${this.h.esc(this.said)}</p>` : ""}${this.facts(p)}${copyFieldHtml(this.h.t, { name: this.T("mp_copy"), value: mpDecimal(p, 5) })}<div class="mp-row">${onland ? this.btn("start", this.T("mp_start_here")) + this.btn("go", this.T("mp_go_here"), { main: true }) + (this.ways.length ? this.btn("stop-here", this.T("mp_sp_add")) : "") : ""}</div>${this.assistHtml(c)}${this.insideAt(p)}${this.moneyHtml(p)}${this.localHtml(p)}${door}${onland ? this.mx.place(mine) : ""}${news}${renamed}`;
  }
  /** The places that ended before the map began point to what they became, once those are on the map. */
  private ended(): void { for (const b of MAP_REG.names.before) { const now = b.now.map((x) => (x.includes("|") ? `t${this.land.towns.findIndex((t) => `${t.name}|${t.cc}` === x)}` : x)); if (!this.names.places.get(b.id)?.gone && now.every((x) => this.names.places.has(x))) this.names.became(b.id, b.how as "split" | "merged", now, b.day, "register", "lynkmap"); } }
  private placeName = (id: string): string => (this.names.places.get(id)?.kind === "country" ? this.land_name(id) : this.names.name(id)?.text ?? id);
  private dayText(d: string): string { const [y, m, x] = d.split("-").map(Number) as [number, number | undefined, number | undefined]; return new Intl.DateTimeFormat(this.h.locale(), { timeZone: "UTC", year: "numeric", ...(m ? { month: "long" } : {}), ...(x ? { day: "numeric" } : {}) }).format(new Date(Date.UTC(y, (m ?? 1) - 1, x ?? 1))); }
  /** "Czechoslovakia became Czechia, Slovakia (1 January 1993)." */
  private becameText(name: string, g: { how: string; day: string; now: string[] }): string { return this.T(g.how === "split" ? "mp_e_split" : "mp_e_merged", { name, list: this.list(g.now.map(this.placeName)), date: this.dayText(g.day) }); }
  /** What may have a new name at this point: its street, its town, its country. */
  private nameHere(c: End): [string, string][] {
    const out: [string, string][] = [], p = c.at; if (this.land.inCity(p)) { const s = this.streetAt(p); if (s) { const id = `s${s}`; if (!this.names.places.has(id)) this.names.add({ id, kind: "street", local: "en", names: [{ lang: "en", text: s }] }); out.push([id, this.names.name(id)!.text]); } }
    const t = this.land.town(p, 15_000), i = t ? this.land.towns.indexOf(t) : -1; if (t) out.push([`t${i}`, this.names.name(`t${i}`)?.text ?? t.name]); const cc = this.land.country(p); if (cc && this.names.places.has(cc)) out.push([cc, this.land_name(cc)]); return out;
  }
  private roadAt(p: LocPlace): string { const n = this.land.city().net; let best = "", m = Infinity; for (const r of n.roads.values()) { const d = locDistanceM(mpAlong(n.nodes.get(r.a)!.at, n.nodes.get(r.b)!.at, 0.5), p); if (d < m && r.name) { m = d; best = r.id; } } return best; }
  private streetAt = (p: LocPlace): string => this.land.city().net.roads.get(this.roadAt(p))?.name ?? "";
  protected tap(p: LocPlace): void { if (this.trip) return; if (this.tab === "explore" && this.mx.tap(p)) { this.panel(); this.ui.paint(); return; } if (this.tab === "track" && this.team.page) { if (this.team.tap(p)) { this.open(true); this.panel(); } this.ui.paint(); return; } this.pickPlace({ name: "", at: p }); }
  private pickPlace(c: End): void { this.chosen = c; this.said = ""; this.answer = null; this.road = ""; this.styles = false; this.blank(); this.go("explore"); this.open(true); this.panel(true); this.ui.paint(); }

  // ---- search: coordinates in any writing, own places, streets, towns, countries, and names of before
  protected override search(): void {
    const q = this.query.trim(), out: typeof this.found = [], add = (x: (typeof this.found)[number]): void => { if (!out.some((o) => locDistanceM(o.at, x.at) < 50)) out.push(x); }, read = q ? mpRead(q, this.ui.cam.at) : null; this.found = out; if (!q) return;
    if (read) { add({ name: mpDecimal(read.place, 5), by: this.T("mp_coords"), at: read.place, zoom: 14 }); return; } if (q.length < 2) return; const k = mpFold(q);
    for (const x of this.live.search(q, this.ui.cam.at, 3)) if (x.place) add({ name: x.place.name, by: x.place.landmark ?? this.T("mp_yours"), at: x.at, zoom: 16 });
    for (const l of this.land.lands) if (l.cc && mpFold(this.land_name(l.cc)).startsWith(k)) { const s = this.town.get(l.cc); if (s) add({ name: this.land_name(l.cc), by: this.T("mp_country"), ...s }); }
    for (const x of INNER) if (mpFold(x.name).includes(k)) add({ name: x.name, by: "Nairobi", at: x.at, zoom: 15 });
    for (const x of this.names.find(q, "en", 8)) { const g = this.names.places.get(x.id)?.gone; if (g) { for (const n of g.now) { const s = this.town.get(n); if (s) add({ name: this.placeName(n), by: this.becameText(x.by, g), ...s }); } continue; } const s = this.town.get(x.id); if (s) { const c = this.names.places.get(x.id)!.kind === "country", t = c ? null : this.land.towns[+x.id.slice(1)]; add({ name: c ? this.land_name(x.id) : x.now, by: x.old ? this.T("mp_once", { name: x.by }) : c ? this.T("mp_country") : this.land_name(t!.cc), ...s }); } }
    if (k.length > 2) for (const r of this.land.city().net.roads.values()) if (r.name && mpFold(r.name).includes(k) && !out.some((o) => mpFold(o.name) === mpFold(r.name!))) { if (out.length > 5) break; add({ name: r.name, by: `${this.T("mp_street")}, Nairobi`, at: this.middleOf(r.id)!, zoom: 16 }); }
    this.found = out.slice(0, 6);
  }
  protected choose(x: MfHit): void {
    const e = { name: x.name, at: x.at };
    if (this.asking) { if (this.asking === "from") this.from = e; else if (this.asking === "stop") this.stopAt(e); else this.to = e; this.asking = null; this.words(); this.go("route"); this.route(true); return; } if (this.tab === "track" && this.team.page === "visit") { this.team.door_at(x.at); this.open(true); this.panel(true); this.ui.go({ at: x.at, zoom: Math.max(13, x.zoom), fly: true, tilt: 0, turn: 0, pad: this.room() }); return; } this.pickPlace(e); this.ui.go({ at: x.at, zoom: x.zoom, fly: true, tilt: 0, turn: 0, pad: this.room() });
  }

  // ---- LynkAssist on the map: it answers from the map and says how it knows; it never moves, stops or follows anyone
  private assistHtml(c: End | null): string {
    const Q = ["far", "change", "leave"] as const, mine = this.from.name, ready = c && this.land.country(c.at) ? `<div class="mp-row">${Q.map((q) => this.btn(`ask:${q}`, this.T(`mp_q_${q}`, { place: mine }), { on: this.answer?.q === q })).join("")}</div>` : "";
    return `<details id="mpAsk"${this.answer ? " open" : ""}><summary>${this.X(c ? "mp_ask" : "mp_ask_map")}</summary>${ready}${this.field("ask", this.T("mp_ask_yours"), this.T("mp_ask_hint"))}<div class="mp-row">${this.btn("asked", this.T("mp_ask_go"), { main: true })}</div>${this.answer ? `<div class="mp-said" role="status">${this.answer.text.split("\n").map((x) => `<p>${this.h.esc(x)}</p>`).join("")}${this.answer.q === "none" ? "" : `<small>${this.X("mp_ask_how")}</small>`}</div>` : ""}</details>`;
  }
  private wayTo(a: End, c: End, mode: MpMode): MpRoute | null { const R = this.land.inCity(a.at) && this.land.inCity(c.at) ? this.land.city() : this.land.wide(), x = mlNear(R, a.at), y = mlNear(R, c.at, R.part.get(x.node) ?? null), r = x.m < 60_000 && y.m < 60_000 && x.node !== y.node ? R.net.route({ from: x.node, to: y.node, mode, at: this.h.now(), news: this.live.news() }) : null; return r?.ok ? r : null; }
  private noWay(a: End, c: End): string { return this.T("mp_ans_none", { km: this.km(locDistanceM(a.at, c.at)) }); }
  private changes(a: End, c: End): string { const d = mpBorder(this.here(a.at), this.here(c.at)), says = d ? [d.to && d.from !== d.to ? this.T("mp_now_in", { country: this.land_name(d.to) }) : "", d.side ? this.T(d.side === "left" ? "mp_keep_left" : "mp_keep_right") : "", d.clock_min ? this.T("mp_clock", { n: `${d.clock_min > 0 ? "+" : "−"}${this.apart(d.clock_min)}` }) : "", d.money ? this.T("mp_pay", { money: this.cash(d.money) }) : ""].filter(Boolean) : [], plug = mcPlugs(this.land.country(a.at), this.land.country(c.at)); if (plug) says.push(this.T("mp_c_plug", { types: this.list(plug.plugs), power: this.power(plug) })); return says.join(" "); }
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
  private toAnswer(part = "#mpAsk"): void { (document.activeElement as HTMLElement | null)?.blur(); this.el.querySelector(`${part} .mp-said`)?.scrollIntoView({ block: "nearest" }); }
  /** A typed question (catalog/assist.v1.json map_ask): answered from the map on the device, with the places it used named first. */
  private asked(text: string): void {
    this.answer = null; if (!text.trim()) return; const { r, ends } = this.read(text), sold = ends.length < 2 ? mbAsked(text, this.h.shops?.() ?? this.sampleShops(), ends[0]?.at ?? this.middle(), { at: this.h.now(), offset: (p) => mpOffsetMin(this.land.zones(p, this.h.now())[0]!, this.h.now()) }).slice(0, 3) : [];
    if (sold.length) { this.answer = { q: "typed", text: sold.map((x) => `${x.shop.name}: ${this.shopLine(x)}`).join("\n") }; this.panel(); this.toAnswer(); this.around(sold.map((x) => x.shop.at)); return; }
    const c = ends.length > 1 ? ends[1]! : ends[0] ?? this.chosen, a = ends.length > 1 ? ends[0]! : this.from; if (!c || (c.at[0] === a.at[0] && c.at[1] === a.at[1])) { this.answer = { q: "none", text: this.T("mp_ask_none") }; this.panel(); this.toAnswer(); return; }
    const mode = (r.mode ?? "car") as MpMode, w = this.wayTo(a, c, mode), old = ends.map((e) => (e.by ? `${e.name}: ${this.T("mp_once", { name: e.by })}` : "")).filter(Boolean);
    const says = [`${a.name} → ${c.name || mpDecimal(c.at, 4)}`, w ? this.T("mp_ask_by", { mode: this.T(`mp_m_${mode}`), km: this.km(w.m), time: this.long(w.s) }) : this.noWay(a, c), ...(w && r.clock_min !== null ? [this.leaveAt(a, c, w.s, r.clock_min)] : []), this.changes(a, c), ...old].filter(Boolean);
    this.answer = { q: "typed", text: says.join("\n") }; this.panel(); this.toAnswer(); this.around([a.at, c.at]);
  }

  // ---- finding a way
  private roads(): MlRoads { return [this.from, ...this.stops, this.to].every((x) => this.land.inCity(x.at)) ? this.land.city() : this.land.wide(); }
  private route(fit: boolean): void {
    this.ways = []; this.pick = 0; this.why = ""; const R = this.roads(), now = this.leaves(), planned = this.later !== null, a = mlNear(R, this.from.at), b0 = mlNear(R, this.to.at), b = R.far && R.part.get(b0.node) !== R.part.get(a.node) ? mlNear(R, this.to.at, R.part.get(a.node)!) : b0; if (R.far && !this.wide_open) this.widen(); if (!R.far && !this.city_open) this.streets();
    const via = this.stops.map((x) => mlNear(R, x.at, R.far ? R.part.get(a.node)! : null)); if (a.m > 60_000 || b.m > 60_000 || b.node < 0 || via.some((x) => x.m > 60_000 || x.node < 0)) this.why = "mp_no_road"; else if (a.node === b.node && !via.length) this.why = "mp_choose";
    else for (const choice of (this.mode === "walk" || this.mode === "wheelchair" ? ["shortest"] : [...new Set([this.prefer, "fastest", "shortest", "avoid_big_roads"])]) as MpChoice[]) { const ask: MpAsk = { from: a.node, to: b.node, mode: this.mode, choice, at: now, news: planned ? this.live.news().filter((n) => n.t + MAP_REG.reports.kinds[n.kind].live_s > now) : this.live.news(), shut: this.days.shut, vehicle: this.vehicle, ...(this.sure_only ? { checked_only: true } : {}), ...(this.no_ferry ? { no_ferry: true } : {}), ...(!planned && (this.jams || this.h.traffic) ? { flow: this.flow().ask(this.mode, now) } : {}) }, t = via.length ? R.net.through(ask, via.map((x) => x.node)) : null, r = t ? (t.ok ? t.r : t) : R.net.route(ask), gap = Math.max(a.m, b.m); if (r.ok && !this.ways.some((w) => Math.abs(w.r.m - r.m) < Math.max(20, r.m * 0.004))) { const parts = t?.ok ? t.parts.map((p) => this.dress(p.r, p.ask, R, choice, 0)) : null, w = this.dress(r, ask, R, choice, gap); if (parts) { let leg = 0; w.parts = parts; w.steps = parts.flatMap((p, i) => { const s = p.steps.map((x) => ({ ...x, leg: x.leg + leg, ...(x.do === "arrive" && i < parts.length - 1 ? { name: `${this.num(i + 1)}. ${this.stops[i]!.name}`, at: "stop" } : {}) })); leg += p.r.legs.length; return s; }); } this.ways.push(w); } }
    if (!this.ways.length && !this.why) this.why = this.mode === "car" ? "mp_no_road" : "mp_no_mode"; if (this.tab === "route") this.panel(!fit ? false : true); if (fit) this.frameWay(); this.ui.paint();
  }
  private around(pts: readonly LocPlace[]): void { this.ui.fit(pts, this.large ? { top: 40, bottom: 40, left: this.rtl ? 70 : 430, right: this.rtl ? 430 : 70 } : { top: this.trip ? Math.max(this.under(), this.q(".mp-says").offsetTop + this.q(".mp-says").offsetHeight) + 78 : 180, bottom: this.trip ? this.q(".mp-panel").offsetHeight + 40 : Math.min(this.el.clientHeight * 0.52, 420) + 10, left: 24, right: this.rtl ? 24 : 116, ...(this.rtl ? { left: 116 } : {}) }); }
  private frameWay(): void { const w = this.ways[this.pick]; if (w) this.around(w.line); }
  // ---- stops on the way, what stands along it, and the parked car
  private stops: End[] = []; private no_ferry = false; private beside: { on: string; list: { name: string; at: LocPlace; more_s: number; says: string }[] } = { on: "", list: [] }; private sp_said = "";
  private stopAt(e: End): void { this.sp_said = ""; if (this.stops.length >= MAP_REG.journey.stops_most) this.sp_said = this.T("mp_sp_full", { n: this.num(MAP_REG.journey.stops_most) }); else if (![this.from, ...this.stops, this.to].some((x) => locDistanceM(x.at, e.at) < 40)) this.stops.push(e); else this.sp_said = this.T("mp_k_there"); }
  private known(): End[] { return [...INNER, ...["Kigali", "Kampala", "Douala"].flatMap((n) => { const t = this.land.towns.find((x) => x.name === n); return t ? [{ name: t.name, at: t.at }] : []; })]; }
  private stopsHtml(): string {
    const S = this.stops, arrow = (i: number): string => `<button type="button" data-act="map:stop-up:${i}" aria-label="${this.X("mp_sp_up", { place: S[i]!.name })}">↑</button>`, free = this.known().filter((x) => ![this.from, ...S, this.to].some((y) => locDistanceM(x.at, y.at) < 40));
    return `<div id="mpStops">${S.map((x, i) => `<div class="mp-line"><span><b>${this.h.esc(`${this.num(i + 1)}. ${x.name}`)}</b></span><span class="mp-acts">${i ? arrow(i) : ""}${this.btn(`stop-off:${i}`, this.T("mp_k_remove"))}</span></div>`).join("")}${this.sp_said ? `<p role="status" class="mp-said">${this.h.esc(this.sp_said)}</p>` : ""}${S.length < MAP_REG.journey.stops_most ? this.select("stop", this.T("mp_sp_add"), [["", "…"], ...free.map((x): [string, string] => [x.name, x.name]), ["*", this.T("mp_other")]], "") : ""}<div class="mp-row">${this.btn("swap", this.T("mp_sp_swap"))}${S.length > 1 ? this.btn("stop-best", this.T("mp_sp_best"), { main: true }) : ""}</div></div>`;
  }
  /** The quickest order, worked out here; it says what it saves, or that the order was already the best. */
  private bestOrder(): void {
    const R = this.roads(), at = [this.from, ...this.stops, this.to].map((x) => mlNear(R, x.at).node), ask = (a: number, b: number): MpAsk => ({ from: a, to: b, mode: this.mode, choice: this.mode === "walk" || this.mode === "wheelchair" ? "shortest" : this.prefer, at: this.leaves(), news: this.live.news(), shut: this.days.shut, vehicle: this.vehicle, ...(this.no_ferry ? { no_ferry: true } : {}), ...(this.sure_only ? { checked_only: true } : {}) });
    const s = at.map((a, i) => at.map((b, j) => { if (i === j || j === 0 || i === at.length - 1) return null; if (a === b) return 0; const r = R.net.route(ask(a, b)); return r.ok ? r.s : null; })), best = mstOrder(s), now = [0, ...this.stops.map((_, i) => i + 1), at.length - 1].reduce<number | null>((x, k, i, l) => { const y = i ? s[l[i - 1]!]![k] : 0; return x === null || y === null || y === undefined ? null : x + y; }, 0);
    if (!best) { this.sp_said = this.T("mp_no_road"); return; } const less = now === null ? 0 : now - best.s; this.stops = best.order.map((i) => this.stops[i - 1]!); this.sp_said = less >= 60 ? this.dot(this.T("mp_sp_less", { time: this.long(less) })) : this.T("mp_sp_same");
  }
  /** Places beside the way that is still ahead, each with how much longer the trip becomes. */
  private findBeside(kind: string): void {
    const T = this.trip, w = T?.way ?? this.ways[this.pick]; this.beside = { on: kind, list: [] }; if (!w) return; this.nearHtml(); const line = T ? [T.at, ...w.line.slice(this.gone(w.line, T.m).length)] : w.line, now = this.h.now(), off = (p: LocPlace): number => mpOffsetMin(this.land.zones(p, now)[0]!, now), text = kind === "shop" ? (this.typed["along"] ?? "").trim() : "";
    const all = kind === "shop" ? [...new Map(mstPoints(line, MAP_REG.journey.along_every_m).flatMap((p) => mbFind(this.h.shops?.() ?? this.sampleShops(), p, { ...(text ? { text } : {}), at: now, offset: off })).map((x) => [x.shop.id, { name: x.shop.name, at: x.shop.at, says: x.now.open === null ? this.T("mp_h_unknown") : this.T(x.now.open ? "mp_v_open" : "mp_v_closed") }])).values()] : this.near!.places.filter((p) => p.kind === kind).map((p) => { const o = this.near!.help(kind as "clinic", p.at, off(p.at)).find((x) => x.place.id === p.id)?.open ?? null; return { name: `${this.T(`mp_h_${kind}`)} · ${p.name}`, at: p.at, says: this.T(o === null ? "mp_h_unknown" : o ? "mp_v_open" : "mp_v_closed") }; });
    const R = w.far ? this.land.wide() : this.land.city(), a = T ? mlNear(R, T.at).node : w.ask.from, b = (T ? w.ask.to : (w.parts?.[0]?.ask.to ?? w.ask.to)), plain = a === b ? null : R.net.route({ ...w.ask, from: a, to: b });
    this.beside.list = mstBeside(line, all).flatMap((x) => { const n = mlNear(R, x.at).node, r = n === a || n === b ? null : R.net.through({ ...w.ask, from: a, to: b }, [n]); return plain?.ok && (r === null || r.ok) ? [{ name: x.name, at: x.at, says: x.says, more_s: r ? Math.max(0, r.r.s - plain.s) : 0 }] : []; }).sort((x, y) => x.more_s - y.more_s);
  }
  private besideHtml(): string {
    const B = this.beside; return `<details id="mpAlong"${B.on ? " open" : ""}><summary>${this.X("mp_al_h")}</summary><div class="mp-row">${(["fuel", "clinic", "pharmacy"] as const).map((k) => this.btn(`along:${k}`, this.T(`mp_h_${k}`), { on: B.on === k })).join("")}</div>${this.field("along", this.T("mp_bz_what"), this.T("mp_bz_hint"))}<div class="mp-row">${this.btn("along:shop", this.T("mp_find"), { main: true })}</div>${B.on && !B.list.length ? `<p role="status" class="mp-sub">${this.X("mp_bz_none")}</p>` : ""}${B.list.map((x, i) => `<div class="mp-line"><span><b>${this.h.esc(x.name)}</b><small>${this.h.esc(`${x.says} · ${x.more_s < 60 ? this.T("mp_al_same") : this.dot(this.T("mp_al_more", { time: this.long(x.more_s) }))}`)}</small></span>${this.btn(`along-add:${i}`, this.T("mp_sp_add"))}</div>`).join("")}</details>`;
  }
  /** A stop taken up while travelling comes first; the way goes on from where the person is. */
  private through(e: End): void {
    this.beside = { on: "", list: [] }; const T = this.trip; if (!T) { this.stopAt(e); this.route(true); return; } const at = T.real && this.whereI.fix ? this.myPlace() : { name: this.T("mp_point"), at: T.at }, full = this.stops.length >= MAP_REG.journey.stops_most; if (full) { this.tell(this.T("mp_sp_full", { n: this.num(MAP_REG.journey.stops_most) })); return; }
    this.stops.unshift(e); this.onward(at);
  }
  private onward(from: End): void { const real = this.trip!.real; this.end(); this.from = from; this.from_me = real; this.go("route"); this.route(false); if (this.ways.length) this.begin(); else this.panel(true); }
  private carHtml(): string { const p = this.mx.parked; return p ? `<div id="mpCar"><h2>${this.X("mp_v_title")}</h2><div class="mp-line"><span><b>${this.h.esc(p.note || (this.land.town(p.at, 60_000)?.name ?? mpDecimal(p.at, 4)))}</b><small>${this.X("mp_pk_ago", { time: this.long(Math.max(60, this.h.now() - p.t)) })}</small></span></div><div class="mp-row">${this.btn("car-back", this.T("mp_pk_back"), { main: true })}${this.btn("car-off", this.T("mp_k_remove"))}</div></div>` : ""; }
  // ---- reports from behind the wheel, and "is it still there?"
  private telling = false; private readonly drive = { ask: null as MpReport | null, until: 0, by: new MstDrive() };
  private driveHtml(): string {
    const A = this.drive.ask, T = this.trip!; return `${A ? `<div class="mp-said" id="mpStill" role="status"><b>${this.X("mp_dr_still", { what: this.T(`mp_r_${A.kind}`) })}</b><div class="mp-row">${this.btn("still:1", this.T("mp_dr_yes"), { main: true })}${this.btn("still:0", this.T("mp_dr_gone"))}</div></div>` : ""}<div class="mp-row">${this.btn("tell", this.T("mp_report"), { on: this.telling })}</div>${this.telling ? `<div class="mp-row" id="mpTell">${ROAD.map((k) => this.btn(`tell-${k}`, this.T(`mp_r_${k}`))).join("")}</div>` : ""}${this.stops.length ? `<p class="mp-sub">${this.X("mp_sp_next", { place: this.stops[0]!.name, n: this.num(this.stops.length) })}</p>` : ""}${T.shown ? "" : this.besideHtml()}`;
  }
  private passing(T: Trip): void {
    const D = this.drive, foot = T.way.ask.mode === "walk" || T.way.ask.mode === "wheelchair"; if (D.ask && performance.now() > D.until) { D.ask = null; this.panel(); } if (D.ask || foot || T.shown || T.dark || T.off) return;
    const x = D.by.passed(T.g.route.legs, T.m, this.live.news()); if (x) { D.ask = x; D.until = performance.now() + MAP_REG.journey.ask_s * 1000; this.panel(); }
  }
  private driveAct(k: string, v: string): void {
    const T = this.trip!, D = this.drive;
    if (k === "tell") { this.telling = !this.telling; this.panel(); return; }
    if (k === "still") { const A = D.ask; D.ask = null; if (A) { this.live.report({ road: A.road, kind: A.kind, by: "me", ...(v === "0" ? { gone: true } : {}) }); this.tell(this.T("mp_dr_thanks")); } this.panel(); return; }
    const kind = k.slice(5) as MpReportKind, road = MstDrive.road(T.g.route.legs, T.m); this.telling = false; if (!road || !ROAD.includes(kind)) return;
    this.live.report({ road, kind, by: "me" }); D.by.mine(road, kind); const name = (T.way.far ? this.land.wide() : this.land.city()).net.roads.get(road)?.name ?? ""; this.tell(`${this.T(`mp_r_${kind}`)}${name ? ` · ${name}` : ""}. ${this.T("mp_dr_thanks")}`); this.panel();
  }
  private dress(r: MpRoute, ask: MpAsk, R: MlRoads, why: MpChoice, gap: number): Way { const line: LocPlace[] = []; for (const l of r.legs) { const p = R.net.line(l); line.push(...(line.length ? p.slice(1) : p)); } const w: Way = { r, ask, steps: R.net.steps(r, ask.mode), line, far: R.far, why, gap_m: R.far ? gap : 0, borders: [] }; if (R.far) this.borders(w, R); return w; }
  /** What changes at every border on the way, worked out by the engine and said once. */
  private borders(w: Way, R: MlRoads): void {
    let m = 0, s = 0, was: MpHere | null = null; for (const l of w.r.legs) { const pts = R.net.line(l); for (const [i, p] of pts.entries()) { if (i && i % 3) continue; const cc = this.land.country(p); if (!cc || cc === was?.country) continue; const h = this.here(p, this.h.now() + Math.round(s)), d = was ? mpBorder(was, h) : null; if (d) { const at = Math.round(m + (l.m * i) / Math.max(1, pts.length - 1)); w.borders.push({ at, cc, way: `${was!.country ?? ""}>${cc}`, says: [this.T("mp_now_in", { country: this.land_name(cc) }), d.side ? this.T(d.side === "left" ? "mp_keep_left" : "mp_keep_right") : "", d.clock_min ? this.T("mp_clock", { n: `${d.clock_min > 0 ? "+" : "−"}${this.apart(d.clock_min)}` }) : "", d.money ? this.T("mp_pay", { money: this.cash(d.money) }) : ""].filter(Boolean).join(" ") }); } was = h; } m += l.m; s += l.ms / 1000; }
    for (let i = 0; i + 1 < w.borders.length; i++) if (w.borders[i + 1]!.at - w.borders[i]!.at < 4_000) { w.borders.splice(i, 2); i = -1; }      // a road that runs along the line is not a crossing
  }
  private step(s: MpStep): string { const k = s.do === "start" ? "head" : ["left", "right", "slight_left", "slight_right", "sharp_left", "sharp_right", "turn_round", "roundabout", "ferry", "arrive"].includes(s.do) ? s.do : "go_on", x = this.T(`mp_d_${k}`, { way: s.toward ? this.T(`mp_c_${s.toward}`) : "", n: this.num(s.exit ?? 1) }); return s.do === "arrive" && s.at === "stop" ? this.T("mp_sp_at", { place: s.name ?? "" }) : s.name && k !== "arrive" ? `${x}: ${s.name}` : x; }
  private routeHtml(): string {
    const mine = this.from_me ? MV_ME : "", known = this.known(), list = (v: End): [string, string][] => { const l = known.map((x): [string, string] => [x.name, x.name]); if (!known.some((x) => x.name === v.name) && !(v === this.from && mine)) l.unshift([v.name, v.name]); if (v === this.from) l.unshift([MV_ME, this.T("mp_me")]); return [...l, ["*", this.T("mp_other")]]; }, w = this.ways[this.pick];
    return `<div class="mp-two">${this.select("from", this.T("mp_from"), list(this.from), mine || this.from.name)}${this.select("to", this.T("mp_to"), list(this.to), this.to.name)}</div>${this.stopsHtml()}<div class="mp-row">${MODES.map((m) => this.btn(`mode:${m}`, this.T(`mp_m_${m}`), { on: m === this.mode })).join("")}</div>${this.mode === "walk" || this.mode === "wheelchair" ? "" : this.select("prefer", this.T("mp_pf"), PREFER.map((k): [string, string] => [k, this.T(`mp_w_${k}`)]), this.prefer) + (["cheapest", "safest_at_night", "paved_only"].includes(this.prefer) ? `<p class="mp-sub">${this.X("mp_pf_note")}</p>` : "")}<div class="mp-row mp-sure">${this.btn("sure", this.T("mp_sure"), { on: this.sure_only })}${this.btn("ferry", this.T("mp_no_ferry"), { on: this.no_ferry })}</div>${this.vehicleHtml()}${this.ways.map((x, i) => `<button type="button" class="mp-opt" data-act="map:way:${i}" aria-pressed="${i === this.pick}"><span>${this.X(`mp_w_${x.why}`)}<small>${this.h.esc(`${this.km(x.r.m)} · ${this.T("mp_changes", { n: this.num(Math.max(0, x.steps.length - 2)) })}${(x.r.traffic_s ?? 0) > 59 ? ` · ${this.T("mp_tr")}: +${this.long(x.r.traffic_s!)}` : ""}${x.r.unsure_m ? ` · ${this.T("mp_sure_m", { km: this.km(x.r.unsure_m) })}` : ""}`)}</small></span><b class="mp-big">${this.h.esc(this.long(x.r.s))}</b></button>`).join("")}${w ? this.wayHtml(w) : `<p role="status">${this.X(this.why || "mp_choose")}</p>`}`;
  }
  // ---- the vehicle: a truck's size, an electric car's battery. Nothing is assumed: an empty box checks nothing
  private vehicle: MpVehicle = {}; private electric = false;
  private vehicleHtml(): string {
    if (this.mode === "truck") return `<details id="mpVehicle"${this.vehicle.h_cm || this.vehicle.kg || this.vehicle.fuel_minor_l ? " open" : ""}><summary>${this.X("mp_v_title")}</summary>${this.field("veh-h", this.T("mp_v_h"), this.num(4.2))}${this.field("veh-t", this.T("mp_v_t"), this.num(40))}${this.fuelFields()}${this.shareFields()}<div class="mp-row">${this.btn("vehicle", this.T("mp_v_go"), { main: true })}</div>${this.costHtml()}${this.wholeHtml()}<p class="mp-sub">${this.X("mp_v_none")}</p></details>`;
    if (this.mode !== "car" && this.mode !== "motorbike" && this.mode !== "bus") return ""; const go = `<div class="mp-row">${this.btn("vehicle", this.T("mp_v_go"), { main: true })}</div>`;
    return `<details id="mpVehicle"${this.electric || this.vehicle.fuel_minor_l ? " open" : ""}><summary>${this.X("mp_v_title")}</summary>${this.mode === "bus" ? "" : `<div class="mp-row">${this.btn("electric", this.T("mp_v_ev"), { on: this.electric })}</div>`}${this.electric ? `${this.field("veh-batt", this.T("mp_v_batt"), this.num(50))}${this.field("veh-range", this.T("mp_v_range"), this.num(300))}${this.shareFields()}${go}${this.batteryHtml()}` : `${this.fuelFields()}${this.shareFields()}${go}${this.costHtml()}`}${this.wholeHtml()}</details>`;
  }
  /** Fuel is worked out only from the price the person types; the use is LynkMap's planning figure until they type their own. */
  private fuelFields(): string { const cc = this.land.country(this.from.at), money = (cc && this.h.facts(cc)?.currency) || ""; return money ? `${this.field("veh-price", this.T("mp_v_price", { currency: money }), this.num(150))}${this.field("veh-use", this.T("mp_v_use"), this.num(((MAP_REG.use_per_km as Record<string, { fuel_ml: number }>)[this.mode]?.fuel_ml ?? 80) / 10))}${this.select("veh-fuel", this.T("mp_h_fuel"), Object.keys(MAP_REG.exhaust.g_per_l).map((k): [string, string] => [k, this.T(`mp_co_${k}`)]), this.burns())}` : ""; }
  private burns(): string { return this.typed["veh-fuel"] ?? (MAP_REG.exhaust.usual as Record<string, string>)[this.mode] ?? "petrol"; }
  private exhaust(ml: number): string { const g = mpExhaust(ml, this.burns()); return g === null ? "" : `<small>${this.h.esc(this.dot(this.T("mp_co_trip", { n: g < 1000 ? this.num(g, { style: "unit", unit: "gram", unitDisplay: "short" }) : this.num(g / 1000, { style: "unit", unit: "kilogram", unitDisplay: "short", maximumFractionDigits: 1 }) })))}</small>`; }
  /** The whole cost of a trip (MAP 47): fuel, and the tolls, parking and fares the person knows and types; nothing unknown is counted in. */
  private typed_extra = { minor: 0, currency: "" }; private sharing = 1;
  private get extra(): number { return this.typed_extra.currency === this.spent() ? this.typed_extra.minor : 0; }      // money typed for another country is never taken for this one
  private spent(): string { const cc = this.land.country(this.from.at); return (cc && this.h.facts(cc)?.currency) || ""; }
  private shareFields(): string { const c = this.spent(); return c ? `${this.field("veh-other", this.T("mp_v_other", { currency: c }), this.num(500))}${this.field("veh-people", this.T("mp_v_people"), this.num(4))}` : ""; }
  private wholeHtml(): string { const c = this.spent(), w = this.ways[this.pick]?.r, fuel = !this.electric && w?.cost && w.cost.currency === c ? w.cost.minor : 0, all = fuel + this.extra; if (!all || (!this.extra && this.sharing < 2)) return ""; return `<p role="status" class="mp-said"><b>${this.X("mp_v_all", { cost: this.amount(all, c) })}</b>${this.sharing > 1 ? ` ${this.X("mp_v_each", { cost: this.amount(Math.ceil(all / this.sharing), c) })}` : ""}${((m) => (m ? `<small>${this.h.esc(m.text)} ${this.h.esc(m.rate)}</small>` : ""))(this.mine(all, c))}</p>`; }
  private costHtml(): string { const w = this.ways[this.pick]?.r; return w?.cost && w.fuel_ml !== null ? `<p role="status" class="mp-said">${this.X("mp_v_cost", { fuel: this.num(w.fuel_ml / 1000, { style: "unit", unit: "liter", unitDisplay: "short", maximumFractionDigits: 1 }), cost: this.amount(w.cost.minor, w.cost.currency) })}${((m) => (m ? ` ${this.h.esc(m.text)}<small>${this.h.esc(m.rate)}</small>` : ""))(this.mine(w.cost.minor, w.cost.currency))}${this.exhaust(w.fuel_ml)}${this.extra ? "" : `<small>${this.X("mp_v_toll")}</small>`}</p>` : ""; }
  private money(): string { return this.h.facts(this.h.home().country)?.currency ?? ""; }
  /** An amount of another country in the person's own money too, only with a rate of today; the real price never changes. */
  private mine(minor: number, currency: string): { text: string; rate: string } | null {
    const to = this.money(), r = to && currency && to !== currency ? this.h.rate(currency, to) : null, m = r ? mpMoney(minor, currency, to, mpMinorRate(r, currency, to), this.h.now()).mine : null;
    return m ? { text: this.T("mp_x_about", { price: this.amount(m.minor, m.currency) }), rate: this.T("mp_x_rate", { date: new Intl.DateTimeFormat(this.h.locale(), { dateStyle: "medium", timeStyle: "short", timeZone: this.h.home().zone }).format(new Date(m.t * 1000)), source: m.source }) } : null;
  }
  /** " About RWF 11,240. (Rate of …)": for a line of text. */
  private also(minor: number, currency: string): string { const m = this.mine(minor, currency); return m ? ` ${m.text} (${m.rate})` : ""; }
  private moneyHtml(p: LocPlace): string {
    const cc = this.land.country(p), there = (cc && this.h.facts(cc)?.currency) || "", to = this.money(); if (!there || !to || there === to) return ""; const minor = mtAmount(mqDigits(this.typed["money"] ?? ""), there), m = minor === null ? null : this.mine(minor, there), some = !!(this.typed["money"] ?? "").trim();
    if (!this.mine(10 ** 6, there)) return `<details id="mpCash"><summary>${this.X("mp_x_title")}</summary><p>${this.X("mp_x_none", { a: there, b: to })}</p></details>`;
    return `<details id="mpCash"${some ? " open" : ""}><summary>${this.X("mp_x_title")}</summary>${this.field("money", `${this.T("mp_x_amount")}: ${this.cash(there)}`, this.num(1000))}<div class="mp-row">${this.btn("money", this.T("mp_x_go"), { main: true })}</div>${m ? `<p role="status" class="mp-said">${this.h.esc(this.amount(minor!, there))}: ${this.h.esc(m.text)}<small>${this.h.esc(m.rate)}</small></p>` : some && this.worked ? `<p role="status" class="mp-said">${this.X("mp_x_bad")}</p>` : ""}</details>`;
  }
  private worked = false;
  private amount(minor: number, currency: string): string { const f = new Intl.NumberFormat(this.h.locale(), { style: "currency", currency }); return f.format(minor / 10 ** (f.resolvedOptions().maximumFractionDigits ?? 2)); }
  private typedNum(id: string): number | null { const x = mqDigits((this.typed[id] ?? "").normalize("NFKC")).trim().replace("٫", ".").replace(",", "."); return /^\d{1,5}(\.\d{1,2})?$/.test(x) ? Number(x) : null; }
  /** 180 watt hours a kilometre stands for any car here: only the part of the battery is said, which does not depend on it. */
  private batteryHtml(): string {
    const w = this.ways[this.pick], now = this.typedNum("veh-batt"), km = this.typedNum("veh-range"); if (!w || now === null || !km || now > 100) return ""; const wh = Math.round(km * 180), used = Math.round(w.r.m * 0.18), left = Math.round((wh * now) / 100) - used, got = w.parts ? (left * 100 >= wh * MAP_REG.charge.reserve_percent ? { ok: true as const, left_wh: left } : { ok: false as const }) : (w.far ? this.land.wide() : this.land.city()).net.electric({ ...w.ask, vehicle: { wh_km: 180 } }, { wh, now_wh: Math.round((wh * now) / 100) }, []);
    return `<p role="status" class="mp-said">${got.ok ? this.X("mp_v_ok", { n: this.num(Math.floor((got.left_wh / wh) * 100) / 100, { style: "percent" }) }) : this.X("mp_v_low")}</p>`;
  }
  /** To be there at a time, by the clock of the place itself: when to leave, waits on the way included. */
  /** A unit that ends with its own full stop (Min.) does not get a second one. */
  private dot(s: string): string { return s.replace(/\.\./g, "."); }
  private waitHtml(way: string): string { const u = this.times.wait(way, this.h.now()); return u ? `<small>${this.h.esc(this.dot(this.T("mp_w_wait", { time: this.long(u.s), n: this.num(u.vehicles) })))}${this.pretend ? ` ${this.X("mp_w_sample")}` : ""}</small>` : ""; }
  // ---- local life on the way: busy times somebody told and somebody else confirmed (maplocal.ts)
  /** Maps inside buildings (MAP 51). */
  readonly inside = new InsideView({ t: (k, v) => this.h.t(k, v), esc: (x) => this.h.esc(x), locale: () => this.h.locale(), km: (m) => this.km(m), long: (x) => this.long(x), typed: this.typed, list: (l) => this.list(l), btn: (a, x, o) => this.btn(a, x, o), field: (i, l, e) => this.field(i, l, e), select: (i, l, o, x) => this.select(i, l, o, x) });
  /** The building at this point that its organisation opened on the map. */
  private insideAt(p: LocPlace): string { const own = this.live.places.find((x) => x.public && x.at[0] === p[0] && x.at[1] === p[1]), shop = this.sampleShops().find((x) => x.at[0] === p[0] && x.at[1] === p[1]); if (shop && shop.id === MV_SHOPS[0]![0]) this.inside.sample(shop.id, this.h.t); const x = own ?? shop; return x ? this.inside.html(x.id, x.name) : ""; }
  /** A layout file chosen by the organisation. */
  layout(text: string): void { this.inside.file(text, this.typed["in-place"] ?? this.live.places[0]?.id ?? ""); this.panel(); }
  readonly busy = new LiveBusy(); private busy_new = "";
  private localClock(p: LocPlace, t: number): MjClock { const l = new Date((t + mpOffsetMin(this.land.zones(p, t)[0]!, t) * 60) * 1000); return { date: l.toISOString().slice(0, 10), weekday: l.getUTCDay() || 7, min: l.getUTCHours() * 60 + l.getUTCMinutes() }; }
  private meets(w: Way, leave: number): MjBusy[] { return this.busy.met(w.line, w.r.s, (s, p) => this.localClock(p, leave + s)); }
  private hm(min: number): string { return new Intl.DateTimeFormat(this.h.locale(), { timeZone: "UTC", hour: "2-digit", minute: "2-digit" }).format(new Date(min * 60_000)); }
  private busyText(b: MjBusy): string { const what = this.T(`mp_bu_${b.kind}`); return this.T(b.kind === "payday" ? "mp_bu_met_day" : "mp_bu_met", { name: b.name, what, a: this.hm(b.from), b: this.hm(b.to % 1440) }); }
  private busyHtml(w: Way): string {
    const list = this.meets(w, this.leaves()); if (!list.length) return ""; const key = mtWay(this.from.at, this.to.at, this.mode), more = [...new Set(list.map((b) => b.kind))].map((k) => this.busy.extra(key, k, w.r.s)).filter((x) => x !== null).sort((a, b) => b.s - a.s)[0];
    return `<div id="mpBusy"><h3>${this.X("mp_bu_on")}</h3><ul class="mp-plain" data-order="fixed" data-why="time_size">${list.map((b) => `<li>${this.h.esc(this.dot(this.busyText(b)))}</li>`).join("")}</ul><p class="mp-sub">${more ? this.h.esc(this.dot(this.T("mp_bu_extra", { time: this.long(Math.max(60, more.s)), n: this.num(more.trips) }))) : this.X("mp_bu_unknown")}</p></div>`;
  }
  private weekday(n: number): string { return new Intl.DateTimeFormat(this.h.locale(), { weekday: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2026, 0, 4 + n))); }
  /** On a place's card: somebody who knows it tells when it is busy here. */
  private busyForm(p: LocPlace): string {
    const kind = (this.typed["bu-kind"] ?? "school") as MjKind, week = kind === "school" || kind === "prayer", days: [string, string][] = week ? [["0", this.T("mp_bu_work")], ...[1, 2, 3, 4, 5, 6, 7].map((n): [string, string] => [String(n), this.weekday(n)])] : this.dayList(p, 13);
    return `<details id="mpBusyNew"${this.busy_new || this.typed["bu-kind"] ? " open" : ""}><summary>${this.X("mp_bu_h")}</summary>${this.busy.list.filter((b) => locDistanceM(b.at, p) < 60).map((b) => `<p>${this.h.esc(this.dot(this.busyText(b)))}${b.sure === null ? ` ${this.X("mp_bu_wait")}` : ""}</p><div class="mp-row">${b.sure === null ? this.btn(`busy2:${b.id}`, this.T("mp_second")) : ""}${this.btn(`busy0:${b.id}`, this.T("mp_k_remove"))}</div>`).join("")}${this.select("bu-kind", this.T("mp_bu_kind"), MAP_REG.busy.kinds.map((k): [string, string] => [k, this.T(`mp_bu_${k}`)]), kind)}${kind === "payday" ? this.select("bu-mday", this.T("mp_bu_mday"), Array.from({ length: 31 }, (_, i): [string, string] => [String(i + 1), this.num(i + 1)]), this.typed["bu-mday"] ?? "25") : `${this.select("bu-days", this.T("mp_bu_days"), days, this.typed["bu-days"] ?? days[0]![0])}${this.field("bu-from", this.T("mp_bu_from"), "07:00")}${this.field("bu-to", this.T("mp_bu_to"), "08:00")}`}<div class="mp-row">${this.btn("busy", this.T("mp_bu_add"), { main: true })}</div></details>`;
  }
  private busyAct(k: string, v: string, c: End): void {
    if (k === "busy2") { if (this.busy.confirm(v, `sample-${this.who++}`).ok) this.said = this.T("mp_k_did_add"); this.busy_new = ""; } else if (k === "busy0") { this.busy.drop(v); this.said = this.T("mp_k_did_remove"); }
    else {
      const kind = (this.typed["bu-kind"] ??= "school") as MjKind, at = (id: string): number => { const m = /^([01]?\d|2[0-4])[:.]([0-5]\d)$/.exec(mqDigits((this.typed[id] ?? "").normalize("NFKC")).trim()); return m ? Number(m[1]) * 60 + Number(m[2]) : -1; }, cc = this.land.country(c.at), off = (cc && mcFacts(cc)?.weekend) || [6, 7], d = this.typed["bu-days"] ?? "";
      const r = this.busy.tell({ kind, at: c.at, name: c.name || this.T("mp_point"), weekdays: Number(d) ? [Number(d)] : [1, 2, 3, 4, 5, 6, 7].filter((n) => !off.includes(n)), date: this.localClock(c.at, this.hourOf(c.at, Number(d || 0), 12)).date, month_day: Number(this.typed["bu-mday"] ?? 25), from: at("bu-from"), to: at("bu-to"), by: "me" });
      if (r.ok) { this.busy_new = r.id; for (const x of ["bu-from", "bu-to", "bu-mday"]) delete this.typed[x]; this.said = ""; } else this.said = this.T(r.why === "twice" ? "mp_k_there" : "mp_bu_bad");
    }
    this.panel(true);
  }
  private daylight(w: Way, end: LocPlace): string { const d = msDaylight(this.leaves(), w.r.s, (t) => mpSun(end, t)); return d ? ` ${this.X("mp_light", { a: this.clock(this.from.at, d.from), b: this.clock(this.from.at, d.to) })}` : ""; }
  private readonly times = new LiveTimes(); private market = false; private pretend = false;
  /** The minute of the day and the kind of day at a place, by its own clock and its own country's holidays. */
  private localDay(p: LocPlace, t: number): { min: number; day: MtDay } {
    const zone = this.land.zones(p, t)[0]!, off = mpOffsetMin(zone, t), l = new Date((t + off * 60) * 1000), cc = this.land.country(p), c = cc ? mcFacts(cc) : null, next = cc ? mcHoliday(cc, t, zone) : null;
    return { min: l.getUTCHours() * 60 + l.getUTCMinutes(), day: mtDay({ market: this.market || [p, this.to.at].some((x) => this.days.held(l.toISOString().slice(0, 10), x).length > 0), holiday: next?.days === 0, weekday: l.getUTCDay() || 7, weekend: c?.weekend ?? [6, 7] }) };
  }
  /** A finished trip teaches how long the way takes, only when the person keeps their history. */
  private taught(T: Trip): void {
    const cc = this.land.country(T.from); if (this.shares && cc && !T.reroutes && !T.fake) this.h.finished?.(cc, T.began.planned_s, Math.round(T.t - T.began.t));
    if (this.mx.history.on && !T.reroutes) this.times.finished({ way: T.began.way, min: T.began.min, day: T.began.day, took_s: Math.round(T.t - T.began.t), planned_s: T.began.planned_s }); if (this.mx.history.on && !T.reroutes && T.began.planned_s > 0) this.busy.finished(T.began.way, T.began.busy, Math.round(((T.t - T.began.t) * 10_000) / T.began.planned_s)); }
  /** The best time to leave today, from the person's own finished trips on this way. */
  private whenHtml(w: Way): string {
    const now = this.h.now(), key = mtWay(this.from.at, this.to.at, this.mode), d = this.localDay(this.from.at, now), b = this.times.best(key, d.day, d.min, w.r.s), n = this.times.count(key, d.day), said = (x: string): string => `<p role="status" class="mp-said">${this.h.esc(x)}</p>`;
    const now_says = b.now ? this.dot(this.T("mp_w_now", { time: this.long(b.now.s) })) : "", best = b.best ? this.dot(this.T("mp_w_best", { at: this.clock(this.from.at, now + b.best.in_min * 60), time: this.long(b.best.s) })) : b.now ? this.T("mp_w_same") : "";
    const known = now_says || best ? `${said([now_says, best].filter(Boolean).join(" "))}<p class="mp-sub">${this.X("mp_w_from", { n: this.num(b.best?.trips ?? b.now!.trips) })}${this.pretend ? ` ${this.X("mp_w_sample")}` : ""}</p>` : `<p class="mp-sub">${this.X("mp_w_few", { n: this.num(Math.min(n, MAP_REG.times.min_trips)), all: this.num(MAP_REG.times.min_trips) })}</p>`;
    return `<details id="mpWhen"${this.market || this.pretend ? " open" : ""}><summary>${this.X("mp_w_h")}</summary>${known}${this.dryHtml(w)}<div class="mp-row">${this.btn("market", this.T("mp_w_market"), { on: this.market })}${this.btn("x-keep", this.T("mp_y_on"), { on: this.mx.history.on })}</div></details>`;
  }
  /** The driest time to leave, from the forecast alone; without one it is said to be not known. */
  private dryHtml(w: Way): string {
    const now = this.h.now(), h0 = now - (now % 3600), f = this.pretend ? { source: this.T("mp_tr_sample"), made: h0, cells: [{ at: w.line[w.line.length >> 1]!, hours: Array.from({ length: 16 }, (_, i) => ({ t: h0 + i * 3600, um: i < 2 ? 2_000 : 0 })) }] } : this.h.rain?.(w.line) ?? null, d = mdDriest(f, w.line, w.r.s, now);
    if (!d) return `<p class="mp-sub">${this.X("mp_rn_unknown")}</p>`;
    const said = [d.now.wet_s ? this.T("mp_rn_now", { time: this.long(d.now.wet_s) }) : this.T("mp_rn_dry"), d.best ? this.T(d.best.rain.wet_s ? "mp_rn_best" : "mp_rn_best_dry", { at: this.clock(this.from.at, now + d.best.in_min * 60), time: this.long(d.best.rain.wet_s) }) : d.now.wet_s ? this.T("mp_rn_same") : ""].filter(Boolean).map((x) => this.dot(x)).join(" ");
    return `<p role="status" class="mp-said">${this.h.esc(said)}</p><p class="mp-sub">${this.X("mp_rn_from", { source: f!.source, time: this.clock(this.from.at, f!.made) })}</p>`;
  }
  // ---- the map on another day: what is planned for it, and a way that leaves then
  readonly days = new LiveDays(); private later: { day: number; hour: number } | null = null; private planned = "";
  /** The moment an hour of a day begins, by the clock where the way starts. day: 0 is today. */
  private hourOf(p: LocPlace, day: number, hour: number): number { const now = this.h.now(), z = this.land.zones(p, now)[0]!, off = (t: number): number => mpOffsetMin(z, t) * 60, local = Math.floor((now + off(now)) / 86_400) * 86_400 + day * 86_400 + hour * 3600; return local - off(local - off(now)); }
  /** When the way leaves: now, or the day and hour chosen; an hour already gone is now. */
  private leaves(): number { const now = this.h.now(); return this.later ? Math.max(now, this.hourOf(this.from.at, this.later.day, this.later.hour)) : now; }
  private dateOf(p: LocPlace, t: number): string { return new Intl.DateTimeFormat(this.h.locale(), { timeZone: this.land.zones(p, t)[0]!, weekday: "long", day: "numeric", month: "long" }).format(new Date(t * 1000)); }
  private dayList(p: LocPlace, n: number): [string, string][] { return Array.from({ length: n + 1 }, (_, i): [string, string] => [String(i), this.dateOf(p, this.hourOf(p, i, 12))]); }
  private dayHtml(): string {
    const L = this.later, at = this.from.at, on = L?.day ?? 0, a = this.hourOf(at, on, 0), b = this.hourOf(at, on + 1, 0), z = this.land.zones(at, a)[0]!, iso = new Intl.DateTimeFormat("en-CA", { timeZone: z, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date((a + 43_200) * 1000)), net = this.land.city().net;
    const shut = this.days.between(a, b).map((c) => `<li>${this.X("mp_dy_shut", { road: net.roads.get(c.road)?.name ?? "", from: this.dateOf(at, c.from), to: this.dateOf(at, c.to - 1) })} ${this.X(c.sure ? "mp_dy_round" : "mp_dy_wait")}</li>`), held = [...new Set([...this.days.held(iso, at), ...this.days.held(iso, this.to.at)])].map((m) => `<li>${this.X("mp_dy_market", { name: m.name })}</li>`), all = [...shut, ...held].join("");
    return `<details id="mpDay"${L ? " open" : ""}><summary>${this.X("mp_dy_h")}</summary><div class="mp-two">${this.select("day", this.T("mp_dy_day"), [["", this.T("mp_dy_now")], ...this.dayList(at, MAP_REG.days.ahead)], L ? String(L.day) : "")}${L ? this.select("hour", this.T("mp_dy_hour"), MAP_REG.days.hours.map((h): [string, string] => [String(h), this.clock_only(at, this.hourOf(at, L.day, h))]), String(L.hour)) : ""}</div>${all ? `<ul class="mp-plain" data-order="fixed" data-why="time_size">${all}</ul>` : `<p class="mp-sub">${this.X("mp_dy_none")}</p>`}</details>`;
  }
  private clock_only(p: LocPlace, t: number): string { return new Intl.DateTimeFormat(this.h.locale(), { timeZone: this.land.zones(p, t)[0]!, hour: "2-digit", minute: "2-digit" }).format(new Date(t * 1000)); }
  /** On a place's card: a road that will close, and a market day. */
  private comingHtml(p: LocPlace): string {
    const list = this.dayList(p, 13); return `<details id="mpPlan"${this.planned ? " open" : ""}><summary>${this.X("mp_dy_plan")}</summary><div class="mp-two">${this.select("first", this.T("mp_dy_first"), list, this.typed["first"] ?? "1")}${this.select("last", this.T("mp_dy_last"), list, this.typed["last"] ?? "1")}</div><div class="mp-row">${this.btn("closing", this.T("mp_dy_plan"), { main: true })}</div>${this.planned ? `<p role="status" class="mp-said">${this.X("mp_dy_wait")}</p><div class="mp-row">${this.btn("closing2", this.T("mp_second"))}</div>` : ""}</details>
<details id="mpMarket"><summary>${this.X("mp_dy_here")}</summary>${this.select("every", this.T("mp_dy_often"), Array.from({ length: MAP_REG.days.market_every[1] - MAP_REG.days.market_every[0] + 1 }, (_, i): [string, string] => { const n = MAP_REG.days.market_every[0] + i; return [String(n), this.T("mp_dy_every", { n: this.num(n) })]; }), this.typed["every"] ?? "7")}<div class="mp-row">${this.btn("marketday", this.T("mp_dy_here"), { main: true })}</div></details>`;
  }
  private dayAct(k: string, c: End): void {
    const now = this.h.now(); if (k === "closing") { const a = Number(this.typed["first"] ?? 1), b = Math.max(a, Number(this.typed["last"] ?? 1)), r = this.days.plan({ road: this.roadAt(c.at), from: this.hourOf(c.at, a, 0), to: this.hourOf(c.at, b + 1, 0), by: "me" }, now); if (r.ok) this.planned = r.id; else this.said = this.T("mp_dy_twice"); }
    else if (k === "closing2") { if (this.days.confirm(this.planned, `sample-${this.who++}`).ok) { this.planned = ""; this.said = this.T("mp_dy_round"); this.ways = []; } }
    else { const t = this.hourOf(c.at, 0, 12), z = this.land.zones(c.at, t)[0]!, since = new Intl.DateTimeFormat("en-CA", { timeZone: z, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(t * 1000)); if (this.days.market({ at: c.at, name: c.name, every: Number(this.typed["every"] ?? 7), since }).ok) this.said = `${this.T("mp_dy_market", { name: c.name })}. ${this.T("mp_dy_every", { n: this.num(Number(this.typed["every"] ?? 7)) })}.`; }
    this.panel(true);
  }
  private byHtml(w: Way): string { const m = /^([01]?\d|2[0-3])[:.]([0-5]\d)$/.exec(mqDigits(this.typed["by"] ?? "").trim()); return `<details id="mpBy"${m ? " open" : ""}><summary>${this.X("mp_by_go")}</summary>${this.field("by", this.T("mp_by"), "16:30")}<div class="mp-row">${this.btn("by", this.T("mp_by_go"))}</div>${m ? `<p role="status" class="mp-said">${this.h.esc(this.leaveAt(this.from, this.to, w.r.s, Number(m[1]) * 60 + Number(m[2])))}</p>` : ""}</details>`; }
  private wayHtml(w: Way): string {
    const end = w.line[w.line.length - 1]!, t = this.leaves() + w.r.s;
    return `<p class="mp-sub">${this.X("mp_leave", { time: this.both(end, t) })}${w.gap_m > 3_000 ? ` ${this.X("mp_last_km", { km: this.km(w.gap_m) })}` : ""}</p>${mpSun(end, t) > -6 ? "" : `<p class="mp-sub">${this.X("mp_dark")}${this.daylight(w, end)}</p>`}<div class="mp-row">${this.btn("nav", this.T("mp_start"), { main: true })}${this.btn("whole", this.T("mp_see_all"))}</div>${this.besideHtml()}${this.busyHtml(w)}${this.dayHtml()}${this.later === null && !w.parts ? this.whenHtml(w) : ""}${this.byHtml(w)}${this.arrivingHtml(w)}${w.borders.length ? `<h3>${this.X("mp_borders")}</h3><ol class="mp-steps" data-order="fixed" data-why="steps">${w.borders.map((b) => `<li><span>${this.h.esc(b.says)}${this.waitHtml(b.way)}</span><b>${this.h.esc(this.km(b.at))}</b></li>`).join("")}</ol><p class="mp-sub">${this.X("mp_border_note")}</p>` : ""}${this.stepsHtml(w)}<p class="mp-sub">${this.X(w.far ? "mp_note_far" : "mp_note_city")}</p>`;
  }

  // ---- arriving: each use of the map has its own details (catalog/map.v1.json arrivals)
  private arrival(w: Way, to = this.to, use = this.use): LiveArrival { const at = w.line[w.line.length - 1]!, t = this.leaves(), z = (s: number): number => mpOffsetMin(this.land.zones(at, t)[0]!, t + s), mine = this.live.places.find((p) => locDistanceM(p.at, to.at) < 60), a = new LiveArrival(use, { at, name: to.name, offset_min: z(Math.round(w.r.s)), known: mine?.landmark ? { landmark: mine.landmark } : {} }, mpOffsetMin(this.h.home().zone, t)); a.expect(mpArrive(t, w.r.s, [])); return a; }
  private list = (k: readonly string[]): string => new Intl.ListFormat(this.h.locale(), { type: "unit" }).format(k);
  private miss(v: { missing: string[] }): string { return this.list(v.missing.filter((x) => (MISS as readonly string[]).includes(x)).map((x) => this.T(`mp_p_${x}`))); }
  private told(a: LiveArrival): string { return this.list([...new Set(a.rule.tells.map((x) => x.who))].map((x) => this.T(`mp_o_${x}`))); }
  private arrivingHtml(w: Way): string {
    const a = this.arrival(w), v = a.view(this.leaves()), at = a.end.at; return `<details id="mpArrive"${this.use === "person" ? "" : " open"}><summary>${this.X("mp_arriving", { place: this.to.name })}</summary>${this.select("use", this.T("mp_for"), USES.map((u): [string, string] => [u, this.T(`mp_a_${u}`)]), this.use)}${this.rows([[this.T("mp_between"), `${this.clock(at, v.early!)} – ${this.clock(at, v.late!)}`], [this.T("mp_look_for"), v.shows["landmark"]], [this.T("mp_told"), this.told(a)], [this.T("mp_missing"), this.miss(v)]])}</details>`;
  }
  private gate(at: LocPlace): string { const p = this.live.places.find((x) => x.photo && locDistanceM(x.at, at) < 60); return p ? pictureHtml(p.photo!, this.T("mp_ph_of", { name: p.name }), "4 / 3") : ""; }
  private arrivedHtml(): string {
    const T = this.trip!, a = T.arr, v = a.view(Math.floor(T.t)), at = a.end.at, cc = this.land.country(at), code = a.rule.proof === "handover_code", next = this.stops[0]; if (next) return `<h2>${this.X("mp_arrived_at", { place: a.end.name })}</h2><p class="mp-sub">${this.X("mp_sp_next", { place: (this.stops[1] ?? this.to).name, n: this.num(this.stops.length - 1) })}</p>${this.gate(at)}<div class="mp-row">${this.btn("onward", this.T("mp_sp_go"), { main: true })}${this.btn("stop", this.T("mp_stop"))}</div>`; const drove = !["walk", "wheelchair", "bus"].includes(T.way.ask.mode); return `<h2>${this.X("mp_arrived_at", { place: a.end.name })}</h2>${this.said ? `<p role="status" class="mp-said">${this.h.esc(this.said)}</p>` : ""}${this.rows([[this.T("mp_time"), this.both(at, Math.floor(T.t))], [this.T("mp_country"), cc && this.land_name(cc)], [this.T("mp_look_for"), v.shows["landmark"]], [this.T("mp_told"), this.told(a)], [this.T("mp_missing"), this.miss(v)]])}${this.gate(at)}${v.stage === "done" ? "" : `${code ? this.field("code", this.T("mp_code"), "K7Q2") : ""}<div class="mp-row">${this.btn("finish", this.T(code ? "mp_hand" : "mp_done"), { main: true })}</div>`}${drove ? (this.mx.parked && locDistanceM(this.mx.parked.at, at) < 300 ? `<p role="status" class="mp-said">${this.X("mp_k_saved_area")}</p>` : `<details id="mpPark"><summary>${this.X("mp_pk_here")}</summary>${this.field("parked", this.T("mp_pk_note"), this.T("mp_pk_note_x"))}<div class="mp-row">${this.btn("car", this.T("mp_pk_here"), { main: true })}</div></details>`) : ""}<div class="mp-row">${this.btn("stop", this.T("mp_close"))}</div>`;
  }

  // ---- being guided. A position every second goes to the engine, which decides where the traveller is
  private begin(): void {
    if (this.from_me && !this.whereI.guides) { this.want = "nav"; this.loud = true; if (this.whereI.says === "off" || !this.whereI.near) void this.whereI.find(); else this.panel(true); return; }
    if (this.later !== null) { this.later = null; this.route(false); }      // starting now is starting now, whatever day was looked at
    const all = this.ways[this.pick], way = all?.parts?.[0] ?? all, to = this.stops[0] ?? this.to; if (!way) return; this.telling = false; this.drive.ask = null; this.drive.by = new MstDrive(); this.beside = { on: "", list: [] }; const R = way.far ? this.land.wide() : this.land.city(), t = this.h.now(); this.said = ""; this.warns = new LiveWarnings(); this.trip = { began: { t, way: mtWay(this.from.at, to.at, this.mode), ...this.localDay(this.from.at, t), busy: this.meets(way, t).map((b) => b.kind), planned_s: way.r.s - (way.r.traffic_s ?? 0) }, teach: new MtfTeacher(`t${Math.random().toString(36).slice(2)}`, this.mode, (...p) => { this.flow().pass(p[0], p[1], p[2], p[3], p[4], p[5]); this.h.passed?.(...p); }), way, g: new MpGuide(R.net, way.ask, way.r), m: 0, t, x: way.far ? 300 : 4, dark: false, fake: 0, off: null, now: null, turn: mpBearing(way.line[0]!, way.line[1]!), arr: this.arrival(way, to, this.stops.length ? "person" : this.use), stage: "", sec: t, at: way.line[0]!, shown: false, reroutes: 0, real: this.from_me, fixed: 0, from: way.line[0]!, been: [] }; this.zoomed = null; this.ui.back();
    this.puck = document.createElement("div"); this.puck.className = "mp-puck"; this.puck.innerHTML = `<svg viewBox="0 0 46 46" aria-hidden="true"><circle cx="23" cy="23" r="21"/><path d="M23 7l12 29-12-7-12 7z"/></svg>`; this.el.classList.add("driving"); this.q(".mp-turn").hidden = false; this.open(true); this.panel(true); this.hand();
  }
  private zoomed: number | null = null;
  private end(): void { this.trip = null; this.ui.back(); this.hand(); this.cut = false; this.said = ""; this.word = { text: "", until: 0 }; this.ui.mark("me", null); this.puck = null; this.el.classList.remove("driving"); this.q(".mp-turn").hidden = true; this.ui.go({ tilt: 0, turn: 0, pad: { top: 0, right: 0, bottom: 0, left: 0 } }); this.panel(true); this.moved(); }
  private guideHtml(): string { const T = this.trip!; return `<p><b class="mp-big" id="mpLeft"></b> <span id="mpArr"></span></p>${this.driveHtml()}<div id="mpNow"></div><div class="mp-row">${T.real ? "" : this.btn("faster", this.T("mp_faster", { n: this.num(T.x) }))}${this.btn("voice", this.T("mp_voice"), { on: this.h.voice.on() })}${this.h.voice.on() ? this.btn("less", this.T("mp_dr_less"), { on: this.aids.has("alerts") }) : ""}${this.btn("up", this.T("mp_dr_up"), { on: this.aids.has("up") })}${this.btn("cut", this.T("mp_cut"), { on: this.cut })}${this.btn("stop", this.T("mp_stop"), { main: true })}</div><details id="mpTurns"><summary>${this.X("mp_see_turns")}</summary>${this.stepsHtml(T.way)}</details>${T.real ? "" : `<details id="mpTry"><summary>${this.X("mp_try")}</summary><div class="mp-row">${this.btn("flood", this.T("mp_b_flood"))}${this.btn("pothole", this.T("mp_r_pothole"))}${this.btn("false", this.T("mp_g_false"))}${this.btn("dark", this.T("mp_b_sat"), { on: T.dark })}${this.btn("wrong", this.T("mp_b_wrong"))}</div></details>`}`; }
  private numbers(): void {
    const T = this.trip, a = this.el.querySelector("#mpLeft"); if (!T || !a) return; const n = T.now, left_m = n?.left_m ?? T.way.r.m, left_s = n?.left_s ?? T.way.r.s, end = T.way.line[T.way.line.length - 1]!, h = this.here(T.at, Math.floor(T.t)), mms = this.speed();
    a.textContent = left_m < 5 ? this.T("mp_d_arrive") : this.long(left_s); this.q("#mpArr").textContent = `${this.T("mp_left_m", { km: this.km(left_m) })} · ${this.T("mp_arrive", { time: this.both(end, Math.floor(T.t) + left_s) })}`;
    this.q("#mpNow").innerHTML = this.rows([[this.T("mp_speed"), `${this.pace(mms)}${n?.limit_kmh && T.way.ask.mode !== "walk" ? ` (${this.T("mp_limit", { n: this.pace(Math.round(n.limit_kmh / 0.0036)) })})` : ""}`], [this.T("mp_position"), flat(mpDecimal(T.at, 5))], [this.T("mp_heading"), `${this.num(((Math.round(T.turn) % 360) + 360) % 360)}°`], [this.T("mp_here"), T.way.far && (h.country ? `${this.land_name(h.country)}, ${this.clock(T.at, Math.floor(T.t))}` : this.T("mp_sea"))]]);
  }
  private speed(): number { const T = this.trip!; if (T.real) return this.whereI.fix?.speed_mms ?? 0; if (T.m >= T.g.route.m - 1) return 0; let m = 0; for (const l of T.g.route.legs) { m += l.m; if (T.m < m) return Math.round((l.m * 1e6) / Math.max(1, l.ms)); } return 0; }
  /** Only roads somebody has confirmed. */
  private sure_only = false;
  /** A person who shares their speed helps everyone behind them; off until they switch it on. */
  private shares = false;
  protected override jamMore(): string { return `<div class="mp-row">${this.btn("speed", this.T("mp_tr_share"), { on: this.shares })}</div><p class="mp-sub">${this.X("mp_tr_what")}</p>`; }
  private teach(T: Trip, t: number): void { if (this.shares) T.teach.at((T.way.far ? this.land.wide() : this.land.city()).net, T.g.route, T.m, t, !T.dark && !T.off && T.fake <= performance.now()); }
  private along(line: readonly LocPlace[], u: number): LocPlace { let go = u; for (let i = 1; i < line.length; i++) { const d = locDistanceM(line[i - 1]!, line[i]!); if (go <= d) return mpAlong(line[i - 1]!, line[i]!, d ? go / d : 0); go -= d; } return line[line.length - 1]!; }
  private taken(): void { const T = this.trip!; T.been = [...T.been, ...this.gone(T.way.line, T.m), T.at]; const R = T.way.far ? this.land.wide() : this.land.city(); T.way = this.dress(T.g.route, T.g.ask, R, T.way.why, 0); T.reroutes = T.g.rerouted; T.m = 0; T.off = null; this.panel(); this.ui.paint(); }
  private gone(line: readonly LocPlace[], u: number): LocPlace[] { const out: LocPlace[] = []; let m = 0; for (const [i, p] of line.entries()) { if (i) m += locDistanceM(line[i - 1]!, p); if (m > u) break; out.push(p); } return out; }
  /** Guided by the device's own position: each new one goes to the engine; with none, the way goes on as an estimate for a while and stays ready. */
  private follow_me(): void {
    const T = this.trip!, f = this.whereI.fix, t = this.h.now(); T.t = t;
    if (f && this.whereI.guides && f.t !== T.fixed) { T.fixed = f.t; T.now = T.g.fix({ t: f.t, at: [f.at[0], f.at[1]], acc_m: f.acc_m, ...(f.speed_mms === null ? {} : { speed_mms: f.speed_mms }) }); if (T.g.rerouted > T.reroutes) { this.taken(); this.tell(this.T("mp_s_new")); } if (T.now.say !== null) this.speak(T.now); T.arr.fix({ t: f.t, at: T.now.at, acc_m: f.acc_m, speed_mms: f.speed_mms }); if (T.dark) { T.dark = false; this.tell(this.T("mp_s_back")); } }
    else if (!this.whereI.guides && T.fixed && t - T.fixed > MAP_REG.navigate.lost_after_s && t !== T.sec) { T.now = T.g.quiet(t); if (!T.dark) { T.dark = true; this.tell(this.T("mp_s_sat")); } }
    T.sec = t; if (!T.now) return; T.m = Math.max(0, T.g.route.m - T.now.left_m); T.at = T.now.at; const g = T.arr.view(t).stage; if (g !== T.stage) { T.stage = g; if (g === "near") this.tell(this.T("mp_s_near", { place: T.arr.end.name })); if (g === "arrived" && !T.shown) { T.shown = true; this.mx.arrived(T.arr.end.name, T.arr.end.at); this.taught(T); this.panel(true); } } for (const b of T.way.borders) if (!b.said && T.m >= b.at) { b.said = true; this.tell(b.says); }
    this.teach(T, t); const ahead = T.g.place(Math.min(T.g.route.m, T.m + 25)); if (locDistanceM(T.at, ahead) > 2) T.turn = mpBearing(T.at, ahead); this.camera(T.at);
  }
  private camera(shown: LocPlace): void {
    const T = this.trip!; if (this.puck) { this.puck.style.opacity = T.dark ? "0.7" : "1"; this.ui.mark("me", this.puck, shown, { turn: T.turn }); }
    if (T.dark && this.ui.free) this.ui.paint();
    const h = this.el.clientHeight, w = this.large; this.ui.lead({ at: shown, zoom: this.zoomed ?? (T.way.far ? 11.5 : T.way.ask.mode === "walk" ? 17 : 16), turn: this.aids.has("up") ? 0 : T.turn, tilt: this.h.still() || this.aids.has("data") || this.aids.has("up") ? 0 : T.way.far ? 45 : 60, pad: w ? { top: h * 0.4, bottom: 0, left: this.rtl ? 0 : 390, right: this.rtl ? 390 : 0 } : { top: h * 0.28, bottom: this.q(".mp-panel").offsetHeight, left: 0, right: 0 } });
    const now = performance.now(); if (now - this.live_at > 250) { this.live_at = now; this.card(); if (!T.shown) this.numbers(); this.warn(T); this.passing(T); }
  }
  private warns = new LiveWarnings();
  /** Too fast for the limit written on the map, or a danger ahead: shown, and said aloud when the voice is on. Nothing for a person walking. */
  private warn(T: Trip): void {
    if (T.shown || T.dark || T.off || T.way.ask.mode === "walk" || T.way.ask.mode === "wheelchair") return; const mms = this.speed(), out: string[] = [];
    if (this.warns.fast(T.now?.limit_kmh ?? null, mms, Math.floor(T.t))) out.push(this.T("mp_wr_fast", { n: this.pace(Math.round(T.now!.limit_kmh! / 0.0036)) }));
    for (const d of this.warns.dangers(T.g.route.legs, T.m, mms, this.live.news(), this.h.now())) out.push(d.what === "camera" ? this.T("mp_wr_camera", { m: this.km(d.m) }) : this.T("mp_wr_ahead", { what: this.T(`mp_r_${d.what}`), m: this.km(d.m), time: this.long(Math.max(60, d.age_s!)) }));
    if (!out.length) return; const text = out.map((x) => this.dot(x)).join(" "); this.tell(text); if (this.h.voice.on()) this.h.voice.say(text);
  }
  // ---- where the person is (asked for by a tap only), and what is said when it is not known
  private from_me = false; private sample: MwDoor | null = null;
  private myPlace(): End { const f = this.whereI.fix!; return { name: this.T("mp_me"), at: [f.at[0], f.at[1]] }; }
  protected placed(was: MwSays): void {
    if (!this.el) return; const W = this.whereI, first = W.near && !["here", "rough", "approximate_only", "only_while_open"].includes(was); if (W.fix && W.near) this.mx.moved(this.myPlace().at);
    if (first) { const me = this.myPlace(); if (this.want) { this.from = me; this.from_me = true; const go = this.want === "nav"; if (!go) this.suit(false); this.go("route"); this.route(true); if (go && W.guides) { this.want = ""; this.loud = false; this.begin(); return; } } else if (!this.trip) this.ui.go({ at: me.at, zoom: W.guides ? 16 : 13, fly: true, tilt: 0, turn: 0, pad: this.room() }); if (this.want !== "nav") { this.want = ""; } this.loud = true; }
    else if (this.want === "nav" && W.guides && !this.trip) { this.want = ""; this.loud = false; this.from = this.myPlace(); this.route(false); this.begin(); return; }
    if (W.says !== was) { this.tool("me", W.says !== "off"); if (W.says !== "finding" || was === "off") { this.open(true); this.panel(!this.trip); } } this.ui.paint();
  }
  /** One line about the person's position: found, rough, or why not and what to do. It never stands in the way of the map. */
  protected override whereHtml(): string {
    if (!["explore", "route"].includes(this.tab) || this.styles) return ""; const W = this.whereI, s = W.says; if (this.trip) return s !== "off" && !(!this.loud && s === "here") && !W.guides && this.trip.real && s !== "finding" ? noticeHtml(this.T, { level: "warning", text: this.T("mp_l_gps") }) : "";
    return super.whereHtml();
  }
  protected override guiding(): boolean { return this.want === "nav"; }
  protected override door(): MwDoor { return this.sample ?? super.door(); }
  protected override freed(): void { this.hand(); }
  private ride(ms: number): void {
    if (this.trip!.real) { this.follow_me(); return; }
    const T = this.trip!, dt = (ms / 1000) * T.x, v = this.speed() / 1000, end = T.g.route.m; T.t += dt; if (T.off) T.off.u = Math.min(T.off.len, T.off.u + dt * (T.way.far ? 20 : 9)); else T.m = Math.min(end, T.m + v * dt); const true_at = T.off ? this.along(T.off.line, T.off.u) : T.g.place(T.m), t = Math.floor(T.t);
    if (t !== T.sec) {
      T.sec = t; T.now = T.dark ? T.g.quiet(t) : T.fake > performance.now() ? T.g.fix({ t, at: [true_at[0] + 500_000, true_at[1]], acc_m: 5, satellites: 2, moving: false, network: true_at }) : T.g.fix({ t, at: true_at, acc_m: 6, speed_mms: Math.round(v * 1000) }); if (T.now.doubts.some((d) => d !== "jump") && this.word.text !== this.T("mp_g_says")) this.tell(this.T("mp_g_says")); if (T.now.say !== null && !T.dark) this.speak(T.now); if (T.g.rerouted > T.reroutes) { this.taken(); this.tell(this.T("mp_s_new")); }
      if (!T.off && !T.dark && end - T.m < Math.max(2_000, T.arr.rule.near_m)) T.arr.fix({ t, at: true_at, acc_m: 6, speed_mms: T.m >= end - 1 ? 0 : Math.round(v * 1000) }); const g = T.arr.view(t).stage; if (g !== T.stage) { T.stage = g; if (g === "near") this.tell(this.T("mp_s_near", { place: T.arr.end.name })); if (g === "arrived" && !T.shown) { T.shown = true; this.mx.arrived(T.arr.end.name, T.arr.end.at); this.taught(T); this.panel(true); } }
      for (const b of T.way.borders) if (!b.said && T.m >= b.at) { b.said = true; this.tell(b.says); }
      this.teach(T, t);
    }
    const shown = (T.dark || T.fake > performance.now()) && T.now ? T.now.at : true_at, ahead = T.off ? this.along(T.off.line, T.off.u + 25) : T.g.place(Math.min(end, T.m + (T.way.far ? 400 : 25))); if (locDistanceM(shown, ahead) > 2) T.turn += mpTurn(T.turn, mpBearing(shown, ahead)) * Math.min(1, ms / 350); T.at = shown; this.camera(shown);
  }
  /** The next turn said aloud with the device's own voice, at the distances the engine gives; the same words are on the screen. */
  private speak(n: MpNow): void { if (this.aids.has("alerts")) return; const s = this.trip!.way.steps, x = s[Math.min(n.step + 1, s.length - 1)]!; if (this.h.voice.on()) this.h.voice.say(n.next_m > 60 && x.do !== "arrive" ? this.T("mp_say_in", { km: this.km(n.next_m), what: this.step(x) }) : this.step(x)); }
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
  private move(ms: number): void { if (this.team.page) return; for (const u of this.units) { if (!u.held) { u.at_m += (u.mms / 1000) * (ms / 1000) * u.fast; if (u.at_m >= u.len) u.at_m = 0; this.mark(u); } } const f = this.follow; if (!f) return; if (!f.held && !this.ui.moving && !this.team.page) this.ui.lead({ at: this.along(f.line, f.at_m) }); const n = performance.now(); if (n - this.live_at > 250) { this.live_at = n; const el = this.el.querySelector("#mpUnit"), r = this.el.querySelector<HTMLInputElement>("#mp-replay"); if (el) el.innerHTML = this.unitRows(f); if (r && !f.held) r.value = String(Math.round((f.at_m / f.len) * 1000)); } }
  private unitRows(u: Unit): string { const p = this.along(u.line, u.at_m), q = this.along(u.line, Math.min(u.len, u.at_m + 50)); return this.rows([[this.T("mp_speed"), `${this.pace(u.mms)}${u.kind === "ship" ? ` (${this.num(Math.round(u.mms / 514.444))} kn)` : ""}`], [this.T("mp_position"), flat(mpDecimal(p, 5))], [this.T("mp_heading"), `${this.num(mpBearing(p, q))}°`], [this.T("mp_time"), this.clock(p, this.h.now())], [this.T("mp_left_go"), this.km(u.len - u.at_m)]]); }
  /** One parcel over three carriers: each journey from the map, each time by the clock where it happens, and the next one waits for the last. */
  private parcelHtml(): string {
    const c = this.land.city(), town = (n: string): LocPlace => this.land.towns.find((x) => x.name === n)!.at, road = (a: LocPlace, b: LocPlace, mode: MpMode): number => { const r = c.net.route({ from: mlNear(c, a).node, to: mlNear(c, b).node, mode, at: this.h.now() }); return r.ok ? r.s : 0; }, [A, B, C] = [INNER[2]!, INNER[1]!, INNER[3]!], kgl = town("Kigali"); let t = this.h.now();
    const legs = [{ k: "plane" as const, a: { name: "Kigali", at: kgl }, b: A, s: Math.round(locDistanceM(kgl, A.at) / 225) + 1_800 }, { k: "truck" as const, a: A, b: B, s: road(A.at, B.at, "truck") }, { k: "moto" as const, a: B, b: C, s: road(B.at, C.at, "motorbike") }];
    return `<details id="mpParcel"><summary>${this.X("mp_p_title")}</summary><ol class="mp-steps" data-order="fixed" data-why="steps">${legs.map((l) => { const go = t, there = go + l.s; t = there + 1_800; return `<li>${sign(l.k)}<span>${this.X("mp_ab", { a: l.a.name, b: l.b.name })}<small>${this.h.esc(`${this.clock(l.a.at, go)} – ${this.clock(l.b.at, there)}`)}</small></span><b>${this.h.esc(this.long(l.s))}</b></li>`; }).join("")}</ol></details>`;
  }
  private trackHtml(): string {
    const u = this.follow; if (this.team.page) return this.team.html(); if (!u) return `${this.team.menu()}<h2>${this.X("mp_track_h")}</h2><p class="mp-sub">${this.X("mp_track_s")}</p>${this.units.map((x) => `<button type="button" class="mp-opt" data-act="map:unit:${x.id}"><span>${this.h.esc(x.n)}<small>${this.h.esc(x.job)}</small></span><span class="mp-sub">${this.h.esc(this.pace(x.mms))}</span></button>`).join("")}${this.parcelHtml()}`;
    return `<h2>${this.h.esc(u.n)}</h2><p class="mp-sub">${this.h.esc(u.job)}</p><div id="mpUnit">${this.unitRows(u)}</div><label for="mp-replay">${this.X("mp_replay")}</label><input type="range" id="mp-replay" data-in="map:replay" min="0" max="1000" value="${Math.round((u.at_m / u.len) * 1000)}"><div class="mp-row">${this.btn("live", this.T("mp_live"), { on: !u.held && !this.ui.free })}${this.btn("whole", this.T("mp_see_all"))}${this.btn("units", this.T("mp_all"))}</div>`;
  }
  // ---- the plans, from the price list only
  private plansHtml(): string {
    const P = this.h.plans(), usd = (c: number): string => new Intl.NumberFormat(this.h.locale(), { style: "currency", currency: P.currency, minimumFractionDigits: c % 100 ? 2 : 0 }).format(c / 100);
    return `<h2>${this.X("mp_plans_h")}</h2><div class="mp-free"><h3>${this.X("mp_free_h")}</h3><p>${this.X("mp_free_s")}</p></div><p class="mp-sub">${this.X("mp_org")}</p><div class="mp-seg">${this.btn("year:0", this.T("mp_monthly"), { on: !this.yearly })}${this.btn("year:1", this.T("mp_yearly", { n: this.num(12 - P.year_months) }), { on: this.yearly })}</div>${P.list.map((p) => `<div class="mp-plan${p.tier === P.best ? " best" : ""}"><h3>${this.h.esc(p.name)}<span><b>${usd(p.cents * (this.yearly ? P.year_months : 1))}</b>${p.cents ? ` <small>${this.X(this.yearly ? "mp_a_year" : "mp_a_month")}</small>` : ""}</span></h3>${p.gives}</div>`).join("")}<div class="mp-plan"><h3>${this.X("mp_dev")}</h3>${this.rows(P.api.map((a) => [a.name, a.price] as const))}</div><p class="mp-sub">${this.X("mp_plan_note")}</p>`;
  }

  // ---- what a button, a box and time do
  private go(t: Tab): void { this.ui.back(); this.tab = t; this.styles = false; if (t !== "track") { this.follow = null; for (const id of this.marks.keys()) this.ui.mark(id, null); } for (const b of this.el.querySelectorAll<HTMLElement>(".mp-tabs button")) b.setAttribute("aria-selected", String(b.dataset["act"] === `map:tab:${t}`)); }
  where(): string { return this.trip ? (this.trip.shown ? "arrived" : "guide") : this.styles ? "style" : this.tab === "explore" && this.chosen ? "place" : this.tab === "track" && this.team.page ? this.team.page : this.tab === "track" && this.follow ? "unit" : this.tab; }
  /** Where the person is, small enough to come back to: the tab, a chosen place, a followed vehicle. Being guided is never brought back. */
  spot(): string { const c = this.chosen; return JSON.stringify([this.tab, this.styles, this.tab === "explore" && c ? [c.name, c.at[0], c.at[1]] : null, this.follow?.id ?? null, this.tab === "track" ? this.team.page : ""]); }
  toSpot(x: string): void { const [tab, styles, c, unit, page] = JSON.parse(x) as [Tab, boolean, [string, number, number] | null, string | null, string]; this.team.act("page", page); if (this.trip) this.end(); if (tab === "track" && !this.units.length) this.fleet(); this.go(tab); this.styles = styles; this.chosen = c ? { name: c[0], at: [c[1], c[2]] } : null; if (tab === "track" && !page) for (const u of this.units) this.mark(u); this.follow = this.units.find((u) => u.id === unit) ?? null; if (tab === "route" && !this.ways.length) this.route(false); this.panel(true); this.ui.paint(); }
  /** Back inside the page: a step up from where the person is; false when there is nothing above. */
  back(): boolean { const w = this.where(); if (w === "explore") return false; if (w === "guide" || w === "arrived") this.end(); else if (this.tab === "track" && this.team.page) this.act(`map:w-page:${this.team.page === "visit" ? "shop" : ""}`); else if (w === "unit") { this.follow = null; this.panel(true); } else if (w === "style") { this.styles = false; this.tool("look", false); this.panel(true); } else { this.chosen = null; this.go("explore"); this.panel(true); } this.ui.paint(); return true; }
  /** The places and areas of this page on every device of their owner. */
  private side: MapCloudSide | null = null;
  private join(): void {
    const c = this.h.cloud; if (!c || this.side) return; const tell = (x: string): void => { this.said = x; this.panel(); };
    this.side = new MapCloudSide(c.call, this.live, { ...mcBox(c.who), now: this.h.now, after: () => { this.panel(); this.ui.paint(); }, changed: (name) => tell(this.T("mp_cl_theirs", { name })), refused: (why, name) => tell(`${name ? `${name}: ` : ""}${this.T(why.startsWith("plan") ? "mp_k_full" : "mp_cl_no")}`) }); void this.side.load(); window.addEventListener("online", () => this.online());
  }
  /** What waits goes as soon as there is a connection. */
  online(): void { void this.side?.flush(); }
  act(a: string): boolean { const y = this.acted(a); this.side?.look(); return y; }
  private acted(a: string): boolean {
    if (!a.startsWith("map:")) return false; const [, k = "", v = ""] = a.split(":"), c = this.chosen, T = this.trip;
    if (k === "tab") { if (T) this.end(); if (this.asking) { this.asking = null; this.words(); } this.team.act("page", ""); const t = v as Tab; if (t === "explore" && this.tab === "explore") this.chosen = null; this.go(t); this.open(true); if (t === "track") { if (!this.units.length) this.fleet(); else for (const u of this.units) this.mark(u); this.ui.go({ at: [18_000_000, 16_000_000], zoom: this.large ? 2 : 1, tilt: 0, turn: 0, fly: true, pad: this.room() }); } if (t === "route") { if (this.ways.length) { this.panel(true); this.frameWay(); } else this.route(true); } else this.panel(true); if (t === "plans") return true; }
    else if (k === "panel") this.open(this.low); else if (this.tools(k, v)) { /* the frame did it */ }
    else if (k === "fly") { const [y, x, z] = v.split(",").map(Number) as [number, number, number]; this.ui.go({ at: [y, x], zoom: z, tilt: 0, turn: 0, fly: true, pad: this.room() }); } else if (k === "in" || k === "out") { const by = k === "in" ? 1 : -1; if (T && !this.ui.free) this.zoomed = Math.max(1, Math.min(19, this.ui.cam.zoom + by)); else this.ui.zoomBy(by); } else if (k === "whole") this.whole(); else if (k === "follow") { this.zoomed = null; this.ui.back(); } else if (k === "spot") { const w = T?.way ?? this.ways[this.pick]; if (w) this.spotOf(w, +v); }
    else if (k === "look") { if (T) return true; this.styles = !this.styles; this.tool("look", this.styles); this.open(true); this.panel(true); }
    else if (k === "me") { if (T) return true; this.styles = false; if (this.whereI.says === "off" || !this.whereI.near) { if (this.tab !== "explore" && this.tab !== "route") this.go("explore"); this.loud = true; void this.whereI.find(); } else { this.whereI.stop(); this.from_me = false; this.loud = false; this.tool("me", false); this.panel(true); } }
    else if (k === "unsaid") { this.loud = false; this.want = ""; if (!this.whereI.near) { this.whereI.stop(); this.tool("me", false); } this.panel(true); }
    else if (k === "market") { this.market = !this.market; this.panel(); this.el.querySelector("#mpWhen")?.setAttribute("open", ""); }
    else if (k === "shops") { this.look_for = { ...this.look_for, on: true, text: (this.typed["shop"] ?? "").trim() }; this.panel(); this.ui.paint(); } else if (k === "shops-open") { this.look_for = { ...this.look_for, on: true, open: !this.look_for.open }; this.panel(); this.ui.paint(); }
    else if (k === "shop") { const x = this.sold().find((q) => q.shop.id === v)?.shop; if (x) { this.chosen = { name: x.name, at: x.at }; this.ui.go({ at: x.at, zoom: 16 }); this.panel(true); } }
    else if (k === "sure") { this.sure_only = !this.sure_only; this.route(false); this.panel(); } else if (k === "speed") { this.shares = !this.shares; this.words(); }
    else if (k.startsWith("x-")) { if (k === "x-forget" && v === "all") this.times.forget(); this.mx.act(k.slice(2), v, a.split(":")[3] ?? ""); if (k === "x-measure" && this.mx.measuring && !this.chosen) this.open(true); this.panel(); }
    else if (k === "mine") { const p = this.live.place(v); if (p) { this.pickPlace({ name: p.name, at: p.at }); this.ui.go({ at: p.at, zoom: Math.max(16, this.ui.cam.zoom), fly: true, pad: this.room() }); } }
    else if ((k === "start" || k === "go") && c) { const e = { name: c.name || mpDecimal(c.at, 4), at: c.at }; if (k === "go") this.to = e; else { this.from = e; this.from_me = false; } this.suit(k === "go"); this.go("route"); this.route(true); }
    else if (k === "stop-here" && c) { this.stopAt({ name: c.name || mpDecimal(c.at, 4), at: c.at }); this.go("route"); this.route(true); this.panel(true); }
    else if (k === "stop-off" || k === "stop-up") { const i = +v, S = this.stops, j = i - 1; this.sp_said = ""; if (k === "stop-off") S.splice(i, 1); else if (S[i] && S[j]) [S[i], S[j]] = [S[j]!, S[i]!]; this.route(true); }
    else if (k === "stop-best") { this.bestOrder(); this.route(true); this.toAnswer("#mpStops"); }
    else if (k === "swap") { if (this.from_me) { this.from = this.myPlace(); this.from_me = false; } [this.from, this.to] = [this.to, this.from]; this.stops.reverse(); this.sp_said = ""; this.route(true); }
    else if (k === "ferry") { this.no_ferry = !this.no_ferry; this.route(false); this.panel(); }
    else if (k === "along") { this.findBeside(v); this.panel(); this.el.querySelector("#mpAlong")?.scrollIntoView({ block: "nearest" }); } else if (k === "along-add") { const x = this.beside.list[+v]; if (x) this.through({ name: x.name, at: x.at }); }
    else if (k === "onward" && T) { const s = this.stops.shift(); this.onward(T.real && this.whereI.fix ? this.myPlace() : { name: s?.name ?? "", at: T.arr.end.at }); }
    else if (T && (k === "still" || k === "tell" || k.startsWith("tell-"))) this.driveAct(k, v);
    else if (k === "less" || k === "up") { const a = k === "less" ? "alerts" : "up"; if (!this.aids.delete(a)) this.aids.add(a); this.h.keep("aids", [...this.aids].join(",") || null); this.panel(); }
    else if (k === "car" && T) { this.mx.park(T.at, this.typed["parked"] ?? ""); delete this.typed["parked"]; this.panel(); } else if (k === "car-off") { this.mx.park(null); this.panel(true); }
    else if (k === "car-back") { const p = this.mx.parked; if (p) { this.to = { name: p.note || this.T("mp_v_title"), at: p.at }; this.stops = []; this.mode = "walk"; this.suit(true); this.go("route"); this.route(true); this.panel(true); } }
    else if (k === "save" && c) { const r = this.live.add({ kind: "home", name: this.typed["name"] ?? "", at: c.at, landmark: this.typed["mark"] ?? "", by: "me" }); this.said = this.T(r.ok ? "mp_saved" : r.why === "name" ? "mp_name_first" : "mp_name_used"); if (r.ok) this.chosen = { name: (this.typed["name"] ?? "").trim(), at: c.at }; if (r.ok) this.mx.mine(); this.panel(r.ok); }
    else if (k === "forget" && c) { this.live.remove(v, "me"); this.mx.mine(); this.blank(); this.said = ""; this.chosen = { name: "", at: c.at }; this.panel(true); }
    else if (k === "report" && c) { this.road = `${this.roadAt(c.at)}:${v}`; this.live.report({ road: this.road.split(":")[0]!, kind: v as MpReportKind, by: "me" }); this.said = this.T("mp_reported", { what: this.T(`mp_r_${v}`), road: this.streetAt(c.at) }); this.ways = []; this.panel(true); }
    else if ((k === "busy" || k === "busy2" || k === "busy0") && c) this.busyAct(k, v, c);
    else if ((k === "closing" || k === "closing2" || k === "marketday") && c) this.dayAct(k, c);
    else if (k === "gate" && v === "ask" && this.refused && c) { const x = this.live.places.find((q) => q.at[0] === c.at[0] && q.at[1] === c.at[1]); if (x) this.sending = { id: x.id, name: this.refused.name, held: true }; this.refused = null; this.panel(); }
    else if (k === "gate" && this.refused) pfFix("gate_photo", v, this.refused, [], (r) => this.photographed(r));
    else if (k === "gate-off") { const x = this.live.places.find((q) => q.id === v); if (x) this.live.change(x.id, { photo: null }, "me", x.v); this.sending = null; this.panel(); }
    else if (k === "second" && this.road) { const [road = "", kind = ""] = this.road.split(":"); this.live.report({ road, kind: kind as MpReportKind, by: `sample-${this.who++}` }); this.road = ""; this.said = this.T("mp_agreed"); this.panel(true); }
    else if (k === "ask" && c) this.ask(v, c); else if (k === "asked") this.asked(this.typed["ask"] ?? "");
    else if (k === "rename" && c) this.rename(c);
    else if (k === "mode") { this.mode = v as MpMode; this.route(true); } else if (k === "way") { this.pick = +v; this.panel(); this.frameWay(); } else if (k === "nav") this.begin(); else if (k === "stop") this.end();
    else if (k === "false" && T) { T.fake = performance.now() + 5_000; }
    else if (k === "money") { this.worked = true; this.panel(); this.el.querySelector("#mpCash .mp-said")?.scrollIntoView({ block: "nearest" }); } else if (k === "electric") { this.electric = !this.electric; this.panel(); } else if (k === "vehicle") { const n = this.typedNum("veh-people"); this.typed_extra = { minor: mtAmount(mqDigits(this.typed["veh-other"] ?? ""), this.spent()) ?? 0, currency: this.spent() }; this.sharing = n !== null && Number.isInteger(n) && n > 0 && n < 100 ? n : 1; const h = this.typedNum("veh-h"), t = this.typedNum("veh-t"), cc = this.land.country(this.from.at), money = (cc && this.h.facts(cc)?.currency) || "", price = this.electric ? null : mtAmount(mqDigits(this.typed["veh-price"] ?? ""), money), use = this.typedNum("veh-use"), fuel = price ? { fuel_minor_l: price, currency: money, ...(use ? { fuel_ml_km: Math.round(use * 10) } : {}) } : {}; this.vehicle = this.mode === "truck" ? { ...fuel, ...(h ? { h_cm: Math.ceil(h * 100) } : {}), ...(t ? { kg: Math.ceil(t * 1000) } : {}) } : fuel; this.route(false); this.toAnswer("#mpVehicle"); } else if (k === "by") { this.panel(); this.toAnswer("#mpBy"); }
    else if (k === "near") { this.need = this.need === v ? "" : (v as typeof this.need); this.panel(); } else if (k === "share") { const r = this.live.share(v, "me"); this.said = r.ok ? this.T("mp_s_ready", { date: new Intl.DateTimeFormat(this.h.locale(), { dateStyle: "medium" }).format(new Date(r.ends! * 1000)), link: `app.lynkomni.com/map#${r.code}` }) : this.T("mp_s_need"); this.panel(true); }
    else if (k === "faster" && T) { const s = T.way.far ? [60, 300, 1200] : [1, 4, 12]; T.x = s[(s.indexOf(T.x) + 1) % 3]!; this.panel(); } else if (k === "voice") { const y = !this.h.voice.on(); this.h.voice.set(y); if (y && !this.h.voice.say(this.T("mp_voice_on"))) this.tell(this.T("mp_no_voice")); this.panel(); } else if (k === "cut") { this.cut = !this.cut; this.panel(); this.says(); } else if (k === "flood" && T) this.flood(); else if (k === "pothole" && T) { let m = 0; const l = T.g.route.legs.find((x) => { m += x.m; return m - x.m > T.m + 60; }); if (l) this.live.report({ road: l.road, kind: "pothole", by: `sample-${this.who++}` }); } else if (k === "wrong" && T) this.wrong(); else if (k === "dark" && T) { T.dark = !T.dark; this.tell(this.T(T.dark ? "mp_s_sat" : "mp_s_back")); this.panel(); }
    else if (k === "finish" && T) { const r = T.arr.rule, q = T.arr.finish(r.done_by, Math.floor(T.t), r.proof ? { kind: r.proof, ref: r.proof === "handover_code" ? this.typed["code"] ?? "" : "sample" } : null); this.said = this.T(q.ok ? (r.proof === "handover_code" ? "mp_handed" : "mp_finished") : q.why === "proof" ? "mp_ask_code" : "mp_not_there"); this.panel(true); }
    else if (k === "goto") { const p = this.live.place(v); if (p) { this.to = { name: p.name, at: p.gate ?? p.at }; this.team.act("page", ""); this.go("route"); this.open(true); this.suit(true); this.route(true); this.panel(true); } }
    else if (k.startsWith("in-")) { this.inside.act(k, v); this.panel(); }
    else if (k.startsWith("w-")) { const was = this.team.page; this.team.act(k.slice(2), v); if (this.team.page && !was) { this.follow = null; for (const id of this.marks.keys()) this.ui.mark(id, null); if (!this.city_open) this.streets(); } else if (!this.team.page && was) for (const u of this.units) this.mark(u); this.open(true); this.panel(this.team.page !== was || k === "w-drafted" || k === "w-save" || k === "w-rm-add"); }
    else if (k === "unit") { const u = this.units.find((x) => x.id === v); if (u) { this.go("track"); this.follow = u; for (const x of this.units) this.mark(x); this.open(true); this.panel(true); this.ui.go({ at: this.along(u.line, u.at_m), zoom: u.fast > 9 ? 4 : 14.5, tilt: u.fast > 9 ? 0 : 45, fly: true, pad: this.room() }); if (u.fast < 9 && !this.city_open) this.streets(); } } else if (k === "units") { if (this.follow) this.follow.held = false; this.follow = null; this.panel(true); } else if (k === "live" && this.follow) { this.follow.held = false; this.ui.back(); this.panel(); }
    else if (k === "year") { this.yearly = v === "1"; this.panel(); } else return false; this.ui.paint(); return true;
  }
  /** Both ends on one map: streets for a trip inside the city, main roads for any other. */
  private suit(kept_to: boolean): void { if (this.from_me) return; const o = kept_to ? this.to : this.from, me = kept_to ? this.from : this.to; if (this.land.inCity(o.at)) { if (!this.land.inCity(me.at)) { if (kept_to) this.from = INNER[0]!; else this.to = INNER[1]!; } return; } if (!this.land.inCity(me.at)) return; const t = this.land.towns.filter((x) => { const m = Math.abs(x.at[0] - o.at[0]) + Math.abs(x.at[1] - o.at[1]); return m > 300_000 && m < 9_000_000; }).sort((a, b) => locDistanceM(a.at, o.at) - locDistanceM(b.at, o.at))[0]; if (t) { if (kept_to) this.from = { name: t.name, at: t.at }; else this.to = { name: t.name, at: t.at }; } }
  private rename(c: End): void {
    const list = this.nameHere(c), id = this.typed["which"] ?? list[0]?.[0], what = this.typed["what"] ?? "renamed"; if (!id) return;
    if (what !== "renamed") { const r = this.names.tell({ id, how: what as "split" | "merged" | "removed", now: this.typed["now"] ?? "", by: "me" }); this.said = this.T(r.ok ? "mp_n_check" : r.why === "source" ? "mp_n_official" : r.why === "asked_twice" ? "mp_n_twice" : r.why === "not_there" ? (what === "split" ? "mp_e_names" : "mp_n_only") : "mp_n_twice"); this.again(r.ok); return; }
    const r = this.names.propose({ id, lang: "en", text: this.typed["now"] ?? "", source: "person", by: "me" }), why: Record<string, string> = { source: "mp_n_official", name: "mp_n_only", already_right: "mp_n_already", asked_twice: "mp_n_twice" };
    this.said = this.T(r.ok ? (id[0] === "s" ? "mp_n_five" : "mp_n_check") : why[r.why] ?? "mp_n_only"); this.again(r.ok); }
  /** The answer stands at the top; a form that is not right yet stays open with what was typed. */
  private again(done: boolean): void { if (done) { delete this.typed["now"]; delete this.typed["what"]; } this.panel(true); if (!done) this.el.querySelector("#mpName")?.setAttribute("open", ""); }
  /** What is typed is kept, and the page is not drawn again under the person's fingers. */
  /** A map file the person chose, looked at before anything is added. */
  file(text: string, name: string): void { this.team.file(text, name); this.panel(); }
  input(k: string, value: string): boolean {
    if (!k.startsWith("map:")) return false; const id = k.slice(4); if (id === "q") { this.query = value; this.search(); this.results(); }
    else if (id === "day") { this.later = value === "" ? null : { day: Number(value), hour: this.later?.hour ?? 8 }; this.route(false); this.panel(); } else if (id === "hour" && this.later) { this.later = { ...this.later, hour: Number(value) }; this.route(false); this.panel(); }
    else if (id === "stop") { if (value === "*") { this.asking = "stop"; this.words(); this.el.querySelector<HTMLInputElement>(".mp-top input")?.focus(); } else { const x = this.known().find((y) => y.name === value); if (x) { this.stopAt(x); this.route(true); } } }
    else if (id === "prefer") { this.prefer = value as MpChoice; this.route(true); } else if (id === "from" || id === "to") { if (value === MV_ME) { this.want = "from"; this.loud = true; if (this.whereI.near && this.whereI.fix) { this.want = ""; this.from = this.myPlace(); this.from_me = true; this.suit(false); this.route(true); } else void this.whereI.find(); return true; } if (id === "from") this.from_me = false; if (value === "*") { this.asking = id; this.words(); this.el.querySelector<HTMLInputElement>(".mp-top input")?.focus(); return true; } const t = INNER.find((x) => x.name === value) ?? this.land.towns.filter((x) => x.name === value).map((x) => ({ name: x.name, at: x.at }))[0]; if (t) { if (id === "from") this.from = t; else this.to = t; this.suit(id === "to"); this.route(true); } }
    else if (id.startsWith("in-")) { this.typed[id] = value; if (this.inside.input(id, value)) this.panel(); }
    else if (id === "bu-kind") { this.typed[id] = value; delete this.typed["bu-days"]; this.panel(); } else if (id === "use") { this.use = value as MaUse; this.panel(); } else if (id === "replay" && this.follow) { const f = this.follow; f.held = true; f.at_m = (f.len * Number(value)) / 1000; this.mark(f); this.ui.lead({ at: this.along(f.line, f.at_m) }); const el = this.el.querySelector("#mpUnit"); if (el) el.innerHTML = this.unitRows(f); this.el.querySelector('[data-act="map:live"]')?.setAttribute("aria-pressed", "false"); } else { this.typed[id] = value; if (id === "what") this.panel(); if (id === "money") this.worked = false; if (id.startsWith("w-") && this.team.input(id.slice(2), value)) this.panel(); } return true;
  }
  private beat(ms: number): void { if (this.trip) { if (!this.trip.shown) this.ride(ms); } else if (this.tab === "track") this.move(ms); if (this.word.text && performance.now() > this.word.until) this.says(); }
  /** A sample moment for a review of the page; every one is reached by the page's own steps. */
  show(k: string): void {
    if (this.trip) this.end(); this.pretend = this.market = false; this.times.trips = []; this.times.waits = []; this.whereI.stop(); this.sample = null; this.from_me = false; this.want = ""; this.tool("me", false); this.team.act("page", ""); if ((MT_PAGES as readonly string[]).includes(k)) { this.act("map:tab:track"); this.act(`map:w-page:${k}`); return; } if (k === "copy") { this.act("map:tab:track"); this.act("map:w-page:day"); this.act("map:w-vans:1"); this.act("map:w-copy:more"); document.getElementById("mpCopy")?.scrollIntoView({ block: "center" }); return; } this.styles = false; this.chosen = null; this.use = "person"; this.go("explore"); if (k === "place") { this.pickPlace({ name: "Nairobi", at: CITY }); this.ui.go({ at: CITY, zoom: 13, tilt: 0, turn: 0, fly: true, pad: this.room() }); } else if (k === "style") this.act("map:look"); else if (k === "located" || k === "noplace") { const y = k === "located", t = this.h.now(); this.sample = { need: async () => (y ? "use" : "instead"), state: async () => "allowed", watch: (on) => { on({ t, at: [CITY[0], CITY[1]], acc_m: 12, speed_mms: 0 }); return () => undefined; } }; this.act("map:me"); return; } else if (k === "route" || k === "track" || k === "plans") this.act(`map:tab:${k}`);
    else if (k === "shops") { this.streets(); this.look_for = { on: true, text: "", open: false }; this.go("explore"); this.chosen = null; this.ui.go({ at: CITY, zoom: 14 }); this.panel(true); this.el.querySelector("#mpShops")?.scrollIntoView({ block: "nearest" }); }
    else if (k === "indoor") { const x = this.sampleShops()[0]!; this.pickPlace({ name: x.name, at: x.at }); this.ui.go({ at: x.at, zoom: 16 }); this.typed["in-find"] = x.offers[0]!; this.act("map:in-find"); const b = this.el.querySelector<HTMLElement>("[data-act^='map:in-to:']"); if (b) this.act(b.dataset["act"]!); this.el.querySelector("#mpInside")?.scrollIntoView({ block: "nearest" }); return; }
    else if (k === "traffic") { this.aids.add("traffic"); this.streets(); this.from = INNER[0]!; this.to = INNER[1]!; this.go("route"); this.route(true); this.says(); }
    else if (k === "nextweek") { this.from = INNER[0]!; this.to = INNER[1]!; this.go("route"); this.route(false); const w = this.ways[0], l = w?.r.legs[w.r.legs.length >> 1]; if (l) { const r = this.days.plan({ road: l.road, from: this.hourOf(this.from.at, 2, 0), to: this.hourOf(this.from.at, 4, 0), by: "me" }, this.h.now()); if (r.ok) this.days.confirm(r.id, "sample"); this.days.market({ at: this.to.at, name: this.to.name, every: 2, since: new Date(this.h.now() * 1000).toISOString().slice(0, 10) }); } this.later = { day: 2, hour: 8 }; this.route(true); }
    else if (k === "when") { this.from = INNER[0]!; this.to = INNER[1]!; this.pretend = true; this.go("route"); const now = this.localDay(this.from.at, this.h.now()), way = mtWay(this.from.at, this.to.at, this.mode); for (let i = 0; i < 18; i++) for (const d of [0, 1]) this.times.finished({ way, day: now.day, min: now.min - 60 + i * 20 + d, took_s: 1000 + (i < 6 ? 1000 : i < 11 ? 300 : 600) + d * 20, planned_s: 1000 }); this.route(true); }
    else if (k === "border") { this.pretend = true; const t = this.h.now(); for (const [i, s] of [2400, 3000, 1500, 4200, 3600, 2700].entries()) for (const way of ["RW>UG", "RW>TZ", "UG>KE", "TZ>KE"]) this.times.waited({ place: way, vehicle: `v${i}`, t: t - i * 900, s: s + way.length * 60 }); const f = (n: string): End => { const t = this.land.towns.find((x) => x.name === n)!; return { name: n, at: t.at }; }; this.from = f("Kigali"); this.to = f("Nairobi"); this.go("route"); this.route(true); } else if (k === "guide" || k === "arrived" || k === "lost") { this.from = INNER[0]!; this.to = INNER[1]!; if (k === "arrived") this.use = "delivery"; this.go("route"); this.route(true); this.begin(); const T = this.trip as Trip | null; if (k === "lost") this.act("map:dark"); if (k === "arrived" && T) { T.m = T.g.route.m; T.x = 4; for (let i = 0; i < 6 && !T.shown; i++) this.ride(300); } } else if (k === "unit") { this.act("map:tab:track"); this.act("map:unit:c"); } else { this.panel(true); this.ui.go({ at: [8_000_000, 24_000_000], zoom: 0.9, tilt: 0, turn: 0, pad: this.room() }); }
    this.panel(true); this.ui.paint();
  }
}
/** What a person can still be told is not known about an arrival. */
const MISS = ["door", "parking", "gate", "floor", "note", "contact", "dock", "open", "terminal", "stop", "entrance"] as const;
