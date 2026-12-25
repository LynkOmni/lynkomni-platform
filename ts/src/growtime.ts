/** LynkGrow's sending times (enterprise step 11, Johnny's GRW-02; catalog/campaigns.v1.json timing and fatigue): no marketing message
 *  in a person's quiet hours, each person's best time as a labelled suggestion the builder may choose, a tenth sent at once so the
 *  result can be compared, and fewer messages to people who stopped opening them. It learns only from what the business's own
 *  customers did with its own messages, never uses a group under the register's number of people, and only ever waits or lowers: the
 *  campaign engine (ts/src/growlive.ts) still checks consent, suppressions and caps at the moment of sending. Times are whole minutes;
 *  minute 0 is a midnight in UTC. */
import { CAMPAIGNS } from "./campaigns.generated.js";
import type { GrCampaign, GrChannel, GrContact, GrEntry, GrTiming, LiveGrow } from "./growlive.js";

const GT = CAMPAIGNS.timing, GF = CAMPAIGNS.fatigue, GT_DAY = 1440;
export type GtBasis = "own" | "group" | "default";
export interface GtPick { hour: number; basis: GtBasis; from: number }
export interface GtSuggestion { label: "suggestion"; people: number; basis: Record<GtBasis, number>; hours: number[] }
export interface GtCompare { best: { sent: number; opened: number }; now: { sent: number; opened: number }; enough: boolean; /** Best time's opens above sending at once, in basis points; null while there are too few. */ lift: number | null }
const gtMod = (a: number, b: number): number => ((a % b) + b) % b;
/** The local hour, and the moment the person's local day began. */
export function gtLocal(at: number, tz: number): { hour: number; start: number } { const m = gtMod(at + tz, GT_DAY); return { hour: Math.floor(m / 60), start: at - m }; }
const gtQuiet = (hour: number): boolean => hour >= GT.quiet_start_hour || hour < GT.quiet_end_hour;
/** The end of the person's quiet hours if this moment is inside them, otherwise the moment itself. */
export function gtAwake(at: number, tz: number): number { const l = gtLocal(at, tz); return !gtQuiet(l.hour) ? at : l.start + (l.hour >= GT.quiet_start_hour ? GT_DAY : 0) + GT.quiet_end_hour * 60; }
/** The busiest hour outside quiet hours, the earliest when several are equal; null when there is nothing outside them. */
const gtBest = (h: readonly number[]): number | null => { let best = -1; for (let i = 0; i < 24; i++) if (!gtQuiet(i) && h[i]! > 0 && (best < 0 || h[i]! > h[best]!)) best = i; return best < 0 ? null : best; };

export class GrowTime implements GrTiming {
  /** Fewer messages to tired people; it only lowers the caps. */
  tired = false;
  setTired(on: boolean, who: string): { ok: boolean; why?: string } { if (!this.G.approver(who)) return { ok: false, why: "rights" }; this.tired = on; return { ok: true }; }
  private groups: { day: number; map: Map<string, { hours: number[]; n: number; people: number }> } | null = null;
  private turn = new Map<string, number>();
  /** offset: a person's minutes ahead of UTC, from their own zone or their country (the host's). */
  constructor(private G: LiveGrow, private offset: (c: GrContact) => number) { G.timing = this; }
  twin(G: LiveGrow): GrTiming { const t = new GrowTime(G, this.offset); t.tired = this.tired; return t; }
  private hours(c: GrContact): { hours: number[]; n: number } {
    const from = this.G.now() - GT.history_days * GT_DAY, tz = this.offset(c), hours = new Array<number>(24).fill(0); let n = 0;
    for (const x of c.events) if (x.at > from && (GT.events as readonly string[]).includes(x.kind)) { hours[gtLocal(x.at, tz).hour]!++; n++; }
    return { hours, n };
  }
  private group(c: GrContact): { hours: number[]; n: number; people: number } | undefined {
    const day = Math.floor(this.G.now() / GT_DAY);
    if (this.groups?.day !== day) {   // worked out once a day
      const map = new Map<string, { hours: number[]; n: number; people: number }>();
      for (const x of this.G.contacts.values()) { const h = this.hours(x); if (!h.n) continue; const k = `${x.country}|${x.language}`, g = map.get(k) ?? { hours: new Array<number>(24).fill(0), n: 0, people: 0 }; h.hours.forEach((v, i) => { g.hours[i]! += v; }); g.n += h.n; g.people++; map.set(k, g); }
      this.groups = { day, map };
    }
    return this.groups.map.get(`${c.country}|${c.language}`);
  }
  /** The hour suggested for a person, and what it rests on. */
  pick(c: GrContact): GtPick {
    const own = this.hours(c), o = own.n >= GT.own_min_events ? gtBest(own.hours) : null; if (o !== null) return { hour: o, basis: "own", from: own.n };
    const g = this.group(c), h = g && g.n >= GT.group_min_events && g.people >= GT.group_min_people ? gtBest(g.hours) : null; if (h !== null) return { hour: h, basis: "group", from: g!.n };
    return { hour: GT.default_hour, basis: "default", from: 0 };
  }
  when(c: GrContact, _ch: GrChannel, campaign: GrCampaign, e: GrEntry): number {
    const now = this.G.now(), tz = this.offset(c);
    if (campaign.timing !== "best" || e.held === e.pc) return gtAwake(now, tz);
    if (!e.timed) { const n = this.turn.get(campaign.id) ?? 0; this.turn.set(campaign.id, n + 1); e.timed = n % GT.compare_every === 0 ? "now" : "best"; }
    if (e.timed === "now") return gtAwake(now, tz);
    const l = gtLocal(now, tz), hour = this.pick(c).hour;
    return l.hour === hour ? now : l.start + hour * 60 + (l.hour > hour ? GT_DAY : 0);
  }
  /** At most one message a week for a person who opened nothing of enough messages, two for one who rarely opens; null changes nothing. */
  suggestLimit(key: string, ch: GrChannel): number | null {
    const from = this.G.now() - GF.days * GT_DAY, c = this.G.contacts.get(key); if (!c) return null;
    const mine = this.sent(key).filter((s) => s.channel === ch && s.at > from); if (mine.length < GF.min_sent) return null;
    const on = new Set(mine.map((s) => s.campaign)), seen = new Set(c.events.filter((x) => x.at > from && on.has(x.campaign) && (GT.events as readonly string[]).includes(x.kind)).map((x) => x.campaign)).size;
    return seen === 0 ? GF.quiet_cap : seen * 10000 < GF.low_bp * mine.length ? GF.low_cap : null;
  }
  private byKey = new Map<string, LiveGrow["sends"]>(); private read = 0;
  private sent(key: string): LiveGrow["sends"] {
    for (; this.read < this.G.sends.length; this.read++) { const s = this.G.sends[this.read]!; if (!s.test) (this.byKey.get(s.key) ?? this.byKey.set(s.key, []).get(s.key)!).push(s); }
    return this.byKey.get(key) ?? [];
  }
  limit(key: string, ch: GrChannel): number | null { return this.tired ? this.suggestLimit(key, ch) : null; }
  /** Best time over a whole segment, as a suggestion: how many people each basis and each local hour holds. */
  suggest(segment: string): GtSuggestion {
    const basis: Record<GtBasis, number> = { own: 0, group: 0, default: 0 }, hours = new Array<number>(24).fill(0), keys = this.G.members(segment);
    for (const k of keys) { const p = this.pick(this.G.contacts.get(k)!); basis[p.basis]++; hours[p.hour]!++; }
    return { label: "suggestion", people: keys.length, basis, hours };
  }
  /** Did best time help? The tenth sent at once beside the rest, judged only from the register's number of people in each. */
  compare(id: string): GtCompare {
    const out = { best: { sent: 0, opened: 0 }, now: { sent: 0, opened: 0 } }, got = new Set(this.G.sends.filter((s) => s.campaign === id && !s.test).map((s) => s.key));
    for (const e of this.G.entries) if (e.campaign === id && e.timed && got.has(e.key)) { const r = out[e.timed]; r.sent++; if (this.G.contacts.get(e.key)!.events.some((x) => x.kind === "opened" && x.campaign === id)) r.opened++; }
    const enough = out.best.sent >= GT.compare_min && out.now.sent >= GT.compare_min, bp = (r: { sent: number; opened: number }): number => Math.floor((r.opened * 10000 + Math.floor(r.sent / 2)) / r.sent);
    return { ...out, enough, lift: enough ? bp(out.best) - bp(out.now) : null };
  }
}
