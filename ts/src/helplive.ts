/** LynkFAQ (build section 6; rules in catalog/help.v1.json, read through ts/src/help.generated.ts). Every help article is kept once and
 *  read by the help pages, LynkAssist and the offline pack. An article shows only when published, inside its days and for the reader's
 *  audience. The writer never approves their own article; money and safety articles also need the claims reviewer. Facts ({fact:name})
 *  are filled when an article is drawn; an unknown fact or a typed amount of money stops publishing. Search finds close words; an answer
 *  is the article's own best sentences, word for word. Was this helpful? takes one answer per person per version, hidden below 5.
 *  Searches that found nothing are kept only as totals by words and language. Days are YYYY-MM-DD. A refusal's why is a short code. */
import { HELP_RULES } from "./help.generated.js";

export type HlpAudience = (typeof HELP_RULES.audiences)[number];
export type HlpKind = keyof typeof HELP_RULES.kinds;
export type HlpState = (typeof HELP_RULES.states)[number];
export type HlpRole = keyof typeof HELP_RULES.roles;
export type HlpReason = (typeof HELP_RULES.helpful.reasons)[number];
export interface HlpRes { ok: boolean; why?: string; id?: string }
export interface HlpText { title: string; summary: string; body: string[] }
export interface HlpArticle extends HlpText { id: string; kind: HlpKind; service: string; audience: HlpAudience; side: (typeof HELP_RULES.sides)[number]; version: number; state: HlpState;
  writer: string; approvals: string[]; publish: string; end: string; reviewed: string }
export interface HlpReader { account: string; signedIn: boolean; businessStaff: boolean; partner: boolean; staff: boolean }
export type HlpTopic = (typeof HELP_RULES.topics)[number];
/** The topic of an article of the register, or hardware for a page made from the driver register (hw_); an article written later shows under support until it is listed. */
export const hlpTopic = (id: string): HlpTopic => id.startsWith("hw_") ? "hardware" : HELP_RULES.articles.find((a) => a.id === id)?.topic ?? "support";
export interface HlpHit { id: string; score: number; title: string; summary: string }
export interface HlpAnswer { id: string; title: string; sentences: string[] }

const hlpDayOk = (d: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(d) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;
const hlpAddDays = (d: string, n: number): string => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
// marks (\p{M}) belong to their word: vowel signs in Tamil, Bengali, Devanagari and Thai never cut a word in two
const hlpClean = (s: string): string => Array.from(s ?? "").map((c) => (/[\p{L}\p{M}\p{N}]/u.test(c) ? c.toLowerCase() : " ")).join("");
/** The words of a text that carry meaning (min_word letters or more), in any script. */
const HLP_UNSPACED = /[\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
interface HlpSegmenter { segment(s: string): Iterable<{ segment: string; isWordLike?: boolean }> }
const hlpFinder: HlpSegmenter | null = (() => { const S = (Intl as unknown as { Segmenter?: new (l?: string, o?: { granularity: string }) => HlpSegmenter }).Segmenter; return S ? new S(undefined, { granularity: "word" }) : null; })();
export const hlpWords = (s: string): string[] => {
  const out: string[] = [], S = HELP_RULES.search;
  for (const run of hlpClean(s).split(/\s+/)) {
    if (run === "") continue;
    if (!HLP_UNSPACED.test(run)) { if (Array.from(run).length >= S.min_word) out.push(run); continue; }
    // writing without spaces: the device's own word finder; without one, the whole run is one word, as before
    const parts = hlpFinder ? Array.from(hlpFinder.segment(run)).filter((g) => g.isWordLike !== false).map((g) => g.segment) : [run];
    for (const w of parts) if (Array.from(w).length >= S.min_word_unspaced) out.push(w);
  }
  return out;
};
/** How close two words are: the same (3), one begins the other (2), the same first four letters (1). */
export function hlpClose(a: string, b: string): number {
  if (a === b) return 3;
  if (a.startsWith(b) || b.startsWith(a)) return 2;
  const x = Array.from(a), y = Array.from(b);
  return x.length >= 4 && y.length >= 4 && x.slice(0, 4).join("") === y.slice(0, 4).join("") ? 1 : 0;
}
/** For each asked word, its closest word in the text, added up. */
export function hlpScore(asked: readonly string[], text: string): number {
  const words = hlpWords(text); let total = 0;
  for (const q of asked) { let best = 0; for (const w of words) { const c = hlpClose(q, w); if (c > best) best = c; if (best === 3) break; } total += best; }
  return total;
}
/** The sentences of a paragraph, kept word for word. */
export const hlpSentences = (p: string): string[] => (p.match(/[^.!?。！？।]+[.!?。！？।]*/gu) ?? []).map((s) => s.trim()).filter((s) => s !== "");
/** The facts an article names, in the order first met. */
export function hlpFacts(a: HlpText): string[] { const out: string[] = []; for (const t of [a.title, a.summary, ...a.body]) for (const m of t.matchAll(/\{fact:([a-z][a-z0-9_]*)\}/g)) if (!out.includes(m[1]!)) out.push(m[1]!); return out; }
/** A typed amount of money: a currency sign or a three-letter code beside a number. */
export const hlpTypedMoney = (t: string): boolean => /[$€£¥₦₹]\s?\d|\d\s?[$€£¥₦₹]|\b[A-Z]{3}\s?\d[\d,.]*\b|\b\d[\d,.]*\s?[A-Z]{3}\b/.test(t);
/** A text with its facts filled in; a fact that is not known stays as it was written. */
export const hlpFill = (t: string, facts: Readonly<Record<string, string>>): string => t.replace(/\{fact:([a-z][a-z0-9_]*)\}/g, (all, k: string) => facts[k] ?? all);

export class LiveHelp {
  readonly articles: HlpArticle[] = [];
  private live = new Map<string, HlpArticle>();                                        // the published version readers keep while its next one is written
  private votes = new Map<string, { yes: boolean; reason: HlpReason | "" }>();       // account|id|version
  private missed = new Map<string, number>();                                          // lang|words
  /** staff: who holds which role; facts: the registers' values by name, filled when an article is drawn. */
  constructor(private readonly staff: Readonly<Record<string, HlpRole>>, private readonly facts: Readonly<Record<string, string>>) {}

  can(who: string, right: string): boolean { const r = this.staff[who]; return r !== undefined && (HELP_RULES.roles[r] as readonly string[]).includes(right); }
  get(id: string): HlpArticle | undefined { return this.articles.find((a) => a.id === id); }
  private textOk(x: HlpText): boolean { return x.title.trim() !== "" && x.summary.trim() !== "" && x.body.length > 0 && x.body.every((p) => p.trim() !== ""); }

  /** A new article is a draft. Writing an article that exists makes its next version, back in draft. */
  write(who: string, x: HlpText & { id: string; kind: HlpKind; service: string; audience: HlpAudience; side?: HlpArticle["side"] }): HlpRes {
    if (!this.can(who, "write")) return { ok: false, why: "role" };
    if (!/^[a-z][a-z0-9_]*$/.test(x.id)) return { ok: false, why: "id" };
    if (!(x.kind in HELP_RULES.kinds)) return { ok: false, why: "kind" };
    if (!(HELP_RULES.audiences as readonly string[]).includes(x.audience)) return { ok: false, why: "audience" };
    if (!this.textOk(x)) return { ok: false, why: "text" };
    const old = this.get(x.id), body = x.body.map((p) => p.trim());
    const next: HlpArticle = { id: x.id, kind: x.kind, service: x.service, audience: x.audience, side: x.side ?? "both", title: x.title.trim(), summary: x.summary.trim(), body,
      version: old ? old.version + 1 : 1, state: "draft", writer: who, approvals: [], publish: "", end: "", reviewed: "" };
    if (old) { if (!(HELP_RULES.moves[old.state] as readonly string[]).includes("draft") && old.state !== "draft") return { ok: false, why: "move" }; if (old.state === "published") this.live.set(x.id, old); this.articles[this.articles.indexOf(old)] = next; }
    else this.articles.push(next);
    return { ok: true, id: x.id };
  }
  private step(id: string, to: HlpState): HlpArticle | null { const a = this.get(id); return a && (HELP_RULES.moves[a.state] as readonly string[]).includes(to) ? a : null; }
  submit(who: string, id: string): HlpRes {
    if (!this.can(who, "submit")) return { ok: false, why: "role" };
    const a = this.step(id, "in_review"); if (!a) return { ok: false, why: this.get(id) ? "move" : "missing" };
    a.state = "in_review"; return { ok: true, id };
  }
  /** Never by the writer. A money or safety article is approved only when an editor and the claims reviewer have both agreed. */
  approve(who: string, id: string): HlpRes {
    if (!this.can(who, "approve")) return { ok: false, why: "role" };
    const a = this.get(id); if (!a) return { ok: false, why: "missing" };
    if (a.state !== "in_review") return { ok: false, why: "move" };
    if (a.writer === who) return { ok: false, why: "own" };
    if (a.approvals.includes(who)) return { ok: false, why: "twice" };
    a.approvals.push(who);
    const roles = a.approvals.map((w) => this.staff[w]);
    const enough = (HELP_RULES.two_people.kinds as readonly string[]).includes(a.kind) ? roles.includes("editor") && roles.includes("claims_reviewer") : roles.includes("editor") || roles.includes("claims_reviewer");
    if (enough) a.state = "approved";
    return { ok: true, id };
  }
  /** Published from a day (today when none is given) to an end day (none: no end). Every fact must be known and no money typed. */
  /** Sent back to its writer, by somebody who may approve it. */
  sendBack(who: string, id: string): HlpRes { const a = this.get(id); if (!this.can(who, "approve")) return { ok: false, why: "role" }; if (a?.state !== "in_review") return { ok: false, why: a ? "move" : "missing" }; if (a.writer === who) return { ok: false, why: "own" }; a.approvals = []; a.state = "draft"; return { ok: true, id }; }
  publish(who: string, id: string, today: string, from = "", end = ""): HlpRes {
    if (!this.can(who, "publish")) return { ok: false, why: "role" };
    const a = this.step(id, "published"); if (!a) return { ok: false, why: this.get(id) ? "move" : "missing" };
    const start = from || today;
    if (!hlpDayOk(today) || !hlpDayOk(start) || start < today || (end !== "" && (!hlpDayOk(end) || end < start))) return { ok: false, why: "day" };
    if (hlpFacts(a).some((f) => !(f in this.facts))) return { ok: false, why: "fact" };
    if ([a.title, a.summary, ...a.body].some(hlpTypedMoney)) return { ok: false, why: "typed" };
    if (start === today) this.live.delete(id);
    a.state = "published"; a.publish = start; a.end = end; a.reviewed = today;
    return { ok: true, id };
  }
  retire(who: string, id: string): HlpRes {
    if (!this.can(who, "retire")) return { ok: false, why: "role" };
    if (this.live.delete(id) && this.get(id)!.state !== "published") return { ok: true, id };      // the version readers see is taken away; the draft stays a draft
    const a = this.step(id, "retired"); if (!a) return { ok: false, why: this.get(id) ? "move" : "missing" };
    a.state = "retired"; return { ok: true, id };
  }
  /** Still right: an editor confirms a published article on a day, which starts its review time again. */
  confirm(who: string, id: string, today: string): HlpRes {
    if (!this.can(who, "publish")) return { ok: false, why: "role" };
    const a = this.get(id); if (!a || a.state !== "published" || !hlpDayOk(today)) return { ok: false, why: a ? "move" : "missing" };
    a.reviewed = today; return { ok: true, id };
  }
  /** Published articles past their review day, soonest first. */
  reviewDue(today: string): { id: string; due: string }[] {
    return this.articles.map((a) => (a.state === "published" ? a : this.live.get(a.id))).filter((a): a is HlpArticle => a !== undefined).map((a) => ({ id: a.id, due: hlpAddDays(a.reviewed, HELP_RULES.kinds[a.kind]) })).filter((x) => x.due < today).sort((x, y) => x.due.localeCompare(y.due));
  }

  /** The version readers have on a day: the newest once it is published and its day has come, otherwise the one before it. */
  private shown(id: string, today: string): HlpArticle | undefined { const a = this.get(id); return a && a.state === "published" && a.publish <= today ? a : this.live.get(id) ?? a; }
  private onDay(today: string): HlpArticle[] { return this.articles.map((a) => this.shown(a.id, today)!); }
  private allowed(a: HlpArticle, r: HlpReader): boolean {
    return a.audience === "everyone" || (a.audience === "signed_in" && r.signedIn) || (a.audience === "business_staff" && r.businessStaff) || (a.audience === "partners" && r.partner) || (a.audience === "lynkomni_staff" && r.staff);
  }
  /** What this reader may read today. */
  visible(a: HlpArticle, r: HlpReader, today: string): boolean { return a.state === "published" && a.publish <= today && (a.end === "" || today <= a.end) && this.allowed(a, r); }
  /** An article as the reader sees it, facts filled; nothing when it is not theirs to read. */
  read(id: string, r: HlpReader, today: string): (HlpText & { id: string; version: number }) | null {
    const a = this.shown(id, today); if (!a || !this.visible(a, r, today)) return null;
    return { id: a.id, version: a.version, title: hlpFill(a.title, this.facts), summary: hlpFill(a.summary, this.facts), body: a.body.map((p) => hlpFill(p, this.facts)) };
  }
  list(r: HlpReader, today: string, service = ""): HlpArticle[] { return this.onDay(today).filter((a) => this.visible(a, r, today) && (service === "" || a.service === service)); }

  /** Search: only what the reader may read. A search that finds nothing is counted by its words and language, never by who asked. */
  search(r: HlpReader, question: string, today: string, lang: string): HlpHit[] {
    const asked = [...new Set(hlpWords(question))];
    if (asked.length === 0) return [];
    const S = HELP_RULES.search, hits: HlpHit[] = [];
    for (const a of this.onDay(today)) {
      if (!this.visible(a, r, today)) continue;
      const t = this.read(a.id, r, today)!;
      const score = S.title * hlpScore(asked, t.title) + S.summary * hlpScore(asked, t.summary) + S.body * hlpScore(asked, t.body.join(" "));
      if (score >= S.min_score) hits.push({ id: a.id, score, title: t.title, summary: t.summary });
    }
    hits.sort((x, y) => y.score - x.score || x.id.localeCompare(y.id));
    if (hits.length === 0) { const k = `${lang}|${[...asked].sort().join(" ")}`; this.missed.set(k, (this.missed.get(k) ?? 0) + 1); }
    return hits.slice(0, S.max_hits);
  }
  /** Would this question find anything? Asked by LynkOmni itself, so it is never counted as a person's search. */
  covers(r: HlpReader, question: string, today: string): boolean { const kept = new Map(this.missed), hit = this.search(r, question, today, "").length > 0; this.missed = kept; return hit; }
  /** The answer: the best sentences of the best article, word for word, in their own order; nothing below the least score. */
  answer(r: HlpReader, question: string, today: string, lang: string): HlpAnswer | null {
    const top = this.search(r, question, today, lang)[0];
    if (!top || top.score < HELP_RULES.answer.min_score) return null;
    const t = this.read(top.id, r, today)!, asked = [...new Set(hlpWords(question))];
    const all = [t.summary, ...t.body].flatMap(hlpSentences).map((s, i) => ({ s, i, n: hlpScore(asked, s) })).filter((x) => x.n > 0);
    const best = [...all].sort((x, y) => y.n - x.n || x.i - y.i).slice(0, HELP_RULES.answer.sentences).sort((x, y) => x.i - y.i);
    // the title matched but no sentence did: the article's own summary is the answer
    const said = best.length ? best.map((x) => x.s) : hlpSentences(t.summary).slice(0, HELP_RULES.answer.sentences);
    return said.length ? { id: t.id, title: t.title, sentences: said } : null;
  }

  /** Was this helpful? One answer per person per version; No carries its reason. */
  helpful(r: HlpReader, id: string, yes: boolean, reason: string, today: string): HlpRes {
    const a = this.shown(id, today); if (!a || !this.visible(a, r, today)) return { ok: false, why: "missing" };
    if (r.account === "") return { ok: false, why: "account" };
    if (!yes && !(HELP_RULES.helpful.reasons as readonly string[]).includes(reason)) return { ok: false, why: "reason" };
    const k = `${r.account}|${id}|${a.version}`;
    if (this.votes.has(k)) return { ok: false, why: "twice" };
    this.votes.set(k, { yes, reason: yes ? "" : (reason as HlpReason) });
    return { ok: true, id };
  }
  answered(account: string, id: string, today = ""): boolean { const a = today ? this.shown(id, today) : this.get(id); return !!a && this.votes.has(`${account}|${id}|${a.version}`); }
  /** Totals for the article's current version; nothing at all below 5 answers. */
  totals(id: string): { yes: number; no: number; reasons: Record<string, number> } | null {
    const a = this.get(id); if (!a) return null;
    let yes = 0, no = 0; const reasons: Record<string, number> = {};
    for (const [k, v] of this.votes) if (k.endsWith(`|${id}|${a.version}`)) { if (v.yes) yes += 1; else { no += 1; reasons[v.reason] = (reasons[v.reason] ?? 0) + 1; } }
    return yes + no < HELP_RULES.helpful.hide_below ? null : { yes, no, reasons };
  }
  /** Searches that found nothing, as totals from 5 up, most asked first. */
  gaps(lang: string): { words: string; n: number }[] {
    return [...this.missed].filter(([k, n]) => k.startsWith(`${lang}|`) && n >= HELP_RULES.gaps.show_from).map(([k, n]) => ({ words: k.slice(lang.length + 1), n })).sort((x, y) => y.n - x.n || x.words.localeCompare(y.words));
  }
  /** The offline pack: what everyone may read today, facts filled, with the day it was made. */
  pack(today: string): { made: string; articles: (HlpText & { id: string; version: number })[] } {
    const anyone: HlpReader = { account: "", signedIn: false, businessStaff: false, partner: false, staff: false };
    return { made: today, articles: this.onDay(today).filter((a) => this.visible(a, anyone, today)).map((a) => this.read(a.id, anyone, today)!) };
  }
  /** FAQ structured data, only from articles for everyone: each question (title) with its answer (summary). */
  structured(today: string): { "@context": string; "@type": string; mainEntity: { "@type": string; name: string; acceptedAnswer: { "@type": string; text: string } }[] } {
    return { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: this.pack(today).articles.map((a) => ({ "@type": "Question", name: a.title, acceptedAnswer: { "@type": "Answer", text: a.summary } })) };
  }
}
