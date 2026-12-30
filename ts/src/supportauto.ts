/** LynkSupport's ten automations (build section 6; catalog/automations.v1.json, rules in catalog/support.v1.json "automations"). They run
 *  on the real engines: support (ts/src/supportlive.ts), help (ts/src/helplive.ts) and status (ts/src/statuslive.ts). Each runs once for
 *  the same event, records why it ran and can be switched off by staff; switching one off never removes a promise. LynkAssist's part is
 *  only ever a help article's own words, a suggestion or a summary: a person sends, links, writes and decides. A record of a run holds
 *  ids and codes only, never a name, an address or anyone's words. Times are whole minutes since 1970 (UTC), days YYYY-MM-DD. */
import { SUPPORT_RULES } from "./support.generated.js";
import type { LiveSupport, SuAsk, SuLevel, SuMessage, SuRes, SuTopic } from "./supportlive.js";
import { hlpTypedMoney } from "./helplive.js";
import type { HlpAnswer, HlpReader, LiveHelp, HlpRes } from "./helplive.js";
import { STATUS_SERVICES } from "./status.generated.js";
import type { LiveStatus, StState, StStep } from "./statuslive.js";

const SAU = SUPPORT_RULES.automations;
export type SauId = (typeof SAU.list)[number];
export interface SauRun { automation: SauId; key: string; at: number; why: string }
export interface SauReplies { answer: HlpAnswer | null; question: string; tried: string[]; messages: number; waiting: number }
export interface SauMail { sender: string; subject: string; text: string; lang: string; country: string; level: SuLevel; automatic: boolean; at: number }
export interface SauNumber { case: string; promise: number; lang: string; fresh: boolean }
export interface SauIncident { incident: string; cases: string[]; services: string[]; countries: string[]; state: StState; step: StStep }
export interface SauGap { words: string; n: number; lang: string }
export interface SauRatings { n: number; average100: number; stars: Record<number, number> }

const SAU_DAY = 1440;
const sauDay = (at: number): string => new Date(at * 60_000).toISOString().slice(0, 10);

export class SupportAutomations {
  readonly runs: SauRun[] = [];
  private readonly off = new Set<string>();
  private readonly drafts = new Map<string, SauIncident>();
  private readonly seen = new Set<string>();
  private readonly mails: { sender: string; at: number }[] = [];
  private readonly yes = new Set<string>();                                                  // who said yes to a rating question
  private readonly asked: { account: string; case: string; at: number; kind: "rating" | "survey" }[] = [];
  private readonly rated = new Map<string, number>();                                        // case, stars
  readonly tooMany: { sender: string; day: string }[] = [];
  constructor(private readonly S: LiveSupport, private readonly H: LiveHelp, private readonly status: LiveStatus, private readonly reader: (account: string) => HlpReader) {}

  /** An article begun from a solved ticket: the answers, without the person's name, web and email addresses and long numbers. Never from an urgent matter. */
  articleFrom(who: string, id: string, name: string): { title: string; text: string } | null {
    const c = this.S.forHelper(who, id); if (!c || c.fast || !this.H.can(who, "write")) return null; let x = c.messages.filter((m) => m.from === "helper" && !m.file).map((m) => m.text).join("\n\n"); if (!x) return null;
    x = x.replace(/\S+@\S+|https?:\/\/\S+|[+\d][\d ().-]{4,}\d|LO[A-Z]+-[\d-]+/g, "…"); for (const n of [...new Set([name, ...name.split(/\s+/)])].sort((a, b) => b.length - a.length)) if ([...n].length > 1) x = x.replaceAll(n, "…"); return { title: "", text: x };
  }
  /** Saved as a draft that waits for somebody else at LynkFAQ. */
  saveArticle(who: string, id: string, title: string, text: string): HlpRes {
    const c = this.S.forHelper(who, id), body = text.split(/\n{2,}/).map((p) => p.replace(/\*\*/g, "").trim()).filter(Boolean); if (!c) return { ok: false, why: "missing" }; if (hlpTypedMoney(`${title}\n${text}`)) return { ok: false, why: "typed" };
    let n = 1; while (this.H.get(`from_desk_${n}`)) n++; const key = `from_desk_${n}`, r = this.H.write(who, { id: key, kind: c.topic === "payments" || c.topic === "billing" ? "money" : "how_to", service: c.service, audience: "everyone", title, summary: body[0] ?? "", body }); return r.ok ? this.H.submit(who, key) : r;
  }
  /** Articles from the desk that wait for this person's yes. */
  articlesWaiting(who: string): { id: string; title: string; body: readonly string[] }[] { return this.H.can(who, "approve") ? this.H.articles.filter((a) => a.id.startsWith("from_desk_") && a.state === "in_review" && a.writer !== who && !a.approvals.includes(who)) : []; }
  answerArticle(who: string, id: string, yes: boolean, at: number): HlpRes { if (!yes) return this.H.sendBack(who, id); const r = this.H.approve(who, id); if (r.ok && this.H.get(id)!.state === "approved" && this.H.can(who, "publish")) return this.H.publish(who, id, sauDay(at)); return r; }

  switch(id: SauId, on: boolean): void { if (on) this.off.delete(id); else this.off.add(id); }
  /** Once per event: false when it ran for this already or is switched off. */
  private may(id: SauId, key: string): boolean { return !this.off.has(id) && !this.runs.some((r) => r.automation === id && r.key === key); }
  private ran(automation: SauId, key: string, at: number, why: string): void { this.runs.push({ automation, key, at, why }); }

  /** support-first-line: LynkAssist answers in the words of a help article, or hands to a person at once with everything said so far. */
  firstLine(id: string, at: number): { answer: HlpAnswer | null; person: boolean } | null {
    const c = this.S.find(id); if (!c || c.step !== "assistant" || !this.may("support-first-line", id)) return null;
    const a = this.H.answer(this.reader(c.account), c.text, sauDay(at), c.lang);
    if (a) this.S.assistSays(id, a.sentences.join(" "), a.id, at); else this.S.person(id, at);
    this.ran("support-first-line", id, at, a ? `article ${a.id}` : "no article answers this, a person was asked"); return { answer: a, person: !a };
  }
  /** Still stuck on a help article: the request opens with that article already tried, and a person is asked for. */
  fromHelp(x: SuAsk, article: string): SuRes { const r = this.S.open(x); if (!r.ok) return r; const c = this.S.find(r.id!)!; if (this.H.get(article) && !c.tried.includes(article)) c.tried.push(article); if (c.step === "assistant") this.S.person(c.id, x.at); return r; }
  /** case-triage: the topic from the article that answers it, and the highest support level across the account's plans. */
  triage(id: string, levels: readonly SuLevel[], at: number): boolean {
    const c = this.S.find(id); if (!c || !this.may("case-triage", id)) return false;
    const order = SUPPORT_RULES.levels as readonly string[], level = [...levels].sort((a, b) => order.indexOf(b) - order.indexOf(a))[0];
    const a = c.topic === "general" ? this.H.answer(this.reader(c.account), c.text, sauDay(at), c.lang) : null, kind = a ? this.H.get(a.id)?.kind : undefined;
    const topic = kind ? (SAU.triage.topic_by_article as Readonly<Record<string, SuTopic>>)[kind] : undefined;
    const moved = this.S.sort(id, { ...(topic ? { topic } : {}), ...(level ? { level } : {}) }, at);
    this.ran("case-triage", id, at, `${moved ? "sorted" : "kept"} ${c.topic} ${c.level}`); return moved;
  }
  /** escalation-promise: the time the person was promised, told once per case, from the case itself. */
  promise(id: string, at: number): { due: number; lang: string } | null {
    const c = this.S.find(id); if (!c || c.promise === null || c.answered !== null || !this.may("escalation-promise", id)) return null;
    this.ran("escalation-promise", id, at, `promised ${c.level}`); return { due: c.promise, lang: c.lang };
  }
  /** case-number-reply: an email becomes a case and its sender gets one reply with the number and the promised time. */
  mail(m: SauMail): SauNumber | null {
    if (m.automatic || m.sender.trim() === "" || (m.subject.trim() === "" && m.text.trim() === "")) return null;      // never a loop of automatic replies
    const text = [m.subject.trim(), m.text.trim()].filter(Boolean).join("\n"), own = this.S.cases.find((c) => c.account === m.sender && m.subject.split(/[^\p{L}\p{N}-]+/u).includes(c.id));
    if (own) { const r = this.S.write(own.id, text, m.at); if (!r.ok || r.id === own.id) return null; return this.number(r.id!, m.at, true); }   // added to the case; a new number only when a new case had to open
    if (this.mails.filter((x) => x.sender === m.sender && x.at > m.at - SAU_DAY).length >= SAU.email.per_sender_a_day) { const day = sauDay(m.at); if (!this.tooMany.some((x) => x.sender === m.sender && x.day === day)) this.tooMany.push({ sender: m.sender, day }); return null; }
    const ask: SuAsk = { account: m.sender, topic: "general", side: "internal", asks: "person", service: "", level: m.level, lang: m.lang, country: m.country, text, at: m.at };
    const r = this.S.open(ask); if (!r.ok) return null;
    this.mails.push({ sender: m.sender, at: m.at }); this.S.person(r.id!, m.at); this.S.messageMe(r.id!, m.at); return this.number(r.id!, m.at, true);
  }
  private number(id: string, at: number, fresh: boolean): SauNumber | null { if (!this.may("case-number-reply", id)) return null; const c = this.S.find(id)!; this.ran("case-number-reply", id, at, "an email opened a case"); return { case: id, promise: c.promise!, lang: c.lang, fresh }; }
  /** agent-suggested-replies: a draft for the helper of the case, from the articles, and what was already tried. Nothing is sent. */
  suggest(who: string, id: string, at: number): SauReplies | null {
    const c = this.S.find(id); if (!c || c.helper !== who || this.off.has("agent-suggested-replies")) return null;
    const said = c.messages.filter((m: SuMessage) => m.from === "person"), last = said[said.length - 1]!, key = `${id}|${said.length}`;
    if (this.may("agent-suggested-replies", key)) this.ran("agent-suggested-replies", key, at, "the person wrote");
    const a = this.H.answer(this.reader(c.account), last.text, sauDay(at), c.lang);
    return { answer: a && !c.tried.includes(a.id) ? a : null, question: c.text, tried: [...c.tried], messages: said.length, waiting: at - last.at };      // an article that did not help is not offered again
  }
  /** incident-link: a draft for a person: the cases that look like a confirmed incident, and what the status post would say. */
  incident(id: string, at: number): SauIncident | null {
    const i = this.status.incidents.find((x) => x.id === id); if (!i || i.confirmedBy === null || i.step === "resolved" || i.step === "dismissed" || this.off.has("incident-link")) return null;
    const families = i.services.flatMap((x) => STATUS_SERVICES.find((y) => y.id === x)?.families ?? []);    // support files a case under the plan family, status under its own short id
    this.S.incident(id, families, i.countries, true);
    const cases = this.S.looksLike(id), key = `${id}|${i.step}|${[...cases].sort().join(",")}`; if (!this.may("incident-link", key)) return null;
    const d: SauIncident = { incident: id, cases, services: [...i.services], countries: [...i.countries], state: i.spans[i.spans.length - 1]!.state, step: i.step };
    this.drafts.set(id, d); this.ran("incident-link", key, at, `${cases.length} cases look the same`); return d;
  }
  /** A person at the desk confirms: only the cases of the draft that still match and belong to their desk are linked. */
  confirmIncident(who: string, id: string, at: number): string[] { const d = this.drafts.get(id); if (!d) return []; return d.cases.filter((c) => this.S.link(who, c, id, at).ok); }
  /** sla-timer: every minute, the cases whose promise is at risk go up to the desk's lead, once each and before the time is missed. */
  timer(at: number): { case: string; lead: string | null }[] { if (this.off.has("sla-timer")) return []; const up = this.S.raise(at); for (const x of up) this.ran("sla-timer", x.case, at, x.lead ? "at risk, sent to the desk's lead" : "at risk, the desk has no lead"); return up; }
  /** help-gap-finder: every week, what people searched and found nothing for, as drafts for a writer; never who asked, never below 5. */
  gaps(langs: readonly string[], at: number): SauGap[] {
    const week = `week${Math.floor(at / SAU_DAY / 7)}`; if (!this.may("help-gap-finder", week)) return []; const anyone = this.reader(""), out: SauGap[] = [];
    for (const lang of langs) for (const g of this.H.gaps(lang)) { const k = `${lang}|${g.words}`; if (this.seen.has(k) || this.H.covers(anyone, g.words, sauDay(at))) continue; this.seen.add(k); out.push({ ...g, lang }); }
    this.ran("help-gap-finder", week, at, `${out.length} questions without an article`); return out.sort((a, b) => b.n - a.n || a.lang.localeCompare(b.lang) || a.words.localeCompare(b.words));
  }

  /** The person's own yes or no to a rating question. No is the start. */
  optIn(account: string, yes: boolean): void { if (yes) this.yes.add(account); else this.yes.delete(account); }
  private rested(account: string, at: number): boolean { return !this.asked.some((x) => x.account === account && at - x.at < SAU.rating.rest_days * SAU_DAY); }
  /** satisfaction-survey: one rating question after a resolved case, once, only with the person's yes, never after the fast lane. */
  rateAsk(id: string, at: number): boolean {
    const c = this.S.find(id); if (!c || c.step !== "resolved" || c.fast || !this.yes.has(c.account) || !this.rested(c.account, at) || !this.may("satisfaction-survey", id)) return false;
    this.asked.push({ account: c.account, case: id, at, kind: "rating" }); this.ran("satisfaction-survey", id, at, "the case was resolved and the person said yes to one question"); return true;
  }
  /** survey-after-support-case: after a case closes, the survey question, only to someone not asked about it already. */
  surveyAsk(id: string, at: number): boolean {
    const c = this.S.find(id); if (!c || c.step !== "closed" || c.fast || c.answered === null || this.asked.some((x) => x.case === id) || !this.rested(c.account, at) || !this.may("survey-after-support-case", id)) return false;
    this.asked.push({ account: c.account, case: id, at, kind: "survey" }); this.ran("survey-after-support-case", id, at, "the case closed"); return true;
  }
  /** One answer per case, by the person who was asked. */
  rate(account: string, id: string, stars: number): SuRes { if (!this.asked.some((x) => x.case === id && x.account === account && x.kind === "rating")) return { ok: false, why: "not_asked" }; if (!(SAU.rating.stars as readonly number[]).includes(stars)) return { ok: false, why: "stars" }; if (this.rated.has(id)) return { ok: false, why: "twice" }; this.rated.set(id, stars); return { ok: true, id }; }
  /** All answers together, the average times 100 rounded half up; nothing below 5. */
  ratings(): SauRatings | null {
    const v = [...this.rated.values()]; if (v.length < SAU.rating.hide_below) return null; const stars: Record<number, number> = {}; for (const s of SAU.rating.stars) stars[s] = v.filter((x) => x === s).length;
    return { n: v.length, average100: Math.floor((v.reduce((s, x) => s + x, 0) * 200 + v.length) / (2 * v.length)), stars };
  }
}
