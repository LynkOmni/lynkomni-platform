/** What a person looks after by themselves at their gate (GATE UPDATE, master blueprint 90; catalog/gate.v1.json "home"; the owner's rule
 *  of 29 December 2026, claude/lynkomni-options-lynkgate.md piece 2): visitors for any day and hours, a delivery, somebody who comes every
 *  week, a key for family, own and hired vehicles, a note for visitors, saying yes or no when somebody stands at the gate, and a parking
 *  space kept ahead. It stands on LiveMyGates and the site's own engine. A visitor is only ever shown as come or gone, never where. */
import { GATE_RULES } from "./gate.generated.js";
import type { GtHours } from "./gate.js";
import { gtMark, type GtAccount, type GtPass, type GtRes, type LiveGate } from "./gatelive.js";
import type { LiveMyGates } from "./gatemine.js";
import type { GsKind, LiveGateSpots } from "./gatespotslive.js";

const GHR = GATE_RULES.home, ghrNo = (why: string): GtRes => ({ ok: false, why }), GHR_DAY = 86_400;
export type HoKind = "visitor" | "delivery" | "weekly" | "family";
export interface HoVisit { kind: HoKind; name: string; plate?: string; /** The start of the day at the gate, in UTC seconds. */ day: number; from_min: number; to_min: number; /** For every week: the days of the week and for how many weeks. */ days?: number[]; weeks?: number; /** For a key: for how many days. */ long?: number }
/** Somebody stands at the gate without a pass and the guard asks. */
export interface HoAsk { id: string; site: string; name: string; host: string; by: string; t: number; state: "waiting" | "yes" | "no" | "no_answer"; pass: string | null }
/** What guards ask and people answer, for a whole site: the guard's phone and each person's phone read the same list. */
export class LiveGateAsks {
  asks: HoAsk[] = [];
  /** What each person wrote for their visitors; the guard reads it with the pass. */
  notes: Record<string, string> = {};
  /** What an owner or manager tells everybody who lives or works at a site; it goes by itself after its days. */
  told: { id: string; site: string; text: string; t: number; until: number; by: string }[] = [];
  private n = 0;
  constructor(public g: LiveGate) {}
  tell(site: string, text: string, days: number, by: string): GtRes { const r = this.g.people.find((p) => p.id === by)?.role; if (!r || !(GATE_RULES.roles.manage as readonly string[]).includes(r)) return ghrNo("not_allowed"); if (!text.trim()) return ghrNo("text_missing"); if (!(GATE_RULES.reports.tell_days as readonly number[]).includes(days)) return ghrNo("times"); const id = `ht${++this.n}`, t = this.g.now(); this.told.push({ id, site, text: text.trim().slice(0, GATE_RULES.reports.tell_max), t, until: t + days * GHR_DAY, by }); return { ok: true, id }; }
  untell(id: string, by: string): GtRes { const r = this.g.people.find((p) => p.id === by)?.role; if (!r || !(GATE_RULES.roles.manage as readonly string[]).includes(r)) return ghrNo("not_allowed"); this.told = this.told.filter((x) => x.id !== id); return { ok: true, id }; }
  toldNow(site: string): LiveGateAsks["told"] { const t = this.g.now(); this.told = this.told.filter((x) => t < x.until); return this.told.filter((x) => x.site === site).reverse(); }
  /** The guard asks; only people who are at the site as staff may. */
  ask(site: string, name: string, host: string, by: string): GtRes { const r = this.g.people.find((p) => p.id === by)?.role; if (!r || !(GATE_RULES.roles.booth as readonly string[]).includes(r)) return ghrNo("not_allowed"); if (!name.trim()) return ghrNo("name_missing"); if (!this.g.people.some((p) => p.id === host)) return ghrNo("no_person"); const id = `ho${++this.n}`; this.asks.push({ id, site, name: name.trim().slice(0, 60), host, by, t: this.g.now(), state: "waiting", pass: null }); return { ok: true, id }; }
  /** Nobody answered in time: that is never a yes. */
  tick(): void { const t = this.g.now(); for (const a of this.asks) if (a.state === "waiting" && t >= a.t + GHR.ask_s) a.state = "no_answer"; }
  /** Yes makes a pass for one visit today; the guard sees the answer at once. */
  answer(id: string, yes: boolean, me: string): GtRes { this.tick(); const a = this.asks.find((q) => q.id === id); if (!a || a.host !== me) return ghrNo("not_yours"); if (a.state !== "waiting") return ghrNo("too_late"); if (!yes) { a.state = "no"; return { ok: true, id }; } const g = this.g, end = (Math.floor((g.now() + g.offset) / GHR_DAY) + 1) * GHR_DAY - g.offset, r = g.invite({ kind: "visitor", site: a.site, name: a.name, from: g.now(), until: end }, me); if (!r.ok) return r; a.state = "yes"; a.pass = r.id!; return r; }
}

export class LiveGateHome {
  /** What visitors read at the gate, by host. */
  get notes(): Record<string, string> { return this.desk.notes; }
  /** Told when a visitor comes; the person's own switch. */
  tell = true;
  private seen: number;
  constructor(public m: LiveMyGates, public b: LiveGateSpots | null = null, public desk = new LiveGateAsks(m.g)) { this.seen = m.g.now(); }
  /** The start of a day at the gate, so many days from today. */
  dayStart(ahead = 0): number { const g = this.m.g; return (Math.floor((g.now() + g.offset) / GHR_DAY) + ahead) * GHR_DAY - g.offset; }

  // ---- passes
  visit(site: string, x: HoVisit): GtRes & { qr?: string } {
    const g = this.m.g, me = this.m.me, now = g.now(); if (!x.name.trim()) return ghrNo("name_missing"); if (x.plate?.trim() && !g.codeOf(x.plate)) return ghrNo("plate"); const plate = x.plate?.trim() ? { plate: x.plate } : {};
    if (x.kind === "family") { if (!(GHR.days as readonly number[]).includes(x.long ?? 0)) return ghrNo("times"); if (this.keys().length >= GHR.keys) return ghrNo("too_many"); return g.invite({ kind: "visitor", site, name: x.name, from: now, until: now + x.long! * GHR_DAY, entries: null, family: true, ...plate }, me); }
    const ok = (n: number): boolean => Number.isSafeInteger(n) && n >= 0 && n <= 1_440; if (!ok(x.from_min) || !ok(x.to_min) || x.to_min <= x.from_min) return ghrNo("times");
    if (x.kind === "weekly") { const days = [...new Set(x.days ?? [])].filter((d) => d >= 0 && d <= 6).sort(); if (!days.length || !(GHR.weeks as readonly number[]).includes(x.weeks ?? 0)) return ghrNo("times"); return g.invite({ kind: "visitor", site, name: x.name, from: now, until: now + x.weeks! * 7 * GHR_DAY, entries: null, weekly: { days, from_min: x.from_min, to_min: x.to_min } as GtHours, ...plate }, me); }
    const from = Math.max(now, x.day + x.from_min * 60), until = x.day + x.to_min * 60; if (until <= now) return ghrNo("times"); if (x.day > now + 366 * GHR_DAY) return ghrNo("times");
    return x.kind === "delivery" ? g.invite({ kind: "delivery", site, name: x.name, from, until, ...plate }, me) : plate.plate ? g.invite({ kind: "visitor", site, name: x.name, from, until, ...plate }, me) : this.m.invite(site, x.name, from, until);
  }
  /** Keys that still open. */
  keys(): GtPass[] { const t = this.m.g.now(); return this.m.invited().filter((p) => p.family && !p.cancelled && t < p.until); }

  // ---- being told, and saying yes or no
  /** Visitors who came in since the person last looked. */
  news(): { name: string; t: number }[] { return this.tell ? this.m.invited().flatMap((p) => p.used.filter((t) => t >= this.seen).map((t) => ({ name: p.name, t }))).sort((a, b) => a.t - b.t) : []; }
  read(): void { this.seen = this.m.g.now() + 1; }
  ask(site: string, name: string, by: string): GtRes { return this.desk.ask(site, name, this.m.me, by); }
  waiting(): HoAsk[] { this.desk.tick(); return this.desk.asks.filter((a) => a.state === "waiting" && a.host === this.m.me); }
  answer(id: string, yes: boolean): GtRes { return this.desk.answer(id, yes, this.m.me); }
  note(text: string): GtRes { const w = text.trim().slice(0, GHR.note_max); if (w) this.notes[this.m.me] = w; else delete this.notes[this.m.me]; return { ok: true }; }

  // ---- my vehicles
  private acc(account: string): GtAccount | undefined { return this.m.accounts().find((a) => a.id === account); }
  /** How many more vehicles this person may add by themselves here. */
  room(account: string): number { const a = this.acc(account); if (!a?.site) return 0; const g = this.m.g; return Math.max(0, (g.site(a.site)?.own_cars ?? GHR.own_cars) - a.plates.filter((c) => a.ends?.[c] === undefined || a.ends[c]! > g.now()).length); }
  /** A vehicle for good, or a hired or borrowed one for some days. */
  car(account: string, plate: string, days: number | null): GtRes {
    const g = this.m.g, a = this.acc(account); if (!a) return ghrNo("not_yours"); const c = g.codeOf(plate); if (!c) return ghrNo("plate"); if (days !== null && !(GHR.days as readonly number[]).includes(days)) return ghrNo("times"); this.tidy(a); if (g.accounts.some((q) => !q.closed && (q.site === null || q.site === a.site) && q.plates.includes(c))) return ghrNo("already_there"); if (!this.room(account)) return ghrNo("no_room");
    a.plates.push(c); a.marks = { ...(a.marks ?? {}), [c]: gtMark(plate) }; if (days !== null) a.ends = { ...(a.ends ?? {}), [c]: g.now() + days * GHR_DAY }; return { ok: true };
  }
  /** Hired cars whose days are over fall away. */
  private tidy(a: GtAccount): void { const t = this.m.g.now(); for (const [c, end] of Object.entries(a.ends ?? {})) if (end <= t) { a.plates = a.plates.filter((q) => q !== c); delete a.ends![c]; if (a.marks) delete a.marks[c]; } }
  cars(account: string): { i: number; mark: string; until: number | null }[] { const a = this.acc(account); if (!a) return []; this.tidy(a); return a.plates.map((c, i) => ({ i, mark: a.marks?.[c] ?? "", until: a.ends?.[c] ?? null })); }
  carGone(account: string, i: number): GtRes { const a = this.acc(account), c = a?.plates[i]; if (!a || !c) return ghrNo("not_yours"); a.plates.splice(i, 1); if (a.marks) delete a.marks[c]; if (a.ends) delete a.ends[c]; return { ok: true }; }

  // ---- a parking space kept ahead
  keep(site: string, kind: GsKind, day: number, from_min: number, hours: number, plate: string): GtRes {
    const t = this.m.g.now(), from = day + from_min * 60; if (!this.b) return ghrNo("no_spot"); if (!(GHR.book_hours as readonly number[]).includes(hours) || day > t + GHR.book_days * GHR_DAY || from + hours * 3_600 <= t) return ghrNo("times"); return this.b.book({ site, kind, from: Math.max(from, t), until: from + hours * 3_600, plate, who: this.m.me });
  }
  kept() { this.b?.tick(); return (this.b?.bookings ?? []).filter((x) => x.who === this.m.me && (x.state === "booked" || x.state === "here")).sort((a, b) => a.from - b.from); }
}
