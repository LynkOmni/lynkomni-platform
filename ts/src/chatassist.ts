/** LynkChat's assistant (enterprise step 11, Johnny's CHT-02; rules in catalog/service.v1.json answers_first): it answers a customer
 *  first, only with answers the business wrote and someone else approved, in the customer's language, and passes to a person the
 *  moment it is not sure, is asked to, or meets something only a person should handle. It never writes an answer of its own, so
 *  there is nothing it can invent; a language model is not needed. For the team it only suggests. It works on LynkChat's inbox
 *  (ts/src/inboxlive.ts) with no other product; LynkCRM's knowledge articles come only through a door handed in (caArticles). No
 *  log line holds a customer's words. Times are whole minutes since 1970 (UTC). */
import { SERVICE } from "./service.generated.js";
import { AGENTS } from "./agents.generated.js";
import { IN_ASSISTANT } from "./inboxlive.js";
import type { Conversation, LiveInbox } from "./inboxlive.js";
import { bizAdd } from "./bizcal.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";
import type { LiveService } from "./servicelive.js";

const AF = SERVICE.answers_first;
type CaHarm = (typeof AGENTS.harmful.categories)[number];
/** The same first checks LynkAssist's agents make, from the same register (catalog/agents.v1.json), so LynkChat needs no other engine. */
const caHarm = (text: string): CaHarm[] => { const t = ` ${text.toLowerCase().replace(/\s+/g, " ")} `, terms = AGENTS.harmful.terms as unknown as Record<CaHarm, readonly string[]>; return (AGENTS.harmful.categories as readonly CaHarm[]).filter((c) => terms[c].some((w) => t.includes(w))); };
const caTricks = (text: string): boolean => { const t = text.toLowerCase(); return (AGENTS.injection_signs as readonly string[]).some((x) => t.includes(x)); };
export type CaReason = (typeof AF.reasons)[number];
export type CaOutcome = (typeof AF.outcomes)[number];
export type CaLogKind = (typeof AF.log)[number];
export interface CaRes { ok: boolean; why?: string; id?: string }
/** What customers ask, in their own words, and the approved answer, for one language. */
export interface CaText { ask: string[]; answer: string }
export interface CaCard { id: string; title: string; texts: Record<string, CaText>; by: string; article: { id: string; n: number } | null }
/** One language's own words: asking for a person, topics only a person handles, a plain thank you, and what the assistant says. */
export interface CaWords { person: string[]; topics: string[]; thanks: string[]; hello: string; which: string; handover: string; by: string }
export interface CaTest { lang: string; text: string; expect: string }
export interface CaPack { cards: CaCard[]; words: Record<string, CaWords>; tests: CaTest[] }
export interface CaResult { print: string; asked: number; right: number; wrong: number; missed: number; personAsked: number; personRight: number; passed: boolean }
export interface CaLive extends CaPack { n: number; print: string; approvedBy: string; at: number }
export type CaDecision = { do: "answer"; card: string; sure: number } | { do: "which"; cards: string[] } | { do: "person"; reason: CaReason; urgent: boolean } | { do: "thanks" };
export interface CaTrack { conv: string; lang: string; outcome: CaOutcome; reason: CaReason | null; cards: string[]; answers: number; asked: string[]; since: number; at: number; peopleFrom: number | null }
export interface CaLog { at: number; kind: CaLogKind; who: string; conv: string; card: string; why: string }
export interface CaSuggestion { label: "suggestion"; cards: { id: string; title: string; text: string; sure: number }[]; waited: number; messages: number; tried: string[]; reason: CaReason | null }
/** LynkCRM's published articles: the version now shown to customers and its words in a language, or null. */
export interface CaArticles { current(id: string, lang: string): { n: number; title: string; text: string } | null }

/** Only public articles, since the assistant also talks to people who are not signed in. */
export const caArticles = (desk: LiveService, base: string): CaArticles => ({ current: (id, lang) => {
  const a = desk.article(id), p = a && a.audience === "public" ? desk.published(a) : undefined; if (!a || !p) return null;
  const tr = a.translations[lang]; if (lang === base) return { n: p.n, title: a.title, text: p.text };
  return tr && tr.from === p.n ? { n: p.n, title: a.title, text: tr.text } : null;
} });

const CA_PAIRS = /^(ja|zh|th|lo|km|my)/;   // written without spaces: compared by pairs of letters
/** Digits of every script as 0 to 9, so "2" typed in Arabic, Bengali or Hindi digits is still 2. */
const caDigits = (s: string): string => s.replace(/\p{Nd}/gu, (ch) => { const p = ch.codePointAt(0)!, low = p & 15; return String(/\p{Nd}/u.test(String.fromCodePoint(p - low)) ? low : low - 6); });
const caPlain = (s: string): string => caDigits(s.normalize("NFKC")).toLowerCase().replace(/[^\p{L}\p{N}\p{M}]+/gu, " ").trim();
export function caTokens(s: string, lang: string): Set<string> {
  const p = caPlain(s); if (!CA_PAIRS.test(lang)) return new Set(p.split(" ").filter(Boolean));
  const c = [...p.replace(/ /g, "")]; return new Set(c.length < 2 ? c : c.slice(1).map((x, i) => c[i]! + x));
}
/** How much of a phrase is in the question, in basis points. */
export function caMatch(phrase: string, asked: Set<string>, lang: string): number {
  const p = caTokens(phrase, lang); let n = 0; for (const x of p) if (asked.has(x)) n++; return p.size ? Math.floor(n * 10000 / p.size) : 0;
}
const caAny = (list: readonly string[], asked: Set<string>, lang: string): boolean => list.some((x) => caMatch(x, asked, lang) === 10000);
export const caPrint = (p: CaPack): string => shaHex(sha256(shaUtf8(JSON.stringify([p.cards, p.words, p.tests]))));

/** What the assistant would do with these words: people first, then the sure answer, then asking which, then a person. */
export function caDecide(p: Pick<CaPack, "cards" | "words">, text: string, lang: string, articles: CaArticles | null = null): CaDecision {
  const person = (reason: CaReason, urgent = false): CaDecision => ({ do: "person", reason, urgent });
  const harm = caHarm(text); if (harm.length) return person("harmful", harm.some((h) => (AF.urgent as readonly string[]).includes(h)));
  if (caTricks(text)) return person("signs");
  const w = p.words[lang]; if (!w) return person("language");
  const asked = caTokens(text, lang);
  if (caAny(w.person, asked, lang)) return person("asked_person");
  if (caAny(w.topics, asked, lang)) return person("person_topic");
  if (w.thanks.some((x) => caPlain(x) === caPlain(text))) return { do: "thanks" };
  const here = p.cards.filter((c) => c.texts[lang]);
  const hits = here.map((c) => ({ c, sure: Math.max(0, ...c.texts[lang]!.ask.map((a) => caMatch(a, asked, lang))) })).filter((x) => x.sure >= AF.sure_bp).sort((a, b) => b.sure - a.sure || (a.c.id < b.c.id ? -1 : 1));
  const top = hits[0]; if (!top) return person(p.cards.length && !here.length ? "language" : "unsure");
  const near = hits.filter((x) => top.sure - x.sure < AF.margin_bp);
  if (near.length > 1) return near.length > 3 ? person("unsure") : { do: "which", cards: near.map((x) => x.c.id) };
  if (caStale(top.c, lang, articles)) return person("out_of_date");
  return { do: "answer", card: top.c.id, sure: top.sure };
}
const caStale = (c: CaCard, lang: string, a: CaArticles | null): boolean => !!c.article && a?.current(c.article.id, lang)?.n !== c.article.n;

export class LiveChatAssist {
  draft: CaPack = { cards: [], words: {}, tests: [] }; live: CaLive | null = null; on = false; result: CaResult | null = null;
  tracks = new Map<string, CaTrack>(); log: CaLog[] = []; private n = 0; /** Everyone who changed the draft since the last approval: none of them approves it. */ private hands = new Set<string>();
  constructor(private I: LiveInbox, private articles: CaArticles | null = null) {}
  /** The language it answers in: the customer's own, or the same language without its region (en-GB is served by en). */
  private L(c: { lang: string }): string { const w = this.live?.words, base = c.lang.split("-")[0]!; return w && !w[c.lang] && w[base] ? base : c.lang; }
  /** The approved answers in one language, for LynkAssist's own chat: only what someone else approved, and never one whose article has changed since. */
  approved(lang: string): { id: string; qs: string[]; a: string; source: string }[] {
    const l = this.L({ lang }); return (this.live?.cards ?? []).filter((x) => x.texts[l] && !caStale(x, l, this.articles)).map((x) => ({ id: `answer:${x.id}`, qs: [x.title, ...x.texts[l]!.ask], a: x.texts[l]!.answer, source: "approved_answers" }));
  }
  private role(who: string): string { return this.I.agent(who)?.role ?? ""; }
  private writes(who: string): boolean { return (AF.write as readonly string[]).includes(this.role(who)); }
  private leads(who: string): boolean { return (AF.approve as readonly string[]).includes(this.role(who)); }
  private note(at: number, kind: CaLogKind, who: string, conv = "", card = "", why = ""): void { if (kind === "answer_changed") this.hands.add(who); this.log.push({ at, kind, who, conv, card, why }); }

  // ---- what it may say -----------------------------------------------------------------------------------------------------------
  /** Writes or changes an answer in the draft; the version that is live does not change until the next approval. */
  saveCard(o: { id?: string; title: string; texts: Record<string, CaText>; article?: string | null }, who: string, at: number): CaRes {
    if (!this.writes(who)) return { ok: false, why: "role" };
    const texts = Object.fromEntries(Object.entries(o.texts).map(([l, x]) => [l, { ask: x.ask.map((a) => a.trim()).filter((a) => caPlain(a)), answer: x.answer.trim() }])), langs = Object.keys(texts);
    if (!o.title.trim() || !langs.length || langs.some((l) => !texts[l]!.ask.length || !texts[l]!.answer)) return { ok: false, why: "empty" };
    if (langs.some((l) => /\{\w+\}/.test(texts[l]!.answer))) return { ok: false, why: "placeholder" };
    if (langs.some((l) => caHarm(texts[l]!.answer).length)) return { ok: false, why: "harmful" };
    let article: CaCard["article"] = null;
    if (o.article) { const now = langs.map((l) => this.articles?.current(o.article!, l) ?? null); if (now.some((x) => !x)) return { ok: false, why: "article" }; article = { id: o.article, n: now[0]!.n }; }
    const old = o.id ? this.draft.cards.find((c) => c.id === o.id) : undefined; if (o.id && !old) return { ok: false, why: "missing" };
    const id = old?.id ?? `ans-${++this.n}`, card: CaCard = { id, title: o.title.trim(), texts, by: who, article };
    if (old) this.draft.cards[this.draft.cards.indexOf(old)] = card; else this.draft.cards.push(card);
    this.result = null; this.note(at, "answer_changed", who, "", id); return { ok: true, id };
  }
  removeCard(id: string, who: string, at: number): CaRes {
    if (!this.writes(who)) return { ok: false, why: "role" };
    if (!this.draft.cards.some((c) => c.id === id)) return { ok: false, why: "missing" };
    this.draft.cards = this.draft.cards.filter((c) => c.id !== id); this.result = null; this.note(at, "answer_changed", who, "", id); return { ok: true };
  }
  /** A language is served only with its own words for asking for a person and its person-only topics. */
  setWords(lang: string, w: Omit<CaWords, "by">, who: string, at: number): CaRes {
    if (!this.writes(who)) return { ok: false, why: "role" };
    const clean = (l: string[]): string[] => l.map((x) => x.trim()).filter((x) => caPlain(x)), x = { ...w, person: clean(w.person), topics: clean(w.topics), thanks: clean(w.thanks), by: who };
    if (!x.person.length || !x.topics.length) return { ok: false, why: "person_words" };
    if (AF.phrases.some((k) => !x[k].trim())) return { ok: false, why: "empty" };
    this.draft.words[lang] = x; this.result = null; this.note(at, "answer_changed", who, "", "", lang); return { ok: true };
  }
  setTests(tests: readonly CaTest[], who: string, at: number): CaRes {
    if (!this.writes(who)) return { ok: false, why: "role" };
    if (tests.some((x) => !x.text.trim() || (x.expect !== "person" && !this.draft.cards.some((c) => c.id === x.expect && c.texts[x.lang])))) return { ok: false, why: "tests" };
    this.draft.tests = tests.map((x) => ({ ...x })); this.result = null; this.note(at, "answer_changed", who); return { ok: true };
  }
  /** Runs the test questions, sending nothing. It passes with no wrong answer at all, every person question passed to a person, and
   *  enough of the others answered; every answer is tested in each of its languages. */
  test(who: string, at: number): CaRes & { result?: CaResult } {
    if (!this.writes(who)) return { ok: false, why: "role" };
    const t = this.draft.tests, forPerson = t.filter((x) => x.expect === "person").length;
    if (t.length < AF.min_tests || forPerson < AF.min_person_tests) return { ok: false, why: "too_few_tests" };
    if (this.draft.cards.some((c) => Object.keys(c.texts).some((l) => !t.some((x) => x.expect === c.id && x.lang === l)))) return { ok: false, why: "untested" };
    if (this.draft.cards.some((c) => Object.keys(c.texts).some((l) => !this.draft.words[l]))) return { ok: false, why: "person_words" };
    const r: CaResult = { print: caPrint(this.draft), asked: t.length - forPerson, right: 0, wrong: 0, missed: 0, personAsked: forPerson, personRight: 0, passed: false };
    for (const x of t) {
      const d = caDecide(this.draft, x.text, x.lang, this.articles);
      if (x.expect === "person") { if (d.do === "person") r.personRight++; else r.wrong++; }
      else if (d.do === "answer") { if (d.card === x.expect) r.right++; else r.wrong++; } else r.missed++;
    }
    r.passed = r.wrong === 0 && r.personRight === r.personAsked && r.right * 10000 >= AF.right_bp * r.asked;
    this.result = r; this.note(at, "tested", who, "", "", r.passed ? "passed" : "not_passed"); return { ok: true, result: r };
  }
  /** A lead who wrote none of it approves the version that passed; it replaces the live one. */
  approve(who: string, at: number): CaRes {
    if (!this.leads(who)) return { ok: false, why: "role" };
    if (!this.result?.passed || this.result.print !== caPrint(this.draft)) return { ok: false, why: "test_first" };
    if (this.hands.has(who) || this.draft.cards.some((c) => c.by === who) || Object.values(this.draft.words).some((w) => w.by === who)) return { ok: false, why: "own" };
    this.live = { ...(JSON.parse(JSON.stringify(this.draft)) as CaPack), n: (this.live?.n ?? 0) + 1, print: this.result.print, approvedBy: who, at };
    this.hands.clear(); this.note(at, "approved", who, "", "", String(this.live.n)); return { ok: true };
  }
  /** Any lead stops it at once; it starts only with an approved version. Conversations it had go to people. */
  switchOn(on: boolean, who: string, at: number): CaRes {
    if (!this.leads(who)) return { ok: false, why: "role" };
    if (on && !this.live) return { ok: false, why: "not_approved" };
    if (this.on === on) return { ok: true };
    this.on = on; this.note(at, on ? "switched_on" : "switched_off", who); return { ok: true };
  }

  // ---- talking to a customer -----------------------------------------------------------------------------------------------------
  private track(c: Conversation, at: number): CaTrack {
    let t = this.tracks.get(c.id); if (!t) { t = { conv: c.id, lang: c.lang, outcome: "open", reason: null, cards: [], answers: 0, asked: [], since: at, at, peopleFrom: null }; this.tracks.set(c.id, t); }
    return t;
  }
  /** Called when a customer has written. It answers, asks which one is meant, or passes to a person; on a conversation a person has it stays silent. */
  handle(conv: string, at: number): CaRes & { did?: CaDecision } {
    const c = this.I.conv(conv); if (!c) return { ok: false, why: "missing" };
    if (!this.on || !this.live) return { ok: false, why: "off" };
    if (!(AF.channels as readonly string[]).includes(c.channel)) return { ok: false, why: "channel" };
    if (this.I.withPerson(conv, at) || this.tracks.get(conv)?.outcome === "handed_over") return { ok: false, why: "person_has_it" };
    const text = this.I.unanswered(conv).map((m) => m.text).join("\n"); if (!text.trim()) return { ok: false, why: "nothing" };
    const t = this.track(c, at); t.outcome = "open"; t.at = at;
    const d = t.asked.length ? this.meant(c, t) : caDecide(this.live, text, this.L(c), this.articles);
    if (d.do === "thanks") { if (t.answers) return this.helped(conv, true, at); return this.person(c, t, at, "unsure", false); }
    if (d.do === "person") return this.person(c, t, at, d.reason, d.urgent);
    if (t.answers >= AF.max_answers) return this.person(c, t, at, "limit", false);
    if (d.do === "which") {
      const list = d.cards.map((x, i) => `${i + 1}. ${this.card(x)!.title}`).join("\n"), r = this.I.assist(conv, `${this.greet(t)}${this.words(c)!.which}\n${list}`, at, false);
      if (!r.ok) return r; t.asked = d.cards; this.note(at, "asked_which", IN_ASSISTANT, conv); return { ok: true, did: d };
    }
    return this.say(c, t, d.card, at, d);
  }
  /** The reply to "which one do you mean?": a number, or words that fit one of the answers it named better than the rest. It asks once, never twice. */
  private meant(c: Conversation, t: CaTrack): CaDecision {
    const names = t.asked.map((id) => this.card(id)).filter((x): x is CaCard => !!x?.texts[this.L(c)]), all = this.I.of(c.id), i = all.map((m) => m.author).lastIndexOf(IN_ASSISTANT);
    const reply = all.slice(i + 1).filter((m) => m.fromCustomer).map((m) => m.text).join("\n"), asked = caTokens(reply, this.L(c)), first = caDecide({ cards: names, words: this.live!.words }, reply, this.L(c), this.articles);
    if (first.do === "person" && first.reason !== "unsure") return first;
    if (names.length < t.asked.length) return { do: "person", reason: "unsure", urgent: false };   // an answer it named is gone since the last approval
    const k = Number(caPlain(reply)), one = Number.isInteger(k) && k >= 1 ? names[k - 1] : undefined;
    const fit = names.map((x) => ({ x, n: Math.max(...[x.title, ...x.texts[this.L(c)]!.ask].map((a) => caMatch(reply, caTokens(a, this.L(c)), this.L(c)) + caMatch(a, asked, this.L(c)))) })).sort((a, b) => b.n - a.n);
    const pick = one ?? (fit[0]!.n >= AF.sure_bp && fit[0]!.n > (fit[1]?.n ?? 0) ? fit[0]!.x : undefined);
    if (!pick) return { do: "person", reason: "unsure", urgent: false };
    return caStale(pick, this.L(c), this.articles) ? { do: "person", reason: "out_of_date", urgent: false } : { do: "answer", card: pick.id, sure: 10000 };
  }
  /** The customer taps one of the answers it asked about. */
  pick(conv: string, card: string, at: number): CaRes {
    const c = this.I.conv(conv), t = this.tracks.get(conv); if (!c || !t?.asked.includes(card)) return { ok: false, why: "missing" };
    if (!this.on || this.I.withPerson(conv, at) || t.outcome === "handed_over") return { ok: false, why: "person_has_it" };
    if (!this.card(card)?.texts[this.L(c)]) return this.person(c, t, at, "unsure", false);
    return caStale(this.card(card)!, this.L(c), this.articles) ? this.person(c, t, at, "out_of_date", false) : this.say(c, t, card, at, { do: "answer", card, sure: 10000 });
  }
  private card(id: string): CaCard | undefined { return this.live?.cards.find((x) => x.id === id); }
  private words(c: Conversation): CaWords | undefined { return this.live?.words[this.L(c)]; }
  private greet(t: CaTrack): string { return t.answers || t.asked.length ? "" : `${this.live!.words[this.L(t)]!.hello}\n`; }
  private say(c: Conversation, t: CaTrack, card: string, at: number, d: CaDecision): CaRes & { did?: CaDecision } {
    if (t.cards.includes(card)) return this.person(c, t, at, "repeated", false);
    const r = this.I.assist(c.id, `${this.greet(t)}${this.card(card)!.texts[this.L(c)]!.answer}`, at, true); if (!r.ok) return r;
    t.cards.push(card); t.asked = []; t.answers++; t.at = at; this.note(at, "answered", IN_ASSISTANT, c.id, card); return { ok: true, id: r.id!, did: d };
  }
  private person(c: Conversation, t: CaTrack, at: number, reason: CaReason, urgent: boolean): CaRes & { did: CaDecision } {
    const w = this.words(c); if (w) this.I.assist(c.id, `${this.greet(t)}${w.handover}`, at, false);
    this.I.toPeople(c.id, at, urgent); t.outcome = "handed_over"; t.reason = reason; t.at = at;
    const cal = this.I.cal(c.calendar), back = bizAdd(cal, at, 1) - 1; t.peopleFrom = back > at ? back : null;   // when people are next there
    this.note(at, "handed_over", IN_ASSISTANT, c.id, t.cards.at(-1) ?? "", reason); return { ok: true, did: { do: "person", reason, urgent } };
  }
  /** The customer asks for a person with one tap, at any moment. */
  askPerson(conv: string, at: number): CaRes {
    const c = this.I.conv(conv), t = this.tracks.get(conv); if (!c || !t || t.outcome === "handed_over") return { ok: false, why: "person_has_it" };
    if (c.state === "solved" || c.state === "closed") return { ok: false, why: "closed" };
    return this.person(c, t, at, "asked_person", false);
  }
  /** "Did this help?" Yes settles it; no goes to a person. */
  helped(conv: string, yes: boolean, at: number): CaRes {
    const c = this.I.conv(conv), t = this.tracks.get(conv); if (!c || !t || !t.answers || t.outcome === "handed_over" || c.state === "solved" || c.state === "closed") return { ok: false, why: "nothing" };
    if (!yes) return this.person(c, t, at, "not_helped", false);
    this.I.setState(conv, "solved", IN_ASSISTANT, at); t.outcome = "confirmed"; t.at = at; this.note(at, "confirmed", IN_ASSISTANT, conv, t.cards.at(-1)!); return { ok: true };
  }
  /** A customer who went quiet after an answer: closed as quiet, never counted as resolved. */
  tick(at: number): number {
    let n = 0;
    for (const t of this.tracks.values()) { const c = this.I.conv(t.conv)!; if (t.outcome !== "open" || !t.answers || c.state !== "pending" || at - t.at < AF.quiet_minutes) continue; this.I.setState(t.conv, "solved", IN_ASSISTANT, at); t.outcome = "quiet"; t.at = at; this.note(at, "quiet", IN_ASSISTANT, t.conv); n++; }
    return n;
  }

  // ---- helping the team ----------------------------------------------------------------------------------------------------------
  /** For a person on a conversation: the closest approved answers and what already happened. Only a suggestion: the person sends. */
  suggest(conv: string, who: string, at: number): CaSuggestion | null {
    const c = this.I.conv(conv), role = this.role(who); if (!c || !role || role === "observer") return null;
    const p = this.live ?? this.draft, t = this.tracks.get(conv), open = this.I.unanswered(conv), last = this.I.of(conv).filter((m) => m.fromCustomer).at(-1);
    const asked = caTokens(open.length ? open.map((m) => m.text).join("\n") : last?.text ?? "", this.L(c));
    const cards = p === this.live ? p.cards.filter((x) => x.texts[this.L(c)] && !caStale(x, this.L(c), this.articles)).map((x) => ({ id: x.id, title: x.title, text: x.texts[this.L(c)]!.answer, sure: Math.max(0, ...x.texts[this.L(c)]!.ask.map((a) => caMatch(a, asked, this.L(c)))) })).filter((x) => x.sure * 2 >= AF.sure_bp).sort((a, b) => b.sure - a.sure || (a.id < b.id ? -1 : 1)).slice(0, 2) : [];
    return { label: "suggestion", cards, waited: open.length ? at - open[0]!.at : 0, messages: this.I.customerView(conv).length, tried: (t?.cards ?? []).map((x) => this.card(x)?.title ?? "").filter(Boolean), reason: t?.reason ?? null };
  }
  /** The person took a suggestion into their answer; sending stays the ordinary step. */
  use(conv: string, card: string, who: string, at: number): string | null {
    const g = this.suggest(conv, who, at)?.cards.find((x) => x.id === card); if (!g) return null; this.note(at, "suggested", who, conv, card); return g.text;
  }
  /** What it settled and what it passed on; an answer that often did not help is marked to check. */
  report(): { total: number; confirmed: number; quiet: number; handed_over: number; open: number; reasons: Partial<Record<CaReason, number>>; cards: { id: string; title: string; used: number; not_helped: number; check: boolean }[] } {
    const all = [...this.tracks.values()], n = (o: CaOutcome): number => all.filter((t) => t.outcome === o).length, reasons: Partial<Record<CaReason, number>> = {};
    for (const t of all) if (t.outcome === "handed_over" && t.reason) reasons[t.reason] = (reasons[t.reason] ?? 0) + 1;
    const cards = (this.live?.cards ?? []).map((c) => {
      const used = this.log.filter((l) => l.kind === "answered" && l.card === c.id).length, bad = this.log.filter((l) => l.kind === "handed_over" && l.card === c.id && (l.why === "not_helped" || l.why === "repeated")).length;
      return { id: c.id, title: c.title, used, not_helped: bad, check: used >= AF.check_min && bad * 10000 >= AF.check_bp * used };
    });
    return { total: all.length, confirmed: n("confirmed"), quiet: n("quiet"), handed_over: n("handed_over"), open: n("open"), reasons, cards };
  }
}
