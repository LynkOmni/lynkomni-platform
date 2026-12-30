/** Settling in, and points for rent (build section 9B; catalog/property.v1.json start), on LynkProperty's own agreements and payments.
 *  LynkEssential pays the bills and LynkRewards keeps the points; both are doors handed in. What a tenant ticks is theirs alone. */
import { PROPERTY } from "./property.generated.js";
import type { LetLease, LetRes, LiveProperty } from "./propertylive.js";
import { letDays } from "./propertylive.js";

const HSR = PROPERTY.start, hsNo = (why: string): LetRes => ({ ok: false, why });
export type HsService = (typeof HSR.services)[number];
export type HsWay = (typeof HSR.ways)[number];
export interface HsLine { service: HsService; way: HsWay; company: string; note: string }
/** LynkRewards as a tenant's landlord runs it. `rent` stands for one payment and says nothing about when it was due. */
export interface HsPoints { ready: () => boolean; /** The programme counts in one currency only. */ currency: () => string; join: (person: string) => boolean; give: (rent: string, person: string, amount: number, day: string) => number; back: (rent: string, amount: number, day: string) => number; balance: (person: string) => number }

/** What of LynkRewards (ts/src/rewardslive.ts LiveRewards) is used, so that no other service's engine is brought in. */
export interface HsRewards { programme: { points?: unknown }; join: (person: string, name: string, yes: boolean, day: string) => { ok: boolean }; sale: (sale: string, person: string, total: number, day: string) => { points: number } | null; refund: (sale: string, amount: number, day: string) => number; balance: (person: string, day: string) => number }
export const hsPointsFrom = (R: () => HsRewards, today: () => string, currency: () => string): HsPoints => ({ ready: () => !!R().programme.points, currency, join: (p) => R().join(p, p, true, today()).ok, give: (rent, p, n, d) => R().sale(`rent-${rent}`, p, n, d)?.points ?? 0, back: (rent, n, d) => R().refund(`rent-${rent}`, n, d), balance: (p) => R().balance(p, today()) });

export class LiveHomeStart {
  lines: Record<string, HsLine[]> = {}; private ticks = new Map<string, Set<HsService>>(); on: Record<string, { by: string; day: string }> = {}; private yes = new Map<string, string>(); private given = new Map<string, "given" | "back">();
  constructor(readonly h: LiveProperty, private points: HsPoints | null = null) {}

  // ---- power, water, gas and internet ----
  set(by: string, place: string, l: { service: HsService; way: HsWay; company?: string; note?: string }): LetRes {
    if (!this.h.can(by, HSR.set)) return hsNo("not_allowed"); if (!this.h.place(place)) return hsNo("place"); if (!(HSR.services as readonly string[]).includes(l.service) || !(HSR.ways as readonly string[]).includes(l.way)) return hsNo("start_way"); const company = (l.company ?? "").trim(), note = (l.note ?? "").trim(); if (l.way === "yours" && !company) return hsNo("start_company"); if (company.length > HSR.company_most || note.length > HSR.note_most) return hsNo("too_long");
    const rest = (this.lines[place] ?? []).filter((x) => x.service !== l.service); this.lines[place] = [...rest, { service: l.service, way: l.way, company: l.way === "yours" ? company : "", note }].sort((a, b) => HSR.services.indexOf(a.service) - HSR.services.indexOf(b.service)); return { ok: true };
  }
  drop(by: string, place: string, service: HsService): LetRes { if (!this.h.can(by, HSR.set)) return hsNo("not_allowed"); const l = this.lines[place] ?? []; if (!l.some((x) => x.service === service)) return hsNo("nothing_waiting"); this.lines[place] = l.filter((x) => x.service !== service); return { ok: true }; }
  /** What a tenant finds when they move in, for as long as moving in lasts, or until all of it is done. */
  list(person: string, l: LetLease): (HsLine & { done: boolean })[] {
    if (!l.tenants.includes(person) || !l.signed[person] || this.h.state(l) === "ended" || l.notice || letDays(l.from, this.h.today()) > PROPERTY.tenant.begin_days) return []; const t = this.ticks.get(`${person}|${l.id}`); return (this.lines[this.h.placeOf(l).id] ?? []).map((x) => ({ ...x, done: x.way === "in_rent" || !!t?.has(x.service) }));
  }
  tick(person: string, l: LetLease, service: HsService): LetRes { if (!this.list(person, l).some((x) => x.service === service && x.way === "yours")) return hsNo("nothing_waiting"); const k = `${person}|${l.id}`, t = this.ticks.get(k) ?? new Set<HsService>(); if (!t.delete(service)) t.add(service); this.ticks.set(k, t); return { ok: true }; }

  // ---- points for rent ----
  offer(by: string, place: string, on: boolean): LetRes { if (!this.h.can(by, HSR.set)) return hsNo("not_allowed"); if (!this.h.place(place)) return hsNo("place"); if (on && !this.points?.ready()) return hsNo("no_points"); if (on && this.points!.currency() !== this.h.place(place)!.currency) return hsNo("points_currency"); if (on) this.on[place] ??= { by, day: this.h.today() }; else delete this.on[place]; return { ok: true }; }
  offered(l: LetLease): boolean { return !!this.on[this.h.placeOf(l).id] && !!this.points?.ready() && this.h.state(l) !== "ended"; }
  joined(person: string, l: LetLease): boolean { return this.yes.has(`${person}|${l.id}`); }
  join(person: string, l: LetLease, yes: boolean): LetRes { const k = `${person}|${l.id}`; if (!yes) { this.yes.delete(k); return { ok: true }; } if (!l.tenants.includes(person) || !this.offered(l)) return hsNo("not_allowed"); if (!this.points!.join(person)) return hsNo("no_points"); if (!this.yes.has(k)) this.yes.set(k, this.h.today()); return { ok: true }; }
  balance(person: string): number { return this.points?.balance(person) ?? 0; }
  /** Each confirmed payment once, from the day its person said yes; one that went back takes its points back. */
  carry(): number {
    let n = 0; const P = this.points; if (!P?.ready()) return 0;
    for (const p of this.h.pays) { const l = this.h.lease(p.lease), was = this.given.get(p.id); if (!l) continue; if (was === "given" && p.state === "failed") { P.back(p.id, p.amount, this.h.today()); this.given.set(p.id, "back"); n++; continue; } const since = this.yes.get(`${p.by}|${p.lease}`); if (was || p.state !== "confirmed" || !since || p.day < since || !this.offered(l)) continue; P.give(p.id, p.by, p.amount, this.h.today()); this.given.set(p.id, "given"); n++; }
    return n;
  }
}
