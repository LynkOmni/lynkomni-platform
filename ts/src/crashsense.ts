/** LynkSentry on a person's own phone or a vehicle's tracker: a hard knock while driving, then "Are you OK?", then a call for help
 *  when nobody answers (leader gap crash; rules in catalog/protection.v1.json crash). It runs on the device, also with no internet, and
 *  brings in no service: the alarm goes out through the door it is given (ts/src/movelinks.ts mlCrash). It keeps no place and no
 *  reading; it never promises to feel every crash, and never calls a rescue service by itself. Whole numbers only: thousandths of the
 *  earth's pull, millimetres a second, milliseconds. */
import { GUARDING } from "./guarding.generated.js";

const KN = GUARDING.crash;
/** One moment of the device's own sensors. `speed_mms` is null when it is not known. */
export interface KnRead { t: number; pull: number; speed_mms: number | null }
export type KnWhat = "asking" | "fine" | "help" | "silent";
export interface KnAsk { id: string; t: number; until: number; what: KnWhat; answered: number | null; /** The alarm left the device; false while it waits for a link. */ gone: boolean; /** After the alarm the person said they are fine. */ later_fine: number | null; told_fine: boolean }
export interface KnDoors { /** Hands the alarm over; true when LynkSentry has it. */ raise: (a: KnAsk) => boolean; /** The person is fine after all. */ fine?: (a: KnAsk) => boolean; /** The device rings and shakes, louder near the end. */ ring?: (left_ms: number) => void }

export class LiveKnock {
  on = false; paused_until = 0; asks: KnAsk[] = [];
  private reads: KnRead[] = []; private hit: { t: number; before: number } | null = null; private n = 0;
  constructor(private doors: KnDoors) {}

  /** Only the person themself switches it, on their own phone; it asks for the motion sensor first. */
  turn(on: boolean): void { this.on = on; if (!on) { this.reads = []; this.hit = null; } }
  /** A rough road or a fairground: quiet for a while, two hours at most, and back by itself. */
  pause(now: number, minutes: number): boolean { if (!Number.isSafeInteger(minutes) || minutes < 1 || minutes > KN.pause_max_min) return false; this.paused_until = now + minutes * 60_000; this.hit = null; return true; }
  get now_asking(): KnAsk | null { const a = this.asks.at(-1); return a?.what === "asking" ? a : null; }

  /** One reading. A knock counts when the vehicle was really driving, was not falling out of a hand, and stands still soon after. */
  read(r: KnRead): KnAsk | null {
    if (!this.on || r.t < this.paused_until || !Number.isSafeInteger(r.t) || !Number.isSafeInteger(r.pull) || r.t <= (this.reads.at(-1)?.t ?? -1)) return null;
    this.reads.push(r); while (this.reads[0]!.t < r.t - KN.before_ms) this.reads.shift();
    const last = this.asks.at(-1); if (last && r.t < last.t + KN.apart_ms) return null;                 // the same crash goes on shaking the phone
    if (!this.hit && r.pull >= KN.knock) {
      const v = this.reads.filter((x) => x.t < r.t && x.speed_mms !== null).map((x) => x.speed_mms!).sort((a, b) => a - b), before = v.length ? v[Math.floor(v.length / 2)]! : 0;
      if (before >= KN.driving_mms && !this.fell(r.t)) this.hit = { t: r.t, before };
      return null;
    }
    if (!this.hit) return null;
    if (r.t > this.hit.t + KN.stand_ms) { this.hit = null; return null; }                                // it drove on: a pothole
    if (r.t >= this.hit.t + KN.settle_ms && r.speed_mms !== null && r.speed_mms <= KN.still_mms) return this.ask(r.t);
    return null;
  }
  /** Nothing pulled at the phone just before: it was in the air, so it fell. */
  private fell(t: number): boolean { const l = this.reads.filter((x) => x.t < t && x.t >= t - KN.fall_ms); return l.length >= 2 && l.every((x) => x.pull <= KN.falling); }
  private ask(t: number): KnAsk { const a: KnAsk = { id: `k${++this.n}`, t: this.hit!.t, until: t + KN.answer_ms, what: "asking", answered: null, gone: false, later_fine: null, told_fine: false }; this.hit = null; this.asks.push(a); this.doors.ring?.(KN.answer_ms); return a; }

  /** "I am fine" ends it and nobody hears of it. "I need help" does not wait for the end. */
  answer(now: number, fine: boolean): KnAsk | null { const a = this.now_asking; if (!a) return null; a.answered = now; a.what = fine ? "fine" : "help"; if (!fine) this.send(a); return a; }
  /** Every second while it asks, and whenever a link comes back. */
  tick(now: number): KnAsk | null {
    const a = this.now_asking;
    if (a && now >= a.until) { a.what = "silent"; this.send(a); return a; }
    if (a) this.doors.ring?.(a.until - now);
    for (const x of this.asks) if ((x.what === "silent" || x.what === "help") && !x.gone) this.send(x); else if (x.later_fine !== null && x.gone && !x.told_fine) this.tellFine(x);
    return null;
  }
  private send(a: KnAsk): void { if (!a.gone && this.doors.raise(a)) a.gone = true; }
  /** After the alarm: the person says they are fine. It is written down there; a person still closes the incident. If nothing had left yet, nothing leaves. */
  fineAfterAll(now: number): boolean {
    const a = this.asks.at(-1); if (!a || (a.what !== "silent" && a.what !== "help") || a.later_fine !== null) return false;
    a.later_fine = now; if (!a.gone) { a.what = "fine"; return true; } this.tellFine(a); return true;
  }
  private tellFine(a: KnAsk): void { if (this.doors.fine?.(a)) a.told_fine = true; }
}
