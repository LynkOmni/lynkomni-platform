/** Ask a professional (CONNECT UPDATE 71.6 and 71.9; catalog/professionals.v1.json): professionals who choose to be found, and the
 *  hand-over of one question with the parts a business picks. The professional first sees only the question and the names of the parts and
 *  says a price; the parts open once the business agrees, for its chosen days, and close at once when it says so. Every opening is written
 *  down. A profession that needs a licence shows only where the register partner confirmed it (services/professionals.py), handed in as
 *  `licence`. Only agreed here, never paid here. Alone it needs no other service: parts are handed in as text. */
import { PROS } from "./pros.generated.js";
import { CHAT } from "./chat.generated.js";
import { mask } from "./chat.js";
import type { ChatRegister } from "./chat.js";
import { cmPrivate } from "./communitylive.js";
import { dayNumber, fromDayNumber } from "./books.js";

export type PflProfession = (typeof PROS.professions)[number]["id"];
export type PflKind = (typeof PROS.parts)[number];
export type PflState = (typeof PROS.states)[number];
/** The licence partner's answer for one profession in one country, or null when there is none. */
export interface PflLicence { checked: string; until: string }
export interface PflPage { pro: string; name: string; professions: PflProfession[]; about: string; countries: string[]; languages: string[]; shown: boolean }
/** One page as a business sees it: only the professions that may show in that country. */
export interface PflFound { readonly pro: string; readonly name: string; readonly about: string; readonly languages: readonly string[]; readonly professions: readonly { readonly id: PflProfession; readonly checked: string | null }[] }
export interface PflPart { kind: PflKind; title: string; lines: readonly string[] }
export interface PflCase { id: string; client: string; clientName: string; by: string; pro: string; profession: PflProfession; country: string; question: string; parts: readonly PflPart[]; days: number; asked: string; until: string; state: PflState; price: { minor: number; currency: string } | null; opens: string | null; looked: { day: string; who: string }[]; answer: string }
/** What the professional sees: never the parts themselves before the price is agreed, nor after they close. */
export interface PflForPro { readonly id: string; readonly clientName: string; readonly profession: PflProfession; readonly question: string; readonly titles: readonly string[]; readonly days: number; readonly until: string; readonly state: PflState; readonly price: PflCase["price"]; readonly answer: string; readonly openNow: boolean }
export type PflWhy = "role" | "form" | "private" | "hidden" | "licence" | "many" | "state" | "own" | "parts";
export type PflRes = { ok: true; id: string } | { ok: false; why: PflWhy };

const pflNo = (why: PflWhy): PflRes => ({ ok: false, why }), pflWords = (s: string): string[] => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const pflOf = (id: string) => PROS.professions.find((p) => p.id === id);
export const pflLicensed = (id: string): boolean => !!pflOf(id)?.licensed;
/** The professions that take a kind of question LynkAssist does not advise on. */
export const pflFor = (topic: string): PflProfession[] => PROS.professions.filter((p) => (p.topics as readonly string[]).includes(topic)).map((p) => p.id);

export class LiveProfessionals {
  readonly pages: PflPage[] = []; readonly reports: { pro: string; by: string; day: string }[] = [];
  private cases: PflCase[] = []; private n = 0;
  constructor(private today: () => string, private licence: (pro: string, profession: PflProfession, country: string) => PflLicence | null = () => null, private codeWords: () => readonly string[] = () => []) {}

  // ---- the page ----------------------------------------------------------------------------------------------------------------------
  /** A professional's own page, written and shown by the owner of that business. */
  show(pro: string, role: string, o: { name: string; professions: readonly string[]; about: string; countries: readonly string[]; languages: readonly string[] }): PflRes {
    if (role !== "owner") return pflNo("role");
    const about = o.about.trim(), countries = [...new Set(o.countries.map((c) => c.trim().toUpperCase()).filter(Boolean))], languages = [...new Set(o.languages.map((l) => l.trim()).filter(Boolean))], professions = [...new Set(o.professions)].filter((p): p is PflProfession => !!pflOf(p));
    if (!o.name.trim() || !professions.length || !about || about.length > PROS.about_most || !countries.length || countries.length > PROS.countries_most || countries.some((c) => !/^[A-Z]{2}$/.test(c)) || !languages.length) return pflNo("form");
    if (cmPrivate(about).length) return pflNo("private");
    const page: PflPage = { pro, name: o.name.trim(), professions, about, countries, languages, shown: true }, i = this.pages.findIndex((p) => p.pro === pro);
    if (i < 0) this.pages.push(page); else this.pages[i] = page; return { ok: true, id: pro };
  }
  /** Hidden at once; questions already sent stay with both sides. */
  hide(pro: string, role: string): PflRes { const p = this.pages.find((x) => x.pro === pro); if (role !== "owner") return pflNo("role"); if (!p?.shown) return pflNo("state"); p.shown = false; return { ok: true, id: pro }; }
  /** Which of a page's professions may show in this country today. */
  openIn(p: PflPage, country: string): { id: PflProfession; checked: string | null }[] { type Row = { id: PflProfession; checked: string | null };
    if (!p.countries.includes(country)) return []; const now = this.today();
    return p.professions.flatMap((id): Row[] => { if (!pflLicensed(id)) return [{ id, checked: null }]; const l = this.licence(p.pro, id, country); return l && l.until >= now ? [{ id, checked: l.checked }] : []; });
  }
  /** Professionals for these words in this country: most matching words first, then by name. */
  find(o: { country: string; words?: string; profession?: string; language?: string; not?: string }): PflFound[] {
    const q = [...new Set(pflWords(o.words ?? ""))], lang = (o.language ?? "").trim().toLowerCase();
    const hits = (p: PflPage): number => { const own = pflWords(`${p.name} ${p.about}`); return q.filter((w) => own.some((x) => x === w || (w.length > 2 && x.startsWith(w)))).length; };
    return this.pages.filter((p) => p.shown && p.pro !== o.not && (!lang || p.languages.some((l) => l.toLowerCase() === lang)))
      .map((p) => ({ p, may: this.openIn(p, o.country).filter((x) => !o.profession || x.id === o.profession), n: hits(p) })).filter((x) => x.may.length && (!q.length || x.n))
      .sort((a, b) => b.n - a.n || a.p.name.localeCompare(b.p.name)).slice(0, PROS.results_most).map(({ p, may }) => Object.freeze({ pro: p.pro, name: p.name, about: p.about, languages: Object.freeze([...p.languages]), professions: Object.freeze(may) }));
  }
  /** Reported once per business; the page stays until a person at LynkOmni decides. */
  report(by: string, pro: string): PflRes { if (!this.pages.some((p) => p.pro === pro) || this.reports.some((r) => r.pro === pro && r.by === by)) return pflNo("state"); this.reports.push({ pro, by, day: this.today() }); return { ok: true, id: pro }; }

  // ---- the hand-over -----------------------------------------------------------------------------------------------------------------
  /** What a part will hold when it goes: card numbers hidden, never more lines than allowed. */
  clean(p: PflPart): PflPart { return Object.freeze({ kind: p.kind, title: p.title, lines: Object.freeze(p.lines.slice(0, PROS.lines_most).map((l) => mask(CHAT as unknown as ChatRegister, l).text)) }); }
  /** What is typed: codes and passwords are hidden too. */
  private said(text: string): string { return mask(CHAT as unknown as ChatRegister, text.trim(), this.codeWords()).text; }
  send(c: { client: string; clientName: string; by: string; role: string; country: string }, o: { pro: string; profession: string; question: string; parts: readonly PflPart[]; days: number }): PflRes {
    this.tick(); if (!(PROS.sends as readonly string[]).includes(c.role)) return pflNo("role"); if (o.pro === c.client) return pflNo("own");
    const page = this.pages.find((p) => p.pro === o.pro && p.shown); if (!page) return pflNo("hidden");
    if (!this.openIn(page, c.country).some((x) => x.id === o.profession)) return pflNo("licence");
    const q = o.question.trim(); if (!q || q.length > PROS.text_most || !(PROS.days as readonly number[]).includes(o.days)) return pflNo("form");
    if (o.parts.some((p) => !(PROS.parts as readonly string[]).includes(p.kind) || !p.lines.length) || new Set(o.parts.map((p) => p.kind)).size !== o.parts.length) return pflNo("parts");
    if (this.cases.filter((x) => x.client === c.client && ["waiting", "priced", "open"].includes(x.state)).length >= PROS.open_most) return pflNo("many");
    const now = this.today(), id = `ask-${++this.n}`;
    this.cases.push({ id, client: c.client, clientName: c.clientName, by: c.by, pro: o.pro, profession: o.profession as PflProfession, country: c.country, question: this.said(q), parts: o.parts.map((p) => this.clean(p)), days: o.days, asked: now, until: fromDayNumber(dayNumber(now) + PROS.answer_days), state: "waiting", price: null, opens: null, looked: [], answer: "" });
    return { ok: true, id };
  }
  private one(id: string, side: "client" | "pro", who: string): PflCase | null { this.tick(); return this.cases.find((x) => x.id === id && x[side] === who) ?? null; }
  /** The professional says a price (nothing counts as free), or declines without one. */
  price(pro: string, id: string, price: { minor: number; currency: string } | null): PflRes {
    const c = this.one(id, "pro", pro); if (!c || c.state !== "waiting") return pflNo("state");
    if (!price) { this.shut(c, "declined"); return { ok: true, id }; }
    if (!Number.isSafeInteger(price.minor) || price.minor < 0 || !/^[A-Z]{3}$/.test(price.currency)) return pflNo("form");
    c.price = { ...price }; c.state = "priced"; c.until = fromDayNumber(dayNumber(this.today()) + PROS.answer_days); return { ok: true, id };
  }
  /** The business agrees to exactly the price it saw; only then do the parts open. */
  agree(client: string, role: string, id: string, seen: { minor: number; currency: string }): PflRes {
    if (!(PROS.sends as readonly string[]).includes(role)) return pflNo("role"); const c = this.one(id, "client", client);
    if (!c || c.state !== "priced" || c.price!.minor !== seen.minor || c.price!.currency !== seen.currency) return pflNo("state");
    const page = this.pages.find((p) => p.pro === c.pro); if (!page || !this.openIn(page, c.country).some((x) => x.id === c.profession)) return pflNo("licence");
    c.state = "open"; c.opens = this.today(); c.until = fromDayNumber(dayNumber(c.opens) + c.days); return { ok: true, id };
  }
  /** The professional opens the parts: written down every time; nothing outside the open days. */
  open(pro: string, who: string, id: string): readonly PflPart[] | null { const c = this.one(id, "pro", pro); if (!c || !["open", "answered"].includes(c.state)) return null; c.looked.push({ day: this.today(), who }); return c.parts; }
  /** The professional's own words. They may be added to while the parts are open. */
  answer(pro: string, id: string, text: string): PflRes {
    const c = this.one(id, "pro", pro), x = text.trim(); if (!c || !["open", "answered"].includes(c.state)) return pflNo("state"); if (!x || c.answer.length + x.length > PROS.text_most * 2) return pflNo("form");
    c.answer = c.answer ? `${c.answer}\n\n${this.said(x)}` : this.said(x); c.state = "answered"; return { ok: true, id };
  }
  /** The business closes it, at any time: the parts are gone at once and the answer stays. */
  close(client: string, role: string, id: string): PflRes { if (!(PROS.sends as readonly string[]).includes(role)) return pflNo("role"); const c = this.one(id, "client", client); if (!c || !["waiting", "priced", "open", "answered"].includes(c.state)) return pflNo("state"); this.shut(c, "closed"); return { ok: true, id }; }
  private shut(c: PflCase, state: PflState): void { c.state = state; c.parts = c.parts.map((p) => ({ ...p, lines: [] })); }
  /** The days: no answer in time ends a question, and the parts close on their last day. */
  tick(): void { const now = this.today(); for (const c of this.cases) if (c.until < now && ["waiting", "priced", "open", "answered"].includes(c.state)) this.shut(c, ["waiting", "priced"].includes(c.state) ? "expired" : "closed"); }
  /** The business's own questions, newest first, with who opened the parts and when. */
  mine(client: string): readonly PflCase[] { this.tick(); return this.cases.filter((c) => c.client === client).map((c) => Object.freeze({ ...c, looked: [...c.looked] })).reverse(); }
  forPro(pro: string): readonly PflForPro[] {
    this.tick(); return this.cases.filter((c) => c.pro === pro).map((c) => Object.freeze({ id: c.id, clientName: c.clientName, profession: c.profession, question: c.question, titles: c.parts.map((p) => p.title), days: c.days, until: c.until, state: c.state, price: c.price, answer: c.answer, openNow: c.state === "open" || c.state === "answered" })).reverse();
  }
}
