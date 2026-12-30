/** Keeping track for LynkEssential (blueprint 85; catalog/essential.v1.json keep), on ts/src/essentiallive.ts: looking back, what one number
 *  cost, leaving a regular purchase out or changing it, reminders of a person's own, a bill paid elsewhere, a plan that ends, bills paid
 *  together, and the code on a paper bill. The same steps as services/essential_keep.py; nothing here is seen by anybody else. */
import { ESSENTIAL } from "./essential.generated.js";
import { esByMonth, esLookBack, esMonthOf, esNextDay, esPlansEnd, esRemindDay } from "./essential.js";
import type { EsEvery, EsRow2, EsServiceId, EsSign } from "./essential.js";
import type { EsBought, EsPurchase, EsQuote, EsRegular, LiveEssential } from "./essentiallive.js";

export interface EsReminder { id: string; name: string; every: EsEvery | "once"; first: number; n: number }
export class EssentialKeep {
  reminders: EsReminder[] = []; private readonly elsewhere = new Set<string>(); private n = 0;
  constructor(readonly k: LiveEssential, private readonly now: () => number) {}
  private get today(): number { return Math.floor(this.now() / 86400); }
  private rows(): EsRow2[] { return this.k.mine().filter((b) => b.who === this.k.who).map((b) => ({ id: b.id, service: b.quote.ask.service, detail: b.quote.ask.detail, total: b.quote.total, currency: b.quote.currency, at: b.at, state: b.state, delivered_at: b.delivered_at, days: this.k.providers.find((p) => p.id === b.quote.ask.provider)?.offers(b.quote.ask.service).find((o) => o.id === b.quote.ask.offer)?.days ?? null })); }
  months(): string[] { return [...new Set(this.rows().map((x) => esMonthOf(x.at)))].sort().reverse(); }
  back(month: string | null, service: string | null): { rows: EsPurchase[]; sums: [string, number][] } { const r = esLookBack(this.rows(), month, service); return { rows: r.ids.map((id) => this.k.buys.get(id)!), sums: r.sums }; }
  cost(saved: string): ReturnType<typeof esByMonth> { const s = this.k.saved.find((x) => x.id === saved); return s ? esByMonth(this.rows(), s.service, s.detail, esMonthOf(this.now())) : null; }
  ends(): { purchase: EsPurchase; day: number }[] { return esPlansEnd(this.rows(), this.today).map((x) => ({ purchase: this.k.buys.get(x.id)!, day: x.day })); }

  next(r: EsRegular): number { return esNextDay(r.first, r.every, r.n); }
  /** The next one is left out; the one after it stays as planned. */
  leaveOut(id: string): number | null { const r = this.k.regular.find((x) => x.id === id && x.on); if (!r) return null; r.n += 1; r.told = null; return this.next(r); }
  /** Another rhythm or limit; the next planned day stays and the limit is never below what it costs today. */
  change(id: string, every: EsEvery, most: number | null): boolean { const r = this.k.regular.find((x) => x.id === id && x.on), q = r && this.k.quote(r.ask); if (!r || !q || "refused" in q || most === null || !Number.isSafeInteger(most) || most < q.total) return false; const first = this.next(r); Object.assign(r, { first, n: 0, every, most, told: null }); return true; }

  remind(name: string, every: EsEvery | "once", first: number | null): "ok" | "name" | "day" | "full" {
    const n = name.trim(); if (!n || [...n].length > ESSENTIAL.keep.name) return "name"; if (first === null || !Number.isSafeInteger(first) || first < this.today) return "day"; if (this.reminders.length >= ESSENTIAL.keep.reminders) return "full"; this.reminders.push({ id: `n${++this.n}`, name: n, every, first, n: 0 }); return "ok";
  }
  day(r: EsReminder): number | null { return esRemindDay(r); }
  due(): EsReminder[] { return this.reminders.filter((r) => { const d = esRemindDay(r); return d !== null && d <= this.today; }); }
  /** Done for this time; days that were missed never come back one by one. */
  done(id: string): void { const r = this.reminders.find((x) => x.id === id); if (!r) return; r.n += 1; while (r.every !== "once" && esRemindDay(r)! <= this.today) r.n += 1; if (esRemindDay(r) === null) this.forget(id); }
  forget(id: string): void { this.reminders = this.reminders.filter((x) => x.id !== id); }

  bills(): ReturnType<LiveEssential["billsDue"]> { return this.k.billsDue().filter((d) => !this.elsewhere.has(`${d.saved.id}|${d.day}`)); }
  paidElsewhere(saved: string, day: number): void { this.elsewhere.add(`${saved}|${day}`); }
  /** Several bills with one yes: each its own payment and its own purchase. */
  together(quotes: readonly EsQuote[], key: string, confirmed: readonly EsSign[]): EsBought[] | { refused: "ask_again" | "currencies" | "same_again" } {
    if (!quotes.length || quotes.length > ESSENTIAL.keep.pay_together || new Set(quotes.map((q) => q.id)).size !== quotes.length) return { refused: "ask_again" }; if (new Set(quotes.map((q) => q.currency)).size !== 1) return { refused: "currencies" };
    if (new Set(quotes.map((q) => `${q.ask.service}|${q.ask.detail}`)).size !== quotes.length) return { refused: "same_again" }; return quotes.map((q) => this.k.buy(q.id, `${key}:${q.id}`, { confirmed }));
  }
  /** What the code on a paper bill says, only as a provider of the country reads it; null when none knows it. */
  read(text: string, country: string): { provider: string; service: EsServiceId; detail: string } | null { for (const p of this.k.providers) { if (!p.countries.includes(country)) continue; const r = p.reads?.(text.trim()); if (r && p.services.includes(r.service)) return { provider: p.id, ...r }; } return null; }
}
