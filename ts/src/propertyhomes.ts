/** The homes a business has to let, for anyone who looks (build section 9B; shop.lynkomni.com/(username)/homes; rules in
 *  catalog/property.v1.json links.homes), on LynkProperty's own ads, viewings and applications. Looking needs no account. It gives out the
 *  whole cost each month and only the neighbourhood; who lives there, who else applied and who reported is never given. */
import { PROPERTY } from "./property.generated.js";
import type { LiveAhead } from "./propertyahead.js";
import type { LivePropertyLinks, LkSpot } from "./propertylinks.js";
import type { LetRes, LiveProperty } from "./propertylive.js";

const PH = PROPERTY.links.homes, phNo = (why: string): LetRes => ({ ok: false, why });
export type PhReport = (typeof PH.reports)[number];
export interface PhHome { id: string; kind: string; area: number; rent: number; costs: { name: string; amount: number }[]; monthly: number; deposit: number; currency: string; from: string; words: string; hood: string; near: LkSpot | null }
export interface PhLook { kind?: string; /** The most a month, everything counted, in one currency. */ most?: { amount: number; currency: string } | null; by?: string }

export class LiveHomes {
  reports: { ad: string; person: string; why: PhReport; day: string }[] = [];
  /** report: hands it to LynkSafety, which gives its own number (LORPT-). */
  constructor(readonly h: LiveProperty, readonly ahead: LiveAhead, readonly links: LivePropertyLinks, private report_: (r: { ad: string; why: PhReport }) => string | null = () => null) {}
  private ad(id: string) { return this.links.adverts.find((a) => a.id === id && a.state === "up"); }
  home(id: string): PhHome | null { this.links.tidy(); const s = this.links.shown(id); return s ? { id, ...s } : null; }
  /** Cheapest first by what is really paid each month, one currency after another: two currencies are never compared. */
  list(look: PhLook = {}): PhHome[] {
    this.links.tidy(); const all = this.links.adverts.flatMap((a) => { const s = this.home(a.id); return s ? [s] : []; });
    return all.filter((x) => (!look.kind || x.kind === look.kind) && (!look.by || x.from <= look.by) && (!look.most || (x.currency === look.most.currency && x.monthly <= look.most.amount))).sort((a, b) => (a.currency < b.currency ? -1 : a.currency > b.currency ? 1 : a.monthly - b.monthly || (a.id < b.id ? -1 : 1)));
  }
  kinds(): string[] { return [...new Set(this.list().map((x) => x.kind))]; }

  // ---- viewings ----
  times(id: string): { id: string; from: number; to: number; video: boolean }[] { const a = this.ad(id), now = this.ahead.now(); return a ? this.ahead.views.filter((v) => v.unit === a.unit && !v.person && v.from >= now).map(({ id: x, from, to, video }) => ({ id: x, from, to, video: video === true })).sort((x, y) => x.from - y.from) : []; }
  book(person: string | null, id: string, view: string): LetRes {
    if (!person) return phNo("sign_in"); if (!this.times(id).some((t) => t.id === view)) return phNo("gone");
    if (this.mine(person).length >= PH.views_most && !this.mine(person).some((v) => v.ad === id)) return phNo("too_many"); return this.ahead.takeView(view, person);
  }
  back(person: string, view: string): LetRes { return this.ahead.leaveView(view, person); }
  /** A person's own viewings until each one ends, with the exact address: the place, the door and where it is. By video only the neighbourhood. */
  mine(person: string): { view: string; ad: string | null; from: number; to: number; where: string; spot: LkSpot | null; video: boolean }[] {
    const now = this.ahead.now(); return this.ahead.views.filter((v) => v.person === person && v.to > now).sort((a, b) => a.from - b.from).map((v) => { const u = this.h.unit(v.unit)!, w = this.links.where(v.unit, person); return { view: v.id, ad: this.links.adverts.find((a) => a.unit === v.unit && a.state === "up")?.id ?? null, from: v.from, to: v.to, where: v.video ? this.links.adverts.filter((a) => a.unit === v.unit).map((a) => this.home(a.id)?.hood ?? "").find(Boolean) ?? "" : `${this.h.place(u.place)!.name} · ${u.name}`, spot: w?.exact && !v.video ? { lat: w.lat, lon: w.lon } : null, video: v.video === true }; });
  }

  // ---- applying ----
  /** The same for everybody, set before anyone applies; null while the business takes no applications for it. */
  asks(id: string): readonly string[] | null { const a = this.ad(id); return a ? this.h.asks[a.unit] ?? null : null; }
  applied(person: string, id: string): { state: string; missing: string[] } | null { const a = this.ad(id), x = a && this.h.applied.filter((y) => y.unit === a.unit && y.person === person).at(-1); return x ? { state: x.state, missing: this.h.missing(x.id) } : null; }
  /** What the person can show is only ticked here: a number of an identity document is never typed into an application. */
  apply(person: string | null, id: string, shows: readonly string[]): LetRes { const a = this.ad(id), asks = this.asks(id); if (!person) return phNo("sign_in"); if (!a) return phNo("gone"); if (!asks) return phNo("not_open"); return this.h.apply(person, a.unit, Object.fromEntries(shows.filter((s) => asks.includes(s)).map((s) => [s, "✓"]))); }

  report(person: string | null, id: string, why: PhReport): LetRes {
    if (!person) return phNo("sign_in"); if (!this.ad(id)) return phNo("gone"); if (!(PH.reports as readonly string[]).includes(why)) return phNo("why"); if (this.reports.some((r) => r.ad === id && r.person === person)) return { ok: true };
    const no = this.report_({ ad: id, why }); this.reports.push({ ad: id, person, why, day: this.h.today() }); return { ok: true, ...(no ? { id: no } : {}) };
  }
}
