/** Arriving, in every area of use (MAP; catalog/map.v1.json arrivals): when, on whose clock, at which door, whether it is open, who is told
 *  and when, who says it is done, and what is not known. One rule for people, parcels, vehicles, ships, aircraft, guests, staff and children's
 *  buses, so no service decides for itself what "arrived" means. */
import { locDistanceMm } from "./location.js";
import type { LocPlace } from "./location.js";
import { MAP_REG } from "./map.generated.js";
import { mpOpen } from "./maplive.js";
import type { MpHours } from "./maplive.js";
import type { MpArrive } from "./mapwork.js";

export type MaUse = keyof typeof MAP_REG.arrivals.uses;
export type MaStage = (typeof MAP_REG.arrivals.stages)[number];
interface MaRule { what: string; done_by: string; clock: string; near_m: number; door_m: number; shows: readonly string[]; tells: readonly { who: string; before_s: number }[]; proof: string | null; late_after_s: number; follow: "none" | "agreed" | "near_only" | "stops_only" }
/** at: the door, berth or gate itself. known: what is known of it (door, floor, dock, berth ...). window: from and to, when it is expected. */
export interface MaEnd { at: LocPlace; name: string; offset_min: number; hours?: readonly MpHours[] | null; known?: Readonly<Record<string, string>>; window?: readonly [number, number] | null }
export interface MaView {
  stage: MaStage; name: string; m: number | null; early: number | null; likely: number | null; late: number | null;
  there: string | null; yours: string | null; days: number; open: "open" | "closes_soon" | "closed" | "unknown"; wait_s: number; late_s: number; early_s: number;
  shows: Record<string, string>; missing: string[]; tell: string[]; at: number | null; left: boolean; done: number | null; proof: string | null }
const two = (n: number): string => String(n).padStart(2, "0"), clock = (t: number, off: number): string => { const m = (((Math.floor(t / 60) + off) % 1440) + 1440) % 1440; return `${two(Math.floor(m / 60))}:${two(m % 60)}`; }, day = (t: number, off: number): number => Math.floor((t / 60 + off) / 1440);
/** What the map works out by itself, so it is never "missing". */
const WORKED = ["clock", "open", "window", "last_steps", "money", "side", "units", "wait"];

export class LiveArrival {
  readonly rule: MaRule; private eta: MpArrive | null = null; private last: { t: number; m: number; at: LocPlace } | null = null; private close: { t: number; m: number }[] = []; private away = 0;
  private told = new Set<string>(); private came: number | null = null; private gone = false; private over: { t: number; proof: string | null } | null = null;
  constructor(readonly use: MaUse, readonly end: MaEnd, private me_offset_min: number) { this.rule = MAP_REG.arrivals.uses[use] as MaRule; }
  expect(a: MpArrive): void { this.eta = a; }

  /** A position the location core believed. Arrived needs three that agree at the door, and a slow traveller. */
  fix(p: { t: number; at: LocPlace; acc_m: number; speed_mms: number | null }): MaStage {
    if (this.last && p.t <= this.last.t) return this.stage(p.t);
    const m = Math.round(locDistanceMm(p.at, this.end.at) / 1000), A = MAP_REG.arrivals; this.last = { t: p.t, m, at: p.at };
    const there = m <= this.rule.door_m + Math.min(p.acc_m, this.rule.door_m) && (p.speed_mms ?? 0) <= A.slow_mms;
    if (this.came === null) { this.close = there ? [...this.close, { t: p.t, m }] : []; if (this.close.length >= A.fixes) this.came = this.close[0]!.t; }
    else { this.away = m > Math.max(3 * this.rule.door_m, 100) + p.acc_m ? this.away + 1 : 0; if (this.away >= A.fixes && !this.over) this.gone = true; if (there && this.gone) { this.gone = false; this.away = 0; } }
    return this.stage(p.t);
  }
  private stage(now: number): MaStage { return this.over ? "done" : this.came !== null ? "arrived" : this.last && this.last.m <= this.rule.near_m ? "near" : this.eta && this.eta.likely - now <= 900 ? "soon" : "on_way"; }

  view(now: number): MaView {
    const e = this.end, r = this.rule, t = this.came ?? this.eta?.likely ?? null, w = e.window ?? null, out: Record<string, string> = {}, missing: string[] = [];
    for (const s of r.shows) { const v = e.known?.[s]; if (v) out[s] = v; else if (s === "open" ? !e.hours : !WORKED.includes(s)) missing.push(s); }
    let open: MaView["open"] = "unknown", wait = 0;
    if (e.hours && t !== null) { const is = mpOpen(e.hours, t, e.offset_min); open = is ? (mpOpen(e.hours, t + 1_800, e.offset_min) ? "open" : "closes_soon") : "closed"; if (!is) for (let k = 60; k <= 7 * 86_400; k += 60) if (mpOpen(e.hours, t + k - (t % 60), e.offset_min)) { wait = k - (t % 60); break; } }
    if (w && t !== null && t < w[0]) wait = Math.max(wait, w[0] - t);
    const tell = this.over || !this.eta ? [] : r.tells.filter((x) => (this.came !== null || this.eta!.likely - now <= x.before_s) && !this.told.has(`${x.who}${x.before_s}`)).map((x) => x.who);
    return { stage: this.stage(now), name: e.name, m: this.last?.m ?? null, early: this.came === null ? this.eta?.early ?? null : null, likely: t, late: this.came === null ? this.eta?.late ?? null : null, there: t === null ? null : clock(t, e.offset_min), yours: t === null || e.offset_min === this.me_offset_min ? null : clock(t, this.me_offset_min), days: t === null ? 0 : day(t, e.offset_min) - day(now, this.me_offset_min), open, wait_s: wait, late_s: w && t !== null ? Math.max(0, t - w[1] - r.late_after_s) : 0, early_s: w && t !== null ? Math.max(0, w[0] - t) : 0, shows: out, missing, tell: [...new Set(tell)], at: this.came, left: this.gone, done: this.over?.t ?? null, proof: this.over?.proof ?? null };
  }
  /** Each person is told once for each moment the use names. */
  toldNow(now: number): string[] { const list = this.view(now).tell; for (const x of this.rule.tells) if (this.came !== null || (this.eta && this.eta.likely - now <= x.before_s)) this.told.add(`${x.who}${x.before_s}`); return list; }

  /** Done is said by the one the use names, at the door, with the proof the use asks for. */
  finish(by: string, now: number, proof: { kind: string; ref: string } | null = null): { ok: true } | { ok: false; why: "not_there" | "who" | "proof" | "already" | "left" } {
    if (this.over) return { ok: false, why: "already" }; if (this.came === null) return { ok: false, why: "not_there" }; if (this.gone) return { ok: false, why: "left" }; if (by !== this.rule.done_by) return { ok: false, why: "who" };
    if (this.rule.proof && (proof?.kind !== this.rule.proof || !proof.ref.trim())) return { ok: false, why: "proof" };
    this.over = { t: now, proof: proof?.ref ?? null }; return { ok: true };
  }
  /** What someone waiting may see of the traveller: never more than the use allows. agreed: the traveller shared with them. */
  seen(agreed: boolean): { at: LocPlace; t: number } | null { const l = this.last, f = this.rule.follow; return !l || this.over || f === "none" || f === "stops_only" || !agreed || (f === "near_only" && l.m > this.rule.near_m) ? null : { at: l.at, t: l.t }; }
}
