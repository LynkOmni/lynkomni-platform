/** Public transport on LynkMap's page, and what official stations say about the air and about danger (MAP; the leader's options, 29 December
 *  2026). Ways, departures and how full a line is come from maptransit.ts; readings and warnings come only from official sources through the
 *  weather partner, each with its source and its time, and an old one is not shown. Words: web/map (mp_tt_, mp_ai_). */
import { MAP_REG } from "./map.generated.js";
import { locDistanceM } from "./location.js";
import type { LocPlace } from "./location.js";
import { mtrBest, mtrBy, mtrNext, MtrRiders } from "./maptransit.js";
import type { MtrFull, MtrTable, MtrWay, MtrWish } from "./maptransit.js";

const MRA = MAP_REG.air;
export interface MrAir { at: LocPlace; index: number; source: string; t: number }
export interface MrAlert { at: LocPlace; radius_m: number; kind: (typeof MRA.alerts)[number]; source: string; t: number; ends: number }
/** The step of an index: 0 good, 1 fair, 2 unhealthy, 3 very unhealthy. */
export const mrStep = (index: number): 0 | 1 | 2 | 3 => (MRA.steps.filter((x) => index > x).length as 0 | 1 | 2 | 3);
/** The nearest station that is close enough and fresh enough; null is said to be not known. */
export function mrAirAt(list: readonly MrAir[], p: LocPlace, now: number): (MrAir & { m: number }) | null { return list.map((x) => ({ ...x, m: locDistanceM(x.at, p) })).filter((x) => x.m <= MRA.near_m && now - x.t <= MRA.old_s && x.t <= now).sort((a, b) => a.m - b.m)[0] ?? null; }
/** Warnings that hold now and reach this place, or touch a line. */
export function mrAlerts(list: readonly MrAlert[], pts: readonly LocPlace[], now: number): MrAlert[] { return list.filter((x) => x.t <= now && now < x.ends && pts.some((p) => locDistanceM(p, x.at) <= x.radius_m)); }

const MRW: Readonly<Record<MtrWish, string>> = { quick: "mp_w_fastest", few_changes: "mp_tt_few", little_walk: "mp_tt_little" }, MRF: Readonly<Record<MtrFull, string>> = { seats: "mp_tt_seats", standing: "mp_tt_standing", full: "mp_tt_full" };
const MR_AIR = ["mp_ai_0", "mp_ai_1", "mp_ai_2", "mp_ai_3"] as const, MR_ALERT: Readonly<Record<MrAlert["kind"], string>> = { fire: "mp_ai_fire", flood: "mp_r_flood", storm: "mp_ai_storm" };
export interface MrHost {
  t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; locale: () => string; now: () => number; km: (m: number) => string; long: (s: number) => string; money: (minor: number, currency: string) => string;
  btn: (act: string, text: string, o?: { main?: boolean; on?: boolean }) => string; clock: (seconds: number) => string; moment: (t: number) => string;
}
export class MapRide {
  step_free = false; pick = 0; riders = new MtrRiders(); private ways: MtrWay[] = []; private T: MtrTable | null = null; private told = "";
  constructor(private h: MrHost) {}
  private X = (k: string, v?: Record<string, string | number>): string => this.h.esc(this.h.t(k, v));
  private num = (n: number): string => new Intl.NumberFormat(this.h.locale()).format(n);
  private stop = (id: string): string => this.T?.stops.find((s) => s.id === id)?.name ?? "";
  private line = (id: string): string => this.T?.lines.find((l) => l.id === id)?.name ?? "";
  /** t: seconds after midnight there; by: to be there at this time instead. */
  find(T: MtrTable, from: LocPlace, to: LocPlace, t: number, weekday: number, by: number | null): void { this.T = T; this.pick = 0; const o = { step_free: this.step_free }; if (by !== null) { const w = mtrBy(T, from, to, by, weekday, o); this.ways = w ? [{ ...w, why: ["quick"] }] : []; } else this.ways = mtrBest(T, from, to, t, weekday, o); }
  /** The corners of the chosen way, for the map. */
  points(from: LocPlace, to: LocPlace): LocPlace[] {
    const w = this.ways[this.pick], at = (id: string): LocPlace | undefined => this.T?.stops.find((s) => s.id === id)?.at; if (!w || !this.T) return []; const out: LocPlace[] = [from];
    for (const l of w.legs) { if (l.walk) { const p = l.to ? at(l.to) : to; if (p) out.push(p); } else { const x = this.T.trips.find((y) => y.id === l.trip)!, a = x.stops.indexOf(l.from), b = x.stops.indexOf(l.to); for (const id of x.stops.slice(a, b + 1)) { const p = at(id); if (p) out.push(p); } } } return out;
  }
  html(from: LocPlace, t: number, weekday: number, place: string): string {
    const T = this.T; if (!T) return `<p class="mp-sub">${this.X("mp_tt_none")}</p>`; const w = this.ways[this.pick], near = T.stops.map((s) => ({ s, m: locDistanceM(s.at, from) })).sort((a, b) => a.m - b.m)[0], next = near && near.m <= MAP_REG.timetable.walk_most_m ? mtrNext(T, near.s.id, t, weekday) : [], late = (s: number): string => (s >= 60 ? ` · ${this.X("mp_tt_late", { time: this.h.long(s) })}` : "");
    const list = this.ways.map((x, i) => `<button type="button" class="mp-opt" data-act="map:tt-way:${i}" aria-pressed="${i === this.pick}"><span>${this.h.esc(x.why.map((k) => this.h.t(MRW[k])).join(" · "))}<small>${this.h.esc([`${this.h.clock(x.go)} – ${this.h.clock(x.there)}`, this.h.t("mp_tt_changes", { n: this.num(x.changes) }), this.h.km(x.walk_m), x.fare ? this.h.money(x.fare.minor, x.fare.currency) : ""].filter(Boolean).join(" · "))}</small></span><b class="mp-big">${this.h.esc(this.h.long(x.there - x.go))}</b></button>`).join("");
    const legs = w ? `<ol class="mp-steps" data-order="fixed" data-why="steps">${w.legs.map((l) => (l.walk ? `<li><span>${this.X("mp_tt_walk", { place: l.to ? this.stop(l.to) : place })}</span><b>${this.h.esc(`${this.h.km(l.m)}, ${this.h.long(l.s)}`)}</b></li>` : `<li><span><b>${this.X("mp_tt_ride", { line: this.line(l.line), place: this.stop(l.toward), time: this.h.clock(l.dep) })}</b><small>${this.X("mp_tt_off", { place: this.stop(l.to), time: this.h.clock(l.arr), n: this.num(l.stops) })}${late(l.late_s)}${this.fullOf(l.line)}</small></span></li>`)).join("")}</ol><div class="mp-row">${w.fare ? this.h.btn("tt-ticket", this.h.t("mp_tt_ticket"), { main: true }) : ""}</div>` : "";
    const on = w?.legs.find((l) => !l.walk) as { line: string } | undefined, ask = on ? `<p class="mp-sub">${this.X("mp_tt_ask", { line: this.line(on.line) })}</p>${this.told ? `<p role="status" class="mp-said">${this.h.esc(this.told)}</p>` : ""}<div class="mp-row">${MAP_REG.timetable.full.map((f) => this.h.btn(`tt-full:${f}`, this.h.t(MRF[f]))).join("")}</div>` : "";
    const leaves = near ? `<details id="mpLeaves"><summary>${this.X("mp_tt_next", { place: near.s.name })}</summary>${next.length ? next.map((x) => `<div class="mp-line"><span><b>${this.h.esc(`${this.line(x.line)} → ${this.stop(x.toward)}`)}</b><small>${this.h.esc(this.h.clock(x.at))}${late(x.late_s)}</small></span><b>${this.h.esc(this.h.long(Math.max(60, x.at - t)))}</b></div>`).join("") : `<p class="mp-sub">${this.X("mp_tt_over")}</p>`}</details>` : "";
    return `<div id="mpTransit"><div class="mp-row">${this.h.btn("tt-step", this.h.t("mp_ca_step"), { on: this.step_free })}</div>${list || `<p role="status" class="mp-sub">${this.X("mp_tt_over")}</p>`}${legs}${ask}${leaves}<p class="mp-sub">${this.X("mp_tt_from", { source: T.source })}</p></div>`;
  }
  private fullOf(line: string): string { const f = this.riders.full(line, this.h.now()); return f ? ` · ${this.X(MRF[f.full])}` : ""; }
  /** k without its "tt-"; true when the ways must be looked for again. */
  act(k: string, v: string): boolean {
    this.told = ""; if (k === "way") this.pick = Number(v); else if (k === "step") { this.step_free = !this.step_free; return true; } else if (k === "full") { const l = this.ways[this.pick]?.legs.find((x) => !x.walk) as { line: string } | undefined; if (l && (MAP_REG.timetable.full as readonly string[]).includes(v)) { this.riders.tell(l.line, v as MtrFull, "me", this.h.now()); this.told = this.h.t("mp_dr_thanks"); } } return false;
  }
  /** The air at a place and the warnings that reach it. */
  air(p: LocPlace, air: readonly MrAir[], alerts: readonly MrAlert[]): string {
    const now = this.h.now(), a = mrAirAt(air, p, now), w = mrAlerts(alerts, [p], now), by = (source: string, t: number): string => `${source}, ${this.h.moment(t)}`; if (!a && !w.length) return "";
    return `<div id="mpAir">${w.map((x) => `<div class="mp-said" role="status"><b>${this.X("mp_ai_warn", { what: this.h.t(MR_ALERT[x.kind]) })}</b><small>${this.h.esc(by(x.source, x.t))}</small></div>`).join("")}${a ? `<p><b>${this.X("mp_ai_h")}: ${this.X(MR_AIR[mrStep(a.index)]!)}</b> (${this.h.esc(this.num(a.index))})<br><small>${this.h.esc(by(a.source, a.t))}</small></p>` : ""}</div>`;
  }
}
