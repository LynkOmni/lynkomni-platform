/** LynkStock's supplier finder (section 7; catalog/sourcing.v1.json finder): suppliers who choose to be found, and buyers who ask them
 *  for a price. A supplier admin writes and shows the company's own profile (hidden until then); a buyer finds it by words and country
 *  and asks for one thing at a time; the supplier answers once or says it cannot. Ordered by matching words, then by name, never by
 *  money. Nothing else about either side is ever shown, and private contact details are refused before anything is kept. */
import { SOURCING } from "./sourcing.generated.js";
import { cmPrivate } from "./communitylive.js";
import { dayNumber, fromDayNumber } from "./books.js";
import type { LiveSupplierPortal, SuRes } from "./supportal.js";

const FI = SOURCING.finder;
export type FiState = (typeof FI.states)[number];
export interface FiProfile { reg: string; name: string; about: string; items: string[]; countries: string[]; shown: boolean; day: string }
export interface FiAsk { id: string; reg: string; buyer: string; what: string; qty: string; needed: string; day: string; until: string; state: FiState; answer: string }
/** What a supplier sees: its own profile and the questions sent to it. */
export interface FiSupplier { profile: FiProfile | null; asks: readonly FiAsk[] }
const fiWords = (s: string): string[] => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
/** A comma list, each once, in the order typed. */
export const fiList = (s: string): string[] => [...new Set(s.split(/[,،、，;\n]+/).map((x) => x.trim()).filter(Boolean))];

export class LiveFinder {
  readonly profiles: FiProfile[] = [];
  private asks: FiAsk[] = [];
  /** Who reported which profile, for a person at LynkOmni. */
  readonly reports: { reg: string; by: string; day: string }[] = [];
  private n = 0;
  constructor(private portal: LiveSupplierPortal, private today: () => string) {}

  /** The supplier writes its profile and shows it. */
  show(person: string, reg: string, o: { about: string; items: string; countries: string }): SuRes {
    const may = this.portal.allowed(person, reg, FI.writes, "profile", reg); if (!may.ok) return may;
    const about = o.about.trim(), items = fiList(o.items), countries = fiList(o.countries).map((c) => c.toUpperCase());
    if (!about || about.length > FI.about_most || !items.length || items.length > FI.items_most || !countries.length || countries.length > FI.countries_most
      || countries.some((c) => !/^[A-Z]{2}$/.test(c)) || cmPrivate(`${about}\n${items.join("\n")}`).length) return { ok: false, why: "su_why_profile" };
    const p: FiProfile = { reg, name: this.portal.src.reg(reg)!.name, about, items, countries, shown: true, day: this.today() }, i = this.profiles.findIndex((x) => x.reg === reg);
    if (i < 0) this.profiles.push(p); else this.profiles[i] = p;
    return { ok: true };
  }
  /** Hidden at once; what buyers already asked stays with both sides. */
  hide(person: string, reg: string): SuRes {
    const may = this.portal.allowed(person, reg, FI.writes, "profile", reg); if (!may.ok) return may;
    const p = this.profiles.find((x) => x.reg === reg); if (!p?.shown) return { ok: false, why: "su_why_state" };
    p.shown = false; return { ok: true };
  }
  /** Suppliers for these words and this country, best match first. Without words, by name. */
  find(words: string, country = ""): FiProfile[] {
    const q = [...new Set(fiWords(words))], c = country.trim().toUpperCase();
    const hits = (p: FiProfile): number => { const own = fiWords([p.name, p.about, ...p.items].join(" ")); return q.filter((w) => own.some((o) => o === w || (w.length > 2 && o.startsWith(w)))).length; };
    return this.profiles.filter((p) => p.shown && (!c || p.countries.includes(c))).map((p) => ({ p, n: hits(p) })).filter((x) => !q.length || x.n)
      .sort((a, b) => b.n - a.n || a.p.name.localeCompare(b.p.name)).slice(0, FI.results_most).map((x) => Object.freeze({ ...x.p }));
  }
  private close(): void { const now = this.today(); for (const a of this.asks) if (a.state === "waiting" && a.until < now) a.state = "expired"; }
  /** A buyer asks one supplier for a price. */
  ask(buyer: string, reg: string, o: { what: string; qty: string; needed: string }): SuRes {
    this.close();
    const what = o.what.trim(), now = this.today();
    if (!this.profiles.some((p) => p.reg === reg && p.shown)) return { ok: false, why: "su_why_state" };
    if (!what || what.length > FI.about_most || !o.qty.trim() || o.qty.length > 40 || cmPrivate(what).length || !/^\d{4}-\d\d-\d\d$/.test(o.needed) || fromDayNumber(dayNumber(o.needed)) !== o.needed || o.needed <= now) return { ok: false, why: "sa_why_ask" };
    const open = this.asks.filter((a) => a.buyer === buyer && a.state === "waiting");
    if (open.length >= FI.open_asks_most || open.some((a) => a.reg === reg && a.what === what)) return { ok: false, why: "sa_why_ask" };
    const a: FiAsk = { id: `ask-${++this.n}`, reg, buyer, what, qty: o.qty.trim(), needed: o.needed, day: now, until: fromDayNumber(dayNumber(now) + FI.answer_days), state: "waiting", answer: "" };
    this.asks.push(a); return { ok: true, id: a.id };
  }
  /** What this buyer asked, newest first. */
  asked(buyer: string): FiAsk[] { this.close(); return this.asks.filter((a) => a.buyer === buyer).map((a) => Object.freeze({ ...a })).reverse(); }
  /** The supplier's one answer; no words means it cannot supply this. */
  answer(person: string, id: string, words: string | null): SuRes {
    this.close();
    const a = this.asks.find((x) => x.id === id); if (!a) return { ok: false, why: "su_why_state" };
    const may = this.portal.allowed(person, a.reg, FI.answers, "answer", id); if (!may.ok) return may;
    if (a.state !== "waiting") return { ok: false, why: "su_why_state" };
    if (words !== null && (!words.trim() || words.length > FI.about_most || cmPrivate(words).length)) return { ok: false, why: "su_why_answer" };
    a.state = words === null ? "declined" : "answered"; a.answer = words?.trim() ?? ""; return { ok: true, id };
  }
  /** The supplier's own part, or nothing for anyone else. */
  forSupplier(person: string, reg: string): FiSupplier | null {
    if (!this.portal.allowed(person, reg, "view", "view", reg).ok) return null;
    this.close(); const p = this.profiles.find((x) => x.reg === reg);
    return Object.freeze({ profile: p ? Object.freeze({ ...p }) : null, asks: Object.freeze(this.asks.filter((a) => a.reg === reg).map((a) => Object.freeze({ ...a })).reverse()) });
  }
  /** Reported once per person; the profile stays until a person at LynkOmni decides. */
  report(by: string, reg: string): SuRes {
    if (!this.profiles.some((p) => p.reg === reg) || this.reports.some((r) => r.reg === reg && r.by === by)) return { ok: false, why: "su_why_state" };
    this.reports.push({ reg, by, day: this.today() }); return { ok: true };
  }
  /** A person at LynkOmni settles the reports: kept as it is, or taken off. */
  settle(reg: string, keep: boolean): SuRes {
    const p = this.profiles.find((x) => x.reg === reg); if (!p || !this.reports.some((r) => r.reg === reg)) return { ok: false, why: "su_why_state" };
    if (!keep) p.shown = false; this.reports.splice(0, this.reports.length, ...this.reports.filter((r) => r.reg !== reg)); return { ok: true };
  }
}
