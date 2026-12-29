/** LiveQuery (LynkQuery, owner 25 December 2026): one business's LynkQuery. Who may do what, the plan's limits, websites and the owner's
 *  consent to connect Google, fixes that go from draft to approved to live and back, an agency's clients kept apart, the visitor counter
 *  and search box that keep nobody, LynkOmni's own searches and the Fair Compare club as totals only, outside sources that may stop, work
 *  that waits while offline, and the doors to other services. It works alone; every other service is only a door handed in. */
import type { QyLink, QyLinkList } from "./queryown.js";
import { qyOpenHist, qyPackHist } from "./queryhist.js";
import type { QyHist, QyHistKind, QyHistRow, QyHistSmall } from "./queryhist.js";
import { qyWrongDesk } from "./querydesk.js";
import type { QyFact, QyNoted } from "./querydesk.js";
import type { QyWay } from "./querysee.js";
import type { QyAdResult } from "./querymore.js";
import { QUERY_REG } from "./query.generated.js";
import { qyCheck, qyFirst, qyHealth } from "./querycheck.js";
import type { QyFinding, QyPage } from "./querycheck.js";
import { qyAddress, qyHost, qyEngineHost, qySite } from "./queryweb.js";
import { qyFault, qyNorm } from "./querywords.js";
import type { QySource } from "./querywords.js";
import { QyRankBook } from "./queryrank.js";
import type { QyAdDraft } from "./querycontent.js";

export type QyPlan = keyof typeof QUERY_REG.plans;
export type QyRole = "owner" | "manager" | "staff" | "viewer" | "client";
export type QyRight = keyof typeof QUERY_REG.roles;
export type QyWhy = "not_same" | "not_a_member" | "not_allowed" | "plan_limit" | "not_found" | "already_done" | "no_consent" | "bad_address" | "not_yours" | "wrong_state" | "needs_reason" | "offline" | "same_person" | "stopped" | "too_few" | "no_door" | "private" | "fields" | "only_owner" | "too_long" | "prove_first" | "not_clear" | "engine" | "too_many" | "has_sites";
export type QyDo<T = object> = ({ ok: true } & T) | { ok: false; why: QyWhy };
const qyNo = (why: QyWhy): { ok: false; why: QyWhy } => ({ ok: false, why });

export interface QyWebsite { id: string; address: string; proven: boolean; client: string | null; google: { by: string; at: number } | null; /** Looking for the business's line on the front page (services/query.py proof). */ proof?: "not_asked" | "waiting" | "not_found" | "found" | "proven"; /** The line itself, made by the cloud. */ mark?: string | null; /** The plan does not reach it: it waits (services/query.py within). */ over?: boolean; /** How its Google figures come in: "key" when Google no longer lets us in (services/query_google.py). */ gstate?: string; /** A server may send its log here. */ logs?: boolean; /** What the look of each minute last found: the front page does not open, or asks search engines to leave it out. */ ill?: "down" | "hidden" | null; /** The visitor counter: on, and the code its script carries. */ counter?: boolean; key?: string | null; /** The day this website is removed, when the owner asked for it. */ goes?: string | null }
export interface QyFix { id: string; site: string; page: string; check: string; before: string; after: string; state: typeof QUERY_REG.fixes.states[number]; by: string; approved_by: string | null; live_at: number | null; reason: string | null }
/** A figure to reach by a day. A place in search is better when it is smaller. */
/** What a visitor can do on a website (catalog counter.acts). */
export const QY_ACTS: readonly string[] = QUERY_REG.shared_links.acts;
export interface QyWriting { word: string; month: string; page: string; who: string }
export interface QyGoal { id: string; site: string; kind: "visits" | "place" | "done"; word: string | null; target: number; by_day: string }
export type QyGoalState = "reached" | "going" | "missed" | "no_data";
/** Checked only against real figures; without one it is "no data", never a guess. */
export const qyGoalState = (g: QyGoal, now: number | null, today: string): QyGoalState => (now !== null && (g.kind === "place" ? now <= g.target : now >= g.target) ? "reached" : today > g.by_day ? "missed" : now === null ? "no_data" : "going");
export interface QyClient { id: string; name: string; logo: string; people: Set<string>; send: boolean }
/** Other services, each optional. LynkQuery never needs one of them. */
export interface QyDoors {
  /** What is asked for is written down and sent later by the door itself (ts/src/querylink.ts), so it never waits here in memory only. */
  keeps?: boolean;
  /** LynkAds takes a draft and answers with its own number; a person approves and pays there. */
  ads?: (d: QyAdDraft, by: string) => string;
  /** LynkFiles, LynkMarket, LynkBlog or any page keeper of LynkOmni: writes a page part and returns false when it cannot. */
  page?: (address: string, part: string, value: string) => boolean;
  /** LynkCRM, LynkInv, LynkMarket or LynkBooking: orders and money that came from a page, totals only. */
  sales?: (address: string, from: string, to: string) => { orders: number; money: number; currency: string } | null;
  /** The cloud checks the whole website (services/query_check.py); false when it cannot begin, because the month's pages are used. */
  check?: (site: string) => boolean;
  /** The cloud reads the pages a person listed for a page plan, by their robots files and at their pace; false when the month's pages are used. */
  /** All a business has, as one file the cloud makes. */ everything?: (site: string) => boolean; /** Opens the download with its code, used once. */ take?: (ticket: string) => void; /** Asks the cloud for many pages or words side by side. */ table?: (site: string, lines: string[]) => boolean; /** Asks the cloud for the whole page list of a big website. */ pageList?: (site: string) => boolean; /** Asks the cloud for the reviews of the own shop in LynkMarket. */ reviews?: (site: string) => boolean; outline?: (site: string, word: string, addresses: string[], country?: string) => boolean;
  /** AI assistants asked through the business's own account: false when it cannot be connected or ended now. The key is typed only on the provider's own page. */
  /** LynkAssist writes a first draft from the page plan and the own facts (services/query_write.py); false when it cannot begin now. */
  draftText?: (site: string, plan: QyTextTask) => boolean;
  /** The cloud makes the key a server sends its log with; shown once. Null when it cannot be made, "" when it is on its way. */
  logKey?: (site: string) => string | null; /** A code for a client's person, as above. */ invite?: (client: string, site: string) => string | null;
  connectAi?: (assistant: string, most: number) => boolean;
  /** LynkAssist writes a page's title or description (services/query_site.py); null when nothing honest fits. */
  lineFix?: (page: string, part: string) => { before: string; after: string } | null;
  /** LynkProj: a task from a finding; null when that person may not plan there. */
  task?: (title: string, by: string, about?: string) => string | null;
  /** LynkProj: whether that task is still to be done. */
  taskOpen?: (id: string) => boolean;
  tell?: (to: string, kind: QyNews, about: string) => void;
}
export interface QyTextTask { word: string; lang: string; parts: string[]; words_low: number; words_high: number }
/** A report the business composed itself: for whom, a note, and the parts in their order. */
export interface QySheet { name: string; note: string; parts: string[]; monthly: boolean }
export type QyNews = "query_site_down" | "query_site_hidden" | "query_fall" | "query_links_attack" | "query_report_ready" | "query_wrong_answer" | "query_fix_waiting" | "query_source_stopped";
/** A change made on this device, in its own order. The device writes queued and sent; accepted and failed come from the cloud alone (services/query_keep.py). */
export interface QyChange { seq: number; at: number; kind: "home" | "scope" | "rule" | "rule_out" | "writing" | "writing_out" | "aside" | "site" | "follow" | "figures" | "goal" | "goal_out" | "client" | "fact" | "fact_out" | "answer" | "corrected" | "law" | "links" | "links_out" | "question" | "question_out" | "name" | "name_out" | "rival" | "rival_out" | "watch" | "near" | "club" | "hand" | "rival_words" | "history" | "history_out" | "no_letter" | "tag" | "limit" | "mark" | "mark_out" | "tone" | "tone_out" | "announce" | "sheet" | "sheet_out" | "ad_result" | "moved" | "listing" | "listing_out" | "fix" | "fix_move" | "fix_ask" | "prove" | "counter" | "harm" | "meaning" | "site_out" | "client_send" | "client_out" | "guest_out" | "decided" | "cut" | "looked" | "unfollow"; data: Record<string, unknown>; state: "queued" | "sent" | "accepted" | "failed"; why: string | null }
/** The same name gives the same number on every device. */
const qyClientId = (name: string): string => { let h = 0x811c9dc5, k = 0x9e3779b9; for (const c of name.toLowerCase().replace(/\s+/g, " ")) { h = Math.imul(h ^ c.codePointAt(0)!, 0x01000193); k = Math.imul(k ^ h, 0x5bd1e995); } return `c${(h >>> 0).toString(36)}${(k >>> 0).toString(36)}`; };
export interface QyLogLine { at: number; who: string; what: string; about: string }

/** One line of typing, trimmed and short. */
const qlLine = (s: string): string => s.replace(/\s+/g, " ").trim().slice(0, 200);
/** What the cloud keeps of a business, for one person and one website (services/query_screen.py kept). */
export interface QyMeaningOf { word: string; lines: [name: string, signs: string[]][] }
/** A finding a person decided to live with (services/query_check.py asides): page empty is the whole website; n is on how many pages it stands. */
export interface QyAside { id: string; page: string; why: string; who: string; day: string; n: number }
/** What a website check reads (services/query_check.py scope); most null: as many pages as the plan has left. */
export interface QyScope { leave: string[]; most: number | null; every: string }
/** A business's own check (services/query_check.py rules); pages and broken are null until the next website check has asked it. */
export interface QyOwnRule { part: string; how: string; words: string; pages: number | null; broken: number | null; shown: string[] }
export interface QyKept {
  who: string; role: QyRole; plan: QyPlan; used: { reports: number; pages: number }; team: { who: string; role: QyRole }[]; clients: { id: string; name: string; send: boolean; /** The client's own people, for the business alone. */ people?: string[] }[];
  sites: { id: string; address: string; proven: boolean; client: string | null; google: boolean; proof: NonNullable<QyWebsite["proof"]>; mark: string | null; counter: boolean; key: string | null; goes: string | null; ill?: "down" | "hidden" | null; logs?: boolean; gstate?: string; over?: boolean }[]; words: Record<string, string[]>; goals: Omit<QyGoal, "id">[]; facts: QyFact[]; meanings: QyMeaningOf[]; noted: QyNoted[]; law: string[]; links: Record<string, QyLinkList>;
  questions: { question: string; fact: string | null }[]; names: { name: string; mine: boolean }[]; rivals: string[]; club: boolean; hand: { word: string; who: string; place: number; day: string }[]; rival_words: { rival: string; word: string; value: number }[]; said_no: string[]; /** The cards this person chose for Home, in their order; empty is the usual Home. */ home: string[]; limit: number | null;
  ad_results: QyAdResult[]; sheets: QySheet[]; writing: QyWriting[]; marks: { day: string; text: string }[]; asides: QyAside[]; rules: QyOwnRule[]; scope: QyScope; tones: { word: string; good: boolean }[]; announcing: boolean; history: QyHistSmall[]; /** How many words the other websites follow. */ elsewhere: number; tags: Record<string, string[]>; listings: string[]; fixes: Omit<QyFix, "id">[]; log: QyLogLine[];
  visits: [day: string, page: string, source: string, device: string, n: number][]; finds: [word: string, found: boolean, n: number][]; ways: QyWay[];
}
export class LiveQuery {
  readonly sites = new Map<string, QyWebsite>(); readonly clients = new Map<string, QyClient>(); readonly fixes = new Map<string, QyFix>(); readonly log: QyLogLine[] = []; readonly ranks = new QyRankBook();
  private people = new Map<string, QyRole>(); private words = new Map<string, Set<string>>(); private used = new Map<string, { reports: number; pages: number }>(); private waiting: { id: number; what: string; about: string; run: () => void }[] = []; private stopped = new Map<QySource, string>(); private n = 0;
  private visits = new Map<string, number>(); private finds = new Map<string, number>(); online = true; undone = 0; /** Whose screens these are, when they came from the cloud. */ me = "";
  constructor(owner: string, private plan: QyPlan, private now: () => number, private doors: QyDoors = {}) { this.people.set(owner, "owner"); }

  /** The business as the cloud keeps it for one person and one website (services/query_screen.py). Nothing of it is sent again. */
  static load(k: QyKept, site: string, now: () => number, doors: QyDoors = {}): LiveQuery {
    const q = new LiveQuery("", k.plan, now, doors); q.me = k.who; const l = <V>(v: V): Map<string, V> => new Map([[site, v]]); q.people.clear(); for (const p of k.team) q.people.set(p.who, p.role); q.people.set(k.who, k.role);
    for (const c of k.clients) q.clients.set(c.id, { id: c.id, name: c.name, logo: "", people: new Set(k.role === "client" ? [k.who] : c.people ?? []), send: c.send }); for (const s of k.sites) q.sites.set(s.id, { ...s, google: s.google ? { by: "", at: 0 } : null });
    for (const [s, w] of Object.entries(k.words)) q.words.set(s, new Set(w)); for (const g of k.goals) { const id = [g.site, g.kind, g.word ?? ""].join(" "); q.goals.set(id, { id, ...g }); } q.used.set(new Date(now() * 1000).toISOString().slice(0, 7), { ...k.used });
    q.factList = l(k.facts); q.meaningList = l(k.meanings); q.notes = l(k.noted); q.lawful = l(new Set(k.law)); q.linkLists = l(new Map(Object.entries(k.links))); q.questionList = l(k.questions); q.nameList = l(k.names); q.rivalList = l(k.rivals); if (k.club) q.clubs.add(site); q.handList = l(k.hand);
    const rw = new Map<string, [string, number][]>(); for (const r of k.rival_words) (rw.get(r.rival) ?? rw.set(r.rival, []).get(r.rival)!).push([r.word, r.value]); q.rivalWordList = l(rw); for (const h of k.said_no) q.saidNo.add(h); q.homes.set(k.who, [...k.home]); if (k.limit !== null) q.limitList.set(site, k.limit);
    q.resultList = l(k.ad_results); q.sheetList = l(k.sheets); q.writeList = l(k.writing); q.markList = l(k.marks); q.asideList = l(k.asides); q.ruleList = l(k.rules); q.scopes.set(site, k.scope); q.toneList = l(k.tones); if (k.announcing) q.announces.add(site); q.oldList = l(k.history.map(qyOpenHist)); q.elsewhere = k.elsewhere; q.tagList = l(new Map(Object.entries(k.tags).map(([w, t]) => [w, new Set(t)]))); q.listed.set(site, new Set(k.listings));
    q.takeFixes(k.fixes); q.log.push(...k.log); for (const [day, page, source, device, n] of k.visits) q.visits.set([site, day, page, source, device].join("\n"), n); for (const [w, found, n] of k.finds) q.finds.set(`${site}\n${found ? "found" : "nothing"}\n${w}`, n); for (const w of k.ways) q.wayList.set([site, w.from, w.to].join("\n"), w.n); return q;
  }

  /** The same again, so a device can keep it: LiveQuery.load(dump) is this business as this person sees it now, with the changes that still wait. */
  dump(who: string, site: string): QyKept {
    const l = <V>(m: Map<string, V>, none: V): V => m.get(site) ?? none, role = this.people.get(who)!, u = this.month(), cut = (m: Map<string, number>): [string[], number][] => [...m].map(([k, n]): [string[], number] => [k.split("\n"), n]).filter(([k]) => k[0] === site);
    return { who, role, plan: this.plan, used: { ...u }, team: role === "client" ? [] : this.team, clients: [...this.clients.values()].map(({ id, name, send, people }) => ({ id, name, send, ...(role === "client" ? {} : { people: [...people].sort() }) })),
      sites: [...this.sites.values()].map((s) => ({ id: s.id, address: s.address, proven: s.proven, client: s.client, google: !!s.google, proof: s.proof ?? (s.proven ? "proven" : "not_asked"), mark: s.mark ?? null, counter: !!s.counter, key: s.key ?? null, goes: s.goes ?? null, ill: s.ill ?? null, logs: !!s.logs, gstate: s.gstate ?? "soon", over: !!s.over })), words: Object.fromEntries([...this.words].filter(([, w]) => w.size).map(([s, w]) => [s, [...w]])),
      goals: [...this.goals.values()].map(({ site: s, kind, word, target, by_day }) => ({ site: s, kind, word, target, by_day })), facts: l(this.factList, []), meanings: l(this.meaningList, []), noted: l(this.notes, []), law: [...l(this.lawful, new Set<string>())], links: Object.fromEntries(l(this.linkLists, new Map<string, QyLinkList>())),
      questions: l(this.questionList, []), names: l(this.nameList, []), rivals: l(this.rivalList, []), club: this.clubs.has(site), hand: l(this.handList, []), rival_words: [...l(this.rivalWordList, new Map<string, [string, number][]>())].flatMap(([rival, x]) => x.map(([word, value]) => ({ rival, word, value }))), said_no: [...this.saidNo], home: this.home(who), limit: this.limitList.get(site) ?? null,
      ad_results: l(this.resultList, []), sheets: l(this.sheetList, []), writing: this.writing(site), marks: l(this.markList, []), asides: l(this.asideList, []), rules: l(this.ruleList, []), scope: this.scope(site), tones: l(this.toneList, []), announcing: this.announces.has(site), history: l(this.oldList, []).map(qyPackHist), elsewhere: this.elsewhere, tags: Object.fromEntries([...l(this.tagList, new Map<string, Set<string>>())].filter(([, x]) => x.size).map(([w, x]) => [w, [...x]])), listings: this.listings(site),
      fixes: [...this.fixes.values()].filter((f) => f.site === site).map(({ id: _id, ...f }) => f), log: this.log.slice(-QUERY_REG.screen.log),
      visits: cut(this.visits).map(([k, n]) => [k[1]!, k[2]!, k[3]!, k[4]!, n]), finds: cut(this.finds).map(([k, n]) => [k.slice(2).join("\n"), k[1] === "found", n]), ways: this.ways(site) };
  }

  // ---- what goes to the cloud
  readonly changes: QyChange[] = []; /** The number of the last change this device made, also in earlier visits. */ lastSeq = 0;
  private change(kind: QyChange["kind"], data: Record<string, unknown>): void { this.changes.push({ seq: ++this.lastSeq, at: this.now(), kind, data, state: "queued", why: null }); }
  /** What has no answer yet, to be sent (again): the cloud counts each number once. Nothing is sent without a connection. */
  send(): QyChange[] { const l = this.online ? this.changes.filter((c) => c.state === "queued" || c.state === "sent") : []; for (const c of l) c.state = "sent"; return l.map((c) => ({ ...c })); }
  answered(l: { seq: number; state: "accepted" | "failed"; why: string | null }[]): void { for (const a of l) { const c = this.changes.find((x) => x.seq === a.seq); if (c && c.state === "sent") { c.state = a.state; c.why = a.why; } } }
  /** The words and whole numbers of the business's own file; they serve this business only. */
  bring(by: string, rows: [string, number][], day: string, country = "", prices: ReadonlyMap<string, number> = new Map()): QyDo { const w = this.may(by, "research"); if (w) return qyNo(w); if (!rows.length) return qyNo("needs_reason"); this.change("figures", { source: "planner_file", ...(country ? { country } : {}), rows: rows.map(([word, n]) => { const c = prices.get(word); return c ? [word, n, day, c] : [word, n, day]; }) }); this.note(by, "figures", String(rows.length)); return { ok: true }; }

  // ---- people and plan
  role(who: string): QyRole | null { return this.people.get(who) ?? null; }
  private may(who: string, right: QyRight): QyWhy | null { const r = this.people.get(who); return !r ? "not_a_member" : (QUERY_REG.roles[right] as readonly string[]).includes(r) ? null : "not_allowed"; }
  private note(who: string, what: string, about: string): void { this.log.push({ at: this.now(), who, what, about }); }
  addPerson(by: string, who: string, role: QyRole): QyDo { const w = this.may(by, "people"); if (w) return qyNo(w); if (role === "owner" || this.people.get(who) === "owner" || who === by) return qyNo("not_allowed"); this.people.set(who, role); this.note(by, ["person_", role].join(""), who); return { ok: true }; }
  /** Everyone who may open LynkQuery, the owner first. */
  get team(): { who: string; role: QyRole }[] { return [...this.people].filter(([, r]) => r !== "client").map(([who, role]) => ({ who, role })); }
  removePerson(by: string, who: string): QyDo { const w = this.may(by, "people"); if (w) return qyNo(w); if (!this.people.has(who)) return qyNo("not_found"); if (this.people.get(who) === "owner") return qyNo("not_allowed"); this.people.delete(who); for (const c of this.clients.values()) c.people.delete(who); this.note(by, "person_removed", who); return { ok: true }; }
  setPlan(p: QyPlan): void { this.plan = p; }
  get limits(): (typeof QUERY_REG.plans)[QyPlan] { return QUERY_REG.plans[this.plan]; }
  private month(): { reports: number; pages: number } { const m = new Date(this.now() * 1000).toISOString().slice(0, 7); return this.used.get(m) ?? this.used.set(m, { reports: 0, pages: 0 }).get(m)!; }
  left(): { reports: number; pages: number; keywords: number; sites: number } { const u = this.month(), l = this.limits, k = [...this.words.values()].reduce((s, x) => s + x.size, this.elsewhere); return { reports: Math.max(0, l.reports - u.reports), pages: Math.max(0, l.pages - u.pages), keywords: Math.max(0, l.keywords - k), sites: Math.max(0, l.sites - this.sites.size) }; }
  useReport(who: string): QyDo { const w = this.may(who, "research"); if (w) return qyNo(w); if (!this.left().reports) return qyNo("plan_limit"); this.month().reports++; return { ok: true }; }
  /** Pages are taken from the plan as they are visited; a check stops at the limit and says where. */
  usePages(n: number): number { const take = Math.min(n, this.left().pages); this.month().pages += take; return take; }

  // ---- websites and consent
  addSite(by: string, address: string, client: string | null = null): QyDo<{ id: string }> {
    const w = this.may(by, "draft"); if (w) return qyNo(w); const typed = address.trim(), a = qyAddress(/^[a-z][a-z0-9+.-]*:/i.test(typed) ? typed : ["https", typed].join("://")); if (!a || !qyHost(a).includes(".")) return qyNo("bad_address"); const id = qySite(a);
    if (this.sites.has(id)) return qyNo("already_done"); if (client !== null && !this.clients.has(client)) return qyNo("not_found"); if (!this.left().sites) return qyNo("plan_limit");
    this.sites.set(id, { id, address: new URL(a).origin + "/", proven: false, client, google: null }); this.note(by, "website_added", id); this.change("site", { address, client }); return { ok: true, id };
  }
  /** The cloud looks for the line on the front page; the answer comes back with the next figures. */
  askProof(by: string, site: string): QyDo { const w = this.may(by, "connect"); if (w) return qyNo(w); const s = this.sites.get(site); if (!s) return qyNo("not_found"); if (s.proven) return qyNo("already_done"); s.proof = "waiting"; this.change("prove", { site }); this.note(by, "website_asked", site); return { ok: true }; }
  /** Removing a website: the owner alone, by typing its address; it goes some days later, and until then it can be kept. */
  removeSite(by: string, site: string, typed: string): QyDo { const w = this.may(by, "connect"); if (w) return qyNo(w); const s = this.sites.get(site); if (!s) return qyNo("not_found"); if (qySite(typed.trim().includes("://") ? typed.trim() : ["https:", "", typed.trim()].join("/")) !== site) return qyNo("not_same"); if (s.goes) return qyNo("already_done"); s.goes = new Date((this.now() + QUERY_REG.leave.days * 86_400) * 1000).toISOString().slice(0, 10); this.change("site_out", { site, on: true }); this.note(by, "site_out", site); return { ok: true }; }
  keepSite(by: string, site: string): QyDo { const w = this.may(by, "connect"); if (w) return qyNo(w); const s = this.sites.get(site); if (!s?.goes) return qyNo("already_done"); s.goes = null; this.change("site_out", { site, on: false }); this.note(by, "site", site); return { ok: true }; }
  everything(by: string, site: string): QyDo { const w = this.may(by, "connect"); return w ? qyNo(w) : this.doors.everything?.(site) ? { ok: true } : qyNo("no_door"); }
  setCounter(by: string, site: string, on: boolean): QyDo { const w = this.may(by, "connect"); if (w) return qyNo(w); const s = this.sites.get(site); if (!s) return qyNo("not_found"); if (on && !s.proven) return qyNo("prove_first"); if (!!s.counter === on) return qyNo("already_done"); s.counter = on; if (!on) s.key = null; this.change("counter", { site, on }); this.note(by, on ? "counter_on" : "counter_off", site); return { ok: true }; }
  /** The person's word about many harmful links: the file was saved, or the links are fine. */
  harm(by: string, site: string, since: string, answer: "saved" | "fine"): QyDo { const w = this.may(by, "approve"); if (w) return qyNo(w); if (!this.sites.has(site)) return qyNo("not_found"); this.change("harm", { site, since, answer }); this.note(by, "harm", site); return { ok: true }; }
  /** Google's figures come only with the owner's own yes, for a website proven to be theirs. */
  connectGoogle(by: string, site: string, consent: boolean): QyDo { const w = this.may(by, "connect"); if (w) return qyNo(w); const s = this.sites.get(site); if (!s) return qyNo("not_found"); if (!s.proven) return qyNo("not_yours"); if (!consent) return qyNo("no_consent"); s.google = { by, at: this.now() }; this.note(by, "google_connected", site); return { ok: true }; }
  /** Ending it deletes what came through it. */
  endGoogle(by: string, site: string): QyDo<{ deleted: number }> { const w = this.may(by, "connect"); if (w) return qyNo(w); const s = this.sites.get(site); if (!s?.google) return qyNo("not_found"); s.google = null; this.change("cut", { what: "google", site }); const deleted = this.ranks.forget(site); this.note(by, "google_ended", site); return { ok: true, deleted }; }
  follow(by: string, site: string, words: string[]): QyDo<{ added: number; full: number }> { const w = this.may(by, "research"); if (w) return qyNo(w); if (!this.sites.has(site)) return qyNo("not_found"); const l = this.words.get(site) ?? this.words.set(site, new Set()).get(site)!; let added = 0, full = 0, room = this.left().keywords; for (const x of words) { const k = qyNorm(x); if (!k || l.has(k)) continue; if (room <= 0) { full++; continue; } l.add(k); added++; room--; } if (added) this.change("follow", { site, words }); return { ok: true, added, full }; }
  followed(site: string): string[] { return [...(this.words.get(site) ?? [])]; }

  // ---- what each person sees
  /** A client's person sees that client's websites only; every refusal is written down. */
  see(who: string, site: string): QyDo<{ site: QyWebsite }> { const w = this.may(who, "read"), s = this.sites.get(site); if (w) return qyNo(w); const c = s?.client ? this.clients.get(s.client) : null; if (this.role(who) === "client" && !c?.people.has(who)) { this.note(who, "refused", site); return qyNo("not_found"); } return s ? { ok: true, site: { ...s } } : qyNo("not_found"); }
  mySites(who: string): string[] { return [...this.sites.keys()].filter((s) => { if (this.may(who, "read")) return false; const c = this.sites.get(s)!.client; return this.role(who) !== "client" || (c !== null && this.clients.get(c)!.people.has(who)); }).sort(); }
  addClient(by: string, name: string, logo: string): QyDo<{ id: string }> { const w = this.may(by, "clients"); if (w) return qyNo(w); const said = name.trim(); if (!said) return qyNo("needs_reason"); if ([...this.clients.values()].some((c) => c.name.toLowerCase() === said.toLowerCase())) return qyNo("already_done"); const id = qyClientId(said); this.change("client", { id, name: said }); this.clients.set(id, { id, name: said, logo, people: new Set(), send: true }); return { ok: true, id }; }
  /** A code for a client's own person: made by the cloud, shown once. */
  invite(by: string, client: string): QyDo<{ code: string }> { const w = this.may(by, "clients"); if (w) return qyNo(w); if (!this.clients.has(client)) return qyNo("not_found"); if (!this.online) return qyNo("offline"); const code = this.doors.invite ? this.doors.invite(client, [...this.sites.keys()][0] ?? "") : "sample-code"; return code === null ? qyNo("no_door") : { ok: true, code }; }
  guestOut(by: string, client: string, who: string): QyDo { const w = this.may(by, "clients"); if (w) return qyNo(w); if (!this.clients.get(client)?.people.delete(who)) return qyNo("not_found"); if (this.people.get(who) === "client") this.people.delete(who); this.change("guest_out", { id: client, who }); return { ok: true }; }
  sendMonthly(by: string, client: string, on: boolean): QyDo { const w = this.may(by, "clients"); if (w) return qyNo(w); const c = this.clients.get(client); if (!c) return qyNo("not_found"); c.send = on; this.change("client_send", { id: client, on }); return { ok: true }; }
  dropClient(by: string, client: string): QyDo { const w = this.may(by, "clients"); if (w) return qyNo(w); const c = this.clients.get(client); if (!c) return qyNo("not_found"); if ([...this.sites.values()].some((s) => s.client === client)) return qyNo("has_sites"); for (const p of c.people) this.people.delete(p); this.clients.delete(client); this.change("client_out", { id: client }); return { ok: true }; }
  /** Yes or no to what the cloud prepared by itself. */
  decided(by: string, id: number, yes: boolean): QyDo { const w = this.may(by, "approve"); if (w) return qyNo(w); this.change("decided", { id, yes }); return { ok: true }; }
  letIn(by: string, client: string, who: string): QyDo { const w = this.may(by, "clients"); if (w) return qyNo(w); const c = this.clients.get(client); if (!c) return qyNo("not_found"); if (this.people.has(who) && this.people.get(who) !== "client") return qyNo("not_allowed"); this.people.set(who, "client"); c.people.add(who); return { ok: true }; }
  /** The month's reports: one for each client, with its own logo and its own websites only, each sent once. */
  private sent = new Set<string>();
  reports(month: string, figures: (site: string) => Record<string, number>): { client: string; logo: string; to: string[]; sites: { site: string; figures: Record<string, number> }[] }[] {
    const out: ReturnType<LiveQuery["reports"]> = []; for (const c of this.clients.values()) { const k = `${month}|${c.id}`; if (!c.send || this.sent.has(k)) continue; this.sent.add(k); const to = [...c.people].sort(); out.push({ client: c.name, logo: c.logo, to, sites: [...this.sites.values()].filter((s) => s.client === c.id).map((s) => ({ site: s.id, figures: figures(s.id) })) }); for (const p of to) this.doors.tell?.(p, "query_report_ready", c.id); } return out;
  }

  // ---- goals
  readonly goals = new Map<string, QyGoal>();
  /** One goal for visits and one for each followed word; a new one takes the old one's place. */
  setGoal(by: string, g: Omit<QyGoal, "id">): QyDo<{ id: string }> { const w = this.may(by, "research"); if (w) return qyNo(w); if (!this.sites.has(g.site)) return qyNo("not_found"); if (g.kind === "place" && (!g.word || !this.followed(g.site).includes(qyNorm(g.word)))) return qyNo("not_found"); if (g.kind === "done" && !QY_ACTS.includes(g.word ?? "")) return qyNo("not_found"); if (!Number.isSafeInteger(g.target) || g.target < 1 || (g.kind === "place" && g.target > 100) || g.by_day <= new Date(this.now() * 1000).toISOString().slice(0, 10)) return qyNo("wrong_state"); const word = g.kind === "place" ? qyNorm(g.word!) : g.kind === "done" ? g.word : null; for (const [k, o] of this.goals) if (o.site === g.site && o.kind === g.kind && o.word === word) this.goals.delete(k); const id = `g${++this.n}`; this.goals.set(id, { ...g, word, id }); this.note(by, "goal_set", id); this.change("goal", { site: g.site, kind: g.kind, word, target: g.target, by_day: g.by_day }); return { ok: true, id }; }
  removeGoal(by: string, id: string): QyDo { const w = this.may(by, "research"); if (w) return qyNo(w); const g = this.goals.get(id); if (!g) return qyNo("not_found"); this.goals.delete(id); this.change("goal_out", { site: g.site, kind: g.kind, word: g.word }); this.note(by, "goal_removed", id); return { ok: true }; }

  // ---- facts of the business, and what AI assistants said (rules: querydesk.ts)
  private factList = new Map<string, QyFact[]>(); private notes = new Map<string, QyNoted[]>(); private lawful = new Map<string, Set<string>>();
  facts(site: string): readonly QyFact[] { return this.factList.get(site) ?? []; }
  noted(site: string): readonly QyNoted[] { return this.notes.get(site) ?? []; }
  law(site: string): ReadonlySet<string> { return this.lawful.get(site) ?? new Set(); }
  setFact(by: string, site: string, name: string, value: string, source: string): QyDo { const w = this.may(by, "draft"); if (w) return qyNo(w); if (!this.sites.has(site)) return qyNo("not_found"); const n = qlLine(name), v = qlLine(value), typed = source.trim(), a = typed ? qyAddress(/^https?:/i.test(typed) ? typed : ["https", typed].join("://")) : null; if (!n || !v) return qyNo("fields"); if (typed && !a) return qyNo("bad_address"); if (a && qySite(a) !== site) return qyNo("not_yours"); const l = this.facts(site).filter((f) => f.name !== n); if (l.length >= QUERY_REG.answers.facts_max) return qyNo("plan_limit"); this.factList.set(site, [...l, { name: n, value: v, source: a }]); this.note(by, "fact_set", n); this.change("fact", { site, name: n, value: v, source: a }); return { ok: true }; }
  dropFact(by: string, site: string, name: string): QyDo { const w = this.may(by, "draft"); if (w) return qyNo(w); const l = this.facts(site); if (!l.some((f) => f.name === name)) return qyNo("not_found"); this.factList.set(site, l.filter((f) => f.name !== name)); this.note(by, "fact_removed", name); this.change("fact_out", { site, name }); return { ok: true }; }
  /** What a person noted of one answer. Nothing is asked in the business's name. */
  /** An answer of an AI assistant that only a person can read: what it says about the fact, or null when it says nothing about it. */
  looked(by: string, site: string, x: { id: number; assistant: string; question: string; fact: string }, typed: string | null): QyDo { const w = this.may(by, "research"), said = typed === null ? null : qlLine(typed); if (w) return qyNo(w); if (said === "") return qyNo("fields"); if (said !== null) this.notes.set(site, [...this.noted(site), { kind: "answer", assistant: x.assistant, question: x.question, day: this.day(), named: false, fact: x.fact, said }]); this.change("looked", { site, id: x.id, said }); return { ok: true }; }
  /** A word nobody wants to follow any more, with its labels and its goal. */
  unfollow(by: string, site: string, typed: string): QyDo { const w = this.may(by, "research"), word = qyNorm(typed); if (w) return qyNo(w); if (!this.words.get(site)?.delete(word)) return qyNo("not_found"); this.tagList.get(site)?.delete(word); this.goals.delete([site, "place", word].join(" ")); this.change("unfollow", { site, word }); this.note(by, "unfollow", site); return { ok: true }; }
  noteAnswer(by: string, site: string, x: { assistant: string; question: string; named: boolean; fact: string | null; said: string | null }): QyDo { const w = this.may(by, "research"); if (w) return qyNo(w); if (!this.sites.has(site)) return qyNo("not_found"); const assistant = qlLine(x.assistant), question = qlLine(x.question), said = x.fact === null ? null : qlLine(x.said ?? ""); if (!assistant || !question || said === "") return qyNo("fields"); if (x.fact !== null && !this.facts(site).some((f) => f.name === x.fact)) return qyNo("not_found"); if (this.noted(site).length >= QUERY_REG.answers.noted_max) return qyNo("plan_limit"); const n: QyNoted = { kind: "answer", assistant, question, day: this.day(), named: x.named, fact: x.fact, said }; this.notes.set(site, [...this.noted(site), n]); this.note(by, "answer_noted", assistant); this.change("answer", { site, assistant, question, day: n.day, named: x.named, fact: x.fact, said }); return { ok: true }; }
  corrected(by: string, site: string, assistant: string, fact: string): QyDo { const w = this.may(by, "draft"); if (w) return qyNo(w); const x = qyWrongDesk(this.noted(site), this.facts(site)).find((r) => r.assistant === assistant && r.fact === fact); if (!x) return qyNo("not_found"); if (x.state !== "draft" && x.state !== "still_wrong") return qyNo("wrong_state"); this.notes.set(site, [...this.noted(site), { kind: "corrected", assistant, fact, day: this.day() }]); this.note(by, "answer_corrected", fact); this.change("corrected", { site, assistant, fact, day: this.day() }); return { ok: true }; }
  /** Lists of links: "" is the business's own, every other name a rival's. A new list keeps the one before, so what was lost shows. */
  private linkLists = new Map<string, Map<string, QyLinkList>>();
  links(site: string): ReadonlyMap<string, QyLinkList> { return this.linkLists.get(site) ?? new Map(); }
  setLinks(by: string, site: string, of: string, links: QyLink[]): QyDo { const w = this.may(by, "research"); if (w) return qyNo(w); if (!this.sites.has(site)) return qyNo("not_found"); const name = qlLine(of); if (!links.length) return qyNo("fields"); const l = new Map(this.links(site)), old = l.get(name); if (name && !old && [...l.keys()].filter(Boolean).length >= QUERY_REG.links.rivals_max) return qyNo("plan_limit"); const day = this.day(); l.set(name, { day, links, before: old ? (old.day === day ? old.before : old.links) : null }); this.linkLists.set(site, l); this.note(by, "links", name || site); this.change("links", { site, of: name, day, rows: links.map((x) => (x.words === undefined ? [x.from, x.to] : [x.from, x.to, x.words])) }); return { ok: true }; }
  dropLinks(by: string, site: string, of: string): QyDo { const w = this.may(by, "research"); if (w) return qyNo(w); const l = new Map(this.links(site)); if (!l.delete(of)) return qyNo("not_found"); this.linkLists.set(site, l); this.note(by, "links_removed", of || site); this.change("links_out", { site, of }); return { ok: true }; }
  // ---- questions LynkQuery asks AI assistants by itself, and the names it looks for in the answers
  private questionList = new Map<string, { question: string; fact: string | null }[]>(); private nameList = new Map<string, { name: string; mine: boolean }[]>();
  questions(site: string): readonly { question: string; fact: string | null }[] { return this.questionList.get(site) ?? []; }
  names(site: string): readonly { name: string; mine: boolean }[] { return this.nameList.get(site) ?? []; }
  addQuestions(by: string, site: string, typed: readonly string[], fact: string | null): QyDo<{ added: number }> { const w = this.may(by, "research"); if (w) return qyNo(w); if (!this.sites.has(site)) return qyNo("not_found"); if (fact !== null && !this.facts(site).some((f) => f.name === fact)) return qyNo("not_found"); const old = this.questions(site), l = [...new Set(typed.map(qlLine).filter(Boolean))]; if (!l.length) return qyNo("fields"); const kept = old.filter((q) => !l.includes(q.question)); if (kept.length + l.length > QUERY_REG.answers.questions_max) return qyNo("plan_limit"); this.questionList.set(site, [...kept, ...l.map((question) => ({ question, fact }))]); for (const question of l) this.change("question", { site, question, fact }); this.note(by, "questions", String(l.length)); return { ok: true, added: l.length }; }
  dropQuestion(by: string, site: string, question: string): QyDo { const w = this.may(by, "research"); if (w) return qyNo(w); const l = this.questions(site); if (!l.some((q) => q.question === question)) return qyNo("not_found"); this.questionList.set(site, l.filter((q) => q.question !== question)); this.change("question_out", { site, question }); return { ok: true }; }
  addName(by: string, site: string, typed: string, mine: boolean): QyDo { const w = this.may(by, "research"); if (w) return qyNo(w); const name = qlLine(typed); if (!this.sites.has(site)) return qyNo("not_found"); if (!name) return qyNo("fields"); const l = this.names(site).filter((n) => n.name !== name); if (l.length >= QUERY_REG.answers.names_max) return qyNo("plan_limit"); this.nameList.set(site, [...l, { name, mine }]); this.change("name", { site, name, mine }); return { ok: true }; }
  dropName(by: string, site: string, name: string): QyDo { const w = this.may(by, "research"); if (w) return qyNo(w); const l = this.names(site); if (!l.some((n) => n.name === name)) return qyNo("not_found"); this.nameList.set(site, l.filter((n) => n.name !== name)); this.change("name_out", { site, name }); return { ok: true }; }
  // ---- rivals: websites a person names, pages to watch, places seen by hand, and Fair Compare
  private rivalList = new Map<string, string[]>(); private clubs = new Set<string>(); private handList = new Map<string, { word: string; who: string; place: number; day: string }[]>(); private rivalWordList = new Map<string, Map<string, [string, number][]>>();
  rivals(site: string): readonly string[] { return this.rivalList.get(site) ?? []; }
  inClub(site: string): boolean { return this.clubs.has(site); }
  handPlaces(site: string): readonly { word: string; who: string; place: number; day: string }[] { return this.handList.get(site) ?? []; }
  rivalWords(site: string): ReadonlyMap<string, [string, number][]> { return this.rivalWordList.get(site) ?? new Map(); }
  addRival(by: string, site: string, typed: string): QyDo<{ rival: string }> { const w = this.may(by, "research"); if (w) return qyNo(w); if (!this.sites.has(site)) return qyNo("not_found"); const x = typed.trim(), a = x ? qyAddress(/^https?:/i.test(x) ? x : ["https", x].join("://")) : null; if (!a || !qyHost(a).includes(".")) return qyNo("bad_address"); const rival = qySite(a), l = this.rivals(site); if (rival === site || l.includes(rival)) return qyNo("already_done"); if (l.length >= QUERY_REG.rivals.most) return qyNo("plan_limit"); this.rivalList.set(site, [...l, rival].sort()); this.note(by, "rival", rival); this.change("rival", { site, address: a }); return { ok: true, rival }; }
  dropRival(by: string, site: string, rival: string): QyDo { const w = this.may(by, "research"); if (w) return qyNo(w); if (!this.rivals(site).includes(rival)) return qyNo("not_found"); this.rivalList.set(site, this.rivals(site).filter((r) => r !== rival)); const m = new Map(this.rivalWords(site)); m.delete(rival); this.rivalWordList.set(site, m); this.note(by, "rival_removed", rival); this.change("rival_out", { site, rival }); return { ok: true }; }
  watchPage(by: string, site: string, typed: string): QyDo<{ address: string; rival: string }> { const w = this.may(by, "research"); if (w) return qyNo(w); const x = typed.trim(), a = x ? qyAddress(/^https?:/i.test(x) ? x : ["https", x].join("://")) : null; if (!a) return qyNo("bad_address"); if (!this.rivals(site).includes(qySite(a))) return qyNo("not_found"); this.change("watch", { site, address: a }); return { ok: true, address: a, rival: qySite(a) }; }
  /** Fair Compare: this website's monthly visits count in shared ranges, never shown alone. Only an owner or a manager joins or leaves. */
  /** A word to look at in LynkMap's own search, from around every branch; the cloud looks, and again each week. */
  near(by: string, site: string, typed: string, on: boolean): QyDo<{ word: string }> { const w = this.may(by, "research"); if (w) return qyNo(w); const s = this.sites.get(site), word = qyNorm(typed); if (!s) return qyNo("not_found"); if (s.client) return qyNo("not_allowed"); if (!word) return qyNo("fields"); this.change("near", { site, word, on }); this.note(by, "near", site); return { ok: true, word }; }
  /** What was asked of the cloud about the branches and has no answer yet: the last wish for each word. */
  nearWaits(site: string): Map<string, boolean> { return new Map(this.changes.filter((c) => c.kind === "near" && c.data["site"] === site && (c.state === "queued" || c.state === "sent")).map((c) => [String(c.data["word"]), !!c.data["on"]])); }
  /** True on a real business; the page with made-up figures has no cloud behind it. */
  get hasCloud(): boolean { return !!this.doors.keeps; }
  joinClub(by: string, site: string, on: boolean): QyDo { const w = this.may(by, "approve"); if (w) return qyNo(w); if (!this.sites.has(site)) return qyNo("not_found"); if (on) this.clubs.add(site); else this.clubs.delete(site); this.note(by, on ? "club_joined" : "club_left", site); this.change("club", { site, on }); return { ok: true }; }
  /** What a person saw on a search page; nothing reads a search engine's pages by itself. */
  notePlace(by: string, site: string, word: string, who: string, place: number): QyDo { const w = this.may(by, "research"); if (w) return qyNo(w); if (!this.sites.has(site) || (who && !this.rivals(site).includes(who))) return qyNo("not_found"); if (!qyNorm(word) || !Number.isSafeInteger(place) || place < 1 || place > 100) return qyNo("fields"); const x = { word: qyNorm(word), who, place, day: this.day() }; this.handList.set(site, [x, ...this.handPlaces(site).filter((p) => !(p.word === x.word && p.who === who && p.day === x.day))]); this.change("hand", { site, ...x }); return { ok: true }; }
  bringRivalWords(by: string, site: string, rival: string, rows: [string, number][]): QyDo { const w = this.may(by, "research"); if (w) return qyNo(w); if (!this.rivals(site).includes(rival)) return qyNo("not_found"); if (!rows.length) return qyNo("fields"); const l = rows.slice(0, QUERY_REG.rivals.words), m = new Map(this.rivalWords(site)); m.set(rival, l); this.rivalWordList.set(site, m); this.note(by, "rival_words", rival); this.change("rival_words", { site, rival, rows: l }); return { ok: true }; }
  /** Websites that asked not to be written to, kept for good. */
  readonly saidNo = new Set<string>();
  noLetter(by: string, host: string): QyDo { const w = this.may(by, "draft"); if (w) return qyNo(w); if (!/^[^\s/@:]+\.[^\s/@:.]+$/.test(host)) return qyNo("bad_address"); if (this.saidNo.has(host)) return qyNo("already_done"); this.saidNo.add(host); this.note(by, "no_letter", host); this.change("no_letter", { host }); return { ok: true }; }
  // ---- from how many places a move is news
  private scopes = new Map<string, QyScope>();
  scope(site: string): QyScope { return this.scopes.get(site) ?? { leave: [], most: null, every: "week" }; }
  setScope(by: string, site: string, x: QyScope): QyDo {
    const w = this.may(by, "approve"); if (w) return qyNo(w); if (!this.sites.has(site)) return qyNo("not_found"); const R = QUERY_REG.scope, leave = [...new Set(x.leave.map((y) => y.trim()).filter(Boolean))];
    if (leave.length > R.leave_most || leave.some((y) => !y.startsWith("/") || y === "/" || y.length > R.letters) || !(R.every as readonly string[]).includes(x.every) || (x.most !== null && (!Number.isSafeInteger(x.most) || x.most < 1 || x.most > 1_000_000))) return qyNo("fields");
    const v = { leave, most: x.most, every: x.every }; this.scopes.set(site, v); this.note(by, "scope", site); this.change("scope", { site, ...v }); return { ok: true }; }
  private ruleList = new Map<string, QyOwnRule[]>();
  rules(site: string): readonly QyOwnRule[] { return this.ruleList.get(site) ?? []; }
  rule(by: string, site: string, part: string, how: string, typed: string): QyDo {
    const w = this.may(by, "research"); if (w) return qyNo(w); if (!this.sites.has(site)) return qyNo("not_found"); const R = QUERY_REG.rules, words = typed.replace(/\s+/g, " ").trim(), at = part.trim(), l = this.rules(site);
    if (!(R.ways as readonly string[]).includes(how) || !words || words.length > R.letters || at.length > R.letters || (at && !at.startsWith("/"))) return qyNo("fields"); if (l.some((x) => x.part === at && x.how === how && x.words === words)) return qyNo("already_done"); if (l.length >= R.most) return qyNo("plan_limit");
    this.ruleList.set(site, [...l, { part: at, how, words, pages: null, broken: null, shown: [] }]); this.note(by, "rule", words); this.change("rule", { site, part: at, how, words }); return { ok: true }; }
  dropRule(by: string, site: string, r: QyOwnRule): QyDo { const w = this.may(by, "research"); if (w) return qyNo(w); const l = this.rules(site); if (!l.includes(r)) return qyNo("not_found"); this.ruleList.set(site, l.filter((x) => x !== r)); this.note(by, "rule_out", r.words); this.change("rule_out", { site, part: r.part, how: r.how, words: r.words }); return { ok: true }; }
  private homes = new Map<string, string[]>();
  home(who: string): string[] { return [...(this.homes.get(who) ?? [])]; }
  /** A person's own Home; an empty list is the usual one again. Nobody else sees it. */
  setHome(by: string, cards: string[]): QyDo { const w = this.may(by, "read"); if (w) return qyNo(w); const H = QUERY_REG.home, all = [...H.usual, ...Object.keys(H.more)] as string[]; if (new Set(cards).size !== cards.length || cards.some((c) => !all.includes(c))) return qyNo("fields"); this.homes.set(by, [...cards]); this.change("home", { cards: [...cards] }); return { ok: true }; }
  private limitList = new Map<string, number>();
  limit(site: string): number { return this.limitList.get(site) ?? QUERY_REG.news.limit; }
  setLimit(by: string, site: string, places: number): QyDo { const w = this.may(by, "research"); if (w) return qyNo(w); if (!this.sites.has(site)) return qyNo("not_found"); if (!Number.isSafeInteger(places) || places < 1 || places > QUERY_REG.news.limit_most) return qyNo("fields"); this.limitList.set(site, places); this.note(by, "limit", site); this.change("limit", { site, places }); return { ok: true }; }
  // ---- what finished ads really did
  private resultList = new Map<string, QyAdResult[]>();
  adResults(site: string): readonly QyAdResult[] { return this.resultList.get(site) ?? []; }
  adResult(by: string, site: string, x: Omit<QyAdResult, "day">): QyDo { const w = this.may(by, "research"), ok = (n: number): boolean => Number.isSafeInteger(n) && n >= 0; if (w) return qyNo(w); if (!this.sites.has(site)) return qyNo("not_found"); const l = this.adResults(site); if (!ok(x.clicks) || !x.clicks || !ok(x.cost) || !ok(x.orders) || x.orders > x.clicks || (x.expected !== null && !ok(x.expected))) return qyNo("fields"); if (l.length >= QUERY_REG.more.results_most) return qyNo("plan_limit"); const r = { ...x, day: this.day() }; this.resultList.set(site, [...l, r]); this.note(by, "ad_result", site); this.change("ad_result", { site, ...r }); return { ok: true }; }
  // ---- reports the business composes itself, a first draft of a text, and the key for the server's log
  private sheetList = new Map<string, QySheet[]>();
  sheets(site: string): readonly QySheet[] { return this.sheetList.get(site) ?? []; }
  keepSheet(by: string, site: string, x: QySheet): QyDo { const w = this.may(by, "research"), R = QUERY_REG.reports; if (w) return qyNo(w); if (!this.sites.has(site)) return qyNo("not_found"); const name = qlLine(x.name), note = x.note.trim(), l = this.sheets(site).filter((s) => s.name !== name); if (!name || name.length > R.name_letters || note.length > R.note_letters || !x.parts.length || new Set(x.parts).size !== x.parts.length || x.parts.some((p) => !(R.parts as readonly string[]).includes(p))) return qyNo("fields"); if (l.length >= R.most) return qyNo("plan_limit"); const s = { name, note, parts: [...x.parts], monthly: x.monthly }; this.sheetList.set(site, [...l, s].sort((a, b) => (a.name < b.name ? -1 : 1))); this.note(by, "report_kept", name); this.change("sheet", { site, ...s }); return { ok: true }; }
  dropSheet(by: string, site: string, name: string): QyDo { const w = this.may(by, "research"); if (w) return qyNo(w); const l = this.sheets(site); if (!l.some((s) => s.name === name)) return qyNo("not_found"); this.sheetList.set(site, l.filter((s) => s.name !== name)); this.note(by, "report_removed", name); this.change("sheet_out", { site, name }); return { ok: true }; }
  /** A draft counts as one research report of the month; offline it waits. */
  draftText(by: string, site: string, plan: QyTextTask): QyDo<{ waits: boolean }> { const w = this.may(by, "draft"); if (w) return qyNo(w); if (!this.sites.has(site)) return qyNo("not_found"); if (!this.doors.draftText) return qyNo("no_door"); const go = (): boolean => this.left().reports > 0 && this.doors.draftText!(site, plan) && (this.month().reports++, true); if (!this.online && !this.doors.keeps) { this.later("research", `${site} ${plan.word}`, go); return { ok: true, waits: true }; } return go() ? { ok: true, waits: !this.online } : qyNo(this.left().reports ? "no_door" : "plan_limit"); }
  logKey(by: string, site: string): QyDo<{ key: string }> { const w = this.may(by, "connect"); if (w) return qyNo(w); if (!this.sites.has(site)) return qyNo("not_found"); if (this.hasCloud && !this.sites.get(site)!.proven) return qyNo("prove_first"); if (!this.online) return qyNo("offline"); const key = this.doors.logKey?.(site); if (key === null || key === undefined) return qyNo("no_door"); this.sites.get(site)!.logs = true; this.note(by, "log_key", site); return { ok: true, key }; }
  // ---- notes on days, the words by which the business judges what is said of it, and telling search engines
  private markList = new Map<string, { day: string; text: string }[]>(); private toneList = new Map<string, { word: string; good: boolean }[]>(); private announces = new Set<string>();
  private asideList = new Map<string, QyAside[]>();
  asides(site: string): readonly QyAside[] { return this.asideList.get(site) ?? []; }
  isAside(site: string, id: string, page: string): boolean { return this.asides(site).some((a) => a.id === id && (a.page === "" || a.page === page)); }
  /** Sets a finding aside with the reason, for one page or (page empty) the whole website. */
  setAside(by: string, site: string, id: string, page: string, typed: string): QyDo {
    const w = this.may(by, "approve"); if (w) return qyNo(w); if (!this.sites.has(site)) return qyNo("not_found"); const why = qlLine(typed), l = this.asides(site).filter((a) => a.id !== id || a.page !== page); if (!why || why.length > QUERY_REG.set_aside.letters) return qyNo("fields"); if (l.length >= QUERY_REG.set_aside.most) return qyNo("plan_limit");
    this.asideList.set(site, [{ id, page, why, who: by, day: this.day(), n: 1 }, ...l]); this.note(by, "aside", id); this.change("aside", { site, id, page, why, on: true }); return { ok: true }; }
  countAgain(by: string, site: string, id: string, page: string): QyDo { const w = this.may(by, "approve"); if (w) return qyNo(w); const l = this.asides(site), m = l.filter((a) => a.id !== id || a.page !== page); if (l.length === m.length) return qyNo("not_found"); this.asideList.set(site, m); this.note(by, "aside", id); this.change("aside", { site, id, page, on: false }); return { ok: true }; }
  marks(site: string): readonly { day: string; text: string }[] { return this.markList.get(site) ?? []; }
  // ---- which page to write when
  private writeList = new Map<string, QyWriting[]>();
  writing(site: string): QyWriting[] { return this.writeList.get(site) ?? []; }
  /** Planned, moved to another month, or finished (page: its path). */
  toWrite(by: string, site: string, typed: string, month: string, page = ""): QyDo {
    const w = this.may(by, "research"), W = QUERY_REG.to_write, word = qyNorm(typed), l = this.writing(site), old = l.find((x) => x.word === word), n = (m: string): number => Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7)), far = n(month) - n(this.day()); if (w) return qyNo(w); if (!this.sites.has(site)) return qyNo("not_found"); if (qyFault(typed) || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || (old?.month !== month && (far < 0 || far > W.months)) || (page && !page.startsWith("/"))) return qyNo("fields");
    if (old && old.month === month && old.page === page) return qyNo("already_done"); if (!old && l.length >= W.most) return qyNo("plan_limit"); const row = { word, month, page, who: old?.who ?? by }; this.writeList.set(site, [...l.filter((x) => x.word !== word), row].sort((a, b) => (a.month === b.month ? (a.word < b.word ? -1 : 1) : a.month < b.month ? -1 : 1))); this.note(by, "writing", word); this.change("writing", { site, ...row }); return { ok: true }; }
  dropWrite(by: string, site: string, word: string): QyDo { const w = this.may(by, "research"); if (w) return qyNo(w); const l = this.writing(site); if (!l.some((x) => x.word === word)) return qyNo("not_found"); this.writeList.set(site, l.filter((x) => x.word !== word)); this.note(by, "writing_out", word); this.change("writing_out", { site, word }); return { ok: true }; }
  mark(by: string, site: string, day: string, typed: string): QyDo { const w = this.may(by, "research"); if (w) return qyNo(w); if (!this.sites.has(site)) return qyNo("not_found"); const text = qlLine(typed), l = this.marks(site); if (!text || text.length > QUERY_REG.see.note_letters || !/^\d{4}-\d{2}-\d{2}$/.test(day) || day > this.day()) return qyNo("fields"); if (l.some((m) => m.day === day && m.text === text)) return qyNo("already_done"); if (l.length >= QUERY_REG.see.notes_most) return qyNo("plan_limit"); this.markList.set(site, [...l, { day, text }].sort((a, b) => (a.day === b.day ? (a.text < b.text ? -1 : 1) : a.day < b.day ? 1 : -1))); this.note(by, "mark", day); this.change("mark", { site, day, text }); return { ok: true }; }
  dropMark(by: string, site: string, day: string, text: string): QyDo { const w = this.may(by, "research"); if (w) return qyNo(w); const l = this.marks(site); if (!l.some((m) => m.day === day && m.text === text)) return qyNo("not_found"); this.markList.set(site, l.filter((m) => m.day !== day || m.text !== text)); this.note(by, "mark_removed", day); this.change("mark_out", { site, day, text }); return { ok: true }; }
  tones(site: string): readonly { word: string; good: boolean }[] { return this.toneList.get(site) ?? []; }
  tone(by: string, site: string, typed: string, good: boolean): QyDo { const w = this.may(by, "research"); if (w) return qyNo(w); if (!this.sites.has(site)) return qyNo("not_found"); const word = qlLine(typed), l = this.tones(site).filter((x) => x.word !== word); if (!word || word.length > QUERY_REG.see.tone_letters) return qyNo("fields"); if (l.length >= QUERY_REG.see.tone_most) return qyNo("plan_limit"); this.toneList.set(site, [...l, { word, good }]); this.change("tone", { site, word, good }); return { ok: true }; }
  dropTone(by: string, site: string, word: string): QyDo { const w = this.may(by, "research"); if (w) return qyNo(w); const l = this.tones(site); if (!l.some((x) => x.word === word)) return qyNo("not_found"); this.toneList.set(site, l.filter((x) => x.word !== word)); this.change("tone_out", { site, word }); return { ok: true }; }
  announcing(site: string): boolean { return this.announces.has(site); }
  /** Search engines hear of new, changed and gone pages only when an owner or a manager wants it. */
  announce(by: string, site: string, on: boolean): QyDo { const w = this.may(by, "approve"); if (w) return qyNo(w); if (!this.sites.has(site)) return qyNo("not_found"); if (on) this.announces.add(site); else this.announces.delete(site); this.note(by, on ? "announce_on" : "announce_off", site); this.change("announce", { site, on }); return { ok: true }; }
  // ---- a person's own labels on followed words
  private tagList = new Map<string, Map<string, Set<string>>>();
  tags(site: string, word: string): string[] { return [...(this.tagList.get(site)?.get(qyNorm(word)) ?? [])].sort(); }
  allTags(site: string): string[] { return [...new Set([...(this.tagList.get(site)?.values() ?? [])].flatMap((s) => [...s]))].sort(); }
  tag(by: string, site: string, word: string, typed: string, on: boolean): QyDo { const w = this.may(by, "research"); if (w) return qyNo(w); const k = qyNorm(word), tag = qlLine(typed).slice(0, QUERY_REG.hard.tag_letters).trim(); if (!tag) return qyNo("fields"); if (!this.followed(site).includes(k)) return qyNo("not_found"); if (on && !this.allTags(site).includes(tag) && this.allTags(site).length >= QUERY_REG.hard.tags_most) return qyNo("plan_limit"); const m = this.tagList.get(site) ?? this.tagList.set(site, new Map()).get(site)!, s = m.get(k) ?? m.set(k, new Set()).get(k)!; if (on) s.add(tag); else s.delete(tag); this.change("tag", { site, word: k, tag, on }); return { ok: true }; }
  // ---- old figures from the tools used before (rules: queryhist.ts)
  private oldList = new Map<string, QyHist[]>(); private elsewhere = 0;
  history(site: string): readonly QyHist[] { return this.oldList.get(site) ?? []; }
  /** Joins what the same tool gave before; for the same word and day the newer file counts. */
  bringHistory(by: string, site: string, typed: string, kind: QyHistKind, rows: readonly QyHistRow[]): QyDo<{ joined: number }> { const w = this.may(by, "research"); if (w) return qyNo(w); if (!this.sites.has(site)) return qyNo("not_found"); const tool = qlLine(typed).slice(0, 60); if (!tool || !rows.length) return qyNo("fields"); const l = this.history(site), R = QUERY_REG.history, old = l.find((h) => h.tool === tool && h.kind === kind), key = (r: QyHistRow): string => `${r.word}\n${r.country}\n${r.day}`; if (!old && new Set([...l.map((h) => h.tool), tool]).size > R.tools_max) return qyNo("plan_limit"); const m = new Map([...(old?.rows ?? []), ...rows].map((r) => [key(r), r])); if (l.reduce((n, h) => n + (h === old ? 0 : h.rows.length), m.size) > R.rows_max) return qyNo("plan_limit"); this.oldList.set(site, [...l.filter((h) => h !== old), { tool, kind, rows: [...m.values()] }]); for (let i = 0; i < rows.length; i += R.send_rows) this.change("history", { site, tool, kind, rows: rows.slice(i, i + R.send_rows).map((r) => [r.word, r.country, r.day, r.value]) }); this.note(by, "history", tool); return { ok: true, joined: rows.length }; }
  dropHistory(by: string, site: string, tool: string, kind: QyHistKind): QyDo { const w = this.may(by, "research"); if (w) return qyNo(w); const l = this.history(site); if (!l.some((h) => h.tool === tool && h.kind === kind)) return qyNo("not_found"); this.oldList.set(site, l.filter((h) => h.tool !== tool || h.kind !== kind)); this.note(by, "history_removed", tool); this.change("history_out", { site, tool, kind }); return { ok: true }; }
  /** The owner alone, with consent, and only while connected: money of the business's own account hangs on it. */
  connectAi(by: string, assistant: string, most: number, consent: boolean): QyDo { if (this.role(by) !== "owner") return qyNo("only_owner"); if (!consent) return qyNo("no_consent"); if (!Number.isSafeInteger(most) || most < 1 || most > QUERY_REG.answers.asks_max) return qyNo("fields"); if (!this.online) return qyNo("offline"); if (!this.doors.connectAi?.(assistant, most)) return qyNo("no_door"); this.note(by, "ai_connected", assistant); return { ok: true }; }
  endAi(by: string, assistant: string): QyDo { if (this.role(by) !== "owner") return qyNo("only_owner"); this.note(by, "ai_ended", assistant); this.change("cut", { what: "ai", assistant }); return { ok: true }; }
  /** The key a server sends its log with opens nothing any more. */
  endLogKey(by: string, site: string): QyDo { const w = this.may(by, "connect"); if (w) return qyNo(w); const s = this.sites.get(site); if (!s?.logs) return qyNo("not_found"); s.logs = false; this.change("cut", { what: "log", site }); return { ok: true }; }
  /** A page the law asks for is never removed or joined away. */
  setLaw(by: string, page: string, on: boolean): QyDo { const w = this.may(by, "approve"); if (w) return qyNo(w); const site = qySite(page); if (!this.sites.has(site)) return qyNo("not_yours"); const l = new Set(this.law(site)); if (on) l.add(page); else l.delete(page); this.lawful.set(site, l); this.note(by, on ? "law_page" : "law_page_out", page); this.change("law", { site, page, on }); return { ok: true }; }
  private day(): string { return new Date(this.now() * 1000).toISOString().slice(0, 10); }
  /** Asks the cloud to read the listed pages for a page plan; offline it waits. */
  outline(by: string, site: string, word: string, typed: readonly string[], country = ""): QyDo<{ waits: boolean }> { const w = this.may(by, "research"); if (w) return qyNo(w); if (!this.sites.has(site)) return qyNo("not_found"); const l = [...new Set(typed.map((x) => x.trim()).filter(Boolean).map((x) => qyAddress(/^https?:/i.test(x) ? x : ["https", x].join("://"))))]; if (!qyNorm(word) || !l.length) return qyNo("fields"); if (l.includes(null)) return qyNo("bad_address"); if (l.length < 3 || l.length > QUERY_REG.answers.outline_max) return qyNo("too_few"); if (!this.doors.outline) return qyNo("no_door"); const go = (): boolean => this.left().reports > 0 && this.left().pages >= l.length && this.doors.outline!(site, qyNorm(word), l as string[], country) && (this.month().reports++, true); if (!this.online && !this.doors.keeps) { this.later("research", `${site} ${qyNorm(word)} ${country}`.trim(), go); return { ok: true, waits: true }; } return go() ? { ok: true, waits: !this.online } : qyNo("plan_limit"); }
  /** Asks the cloud for many pages or words together; `no_door` where the page works on its own figures. */
  bringTable(by: string, site: string, lines: string[]): QyDo { if ([null, "client"].includes(this.role(by))) return qyNo("not_allowed"); if (!lines.length) return qyNo("fields"); if (lines.length > QUERY_REG.table.lines) return qyNo("too_many"); return this.doors.table?.(site, lines) ? { ok: true } : qyNo("no_door"); }
  bringReviews(by: string, site: string): QyDo { const w = this.may(by, "research"); return w ? qyNo(w) : this.doors.reviews?.(site) ? { ok: true } : qyNo("no_door"); }
  pageList(site: string): QyDo { return this.doors.pageList?.(site) ? { ok: true } : qyNo("no_door"); }
  /** The meanings one word can have, each with words that show it: "car: engine, dealer". */
  private meaningList = new Map<string, QyMeaningOf[]>();
  meanings(site: string): readonly QyMeaningOf[] { return this.meaningList.get(site) ?? []; }
  setMeanings(by: string, site: string, typed: string, lines: string): QyDo { const w = this.may(by, "research"), word = qyNorm(typed); if (w) return qyNo(w); if (!this.sites.has(site)) return qyNo("not_found"); const l = lines.split("\n").map((x) => x.trim()).filter(Boolean).map((x): [string, string[]] => { const i = x.search(/[:：]/); return i < 0 ? ["", []] : [qlLine(x.slice(0, i)).slice(0, 60), x.slice(i + 1).split(/[,،、，;]/).map(qyNorm).filter(Boolean).slice(0, QUERY_REG.answers.signs_most)]; }); if (!word || !l.length || l.length > QUERY_REG.answers.meanings_most || l.some(([n, s]) => !n || !s.length)) return qyNo("fields"); this.meaningList.set(site, [...this.meanings(site).filter((m) => m.word !== word), { word, lines: l }]); this.change("meaning", { site, word, lines: l }); this.note(by, "meaning", word); return { ok: true }; }
  // ---- checking a website
  /** Asks the cloud to check a website now; offline it waits and begins by itself. */
  checkNow(by: string, site: string): QyDo<{ waits: boolean }> { const w = this.may(by, "research"); if (w) return qyNo(w); if (!this.sites.has(site)) return qyNo("not_found"); if (!this.doors.check) return qyNo("no_door"); const go = (): boolean => this.doors.check!(site); if (!this.online && !this.doors.keeps) { this.later("crawl", site, go); return { ok: true, waits: true }; } return go() ? { ok: true, waits: !this.online } : qyNo("plan_limit"); }
  check(who: string, site: string, pages: QyPage[], whole: Record<string, number>, visits: (page: string) => number = () => 0): QyDo<{ health: number | null; findings: QyFinding[]; asked: number; pages: number; stopped_at_limit: boolean }> {
    const w = this.may(who, "research"); if (w) return qyNo(w); const s = this.see(who, site); if (!s.ok) return s; const take = this.usePages(pages.length); if (!take && pages.length) return qyNo("plan_limit");
    const r = [...pages.slice(0, take).map((p) => qyCheck(p.facts, p.address, p.data)), qyCheck(whole, s.site.address)]; return { ok: true, health: qyHealth(r), findings: qyFirst(r.flatMap((x) => x.findings), visits), asked: r.reduce((n, x) => n + x.asked, 0), pages: take, stopped_at_limit: take < pages.length };
  }
  /** What the all-day watch saw: down or hidden is told once, and again only after it was well in between. */
  private ill = new Map<string, string>();
  watch(site: string, seen: { status: number; hidden: boolean }): QyNews | null { const x: QyNews | null = seen.status === 0 || seen.status >= 500 ? "query_site_down" : seen.hidden ? "query_site_hidden" : null; if (!x) { this.ill.delete(site); return null; } if (this.ill.get(site) === x) return null; this.ill.set(site, x); for (const [p, r] of this.people) if (r === "owner" || r === "manager") this.doors.tell?.(p, x, site); return x; }

  // ---- fixes
  draftFix(by: string, f: { site: string; page: string; check: string; before: string; after: string }): QyDo<{ id: string }> { if (by !== "LynkAssist") { const w = this.may(by, "draft"); if (w) return qyNo(w); } if (!this.sites.has(f.site)) return qyNo("not_found"); if (qySite(f.page) !== f.site) return qyNo("not_yours"); if (f.before === f.after) return qyNo("already_done"); if (f.after.length > ((QUERY_REG.fixes.text_max as Record<string, number>)[f.check] ?? 0)) return qyNo("too_long"); if ([...this.fixes.values()].some((x) => x.page === f.page && x.check === f.check && (x.state === "draft" || x.state === "approved"))) return qyNo("already_done"); const id = `f${++this.n}`; this.fixes.set(id, { id, ...f, state: "draft", by, approved_by: null, live_at: null, reason: null }); this.change("fix", { site: f.site, page: f.page, check: f.check, before: f.before, after: f.after, assist: by === "LynkAssist" }); return { ok: true, id }; }
  /** Which part of a page LynkAssist can write to settle a finding; null when it is another kind of work. */
  static partOf(check: string): "title" | "description" | null { return (Object.entries(QUERY_REG.fixes.from_checks) as ["title" | "description", readonly string[]][]).find(([, l]) => l.includes(check))?.[0] ?? null; }
  openFix(page: string, part: string): QyFix | null { return [...this.fixes.values()].reverse().find((x) => x.page === page && x.check === part && ["draft", "approved", "live"].includes(x.state)) ?? null; }
  /** LynkAssist drafts it in the cloud; a person approves. Offline it waits with the other changes. */
  askFix(by: string, site: string, page: string, part: string): QyDo { const w = this.may(by, "draft"); if (w) return qyNo(w); if (!this.sites.has(site)) return qyNo("not_found"); if (qySite(page) !== site) return qyNo("not_yours"); if (this.openFix(page, part)) return qyNo("already_done"); const r = this.online ? this.doors.lineFix?.(page, part) : undefined; if (r === null) return qyNo("not_clear"); this.change("fix_ask", { site, page, check: part }); if (r) this.takeFixes([{ site, page, check: part, before: r.before, after: r.after, state: "draft", by: "LynkAssist", approved_by: null, live_at: null, reason: null }]); return { ok: true }; }
  /** Fixes the cloud holds, from other devices and from LynkAssist's weekly work. One open fix for each part of a page. */
  takeFixes(rows: readonly Omit<QyFix, "id">[]): void { for (const r of rows) { if (!this.sites.has(r.site) || this.openFix(r.page, r.check)) continue; const id = `f${++this.n}`; this.fixes.set(id, { id, ...r }); } }
  private told(f: QyFix, to: QyFix["state"]): void { this.change("fix_move", { site: f.site, page: f.page, check: f.check, to, reason: f.reason }); }
  // ---- after a move, and what others write about the business (querysite.ts)
  private readonly listed = new Map<string, Set<string>>();
  /** Old addresses of this website are looked at once a week for 90 days. */
  watchMoved(by: string, site: string, pairs: readonly (readonly [string, string])[]): QyDo { const w = this.may(by, "draft"); if (w) return qyNo(w); if (!this.sites.has(site)) return qyNo("not_found"); if (!pairs.length || pairs.length > QUERY_REG.moved.most) return qyNo("too_many"); if (pairs.some(([a, b]) => a === b || qySite(a) !== site || qySite(b) !== site)) return qyNo("not_yours"); this.change("moved", { site, pairs: pairs.map((x) => [...x]) }); this.note(by, "moved", site); return { ok: true }; }
  listings(site: string): string[] { return [...(this.listed.get(site) ?? [])]; }
  addListing(by: string, site: string, typed: string): QyDo { const w = this.may(by, "research"); if (w) return qyNo(w); if (!this.sites.has(site)) return qyNo("not_found"); const a = qyAddress(/^[a-z]+:/i.test(typed.trim()) ? typed.trim() : ["https", typed.trim()].join("://")); if (!a || !qySite(a)?.includes(".") || qySite(a) === site) return qyNo("bad_address"); if (qyEngineHost(a)) return qyNo("engine"); const l = this.listed.get(site) ?? this.listed.set(site, new Set()).get(site)!; if (l.has(a)) return qyNo("already_done"); if (l.size >= QUERY_REG.listings.most) return qyNo("plan_limit"); l.add(a); this.change("listing", { site, address: a }); this.note(by, "listing", qySite(a)!); return { ok: true }; }
  dropListing(by: string, site: string, address: string): QyDo { const w = this.may(by, "research"); if (w) return qyNo(w); if (!this.listed.get(site)?.delete(address)) return qyNo("not_found"); this.change("listing_out", { site, address }); this.note(by, "listing_removed", qySite(address)!); return { ok: true }; }
  private move(f: QyFix, to: QyFix["state"]): boolean { return (QUERY_REG.fixes.moves[f.state] as readonly string[]).includes(to); }
  /** Never LynkAssist, and never the person who wrote it unless they are the only owner or manager. */
  approve(by: string, id: string): QyDo { const w = this.may(by, "approve"); if (w) return qyNo(w); const f = this.fixes.get(id); if (!f) return qyNo("not_found"); if (!this.move(f, "approved")) return qyNo("wrong_state"); if (f.by === by && [...this.people].some(([p, r]) => p !== by && (r === "owner" || r === "manager"))) return qyNo("same_person"); f.state = "approved"; f.approved_by = by; this.told(f, "approved"); this.note(by, "fix_approved", id); return { ok: true }; }
  refuse(by: string, id: string, reason: string): QyDo { const w = this.may(by, "approve"); if (w) return qyNo(w); const f = this.fixes.get(id); if (!f) return qyNo("not_found"); if (!reason.trim()) return qyNo("needs_reason"); if (!this.move(f, "refused")) return qyNo("wrong_state"); f.state = "refused"; f.reason = reason.trim(); this.told(f, "refused"); this.note(by, "fix_refused", id); return { ok: true }; }
  /** Puts it on the page through that page's own service, or says it must be done by hand. */
  goLive(by: string, id: string, by_hand = false): QyDo { const w = this.may(by, "approve"); if (w) return qyNo(w); const f = this.fixes.get(id); if (!f) return qyNo("not_found"); if (!this.move(f, "live")) return qyNo("wrong_state"); if (!this.online) return qyNo("offline"); if (!by_hand && !this.doors.page?.(f.page, f.check, f.after)) return qyNo("no_door"); f.state = "live"; f.live_at = this.now(); this.told(f, "live"); this.note(by, "fix_live", id); return { ok: true }; }
  undo(by: string, id: string, by_hand = false): QyDo { const w = this.may(by, "approve"); if (w) return qyNo(w); const f = this.fixes.get(id); if (!f) return qyNo("not_found"); if (!this.move(f, "undone") || this.now() - f.live_at! > QUERY_REG.fixes.undo_days * 86_400) return qyNo("wrong_state"); if (!this.online) return qyNo("offline"); if (!by_hand && !this.doors.page?.(f.page, f.check, f.before)) return qyNo("no_door"); f.state = "undone"; this.undone++; this.told(f, "undone"); this.note(by, "fix_undone", id); return { ok: true }; }

  // ---- offline
  /** Saved reports, drafts and lists open without a connection. What needs the web waits, in order, and runs once when it is back. */
  later(what: keyof { crawl: 1; research: 1; send_fix: 1; connect: 1 }, about: string, run: () => void): "done" | "waiting" { if (this.online) { run(); return "done"; } if (!this.waiting.some((w) => w.what === what && w.about === about)) this.waiting.push({ id: ++this.n, what, about, run }); return "waiting"; }
  get queue(): { what: string; about: string }[] { return this.waiting.map(({ what, about }) => ({ what, about })); }
  back(): number { this.online = true; const l = this.waiting; this.waiting = []; for (const w of l) w.run(); return l.length; }

  // ---- own counter and search box: totals, nobody in them
  /** Steps from page to page, as totals; a step is no new visit. */
  private wayList = new Map<string, number>();
  ways(site: string): QyWay[] { return [...this.wayList].map(([k, n]) => { const [s, from, to] = k.split("\n") as [string, string, string]; return { s, from, to, n }; }).filter((x) => x.s === site).map(({ from, to, n }) => ({ from, to, n })); }
  count(site: string, v: { day: string; page: string; kind_of_source: string; kind_of_device: string } & Record<string, unknown>): QyDo { if (!this.sites.has(site)) return qyNo("not_found"); const extra = Object.keys(v).filter((k) => !(QUERY_REG.privacy.counter_keeps as readonly string[]).includes(k)); if (extra.length) return qyNo("private"); const a = qyAddress(v.page, this.sites.get(site)!.address); if (!a || qySite(a) !== site) return qyNo("not_yours"); const page = new URL(a).pathname; if (typeof v["before"] === "string") { const k = [site, v["before"], page].join("\n"); this.wayList.set(k, (this.wayList.get(k) ?? 0) + 1); return { ok: true }; } const k = [site, v.day, page, v.kind_of_source, v.kind_of_device].join("\n"); this.visits.set(k, (this.visits.get(k) ?? 0) + 1); return { ok: true }; }
  /** since: a day (2026-12-01); nothing before it is counted. */
  visitsOf(site: string, by: "page" | "source" | "device" | "day", since = ""): Record<string, number> { const at = { day: 1, page: 2, source: 3, device: 4 }[by], o: Record<string, number> = {}; for (const [k, n] of this.visits) { const p = k.split("\n"); if (p[0] === site && p[1]! >= since) o[p[at]!] = (o[p[at]!] ?? 0) + n; } return o; }
  /** Words typed in the website's search box. Anything that looks like a person is thrown away before it is counted. */
  searched(site: string, typed: string, found: boolean): "counted" | "thrown_away" { const w = qyNorm(typed); if (!w || /@|\d{6,}/.test(typed.replace(/[\s().-]/g, "")) || w.split(" ").length > QUERY_REG.keywords.max_words) return "thrown_away"; const k = `${site}\n${found ? "found" : "nothing"}\n${w}`; this.finds.set(k, (this.finds.get(k) ?? 0) + 1); return "counted"; }
  searches(site: string, found: boolean): { word: string; n: number }[] { const head = `${site}\n${found ? "found" : "nothing"}\n`, l = [...this.finds].filter(([k]) => k.startsWith(head)).map(([k, n]) => ({ word: k.slice(head.length), n })); return l.filter((x) => x.n >= QUERY_REG.privacy.min_group).sort((a, b) => b.n - a.n || (a.word < b.word ? -1 : 1)); }

  // ---- outside free sources may stop
  stopSource(s: QySource, day: string): void { this.stopped.set(s, day); for (const [p, r] of this.people) if (r === "owner") this.doors.tell?.(p, "query_source_stopped", s); }
  /** An old figure keeps its day and says its source has stopped. Nothing is bought to replace it. */
  sourceState(s: QySource): { state: "working" } | { state: "stopped"; since: string } { const d = this.stopped.get(s); return d ? { state: "stopped", since: d } : { state: "working" }; }

  // ---- doors
  toAds(by: string, d: QyAdDraft): QyDo<{ id: string }> { const w = this.may(by, "draft"); if (w) return qyNo(w); if (!this.doors.ads) return qyNo("no_door"); const id = this.doors.ads(d, by); this.note(by, "advert_draft", id); return { ok: true, id }; }
  sales(who: string, page: string, from: string, to: string): QyDo<{ orders: number; money: number; currency: string }> { const s = this.see(who, qySite(page)); if (!s.ok) return s; const x = this.doors.sales?.(page, from, to); return x ? { ok: true, ...x } : qyNo("no_door"); }
  /** `about` names the finding whatever the language of its words, so the same finding never becomes two open tasks. */
  private tasks = new Map<string, string>();
  get hasTasks(): boolean { return this.doors.task !== undefined; }
  tasked(about: string): boolean { const id = this.tasks.get(about); return id !== undefined && (this.doors.taskOpen?.(id) ?? true); }
  toTask(by: string, title: string, about = title): QyDo<{ id: string }> { const w = this.may(by, "draft"); if (w) return qyNo(w); if (!this.doors.task) return qyNo("no_door"); if (!title.trim()) return qyNo("needs_reason"); if (this.doors.taskOpen && this.tasked(about)) return { ok: true, id: this.tasks.get(about)! }; const id = this.doors.task(title, by, about); if (id === null) return qyNo("not_allowed"); this.tasks.set(about, id); this.note(by, "task_made", id); return { ok: true, id }; }
}

/** LynkOmni's own searches: totals only. A word shows once enough different businesses' pages were searched for it, never who searched. */
export class QyPool {
  private n = new Map<string, Map<string, number>>();
  add(source: QySource, group: string, word: string, count: number): QyDo { if (!QUERY_REG.sources[source].pool) return qyNo("private"); const w = qyNorm(word), m = this.n.get(w) ?? this.n.set(w, new Map()).get(w)!; m.set(group, (m.get(group) ?? 0) + count); return { ok: true }; }
  read(word: string): number | null { const m = this.n.get(qyNorm(word)); return !m || m.size < QUERY_REG.privacy.min_group ? null : [...m.values()].reduce((a, b) => a + b, 0); }
}
/** The Fair Compare club: a member gives a total and sees where it stands. Under five members, or when one can be worked out, nothing shows. */
export class QyClub {
  private m = new Map<string, { trade: string; visits: number }>();
  give(member: string, trade: string, visits: number, source: QySource, yes: boolean): QyDo { if (!yes) return qyNo("no_consent"); if (source !== "counter" && source !== "by_hand") return qyNo("private"); this.m.set(member, { trade, visits }); return { ok: true }; }
  leave(member: string): void { this.m.delete(member); }
  see(member: string): QyDo<{ members: number; low: number; middle: number; high: number; place_pct: number }> { const me = this.m.get(member); if (!me) return qyNo("not_a_member"); const v = [...this.m.values()].filter((x) => x.trade === me.trade).map((x) => x.visits).sort((a, b) => a - b), n = v.length; if (n < QUERY_REG.privacy.min_group) return qyNo("too_few"); const r = (x: number): number => { const p = 10 ** Math.max(0, String(Math.floor(x)).length - 2); return Math.round(x / p) * p; }; return { ok: true, members: n, low: r(v[n >> 2]!), middle: r(v[n >> 1]!), high: r(v[(n * 3) >> 2]!), place_pct: Math.floor((v.filter((x) => x < me.visits).length * 100) / n) }; }
}
/** One month's money: what plans really brought (refunds and failed payments out) against the measured cost of servers. Data suppliers are always 0. */
export function qyMonth(rows: { plan: QyPlan; paid: number; refunded: number; failed: boolean; server: number }[]): { by: Record<QyPlan, { income: number; server: number; covered: boolean }>; suppliers: 0; income: number; server: number } {
  const by = { free: { income: 0, server: 0, covered: true }, plus: { income: 0, server: 0, covered: true }, pro: { income: 0, server: 0, covered: true }, max: { income: 0, server: 0, covered: true } } as Record<QyPlan, { income: number; server: number; covered: boolean }>; let income = 0, server = 0;
  for (const r of rows) { const i = r.failed ? 0 : r.paid - r.refunded; by[r.plan].income += i; by[r.plan].server += r.server; income += i; server += r.server; } for (const x of Object.values(by)) x.covered = x.server <= x.income; return { by, suppliers: 0, income, server };
}
