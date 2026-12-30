/** A business's own help desk at work (SUPPORT, owner locked 2026-12-25; claude/lynkomni-support-chat-plans.md sections 1, 2, 5 and 6):
 *  its people and teams, opening hours, promises, kinds of question, ready answers, help articles, rules, tickets, reports and its data
 *  to take with it. It works alone, with no other LynkOmni service. Limits come only from catalog/support-plans.v1.json; who may solve a
 *  ticket and the order of the line only from ts/src/supportroute.ts; open hours only from ts/src/bizcal.ts. Every step takes the time it
 *  happened, so work done without internet joins later in its true order and once. Names here start with oh. */
import { SUPPORT_PLANS } from "./supportplans.generated.js";
import { bizAdd, bizMinutes } from "./bizcal.js";
import type { BizCalendar } from "./bizcal.js";
import { spHas, spLimit } from "./supportplan.js";
import type { SpLimit, SpTier } from "./supportplan.js";
import { srChoose, srFreeAt, srFreeTimes, srOrder } from "./supportroute.js";
import type { SrBusy, SrTalk } from "./supportroute.js";
import { SUPPORT_RULES } from "./support.generated.js";
import { format, luhnDigit } from "./idformat.js";

const OH = SUPPORT_PLANS.desk;
const OH_TIERS: readonly SpTier[] = ["free", "plus", "pro", "max"];
export type OhRole = keyof typeof OH.roles;
export type OhRight = "people" | "set_up" | "answer" | "review" | "reports" | "take_data";
export type OhWay = keyof typeof OH.ways;
export type OhStep = "waiting" | "with_helper" | "for_customer" | "solved" | "closed";
export type OhWhen = "opened" | "written" | "late" | "quiet" | "passed" | "solved" | "rated";
export type OhThen = "team" | "helper" | "urgent" | "label" | "note" | "ready_answer" | "tell_lead" | "solve" | "aside" | "ask_team";
/** What must also be true of the ticket: its kind, how it came, its language, country, brand or label, whether the team is open, whether the customer has a time of their own; at most so many stars; quiet for so many hours. */
/** as: the username they were asked by; name: from their yes on; left: they wrote and went, so their lines keep a name. */
export interface OhWith { as: string; who: string; name: string; yes: boolean; left?: true }
export interface OhOnly { /** One of the conditions is enough. */ any?: string; kind?: string; way?: string; lang?: string; country?: string; brand?: string; label?: string; time?: string; own_time?: string; stars?: number; hours?: number }
export interface OhRuleSet { when: OhWhen; words: string[]; then: OhThen; value: string; only?: OhOnly }
export interface OhLive { waiting: number; longest: number; late: number; with_helper: number; for_customer: number; teams: { id: string; waiting: number; open: number }[]; here: { id: string; open: number; most: number }[]; away: { id: string; break: string }[] }
export interface OhDays { days: { day: number; asked: number; solved: number; in_time: number; answered: number; /** Not solved at the end of the day. */ open: number }[]; hours: number[] }
export type OhWhy = "not_found" | "rights" | "limit" | "empty" | "same" | "plan" | "partner" | "hours" | "step" | "time" | "not_yours" | "answered_since" | "no_reason" | "own_ticket" | "not_approved" | "last_owner" | "date" | "in_use" | "stars" | "alone" | "strict" | "domain" | "changed_since" | "not_tried" | "nobody" | "field" | "net" | "link" | "no_files";
export interface OhRes { ok: boolean; why?: OhWhy; id?: string; /** For a limit: how many the plan holds. */ limit?: number; /** For something still used: the name of what uses it. */ by?: string; /** Files that must be deleted too. */ files?: string[]; /** What another business's desk opens with, after the customer's yes. */ goes?: { to: string; text: string; lang: string }; /** Kept until a second person says yes. */ waits?: boolean }

export interface OhHours { id: string; name: string; cal: BizCalendar }
export interface OhTeam { id: string; name: string; hours: string; answer: number; solve: number; /** When a customer who writes again hears something, and how often while it is worked on; absent: no promise. */ next?: number; every?: number }
/** Answer times of their own for one customer or one country; days and own opening hours make it a contract. */
export interface OhTime { id: string; what: "customer" | "country"; who: string; name: string; answer: number; solve: number; from: string; to: string; hours: string; /** How many tickets the contract includes; afterwards the usual times count. */ most?: number }
/** What tickets are looked for: a step, a team and the rest; `helper` "me" is whoever looks. */
export interface OhFind { step?: string; team?: string; kind?: string; helper?: string; brand?: string; way?: string; lang?: string; country?: string; urgent?: boolean; late?: boolean; label?: string; mark?: string; sort?: string; /** Rows under a heading each. */ group?: string; /** Words of the number, the name or what was written; never part of a kept view. */ words?: string }
export interface OhView { id: string; name: string; by: string; team: boolean; find: OhFind; show: string[] }
export interface OhPerson { id: string; name: string; role: OhRole; teams: string[]; langs: string[]; online: boolean; last: number; /** Kinds of question they know; absent: every kind of their teams. */ knows?: string[]; /** Brands they work for; absent: all. */ brands?: string[]; /** Away for a short time, under a name of the business. */ break?: string; /** How many tickets at once; absent: as many as everybody. */ most?: number; /** A role the business made itself, in place of the standard one. */ own?: string; /** Stopped by the company's own directory. */ off?: boolean; /** Since when their connection is gone. */ lost?: number; /** They fell ill or never came back: what customers write goes to a colleague. */ out?: boolean }
export interface OhOwnRole { id: string; name: string; rights: OhRight[] }
export type OhSwitch = (typeof OH.strict.switches)[number];
export type OhStrict = Record<OhSwitch, boolean> & { keep_days: number };
/** Something that waits for a second person: what, who asked, and for data who said yes. */
export interface OhWait { id: string; what: "take_data" | "strict" | "forget"; by: string; at: number; /** The rules asked for, or whose data goes. */ x: OhStrict | string | null; yes: string; till: number }
export interface OhSignIn { domain: string; state: "asked" | "live" | "refused"; only: boolean; team: string }
/** A kind of question, its team and the words customers use for it. */
export interface OhKind { id: string; name: string; team: string; words: string[]; /** Steps the helper ticks off on a ticket of this kind. */ plan?: string[] }
/** Who reads the help page: a visitor, a customer who signed in, or a helper. */
export type OhReader = "" | "customer" | "team";
/** What the business sets once for its whole desk. */
export interface OhBasics { open_days: number; signed_in: boolean; words: string[]; nets: string[]; /** Seconds an answer waits on the helper's own screen before it goes. */ undo: number; /** Who may send files. */ files: "all" | "signed" | "none"; /** Words that only say thank you; such a message leaves a solved ticket solved. */ thanks: string[] }
/** A link to another program of the business, with only the ticket's number in it. */
/** A page of the business's own website that the search finds too. */
export interface OhPage { id: string; name: string; url: string; about: string }
/** A ticket that is not a real question: out of the lists and figures for some days. */
export interface OhBinned { id: string; at: number; by: string; ticket: OhTicket }
export interface OhLink { id: string; name: string; url: string }
export interface OhQuick { id: string; name: string; does: { then: OhQuickThen; value: string }[] }
export type OhQuickThen = (typeof OH.quicks.then)[number];
export const ohBasics = (): OhBasics => ({ open_days: 14, signed_in: false, words: [], nets: [], undo: 0, files: "all", thanks: [] });
/** A problem the business knows about, at the top of its help page until its main ticket is solved. */
export interface OhKnown { id: string; text: Record<string, string>; main: string; brand: string; at: number }
/** A kind of record of the business's own, such as machines, with its fields; and one such record. */
export interface OhSortField { id: string; name: string; kind: OhFieldKind; choices: string[] }
export interface OhSort { id: string; name: string; fields: OhSortField[] }
export interface OhThing { id: string; sort: string; name: string; said: Record<string, string> }
/** Is this an answer to that field? A real day, a whole number or one with a point, one of its choices, yes or no. */
const ohFits = (f: { kind: string; choices: readonly string[] }, v: string): boolean => (f.kind === "number" ? /^-?[0-9]{1,15}(\.[0-9]{1,6})?$/.test(v) : f.kind === "day" ? ohDate(v) : f.kind === "choice" ? f.choices.includes(v) : f.kind === "yes" ? v === "yes" || v === "no" : true);
/** An address as numbers, or null: IPv4 as four, IPv6 as eight. */
function ohIp(x: string): { n: number[]; bits: 8 | 16 } | null {
  if (/^[0-9]{1,3}(\.[0-9]{1,3}){3}$/.test(x)) { const n = x.split(".").map(Number); return x.split(".").some((y) => (y.length > 1 && y[0] === "0") || Number(y) > 255) ? null : { n, bits: 8 }; }
  if (!/^[0-9a-f:]{2,39}$/.test(x)) return null; const two = x.split("::"); if (two.length > 2) return null; const part = (s: string): string[] => (s ? s.split(":") : []), a = part(two[0]!), b = part(two[1] ?? "");
  if ([...a, ...b].some((y) => !/^[0-9a-f]{1,4}$/.test(y)) || (two.length === 1 ? a.length !== 8 : a.length + b.length > 7)) return null; return { n: [...a, ...Array<string>(two.length === 1 ? 0 : 8 - a.length - b.length).fill("0"), ...b].map((y) => parseInt(y, 16)), bits: 16 };
}
/** A network as the business writes it, "203.0.113.0/24" or one address. */
export function ohNet(x: string): { n: number[]; bits: 8 | 16; size: number } | null { const m = /^([^/]+)(?:\/([0-9]{1,3}))?$/.exec(x), a = m ? ohIp(m[1]!) : null; if (!a) return null; const all = a.bits === 8 ? 32 : 128, size = m![2] === undefined ? all : Number(m![2]); return size > all ? null : { ...a, size }; }
export function ohInNet(address: string, x: string): boolean {
  const a = ohIp(address.toLowerCase()), n = ohNet(x); if (!a || !n || a.bits !== n.bits) return false; let left = n.size; for (let i = 0; i < a.n.length && left > 0; i++, left -= n.bits) { const cut = Math.max(0, n.bits - left); if (a.n[i]! >> cut !== n.n[i]! >> cut) return false; } return true;
}
export interface OhReady { id: string; title: string; text: Record<string, string>; approved: boolean; by: string; used: number; /** What it also does once sent. */ does?: OhDoes; /** Only for these kinds of question. */ kinds?: string[]; /** Whose own it is; nobody else sees it. */ own?: string }
export interface OhDoes { then: "" | "for_customer" | "solve"; kind: string }
export type OhMany = "solve" | "wait" | "urgent" | "not_urgent" | "kind" | "label" | "pass";
export interface OhManyRes { ok: boolean; why?: OhWhy; limit?: number; done?: string[]; left?: { id: string; why: OhWhy }[] }
export interface OhArticle { id: string; title: Record<string, string>; text: Record<string, string>; live: boolean; by: string; yes: number; no: number; /** How many had said yes and no when somebody last looked at it. */ judged?: number[]; /** Since when these words are the ones. */ at?: number; /** New, and waits for somebody else's yes (Max). */ wait?: true; /** Changed words that wait while customers read the old ones. */ next?: OhWords; /** Older words, the newest first. */ was?: (OhWords & { at: number })[]; /** The day it shows by itself. */ from?: number; /** It is news since then: at the top of the help page for some days. */ news?: number; section?: string; pics?: OhPicture[]; pics_n?: number; /** Only for customers who signed in, or only for the helpers; absent: everybody. */ for?: "signed" | "team" | "link"; /** Kept away from search engines. */ quiet?: true; /** Stands first on the page. */ top?: true; /** Other sections it stands in too. */ also?: string[]; /** Addresses it had on another help desk. */ olds?: string[]; /** How often it was opened; only a number. */ opens?: number; /** Read again every so many months, counted from right. */ check?: number; right?: number; /** What helpers say is wrong in it. */ flags?: { by: string; text: string; at: number }[]; files?: OhFile[] }
/** A piece of text used in many articles as {{name}}. */
export interface OhBlock { id: string; name: string; text: Record<string, string> }
/** A picture inside an article, placed by [[n]] in its words. */
export interface OhPicture { n: number; id: string; shows: Record<string, string> }
export interface OhWords { title: Record<string, string>; text: Record<string, string>; by: string }
export interface OhSection { id: string; name: Record<string, string>; about?: Record<string, string>; /** The section it stands in. */ in?: string }
export interface OhLabel { id: string; name: string }
export type OhFieldKind = (typeof OH.fields.kinds)[number];
/** A field the team fills in on a ticket; customers never see it. */
export interface OhField { id: string; name: string; kind: OhFieldKind; choices: string[]; must: boolean; /** Asked only when an earlier field was filled in so. */ after?: { id: string; is: string }; /** Only for these kinds of question. */ kinds?: string[] }
/** The questions that are asked now: those without a condition, and those whose earlier question was asked and answered so. */
export const ohShown = <T extends { id: string; after?: { id: string; is: string } }>(rows: readonly T[], said: Readonly<Record<string, string>>): T[] => { const out: T[] = []; for (const f of rows) if (!f.after || (out.some((x) => x.id === f.after!.id) && said[f.after.id] === f.after.is)) out.push(f); return out; };
/** A ready form for a ticket a helper writes down for somebody. */
export interface OhStart { id: string; name: string; text: string; kind: string; urgent: boolean }
export interface OhAskIt { id: string; ask: string; kind: "text" | "number" | "day" | "choice" | "several" | "yes"; choices: string[]; must: boolean; after?: { id: string; is: string } }
/** A small form inside a ticket; its answers come as the customer's own words. */
export interface OhForm { name: string; asks: OhAskIt[]; by: string; at: number; done?: number }
export type OhSplit = (typeof OH.reports.splits)[number];
export type OhFigure = (typeof OH.reports.figures)[number];
/** A report the business built itself; `every`: sent by itself for each full week or month to the people in `to`. */
export interface OhOwn { id: string; name: string; split: OhSplit; figures: OhFigure[]; every: "" | "week" | "month"; to: string[]; /** The local day the last sent time ended on. */ sent: number }
export interface OhRow { id: string; tickets: number; solved: number; people: number; first: number; answered: number; inTime: number; again: number; rated: number; /** null: too few ratings to show for one helper. */ stars: number | null }
export interface OhDay { day: number; expected: number; low: number; high: number; /** Helpers needed that day; 0 when the desk is closed. */ people: number; open: boolean }
export interface OhForecast { weeks: number; days: OhDay[]; /** The hour most tickets come in. */ hour: number; have: number }
export type OhAdviceKind = "team" | "general" | "hours" | "lang" | "article" | "first";
export interface OhAdvice { key: string; what: OhAdviceKind; n: number; of: number; /** The kind of question, language or ready answer it is about; for "first" a country or language, as "country:TD". */ id: string; /** For "first": the kind of question behind most of it. */ team: string }
export interface OhRule { id: string; when: OhWhen; words: string[]; then: OhThen; value: string; on: boolean; runs: number; only?: OhOnly; /** How it was before, the newest first; by and at: who changed it, and when. */ was?: (OhRuleSet & { by: string; at: number })[] }
/** A line that ends with a question mark, in any of the writings, is a question: the customer answers Yes or No. */
export const ohAsks = (s: string): boolean => /[?？؟;፧]\s*$/u.test(s);
/** Step-by-step help the business wrote for its assistant. stops: at which step customers asked for a person. */
export interface OhStepBy { text: Record<string, string>; /** A question (Yes, No) and not something to do (Done, I cannot). */ ask: boolean; /** Where a "no" leads: a later step; absent: to a person. */ no?: number; /** Where it goes on after a yes or Done, when that is not the next step; the number of steps: to the end. */ next?: number }
export interface OhGuideSet { name: string; kind: string; words: string[]; steps: OhStepBy[] }
export interface OhGuide extends OhGuideSet { id: string; on: boolean; runs: number; solved: number; stops: number[] }
export interface OhMessage { from: "customer" | "helper" | "assistant" | "note"; who: string; text: string; at: number; origin: string; /** Written in this language, not the customer's; each side reads it in its own (ts/src/ownread.ts). */ lang?: string; /** A file in place of words; nobody else sees it before its check. */ file?: OhFile; /** Pinned for the team. */ pin?: boolean; /** A note its writer changed. */ edited?: number }
export interface OhFile { id: string; name: string; size: number; state: "checking" | "safe" | "warned" | "held" | "refused" }
/** A file the other side may see and open. */
export const ohSeen = (f: OhFile): boolean => f.state === "safe" || f.state === "warned";
export interface OhPartner { id: string; name: string; /** The company they come from. */ firm: string }
export interface OhOutside { ask: string; number: string; kind: string; lang: string; text: string; words: { from: "customer" | "business"; text: string }[] }
export interface OhTicket {
  /** When the customer hears something again, after the first answer. */ due?: { at: number; why: "next" | "every"; told?: true }; /** Helpers who follow it, and those of them something happened for. */ follow?: string[]; news?: string[];
  /** Where it stands, in a few words for the team. */ short?: { text: string; by: string; at: number }; /** No rating is asked for. */ norate?: true; /** It came by email and is answered by email; sure: the sender was proven (services/own_help_mail.py). */ mail?: { sure: boolean; upto?: number; /** The last email did not arrive. */ back?: number }; /** The record of the business it is about. */ thing?: string; /** Offered to another business; waits for the customer's yes. */ goes?: { to: string; name: string; by: string; at: number }; /** How many minutes it can be opened again after it was solved. */ opens?: number; /** The steps for the helper as they were when it began, done or not. */ plan?: { text: string; done: boolean }[]; /** Put aside until then; its promise still counts. */ aside?: number; labels?: string[]; /** People the customer lets in; they see it once they said yes. */ with?: OhWith[]; /** The rules that ran for this silence. */ quiet?: string[]; /** Colleagues named in a note who have not opened it since. */ named?: string[]; /** The reason chosen after a low rating. */ why?: string; /** A small form sent to the customer. */ form?: OhForm; /** The business's own status; gone when the ticket moves on. */ mark?: string; /** What the team filled in, by field. */ fields?: Record<string, string>; /** Put together with this one. */ merged?: string; /** The helper who wrote it down for the customer. */ by?: string;
  id: string; ref: string; customer: string; name: string; way: OhWay; brand: string; lang: string; text: string; kind: string; team: string; urgent: boolean; step: OhStep; helper: string | null; kept: boolean; passed: number;
  messages: OhMessage[]; asked: number; answered: number | null; /** The time told to the customer; it only ever moves earlier. */ promise: number; solved: number | null; paused: number | null; pausedFor: number; stars: number | null; said: string;
  /** Its step-by-step help: what the customer did, and why it ended ("" while it goes on). */ guide?: { id: string; name: string; did: string[]; /** The step in front of them, when the path did not go straight. */ on?: number; /** Which of the done ones were answered with no. */ noes?: number[]; of: number; last: number; why: string; at: string };
  main: string | null; /** The ticket this one was made from, as another problem in the same conversation. */ split?: string; after: string | null; byAssistant: boolean; toldLead: boolean; review: { by: string; good: boolean; text: string; read?: boolean } | null; asks: { id: string; team: string; /** One colleague asked for advice, in place of a team. */ person?: string; /** A partner outside the business, and whether they may read the conversation. */ outside?: boolean; show?: boolean; by: string; text: string; answer: string; /** A yes is asked, not advice. */ yes?: true; /** What was said to it. */ said?: boolean }[]; country?: string; /** A time a helper promised themself; whoever has the ticket keeps it. */ word?: { by: string; until: number; told?: boolean }; /** The time the customer chose, and with whom; given back: who is "" and the promise counts from then. */ time?: { who: string; at: number; minutes: number }; /** People this ticket is kept from, such as those a complaint is about. */ notFor?: string[]; /** Months the plan it was solved on keeps its words; null: no end. */ keep?: number | null; steps: { at: number; by: string; what: string; to?: string; why?: string; /** The kind of question before it was passed on. */ was?: string }[];
}
export interface OhClock { used: number; of: number; due: number | null; state: "running" | "at_risk" | "missed" | "met" | "paused" }
/** The part of the set-up a practice copy holds; people only with what decides which tickets they get. */
export interface OhParts { hours: OhHours[]; teams: OhTeam[]; kinds: OhKind[]; rules: OhRule[]; people: { id: string; teams: string[]; langs: string[]; brands: string[] | null; knows: string[] | null }[] }
export interface OhChange { part: "people" | "teams" | "hours" | "kinds" | "rules"; id: string; how: "added" | "changed" | "removed" }
export interface OhTried { right: number; kept: number; nobody: number; urgent: number; /** Minutes from asking to the promised time, on average. */ wait: number }
/** Past tickets through both set-ups. good and bad: the last few tickets it goes better or worse for, by their id. */
export interface OhTrial { of: number; solved: number; answered: number; moved: number; now: OhTried; then: OhTried; better: number; worse: number; good: string[]; bad: string[] }
/** The ready report of one team, brand or channel. */
export interface OhOf { team?: string; brand?: string; way?: string }
export interface OhReport { from: number; to: number; tickets: number; solved: number; byAssistant: number; firstPerson: number; inTime: number; answeredCount: number; again: number; /** Solved by a person with one answer. */ once: number; /** First answers in groups of time, by the steps of the register and one for later. */ speed: number[]; stars: { count: number; sum: number }; kinds: { id: string; n: number }[]; teams: { id: string; n: number }[]; whys: { id: string; n: number }[] }

const OH_LINK = /^https:\/\/[^\s<>"'\\/]+\.[^\s<>"'\\]+$/;
const ohPlain = (s: string): string => ` ${s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
const ohHas = (text: string, words: readonly string[]): number => { const x = ohPlain(text); return words.filter((w) => w.trim() !== "" && x.includes(ohPlain(w))).length; };
/** May this plan use this way in? A way that needs a partner also needs one signed. */
/** The part of an address after the site, without what follows ? or #; null when it is not one. */
export const ohOldPath = (x: string): string | null => /^(?:https?:\/\/[^/\s]+)?(\/[^\s?#]{1,300}?)\/?(?:[?#]\S*)?$/i.exec(x.trim())?.[1]?.toLowerCase() ?? null;
/** Letters by their number, as Python orders them, so both sides show the same list. */
const ohOrder = (a: string, b: string): number => { const x = [...a], y = [...b]; for (let i = 0; i < Math.min(x.length, y.length); i++) { const d = x[i]!.codePointAt(0)! - y[i]!.codePointAt(0)!; if (d) return d; } return x.length - y.length; };
export const ohWay = (tier: SpTier, way: OhWay, signed: readonly string[] = []): OhWhy | null => (OH_TIERS.indexOf(tier) < OH_TIERS.indexOf(OH.ways[way] as SpTier) ? "plan" : (OH.ways_from_a_partner as readonly string[]).includes(way) && !signed.includes(way) ? "partner" : null);

/** One customer's own words out of an answer to many: their language and country ("fr@CM"), then their language. */
export const ohAnswerFor = (text: Record<string, string>, lang: string, country: string): string => { const base = lang.split("-")[0]!; return [`${base}@${country}`, lang, base].map((k) => text[k]?.trim() ?? "").find(Boolean) ?? ""; };
export class OwnHelpDesk {
  readonly hours: OhHours[] = []; readonly teams: OhTeam[] = []; readonly people: OhPerson[] = []; readonly kinds: OhKind[] = []; readonly ready: OhReady[] = []; readonly articles: OhArticle[] = []; readonly labels: OhLabel[] = []; readonly fields: OhField[] = []; readonly sections: OhSection[] = []; readonly breaks: OhLabel[] = []; readonly whys: OhLabel[] = []; /** The business's own statuses of a ticket. */ readonly marks: OhLabel[] = []; readonly starts: OhStart[] = []; /** Minutes without a touch after which a helper goes off shift by themself; 0: never. */ idle = 0; readonly rules: OhRule[] = []; readonly guides: OhGuide[] = []; readonly tickets: OhTicket[] = [];
  readonly log: { at: number; by: string; what: string; id: string; why?: string }[] = [];
  readonly known: OhKnown[] = []; readonly blocks: OhBlock[] = []; readonly sorts: OhSort[] = []; readonly things: OhThing[] = []; readonly links: OhLink[] = []; readonly pages: OhPage[] = []; readonly binned: OhBinned[] = []; readonly quicks: OhQuick[] = []; basics: OhBasics = ohBasics(); readonly roles: OhOwnRole[] = []; readonly waits: OhWait[] = [];
  signin: OhSignIn | null = null; strict: OhStrict = ohStrict();
  /** Changes being tried on a copy, and the set-up from before the last ones that went live. */
  practice: { by: string; at: number; tried: boolean; base: OhParts; set: OhParts; n: number; /** The try left a past question with nobody who could answer it. */ nobody?: boolean } | null = null; before: { by: string; at: number; old: OhParts; went: OhParts } | null = null;
  /** Tickets the owner or a lead was told about by a rule. */
  readonly told: { id: string; why: string }[] = [];
  readonly reports: OhOwn[] = []; readonly times: OhTime[] = []; readonly views: OhView[] = [];
  /** Advice somebody said No to, and until when. */
  readonly hushed: { key: string; until: number }[] = [];
  /** Names of people who left, so what they answered still says who. */
  readonly left = new Map<string, string>();
  private n = 0; private readonly refs = new Set<string>(); private readonly seen = new Set<string>();
  /** `clean` hides card numbers and codes before a text is kept (ts/src/chat.ts mask); `offset`: the business's own clock, in minutes from UTC. */
  constructor(public tier: SpTier, owner: { id: string; name: string; langs: string[] }, first: { team: string; hours: string; offset: number }, private readonly mask: (s: string) => string = (s) => s, private readonly newRef: (() => string) | null = null) {
    const f = OH.first; this.hours.push({ id: "h1", name: first.hours, cal: { id: "h1", offset: first.offset, days: [...f.days], open: f.open, close: f.close, holidays: [] } });
    this.teams.push({ id: "t1", name: first.team, hours: "h1", answer: f.answer_minutes, solve: f.solve_minutes });
    this.people.push({ ...owner, role: "owner", teams: ["t1"], online: true, last: 0 });
  }
  /** The whole desk as it is kept, the same in the cloud (core/own_help.py): one opened there goes on here. */
  state(): Record<string, unknown> { return structuredClone({ tier: this.tier, n: this.n, left: Object.fromEntries(this.left), seen: [...this.seen].sort(), idle: this.idle, basics: this.basics, known: this.known, sorts: this.sorts, things: this.things, blocks: this.blocks, links: this.links, pages: this.pages, binned: this.binned, quicks: this.quicks, hours: this.hours, teams: this.teams, people: this.people, kinds: this.kinds, ready: this.ready, articles: this.articles, labels: this.labels, fields: this.fields, sections: this.sections, breaks: this.breaks, whys: this.whys, marks: this.marks, starts: this.starts, rules: this.rules, guides: this.guides, tickets: this.tickets, log: this.log, told: this.told, reports: this.reports, hushed: this.hushed, roles: this.roles, waits: this.waits, signin: this.signin, strict: this.strict, practice: this.practice, before: this.before, times: this.times, views: this.views, partners: this.partners }); }
  private clean(s: string): string { const x = this.mask(s); return this.strict.hide_numbers ? ohHide(x) : x; }
  // ---- who may do what, and what the plan holds ---------------------------------------------------------------------------
  person(id: string): OhPerson | undefined { return this.people.find((p) => p.id === id); }
  may(id: string, right: OhRight): boolean { return (this.rightsOf(id) as readonly string[]).includes(right); }
  /** What this person may do: their own role's rights, or the standard role's; nothing while the company has stopped them. */
  rightsOf(id: string): readonly OhRight[] { const p = this.person(id); return !p || p.off ? [] : p.own ? this.roles.find((r) => r.id === p.own)?.rights ?? [] : OH.roles[p.role] as readonly OhRight[]; }
  private full(id: SpLimit, have: number): OhRes | null { const max = spLimit(this.tier, id); return max !== null && have >= max ? { ok: false, why: "limit", limit: max } : null; }
  private did(by: string, what: string, id: string, at: number): void { this.log.push({ at, by, what, id }); }
  private id(p: string): string { return `${p}${++this.n + 1}`; }
  /** What the owner and the leads read of who did what: from the plan that has it; it is kept on every plan. */
  actions(by: string): readonly { at: number; by: string; what: string; id: string }[] | null { return this.may(by, "reports") && spHas(this.tier, "action_log") ? this.log.filter((l) => !this.tickets.some((t) => t.id === l.id && t.notFor?.includes(by))) : null; }

  // ---- setting up ---------------------------------------------------------------------------------------------------------
  addHours(by: string, name: string, cal: Omit<BizCalendar, "id">, at: number): OhRes {
    if (!this.may(by, "set_up")) return { ok: false, why: "rights" }; if (!name.trim()) return { ok: false, why: "empty" };
    if (!ohOpens(cal)) return { ok: false, why: "hours" }; const f = this.full("calendars", this.hours.length); if (f) return f;
    const id = this.id("h"); this.hours.push({ id, name: name.trim(), cal: { ...cal, id } }); this.did(by, "hours_added", id, at); return { ok: true, id };
  }
  /** New hours never move a promise already given later. */
  setHours(by: string, id: string, cal: Omit<BizCalendar, "id">, at: number, name = ""): OhRes {
    const h = this.hours.find((x) => x.id === id); if (!h) return { ok: false, why: "not_found" }; if (!this.may(by, "set_up")) return { ok: false, why: "rights" }; if (!ohOpens(cal)) return { ok: false, why: "hours" };
    h.cal = { ...cal, id }; if (name.trim()) h.name = name.trim(); this.did(by, "hours_changed", id, at); return { ok: true, id };
  }
  addTeam(by: string, x: { name: string; hours?: string; answer?: number; solve?: number }, at: number): OhRes {
    if (!this.may(by, "set_up")) return { ok: false, why: "rights" }; if (!x.name.trim()) return { ok: false, why: "empty" }; if (this.teams.some((t) => ohPlain(t.name) === ohPlain(x.name))) return { ok: false, why: "same" };
    const f = this.full("teams", this.teams.length); if (f) return f; const hours = x.hours ?? this.hours[0]!.id; if (!this.hours.some((h) => h.id === hours)) return { ok: false, why: "not_found" };
    const id = this.id("t"), one = this.teams[0]!; this.teams.push({ id, name: x.name.trim(), hours, answer: one.answer, solve: one.solve }); this.did(by, "team_added", id, at);
    return x.answer !== undefined || x.solve !== undefined ? this.setTimes(by, id, x.answer ?? one.answer, x.solve ?? one.solve, at) : { ok: true, id };
  }
  // Changing and removing. What is still used is never removed: the name of what uses it is given back, so it can be changed first.
  removeHours(by: string, id: string, at: number): OhRes {
    if (!this.may(by, "set_up")) return { ok: false, why: "rights" }; const h = this.hours.find((x) => x.id === id); if (!h) return { ok: false, why: "not_found" };
    const t = [...this.teams, ...this.times].find((x) => x.hours === id); if (t) return { ok: false, why: "in_use", by: t.name }; return this.drop(this.hours, h, by, "hours_removed", at);
  }
  /** A new name or other opening hours; a promise already given never moves later. */
  setTeam(by: string, id: string, x: { name: string; hours: string }, at: number): OhRes {
    if (!this.may(by, "set_up")) return { ok: false, why: "rights" }; const t = this.teams.find((y) => y.id === id); if (!t || !this.hours.some((h) => h.id === x.hours)) return { ok: false, why: "not_found" }; if (!x.name.trim()) return { ok: false, why: "empty" };
    if (this.teams.some((y) => y !== t && ohPlain(y.name) === ohPlain(x.name))) return { ok: false, why: "same" }; t.name = x.name.trim(); t.hours = x.hours; this.did(by, "team_changed", id, at); return { ok: true, id };
  }
  removeTeam(by: string, id: string, at: number): OhRes {
    if (!this.may(by, "set_up")) return { ok: false, why: "rights" }; const t = this.teams.find((y) => y.id === id); if (!t) return { ok: false, why: "not_found" };
    const used = this.kinds.find((k) => k.team === id)?.name ?? this.people.find((p) => p.teams.length === 1 && p.teams[0] === id)?.name ?? this.tickets.find((x) => this.isOpen(x) && (x.team === id || x.asks.some((a) => a.team === id && !a.answer)))?.ref;
    const q = used === undefined ? this.inQuick("pass", id) : null; if (q) return q; if (used !== undefined || this.rules.some((r) => (r.then === "team" ? r.value : r.then === "ask_team" ? this.askOf(r.value)[0] : "") === id)) return { ok: false, why: "in_use", ...(used !== undefined ? { by: used } : {}) };
    for (const p of this.people) p.teams = p.teams.filter((x) => x !== id); return this.drop(this.teams, t, by, "team_removed", at);
  }
  /** Another name, other teams, languages, kinds or brands. Open tickets of a team they leave go back to their old place in the line. */
  setPerson(by: string, id: string, x: { name: string; teams: string[]; langs: string[]; brands?: string[] }, at: number): OhRes {
    if (!this.may(by, "people")) return { ok: false, why: "rights" }; const p = this.person(id); if (!p || x.teams.some((t) => !this.teams.some((y) => y.id === t))) return { ok: false, why: "not_found" }; if (!x.name.trim() || !x.teams.length) return { ok: false, why: "empty" };
    p.name = x.name.trim(); p.teams = [...x.teams]; p.langs = [...x.langs]; if (x.brands) p.brands = [...x.brands]; else delete p.brands;
    for (const t of this.tickets) if (t.helper === id && this.isOpen(t) && !t.kept && (!p.teams.includes(t.team) || (p.brands && !p.brands.includes(t.brand)))) this.free(t, at, "helper_left"); this.did(by, "person_changed", id, at); return { ok: true, id };
  }
  setKind(by: string, id: string, x: { name: string; team: string; words: string[]; plan?: string[] }, at: number): OhRes {
    if (!this.may(by, "set_up")) return { ok: false, why: "rights" }; const k = this.kinds.find((y) => y.id === id); if (!k || !this.teams.some((t) => t.id === x.team)) return { ok: false, why: "not_found" }; if (!x.name.trim()) return { ok: false, why: "empty" }; if (this.kinds.some((y) => y !== k && ohPlain(y.name) === ohPlain(x.name))) return { ok: false, why: "same" };
    k.name = x.name.trim(); k.team = x.team; k.words = x.words.map((w) => w.trim()).filter(Boolean); delete k.plan; Object.assign(k, this.planOf(x.plan)); this.did(by, "kind_changed", id, at); return { ok: true, id };
  }
  private planOf(rows: readonly string[] | undefined): { plan?: string[] } { const P = OH.kind_plan, out = (rows ?? []).map((y) => y.trim().replace(/\s+/g, " ")).filter(Boolean).map((y) => [...y].slice(0, P.text_max).join("")).slice(0, P.max); return out.length ? { plan: out } : {}; }
  /** The steps for the helper on this ticket: the ones it began with, or those of its kind. */
  plan(t: OhTicket): { text: string; done: boolean }[] { return t.plan ?? (this.kinds.find((k) => k.id === t.kind)?.plan ?? []).map((text) => ({ text, done: false })); }
  /** One step done, or not after all; only that is kept. */
  stepDone(by: string, id: string, n: number, _at: number): OhRes { const t = this.hand(by, id); if (typeof t === "string") return { ok: false, why: t }; const rows = structuredClone(this.plan(t)), x = Number.isInteger(n) ? rows[n] : undefined; if (!x) return { ok: false, why: "not_found" }; x.done = !x.done; t.plan = rows; return { ok: true, id }; }
  /** Tickets of a removed kind stay with their team and helper. */
  removeKind(by: string, id: string, at: number): OhRes {
    if (!this.may(by, "set_up")) return { ok: false, why: "rights" }; const k = this.kinds.find((y) => y.id === id); if (!k) return { ok: false, why: "not_found" }; const g = this.guides.find((x) => x.kind === id); if (g) return { ok: false, why: "in_use", by: g.name }; const q = this.inQuick("kind", id); if (q) return q;
    for (const p of this.people) if (p.knows) { p.knows = p.knows.filter((x) => x !== id); if (!p.knows.length) delete p.knows; } for (const t of this.tickets) if (t.kind === id) t.kind = ""; for (const x of [...this.fields, ...this.ready]) if (x.kinds) { x.kinds = x.kinds.filter((y) => y !== id); if (!x.kinds.length) delete x.kinds; } for (const x of this.starts) if (x.kind === id) x.kind = ""; return this.drop(this.kinds, k, by, "kind_removed", at);
  }
  /** One's own is changed only by oneself; nobody else learns that it is there. */
  private readyBad(by: string, a: OhReady | undefined): OhRes | null { return a?.own === by ? null : !this.may(by, "set_up") ? { ok: false, why: "rights" } : !a || a.own ? { ok: false, why: "not_found" } : null; }
  /** The desk's and one's own; one of a colleague only while it waits for the yes of somebody who may give it. */
  readyOf(by: string): OhReady[] { return this.ready.filter((a) => (a.own ?? by) === by || (!a.approved && this.may(by, "review"))); }
  private inQuick(then: OhQuickThen, id: string): OhRes | null { const q = this.quicks.find((x) => x.does.some((d) => d.then === then && d.value === id)); return q ? { ok: false, why: "in_use", by: q.name } : null; }
  /** Changed words wait for a yes again on the plan that asks for one; the other languages stay as they were. */
  setReady(by: string, id: string, x: { title: string; text: Record<string, string> }, at: number): OhRes {
    const a = this.ready.find((y) => y.id === id), bad = this.readyBad(by, a); if (bad || !a) return bad!; const text = { ...a.text, ...x.text }; if (!x.title.trim() || !Object.values(x.text).every((v) => v.trim())) return { ok: false, why: "empty" };
    a.title = x.title.trim(); a.text = text; a.by = by; a.approved = !spHas(this.tier, "answer_approval"); this.did(by, "ready_changed", id, at); return { ok: true, id };
  }
  removeReady(by: string, id: string, at: number): OhRes {
    const a = this.ready.find((y) => y.id === id), bad = this.readyBad(by, a); if (bad || !a) return bad!; if (this.rules.some((r) => r.then === "ready_answer" && r.value === id)) return { ok: false, why: "in_use" }; return this.drop(this.ready, a, by, "ready_removed", at);
  }
  setArticle(by: string, id: string, x: { title: Record<string, string>; text: Record<string, string> }, at: number): OhRes {
    if (!this.may(by, "set_up")) return { ok: false, why: "rights" }; const a = this.articles.find((y) => y.id === id); if (!a) return { ok: false, why: "not_found" }; if (![...Object.values(x.title), ...Object.values(x.text)].every((v) => v.trim())) return { ok: false, why: "empty" };
    const now = a.next ?? a, next = { title: { ...now.title, ...x.title }, text: { ...now.text, ...x.text }, by }, ask = spHas(this.tier, "answer_approval");
    if (ask && a.live) a.next = next; /* customers read the old words until somebody else says yes */ else { this.keepOld(a, at); Object.assign(a, next); this.fresh(a, at); if (ask) a.wait = true; } this.did(by, "article_changed", id, at); return { ok: true, id };
  }
  private keepOld(a: OhArticle, at: number): void { a.was = [{ title: { ...a.title }, text: { ...a.text }, by: a.by, at: a.at ?? 0 }, ...(a.was ?? [])].slice(0, OH.articles.old_max); a.at = at; }
  /** Somebody who did not write it says yes: the new words take the place of the old ones, which are kept. */
  approveArticle(by: string, id: string, at: number): OhRes {
    const a = this.articles.find((y) => y.id === id); if (!a || !(a.wait || a.next)) return { ok: false, why: "not_found" }; if (!this.may(by, "review") || (a.next ?? a).by === by) return { ok: false, why: "rights" };
    if (a.next) { const next = a.next; delete a.next; this.keepOld(a, at); Object.assign(a, next); this.fresh(a, at); } delete a.wait; this.did(by, "article_approved", id, at); return { ok: true, id };
  }
  /** An older text again, as a change like any other: the one it replaces is kept too. */
  putBack(by: string, id: string, n: number, at: number): OhRes { const a = this.articles.find((y) => y.id === id); if (!a) return { ok: false, why: "not_found" }; if (!this.may(by, "set_up")) return { ok: false, why: "rights" }; const old = a.was?.[n]; if (!old) return { ok: false, why: "not_found" }; delete a.next; return this.setArticle(by, id, { title: { ...old.title }, text: { ...old.text } }, at); }
  // ---- who reads an article, whether it is still right, and pieces of text used in many ------------------------------------
  /** Opened by its own address: also an article only for people who have the link, which no list and no search shows. */
  mayOpen(a: OhArticle, who: OhReader): boolean { return this.mayRead(a, who) || (a.live && a.for === "link"); }
  mayRead(a: OhArticle, who: OhReader): boolean { return a.live && (!a.for || (a.for === "signed" && who !== "") || who === "team"); }
  private fresh(a: OhArticle, at: number): void { delete a.flags; if (a.check !== undefined) a.right = at; if (a.yes + a.no) a.judged = [a.yes, a.no]; }
  /** Enough readers judged it since then, and most said no. */
  poor(a: OhArticle): boolean { const [y, n] = a.judged ?? [0, 0]; return a.yes - y! + a.no - n! >= OH.library.poor_from && a.no - n! > a.yes - y!; }
  private art(by: string, id: string, right: OhRight = "set_up"): OhArticle | OhWhy { const a = this.articles.find((y) => y.id === id); return !a ? "not_found" : !this.may(by, right) ? "rights" : a; }
  setReaders(by: string, id: string, who: string, at: number): OhRes { const a = this.art(by, id); if (typeof a === "string") return { ok: false, why: a }; if (!(OH.library.for as readonly string[]).includes(who)) return { ok: false, why: "not_found" }; delete a.for; if (who) a.for = who as "signed" | "team" | "link"; this.did(by, "article_changed", id, at); return { ok: true, id }; }
  setCheck(by: string, id: string, months: number, at: number): OhRes { const a = this.art(by, id); if (typeof a === "string") return { ok: false, why: a }; if (!(OH.library.check_months as readonly number[]).includes(months)) return { ok: false, why: "time" }; delete a.check; delete a.right; if (months) { a.check = months; a.right = at; } return { ok: true, id }; }
  /** Kept away from search engines: people with the address still read it. */
  setQuiet(by: string, id: string, quiet: boolean, at: number): OhRes { const a = this.art(by, id); if (typeof a === "string") return { ok: false, why: a }; delete a.quiet; if (quiet) a.quiet = true; this.did(by, "article_changed", id, at); return { ok: true, id }; }
  /** Other articles about the same thing, for below this one. */
  near(id: string, lang: string, who: OhReader = ""): string[] {
    const a = this.articles.find((x) => x.id === id); if (!a || !this.mayOpen(a, who)) return []; const own = (r: Record<string, string>): string => r[lang] ?? Object.values(r)[0] ?? "", ws = [...new Set(ohPlain(own(a.title)).trim().split(" ").filter((w) => [...w].length >= OH.touches.word_least))];
    return this.articles.filter((x) => x !== a && this.mayRead(x, who)).map((x) => ({ x, n: ohHas(own(x.title), ws) * 3 + ohHas(own(x.text), ws) + (a.section && x.section === a.section ? 1 : 0) })).filter((y) => y.n > 0).sort((p, q) => q.n - p.n || q.x.yes - p.x.yes || (p.x.id < q.x.id ? -1 : 1)).slice(0, OH.library.near_max).map((y) => y.x.id);
  }
  stillRight(by: string, id: string, at: number): OhRes { const a = this.art(by, id); if (typeof a === "string") return { ok: false, why: a }; this.fresh(a, at); this.did(by, "article_right", id, at); return { ok: true, id }; }
  /** Shown articles whose months have passed, or that a helper says are wrong; the longest waiting first. */
  toCheck(at: number): string[] {
    const due = (a: OhArticle): number => (a.check === undefined ? Infinity : a.right! + a.check * OH.library.month_days * 1440);
    return this.articles.map((a, i) => ({ a, i, n: Math.min(a.flags?.[0]?.at ?? Infinity, due(a), this.poor(a) ? at : Infinity) })).filter((x) => x.a.live && (!!x.a.flags?.length || this.poor(x.a) || at >= due(x.a))).sort((x, y) => x.n - y.n || x.i - y.i).map((x) => x.a.id);
  }
  flag(by: string, id: string, text: string, at: number): OhRes { const L = OH.library, a = this.art(by, id, "answer"); if (typeof a === "string") return { ok: false, why: a }; if (!text.trim()) return { ok: false, why: "empty" }; if ((a.flags?.length ?? 0) >= L.flags_max) return { ok: false, why: "limit", limit: L.flags_max }; a.flags = [...(a.flags ?? []), { by, text: this.clean([...text.trim()].slice(0, L.flag_max).join("")), at }]; return { ok: true, id }; }
  /** A piece of text used in many articles as {{name}}. Another name changes it in every article. */
  setBlock(by: string, id: string, name: string, text: Record<string, string>, at: number): OhRes {
    const old = id ? this.blocks.find((b) => b.id === id) : undefined, was = old?.name ?? "", n = name.trim().replace(/\s+/g, " ").replace(/[{}]/g, ""), w = Object.values(text); if (this.may(by, "set_up") && (!w.length || !w.every((v) => v.trim()))) return { ok: false, why: "empty" };
    const r = this.named(this.blocks, "b", by, id, n || null, OH.library.blocks_max, "block", at, { text: { ...(old?.text ?? {}), ...Object.fromEntries(Object.entries(text).map(([k, v]) => [k, v.trim()])) } }, (x) => [x]);
    if (r.ok && old && was !== old.name) for (const a of this.articles) for (const y of [a, a.next, ...(a.was ?? [])]) if (y) y.text = Object.fromEntries(Object.entries(y.text).map(([k, v]) => [k, v.split(`{{${was}}}`).join(`{{${old.name}}}`)])); return r;
  }
  removeBlock(by: string, id: string, at: number): OhRes { if (!this.may(by, "set_up")) return { ok: false, why: "rights" }; const x = this.blocks.find((b) => b.id === id); if (!x) return { ok: false, why: "not_found" }; const sign = `{{${x.name}}}`; return this.articles.some((a) => [a, a.next].some((y) => y && Object.values(y.text).some((v) => v.includes(sign)))) ? { ok: false, why: "in_use" } : this.drop(this.blocks, x, by, "block_removed", at); }
  /** An article's words with its pieces in their place, in the reader's language or the first one a piece has. A piece that is gone leaves nothing. */
  whole(text: string, lang: string): string { return text.replace(/\{\{([^{}]+)\}\}/g, (_m, n: string) => { const b = this.blocks.find((x) => x.name === n); return b ? b.text[lang] || b.text[lang.split("-")[0]!] || Object.values(b.text)[0]! : ""; }); }
  addArticleFile(by: string, id: string, file: string, name: string, size: number, _at: number): OhRes { const a = this.art(by, id), most = OH.library.files_max; if (typeof a === "string") return { ok: false, why: a }; if (!name.trim()) return { ok: false, why: "empty" }; if ((a.files?.length ?? 0) >= most) return { ok: false, why: "limit", limit: most }; a.files = [...(a.files ?? []), { id: file, name: name.trim(), size, state: "checking" }]; return { ok: true, id }; }
  /** Written by the cloud alone, after the check. */
  articleFileChecked(id: string, file: string, state: string): OhRes { const f = this.articles.find((a) => a.id === id)?.files?.find((x) => x.id === file); if (!f || f.state !== "checking" || !["safe", "warned", "held", "refused"].includes(state)) return { ok: false, why: "not_found" }; f.state = state as OhFile["state"]; return { ok: true, id }; }
  dropArticleFile(by: string, id: string, file: string, _at: number): OhRes { const a = this.art(by, id); if (typeof a === "string") return { ok: false, why: a }; if (!a.files?.some((f) => f.id === file)) return { ok: false, why: "not_found" }; a.files = a.files.filter((f) => f.id !== file); if (!a.files.length) delete a.files; return { ok: true, id, files: [file] }; }
  /** The day it shows by itself; 0 takes the plan away. */
  planArticle(by: string, id: string, day: number, at: number): OhRes {
    const a = this.articles.find((y) => y.id === id); if (!a) return { ok: false, why: "not_found" }; if (!this.may(by, "set_up")) return { ok: false, why: "rights" }; if (day === 0) { delete a.from; return { ok: true, id }; } if (a.live) return { ok: false, why: "step" };
    if (!Number.isInteger(day) || day <= at || day > at + OH.articles.plan_days * 1440) return { ok: false, why: "time" }; a.from = day; this.did(by, "article_planned", id, at); return { ok: true, id };
  }
  /** An article that is news stands at the top of the help page for some days, counted from when customers can read it. */
  setNews(by: string, id: string, on: boolean, at: number): OhRes { const a = this.articles.find((y) => y.id === id); if (!a) return { ok: false, why: "not_found" }; if (!this.may(by, "set_up")) return { ok: false, why: "rights" }; if (!on) delete a.news; else a.news ??= at; return { ok: true, id }; }
  newsNow(at: number, who: OhReader = ""): string[] { return this.articles.filter((a) => this.mayRead(a, who) && a.news !== undefined && at < a.news + OH.articles.news_days * 1440).map((a, i) => ({ a, i })).sort((x, y) => y.a.news! - x.a.news! || y.i - x.i).slice(0, OH.articles.news_max).map((x) => x.a.id); }
  /** Which section of the help page it stands in; "" for none. */
  fileArticle(by: string, id: string, section: string, _at: number): OhRes { const a = this.articles.find((y) => y.id === id); if (!a || (section && !this.sections.some((x) => x.id === section))) return { ok: false, why: "not_found" }; if (!this.may(by, "set_up")) return { ok: false, why: "rights" }; delete a.section; if (section) a.section = section; return { ok: true, id }; }
  /** A picture inside an article; its words place it with [[number]]. shows: what it shows, for who cannot see it. */
  addPicture(by: string, id: string, picture: string, shows: Record<string, string>, at: number): OhRes & { n?: number } {
    const a = this.articles.find((y) => y.id === id), max = OH.articles.pictures_max; if (!a) return { ok: false, why: "not_found" }; if (!this.may(by, "set_up")) return { ok: false, why: "rights" }; const w = Object.values(shows); if (!w.length || !w.every((v) => v.trim())) return { ok: false, why: "empty" };
    if ((a.pics?.length ?? 0) >= max) return { ok: false, why: "limit", limit: max }; const n = (a.pics_n ?? 0) + 1; a.pics_n = n; a.pics = [...(a.pics ?? []), { n, id: picture, shows: { ...shows } }]; this.did(by, "article_changed", id, at); return { ok: true, id, n };
  }
  dropPicture(by: string, id: string, n: number, at: number): OhRes { const a = this.articles.find((y) => y.id === id); if (!a?.pics?.some((x) => x.n === n)) return { ok: false, why: "not_found" }; if (!this.may(by, "set_up")) return { ok: false, why: "rights" }; a.pics = a.pics.filter((x) => x.n !== n); this.did(by, "article_changed", id, at); return { ok: true, id }; }
  setSection(by: string, id: string, name: Record<string, string>, at: number): OhRes { const n = Object.fromEntries(Object.entries(name).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v)) as Record<string, string>; return this.named(this.sections, "c", by, id, Object.keys(n).length ? n : null, OH.articles.sections_max, "section", at, {}, Object.values); }
  /** Its articles stay on the page, outside every section. */
  removeSection(by: string, id: string, at: number): OhRes { if (!this.may(by, "set_up")) return { ok: false, why: "rights" }; const x = this.sections.find((y) => y.id === id); if (!x) return { ok: false, why: "not_found" }; for (const a of this.articles) { if (a.section === id) delete a.section; this.alsoIn(a, (a.also ?? []).filter((y) => y !== id)); } for (const y of this.sections) if (y.in === id) { delete y.in; if (x.in) y.in = x.in; } return this.drop(this.sections, x, by, "section_removed", at); }
  /** A row that is mostly its name: added, or given another one. */
  private named<N extends string | Record<string, string>, T extends { id: string; name: N }>(rows: T[], p: string, by: string, id: string, name: N | null, most: number, what: string, at: number, more: Omit<T, "id" | "name">, all: (n: N) => string[]): OhRes {
    if (!this.may(by, "set_up")) return { ok: false, why: "rights" }; const x = id ? rows.find((y) => y.id === id) : undefined; if (id && !x) return { ok: false, why: "not_found" }; if (!name) return { ok: false, why: "empty" };
    const mine = new Set(all(name).map(ohPlain)); if (rows.some((y) => y !== x && all(y.name).some((v) => mine.has(ohPlain(v))))) return { ok: false, why: "same" };
    if (!x) { if (rows.length >= most) return { ok: false, why: "limit", limit: most }; const n = this.id(p); rows.push({ id: n, name, ...more } as T); this.did(by, `${what}_added`, n, at); return { ok: true, id: n }; }
    Object.assign(x, { name: typeof name === "string" ? name : { ...(x.name as Record<string, string>), ...(name as Record<string, string>) } }, more); this.did(by, `${what}_changed`, id, at); return { ok: true, id };
  }
  /** A solved ticket as the start of a help article: only the helper's words, without the customer's name and without long numbers. A person writes the rest. */
  articleFrom(by: string, ticket: string): { title: string; text: string; lang: string } | null {
    const t = this.sees(by, ticket); if (!t || t.solved === null || !this.may(by, "set_up") || t.customer.startsWith("kept:")) return null;
    let text = ohHide(t.messages.filter((m) => m.from === "helper" && m.text).map((m) => m.text).join("\n\n")); const size = (x: string): number => [...x].length;
    for (const n of [...new Set([t.name, ...t.name.split(/\s+/)])].sort((a, b) => size(b) - size(a) || (a < b ? -1 : 1))) if (size(n) > 1) text = text.replaceAll(n, "…");
    return { title: this.kinds.find((k) => k.id === t.kind)?.name ?? "", text, lang: t.lang.split("-")[0]! };
  }
  /** What customers ask about and no shown article speaks of, by kind of question, in the last days; only from a few tickets on, and never whose. */
  missing(by: string, at: number): { kind: string; of: number; none: number }[] | null {
    if (!this.may(by, "reports")) return null; const A = OH.articles, rows = new Map<string, { kind: string; of: number; none: number }>();
    for (const t of this.tickets) { if (t.asked <= at - A.missing_days * 1440 || t.asked > at || t.customer.startsWith("kept:") || t.merged) continue; const k = this.firstKind(t), r = rows.get(k) ?? { kind: k, of: 0, none: 0 }; r.of++; if (!this.search(t.text, t.lang.split("-")[0]!, "customer").length) r.none++; rows.set(k, r); }
    return [...rows.values()].filter((r) => r.none >= A.missing_from).sort((a, b) => b.none - a.none || (a.kind < b.kind ? -1 : 1));
  }
  removeArticle(by: string, id: string, at: number): OhRes { if (!this.may(by, "set_up")) return { ok: false, why: "rights" }; const a = this.articles.find((y) => y.id === id); return a ? this.drop(this.articles, a, by, "article_removed", at) : { ok: false, why: "not_found" }; }
  removeRule(by: string, id: string, at: number): OhRes { if (!this.may(by, "set_up")) return { ok: false, why: "rights" }; const r = this.rules.find((y) => y.id === id); return r ? this.drop(this.rules, r, by, "rule_removed", at) : { ok: false, why: "not_found" }; }
  private drop<T extends { id: string }>(list: T[], x: T, by: string, what: string, at: number): OhRes { list.splice(list.indexOf(x), 1); this.did(by, what, x.id, at); return { ok: true, id: x.id }; }
  /** The answer time and the solving time in open minutes. One pair for everyone on Free; each team its own from Plus. */
  setTimes(by: string, team: string, answer: number, solve: number, at: number): OhRes {
    const t = this.teams.find((x) => x.id === team); if (!t) return { ok: false, why: "not_found" }; if (!this.may(by, "set_up")) return { ok: false, why: "rights" };
    if (!Number.isInteger(answer) || !Number.isInteger(solve) || answer < 1 || solve < answer) return { ok: false, why: "hours" };
    for (const x of spHas(this.tier, "answer_times_by_team") ? [t] : this.teams) { x.answer = answer; x.solve = solve; } this.did(by, "times_changed", team, at); return { ok: true, id: team };
  }
  /** Answer times of their own for one customer or one country; days from and to and own opening hours make it a contract. */
  setTime(by: string, id: string, x: { what: string; who: string; name: string; answer: number; solve: number; from?: string; to?: string; hours?: string; most?: number }, at: number): OhRes {
    if (!this.may(by, "set_up")) return { ok: false, why: "rights" }; const old = id ? this.times.find((y) => y.id === id) : undefined; if (id && !old) return { ok: false, why: "not_found" };
    const who = x.who.trim(), from = x.from ?? "", to = x.to ?? "", hours = x.hours ?? "", most = x.most ?? 0, bond = !!(from || to || hours || most); if (!spHas(this.tier, "answer_times_by_customer") || (bond && !spHas(this.tier, "customer_contracts"))) return { ok: false, why: "plan" }; if (!who || !x.name.trim()) return { ok: false, why: "empty" };
    if ((x.what !== "customer" && x.what !== "country") || (x.what === "country" && (!/^[A-Z]{2}$/.test(who) || bond)) || (hours && !this.hours.some((h) => h.id === hours))) return { ok: false, why: "not_found" }; if (!Number.isInteger(x.answer) || !Number.isInteger(x.solve) || x.answer < 1 || x.solve < x.answer) return { ok: false, why: "hours" };
    if (!Number.isInteger(most) || most < 0 || most > OH.times.most_max) return { ok: false, why: "limit", limit: OH.times.most_max };
    if ((from && !ohDate(from)) || (to && !ohDate(to)) || (from && to && to < from)) return { ok: false, why: "date" }; if (this.times.some((y) => y !== old && y.what === x.what && y.who === who)) return { ok: false, why: "same" }; if (!old && this.times.length >= OH.times.max) return { ok: false, why: "limit", limit: OH.times.max };
    const row = { what: x.what as OhTime["what"], who, name: x.name.trim(), answer: x.answer, solve: x.solve, from, to, hours, ...(most ? { most } : {}) }; if (old) { delete old.most; Object.assign(old, row); this.did(by, "time_changed", id, at); return { ok: true, id }; } const n = this.id("m"); this.times.push({ id: n, ...row }); this.did(by, "time_added", n, at); return { ok: true, id: n };
  }
  removeTime(by: string, id: string, at: number): OhRes { if (!this.may(by, "set_up")) return { ok: false, why: "rights" }; const y = this.times.find((x) => x.id === id); return y ? this.drop(this.times, y, by, "time_removed", at) : { ok: false, why: "not_found" }; }
  private dayOf(at: number): string { return new Date(Math.floor(this.local(at) / 1440) * 86_400_000).toISOString().slice(0, 10); }
  /** How many tickets of a contract were asked before this moment, within its days; one put together with another counts once. */
  usedOf(y: OhTime, at: number): number { return this.tickets.filter((t) => { const d = this.dayOf(t.asked); return t.customer === y.who && t.asked < at && !t.merged && y.from <= d && (!y.to || d <= y.to); }).length; }
  /** The customer's own time, else their country's, while the plan has them; a contract counts only on its days. */
  private ownTime(customer: string, country: string, at: number): OhTime | undefined {
    if (!spHas(this.tier, "answer_times_by_customer")) return undefined; const day = this.dayOf(at), fits = (y: OhTime): boolean => !(y.from || y.to || y.hours || y.most) || (spHas(this.tier, "customer_contracts") && y.from <= day && (!y.to || day <= y.to) && (!y.most || this.usedOf(y, at) < y.most));
    const one = (what: string, who: string): OhTime | undefined => (who ? this.times.find((y) => y.what === what && y.who === who && fits(y)) : undefined); return one("customer", customer) ?? one("country", country);
  }
  /** The times and the opening hours that count for a ticket of this team, asked then. */
  terms(team: string, customer: string, country: string, at: number): { answer: number; solve: number; cal: BizCalendar } {
    const m = this.teams.find((x) => x.id === team) ?? this.teams[0]!, y = this.ownTime(customer, country, at), h = y?.hours ? this.hours.find((x) => x.id === y.hours) : undefined; return { answer: (y ?? m).answer, solve: (y ?? m).solve, cal: h?.cal ?? this.cal({ team: m.id }) };
  }
  private of(t: OhTicket): { answer: number; solve: number; cal: BizCalendar } { return this.terms(t.team, t.customer, t.country ?? "", t.asked); }
  /** Helpers above those in the plan are for the owner to add, at the price of one more (spExtraHelpers); Free has no more. */
  addPerson(by: string, x: { id: string; name: string; role: string; teams: string[]; langs: string[]; knows?: string[]; brands?: string[] }, at: number, yesToPay = false): OhRes {
    if (!this.may(by, "people")) return { ok: false, why: "rights" }; if (!x.name.trim() || !x.teams.length) return { ok: false, why: "empty" }; if (this.person(x.id)) return { ok: false, why: "same" };
    if (x.teams.some((t) => !this.teams.some((y) => y.id === t)) || !this.isRole(x.role)) return { ok: false, why: "not_found" };
    const f = this.full("helpers", this.people.length); if (f && (this.tier === "free" || !yesToPay)) return f;
    const { role, ...rest } = x, own = this.roles.some((r) => r.id === role); this.people.push({ ...rest, role: own ? "helper" : role as OhRole, ...(own ? { own: role } : {}), online: false, last: at }); this.did(by, "person_added", x.id, at); return { ok: true, id: x.id };
  }
  setRole(by: string, id: string, role: string, at: number): OhRes {
    const p = this.person(id); if (!p) return { ok: false, why: "not_found" }; if (!this.may(by, "people") || by === id) return { ok: false, why: "rights" }; if (!this.isRole(role)) return { ok: false, why: "not_found" };
    if (this.roles.some((r) => r.id === role)) { p.role = "helper"; p.own = role; } else { p.role = role as OhRole; delete p.own; } if (!this.may(id, "answer")) this.stop(p, at); this.did(by, "role_changed", id, at); return { ok: true, id };
  }
  /** Whoever leaves gives back their open tickets, at their old place in the line. The last owner cannot leave. */
  removePerson(by: string, id: string, at: number): OhRes {
    const p = this.person(id); if (!p) return { ok: false, why: "not_found" }; if (!this.may(by, "people")) return { ok: false, why: "rights" }; if (p.role === "owner" && this.people.filter((x) => x.role === "owner").length === 1) return { ok: false, why: "last_owner" };
    this.goes(p, by, at); return { ok: true, id };
  }
  private goes(p: OhPerson, by: string, at: number): void { for (const r of this.rules) if (r.then === "helper" && r.value === p.id) r.on = false; this.stop(p, at); this.views.splice(0, this.views.length, ...this.views.filter((v) => v.team || v.by !== p.id)); this.ready.splice(0, this.ready.length, ...this.ready.filter((a) => a.own !== p.id)); this.unfollow(p.id); this.left.set(p.id, p.name); this.people.splice(this.people.indexOf(p), 1); this.did(by, "person_removed", p.id, at); }
  /** Their open tickets go back to the line and nothing new reaches them. */
  private stop(p: OhPerson, at: number): void { p.online = false; for (const t of this.tickets) { if (t.helper === p.id && this.isOpen(t)) this.free(t, at, "helper_left"); for (const a of t.asks) if (a.person === p.id && !a.answer) { a.team = t.team; delete a.person; } } }
  private isRole(role: string): boolean { return Object.hasOwn(OH.roles, role) || this.roles.some((r) => r.id === role); }
  setOnline(id: string, on: boolean, at: number): OhRes { const p = this.person(id); if (!p) return { ok: false, why: "not_found" }; if (on && !this.may(id, "answer")) return { ok: false, why: "rights" }; p.online = on; delete p.lost; delete p.break; if (on) { p.last = at; delete p.out; } return { ok: true, id }; }
  /** Away for a short time, under a name of the business; coming back ends it. */
  takeBreak(id: string, name: string, at: number): OhRes { const p = this.person(id); if (!p || !this.breaks.some((b) => b.id === name)) return { ok: false, why: "not_found" }; const r = this.setOnline(id, false, at); p.break = name; return r; }
  setBreak(by: string, id: string, name: string, at: number): OhRes { return this.named(this.breaks, "z", by, id, name.trim().replace(/\s+/g, " ") || null, OH.breaks.max, "break", at, {}, (n) => [n]); }
  removeBreak(by: string, id: string, at: number): OhRes { if (!this.may(by, "set_up")) return { ok: false, why: "rights" }; for (const p of this.people) if (p.break === id) delete p.break; const x = this.breaks.find((b) => b.id === id); return x ? this.drop(this.breaks, x, by, "break_removed", at) : { ok: false, why: "not_found" }; }
  setWhy(by: string, id: string, name: string, at: number): OhRes { return this.named(this.whys, "w", by, id, name.trim().replace(/\s+/g, " ") || null, OH.whys.max, "why", at, {}, (n) => [n]); }
  removeWhy(by: string, id: string, at: number): OhRes { if (!this.may(by, "set_up")) return { ok: false, why: "rights" }; const x = this.whys.find((b) => b.id === id); return x ? this.drop(this.whys, x, by, "why_removed", at) : { ok: false, why: "not_found" }; }
  /** A ticket's step; a status of the business's own belongs to the step it was given in. */
  private stepTo(t: OhTicket, step: OhStep): void { t.step = step; delete t.mark; }
  setIdle(by: string, minutes: number, at: number): OhRes { if (!this.may(by, "set_up")) return { ok: false, why: "rights" }; if (!(OH.idle.minutes as readonly number[]).includes(minutes)) return { ok: false, why: "time" }; this.idle = minutes; this.did(by, "idle_changed", "", at); return { ok: true }; }
  /** Their own device saw no touch for the business's time. Nothing of it is kept. */
  goneQuiet(id: string, at: number): OhRes { const p = this.person(id); if (!p) return { ok: false, why: "not_found" }; return this.idle && p.online ? this.setOnline(id, false, at) : { ok: false, why: "step" }; }
  setStart(by: string, id: string, x: { name: string; text: string; kind: string; urgent: boolean }, at: number): OhRes {
    if (this.may(by, "set_up") && x.kind && !this.kinds.some((k) => k.id === x.kind)) return { ok: false, why: "not_found" };
    return this.named(this.starts, "o", by, id, x.name.trim().replace(/\s+/g, " ") || null, OH.starts.max, "start", at, { text: [...x.text.trim()].slice(0, OH.starts.text_max).join(""), kind: x.kind, urgent: x.urgent }, (n) => [n]);
  }
  removeStart(by: string, id: string, at: number): OhRes { if (!this.may(by, "set_up")) return { ok: false, why: "rights" }; const x = this.starts.find((b) => b.id === id); return x ? this.drop(this.starts, x, by, "start_removed", at) : { ok: false, why: "not_found" }; }
  setMark(by: string, id: string, name: string, at: number): OhRes { return this.named(this.marks, "y", by, id, name.trim().replace(/\s+/g, " ") || null, OH.marks.max, "mark", at, {}, (n) => [n]); }
  removeMark(by: string, id: string, at: number): OhRes { if (!this.may(by, "set_up")) return { ok: false, why: "rights" }; const q = this.inQuick("mark", id); if (q) return q; const x = this.marks.find((b) => b.id === id); if (!x) return { ok: false, why: "not_found" }; for (const t of this.tickets) if (t.mark === id) delete t.mark; return this.drop(this.marks, x, by, "mark_removed", at); }
  /** The status of a ticket by hand, for the team only; "" for none. */
  mark(by: string, id: string, mark: string, at: number): OhRes { const t = this.hand(by, id); if (typeof t === "string") return { ok: false, why: t }; if (mark && !this.marks.some((m) => m.id === mark)) return { ok: false, why: "not_found" }; if ((t.mark ?? "") === mark) return { ok: true, id }; if (mark) t.mark = mark; else delete t.mark; t.steps.push({ at, by, what: "marked", to: mark }); return { ok: true, id }; }
  /** Their connection is gone; for the length of the grace nothing moves, and nothing new reaches them. */
  dropped(id: string, at: number): OhRes { const p = this.person(id); if (!p) return { ok: false, why: "not_found" }; if (!p.online || p.lost !== undefined) return { ok: false, why: "step" }; p.lost = at; return { ok: true, id }; }
  /** Back inside the grace: every ticket is still theirs. */
  back(id: string): OhRes { const p = this.person(id); if (!p) return { ok: false, why: "not_found" }; if (p.lost === undefined) return { ok: false, why: "step" }; delete p.lost; return { ok: true, id }; }
  /** Somebody falls ill: a lead, or they themself, hands on what waits for an answer. */
  away(by: string, id: string, at: number): OhRes { const p = this.person(id); if (!p) return { ok: false, why: "not_found" }; if (by !== id && !this.may(by, "review")) return { ok: false, why: "rights" }; this.handOn(p, at, "helper_away"); this.did(by, "helper_away", id, at); return { ok: true, id }; }
  private handOn(p: OhPerson, at: number, why: string): void { p.online = false; p.out = true; delete p.lost; for (const t of this.tickets) if (t.helper === p.id && t.step === "with_helper") this.free(t, at, why); }
  /** A helper's own promise: "I will answer you by 15:00". One at a time; the next answer keeps it. */
  giveWord(by: string, id: string, until: number, at: number): OhRes { const t = this.sees(by, id); if (!t) return { ok: false, why: "not_found" }; if (t.helper !== by) return { ok: false, why: "not_yours" }; if (t.step !== "with_helper" || t.word) return { ok: false, why: "step" }; if (!Number.isInteger(until) || until <= at || until - at > OH.away.word_days * 1440) return { ok: false, why: "time" }; t.word = { by, until }; t.steps.push({ at, by, what: "word" }); return { ok: true, id }; }
  /** A lead keeps a ticket from the people it is about, never from an owner; if one of them has it, it goes to somebody else. */
  keepFrom(by: string, id: string, who: readonly string[], at: number): OhRes {
    const t = this.sees(by, id); if (!t) return { ok: false, why: "not_found" }; if (!this.may(by, "review") || who.includes(by) || who.some((x) => this.person(x)?.role === "owner")) return { ok: false, why: "rights" }; if (who.some((x) => !this.person(x))) return { ok: false, why: "not_found" };
    if (who.length) t.notFor = [...who]; else delete t.notFor; if (t.helper && who.includes(t.helper) && this.isOpen(t)) this.free(t, at, "kept_apart"); for (const a of t.asks) if (a.person && who.includes(a.person) && !a.answer) { a.team = t.team; delete a.person; } this.did(by, "kept_from", id, at); return { ok: true, id };
  }
  addKind(by: string, x: { name: string; team: string; words: string[]; plan?: string[] }, at: number): OhRes {
    if (!this.may(by, "set_up")) return { ok: false, why: "rights" }; if (!x.name.trim()) return { ok: false, why: "empty" }; if (!this.teams.some((t) => t.id === x.team)) return { ok: false, why: "not_found" }; if (this.kinds.some((k) => ohPlain(k.name) === ohPlain(x.name))) return { ok: false, why: "same" };
    const id = this.id("k"); this.kinds.push({ id, name: x.name.trim(), team: x.team, words: x.words.map((w) => w.trim()).filter(Boolean), ...this.planOf(x.plan) }); this.did(by, "kind_added", id, at); return { ok: true, id };
  }
  /** From Max a new ready answer waits for the yes of someone who did not write it. */
  addReady(by: string, x: { title: string; text: Record<string, string>; /** Only for the one who writes it. */ own?: boolean }, at: number): OhRes {
    const own = !!x.own, O = OH.own_ready; if (!this.may(by, own ? "answer" : "set_up")) return { ok: false, why: "rights" }; if (!x.title.trim() || !Object.values(x.text).some((v) => v.trim())) return { ok: false, why: "empty" }; const f = own ? (this.ready.filter((a) => a.own === by).length >= O.max ? { ok: false, why: "limit" as const, limit: O.max } : null) : this.full("ready_answers", this.ready.filter((a) => !a.own).length); if (f) return f;
    const id = this.id("a"); this.ready.push({ id, title: x.title.trim(), text: { ...x.text }, approved: !spHas(this.tier, "answer_approval"), by, used: 0, ...(own ? { own: by } : {}) }); this.did(by, "ready_added", id, at); return { ok: true, id };
  }
  approveReady(by: string, id: string, at: number): OhRes {
    const a = this.ready.find((x) => x.id === id); if (!a) return { ok: false, why: "not_found" }; if (!this.may(by, "review") || a.by === by) return { ok: false, why: "rights" }; a.approved = true; this.did(by, "ready_approved", id, at); return { ok: true, id };
  }
  /** The words of a ready answer for this customer, in their language or the first one it has; nothing is sent by itself. */
  readyFor(id: string, ticket: string): string | null {
    const a = this.ready.find((x) => x.id === id), t = this.find(ticket); if (!a || !t || !a.approved) return null; return (a.text[t.lang] ?? Object.values(a.text)[0] ?? "").replaceAll("{name}", t.name).replaceAll("{number}", t.ref);
  }
  addArticle(by: string, x: { title: Record<string, string>; text: Record<string, string>; live: boolean }, at: number): OhRes {
    if (!this.may(by, "set_up")) return { ok: false, why: "rights" }; if (!Object.values(x.title).some((v) => v.trim()) || !Object.values(x.text).some((v) => v.trim())) return { ok: false, why: "empty" }; const f = this.full("articles", this.articles.length); if (f) return f;
    const id = this.id("p"), wait = spHas(this.tier, "answer_approval"); this.articles.push({ id, title: { ...x.title }, text: { ...x.text }, live: x.live && !wait, by, yes: 0, no: 0, at, ...(wait ? { wait: true as const } : {}) }); this.did(by, "article_added", id, at); return { ok: true, id };
  }
  showArticle(by: string, id: string, live: boolean, at: number): OhRes { const a = this.articles.find((x) => x.id === id); if (!a) return { ok: false, why: "not_found" }; if (!this.may(by, "set_up")) return { ok: false, why: "rights" }; if (live && a.wait) return { ok: false, why: "not_approved" }; delete a.from; if (live && !a.live && a.news !== undefined) a.news = at; a.live = live; this.did(by, live ? "article_shown" : "article_hidden", id, at); return { ok: true, id }; }
  /** The sections a section stands in, the nearest first. */
  above(id: string): string[] { const out: string[] = []; let x = this.sections.find((s) => s.id === id); while (x?.in && !out.includes(x.in)) { const up: string = x.in; out.push(up); x = this.sections.find((s) => s.id === up); } return out; }
  /** A few words about a section, and the section it stands in; "" for the top. */
  setAbout(by: string, id: string, words: Record<string, string>, into: string, at: number): OhRes {
    const A = OH.articles, x = this.sections.find((s) => s.id === id), about = Object.fromEntries(Object.entries(words).map(([k, v]) => [k, v.trim()])); if (!this.may(by, "set_up")) return { ok: false, why: "rights" }; if (!x || (into && !this.sections.some((s) => s.id === into))) return { ok: false, why: "not_found" };
    if (Object.values(about).some((v) => [...v].length > A.about_max)) return { ok: false, why: "limit", limit: A.about_max }; const below = Math.max(0, ...this.sections.map((y) => this.above(y.id).indexOf(id) + 1));
    if (into && (into === id || this.above(into).includes(id) || this.above(into).length + 2 + below > A.levels)) return { ok: false, why: "step" };
    const now = Object.fromEntries(Object.entries({ ...x.about, ...about }).filter(([, v]) => v)); delete x.in; delete x.about; if (Object.keys(now).length) x.about = now; if (into) x.in = into; this.did(by, "section_changed", id, at); return { ok: true, id };
  }
  private alsoIn(a: OhArticle, list: string[]): void { delete a.also; if (list.length) a.also = list; }
  /** Other sections the article stands in too. */
  setAlso(by: string, id: string, list: readonly string[], at: number): OhRes {
    const a = this.art(by, id); if (typeof a === "string") return { ok: false, why: a }; const now = [...new Set(list)].filter((x) => x !== a.section); if (now.some((x) => !this.sections.some((s) => s.id === x))) return { ok: false, why: "not_found" }; if (now.length > OH.articles.also_max) return { ok: false, why: "limit", limit: OH.articles.also_max };
    this.alsoIn(a, now); this.did(by, "article_changed", id, at); return { ok: true, id };
  }
  /** Stands first on the help page. */
  setTop(by: string, id: string, on: boolean, at: number): OhRes { const a = this.art(by, id); if (typeof a === "string") return { ok: false, why: a }; if (on && !a.top && this.articles.filter((x) => x.top).length >= OH.articles.top_max) return { ok: false, why: "limit", limit: OH.articles.top_max }; delete a.top; if (on) a.top = true; this.did(by, "article_changed", id, at); return { ok: true, id }; }
  /** Addresses this article had on another help desk, one for each line. */
  setOlds(by: string, id: string, list: readonly string[], at: number): OhRes {
    const a = this.art(by, id); if (typeof a === "string") return { ok: false, why: a }; const want = list.filter((x) => x.trim()), all = want.map(ohOldPath), bad = all.indexOf(null); if (bad >= 0) return { ok: false, why: "link", by: want[bad]!.trim() };
    const now = [...new Set(all as string[])]; if (now.length > OH.articles.olds_max) return { ok: false, why: "limit", limit: OH.articles.olds_max }; const o = this.articles.find((x) => x !== a && x.olds?.some((y) => now.includes(y))); if (o) return { ok: false, why: "in_use", by: o.id };
    delete a.olds; if (now.length) a.olds = now; this.did(by, "article_changed", id, at); return { ok: true, id };
  }
  /** The article an old address leads to, only one this reader may read. */
  movedTo(path: string, who: OhReader = ""): string | null { const p = ohOldPath(path); return (p && this.articles.find((a) => a.olds?.includes(p) && this.mayOpen(a, who))?.id) || null; }
  /** Only a number: nobody's name and no moment is kept. */
  openedArticle(id: string, who: OhReader = ""): void { const a = this.articles.find((x) => x.id === id); if (a && this.mayOpen(a, who)) a.opens = (a.opens ?? 0) + 1; }
  /** Rules run in this order. */
  moveRule(by: string, id: string, up: boolean, at: number): OhRes {
    if (!this.may(by, "set_up")) return { ok: false, why: "rights" }; const i = this.rules.findIndex((r) => r.id === id), j = up ? i - 1 : i + 1; if (i < 0) return { ok: false, why: "not_found" }; if (j < 0 || j >= this.rules.length) return { ok: false, why: "step" };
    const r = this.rules[i]!; this.rules[i] = this.rules[j]!; this.rules[j] = r; this.did(by, "rule_moved", id, at); return { ok: true, id };
  }
  helped(id: string, yes: boolean): void { const a = this.articles.find((x) => x.id === id && x.live); if (a) { if (yes) a.yes++; else a.no++; } }
  /** Articles on the business's help page that speak of the same thing, best first; only shown ones, at most three. */
  search(text: string, lang: string, who: OhReader = ""): OhArticle[] {
    const w = [...new Set(ohPlain(text).trim().split(" ").filter((x) => x.length > 2))], own = (r: Record<string, string>): string => r[lang] ?? Object.values(r)[0] ?? "";
    return this.articles.filter((a) => this.mayRead(a, who)).map((a) => ({ a, n: ohHas(own(a.title), w) * 3 + ohHas(own(a.text), w) })).filter((x) => x.n > 0).sort((x, y) => y.n - x.n || y.a.yes - x.a.yes || (x.a.id < y.a.id ? -1 : 1)).slice(0, 3).map((x) => x.a);
  }
  private ruleOnly(x: OhRuleSet): OhOnly { return Object.fromEntries(Object.entries(x.only ?? {}).filter(([k, v]) => (OH.rules.only as readonly string[]).includes(k) && v !== "" && v !== 0 && v !== null && v !== undefined)) as OhOnly; }
  private ruleRow(x: OhRuleSet): OhRuleSet { const o = this.ruleOnly(x); return { when: x.when, words: x.words.map((w) => w.trim()).filter(Boolean), then: x.then, value: x.value.trim(), ...(Object.keys(o).length ? { only: o } : {}) }; }
  /** A question of a rule: the team, then the words. */
  private askOf(value: string): [string, string] { const i = value.indexOf("\n"); return i < 0 ? [value.trim(), ""] : [value.slice(0, i).trim(), value.slice(i + 1).trim()]; }
  private ruleBad(x: OhRuleSet): OhRes | null {
    const U = OH.rules, o = this.ruleOnly(x), whole = (n: unknown, top: number): boolean => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= top;
    if (x.words.filter((w) => w.trim()).length > OH.rules.words_max) return { ok: false, why: "limit", limit: OH.rules.words_max }; if (x.then === "team" ? !this.teams.some((t) => t.id === x.value) : x.then === "ready_answer" ? !this.ready.some((a) => a.id === x.value && !a.own) : false) return { ok: false, why: "not_found" };
    if ((x.then === "helper" && !this.person(x.value)) || (x.then === "label" && !this.labels.some((l) => l.id === x.value)) || (o.kind && !this.kinds.some((k) => k.id === o.kind)) || (o.label && !this.labels.some((l) => l.id === o.label))) return { ok: false, why: "not_found" };
    const [asked = "", ask = ""] = this.askOf(x.value); if (x.then === "ask_team") { if (!spHas(this.tier, "side_tasks")) return { ok: false, why: "plan" }; if (!this.teams.some((t) => t.id === asked)) return { ok: false, why: "not_found" }; if (!ask) return { ok: false, why: "empty" }; if ([...ask].length > U.note_max) return { ok: false, why: "limit", limit: U.note_max }; } if (x.then === "aside" && !(U.aside_days as readonly number[]).map(String).includes(x.value.trim())) return { ok: false, why: "time" };
    if (x.then === "note" && !x.value.trim()) return { ok: false, why: "empty" }; if (x.then === "note" && [...x.value].length > U.note_max) return { ok: false, why: "limit", limit: U.note_max };
    if ((o.time !== undefined && o.time !== "open" && o.time !== "closed") || (x.when === "quiet") !== (o.hours !== undefined) || (o.stars !== undefined && (x.when !== "rated" || !whole(o.stars, OH.stars[1]!)))) return { ok: false, why: "step" };
    if (o.hours !== undefined && !whole(o.hours, U.quiet_hours_max)) return { ok: false, why: "limit", limit: U.quiet_hours_max };
    return (x.when !== "opened" && ["team", "urgent", "helper"].includes(x.then)) || (x.when === "rated" && x.then === "ready_answer") || (["solve", "aside"].includes(x.then) && x.when !== "quiet") || (x.then === "ask_team" && x.when !== "opened" && x.when !== "passed") ? { ok: false, why: "step" } : null;
  }
  /** Everything the rule asks for is true of this ticket now. */
  private ruleFits(r: { id: string; words: readonly string[]; only?: OhOnly }, t: OhTicket, at: number): boolean {
    const o = r.only ?? {}, base = (x: string): string => x.split("-")[0]!;
    if (o.any) {
      const list = [...(r.words.length ? [ohHas(t.text, r.words) > 0] : []), ...(["kind", "way", "country", "brand"] as const).filter((k) => o[k]).map((k) => (t[k] ?? "") === o[k]), ...(o.lang ? [base(t.lang) === base(o.lang)] : []), ...(o.label ? [t.labels?.includes(o.label) === true] : []), ...(o.own_time ? [!!this.ownTime(t.customer, t.country ?? "", at)] : []),
        ...(o.time ? [(bizMinutes(this.terms(t.team, t.customer, t.country ?? "", at).cal, at, at + 1) > 0) === (o.time === "open")] : [])]; if (list.length && !list.includes(true)) return false;
      if (o.stars && (t.stars === null || t.stars > o.stars)) return false; return !o.hours || (t.paused !== null && at - t.paused >= o.hours * 60 && !t.quiet?.includes(r.id));
    }
    if (r.words.length && ohHas(t.text, r.words) === 0) return false;
    if ((["kind", "way", "country", "brand"] as const).some((k) => o[k] && (t[k] ?? "") !== o[k])) return false; if (o.lang && base(t.lang) !== base(o.lang)) return false; if (o.label && !t.labels?.includes(o.label)) return false; if (o.own_time && !this.ownTime(t.customer, t.country ?? "", at)) return false;
    if (o.time && (bizMinutes(this.terms(t.team, t.customer, t.country ?? "", at).cal, at, at + 1) > 0) !== (o.time === "open")) return false; if (o.stars && (t.stars === null || t.stars > o.stars)) return false;
    return !o.hours || (t.paused !== null && at - t.paused >= o.hours * 60 && !t.quiet?.includes(r.id));
  }
  addRule(by: string, x: OhRuleSet, at: number): OhRes {
    if (!this.may(by, "set_up")) return { ok: false, why: "rights" }; const f = this.ruleBad(x) ?? this.full("rules", this.rules.length + this.guides.length); if (f) return f;
    const id = this.id("r"); this.rules.push({ id, ...this.ruleRow(x), on: true, runs: 0 }); this.did(by, "rule_added", id, at); return { ok: true, id };
  }
  setRule(by: string, id: string, x: OhRuleSet, at: number): OhRes {
    if (!this.may(by, "set_up")) return { ok: false, why: "rights" }; const r = this.rules.find((y) => y.id === id); if (!r) return { ok: false, why: "not_found" }; const f = this.ruleBad(x); if (f) return f;
    const now = (): OhRuleSet => structuredClone({ when: r.when, words: r.words, then: r.then, value: r.value, ...(r.only ? { only: r.only } : {}) }), old = now(), flat = (y: OhRuleSet): string => JSON.stringify([y.when, y.words, y.then, y.value, Object.entries(y.only ?? {}).sort()]);
    delete r.only; Object.assign(r, this.ruleRow(x)); if (flat(old) !== flat(now())) r.was = [{ ...old, by, at }, ...(r.was ?? [])].slice(0, OH.rules.old_max); this.did(by, "rule_changed", id, at); return { ok: true, id };
  }
  /** An earlier version of a rule again, as a change like any other. */
  ruleBack(by: string, id: string, n: number, at: number): OhRes {
    if (!this.may(by, "set_up")) return { ok: false, why: "rights" }; const old = this.rules.find((x) => x.id === id)?.was?.[n]; if (!old) return { ok: false, why: "not_found" }; const { by: _b, at: _a, ...x } = structuredClone(old); return this.setRule(by, id, x, at);
  }
  switchRule(by: string, id: string, on: boolean, at: number): OhRes { const r = this.rules.find((x) => x.id === id); if (!r) return { ok: false, why: "not_found" }; if (!this.may(by, "set_up")) return { ok: false, why: "rights" }; r.on = on; this.did(by, on ? "rule_on" : "rule_off", id, at); return { ok: true, id }; }
  /** Which past tickets a rule would have met; it writes and sends nothing. */
  tryRule(words: readonly string[], only: OhOnly = {}): { met: number; of: number; refs: string[] } { const { hours: _h, ...o } = only, hit = this.tickets.filter((t) => this.ruleFits({ id: "", words, only: o }, t, t.asked)); return { met: hit.length, of: this.tickets.length, refs: hit.slice(-5).map((t) => t.ref) }; }
  private run(t: OhTicket, when: OhWhen, at: number): void {
    for (const r of this.rules) {
      if (!r.on || r.when !== when || !this.ruleFits(r, t, at) || (r.then === "solve" && !this.ends(t)) || (r.then === "ask_team" && (this.askOf(r.value)[0] === t.team || !spHas(this.tier, "side_tasks")))) continue; r.runs++; if (when === "quiet") t.quiet = [...(t.quiet ?? []), r.id];
      if (r.then === "team") { t.team = r.value; t.kind = this.kinds.some((k) => k.id === t.kind && k.team === r.value) ? t.kind : ""; } else if (r.then === "urgent") t.urgent = true;
      else if (r.then === "helper") { const p = this.person(r.value); if (t.step === "waiting" && p && this.who(t).includes(p) && p.online && p.lost === undefined) this.give(t, p.id, at); }
      else if (r.then === "label") { const have = t.labels ?? []; if (!have.includes(r.value) && have.length < OH.labels.each_max) t.labels = [...have, r.value]; else t.labels = have; }
      else if (r.then === "note") t.messages.push({ from: "note", who: "rule", text: this.clean(r.value), at, origin: `${r.id}:${t.id}:${when}:${at}` });
      else if (r.then === "solve") { t.steps.push({ at, by: "rule", what: "rule_solve", to: r.id }); this.end(t, "rule", at); return; }
      else if (r.then === "aside") t.aside = at + Number(r.value) * 1440;
      else if (r.then === "ask_team") { const [team, text] = this.askOf(r.value); t.asks.push({ id: this.id("s"), team, by: "rule", text: this.clean(text), answer: "" }); }
      else if (r.then === "tell_lead") { this.told.push({ id: t.id, why: when }); t.toldLead = true; }
      else { const words = this.readyFor(r.value, t.id); if (words) { t.messages.push({ from: "assistant", who: "rule", text: words, at, origin: `${r.id}:${t.id}:${when}${when === "written" || when === "quiet" || when === "passed" ? `:${at}` : ""}` }); this.ready.find((a) => a.id === r.value)!.used++; } }
      t.steps.push({ at, by: "rule", what: `rule_${r.then}`, to: r.id });
    }
  }

  // ---- step-by-step help -------------------------------------------------------------------------------------------------
  private guideBad(x: OhGuideSet): OhRes | null {
    if (!x.name.trim() || !x.steps.length || x.steps.some((s) => !Object.values(s.text).some((v) => v.trim()))) return { ok: false, why: "empty" }; if (x.steps.length > OH.guides.steps_max) return { ok: false, why: "limit", limit: OH.guides.steps_max };
    const ahead = (to: number | undefined, i: number, most: number): boolean => to === undefined || (Number.isInteger(to) && to > i && to <= most); if (x.steps.some((s, i) => !ahead(s.no, i, x.steps.length - 1) || !ahead(s.next, i, x.steps.length) || (s.no !== undefined && !s.ask))) return { ok: false, why: "step" };
    if (x.kind && !this.kinds.some((k) => k.id === x.kind)) return { ok: false, why: "not_found" }; const words = x.words.filter((w) => w.trim()); if (words.length > OH.guides.words_max) return { ok: false, why: "limit", limit: OH.guides.words_max }; return !x.kind && !words.length ? { ok: false, why: "empty" } : null;
  }
  /** id "": a new one. A change ends the ones that are going on: their customers go to a person. */
  setGuide(by: string, id: string, x: OhGuideSet, at: number): OhRes {
    if (!this.may(by, "set_up")) return { ok: false, why: "rights" }; const g = this.guides.find((y) => y.id === id); if (id && !g) return { ok: false, why: "not_found" }; const f = this.guideBad(x) ?? (g ? null : this.full("rules", this.rules.length + this.guides.length)); if (f) return f;
    const y = { name: x.name.trim(), kind: x.kind, words: x.words.map((w) => w.trim()).filter(Boolean), steps: x.steps.map((s, i) => ({ text: { ...s.text }, ask: s.ask, ...(s.no === undefined ? {} : { no: s.no }), ...(s.next === undefined || s.next === i + 1 ? {} : { next: s.next }) })), stops: x.steps.map(() => 0) };
    if (g) { this.guideEnds(id, at); Object.assign(g, y); this.did(by, "guide_changed", id, at); return { ok: true, id }; } const n = this.id("g"); this.guides.push({ id: n, on: true, runs: 0, solved: 0, ...y }); this.did(by, "guide_added", n, at); return { ok: true, id: n };
  }
  switchGuide(by: string, id: string, on: boolean, at: number): OhRes { const g = this.guides.find((x) => x.id === id); if (!g) return { ok: false, why: "not_found" }; if (!this.may(by, "set_up")) return { ok: false, why: "rights" }; g.on = on; if (!on) this.guideEnds(id, at); this.did(by, on ? "guide_on" : "guide_off", id, at); return { ok: true, id }; }
  removeGuide(by: string, id: string, at: number): OhRes { if (!this.may(by, "set_up")) return { ok: false, why: "rights" }; const g = this.guides.find((x) => x.id === id); if (!g) return { ok: false, why: "not_found" }; this.guideEnds(id, at); return this.drop(this.guides, g, by, "guide_removed", at); }
  private guideEnds(id: string, at: number): void { for (const t of this.tickets) if (this.guided(t) && t.guide!.id === id) this.guideEnd(t, "changed", at); }
  /** The assistant is helping step by step: the ticket is not in the line, and its promise still counts. */
  guided(t: OhTicket): boolean { return t.step === "waiting" && t.guide?.why === ""; }
  private guideAt(t: OhTicket): number { return t.guide!.on ?? t.guide!.did.length; }
  private guideStep(t: OhTicket): OhStepBy | undefined { return this.guides.find((x) => x.id === t.guide!.id)?.steps[this.guideAt(t)]; }
  private guideText(s: OhStepBy, lang: string): string { return (s.text[lang] ?? s.text[lang.split("-")[0]!] ?? "").trim(); }
  private guideStart(t: OhTicket, at: number): void {
    if (t.urgent || this.strict.no_assistant || !(OH.guides.ways as readonly string[]).includes(t.way)) return;
    const fit = this.guides.filter((g) => g.on && g.steps.every((s) => this.guideText(s, t.lang))).map((g) => ({ g, n: ohHas(t.text, g.words) * 2 + (g.kind && g.kind === t.kind ? 1 : 0) })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n)[0]; if (!fit) return;
    fit.g.runs++; t.guide = { id: fit.g.id, name: fit.g.name, did: [], of: fit.g.steps.length, last: at, why: "", at: "" }; t.steps.push({ at, by: "assistant", what: "guide_started", to: fit.g.id });
  }
  /** It ends and a person goes on, at the ticket's old place in the line. */
  private guideEnd(t: OhTicket, why: string, at: number): void { const G = t.guide!, g = this.guides.find((x) => x.id === G.id), s = this.guideStep(t); G.why = why; G.at = s ? this.guideText(s, t.lang) : ""; if (g && s) g.stops[this.guideAt(t)]!++; t.steps.push({ at, by: "assistant", what: "guide_ended", why }); }
  /** The customer's own answer to the step in front of them: yes goes on, a no goes where its step says or to a person. n: how many were done before, so one press never counts twice. */
  guideAnswer(customer: string, id: string, yes: boolean, n: number, at: number): OhRes {
    const t = this.find(id); if (!t || t.customer !== customer) return { ok: false, why: "not_found" }; if (!this.guided(t) || t.guide!.did.length !== n) return { ok: false, why: "step" }; const s = this.guideStep(t);
    const G = t.guide!, to = !s ? undefined : yes ? s.next ?? this.guideAt(t) + 1 : s.no;
    if (!yes && to === undefined) { this.guideEnd(t, "said_no", at); return { ok: true, id }; } if (!s) { this.guides.find((g) => g.id === t.guide!.id)!.solved++; t.guide!.why = "solved"; t.byAssistant = true; this.end(t, "assistant", at); return { ok: true, id }; }
    if (!yes) G.noes = [...(G.noes ?? []), G.did.length]; G.did.push(this.guideText(s, t.lang)); if (G.on !== undefined || to !== G.did.length) G.on = to!; G.last = at; return { ok: true, id };
  }
  /** A person, please: at any step. */
  guidePerson(customer: string, id: string, at: number): OhRes { const t = this.find(id); if (!t || t.customer !== customer) return { ok: false, why: "not_found" }; if (!this.guided(t)) return { ok: false, why: "step" }; this.guideEnd(t, "asked_person", at); return { ok: true, id }; }
  private guideWatch(at: number): void {
    for (const t of this.tickets) if (this.guided(t)) { const why = this.strict.no_assistant ? "changed" : at - t.guide!.last >= OH.guides.idle_minutes ? "idle" : ["at_risk", "missed"].includes(this.clockOf(t, at, "answer").state) ? "late" : ""; if (why) this.guideEnd(t, why, at); }
  }

  // ---- tickets ------------------------------------------------------------------------------------------------------------
  find(id: string): OhTicket | undefined { return this.tickets.find((t) => t.id === id); }
  private ref(): string { if (this.newRef) return this.newRef(); for (;;) { const p = Array.from(crypto.getRandomValues(new Uint32Array(11)), (x) => String(Math.floor((x / 4294967296) * 10))).join(""), r = format("CASE", p + luhnDigit(p)); if (!this.refs.has(r)) { this.refs.add(r); return r; } } }
  private cal(t: { team: string }): BizCalendar { const m = this.teams.find((x) => x.id === t.team) ?? this.teams[0]!; return (this.hours.find((h) => h.id === m.hours) ?? this.hours[0]!).cal; }
  /** The kind of question the customer's own words speak of most clearly; none when two are equal. */
  kindOf(text: string): string { const n = this.kinds.map((k) => ({ k, n: ohHas(text, [k.name, ...k.words]) })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n); return n[0] && n[0].n > (n[1]?.n ?? 0) ? n[0].k.id : ""; }
  /** The time a customer is told before sending. */
  promiseFor(team: string, at: number, customer = "", country = ""): number { const m = this.terms(team, customer, country, at); return bizAdd(m.cal, at, m.answer); }
  /** A customer asks. Never refused for a plan: the month's limit only tells the owner. The same message twice joins once. */
  open(x: { customer: string; name: string; way: OhWay; text: string; lang: string; at: number; brand?: string; kind?: string; origin?: string; after?: string; country?: string }): OhRes {
    if (!x.text.trim()) return { ok: false, why: "empty" }; const origin = x.origin ?? `${x.customer}:${x.at}:${ohMark(x.text)}`, old = this.seen.has(origin) ? this.tickets.find((t) => t.messages[0]!.origin === origin) : undefined; if (old) return { ok: true, id: old.id };
    this.seen.add(origin); const text = this.clean(x.text.trim()), kind = this.kinds.some((k) => k.id === x.kind) ? x.kind! : this.kindOf(text), team = this.kinds.find((k) => k.id === kind)?.team ?? this.teams[0]!.id, id = this.id("q");
    const t: OhTicket = { id, ref: this.ref(), customer: x.customer, name: x.name, way: x.way, brand: x.brand ?? "main", lang: x.lang, text, kind, team, urgent: false, step: "waiting", helper: null, kept: false, passed: 0, messages: [{ from: "customer", who: x.customer, text, at: x.at, origin }], asked: x.at, answered: null, promise: 0, solved: null, paused: null, pausedFor: 0, stars: null, said: "", main: null, after: x.after ?? null, byAssistant: false, toldLead: false, review: null, asks: [], steps: [{ at: x.at, by: x.customer, what: "opened" }], ...(x.country ? { country: x.country } : {}) };
    this.tickets.push(t); this.run(t, "opened", x.at); t.promise = this.promiseFor(t.team, x.at, x.customer, x.country); this.guideStart(t, x.at); return { ok: true, id };
  }
  private isOpen(t: OhTicket): boolean { return t.step === "waiting" || t.step === "with_helper" || t.step === "for_customer"; }
  /** A time the customer chose (SUPPORT 14.5) that has not come yet: the ticket waits for it, not in the line. */
  later(t: OhTicket, at: number): boolean { return t.step === "waiting" && !!t.time?.who && at < t.time.at; }
  private talks(but = ""): SrTalk[] { return this.tickets.flatMap((t) => (t.time?.who && t.step === "waiting" && t.id !== but ? [{ who: t.time.who, at: t.time.at }] : [])); }
  /** Who can solve it and is here these days; those who speak the language, when anybody does. */
  private canTalk(t: OhTicket): string[] { const can = this.who(t).filter((p) => !p.off && !p.out), same = can.filter((p) => p.langs.some((x) => x.split("-")[0] === t.lang.split("-")[0])); return (same.length ? same : can).map((p) => p.id); }
  freeTimes(customer: string, id: string, at: number, busy: readonly SrBusy[] = []): number[] { const t = this.find(id); return t && t.customer === customer && t.step === "waiting" && !this.guided(t) ? srFreeTimes(this.of(t).cal, at, this.canTalk(t), this.talks(id), busy) : []; }
  /** The customer's own choice: the ticket waits for that minute, not in the line. busy: what else the helpers have, from LynkBooking. */
  chooseTime(customer: string, id: string, start: number, at: number, busy: readonly SrBusy[] = []): OhRes {
    const t = this.find(id); if (!t || t.customer !== customer) return { ok: false, why: "not_found" }; if (t.step !== "waiting") return { ok: false, why: "step" }; if (!this.freeTimes(customer, id, at, busy).includes(start)) return { ok: false, why: "time" };
    const talks = this.talks(id), n = (w: string): number => (this.person(w)!.online ? 0 : 1e6) + talks.filter((x) => x.who === w).length, who = this.canTalk(t).filter((w) => srFreeAt(w, start, talks, busy)).reduce((a, b) => (n(b) < n(a) ? b : a)), minutes = SUPPORT_RULES.routing.choose_time.minutes;
    t.time = { who, at: start, minutes }; t.promise = start + minutes; t.steps.push({ at, by: customer, what: "time_chosen" }); return { ok: true, id };
  }
  /** Back in the line at the old place; the promise counts from now. */
  giveBackTime(customer: string, id: string, at: number): OhRes {
    const t = this.find(id); if (!t || t.customer !== customer) return { ok: false, why: "not_found" }; if (!this.later(t, at)) return { ok: false, why: "step" };
    t.time = { who: "", at, minutes: this.of(t).answer }; t.promise = this.promiseFor(t.team, at, customer, t.country ?? ""); t.steps.push({ at, by: customer, what: "time_given_back" }); return { ok: true, id };
  }
  private load(id: string): number { return this.tickets.filter((t) => t.helper === id && (t.step === "with_helper" || t.step === "for_customer")).length; }
  private who(t: OhTicket, team = t.team): OhPerson[] { return this.people.filter((p) => this.may(p.id, "answer") && (t.kept ? this.may(p.id, "review") : p.teams.includes(team)) && p.id !== t.customer && !t.notFor?.includes(p.id) && (!p.brands || p.brands.includes(t.brand)) && (!p.knows || !t.kind || p.knows.includes(t.kind))); }
  /** The line of a team, first to be helped first: urgent, a promise about to be missed, then who asked first. */
  line(team: string, at: number): OhTicket[] {
    const key = (t: OhTicket, n: number) => ({ fast: t.urgent, risk: ["at_risk", "missed"].includes(this.clockOf(t, at, "answer").state) || this.wordNear(t, at), promise: t.word ? Math.min(t.word.until, t.answered === null ? t.promise : t.word.until) : t.promise, level: "help", asked: t.asked, n });
    return this.tickets.flatMap((t, n) => (t.step === "waiting" && t.team === team && !this.later(t, at) && !this.guided(t) ? [{ t, k: key(t, n) }] : [])).sort((a, b) => srOrder(a.k, b.k)).map((x) => x.t);
  }
  /** Gives waiting tickets to people who can solve them: the helper of the last three days, then the language, then the least busy. */
  assign(at: number): { ticket: string; helper: string }[] {
    this.guideWatch(at);
    const out: { ticket: string; helper: string }[] = [], load = new Map<string, number>(), theirs = new Map<string, OhTicket[]>(); for (const x of this.tickets) { if (x.helper && (x.step === "with_helper" || x.step === "for_customer")) load.set(x.helper, (load.get(x.helper) ?? 0) + 1); const l = theirs.get(x.customer); if (l) l.push(x); else theirs.set(x.customer, [x]); } const has = (id: string): number => load.get(id) ?? 0, best = this.best(at);
    for (const t of this.tickets) {                                          // a chosen time has come: its helper first, whatever else they have
      if (t.step !== "waiting" || !t.time?.who || at < t.time.at) continue; const p = this.person(t.time.who); if (!p || !this.who(t).includes(p) || !p.online || p.lost !== undefined) continue;
      this.give(t, p.id, at); best.gave(p.id); load.set(p.id, has(p.id) + 1); out.push({ ticket: t.id, helper: p.id });
    }
    for (const m of this.teams) for (const t of this.line(m.id, at)) {
      const free = this.who(t).filter((p) => p.online && p.lost === undefined && has(p.id) < (p.most ?? OH.max_open)), bad = new Set(theirs.get(t.customer)!.filter((x) => x.stars !== null && x.stars <= 2).map((x) => x.helper)), liked = free.filter((p) => !bad.has(p.id)); if (!free.length) continue;
      const before = theirs.get(t.customer)!.filter((x) => x.id !== t.id && x.helper && !bad.has(x.helper) && at - (x.solved ?? x.asked) <= OH.same_helper_minutes).map((x) => x.helper!).pop();
      const got = srChoose({ account: t.customer, desk: m.id, skill: m.id, right: null, country: "", region: null, lang: t.lang, ...(before ? { before } : {}) }, (liked.length ? liked : free).map((p) => ({ id: p.id, desk: m.id, langs: p.langs, load: has(p.id), last: p.last, wins_bp: best.wins(p.id, t.team, t.kind) })));
      if (got.helper) { this.give(t, got.helper, at); best.gave(got.helper); load.set(got.helper, has(got.helper) + 1); out.push({ ticket: t.id, helper: got.helper }); }
    }
    return out;
  }
  /** Who solves a kind of question alone most often, and who had how many tickets today, so the best one never gets everything. */
  private best(at: number): { wins: (id: string, team: string, kind: string) => number; gave: (id: string) => void } {
    const B = OH.best, day = Math.floor(this.local(at) / 1440), won = new Map<string, { n: number; first: number }>(), gave = new Map<string, number>(), more = (id: string): void => { gave.set(id, (gave.get(id) ?? 0) + 1); };
    for (const t of this.tickets) {
      for (const s of t.steps) if (s.what === "given" && s.to && Math.floor(this.local(s.at) / 1440) === day) more(s.to);
      if (t.solved === null || !t.helper || t.byAssistant || t.solved < at - B.days * 1440) continue; const k = `${t.helper}|${t.kind}`, w = won.get(k) ?? { n: 0, first: 0 }; w.n++; if (this.firstTime(t)) w.first++; won.set(k, w);
    }
    return { gave: more, wins: (id, team, kind) => { const w = won.get(`${id}|${kind}`); if (!w || w.n < B.min_solved) return 0; const on = this.people.filter((p) => p.online && p.lost === undefined && p.teams.includes(team)), all = on.reduce((n, p) => n + (gave.get(p.id) ?? 0), 0); return (gave.get(id) ?? 0) * on.length * 10_000 <= (all + on.length) * B.share_bp ? Math.floor((w.first * 10_000) / w.n) : 0; } };
  }
  /** Solved by the first person, never passed on, never opened again. */
  private firstTime(t: OhTicket): boolean { return t.passed === 0 && !t.steps.some((s) => s.what === "opened_again" || s.what === "back_in_line"); }
  private give(t: OhTicket, helper: string, at: number): void { t.helper = helper; this.stepTo(t, "with_helper"); if (t.guide?.why === "") t.guide.why = "joined"; if (t.time) t.time.who = ""; /* kept: from when the clock counts */ const p = this.person(helper); if (p) p.last = at; t.steps.push({ at, by: "desk", what: "given", to: helper }); }
  private free(t: OhTicket, at: number, why: string): void { this.resume(t, at); t.helper = null; this.stepTo(t, "waiting"); t.steps.push({ at, by: "desk", what: "back_in_line", why }); }
  private resume(t: OhTicket, at: number): void { if (t.paused !== null) { t.pausedFor += bizMinutes(this.of(t).cal, t.paused, at); t.paused = null; } }
  /** A free helper takes the first ticket of the line they can solve, never one they choose. */
  take(by: string, at: number): OhRes {
    const p = this.person(by); if (!p || !this.may(by, "answer")) return { ok: false, why: "rights" };
    for (const m of p.teams) for (const t of this.line(m, at)) if (this.who(t).includes(p) ) { this.give(t, by, at); return { ok: true, id: t.id }; } return { ok: false, why: "not_found" };
  }
  /** The ticket as this helper may see it: their teams and brands; nobody ever reads their own as staff. */
  sees(by: string, id: string): OhTicket | null { const t = this.find(id), p = this.person(by); if (!t || !p || t.customer === by || t.with?.some((w) => w.who === by && w.yes) || t.notFor?.includes(by) || !(this.may(by, "answer") || this.may(by, "review")) || (p.brands && !p.brands.includes(t.brand))) return null; return this.may(by, "review") || p.teams.includes(t.team) || t.helper === by || t.asks.some((a) => p.teams.includes(a.team) || a.person === by) ? t : null; }
  /** An answer. `read`: how many messages the writer had seen; one answered since is held until they read it. */
  say(by: string, id: string, text: string, at: number, read: number, origin = `${by}:${id}:${at}:${ohMark(text)}`, /** The language it is written in, when it is not the customer's; they read it in theirs. */ lang = ""): OhRes {
    const t = this.sees(by, id); if (!t) return { ok: false, why: this.find(id)?.customer === by ? "own_ticket" : "not_found" }; if (this.seen.has(origin)) return { ok: true, id }; if (!text.trim()) return { ok: false, why: "empty" }; if (t.helper !== by) return { ok: false, why: "not_yours" }; if (!this.isOpen(t)) return { ok: false, why: "step" };
    if (t.messages.slice(read).some((m) => m.from === "customer" || (m.from === "helper" && m.who !== by))) return { ok: false, why: "answered_since" };
    this.seen.add(origin); t.messages.push({ from: "helper", who: by, text: this.clean(text.trim()), at, origin, ...(lang && lang.split("-")[0] !== t.lang.split("-")[0] ? { lang } : {}) }); if (t.answered === null) t.answered = at; delete t.word; if (t.mail) delete t.mail.back; delete t.due; if (t.step === "with_helper") this.againAt(t, "every", at); this.tellNews(t, by); return { ok: true, id };
  }
  /** A file from the customer or the ticket's helper. Its size and kind were judged on the device; the cloud's check decides (ts/src/attachments.ts). */
  attach(by: string, id: string, file: { id: string; name: string; size: number }, at: number): OhRes {
    const t = this.find(id), mine = this.theirs(t, by); if (!t || (!mine && !this.sees(by, id))) return { ok: false, why: "not_found" }; if (t.messages.some((m) => m.file?.id === file.id)) return { ok: true, id: file.id };
    if (!mine && t.helper !== by) return { ok: false, why: "not_yours" }; if (!this.isOpen(t)) return { ok: false, why: "step" }; if (mine && !this.maySend(by)) return { ok: false, why: "no_files" }; if (!file.name.trim() || file.size <= 0) return { ok: false, why: "empty" };
    if (mine && this.guided(t)) this.guideEnd(t, "wrote", at);
    if (mine && t.step === "for_customer") { this.resume(t, at); this.stepTo(t, "with_helper"); }
    t.messages.push({ from: mine ? "customer" : "helper", who: by, text: "", at, origin: `file:${file.id}`, file: { id: file.id, name: this.clean(file.name.trim()), size: file.size, state: "checking" } }); return { ok: true, id: file.id };
  }
  /** What the check, or a lead who looked at a held file, said. A helper's file is an answer only once the customer can see it. */
  checked(id: string, file: string, state: Exclude<OhFile["state"], "checking">, at: number): OhRes {
    const t = this.find(id), m = t?.messages.find((x) => x.file?.id === file); if (!t || !m?.file) return { ok: false, why: "not_found" }; if (m.file.state !== "checking" && m.file.state !== "held") return { ok: false, why: "step" };
    m.file.state = state; if (ohSeen(m.file) && m.from === "helper" && t.answered === null) t.answered = at; return { ok: true, id: file };
  }
  /** Only the team reads a note. */
  /** The colleagues who may see this ticket and can be named in a note on it. */
  canName(by: string, id: string): string[] { return this.sees(by, id) ? this.people.filter((p) => p.id !== by && !p.off && this.sees(p.id, id)).map((p) => p.id) : []; }
  /** Tickets this person was named on and has not opened since. */
  namedOn(by: string): string[] { return this.tickets.filter((t) => t.named?.includes(by) && this.sees(by, t.id)).map((t) => t.id); }
  readNamed(by: string, id: string): OhRes { const t = this.find(id); if (!t?.named?.includes(by)) return { ok: false, why: "not_found" }; t.named = t.named.filter((x) => x !== by); return { ok: true, id }; }
  /** Words somebody should not have written are taken out of a message for good, by its helper or a lead. */
  hide(by: string, id: string, n: number, words: string, at: number): OhRes {
    const t = this.sees(by, id), w = words.trim(), m = t && Number.isInteger(n) ? t.messages[n] : undefined; if (!t || !m) return { ok: false, why: "not_found" }; if (t.helper !== by && !this.may(by, "review")) return { ok: false, why: "not_yours" }; if (!w) return { ok: false, why: "empty" }; if (!m.text.includes(w)) return { ok: false, why: "not_found" };
    m.text = m.text.replaceAll(w, "•••"); t.text = t.text.replaceAll(w, "•••"); t.steps.push({ at, by, what: "words_hidden" }); return { ok: true, id };
  }
  /** Only the team reads a note; a colleague named in it is told. */
  private messageOf(by: string, id: string, n: number): OhMessage | undefined { const t = this.sees(by, id); return t && Number.isInteger(n) && n >= 0 ? t.messages[n] : undefined; }
  /** Only one's own note; it says that it was changed. */
  editNote(by: string, id: string, n: number, text: string, at: number): OhRes { const m = this.messageOf(by, id, n); if (!m || m.from !== "note") return { ok: false, why: "not_found" }; if (m.who !== by) return { ok: false, why: "not_yours" }; if (!text.trim()) return { ok: false, why: "empty" }; const w = this.clean(text.trim()); if (w !== m.text) { m.text = w; m.edited = at; } return { ok: true, id }; }
  /** Only the team sees a pin. */
  pin(by: string, id: string, n: number, on: boolean, _at: number): OhRes { const m = this.messageOf(by, id, n), most = OH.touches.pins_max; if (!m) return { ok: false, why: "not_found" }; if (on && !m.pin && this.find(id)!.messages.filter((x) => x.pin).length >= most) return { ok: false, why: "limit", limit: most }; if (on) m.pin = true; else delete m.pin; return { ok: true, id }; }
  /** Solved tickets like this one, best first: only those this person may see without saying why. */
  like(by: string, id: string, at: number): string[] {
    const t = this.sees(by, id); if (!t) return []; const H = OH.touches, base = t.lang.split("-")[0], ws = [...new Set(ohPlain(t.text).trim().split(" ").filter((w) => [...w].length >= H.word_least))];
    return this.tickets.filter((x) => x !== t && x.step === "solved" && x.kind === t.kind && x.lang.split("-")[0] === base && this.sees(by, x.id) && !this.needsWhy(by, x.id, at)).map((x) => ({ x, n: ohHas(x.text, ws) })).filter((y) => y.n > 0).sort((a, b) => b.n - a.n || (b.x.solved ?? 0) - (a.x.solved ?? 0) || (a.x.id < b.x.id ? -1 : 1)).slice(0, H.like_max).map((y) => y.x.id);
  }
  /** Who wrote the email a colleague sent on; null when it was not sent on, or somebody answered already (core/mail_in.py sent_on). */
  sentOn(by: string, id: string): { name: string; address: string } | null {
    const t = this.sees(by, id); if (!t?.mail || t.answered !== null || !this.isOpen(t)) return null;
    for (const x of (t.messages.find((m) => m.from === "customer" && m.text)?.text ?? "").split("\n")) {
      const w = /^[>\s*]*[^\s:：][^:：]{0,24}[:：]\**\s*(\S.*)$/.exec(x)?.[1]?.trim(); if (!w?.includes("@")) continue; const i = w.lastIndexOf("<"), last = i >= 0 ? w : w.split(/\s+/).at(-1)!, a = (last.endsWith(">") && last.includes("<") ? last.slice(last.lastIndexOf("<") + 1, -1) : last).trim().toLowerCase();
      if (a.length <= 254 && /^[^\s@<>,;:"()[\]\\]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(a)) return { name: i > 0 ? [...w.slice(0, i).replaceAll('"', " ").trim().replace(/\s+/g, " ")].slice(0, 80).join("") : "", address: a };
    }
    return null;
  }
  /** An email a colleague sent on: the ticket becomes the one of the person who wrote it. Only before the first answer. */
  forWriter(by: string, id: string, customer: string, name: string, at: number): OhRes {
    const t = this.sees(by, id); if (!t?.mail || !customer) return { ok: false, why: "not_found" }; if (!this.isOpen(t) || t.answered !== null || t.customer === customer) return { ok: false, why: "step" };
    const old = t.customer; t.customer = customer; t.name = [...name.trim().replace(/\s+/g, " ")].slice(0, 80).join(""); t.mail = { sure: false }; for (const m of t.messages) if (m.from === "customer" && m.who === old) m.who = customer; this.did(by, "ticket_for_writer", id, at); return { ok: true, id };
  }
  /** This ticket is answered by email. Only the cloud says it. */
  mailMark(id: string, sure: boolean): OhRes { const t = this.find(id); if (!t) return { ok: false, why: "not_found" }; t.mail ??= { sure }; return { ok: true, id }; }
  /** The delivery partner says that the last email of this ticket did not arrive. Only the cloud says it. */
  mailBack(id: string, at: number): OhRes { const t = this.find(id); if (!t?.mail) return { ok: false, why: "not_found" }; t.mail.back = at; return { ok: true, id }; }
  setLink(by: string, id: string, name: string, url: string, at: number): OhRes {
    const G = OH.links, u = url.trim(), n = name.trim().replace(/\s+/g, " "); if (this.may(by, "set_up")) { if (!u) return { ok: false, why: "empty" }; if ([...u].length > G.url_max || !OH_LINK.test(u) || /[{}]/.test(u.split(G.number).join(""))) return { ok: false, why: "link" }; if ([...n].length > G.name_max) return { ok: false, why: "limit", limit: G.name_max }; }
    return this.named(this.links, "l", by, id, n || null, G.max, "link", at, { url: u }, (x) => [x]);
  }
  /** A page of the business's own website, with words people may look for. */
  setPage(by: string, id: string, name: string, url: string, about: string, at: number): OhRes {
    const G = OH.pages, u = url.trim(), n = name.trim().replace(/\s+/g, " "), a = about.trim().replace(/\s+/g, " "); if (this.may(by, "set_up")) { if (!u) return { ok: false, why: "empty" }; if ([...u].length > G.url_max || !OH_LINK.test(u) || /[{}]/.test(u)) return { ok: false, why: "link" }; if ([...n].length > G.name_max) return { ok: false, why: "limit", limit: G.name_max }; if ([...a].length > G.about_max) return { ok: false, why: "limit", limit: G.about_max }; }
    return this.named(this.pages, "w", by, id, n || null, G.max, "page", at, { url: u, about: a }, (x) => [x]);
  }
  removePage(by: string, id: string, at: number): OhRes { if (!this.may(by, "set_up")) return { ok: false, why: "rights" }; const x = this.pages.find((y) => y.id === id); return x ? this.drop(this.pages, x, by, "page_removed", at) : { ok: false, why: "not_found" }; }
  /** Pages the search finds, the best first. */
  pagesFor(text: string): OhPage[] { const w = [...new Set(ohPlain(text).trim().split(" ").filter((x) => x.length > 2))]; return this.pages.map((p, i) => ({ p, i, n: ohHas(p.name, w) * 3 + ohHas(p.about, w) })).filter((x) => x.n > 0).sort((x, y) => y.n - x.n || x.i - y.i).slice(0, OH.pages.found).map((x) => x.p); }
  /** Where a long ticket stands, in a few words for the team. No words take it away. */
  setShort(by: string, id: string, text: string, at: number): OhRes { const t = this.sees(by, id), x = this.clean(text.trim()); if (!t) return { ok: false, why: "not_found" }; if ([...x].length > OH.short.max) return { ok: false, why: "limit", limit: OH.short.max }; if (!x && !t.short) return { ok: false, why: "empty" }; if (x) t.short = { text: x, by, at }; else delete t.short; return { ok: true, id }; }
  removeLink(by: string, id: string, at: number): OhRes { if (!this.may(by, "set_up")) return { ok: false, why: "rights" }; const x = this.links.find((y) => y.id === id); return x ? this.drop(this.links, x, by, "link_removed", at) : { ok: false, why: "not_found" }; }
  linksFor(by: string, id: string): { name: string; url: string }[] { const t = this.sees(by, id); return t ? this.links.map((x) => ({ name: x.name, url: x.url.split(OH.links.number).join(t.ref) })) : []; }
  note(by: string, id: string, text: string, at: number, names: readonly string[] = []): OhRes { const t = this.sees(by, id); if (!t) return { ok: false, why: "not_found" }; if (!text.trim()) return { ok: false, why: "empty" }; const to = [...new Set(names)]; if (to.length > OH.named.max) return { ok: false, why: "limit", limit: OH.named.max }; if (to.length) { const can = this.canName(by, id); if (to.some((x) => !can.includes(x))) return { ok: false, why: "not_found" }; t.named = [...(t.named ?? []), ...to.filter((x) => !t.named?.includes(x))]; } t.messages.push({ from: "note", who: by, text: this.clean(text.trim()), at, origin: `${by}:${at}:note` }); this.tellNews(t, by); return { ok: true, id }; }
  // ---- after the first answer, following, several steps with one press
  /** How soon a customer who writes again hears something, and how often while a helper works on it; 0 for none. */
  setAgain(by: string, team: string, next: number, every: number, at: number): OhRes {
    const t = this.teams.find((x) => x.id === team), good = (v: number): boolean => Number.isInteger(v) && v >= 0 && v <= OH.again.most; if (!t) return { ok: false, why: "not_found" }; if (!this.may(by, "set_up")) return { ok: false, why: "rights" }; if (!good(next) || !good(every)) return { ok: false, why: "hours" };
    for (const x of spHas(this.tier, "answer_times_by_team") ? [t] : this.teams) { delete x.next; delete x.every; if (next) x.next = next; if (every) x.every = every; } this.did(by, "times_changed", team, at); return { ok: true, id: team };
  }
  private againAt(t: OhTicket, what: "next" | "every", at: number): void { const n = (this.teams.find((x) => x.id === t.team) ?? this.teams[0]!)[what]; if (n && !t.due) t.due = { at: bizAdd(this.of(t).cal, at, n), why: what }; }
  /** Nothing but words the business knows as a thank you. */
  onlyThanks(text: string): boolean {
    if (/[?\u061f\uff1f]/.test(text)) return false; let x = ohPlain(text), hit = false;
    for (const w of this.basics.thanks.map(ohPlain).sort((a, b) => [...b].length - [...a].length)) while (w.trim() && x.includes(w)) { x = x.replace(w, " "); hit = true; } return hit && !x.trim();
  }
  follow(by: string, id: string, on: boolean, _at: number): OhRes {
    const t = this.sees(by, id); if (!t) return { ok: false, why: "not_found" }; const have = (t.follow ?? []).filter((x) => x !== by); if (on && !t.follow?.includes(by) && this.followed(by).length >= OH.follow.max) return { ok: false, why: "limit", limit: OH.follow.max };
    if (on) have.push(by); delete t.follow; if (have.length) t.follow = have; if (!on) this.seenNews(t, by); return { ok: true, id };
  }
  followed(by: string): string[] { return this.tickets.filter((t) => t.follow?.includes(by) && this.sees(by, t.id)).map((t) => t.id); }
  news(by: string): string[] { return this.tickets.filter((t) => t.news?.includes(by) && this.sees(by, t.id)).map((t) => t.id); }
  readNews(by: string, id: string): OhRes { const t = this.find(id); if (!t?.news?.includes(by)) return { ok: false, why: "not_found" }; this.seenNews(t, by); return { ok: true, id }; }
  private seenNews(t: OhTicket, who: string): void { const left = (t.news ?? []).filter((x) => x !== who); delete t.news; if (left.length) t.news = left; }
  private tellNews(t: OhTicket, who: string): void { const add = (t.follow ?? []).filter((x) => x !== who && !t.news?.includes(x)); if (add.length) t.news = [...(t.news ?? []), ...add]; }
  private unfollow(who: string): void { for (const t of this.tickets) { this.seenNews(t, who); const left = (t.follow ?? []).filter((x) => x !== who); delete t.follow; if (left.length) t.follow = left; } }
  /** Several steps under one name; each kind of step once, and passing on or waiting comes last. */
  setQuick(by: string, id: string, x: { name: string; does: readonly { then: string; value: string }[] }, at: number): OhRes {
    const Q = OH.quicks, order = Q.then as readonly string[], name = x.name.trim().replace(/\s+/g, " "), does = x.does.map((d) => ({ then: d.then, value: d.value.trim() })), kinds = does.map((d) => d.then);
    if (this.may(by, "set_up")) {
      if (!does.length) return { ok: false, why: "empty" }; if (kinds.some((k) => !order.includes(k)) || new Set(kinds).size < kinds.length || (kinds.includes("wait") && kinds.includes("pass"))) return { ok: false, why: "step" }; if ([...name].length > Q.name_max) return { ok: false, why: "limit", limit: Q.name_max };
      const rows: Readonly<Record<string, readonly { id: string }[]>> = { label: this.labels, kind: this.kinds, mark: this.marks, pass: this.teams };
      for (const d of does) { if (rows[d.then] && !rows[d.then]!.some((y) => y.id === d.value)) return { ok: false, why: "not_found" }; if (d.then === "note" && !d.value) return { ok: false, why: "empty" }; if (d.then === "note" && [...d.value].length > Q.note_max) return { ok: false, why: "limit", limit: Q.note_max }; }
    }
    does.sort((a, b) => order.indexOf(a.then) - order.indexOf(b.then)); return this.named(this.quicks, "q", by, id, name || null, Q.max, "quick", at, { does: does as OhQuick["does"] }, (n) => [n]);
  }
  removeQuick(by: string, id: string, at: number): OhRes { if (!this.may(by, "set_up")) return { ok: false, why: "rights" }; const x = this.quicks.find((y) => y.id === id); return x ? this.drop(this.quicks, x, by, "quick_removed", at) : { ok: false, why: "not_found" }; }
  /** Every step by its own rule; what could not be done says so. */
  doQuick(by: string, id: string, quick: string, at: number): OhRes & { done?: OhQuickThen[]; left?: { id: OhQuickThen; why: OhWhy }[] } {
    const t = this.hand(by, id); if (typeof t === "string") return { ok: false, why: t }; const q = this.quicks.find((x) => x.id === quick); if (!q) return { ok: false, why: "not_found" }; const done: OhQuickThen[] = [], left: { id: OhQuickThen; why: OhWhy }[] = [];
    for (const { then: k, value: v } of q.does) { const r = k === "label" ? this.label(by, id, v, true, at) : k === "urgent" ? this.setUrgent(by, id, true, at) : k === "kind" ? this.change(by, id, { kind: v }, at) : k === "mark" ? this.mark(by, id, v, at) : k === "note" ? this.note(by, id, v, at) : k === "wait" ? this.waitFor(by, id, at) : this.pass(by, id, v, q.name, at); if (r.ok) done.push(k); else left.push({ id: k, why: r.why! }); }
    return { ok: done.length > 0, done, left, ...(done.length ? {} : { why: left[0]!.why }) };
  }
  waitFor(by: string, id: string, at: number): OhRes { const t = this.sees(by, id); if (!t) return { ok: false, why: "not_found" }; if (t.helper !== by) return { ok: false, why: "not_yours" }; if (t.step !== "with_helper" || t.answered === null) return { ok: false, why: "step" }; this.stepTo(t, "for_customer"); t.paused = at; delete t.due; t.steps.push({ at, by, what: "for_customer" }); return { ok: true, id }; }
  /** The customer writes again: it goes on with the same helper; a solved ticket opens again within fourteen days, later a new one is tied to it. */
  // ---- somebody the customer lets in ---------------------------------------------------------------------------------------------
  private theirs(t: OhTicket | undefined, who: string): boolean { return !!t && (t.customer === who || !!t.with?.some((w) => w.who === who && w.yes)); }
  /** The customer asks somebody with an account to look with them; who: "" when nobody has that username, which is never said. Nothing is seen before that person says yes. */
  askIn(customer: string, id: string, name: string, who: string, at: number): OhRes {
    const t = this.find(id), as = name.trim().replace(/^@+/, "").toLowerCase(); if (!t || t.customer !== customer || t.merged) return { ok: false, why: "not_found" }; if (this.strict.look_reason) return { ok: false, why: "strict" }; if (t.step === "closed") return { ok: false, why: "step" }; if (!as || who === customer) return { ok: false, why: "empty" };
    const have = (t.with ??= []), w = have.find((x) => x.as === as); if (w && !w.left) return { ok: true, id }; if (have.filter((x) => !x.left).length >= OH.with_you.max) return { ok: false, why: "limit", limit: OH.with_you.max };
    if (w) delete w.left; else have.push({ as, who, name: "", yes: false }); t.steps.push({ at, by: customer, what: "asked_in" }); return { ok: true, id };
  }
  /** That person says yes, and is seen by name from then on; a no leaves nothing behind. */
  comeIn(who: string, id: string, ok: boolean, name: string, at: number): OhRes {
    const t = this.find(id), w = t?.with?.find((x) => who && x.who === who && !x.yes && !x.left); if (!t || !w) return { ok: false, why: "not_found" }; if (!ok) { this.gone(t, w); return { ok: true, id }; }
    if (!name.trim()) return { ok: false, why: "empty" }; w.yes = true; w.name = name.trim(); t.steps.push({ at, by: who, what: "came_in" }); return { ok: true, id };
  }
  private gone(t: OhTicket, w: OhWith): void { if (t.messages.some((m) => m.from === "customer" && m.who === w.who)) { w.yes = false; w.left = true; } else t.with = t.with!.filter((x) => x !== w); }
  /** The customer ends it for anybody, and everybody for themself: at once. */
  leave(by: string, id: string, as: string, at: number): OhRes { const t = this.find(id), w = t?.with?.find((x) => x.as === as && !x.left); if (!t || !w || (by !== t.customer && by !== w.who)) return { ok: false, why: "not_found" }; this.gone(t, w); t.steps.push({ at, by, what: "left" }); return { ok: true, id }; }
  /** Tickets somebody asks this person to look at with them. */
  askedIn(who: string): string[] { return this.tickets.filter((t) => t.with?.some((w) => who && w.who === who && !w.yes && !w.left)).map((t) => t.id); }
  write(customer: string, id: string, text: string, at: number, origin = `${customer}:${id}:${at}:${ohMark(text)}`): OhRes {
    const t = this.find(id); if (!t || !this.theirs(t, customer)) return { ok: false, why: "not_found" }; if (t.merged) return this.write(customer, t.merged, text, at, origin); if (this.seen.has(origin)) return { ok: true, id }; if (!text.trim()) return { ok: false, why: "empty" };
    if (this.shut(t, at) && t.customer !== customer) return { ok: false, why: "step" };
    if (this.shut(t, at)) return this.open({ customer, name: t.name, way: t.way, text, lang: t.lang, at, brand: t.brand, kind: t.kind, origin, after: t.id });
    this.seen.add(origin); t.messages.push({ from: "customer", who: customer, text: this.clean(text.trim()), at, origin }); if (t.step === "solved" && this.onlyThanks(text)) { t.steps.push({ at, by: customer, what: "thanked" }); this.tellNews(t, customer); return { ok: true, id }; } delete t.aside; delete t.quiet; if (this.guided(t)) this.guideEnd(t, "wrote", at);
    if (t.step === "for_customer") { this.resume(t, at); this.stepTo(t, "with_helper"); if (t.helper && this.person(t.helper)?.out) this.free(t, at, "helper_away"); }
    if (t.step === "solved") { t.pausedFor += bizMinutes(this.of(t).cal, t.solved!, at); t.solved = null; t.byAssistant = false; if (!this.teams.some((m) => m.id === t.team)) t.team = this.teams[0]!.id; t.steps.push({ at, by: customer, what: "opened_again" }); const h = t.helper ? this.person(t.helper) : undefined; if (h?.online) this.stepTo(t, "with_helper"); else { t.helper = null; this.stepTo(t, "waiting"); } }
    if (t.answered !== null) this.againAt(t, "next", at); this.tellNews(t, customer); this.run(t, "written", at); return { ok: true, id };
  }
  private ends(t: OhTicket): boolean { return this.isOpen(t) && t.answered !== null && t.asks.every((a) => a.answer) && !this.lacks(t); }
  solve(by: string, id: string, at: number): OhRes {
    const t = this.sees(by, id); if (!t) return { ok: false, why: "not_found" }; if (t.helper !== by) return { ok: false, why: "not_yours" }; if (!this.isOpen(t) || t.answered === null || t.asks.some((a) => !a.answer)) return { ok: false, why: "step" }; const f = this.lacks(t); if (f) return { ok: false, why: "field", by: f.name };
    this.end(t, by, at); return { ok: true, id };
  }
  private end(t: OhTicket, by: string, at: number): void { this.resume(t, at); this.tellNews(t, by); delete t.due; this.stepTo(t, "solved"); t.solved = at; delete t.word; delete t.aside; t.keep = spLimit(this.tier, "history_months"); t.opens = this.basics.open_days * 1440; delete t.goes; this.known.splice(0, Infinity, ...this.known.filter((k) => k.main !== t.id)); t.steps.push({ at, by, what: "solved" }); this.run(t, "solved", at); }
  /** Solved by the business's assistant, only when the customer says it is; anything else goes to a person. */
  assistantSolved(customer: string, id: string, answer: string, at: number): OhRes { const t = this.find(id); if (!t || t.customer !== customer) return { ok: false, why: "not_found" }; if (this.strict.no_assistant) return { ok: false, why: "strict" }; if (t.step !== "waiting") return { ok: false, why: "step" }; t.messages.push({ from: "assistant", who: "assistant", text: answer, at, origin: `assistant:${id}` }); t.byAssistant = true; this.end(t, "assistant", at); return { ok: true, id }; }
  /** To the team that solves it, once, with a reason and everything already written. The next time the lead keeps it to the end. */
  pass(by: string, id: string, team: string, why: string, at: number): OhRes & { lead?: boolean } {
    const t = this.sees(by, id); if (!t) return { ok: false, why: "not_found" }; if (t.helper !== by) return { ok: false, why: "not_yours" }; if (!why.trim()) return { ok: false, why: "no_reason" }; if (!this.isOpen(t) || t.kept) return { ok: false, why: "step" };
    const lead = t.passed >= OH.passes; if (!lead && (!this.teams.some((m) => m.id === team) || team === t.team)) return { ok: false, why: "not_found" };
    let was = ""; this.resume(t, at); t.passed++; t.helper = null; this.stepTo(t, "waiting"); if (lead) t.kept = true; else { t.team = team; if (t.kind && !this.kinds.some((k) => k.id === t.kind && k.team === team)) { was = t.kind; t.kind = ""; } t.promise = Math.min(t.promise, this.promiseFor(team, at, t.customer, t.country)); }
    t.steps.push({ at, by, what: lead ? "to_lead" : "passed", to: lead ? "" : team, why: why.trim(), ...(was ? { was } : {}) }); this.run(t, "passed", at); this.tellNews(t, by); return { ok: true, id, lead };
  }
  /** One thing asked of another team while the helper keeps the ticket and the customer. */
  ask(by: string, id: string, team: string, text: string, at: number): OhRes { const t = this.sees(by, id); if (!t) return { ok: false, why: "not_found" }; if (!spHas(this.tier, "side_tasks")) return { ok: false, why: "plan" }; if (t.helper !== by) return { ok: false, why: "not_yours" }; if (!text.trim()) return { ok: false, why: "empty" }; if (!this.teams.some((m) => m.id === team) || team === t.team) return { ok: false, why: "not_found" }; const a = this.id("s"); t.asks.push({ id: a, team, by, text: this.clean(text.trim()), answer: "" }); t.steps.push({ at, by, what: "asked_team", to: team }); return { ok: true, id: a }; }
  /** Who may be asked for advice: first those who know this kind of question, then those of the team it belongs to, then the rest. */
  experts(by: string, id: string): string[] {
    const t = this.sees(by, id); if (!t) return []; const home = this.kinds.find((k) => k.id === t.kind)?.team ?? t.team, key = (p: OhPerson): number => (t.kind && p.knows?.includes(t.kind) ? 0 : 4) + (p.teams.includes(home) ? 0 : 2) + (p.online ? 0 : 1);
    return this.people.filter((p) => p.id !== by && p.id !== t.customer && !t.notFor?.includes(p.id) && this.rightsOf(p.id).length > 0 && (!p.brands || p.brands.includes(t.brand))).sort((a, b) => key(a) - key(b)).map((p) => p.id).concat(spHas(this.tier, "outside_experts") ? this.partners.filter((p) => p.id !== t.customer).map((p) => p.id) : []);
  }
  /** One thing asked of one colleague who knows it, or of a partner outside the business; the helper keeps the ticket and the customer. show: the partner may read the conversation. */
  askExpert(by: string, id: string, person: string, text: string, at: number, show = false): OhRes {
    const t = this.sees(by, id); if (!t) return { ok: false, why: "not_found" }; if (!spHas(this.tier, "ask_an_expert")) return { ok: false, why: "plan" }; if (t.helper !== by) return { ok: false, why: "not_yours" }; if (!text.trim()) return { ok: false, why: "empty" }; if (!this.experts(by, id).includes(person)) return { ok: false, why: "not_found" };
    const a = this.id("s"); t.asks.push({ id: a, team: "", person, by, text: this.clean(text.trim()), answer: "", ...(this.partners.some((p) => p.id === person) ? { outside: true, show } : {}) }); t.steps.push({ at, by, what: "asked_person", to: person }); return { ok: true, id: a };
  }
  /** Partners outside the business (Max): no person of the desk, so nothing of it opens for them but what they are asked. */
  readonly partners: OhPartner[] = [];
  addPartner(by: string, x: OhPartner, at: number): OhRes {
    if (!this.may(by, "people")) return { ok: false, why: "rights" }; if (!spHas(this.tier, "outside_experts")) return { ok: false, why: "plan" }; if (!x.name.trim() || !x.firm.trim()) return { ok: false, why: "empty" }; if (this.person(x.id) || this.partners.some((p) => p.id === x.id)) return { ok: false, why: "same" };
    const max = SUPPORT_PLANS.desk.outside.max; if (this.partners.length >= max) return { ok: false, why: "limit", limit: max }; this.partners.push({ id: x.id, name: x.name.trim(), firm: x.firm.trim() }); this.did(by, "partner_added", x.id, at); return { ok: true, id: x.id };
  }
  /** What they were asked and did not answer goes to the ticket's own team. */
  removePartner(by: string, id: string, at: number): OhRes {
    const p = this.partners.find((x) => x.id === id); if (!this.may(by, "people")) return { ok: false, why: "rights" }; if (!p) return { ok: false, why: "not_found" };
    for (const t of this.tickets) for (const a of t.asks) if (a.person === id && a.outside && !a.answer) { a.team = t.team; delete a.person; delete a.outside; delete a.show; }
    this.left.set(id, `${p.name} · ${p.firm}`); this.partners.splice(this.partners.indexOf(p), 1); this.did(by, "partner_removed", id, at); return { ok: true, id };
  }
  private outside(who: string): { t: OhTicket; a: OhTicket["asks"][number] }[] { return spHas(this.tier, "outside_experts") && this.partners.some((p) => p.id === who) ? this.tickets.filter((t) => this.isOpen(t)).flatMap((t) => t.asks.filter((a) => a.outside && a.person === who && !a.answer).map((a) => ({ t, a }))) : []; }
  /** All a partner ever sees: what they are asked now, never whose question it is. */
  forPartner(who: string): OhOutside[] {
    return this.outside(who).map(({ t, a }) => {
      const names = [...new Set([t.name, ...t.name.split(/\s+/)])].filter((n) => [...n].length > 1).sort((x, y) => [...y].length - [...x].length || (x < y ? -1 : 1)), cover = (x: string): string => ohHide(names.reduce((s, n) => s.replaceAll(n, "•••"), x));
      return { ask: a.id, number: t.ref, kind: this.kinds.find((k) => k.id === t.kind)?.name ?? "", lang: t.lang, text: cover(a.text), words: a.show ? t.messages.filter((m) => ["customer", "helper", "assistant"].includes(m.from) && !m.file).map((m) => ({ from: m.from === "customer" ? "customer" as const : "business" as const, text: cover(m.text) })) : [] };
    });
  }
  answerOutside(who: string, ask: string, text: string, at: number): OhRes { const got = this.outside(who).find((x) => x.a.id === ask); if (!got) return { ok: false, why: "not_found" }; if (!text.trim()) return { ok: false, why: "empty" }; got.a.answer = this.clean(text.trim()); got.t.steps.push({ at, by: who, what: "team_answered", to: who }); return { ok: true, id: ask }; }
  /** A yes is asked of one colleague before something is done. The ticket is not solved while it is open, and nobody says yes to their own question. */
  askYes(by: string, id: string, person: string, text: string, at: number): OhRes {
    const t = this.sees(by, id); if (!t) return { ok: false, why: "not_found" }; if (!spHas(this.tier, "side_tasks")) return { ok: false, why: "plan" }; if (t.helper !== by) return { ok: false, why: "not_yours" }; if (!this.isOpen(t)) return { ok: false, why: "step" }; if (!text.trim()) return { ok: false, why: "empty" }; if (!this.person(person) || !this.experts(by, id).includes(person)) return { ok: false, why: "not_found" };
    const a = this.id("s"); t.asks.push({ id: a, team: "", person, by, text: this.clean(text.trim()), answer: "", yes: true }); t.steps.push({ at, by, what: "asked_yes", to: person }); return { ok: true, id: a };
  }
  /** Yes, or no with the reason; by the one asked, or by whoever leads. */
  sayYes(by: string, id: string, ask: string, ok: boolean, text: string, at: number): OhRes {
    const t = this.find(id), a = t?.asks.find((x) => x.id === ask && x.yes), p = this.person(by); if (!t || !a || !p || t.customer === by || t.notFor?.includes(by)) return { ok: false, why: "not_found" }; if (a.by === by) return { ok: false, why: "own_ticket" }; if (!p.teams.includes(a.team) && a.person !== by && !this.may(by, "review")) return { ok: false, why: "rights" };
    if (a.answer || !this.isOpen(t)) return { ok: false, why: "step" }; if (!ok && !text.trim()) return { ok: false, why: "no_reason" }; a.said = ok; a.answer = this.clean(text.trim()) || "-"; t.steps.push({ at, by, what: ok ? "said_yes" : "said_no", to: a.person ?? a.team }); return { ok: true, id: ask };
  }
  /** What was asked and has no answer yet is taken back by the one who asked or has the ticket now. */
  dropAsk(by: string, id: string, ask: string, at: number): OhRes { const t = this.sees(by, id), a = t?.asks.find((x) => x.id === ask); if (!t || !a) return { ok: false, why: "not_found" }; if (a.by !== by && t.helper !== by) return { ok: false, why: "not_yours" }; if (a.answer) return { ok: false, why: "step" }; t.asks = t.asks.filter((x) => x !== a); t.steps.push({ at, by, what: "ask_dropped", to: a.person ?? a.team }); return { ok: true, id: ask }; }
  answerAsk(by: string, ticket: string, ask: string, text: string, at: number): OhRes { const t = this.find(ticket), a = t?.asks.find((x) => x.id === ask && !x.yes), p = this.person(by); if (!t || !a || !p || t.customer === by || t.notFor?.includes(by)) return { ok: false, why: "not_found" }; if (!p.teams.includes(a.team) && a.person !== by && !this.may(by, "review")) return { ok: false, why: "rights" }; if (!text.trim()) return { ok: false, why: "empty" }; if (a.answer) return { ok: false, why: "step" }; a.answer = this.clean(text.trim()); t.steps.push({ at, by, what: "team_answered", to: a.person ?? a.team }); return { ok: true, id: ask }; }
  /** One problem behind many tickets: they are tied to the main one by a person, and one answer reaches each customer once. */
  // ---- what a helper does by hand with a ticket, and with several at once ---------------------------------------------------
  /** An open ticket this person has, or any they see when they lead. */
  private hand(by: string, id: string): OhTicket | OhWhy { const t = this.sees(by, id); return !t ? "not_found" : t.helper !== by && !this.may(by, "review") ? "not_yours" : !this.isOpen(t) ? "step" : t; }
  setUrgent(by: string, id: string, on: boolean, at: number): OhRes { const t = this.hand(by, id); if (typeof t === "string") return { ok: false, why: t }; if (t.urgent !== on) { t.urgent = on; t.steps.push({ at, by, what: on ? "urgent" : "not_urgent" }); } return { ok: true, id }; }
  /** Its kind, its language or its brand, when it came in as the wrong one. Whoever does not work for the new brand gives it back to the line. */
  change(by: string, id: string, x: { kind?: string; lang?: string; brand?: string }, at: number): OhRes {
    const t = this.hand(by, id); if (typeof t === "string") return { ok: false, why: t }; const y: { kind?: string; lang?: string; brand?: string } = {}; for (const k of ["kind", "lang", "brand"] as const) if (x[k] !== undefined) y[k] = x[k].trim();
    if ((y.kind && !this.kinds.some((k) => k.id === y.kind)) || y.lang === "" || y.brand === "") return { ok: false, why: "not_found" }; const now = (["kind", "lang", "brand"] as const).filter((k) => y[k] !== undefined && y[k] !== t[k]), mine = this.person(by)!.brands;
    if (now.includes("brand") && mine && !mine.includes(y.brand!)) return { ok: false, why: "rights" }; if (!now.length) return { ok: true, id };
    for (const k of now) t[k] = y[k]!; if (now.includes("kind")) delete t.plan; t.steps.push({ at, by, what: "changed", to: now.join(",") }); const p = t.helper ? this.person(t.helper) : undefined; if (p?.brands && !p.brands.includes(t.brand)) this.free(t, at, "other_brand"); return { ok: true, id };
  }
  setLabel(by: string, id: string, name: string, at: number): OhRes { return this.named(this.labels, "l", by, id, name.trim().replace(/\s+/g, " ") || null, OH.labels.max, "label", at, {}, (n) => [n]); }
  removeLabel(by: string, id: string, at: number): OhRes { if (!this.may(by, "set_up")) return { ok: false, why: "rights" }; const x = this.labels.find((y) => y.id === id); if (!x) return { ok: false, why: "not_found" }; if (this.rules.some((r) => (r.then === "label" && r.value === id) || r.only?.label === id)) return { ok: false, why: "in_use" }; const q = this.inQuick("label", id); if (q) return q; for (const t of this.tickets) if (t.labels) t.labels = t.labels.filter((l) => l !== id); return this.drop(this.labels, x, by, "label_removed", at); }
  /** A label of the business on a ticket, or off it; for the team only, also on a solved one. */
  label(by: string, id: string, label: string, on: boolean, _at: number): OhRes {
    const t = this.sees(by, id); if (!t || !this.labels.some((l) => l.id === label)) return { ok: false, why: "not_found" }; if (t.helper !== by && !this.may(by, "review")) return { ok: false, why: "not_yours" }; const have = (t.labels ??= []);
    if (on && !have.includes(label)) { if (have.length >= OH.labels.each_max) return { ok: false, why: "limit", limit: OH.labels.each_max }; have.push(label); } else if (!on) t.labels = have.filter((l) => l !== label); return { ok: true, id };
  }
  /** A field the team fills in on a ticket; customers never see it. must: before a helper marks the ticket solved. */
  setField(by: string, id: string, x: { name: string; kind: string; choices: string[]; must: boolean; after?: { id: string; is: string } | null }, at: number): OhRes {
    const F = OH.fields, choices = x.kind === "choice" ? [...new Set(x.choices.map((c) => c.trim()).filter(Boolean))] : [], old = id ? this.fields.find((f) => f.id === id) : undefined;
    if (this.may(by, "set_up")) { if (!(F.kinds as readonly string[]).includes(x.kind) || (old && old.kind !== x.kind)) return { ok: false, why: "not_found" }; if (x.kind === "choice" && (choices.length < 2 || choices.length > F.choices_max)) return { ok: false, why: "empty" };
      if (x.after) { const f = (old ? this.fields.slice(0, this.fields.indexOf(old)) : this.fields).find((y) => y.id === x.after!.id); if (!f || !(f.kind === "choice" ? f.choices : f.kind === "yes" ? ["yes", "no"] : []).includes(x.after.is)) return { ok: false, why: "not_found" }; } }
    const r = this.named(this.fields, "f", by, id, x.name.trim().replace(/\s+/g, " ") || null, F.max, "field", at, { kind: x.kind as OhFieldKind, choices, must: x.must }, (n) => [n]);
    if (r.ok) { const f = this.fields.find((y) => y.id === r.id)!; delete f.after; if (x.after) f.after = { id: x.after.id, is: x.after.is }; for (const y of this.fields) if (y.after?.id === f.id && f.kind === "choice" && !f.choices.includes(y.after.is)) delete y.after; } return r;
  }
  removeField(by: string, id: string, at: number): OhRes { if (!this.may(by, "set_up")) return { ok: false, why: "rights" }; const x = this.fields.find((y) => y.id === id); if (!x) return { ok: false, why: "not_found" }; for (const t of this.tickets) if (t.fields) delete t.fields[id]; for (const y of this.fields) if (y.after?.id === id) delete y.after; return this.drop(this.fields, x, by, "field_removed", at); }
  /** "" empties it. A day is a real day, a number a whole one or one with a point, a choice one of its choices. */
  fill(by: string, id: string, field: string, value: string, _at: number): OhRes {
    const t = this.sees(by, id), f = this.fields.find((x) => x.id === field); if (!t || !f) return { ok: false, why: "not_found" }; if (t.helper !== by && !this.may(by, "review")) return { ok: false, why: "not_yours" }; if (!this.fieldsFor(t).includes(f)) return { ok: false, why: "step" }; const v = value.trim(), k = f.kind;
    if (v && ((k === "number" && !/^-?[0-9]{1,15}(\.[0-9]{1,6})?$/.test(v)) || (k === "day" && !ohDate(v)) || (k === "choice" && !f.choices.includes(v)) || (k === "yes" && v !== "yes" && v !== "no"))) return { ok: false, why: k === "day" ? "date" : "step" };
    const have = (t.fields ??= {}); delete have[field]; if (v) have[field] = k === "text" ? this.clean([...v].slice(0, OH.fields.text_max).join("")) : v; const now = new Set(ohShown(this.fields, have).map((x) => x.id)); for (const k2 of Object.keys(have)) if (!now.has(k2)) delete have[k2]; return { ok: true, id };
  }
  /** The first field that must be filled in before a helper marks it solved. */
  /** The fields that show on this ticket now: of its kind, and after the answers they wait for. */
  fieldsFor(t: OhTicket): OhField[] { return ohShown(this.fields, t.fields ?? {}).filter((f) => !f.kinds || f.kinds.includes(t.kind)); }
  /** The ready answers a helper chooses from on this ticket. */
  readyOn(t: OhTicket, by = ""): OhReady[] { return this.ready.filter((a) => a.approved && (a.own ?? by) === by && (!a.kinds || a.kinds.includes(t.kind))); }
  /** A field or a ready answer for certain kinds of question only; none: for all. */
  forKinds(by: string, what: string, id: string, kinds: readonly string[], at: number): OhRes {
    if (!this.may(by, "set_up")) return { ok: false, why: "rights" }; const x = (what === "field" ? this.fields : what === "ready" ? this.ready : [] as { id: string; kinds?: string[] }[]).find((y) => y.id === id); if (!x || kinds.some((k) => !this.kinds.some((y) => y.id === k))) return { ok: false, why: "not_found" };
    delete x.kinds; if (kinds.length) x.kinds = this.kinds.filter((k) => kinds.includes(k.id)).map((k) => k.id); this.did(by, `${what}_changed`, id, at); return { ok: true, id };
  }
  lacks(t: OhTicket): OhField | undefined { return this.fieldsFor(t).find((f) => f.must && !t.fields?.[f.id]); }
  /** How many tickets this helper gets at once; 0: as many as everybody. */
  setMost(by: string, person: string, n: number, at: number): OhRes { const p = this.person(person); if (!p) return { ok: false, why: "not_found" }; if (!this.may(by, "people")) return { ok: false, why: "rights" }; if (!Number.isInteger(n) || n < 0 || n > OH.most_open) return { ok: false, why: "limit", limit: OH.most_open }; delete p.most; if (n) p.most = n; this.did(by, "person_changed", person, at); return { ok: true, id: person }; }
  /** Out of the helper's own list until a day. Its promise still counts, and it comes back at once when the customer writes. until 0: back now. */
  /** No rating is asked for on this ticket, for example after a mistake of the business's own. One already given stays. */
  noRating(by: string, id: string, on: boolean, at: number): OhRes { const t = this.sees(by, id); if (!t) return { ok: false, why: "not_found" }; if (t.helper !== by && !this.may(by, "review")) return { ok: false, why: "not_yours" }; if (!this.isOpen(t) || !!t.norate === on) return { ok: false, why: "step" }; if (on) t.norate = true; else delete t.norate; t.steps.push({ at, by, what: on ? "no_rating" : "rating_again" }); return { ok: true, id }; }
  setAside(by: string, id: string, until: number, at: number): OhRes {
    const t = this.sees(by, id); if (!t) return { ok: false, why: "not_found" }; if (t.helper !== by) return { ok: false, why: "not_yours" };
    if (until === 0) { if (t.aside === undefined) return { ok: false, why: "step" }; delete t.aside; t.steps.push({ at, by, what: "aside_over" }); return { ok: true, id }; }
    if (!this.isOpen(t) || t.answered === null) return { ok: false, why: "step" }; if (!Number.isInteger(until) || until <= at || until - at > OH.by_hand.aside_days * 1440) return { ok: false, why: "time" }; t.aside = until; t.steps.push({ at, by, what: "aside" }); return { ok: true, id };
  }
  /** The customer's other open tickets that can be put together with this one. */
  twins(by: string, main: string): OhTicket[] { const m = this.hand(by, main); return typeof m === "string" ? [] : this.tickets.filter((t) => this.mergeBad(by, m, t) === null); }
  private mergeBad(by: string, m: OhTicket, t: OhTicket | null): OhWhy | null {
    if (!t || !this.sees(by, t.id) || t === m || t.customer !== m.customer || t.brand !== m.brand) return "not_found"; if (t.helper !== null && t.helper !== by && !this.may(by, "review")) return "not_yours";
    return !this.isOpen(t) || t.main || this.tickets.some((x) => x.main === t.id) || t.asks.some((a) => !a.answer) || t.messages.some((x) => x.file?.state === "checking") ? "step" : null;
  }
  /** Two tickets of the same customer about the same thing become one: what was written goes into the main one in its order, and the other
   *  closes and points to it. Files stay where they were sent. It cannot be undone. */
  merge(by: string, main: string, id: string, at: number): OhRes {
    const m = this.hand(by, main); if (typeof m === "string") return { ok: false, why: m }; const t = this.sees(by, id), bad = this.mergeBad(by, m, t); if (bad || !t) return { ok: false, why: bad ?? "not_found" };
    if (this.guided(t)) this.guideEnd(t, "joined", at); if (this.guided(m)) this.guideEnd(m, "joined", at);
    const came = t.messages.filter((x) => !x.file).map((x) => ({ ...x, origin: `merged:${x.origin}` })), had = m.messages;
    if (m.mail?.upto !== undefined) { const first = had[m.mail.upto]?.at; m.mail.upto += came.filter((x) => first === undefined || x.at < first).length; }
    m.messages = [...had, ...came].sort((a, b) => a.at - b.at); for (const x of came) this.seen.add(x.origin); m.answered ??= t.answered;
    m.asked = Math.min(m.asked, t.asked); m.promise = Math.min(m.promise, t.promise); m.urgent ||= t.urgent; if (t.due) { if (!m.due || t.due.at < m.due.at) m.due = t.due; delete t.due; }
    this.resume(t, at); delete t.word; delete t.aside; this.stepTo(t, "closed"); t.merged = main; if (t.time) t.time.who = ""; t.steps.push({ at, by, what: "merged", to: main }); m.steps.push({ at, by, what: "merged_in", to: id }); return { ok: true, id: main };
  }
  /** The same step on several tickets, each by its own rule: what could not be done says so and stays as it was. */
  many(by: string, ids: readonly string[], what: OhMany, value: string, why: string, at: number): OhManyRes {
    const H = OH.by_hand; if (!(H.many as readonly string[]).includes(what)) return { ok: false, why: "not_found" }; const all = [...new Set(ids)]; if (!all.length) return { ok: false, why: "empty" }; if (all.length > H.many_max) return { ok: false, why: "limit", limit: H.many_max };
    const go = (i: string): OhRes => (what === "solve" ? this.solve(by, i, at) : what === "wait" ? this.waitFor(by, i, at) : what === "kind" ? this.change(by, i, { kind: value }, at) : what === "label" ? this.label(by, i, value, true, at) : what === "pass" ? this.pass(by, i, value, why, at) : this.setUrgent(by, i, what === "urgent", at)), done: string[] = [], left: { id: string; why: OhWhy }[] = [];
    for (const i of all) { const r = go(i); if (r.ok) done.push(i); else left.push({ id: i, why: r.why! }); } return { ok: done.length > 0, done, left, ...(done.length ? {} : { why: left[0]!.why }) };
  }
  /** Somebody asked at the counter or on the way: the helper writes it down for them, and has it at once when they may solve it. */
  openFor(by: string, x: { customer: string; name: string; way: OhWay; text: string; lang: string; brand?: string; kind?: string; /** The ready form it began with. */ start?: string }, at: number): OhRes {
    const o = x.start ? this.starts.find((y) => y.id === x.start) : undefined;
    if (!this.may(by, "answer")) return { ok: false, why: "rights" }; if (!x.customer || !x.name.trim()) return { ok: false, why: "empty" }; if (x.customer === by) return { ok: false, why: "own_ticket" };
    if (x.start && !o) return { ok: false, why: "not_found" }; const { start: _s, ...y } = x, kind = x.kind || o?.kind;
    const r = this.open({ ...y, ...(kind ? { kind } : {}), name: x.name.trim(), at, origin: `for:${by}:${at}:${ohMark(x.text)}` }); if (!r.ok) return r; const t = this.find(r.id!)!; if (t.by) return r;
    t.by = by; t.steps.push({ at, by, what: "written_down" }); if (o?.urgent && !t.urgent) { t.urgent = true; t.steps.push({ at, by, what: "urgent" }); } if (this.guided(t)) this.guideEnd(t, "joined", at); if (t.step === "waiting" && this.who(t).some((p) => p.id === by)) this.give(t, by, at); return r;
  }
  /** The customer says themself that it is solved. */
  customerSolved(customer: string, id: string, at: number): OhRes { const t = this.find(id); if (!t || t.customer !== customer) return { ok: false, why: "not_found" }; if (!this.isOpen(t)) return { ok: false, why: "step" }; if (this.guided(t)) t.guide!.why = "solved"; if (t.time) t.time.who = ""; this.end(t, customer, at); return { ok: true, id }; }
  /** What a ready answer also does once it is sent: the ticket waits for the customer or is solved, and gets a kind. */
  setMacro(by: string, id: string, x: OhDoes, at: number): OhRes {
    if (!this.may(by, "set_up")) return { ok: false, why: "rights" }; const a = this.ready.find((y) => y.id === id); if (!a || !(OH.by_hand.macro_then as readonly string[]).includes(x.then) || (x.kind && !this.kinds.some((k) => k.id === x.kind))) return { ok: false, why: "not_found" };
    if ((a.does?.then ?? "") === x.then && (a.does?.kind ?? "") === x.kind) return { ok: true, id }; delete a.does; if (x.then || x.kind) a.does = { then: x.then, kind: x.kind }; a.by = by; a.approved = !spHas(this.tier, "answer_approval"); this.did(by, "ready_changed", id, at); return { ok: true, id };
  }
  /** An answer that began as a ready one. After it is kept, the ready answer's own steps follow, once. */
  // ---- a small form inside a ticket --------------------------------------------------------------------------------------
  /** The questions of one form go to the customer as an answer, and the ticket waits for them. One at a time. */
  sendForm(by: string, id: string, x: { name: string; asks: readonly OhAskIt[] }, at: number, read: number): OhRes {
    const F = OH.ticket_form, t = this.sees(by, id); if (!t) return { ok: false, why: "not_found" }; if (t.helper !== by) return { ok: false, why: "not_yours" }; if (!this.isOpen(t) || (t.form && t.form.done === undefined)) return { ok: false, why: "step" };
    if (!x.name.trim() || !x.asks.length || x.asks.some((a) => !a.ask.trim() || !(F.kinds as readonly string[]).includes(a.kind) || ((a.kind === "choice" || a.kind === "several") && !a.choices.length))) return { ok: false, why: "empty" }; if (x.asks.length > F.asks_max) return { ok: false, why: "limit", limit: F.asks_max };
    const r = this.say(by, id, x.name, at, read, `form:${id}:${at}`); if (!r.ok) return r;
    t.form = { name: x.name.trim(), asks: x.asks.map((a) => ({ id: a.id, ask: a.ask.trim(), kind: a.kind, choices: [...a.choices], must: a.must, ...(a.after ? { after: { id: a.after.id, is: a.after.is } } : {}) })), by, at }; this.waitFor(by, id, at); return { ok: true, id };
  }
  /** words: yes and no in the customer's language. A wrong or missing answer names its question. */
  answerForm(customer: string, id: string, said: Readonly<Record<string, string>>, words: { yes: string; no: string }, at: number): OhRes {
    const t = this.find(id), f = t?.customer === customer ? t.form : undefined; if (!t || !f) return { ok: false, why: "not_found" }; if (f.done !== undefined || !this.isOpen(t)) return { ok: false, why: "step" }; const lines: string[] = [];
    for (const a of ohShown(f.asks, said)) {
      const v = (said[a.id] ?? "").trim(), k = a.kind; if (!v) { if (a.must) return { ok: false, why: "empty", by: a.id }; continue; }
      if ((k === "number" && !/^[0-9]{1,12}$/.test(v)) || (k === "day" && !ohDate(v)) || (k === "choice" && !a.choices.includes(v)) || (k === "several" && v.split("\n").some((c) => !a.choices.includes(c))) || (k === "yes" && v !== "yes" && v !== "no")) return { ok: false, why: k === "day" ? "date" : "field", by: a.id };
      lines.push(`${a.ask}: ${k === "yes" ? words[v as "yes" | "no"] : [...v.split("\n").join(", ")].slice(0, OH.ticket_form.text_max).join("")}`);
    }
    const r = this.write(customer, id, lines.join("\n") || "-", at, `form:${id}:${f.at}:done`); if (r.ok) f.done = at; return r;
  }
  /** Taken back before it was answered. */
  dropForm(by: string, id: string, at: number): OhRes { const t = this.sees(by, id); if (!t) return { ok: false, why: "not_found" }; if (t.helper !== by) return { ok: false, why: "not_yours" }; if (!t.form || t.form.done !== undefined) return { ok: false, why: "step" }; delete t.form; t.steps.push({ at, by, what: "form_dropped" }); return { ok: true, id }; }
  sayReady(by: string, id: string, ready: string, text: string, at: number, read: number, origin?: string): OhRes {
    const a = this.ready.find((y) => y.id === ready); if (!a?.approved) return { ok: false, why: "not_found" }; const t = this.sees(by, id), n = t?.messages.length ?? 0, r = this.say(by, id, text, at, read, origin); if (!r.ok || !t || t.messages.length === n) return r;
    a.used++; if (a.does?.kind && this.kinds.some((k) => k.id === a.does!.kind)) this.change(by, id, { kind: a.does.kind }, at); if (a.does?.then === "for_customer") this.waitFor(by, id, at); else if (a.does?.then === "solve") this.solve(by, id, at); return r;
  }
  /** A help article as words for this customer's answer. */
  articleFor(id: string, ticket: string): string | null { const a = this.articles.find((x) => x.id === id), t = this.find(ticket); if (!a || !this.mayOpen(a, "customer") || !t) return null; const own = (r: Record<string, string>): string => r[t.lang] || r[t.lang.split("-")[0]!] || (Object.values(r)[0] ?? ""); return `${own(a.title)}\n${this.whole(own(a.text), t.lang)}`; }
  tie(by: string, main: string, ids: readonly string[], at: number): OhRes { const m = this.sees(by, main); if (!spHas(this.tier, "linked_tickets")) return { ok: false, why: "plan" }; if (!m || m.main) return { ok: false, why: "not_found" }; for (const id of ids) { const t = this.sees(by, id); if (t && t.id !== main && this.isOpen(t) && !this.tickets.some((x) => x.main === t.id)) { t.main = main; t.steps.push({ at, by, what: "tied", to: main }); } } return { ok: true, id: main }; }
  /** Two tickets that turned out not to be the same problem. */
  /** Another problem in the same conversation becomes a ticket of its own, counted from when the customer first asked. */
  split(by: string, id: string, text: string, kind: string, at: number): OhRes {
    const t = this.sees(by, id); if (!spHas(this.tier, "linked_tickets")) return { ok: false, why: "plan" }; if (!t) return { ok: false, why: "not_found" }; if (t.helper !== by) return { ok: false, why: "not_yours" }; if (!this.isOpen(t)) return { ok: false, why: "step" }; if (!text.trim()) return { ok: false, why: "empty" };
    const n = this.tickets.filter((x) => x.split === id).length; if (n >= OH.split.max) return { ok: false, why: "limit", limit: OH.split.max };
    const r = this.open({ customer: t.customer, name: t.name, way: t.way, text, lang: t.lang, at: t.asked, brand: t.brand, kind, origin: `${id}:split:${n}`, ...(t.country ? { country: t.country } : {}) }), x = this.find(r.id!)!;
    x.split = id; if (t.notFor) x.notFor = [...t.notFor]; x.steps[0] = { at, by, what: "split", to: id }; t.steps.push({ at, by, what: "split_off", to: x.id }); if (this.who(x).some((p) => p.id === by)) this.give(x, by, at); return { ok: true, id: x.id };
  }
  untie(by: string, id: string, at: number): OhRes { const t = this.sees(by, id); if (!t || !t.main) return { ok: false, why: "not_found" }; const main = t.main; t.main = null; t.steps.push({ at, by, what: "untied", to: main }); return { ok: true, id }; }
  /** What other teams asked of this person's teams and nobody answered yet, oldest first; what a person asked themself is for a colleague. */
  askedOf(by: string): { ticket: OhTicket; ask: OhTicket["asks"][number] }[] { const p = this.person(by); return p ? this.tickets.filter((t) => t.customer !== by && !t.notFor?.includes(by) && this.isOpen(t)).flatMap((t) => t.asks.filter((a) => !a.answer && a.by !== by && (p.teams.includes(a.team) || a.person === by)).map((ask) => ({ ticket: t, ask }))) : []; }
  /** The answer to all of them, in each customer's language where the business wrote it; `yes`: a person read it and agreed. */
  answerAll(by: string, main: string, text: Record<string, string>, yes: boolean, at: number): OhRes & { told?: number } {
    const m = this.sees(by, main); if (!m) return { ok: false, why: "not_found" }; if (m.helper !== by && !this.may(by, "review")) return { ok: false, why: "not_yours" }; if (!yes) return { ok: false, why: "not_approved" }; const first = Object.values(text).find((v) => v.trim()); if (!first) return { ok: false, why: "empty" }; if (Object.values(text).filter((v) => v.trim()).length > 1 && !spHas(this.tier, "tell_by_place")) return { ok: false, why: "plan" };
    const all = [m, ...this.tickets.filter((t) => t.main === main)].filter((t) => this.isOpen(t)); for (const t of all) { t.messages.push({ from: "helper", who: by, text: this.clean((ohAnswerFor(text, t.lang, t.country ?? "") || first).trim()), at, origin: `all:${main}:${t.id}` }); t.answered ??= at; this.end(t, by, at); } return { ok: true, id: main, told: all.length };
  }
  /** Until when a solved ticket can be opened again: as it was the moment it was solved. */
  opensTill(t: OhTicket): number { return t.solved! + (t.opens ?? OH.reopen_minutes); }
  private shut(t: OhTicket, at: number): boolean { return t.step === "closed" || (t.solved !== null && at > this.opensTill(t)); }
  close(at: number): number { let n = 0; for (const t of this.tickets) if (t.step === "solved" && this.shut(t, at)) { this.stepTo(t, "closed"); n++; } return n; }
  /** First the answer, then the solution; only open minutes count, and none while the customer's word is awaited. */
  clock(id: string, at: number, what: "answer" | "solve" = "answer"): OhClock | null {
    const t = this.find(id); return t ? this.clockOf(t, at, what) : null;
  }
  private wordNear(t: OhTicket, at: number): boolean { return !!t.word && at >= t.word.until - OH.away.word_warn_minutes; }
  private clockOf(t: OhTicket, at: number, what: "answer" | "solve"): OhClock {
    const m = this.of(t), cal = m.cal, own = what === "answer" ? m.answer : m.solve, of = t.time ? bizMinutes(cal, t.asked, t.time.at) + (what === "answer" ? t.time.minutes : own) : own /* a time the customer chose, or gave back, is where the clock counts from */, end = what === "answer" ? t.answered : t.solved;
    const used = bizMinutes(cal, t.asked, end ?? t.paused ?? at) - (what === "solve" ? t.pausedFor : 0), late = what === "answer" && end === null ? at > t.promise || used > of : used > of, done = end !== null, stop = !done && t.paused !== null;
    return { used: Math.max(0, used), of, due: done || stop ? null : what === "answer" ? t.promise : used > of ? null : bizAdd(cal, at, of - used), state: late ? "missed" : done ? "met" : stop ? "paused" : used * 10_000 >= of * OH.at_risk_bp && !this.later(t, at) ? "at_risk" : "running" };
  }
  /** Every minute: tickets nearly late are handed to the "late" rules once, and a lead always hears of them. */
  tick(at: number): string[] {
    const out: string[] = [], gone = (t: OhTicket): void => { if (t.step === "with_helper" && t.helper && !this.person(t.helper)?.online) this.free(t, at, "helper_away"); };
    for (const p of this.people) if (p.lost !== undefined && at - p.lost > OH.away.grace_minutes) this.handOn(p, at, "helper_lost");
    for (const a of this.articles) if (a.from !== undefined && at >= a.from && !a.wait) { delete a.from; a.live = true; if (a.news !== undefined) a.news = at; this.did("desk", "article_shown", a.id, at); }
    for (const t of this.tickets) if (t.aside !== undefined && at >= t.aside) { delete t.aside; t.steps.push({ at, by: "desk", what: "aside_over" }); }
    for (const t of this.tickets) if (t.step === "for_customer") this.run(t, "quiet", at);
    for (const t of this.tickets) if (t.word && !t.word.told && this.isOpen(t) && this.wordNear(t, at)) { t.word.told = true; this.told.push({ id: t.id, why: "late" }); gone(t); out.push(t.id); }
    for (const t of this.tickets) if (t.due && !t.due.told && this.isOpen(t) && at >= t.due.at) { t.due.told = true; t.steps.push({ at, by: "desk", what: "again_late" }); this.told.push({ id: t.id, why: "late" }); gone(t); out.push(t.id); }
    for (const t of this.tickets) if (this.isOpen(t) && t.answered === null && !t.steps.some((s) => s.what === "nearly_late") && ["at_risk", "missed"].includes(this.clockOf(t, at, "answer").state)) { gone(t); t.steps.push({ at, by: "desk", what: "nearly_late" }); this.told.push({ id: t.id, why: "late" }); this.run(t, "late", at); out.push(t.id); }
    return out;
  }

  // ---- after the answer ---------------------------------------------------------------------------------------------------
  /** One rating, from the customer, never asked twice and never forced; they may change it until the ticket is closed. */
  rate(customer: string, id: string, stars: number, said = "", why = ""): OhRes { const t = this.find(id); if (!t || t.customer !== customer) return { ok: false, why: "not_found" }; if (t.solved === null || (t.norate && t.stars === null) || (t.stars !== null && t.step !== "solved")) return { ok: false, why: "step" }; if (!Number.isInteger(stars) || stars < OH.stars[0]! || stars > OH.stars[1]!) return { ok: false, why: "stars" }; const fresh = t.stars !== stars; t.stars = stars; t.said = this.clean(said.trim()); delete t.why; if (why && stars <= OH.whys.stars_max && this.whys.some((w) => w.id === why)) t.why = why; if (fresh) this.run(t, "rated", t.solved); return { ok: true, id }; }
  // ---- what happens now, and the days behind it, for a lead ------------------------------------------------------------------
  /** The desk at this minute: how many wait, the longest wait, what is late, and who is here with how many tickets. Nothing of it is kept. */
  live(by: string, at: number): OhLive | null {
    if (!this.may(by, "reports")) return null; const open = this.tickets.filter((t) => this.isOpen(t)), wait = open.filter((t) => t.step === "waiting" && !this.later(t, at)), n = (f: (t: OhTicket) => boolean): number => open.filter(f).length;
    return { waiting: wait.length, longest: Math.max(0, ...wait.map((t) => at - t.asked)), late: n((t) => t.answered === null && t.promise < at), with_helper: n((t) => t.step === "with_helper"), for_customer: n((t) => t.step === "for_customer"), teams: this.teams.map((m) => ({ id: m.id, waiting: wait.filter((t) => t.team === m.id).length, open: n((t) => t.team === m.id) })), here: this.people.filter((p) => p.online && p.lost === undefined).map((p) => ({ id: p.id, open: this.load(p.id), most: p.most ?? OH.max_open })), away: this.people.filter((p) => p.break && !p.online).map((p) => ({ id: p.id, break: p.break! })) };
  }
  /** Each of the last days: how many asked, how many were solved and how many of those that day were answered in time; and at which hour they ask. */
  private some(only: OhOf): OhTicket[] { return this.tickets.filter((t) => !t.merged && (OH.reports.only as readonly (keyof OhOf)[]).every((k) => !only[k] || t[k] === only[k])); }
  /** The minutes in which three of four customers had their first answer, rounded up; null when there are too few answers or it takes longer than the longest step. */
  usual(brand: string, at: number): number | null {
    const U = OH.reports.usual, near = this.some({ brand }).filter((t) => !t.byAssistant && t.asked >= at - U.days * 1440 && t.asked <= at), got = near.filter((t) => t.answered !== null).map((t) => t.answered! - t.asked).sort((a, b) => a - b); if (got.length < U.from) return null;
    for (const t of near) if (t.answered === null && this.isOpen(t) && t.promise < at) got.push(Infinity); /* whoever waits past the promise counts too, so the time never flatters */ return U.steps.find((n) => n >= got[Math.ceil((3 * got.length) / 4) - 1]!) ?? null;
  }
  byDay(by: string, days: number, at: number, only: OhOf = {}): OhDays | null {
    if (!this.may(by, "reports")) return null; const day = (m: number): number => Math.floor(this.local(m) / 1440), last = day(at), rows = new Map(Array.from({ length: days }, (_, i) => last - days + 1 + i).map((d) => [d, { day: d, asked: 0, solved: 0, in_time: 0, answered: 0, open: 0 }])), hours = Array<number>(24).fill(0);
    for (const t of this.some(only)) {
      for (const x of rows.values()) if (day(t.asked) <= x.day && (t.solved === null || day(t.solved) > x.day)) x.open++; const r = rows.get(day(t.asked)); if (r) { r.asked++; const h = Math.floor((((this.local(t.asked) % 1440) + 1440) % 1440) / 60); hours[h] = hours[h]! + 1; if (t.answered !== null) { r.answered++; if (t.answered <= t.promise) r.in_time++; } }
      const s = t.solved === null ? undefined : rows.get(day(t.solved)); if (s) s.solved++;
    }
    return { days: [...rows.values()], hours };
  }
  /** Solved tickets for a lead to read: every low rating and one in twenty of the rest, never the lead's own. On Max also every
   *  one that went wrong on the way: answered late, passed on or opened again; the ones with most against them come first. */
  toReview(by: string): OhTicket[] { if (!this.may(by, "review") || !spHas(this.tier, "reviews")) return []; const s = this.tickets.filter((t) => t.solved !== null && !t.byAssistant && t.review === null && t.helper !== by && this.sees(by, t.id)); const low = (t: OhTicket): boolean => t.stars !== null && t.stars <= 2; if (!spHas(this.tier, "reviews_by_risk")) return s.filter((t, i) => low(t) || i % OH.review_one_in === 0);
    const risk = (t: OhTicket): number => 2 * Number(low(t)) + Number(t.answered !== null && t.answered > t.promise) + Number(t.passed > 0) + Number(t.steps.some((x) => x.what === "opened_again")); return s.filter((t, i) => risk(t) > 0 || i % OH.review_one_in === 0).sort((a, b) => risk(b) - risk(a)); }
  review(by: string, id: string, good: boolean, text: string): OhRes { const t = this.find(id); if (!t || !this.toReview(by).includes(t)) return { ok: false, why: "not_found" }; if (!good && !text.trim()) return { ok: false, why: "no_reason" }; t.review = { by, good, text: this.clean(text.trim()) }; return { ok: true, id }; }
  /** What a lead wrote about this helper's own solved tickets and they have not read yet. */
  toLearn(by: string): string[] { return this.person(by) ? this.tickets.filter((t) => t.helper === by && t.review && t.review.text && !t.review.read).map((t) => t.id) : []; }
  learned(by: string, id: string): OhRes { if (!this.toLearn(by).includes(id)) return { ok: false, why: "not_found" }; this.find(id)!.review!.read = true; return { ok: true, id }; }
  // ---- finding tickets, and views that are kept -----------------------------------------------------------------------------
  /** The tickets this person may see that fit: open ones first by their promised time, then the solved ones, the newest first. */
  matches(by: string, find: OhFind, at: number): string[] {
    const words = ohPlain(find.words ?? "").trim().split(" ").filter(Boolean), says = (t: OhTicket): boolean => { if (!words.length) return true; const x = ohPlain([t.ref, ...(this.needsWhy(by, t.id, at) ? [] : [t.name, ...t.messages.map((m) => m.text)])].join(" ")); return words.every((w) => x.includes(w)); };   // of a ticket this person needs a reason to open, only the number
    const late = (t: OhTicket): boolean => this.isOpen(t) && ((t.due !== undefined && at >= t.due.at) || ["at_risk", "missed"].includes(this.clock(t.id, at, t.answered === null ? "answer" : "solve")!.state)), fits = (t: OhTicket): boolean => (!find.step || (find.step === "open" ? this.isOpen(t) : find.step === "solved" ? !this.isOpen(t) : t.step === find.step)) && (["team", "kind", "brand", "way", "country"] as const).every((k) => !find[k] || (t[k] ?? "") === find[k]) && (!find.lang || t.lang.split("-")[0] === find.lang) && (!find.helper || t.helper === (find.helper === "me" ? by : find.helper)) && (!find.urgent || t.urgent) && (!find.late || late(t)) && says(t) && (!find.label || !!t.labels?.includes(find.label)) && (!find.mark || t.mark === find.mark);
    return this.tickets.filter((t) => this.sees(by, t.id) && fits(t)).sort((a, b) => find.sort === "new" ? b.asked - a.asked : find.sort === "old" ? a.asked - b.asked : find.sort === "name" ? ohOrder(ohPlain(a.name), ohPlain(b.name)) : Number(!this.isOpen(a)) - Number(!this.isOpen(b)) || (this.isOpen(a) ? a.promise - b.promise : (b.solved ?? 0) - (a.solved ?? 0))).map((t) => t.id);
  }
  /** A view under a name. One's own from Plus; one for the whole team, and what each row shows, from Pro and only by who may set the desk up. */
  setView(by: string, id: string, x: { name: string; find: OhFind; team: boolean; show: string[] }, at: number): OhRes {
    if (!this.person(by) || !(this.may(by, "answer") || this.may(by, "review"))) return { ok: false, why: "rights" }; const V = OH.views, old = id ? this.views.find((y) => y.id === id) : undefined, show = (V.shows as readonly string[]).filter((k) => x.show.includes(k)), find = Object.fromEntries((V.finds as readonly (keyof OhFind)[]).filter((k) => x.find[k]).map((k) => [k, x.find[k]])) as OhFind;
    if (id && (!old || (!old.team && old.by !== by))) return { ok: false, why: "not_found" }; if (!spHas(this.tier, "saved_views") || ((x.team || show.length > 0) && !spHas(this.tier, "team_views"))) return { ok: false, why: "plan" }; if ((x.team || old?.team) && !this.may(by, "set_up")) return { ok: false, why: "rights" };
    if (!x.name.trim() || !Object.keys(find).some((k) => k !== "sort" && k !== "group")) return { ok: false, why: "empty" }; if ((find.sort && !(V.sorts as readonly string[]).includes(find.sort)) || (find.group && !(V.groups as readonly string[]).includes(find.group)) || (find.step && !(V.steps as readonly string[]).includes(find.step)) || (find.team && !this.teams.some((y) => y.id === find.team)) || (find.kind && !this.kinds.some((y) => y.id === find.kind)) || (find.helper && find.helper !== "me" && !this.person(find.helper))) return { ok: false, why: "not_found" };
    const near = this.views.filter((y) => y !== old && y.team === x.team && (x.team || y.by === by)); if (near.some((y) => ohPlain(y.name) === ohPlain(x.name))) return { ok: false, why: "same" }; if (near.length >= V.max) return { ok: false, why: "limit", limit: V.max };
    const row = { name: x.name.trim(), by: old?.by ?? by, team: x.team, find, show }; if (old) { Object.assign(old, row); this.did(by, "view_changed", id, at); return { ok: true, id }; } const n = this.id("v"); this.views.push({ id: n, ...row }); this.did(by, "view_added", n, at); return { ok: true, id: n };
  }
  removeView(by: string, id: string, at: number): OhRes { const v = this.views.find((y) => y.id === id); if (!v || (!v.team && v.by !== by)) return { ok: false, why: "not_found" }; return v.team && !this.may(by, "set_up") ? { ok: false, why: "rights" } : this.drop(this.views, v, by, "view_removed", at); }
  /** The views of this person: the team's first, then their own. */
  viewsOf(by: string): OhView[] { return this.person(by) ? this.views.filter((v) => v.team || v.by === by).sort((a, b) => Number(b.team) - Number(a.team)) : []; }
  /** The figures of a time. Free looks back seven days, Plus a year; nobody else's tickets are ever in them. */
  report(by: string, from: number, to: number, only: OhOf = {}): OhReport | OhRes {
    if (!this.may(by, "reports")) return { ok: false, why: "rights" }; const days = OH.report_days[this.tier]; if (days !== null && to - from > days * 1440) return { ok: false, why: "plan", limit: days };
    const S = [...OH.reports.speed, Infinity], all = this.some(only).filter((t) => t.asked >= from && t.asked < to), done = all.filter((t) => t.solved !== null), own = done.filter((t) => !t.byAssistant), people = own.filter((t) => t.helper), said = all.filter((t) => t.answered !== null), count = (f: (t: OhTicket) => string): { id: string; n: number }[] => { const m = new Map<string, number>(); for (const t of all) m.set(f(t), (m.get(f(t)) ?? 0) + 1); return [...m].map(([id, n]) => ({ id, n })).sort((a, b) => b.n - a.n || (a.id < b.id ? -1 : 1)); };
    return { from, to, tickets: all.length, solved: done.length, byAssistant: done.length - own.length, firstPerson: people.filter((t) => t.passed === 0 && !t.steps.some((s) => s.what === "opened_again" || s.what === "back_in_line")).length, answeredCount: said.length, inTime: said.filter((t) => t.answered! <= t.promise).length, again: all.filter((t) => t.steps.some((s) => s.what === "opened_again")).length, once: people.filter((t) => t.messages.filter((m) => m.from === "helper" && !m.file).length === 1 && !t.steps.some((s) => s.what === "opened_again")).length, speed: S.map((hi, i) => said.filter((t) => { const n = t.answered! - t.asked; return n <= hi && (i === 0 || n > S[i - 1]!); }).length),
      stars: { count: all.filter((t) => t.stars !== null).length, sum: all.reduce((n, t) => n + (t.stars ?? 0), 0) }, kinds: count((t) => this.firstKind(t)), teams: count((t) => t.team), whys: this.whys.map((w) => ({ id: w.id, n: all.filter((t) => t.why === w.id).length })).filter((w) => w.n > 0) };
  }
  // ---- own roles, the company's sign-in and stricter rules -------------------------------------------------------------------
  /** Add a role (id empty) or change one. Whoever loses the right to answer gives back their open tickets. */
  setOwnRole(by: string, id: string, x: { name: string; rights: string[] }, at: number): OhRes {
    const R = OH.own_roles, had = this.roles.find((r) => r.id === id); if (!this.may(by, "people")) return { ok: false, why: "rights" }; if (!spHas(this.tier, "custom_roles")) return { ok: false, why: "plan" }; if (id && !had) return { ok: false, why: "not_found" }; const rights = R.rights.filter((r) => x.rights.includes(r)) as OhRight[];
    if (!x.name.trim() || !rights.length) return { ok: false, why: "empty" }; if (this.roles.some((r) => r !== had && ohPlain(r.name) === ohPlain(x.name))) return { ok: false, why: "same" }; if (!had && this.roles.length >= R.max) return { ok: false, why: "limit", limit: R.max };
    if (!had) { const made = this.id("o"); this.roles.push({ id: made, name: x.name.trim(), rights }); this.did(by, "role_added", made, at); return { ok: true, id: made }; }
    had.name = x.name.trim(); had.rights = rights; if (!rights.includes("answer")) for (const p of this.people) if (p.own === id) this.stop(p, at); this.did(by, "own_role_changed", id, at); return { ok: true, id };
  }
  removeOwnRole(by: string, id: string, at: number): OhRes { if (!this.may(by, "people")) return { ok: false, why: "rights" }; const i = this.roles.findIndex((r) => r.id === id); if (i < 0) return { ok: false, why: "not_found" }; const p = this.people.find((y) => y.own === id); if (p) return { ok: false, why: "in_use", by: p.name }; this.roles.splice(i, 1); this.did(by, "role_removed", id, at); return { ok: true, id }; }

  /** Ask for the company's own sign-in, or change its choices; a new address is asked again. */
  setSignIn(by: string, x: { domain: string; only: boolean; team: string }, at: number): OhRes { if (!this.may(by, "people")) return { ok: false, why: "rights" }; if (!spHas(this.tier, "company_sign_in")) return { ok: false, why: "plan" }; const domain = x.domain.trim().toLowerCase(); if (!/^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain)) return { ok: false, why: "domain" }; if (!this.teams.some((t) => t.id === x.team)) return { ok: false, why: "not_found" }; this.signin = { domain, state: this.signin?.domain === domain && this.signin.state === "live" ? "live" : "asked", only: x.only, team: x.team }; this.did(by, "sign_in_changed", "", at); return { ok: true }; }
  removeSignIn(by: string, at: number): OhRes { if (!this.may(by, "people")) return { ok: false, why: "rights" }; if (!this.signin) return { ok: false, why: "not_found" }; this.signin = null; for (const p of this.people) delete p.off; this.did(by, "sign_in_removed", "", at); return { ok: true }; }
  /** The directory's answer; written only by the cloud. */
  signInAnswer(yes: boolean, at: number): OhRes { if (!this.signin) return { ok: false, why: "not_found" }; this.signin.state = yes ? "live" : "refused"; this.did("company", yes ? "sign_in_live" : "sign_in_refused", "", at); return { ok: true }; }
  /** May this person come in this way? An owner always may, so the desk is never locked. */
  letIn(id: string, company: boolean): boolean { const p = this.person(id); return !!p && !p.off && (p.role === "owner" || company || !(this.signin?.state === "live" && this.signin.only)); }
  /** What the company's directory says about one person; written only by the cloud. It never touches an owner. */
  fromCompany(c: { change: string; user: string; name?: string; langs?: string[] }, at: number): OhRes {
    if (this.signin?.state !== "live") return { ok: false, why: "not_found" }; const p = this.person(c.user);
    if (c.change === "add" && !p) { const f = this.full("helpers", this.people.length); if (f) { this.told.push({ id: c.user, why: "no_room" }); return f; } if (!c.name?.trim()) return { ok: false, why: "empty" }; const team = this.teams.some((t) => t.id === this.signin!.team) ? this.signin.team : this.teams[0]!.id; this.people.push({ id: c.user, name: c.name.trim(), role: "helper", teams: [team], langs: c.langs?.length ? [...c.langs] : ["en"], online: false, last: at }); this.did("company", "person_added", c.user, at); return { ok: true, id: c.user }; }
    if (!p) return { ok: false, why: "not_found" }; if (p.role === "owner") return { ok: false, why: "last_owner" };
    if (c.change === "remove") { this.goes(p, "company", at); return { ok: true, id: c.user }; } if (c.change === "suspend") { this.stop(p, at); p.off = true; } else { delete p.off; if (c.name?.trim()) p.name = c.name.trim(); } this.did("company", c.change === "suspend" ? "person_stopped" : "person_changed", c.user, at); return { ok: true, id: c.user };
  }

  /** The people who could say yes to what this person asks. */
  private others(by: string): OhPerson[] { return this.people.filter((p) => p.id !== by && this.may(p.id, "review")); }
  /** Choose the stricter rules. Making one weaker waits for a second person while that rule is on; it never needs a plan. */
  setStrict(by: string, x: OhStrict, at: number): OhRes {
    const S = OH.strict, to = ohStrict(x), was = this.strict, days = (n: number): number => n || Infinity, more = S.switches.some((k) => to[k] && !was[k]) || days(to.keep_days) < days(was.keep_days), less = S.switches.some((k) => was[k] && !to[k]) || days(to.keep_days) > days(was.keep_days);
    if (!this.may(by, "people")) return { ok: false, why: "rights" }; if (!(S.keep_days as readonly number[]).includes(to.keep_days)) return { ok: false, why: "not_found" }; if (more && !spHas(this.tier, "stricter_rules")) return { ok: false, why: "plan" }; if (to.second_person && !was.second_person && !this.others(by).length) return { ok: false, why: "alone" };
    if (less && was.second_person) return this.wait(by, "strict", to, at); this.strict = to; this.did(by, "rules_changed", "", at); return { ok: true };
  }
  private wait(by: string, what: OhWait["what"], x: OhStrict | string | null, at: number): OhRes { const old = this.waits.findIndex((w) => w.what === what && w.by === by); if (old >= 0) this.waits.splice(old, 1); const id = this.id("w"); this.waits.push({ id, what, by, at, x, yes: "", till: 0 }); this.did(by, "asked_second", id, at); return { ok: true, id, waits: true }; }
  /** Ask a second person before all data is taken away. */
  askData(by: string, at: number): OhRes { if (!this.may(by, "take_data")) return { ok: false, why: "rights" }; if (!this.strict.second_person) return { ok: false, why: "step" }; return this.wait(by, "take_data", null, at); }
  /** The second person's yes or no. The one who asked can never answer, unless nobody else is there and the longer time has passed. */
  agree(by: string, id: string, yes: boolean, at: number): OhRes {
    const i = this.waits.findIndex((w) => w.id === id), w = this.waits[i]; if (!w || w.yes) return { ok: false, why: "not_found" }; const self = by === w.by; if (self ? yes && (this.others(by).length > 0 || at - w.at < OH.strict.alone_minutes) : !this.may(by, "review")) return { ok: false, why: "rights" };
    if (yes && w.what === "take_data") { w.yes = by; w.till = at + OH.strict.agreed_minutes; } else { this.waits.splice(i, 1); if (yes && w.what === "forget") { this.did(by, "second_yes", id, at); return { ok: true, id, files: this.forgetAll(w.x as string, w.by, at) }; } if (yes) this.strict = w.x as OhStrict; } this.did(by, yes ? "second_yes" : "second_no", id, at); return { ok: true, id };
  }
  /** Must this person say why before reading this ticket? Never for their own. */
  needsWhy(by: string, id: string, at: number): boolean { const t = this.sees(by, id); return !!t && this.strict.look_reason && t.helper !== by && !this.log.some((l) => l.what === "looked" && l.by === by && l.id === id && at - l.at <= OH.strict.look_minutes); }
  look(by: string, id: string, why: string, at: number): OhRes { if (!this.sees(by, id)) return { ok: false, why: "not_found" }; if (!this.needsWhy(by, id, at)) return { ok: true, id }; if (!why.trim()) return { ok: false, why: "no_reason" }; this.log.push({ at, by, what: "looked", id, why: this.clean(why.trim()) }); return { ok: true, id }; }
  /** Names and words of a ticket go; the figures stay. Gives the files that must be deleted too. */
  blank(t: OhTicket, gone: string): string[] {
    const files = t.messages.flatMap((m) => (m.file ? [m.file.id] : [])), who = new Set([t.customer, ...(t.with ?? []).map((w) => w.who)]); delete t.with; for (const m of t.messages) this.seen.delete(m.origin); t.messages.forEach((m, i) => { delete m.file; m.who = m.from === "customer" ? gone : m.who; m.text = ""; m.origin = `${gone}:${i}`; });
    for (const a of t.asks) { a.text = ""; a.answer = a.answer && "-"; } for (const s of t.steps) { if (who.has(s.by)) s.by = gone; delete s.why; } if (t.review) t.review.text = ""; t.customer = gone; t.name = ""; t.text = ""; t.said = ""; delete t.short; delete t.fields; delete t.form; delete t.plan; delete t.goes; return files;
  }
  // ---- not a real question: out of the lists, back again for some days -------------------------------------------------------
  /** Only before anybody answered, never one that others hang on. */
  mayBin(by: string, id: string): boolean { const t = this.sees(by, id); return !!t && this.may(by, "review") && this.isOpen(t) && t.answered === null && !t.main && !t.merged && !t.asks.length && !this.tickets.some((x) => x.main === id || x.merged === id); }
  binTicket(by: string, id: string, at: number): OhRes { const t = this.sees(by, id); if (!t) return { ok: false, why: "not_found" }; if (!this.may(by, "review")) return { ok: false, why: "rights" }; if (!this.mayBin(by, id)) return { ok: false, why: "step" }; this.tickets.splice(this.tickets.indexOf(t), 1); this.binned.push({ id, at, by, ticket: t }); this.did(by, "ticket_removed", t.ref, at); return { ok: true, id }; }
  /** Back in its place, with everybody free to take it again. */
  putTicketBack(by: string, id: string, at: number): OhRes { if (!this.may(by, "review")) return { ok: false, why: "rights" }; const i = this.binned.findIndex((x) => x.id === id); if (i < 0) return { ok: false, why: "not_found" }; const t = this.binned.splice(i, 1)[0]!.ticket, j = this.tickets.findIndex((x) => x.asked > t.asked); this.tickets.splice(j < 0 ? this.tickets.length : j, 0, t); this.did(by, "ticket_put_back", t.ref, at); return { ok: true, id }; }
  private unbin(gone: (x: OhBinned) => boolean): { id: string; files: string[] }[] { const out = this.binned.filter(gone); this.binned.splice(0, Infinity, ...this.binned.filter((x) => !out.includes(x))); return out.map((x) => ({ id: x.id, files: this.blank(x.ticket, `kept:${x.id}`) })); }
  /** At the customer's own request: everything that names them goes, the figures stay. */
  forget(by: string, customer: string, at: number): OhRes {
    if (!this.may(by, "people")) return { ok: false, why: "rights" }; const mine = [...this.tickets, ...this.binned.map((x) => x.ticket)].filter((t) => customer !== "" && t.customer === customer); if (this.tickets.filter((t) => customer !== "" && t.customer === customer).some((t) => this.isOpen(t))) return { ok: false, why: "step" };
    if (!customer || customer.startsWith("kept:") || !(mine.length || this.times.some((y) => y.what === "customer" && y.who === customer) || this.tickets.some((t) => t.with?.some((w) => w.who === customer)))) return { ok: false, why: "not_found" };
    if (this.strict.second_person) return this.wait(by, "forget", customer, at); return { ok: true, id: "", files: this.forgetAll(customer, by, at) };
  }
  private forgetAll(customer: string, by: string, at: number): string[] {
    const out = this.unbin((x) => x.ticket.customer === customer), files = this.tickets.filter((t) => t.customer === customer && !this.isOpen(t)).flatMap((t) => this.blank(t, `kept:${t.id}`));
    for (const t of this.tickets) for (const w of (t.with ?? []).filter((y) => y.who === customer)) { t.with!.splice(t.with!.indexOf(w), 1); for (const m of t.messages) if (m.from === "customer" && m.who === customer) { m.who = ""; m.text = m.file ? "" : "…"; } }
    this.times.splice(0, Infinity, ...this.times.filter((y) => !(y.what === "customer" && y.who === customer))); this.did(by, "customer_forgotten", "", at); return [...files, ...out.flatMap((x) => x.files)];
  }
  // ---- what the business sets once for its whole desk ----------------------------------------------------------------------
  setBasic(by: string, what: string, value: number | boolean | string | readonly string[], at: number): OhRes {
    const B = OH.basics; if (!this.may(by, "set_up")) return { ok: false, why: "rights" }; const b = this.basics; let v = value;
    if (what === "open_days") { if (!(B.open_days as readonly unknown[]).includes(v)) return { ok: false, why: "time" }; }
    else if (what === "undo") { if (!(B.undo as readonly unknown[]).includes(v)) return { ok: false, why: "time" }; }
    else if (what === "files") { if (!(B.files as readonly unknown[]).includes(v)) return { ok: false, why: "not_found" }; }
    else if (what === "signed_in") { if (typeof v !== "boolean") return { ok: false, why: "not_found" }; }
    else if (what === "words" || what === "thanks") { const w = [...new Set((v as readonly string[]).map((x) => x.trim().replace(/\s+/g, " ")).filter(Boolean))]; const top = what === "words" ? B.words_max : B.thanks_max; if (w.length > top) return { ok: false, why: "limit", limit: top }; if (w.some((x) => [...x].length > B.word_max)) return { ok: false, why: "limit", limit: B.word_max }; v = w; }
    else if (what === "nets") { const n = (v as readonly string[]).map((x) => x.trim().toLowerCase()).filter(Boolean); if (this.person(by)!.role !== "owner") return { ok: false, why: "rights" }; if (n.length && !spHas(this.tier, "stricter_rules")) return { ok: false, why: "plan" }; if (n.length > B.nets_max) return { ok: false, why: "limit", limit: B.nets_max }; if (n.some((x) => !ohNet(x))) return { ok: false, why: "net" }; v = n; }
    else return { ok: false, why: "not_found" };
    const k = what as keyof OhBasics; if (JSON.stringify(b[k]) === JSON.stringify(v)) return { ok: true, id: "" }; Object.assign(b, { [k]: v }); this.did(by, "basics_changed", what, at); return { ok: true, id: "" };
  }
  /** May this customer send a file? Somebody known only by an email address has not signed in. */
  maySend(who: string): boolean { const f = this.basics.files; return f === "all" || (f === "signed" && who !== "" && !who.startsWith("mail-")); }
  /** Whether a helper may work from this address; the cloud asks it at every step and keeps no address. */
  fromHere(address: string): boolean { return !this.basics.nets.length || !spHas(this.tier, "stricter_rules") || this.basics.nets.some((x) => ohInNet(address, x)); }
  // ---- records of the business's own, such as a machine or a car ----------------------------------------------------------
  /** A field that stays keeps its number, so what was filled in stays too. */
  setSort(by: string, id: string, x: { name: string; fields: readonly { name: string; kind: string; choices?: readonly string[] }[] }, at: number): OhRes {
    const G = OH.things, tidy = (s: string): string => s.trim().replace(/\s+/g, " "); if (!this.may(by, "set_up")) return { ok: false, why: "rights" }; const old = id ? this.sorts.find((y) => y.id === id) : undefined, name = tidy(x.name), rows: OhSortField[] = []; if (id && !old) return { ok: false, why: "not_found" }; if (!name) return { ok: false, why: "empty" };
    if (this.sorts.some((y) => y !== old && ohPlain(y.name) === ohPlain(name))) return { ok: false, why: "same" }; if (x.fields.length > G.fields_max) return { ok: false, why: "limit", limit: G.fields_max };
    for (const f of x.fields) {
      const n = tidy(f.name), c = f.kind === "choice" ? [...new Set((f.choices ?? []).map((y) => y.trim()).filter(Boolean))] : []; if (!(G.kinds as readonly string[]).includes(f.kind)) return { ok: false, why: "not_found" }; if (!n || (f.kind === "choice" && c.length < 2)) return { ok: false, why: "empty" };
      if (rows.some((y) => ohPlain(y.name) === ohPlain(n))) return { ok: false, why: "same" }; const was = old?.fields.find((y) => ohPlain(y.name) === ohPlain(n) && y.kind === f.kind); rows.push({ id: was?.id ?? this.id("d"), name: n, kind: f.kind as OhFieldKind, choices: c });
    }
    if (!old) { if (this.sorts.length >= G.sorts_max) return { ok: false, why: "limit", limit: G.sorts_max }; const n = this.id("r"); this.sorts.push({ id: n, name, fields: rows }); this.did(by, "sort_added", n, at); return { ok: true, id: n }; }
    old.name = name; old.fields = rows; for (const y of this.things) if (y.sort === id) y.said = Object.fromEntries(Object.entries(y.said).filter(([k, v]) => { const f = rows.find((z) => z.id === k); return f && (f.kind !== "choice" || f.choices.includes(v)); })); this.did(by, "sort_changed", id, at); return { ok: true, id };
  }
  removeSort(by: string, id: string, at: number): OhRes { if (!this.may(by, "set_up")) return { ok: false, why: "rights" }; const x = this.sorts.find((y) => y.id === id); if (!x) return { ok: false, why: "not_found" }; return this.things.some((y) => y.sort === id) ? { ok: false, why: "in_use" } : this.drop(this.sorts, x, by, "sort_removed", at); }
  /** Whoever answers tickets may keep them. said: by the field's number. */
  setThing(by: string, id: string, x: { sort: string; name: string; said: Readonly<Record<string, string>> }, at: number): OhRes {
    const G = OH.things; if (!this.may(by, "answer")) return { ok: false, why: "rights" }; const old = id ? this.things.find((y) => y.id === id) : undefined, sort = this.sorts.find((y) => y.id === (old ? old.sort : x.sort)), name = x.name.trim().replace(/\s+/g, " "), said: Record<string, string> = {}; if ((id && !old) || !sort) return { ok: false, why: "not_found" };
    if (!name) return { ok: false, why: "empty" }; if (this.things.some((y) => y !== old && y.sort === sort.id && ohPlain(y.name) === ohPlain(name))) return { ok: false, why: "same" };
    for (const f of sort.fields) { const v = (x.said[f.id] ?? "").trim(); if (!v) continue; if (!ohFits(f, v)) return { ok: false, why: f.kind === "day" ? "date" : "field", by: f.id }; said[f.id] = f.kind === "text" ? this.clean([...v].slice(0, G.text_max).join("")) : v; }
    if (!old) { if (this.things.length >= G.max) return { ok: false, why: "limit", limit: G.max }; const n = this.id("e"); this.things.push({ id: n, sort: sort.id, name: this.clean(name), said }); this.did(by, "thing_added", n, at); return { ok: true, id: n }; }
    old.name = this.clean(name); old.said = said; this.did(by, "thing_changed", id, at); return { ok: true, id };
  }
  /** Tickets about it stay as they are, only without it. */
  removeThing(by: string, id: string, at: number): OhRes { if (!this.may(by, "set_up")) return { ok: false, why: "rights" }; const x = this.things.find((y) => y.id === id); if (!x) return { ok: false, why: "not_found" }; for (const t of this.tickets) if (t.thing === id) delete t.thing; return this.drop(this.things, x, by, "thing_removed", at); }
  /** What a ticket is about; "" for nothing. For the team only. */
  about(by: string, id: string, thing: string, at: number): OhRes { const t = this.hand(by, id); if (typeof t === "string") return { ok: false, why: t }; if (thing && !this.things.some((y) => y.id === thing)) return { ok: false, why: "not_found" }; if ((t.thing ?? "") === thing) return { ok: true, id }; if (thing) t.thing = thing; else delete t.thing; t.steps.push({ at, by, what: "about", to: thing }); return { ok: true, id }; }
  /** The other tickets about the same record that this person may see, the newest first. */
  sameThing(by: string, id: string): string[] { const t = this.sees(by, id); return t?.thing ? this.tickets.filter((x) => x.id !== id && x.thing === t.thing && this.sees(by, x.id)).map((x) => x.id).reverse() : []; }
  // ---- a question that belongs to another business -------------------------------------------------------------------------
  /** Nothing leaves before the customer's yes. name: how the customer knows that business. */
  offer(by: string, id: string, to: string, name: string, at: number): OhRes {
    const t = this.hand(by, id); if (typeof t === "string") return { ok: false, why: t }; if (!spHas(this.tier, "outside_experts")) return { ok: false, why: "plan" }; if (!to || !name.trim()) return { ok: false, why: "empty" }; if (t.goes || t.main || this.tickets.some((x) => x.main === id)) return { ok: false, why: "step" };
    t.goes = { to, name: name.trim(), by, at }; t.steps.push({ at, by, what: "offered" }); return { ok: true, id };
  }
  takeOffer(by: string, id: string, at: number): OhRes { const t = this.hand(by, id); if (typeof t === "string") return { ok: false, why: t }; if (!t.goes) return { ok: false, why: "step" }; delete t.goes; t.steps.push({ at, by, what: "offer_back" }); return { ok: true, id }; }
  /** A yes gives what the other desk opens with, and solves this ticket; a no leaves everything here. */
  answerOffer(customer: string, id: string, yes: boolean, at: number): OhRes {
    const t = this.find(id); if (!t || t.customer !== customer || !t.goes || !this.isOpen(t)) return { ok: false, why: "not_found" }; const g = t.goes; delete t.goes; t.steps.push({ at, by: customer, what: yes ? "goes_yes" : "goes_no" }); if (!yes) return { ok: true, id };
    if (this.guided(t)) t.guide!.why = "solved"; this.end(t, customer, at); return { ok: true, id, goes: { to: g.to, text: t.text, lang: t.lang } };
  }
  // ---- a problem the business knows about ----------------------------------------------------------------------------------
  setKnown(by: string, id: string, x: { text: Record<string, string>; main?: string; brand?: string }, at: number): OhRes {
    const K = OH.known, main = x.main ?? "", m = main ? this.sees(by, main) : undefined; if (!this.may(by, "review")) return { ok: false, why: "rights" }; const old = id ? this.known.find((k) => k.id === id) : undefined; if (id && !old) return { ok: false, why: "not_found" };
    const text = Object.fromEntries(Object.entries(x.text).filter(([, v]) => v.trim()).map(([k, v]) => [k, [...v.trim()].slice(0, K.text_max).join("")])); if (!Object.keys(text).length) return { ok: false, why: "empty" };
    if (main && (!m || m.main || !this.isOpen(m))) return { ok: false, why: "not_found" }; if (main && !spHas(this.tier, "linked_tickets")) return { ok: false, why: "plan" }; const row = { text, main, brand: x.brand ?? "" };
    if (old) { Object.assign(old, row); this.did(by, "known_changed", id, at); return { ok: true, id }; } if (this.known.length >= K.max) return { ok: false, why: "limit", limit: K.max }; const n = this.id("n"); this.known.push({ id: n, ...row, at }); this.did(by, "known_added", n, at); return { ok: true, id: n };
  }
  dropKnown(by: string, id: string, at: number): OhRes { if (!this.may(by, "review")) return { ok: false, why: "rights" }; const x = this.known.find((k) => k.id === id); return x ? this.drop(this.known, x, by, "known_removed", at) : { ok: false, why: "not_found" }; }
  /** For the top of the help page of one brand, in the customer's language. */
  knownOn(brand: string, lang: string): { id: string; text: string; at: number }[] { return this.known.filter((k) => !k.brand || k.brand === brand).map((k) => ({ id: k.id, text: ohAnswerFor(k.text, lang, "") || Object.values(k.text)[0]!, at: k.at })); }
  /** The customer has it too: one ticket, tied to the main one, so the one answer reaches them as well. */
  meToo(customer: string, name: string, lang: string, known: string, at: number, brand?: string, country?: string): OhRes {
    const k = this.known.find((x) => x.id === known); if (!k) return { ok: false, why: "not_found" }; const r = this.open({ customer, name, way: "help_page", text: ohAnswerFor(k.text, lang, "") || Object.values(k.text)[0]!, lang, at, origin: `known:${known}:${customer}`, ...(brand ? { brand } : {}), ...(country ? { country } : {}) }), t = r.ok ? this.find(r.id!) : undefined; if (!t) return r;
    if (this.guided(t)) this.guideEnd(t, "joined", at); if (k.main && !t.main && this.isOpen(t) && t.customer === customer) { t.main = k.main; t.steps.push({ at, by: customer, what: "tied", to: k.main }); } return r;
  }
  /** Every day: solved tickets older than the business keeps, or than its plan holds, lose their names and words. A ticket keeps the time of the plan it
   *  was solved on, so moving down takes nothing away, and moving up gives more. */
  clear(at: number): { id: string; files: string[] }[] { const own = this.strict.keep_days, now = spLimit(this.tier, "history_months"), days = (t: OhTicket): number => { const was = t.keep === undefined ? now : t.keep, plan = was === null || now === null ? 0 : Math.max(was, now) * 31; return own && plan ? Math.min(own, plan) : own || plan; }; const old = (t: OhTicket): boolean => { const e = t.merged ? this.find(t.merged)! : t; return e.solved !== null && !this.isOpen(e) && days(e) > 0 && at - e.solved > days(e) * 1440; }; return this.tickets.filter((t) => !this.isOpen(t) && old(t) && !t.customer.startsWith("kept:")).map((t) => ({ id: t.id, files: this.blank(t, `kept:${t.id}`) })).concat(this.unbin((x) => at - x.at > OH.bin.days * 1440)); }

  // ---- a business's own reports, the days to come and advice ----------------------------------------------------------------
  /** The desk's own clock: that of its first opening hours. */
  private local(at: number): number { return at + this.hours[0]!.cal.offset; }
  private splitOf(t: OhTicket, by: OhSplit): string { const l = this.local(t.asked); return by === "helper" ? t.helper ?? "" : by === "hour" ? String(Math.floor((l % 1440) / 60)) : by === "weekday" ? String(((Math.floor(l / 1440) + 3) % 7) + 1) : by === "lang" ? t.lang.split("-")[0]! : by === "kind" ? this.firstKind(t) : t[by]; }
  /** What the customer asked about at first, also after it was passed to another team. */
  private firstKind(t: OhTicket): string { return t.steps.find((s) => s.was)?.was ?? t.kind; }
  /** Add a report (id empty) or change one. */
  setReport(by: string, id: string, x: { name: string; split: string; figures: string[]; every: string; to: string[] }, at: number): OhRes {
    const R = OH.reports; if (!this.may(by, "reports")) return { ok: false, why: "rights" }; if (!spHas(this.tier, "own_reports") || (x.every !== "" && !spHas(this.tier, "planned_reports"))) return { ok: false, why: "plan" }; const had = this.reports.find((r) => r.id === id); if (id && !had) return { ok: false, why: "not_found" };
    const figures = R.figures.filter((f) => x.figures.includes(f)), to = [...new Set(x.to)]; if (!x.name.trim() || !figures.length || (x.every !== "" && !to.length)) return { ok: false, why: "empty" }; if (!(R.splits as readonly string[]).includes(x.split) || !(R.every as readonly string[]).includes(x.every) || to.some((p) => !this.may(p, "reports"))) return { ok: false, why: "not_found" };
    if (this.reports.some((r) => r !== had && ohPlain(r.name) === ohPlain(x.name))) return { ok: false, why: "same" }; if (!had && this.reports.length >= R.max) return { ok: false, why: "limit", limit: R.max };
    const every = x.every as OhOwn["every"], r = { name: x.name.trim(), split: x.split as OhSplit, figures, every, to: every ? to : [], sent: every ? had?.every === every ? had.sent : this.ended(every, at)[1] : 0 };
    if (had) { Object.assign(had, r); this.did(by, "report_changed", id, at); return { ok: true, id }; } const made = this.id("r"); this.reports.push({ id: made, ...r }); this.did(by, "report_added", made, at); return { ok: true, id: made };
  }
  removeReport(by: string, id: string, at: number): OhRes { if (!this.may(by, "reports")) return { ok: false, why: "rights" }; const i = this.reports.findIndex((r) => r.id === id); if (i < 0) return { ok: false, why: "not_found" }; this.reports.splice(i, 1); this.did(by, "report_removed", id, at); return { ok: true, id }; }
  /** The rows of a time split one way, the most tickets first; hours and weekdays in their own order. */
  rows(by: string, split: OhSplit, from: number, to: number): OhRow[] | null {
    if (!this.may(by, "reports") || !spHas(this.tier, "own_reports")) return null; const m = new Map<string, OhRow>();
    for (const t of this.tickets) { if (t.asked < from || t.asked >= to) continue; const id = this.splitOf(t, split), r = m.get(id) ?? { id, tickets: 0, solved: 0, people: 0, first: 0, answered: 0, inTime: 0, again: 0, rated: 0, stars: 0 }, back = t.steps.some((s) => s.what === "opened_again"); m.set(id, r);
      r.tickets++; if (back) r.again++; if (t.answered !== null) { r.answered++; if (t.answered <= t.promise) r.inTime++; } if (t.stars !== null) { r.rated++; r.stars! += t.stars; }
      if (t.solved !== null) { r.solved++; if (!t.byAssistant && t.helper) { r.people++; if (t.passed === 0 && !back && !t.steps.some((s) => s.what === "back_in_line")) r.first++; } } }
    if (split === "helper") for (const r of m.values()) if (r.rated < OH.reports.smallest_group) r.stars = null;
    return [...m.values()].sort((a, b) => (split === "hour" || split === "weekday" ? Number(a.id) - Number(b.id) : b.tickets - a.tickets || (a.id < b.id ? -1 : 1)));
  }
  /** The last full week (Monday first) or month before now, as local days: from, to. */
  private ended(every: "week" | "month", at: number): [number, number] { const d = Math.floor(this.local(at) / 1440); if (every === "week") { const e = d - ((d + 3) % 7); return [e - 7, e]; } const x = new Date(d * 86_400_000), day = (m: number): number => Date.UTC(x.getUTCFullYear(), m, 1) / 86_400_000; return [day(x.getUTCMonth() - 1), day(x.getUTCMonth())]; }
  /** Planned reports whose time has ended and whose morning has come; each is given once, and not when there was nothing in it. */
  dueReports(at: number): { id: string; name: string; from: number; till: number; to: string[] }[] {
    const out: ReturnType<OwnHelpDesk["dueReports"]> = [], off = this.hours[0]!.cal.offset; if (!spHas(this.tier, "planned_reports")) return out;
    for (const r of this.reports) { if (!r.every) continue; const [a, b] = this.ended(r.every, at); if (b <= r.sent || this.local(at) < b * 1440 + this.hours[0]!.cal.open) continue; r.sent = b; const from = a * 1440 - off, till = b * 1440 - off, to = r.to.filter((p) => this.may(p, "reports")); if (to.length && this.tickets.some((t) => t.asked >= from && t.asked < till)) out.push({ id: r.id, name: r.name, from, till, to }); }
    return out;
  }
  /** The next days, from the same weekday of the last weeks. null: not this person, not this plan, or too few weeks yet. */
  forecast(by: string, at: number): OhForecast | null {
    const F = OH.forecast; if (!this.may(by, "reports") || !spHas(this.tier, "forecast") || !this.tickets.length) return null; const off = this.hours[0]!.cal.offset, today = Math.floor(this.local(at) / 1440), n = new Map<number, number>(), hours = new Array<number>(24).fill(0); let first = today;
    for (const t of this.tickets) { const l = this.local(t.asked), d = Math.floor(l / 1440); if (d < today) { first = Math.min(first, d); n.set(d, (n.get(d) ?? 0) + 1); if (d >= today - F.weeks * 7) hours[Math.floor((l % 1440) / 60)]!++; } }
    const weeks = Math.min(F.weeks, Math.floor((today - first) / 7)); if (weeks < F.min_weeks) return null; const shut = (d: number): boolean => { const x = new Date(d * 86_400_000).toISOString().slice(0, 10); return this.hours.every((h) => h.cal.holidays.includes(x)); }, days: OhDay[] = [];
    for (let i = 0; i < F.days; i++) { const day = today + i, past: number[] = []; for (let j = 1, k = 0; k < weeks; j++) { const d = day - 7 * j; if (d >= today) continue; k++; if (!shut(d)) past.push(n.get(d) ?? 0); }
      const sum = past.reduce((x, y) => x + y, 0), expected = past.length ? Math.ceil(sum / past.length) : 0, open = Math.max(...this.hours.map((h) => bizMinutes(h.cal, day * 1440 - off, (day + 1) * 1440 - off)));
      days.push({ day, expected, low: past.length ? Math.min(...past) : 0, high: past.length ? Math.max(...past) : 0, people: open ? Math.ceil((expected * F.minutes_each * 10_000) / (open * F.full_bp)) : 0, open: open > 0 }); }
    return { weeks, days, hour: hours.indexOf(Math.max(...hours)), have: this.people.length };
  }
  /** What the last tickets say about the set-up, each with its figures; never about how well a person works. */
  advice(by: string, at: number): OhAdvice[] | null {
    const A = OH.advice; if (!this.may(by, "reports") || !spHas(this.tier, "routing_advice")) return null; const out: OhAdvice[] = [], all = this.tickets.filter((t) => t.asked >= at - A.days * 1440 && t.asked <= at), first = (t: OhTicket): string => this.firstKind(t), add = (what: OhAdviceKind, n: number, of: number, id = "", team = ""): void => { out.push({ key: `${what}:${id}:${team}`, what, n, of, id, team }); };
    for (const k of this.kinds) { const solved = all.filter((t) => t.solved !== null && !t.byAssistant && first(t) === k.id); for (const m of this.teams) { const n = solved.filter((t) => t.team === m.id).length; if (m.id !== k.team && n >= A.min && n * 10_000 >= solved.length * A.team_bp) add("team", n, solved.length, k.id, m.id); } }
    const general = all.filter((t) => first(t) === "").length; if (general >= A.min && general * 10_000 >= all.length * A.general_bp) add("general", general, all.length);
    for (const m of this.teams) { const own = all.filter((t) => t.team === m.id), cal = this.hours.find((h) => h.id === m.hours)!.cal, n = own.filter((t) => bizMinutes(cal, t.asked, t.asked + 1) === 0).length; if (n >= A.min && n * 10_000 >= own.length * A.outside_bp) add("hours", n, own.length, "", m.id); }
    const speak = new Set(this.people.flatMap((p) => p.langs.map((l) => l.split("-")[0]!))), said = new Map<string, number>(); for (const t of all) { const l = t.lang.split("-")[0]!; if (!speak.has(l)) said.set(l, (said.get(l) ?? 0) + 1); } for (const [l, n] of said) if (n >= A.min) add("lang", n, all.length, l);
    for (const r of this.ready) if (r.used >= A.ready_used && !this.articles.some((a) => Object.values(a.title).some((x) => ohPlain(x) === ohPlain(r.title)))) add("article", r.used, 0, r.id);
    const F = A.first_time, late = this.tickets.filter((t) => t.solved !== null && !t.byAssistant && t.solved > at - F.days * 1440 && t.solved <= at);
    for (const by of ["country", "lang"] as const) {
      const m = new Map<string, OhTicket[]>(); for (const t of late) { const k = by === "lang" ? t.lang.split("-")[0]! : t.country ?? ""; if (!k) continue; const l = m.get(k); if (l) l.push(t); else m.set(k, [t]); }
      for (const [k, l] of m) { const bad = l.filter((t) => !this.firstTime(t)); if (l.length < F.min_solved || F.goal_bp - Math.floor(((l.length - bad.length) * 10_000) / l.length) <= F.fall_bp) continue; const n = new Map<string, number>(); for (const t of bad) n.set(first(t), (n.get(first(t)) ?? 0) + 1); add("first", bad.length, l.length, `${by}:${k}`, [...n].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0]![0]); }
    }
    return out.filter((x) => !this.hushed.some((h) => h.key === x.key && h.until > at)).sort((a, b) => b.n - a.n || (a.key < b.key ? -1 : 1));
  }
  /** Yes to advice about a team: that kind of question goes there from now on. The other advice is done by hand. */
  useAdvice(by: string, key: string, at: number): OhRes { const x = this.advice(by, at)?.find((y) => y.key === key && y.what === "team"), k = this.kinds.find((y) => y.id === x?.id); return x && k ? this.setKind(by, k.id, { name: k.name, team: x.team, words: k.words }, at) : { ok: false, why: "not_found" }; }
  /** No: not said again for a while. */
  hush(by: string, key: string, at: number): OhRes { if (!this.advice(by, at)?.some((x) => x.key === key)) return { ok: false, why: "not_found" }; const i = this.hushed.findIndex((h) => h.key === key); if (i >= 0) this.hushed.splice(i, 1); this.hushed.push({ key, until: at + OH.advice.hush_days * 1440 }); return { ok: true }; }
  // ---- trying changes on a practice copy ----------------------------------------------------------------------------------
  /** The set-up that decides where a ticket goes: what a practice copy holds. */
  private parts(): OhParts { return structuredClone({ hours: this.hours, teams: this.teams, kinds: this.kinds, rules: this.rules, people: this.people.map((p) => ({ id: p.id, teams: p.teams, langs: p.langs, brands: p.brands ?? null, knows: p.knows ?? null })) }); }
  /** These parts become the set-up; a rule keeps how often it ran, and one whose ready answer is gone is switched off. */
  private giveParts(from: OhParts, only: readonly string[] | null = null): void {
    const x = structuredClone(from), runs = new Map(this.rules.map((r) => [r.id, r.runs]));
    for (const r of x.rules) { r.runs = runs.get(r.id) ?? r.runs; if ((r.then === "ready_answer" && !this.ready.some((a) => a.id === r.value)) || (r.then === "label" && !this.labels.some((l) => l.id === r.value))) r.on = false; }
    this.hours.splice(0, this.hours.length, ...x.hours); this.teams.splice(0, this.teams.length, ...x.teams); this.kinds.splice(0, this.kinds.length, ...x.kinds); this.rules.splice(0, this.rules.length, ...x.rules);
    for (const y of x.people) { const p = this.person(y.id); if (!p || (only && !only.includes(y.id))) continue; p.teams = y.teams; p.langs = y.langs; if (y.brands?.length) p.brands = y.brands; else delete p.brands; if (y.knows?.length) p.knows = y.knows; else delete p.knows; }
  }
  /** A desk with the changed set-up and no ticket in it. */
  private tryDesk(): OwnHelpDesk {
    const P = this.practice!, d = new OwnHelpDesk(this.tier, { id: "", name: "", langs: [] }, { team: "", hours: "", offset: 0 }, this.mask, this.newRef); d.people.splice(0, 1, ...structuredClone(this.people)); d.roles.push(...structuredClone(this.roles)); d.ready.push(...structuredClone(this.ready)); d.times.push(...structuredClone(this.times)); d.strict = this.strict; d.n = P.n; d.rules.push(...P.set.rules); d.giveParts(P.set); return d;
  }
  private noTry(by: string): OhRes | null { return !this.may(by, "set_up") ? { ok: false, why: "rights" } : !spHas(this.tier, "try_changes") ? { ok: false, why: "plan" } : null; }
  /** The copy as a desk to look at and to change with the same steps; what is changed on it is kept on the copy only. */
  tryView(): OwnHelpDesk | null {
    if (!this.practice) return null; const steps = OH.practice.steps as readonly string[];
    return new Proxy(this.tryDesk(), { get: (d, k) => (k === "tryRule" ? this.tryRule.bind(this) : typeof k === "string" && steps.includes(k) ? (by: string, ...a: unknown[]) => { const n = k === "setHours" || k === "addPerson" ? a.length - (typeof a.at(-1) === "string" ? 2 : 1) : a.length - 1; return this.tryStep(by, k, [...a.slice(0, n), ...a.slice(n + 1)], a[n] as number); } : Reflect.get(d, k)) });
  }
  /** A new copy of the set-up as it is now; an older copy is left. */
  tryStart(by: string, at: number): OhRes { const bad = this.noTry(by); if (bad) return bad; this.practice = { by, at, tried: false, base: this.parts(), set: this.parts(), n: this.n }; this.did(by, "try_started", "", at); return { ok: true }; }
  /** One change on the copy, under the same rules as on the desk itself. The time comes last; setHours may name the hours too. */
  tryStep(by: string, step: string, args: readonly unknown[], at: number): OhRes {
    const bad = this.noTry(by); if (bad) return bad; if (!this.practice || !(OH.practice.steps as readonly string[]).includes(step)) return { ok: false, why: "step" };
    const d = this.tryDesk(), go = (d as unknown as Record<string, (...a: unknown[]) => OhRes>)[step]!, r = step === "setHours" ? d.setHours(by, args[0] as string, args[1] as Omit<BizCalendar, "id">, at, args[2] as string | undefined) : go.call(d, by, ...structuredClone(args), at);
    if (r.ok) Object.assign(this.practice, { set: d.parts(), n: d.n, tried: false }); return r;
  }
  tryStop(by: string, at: number): OhRes { if (!this.may(by, "set_up")) return { ok: false, why: "rights" }; if (!this.practice) return { ok: false, why: "not_found" }; this.practice = null; this.did(by, "try_left", "", at); return { ok: true }; }
  /** What is different on the copy: which part, which one of it, and how. */
  tryChanges(): OhChange[] {
    const P = this.practice, out: OhChange[] = []; if (!P) return out;
    for (const part of ["people", "teams", "hours", "kinds", "rules"] as const) {
      const was = P.base[part] as { id: string }[], now = P.set[part] as { id: string }[];
      for (const x of now) { const old = was.find((y) => y.id === x.id); if (!old || ohBare(old) !== ohBare(x)) out.push({ part, id: x.id, how: old ? "changed" : "added" }); } for (const x of was) if (!now.some((y) => y.id === x.id)) out.push({ part, id: x.id, how: "removed" });
    }
    return out;
  }
  /** Where this past ticket would go with this set-up, and what the customer would be told. */
  private would(t: OhTicket): { team: string; urgent: boolean; wait: number; nobody: boolean; kept: boolean; right: boolean } {
    let kind = this.kindOf(t.text), team = this.kinds.find((k) => k.id === kind)?.team ?? this.teams[0]!.id, urgent = false;
    for (const r of this.rules) { if (!r.on || r.when !== "opened" || !this.ruleFits(r, { ...t, kind, team }, t.asked)) continue; if (r.then === "team") { team = r.value; if (this.kinds.find((k) => k.id === kind)?.team !== team) kind = ""; } else if (r.then === "urgent") urgent = true; }
    const promise = this.promiseFor(team, t.asked, t.customer, t.country), p = t.helper ? this.person(t.helper) : undefined;
    return { team, urgent, wait: promise - t.asked, nobody: !this.who({ ...t, team, kind, kept: false }).length, kept: t.answered !== null && t.answered <= promise, right: t.solved !== null && !!p && (this.teams.some((m) => m.id === t.team) ? team === t.team : p.teams.includes(team)) };
  }
  /** The past tickets of the desk through the set-up of now and through the copy. Writes nothing to any ticket. */
  tryRun(by: string, at: number): OhTrial | OhRes {
    const bad = this.noTry(by), Q = OH.practice; if (bad || !this.practice) return bad ?? { ok: false, why: "step" };
    const all = this.tickets.filter((t) => t.text && t.asked >= at - Q.days * 1440 && t.asked <= at).slice(-Q.max), d = this.tryDesk(), pairs = all.map((t) => ({ t, a: this.would(t), b: d.would(t) })), n = all.length;
    const sums = (i: "a" | "b"): OhTried => { const f = (k: keyof OhTried): number => pairs.reduce((x, p) => x + Number(p[i][k]), 0); return { right: f("right"), kept: f("kept"), nobody: f("nobody"), urgent: f("urgent"), wait: n ? Math.floor((2 * f("wait") + n) / (2 * n)) : 0 }; };
    const good = (x: { nobody: boolean; right: boolean; kept: boolean }): number => (x.nobody ? 0 : 4) + (x.right ? 2 : 0) + (x.kept ? 1 : 0), better = pairs.filter((p) => good(p.b) > good(p.a)).map((p) => p.t.id), worse = pairs.filter((p) => good(p.b) < good(p.a)).map((p) => p.t.id); this.practice.tried = true; this.practice.nobody = pairs.some((p) => p.b.nobody && !p.a.nobody);
    return { of: n, solved: all.filter((t) => t.solved !== null && t.helper && this.person(t.helper)).length, answered: all.filter((t) => t.answered !== null).length, moved: pairs.filter((p) => p.a.team !== p.b.team).length, now: sums("a"), then: sums("b"), better: better.length, worse: worse.length, good: better.slice(-Q.show), bad: worse.slice(-Q.show) };
  }
  /** From one set-up to another, only while the desk still is what the first one says; what somebody changed meanwhile is never lost. */
  private swap(was: OhParts, to: OhParts, at: number): OhRes | null {
    const now = this.parts(), one = (x: OhParts, id: string): string => ohBare(x.people.find((p) => p.id === id) ?? null), moved = to.people.filter((p) => one(was, p.id) !== ohBare(p)).map((p) => p.id);
    if ((["hours", "teams", "kinds", "rules"] as const).some((k) => ohBare(now[k]) !== ohBare(was[k])) || moved.some((id) => this.person(id) && one(now, id) !== one(was, id))) return { ok: false, why: "changed_since" };
    this.giveParts(to, moved); this.settle(at); return null;
  }
  /** People and tickets never point at a team or a kind that is gone. An open ticket goes to the team its question belongs to now. */
  private settle(at: number): void {
    const has = (rows: readonly { id: string }[], id: string): boolean => rows.some((x) => x.id === id), home = this.teams[0]!.id;
    for (const p of this.people) { p.teams = p.teams.filter((x) => has(this.teams, x)); if (!p.teams.length) p.teams = [home]; if (p.knows) { p.knows = p.knows.filter((x) => has(this.kinds, x)); if (!p.knows.length) delete p.knows; } }
    for (const t of this.tickets) {
      if (t.kind && !has(this.kinds, t.kind)) t.kind = ""; if (!this.isOpen(t)) continue;
      if (!has(this.teams, t.team)) { t.team = this.kinds.find((k) => k.id === t.kind)?.team ?? home; t.steps.push({ at, by: "desk", what: "moved", to: t.team }); } for (const a of t.asks) if (!a.answer && !a.person && !has(this.teams, a.team)) a.team = t.team;
      const p = t.helper ? this.person(t.helper) : undefined; if (p && !t.kept && (!p.teams.includes(t.team) || (p.brands && !p.brands.includes(t.brand)))) this.free(t, at, "helper_left");
    }
  }
  /** The copy becomes the set-up, after it was tried. What was there before is kept, so it can come back. */
  goLive(by: string, at: number): OhRes {
    const bad = this.noTry(by), P = this.practice; if (bad) return bad; if (!P) return { ok: false, why: "step" }; if (!this.tryChanges().length) return { ok: false, why: "empty" }; if (!P.tried) return { ok: false, why: "not_tried" }; if (P.nobody) return { ok: false, why: "nobody" };
    const old = this.parts(), no = this.swap(P.base, P.set, at); if (no) return no; this.n = Math.max(this.n, P.n); this.practice = null; this.before = { by, at, old, went: this.parts() }; this.did(by, "went_live", "", at); return { ok: true };
  }
  takeBack(by: string, at: number): OhRes { if (!this.may(by, "set_up")) return { ok: false, why: "rights" }; if (!this.before) return { ok: false, why: "not_found" }; const no = this.swap(this.before.went, this.before.old, at); if (no) return no; this.before = null; this.did(by, "taken_back", "", at); return { ok: true }; }

  /** What the month used, for the plan page and the owner's notice. */
  used(at: number, monthStart: number): Partial<Record<SpLimit, number>> { const m = this.tickets.filter((t) => t.asked >= monthStart && t.asked <= at); return { helpers: this.people.length, tickets_a_month: m.length, assistant_solves_a_month: m.filter((t) => t.byAssistant).length, teams: this.teams.length, calendars: this.hours.length, ready_answers: this.ready.length, articles: this.articles.length, rules: this.rules.length + this.guides.length, brands: new Set(this.tickets.map((t) => t.brand)).size }; }
  /** Everything the business wrote and received, for the owner, on every plan. */
  takeData(by: string, at: number): { made: number; basics: OhBasics; known: OhKnown[]; sorts: OhSort[]; things: OhThing[]; blocks: OhBlock[]; links: OhLink[]; pages: OhPage[]; binned: OhBinned[]; quicks: OhQuick[]; hours: OhHours[]; teams: OhTeam[]; people: OhPerson[]; kinds: OhKind[]; ready: OhReady[]; articles: OhArticle[]; rules: OhRule[]; guides: OhGuide[]; tickets: OhTicket[]; reports: OhOwn[]; times: OhTime[]; views: OhView[]; partners: OhPartner[]; labels: OhLabel[]; fields: OhField[]; sections: OhSection[]; breaks: OhLabel[]; whys: OhLabel[]; marks: OhLabel[]; starts: OhStart[] } | null { if (!this.may(by, "take_data")) return null; if (this.strict.second_person) { const i = this.waits.findIndex((w) => w.what === "take_data" && w.by === by && w.yes !== "" && w.till >= at); if (i < 0) return null; this.waits.splice(i, 1); } this.did(by, "data_taken", "", at); return structuredClone({ made: at, basics: this.basics, known: this.known, sorts: this.sorts, things: this.things, blocks: this.blocks, links: this.links, pages: this.pages, binned: this.binned, quicks: this.quicks, hours: this.hours, teams: this.teams, people: this.people, kinds: this.kinds, ready: this.ready, articles: this.articles, rules: this.rules, guides: this.guides, tickets: this.tickets, reports: this.reports, times: this.times, views: this.views, partners: this.partners, labels: this.labels, fields: this.fields, sections: this.sections, breaks: this.breaks, whys: this.whys, marks: this.marks, starts: this.starts }); }
  /** What a customer sees of their own ticket: no notes, no reasons between staff, no other customer. */
  /** How the search for a person stands for this ticket, for the ring round the business's logo (chat register, identity.finding). "": nothing is
   *  being looked for and nobody is there now, so the page says only the promised time. Never says somebody is there who is not. */
  finding(id: string, at: number): { state: string; name?: string; team?: string; opens?: number } {
    const t = this.find(id); if (!t) return { state: "" }; if (!this.isOpen(t)) return { state: "solved" }; if (this.later(t, at) || this.guided(t)) return { state: "" };
    const cal = this.of(t).cal, p = t.helper ? this.person(t.helper) : undefined, nobody = (): { state: string; opens?: number } => (bizMinutes(cal, at, at + 1) === 0 ? { state: "closed", opens: bizAdd(cal, at, 1) - 1 } : { state: "" });
    if (p) return p.lost !== undefined ? { state: "back", name: p.name } : !p.online ? nobody() : { state: !t.messages.some((m) => m.from === "helper" && m.who === p.id) ? "reading" : t.kept ? "supervisor" : "online", name: p.name };
    if (!this.who(t).some((x) => x.online && x.lost === undefined)) return nobody(); const last = t.steps[t.steps.length - 1]!;
    if (last.what === "back_in_line" && last.why === "helper_lost") { const g = t.steps.filter((s) => s.what === "given" && s.to).pop(), name = g ? this.person(g.to!)?.name ?? "" : ""; if (name) return { state: "lost", name }; }
    if (last.what === "passed") return { state: "team", team: this.teams.find((m) => m.id === t.team)?.name ?? "" }; return { state: this.line(t.team, at)[0] === t ? "next" : "looking" };
  }
  forCustomer(customer: string, id: string): { ref: string; step: OhStep; /** No rating is asked for. */ norate?: true; /** Who else sees it; the username only to the customer and to that person. */ with?: { name: string; yes: boolean; left?: true; as?: string }[]; /** The number of the ticket it was put together with. */ merged?: string; helper: string; promise: number; /** The time their helper promised themself. */ word?: number; /** When they hear something again. */ again?: number; /** The time they chose. */ time?: number; /** The step in front of them; step "": all done, is it solved? */ guide?: { step: string; ask: boolean; did: string[]; of: number; on?: number; noes?: number[] }; /** Questions the helper asks them to fill in. */ form?: { name: string; asks: OhAskIt[] }; /** Another business their question may go to, and the only words that go. */ goes?: { name: string; text: string }; /** The assistant stopped and a person comes. */ handed?: true; messages: OhMessage[] } | null { const t = this.find(id); if (!t || !this.theirs(t, customer)) return null; const within = (t.with ?? []).filter((w) => w.name || customer === t.customer).map((w) => ({ name: w.name, yes: w.yes, ...(w.left ? { left: w.left } : {}), ...(customer === t.customer || customer === w.who ? { as: w.as } : {}) })); return { ref: t.ref, step: t.step, ...(t.norate && t.stars === null ? { norate: true as const } : {}), ...(within.length ? { with: within } : {}), ...(t.merged ? { merged: this.find(t.merged)!.ref } : {}), helper: t.helper ? this.person(t.helper)?.name ?? "" : "", promise: t.promise, ...(t.word ? { word: t.word.until } : {}), ...(t.due && this.isOpen(t) && !t.due.told ? { again: t.due.at } : {}), ...(t.time?.who && t.step === "waiting" ? { time: t.time.at } : {}), ...(this.guided(t) ? { guide: { step: this.guideStep(t) ? this.guideText(this.guideStep(t)!, t.lang) : "", ask: this.guideStep(t)?.ask ?? true, did: [...t.guide!.did], of: t.guide!.of, ...(t.guide!.on === undefined ? {} : { on: t.guide!.on }), ...(t.guide!.noes ? { noes: [...t.guide!.noes] } : {}) } } : t.guide?.why && t.step === "waiting" ? { handed: true as const } : {}), ...(t.customer === customer && t.form && t.form.done === undefined && this.isOpen(t) ? { form: { name: t.form.name, asks: structuredClone(t.form.asks) } } : {}), ...(t.customer === customer && t.goes && this.isOpen(t) ? { goes: { name: t.goes.name, text: t.text } } : {}), messages: t.messages.filter((m) => m.from !== "note" && (!m.file || m.from === "customer" || ohSeen(m.file))).map((m) => ({ ...m })) }; }
}
/** The stricter rules, all off unless said. */
/** A part of the set-up in one line, whatever the order of its fields; how often a rule ran is no change. */
const ohBare = (x: unknown): string => JSON.stringify(x, (k, v: unknown) => (k === "runs" ? undefined : v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
export const ohStrict = (x: Partial<OhStrict> = {}): OhStrict => ({ look_reason: !!x.look_reason, second_person: !!x.second_person, hide_numbers: !!x.hide_numbers, no_assistant: !!x.no_assistant, warn: !!x.warn, keep_days: x.keep_days ?? 0 });
/** Long numbers (accounts, phones, papers) hidden; a date stays. */
export const ohHide = (s: string): string => s.replace(/((?<!\p{Nd})(?:19|20)[0-9]{2}-[0-9]{2}-[0-9]{2}(?!\p{Nd}))|\p{Nd}(?:[ ().\u00a0-]?\p{Nd}){7,}/gu, (m, day?: string) => (day ? m : "••••"));
/** A short mark of a text, so the same one sent twice joins once; the words themselves are never in it. */
export function ohMark(s: string): string { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0; return h.toString(16).padStart(8, "0"); }
/** Hours that open at least once a week; a team with no hours could promise nothing. */
export function ohOpens(cal: Omit<BizCalendar, "id">): boolean { return cal.days.length > 0 && cal.days.every((d) => Number.isInteger(d) && d >= 1 && d <= 7) && new Set(cal.days).size === cal.days.length && Number.isInteger(cal.open) && Number.isInteger(cal.close) && cal.open >= 0 && cal.close <= 1440 && cal.close > cal.open && cal.holidays.every(ohDate); }
/** A real day, written year-month-day. */
export const ohDate = (x: string): boolean => /^\d{4}-\d\d-\d\d$/.test(x) && new Date(`${x}T00:00:00Z`).toJSON()?.slice(0, 10) === x;
