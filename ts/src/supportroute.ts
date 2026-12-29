/** LynkSupport's routing: right person, first time (SUPPORT, owner locked 2026-12-25). The rules live only in catalog/support.v1.json;
 *  core/support_route.py is the reference and contract/vectors/support-route.v1.json proves both agree. A ticket is offered only to
 *  someone who has the skill and the right to solve its issue; being free is never enough. Names here start with sr. */
import { SUPPORT_RULES, SUPPORT_REGIONS } from "./support.generated.js";
import { bizMinutes } from "./bizcal.js";
import type { BizCalendar } from "./bizcal.js";

const SRR = SUPPORT_RULES.routing;
export type SrStep = (typeof SRR.steps)[number];
export type SrStops = (typeof SRR.stops)[number];
export type SrIssueId = (typeof SRR.issues)[number]["id"];
export interface SrIssue { id: string; topic: string; skill: string; service?: string; right?: string; needs?: readonly string[] }
export interface SrHelper { id: string; desk: string; langs: readonly string[]; load: number; last: number; hard?: number; wins_bp?: number; country?: string; region?: string | null;
  /** Absent: they know the issues of their own desk. */ skills?: readonly string[]; /** Absent: every right of their desk. */ rights?: readonly string[]; /** Accounts of people they know. */ knows?: readonly string[]; /** New or changed issues they practised. */ refreshed?: readonly string[] }
export interface SrTicket { account: string; desk: string; skill: string; right: string | null; country: string; region: string | null; lang: string; hard?: boolean; before?: string; about?: readonly string[]; /** Its issue is new or changed: only someone who practised it. */ fresh?: string }

export const srIssue = (id: string | undefined): SrIssue | undefined => (id ? (SRR.issues as readonly SrIssue[]).find((i) => i.id === id) : undefined);
export const srFamily = (service: string): string | undefined => Object.entries(SRR.families).find(([, s]) => (s as readonly string[]).includes(service))?.[0];
export const srRegion = (country: string): string | null => Object.entries(SUPPORT_REGIONS).find(([, list]) => (` ${list} `).includes(` ${country} `))?.[0] ?? null;
/** What a helper must have: the issue's skill, else the topic's, else the service family's (or the topic's own name), and a right. */
export function srNeeds(topic: string, service = "", issue?: string): { skill: string; right: string | null } {
  const i = srIssue(issue); return { skill: i?.skill || (SRR.topic_skill as Readonly<Record<string, string>>)[topic] || srFamily(service) || topic, right: i?.right ?? null };
}
/** A buyer's order is the shop's first. "shop": ask it now; "wait": it still has time, until this minute; "ours": LynkOmni helps. */
export function srShopFirst(topic: string, side: string, asks: string, asked: number | null, at: number): ["shop" | "wait" | "ours", number | null] {
  const x = SRR.shop_first; if (topic !== x.topic || side !== x.side || asks !== x.asks) return ["ours", null]; if (asked === null) return ["shop", null];
  const until = asked + x.days * 1440; return at < until ? ["wait", until] : ["ours", null];
}
export interface SrTalk { who: string; at: number }
export interface SrBusy { who: string; from: number; to: number }
export function srFreeAt(who: string, t: number, taken: readonly SrTalk[] = [], busy: readonly SrBusy[] = []): boolean {
  const n = SRR.choose_time.minutes; return !taken.some((b) => b.who === who && Math.abs(b.at - t) < n) && !busy.some((b) => b.who === who && b.from < t + n && b.to > t);
}
/** The minutes a person can choose for a talk: inside the opening hours of the next days, far enough ahead, and with at least one of `who`
 *  free. taken: talks already chosen; busy: what else they have (LynkBooking's own bookings). */
export function srFreeTimes(cal: BizCalendar, at: number, who: readonly string[], taken: readonly SrTalk[] = [], busy: readonly SrBusy[] = []): number[] {
  const x = SRR.choose_time, n = x.minutes, first = Math.floor((at + cal.offset) / 1440), out: number[] = [];
  for (let d = first; d <= first + x.days; d++) for (let m = cal.open; m <= cal.close - n; m += x.step) { const t = d * 1440 + m - cal.offset; if (t >= at + x.ahead_minutes && bizMinutes(cal, t, t + n) === n && who.some((w) => srFreeAt(w, t, taken, busy))) out.push(t); }
  return out;
}
/** Skill and right, and none of the people a ticket is closed to. */
export function srCanSolve(t: SrTicket, h: Pick<SrHelper, "id" | "desk" | "skills" | "rights" | "knows" | "refreshed">): boolean {
  if (t.about?.includes(h.id) || t.account === h.id || h.knows?.includes(t.account)) return false;
  if (t.fresh && !h.refreshed?.includes(t.fresh)) return false;
  if (h.skills === undefined ? h.desk !== t.desk : !h.skills.includes(t.skill)) return false;
  return !t.right || h.rights === undefined || h.rights.includes(t.right);
}
/** The helper and the step that found them; no helper and "lead" when nobody can solve it now. */
export function srChoose(t: SrTicket, helpers: readonly SrHelper[]): { helper: string | null; step: SrStep } {
  const ok = helpers.filter((h) => srCanSolve(t, h)); if (ok.length === 0) return { helper: null, step: "lead" };
  if (t.before && ok.some((h) => h.id === t.before)) return { helper: t.before, step: "same_helper" };
  const speak = ok.filter((h) => h.langs.includes(t.lang));
  const steps: [SrStep, SrHelper[]][] = [["country", speak.filter((h) => !!h.country && h.country === t.country)], ["region", speak.filter((h) => !!h.region && h.region === t.region)], ["any_country", speak], ["translation", ok]];
  const [step, some] = steps.find(([, x]) => x.length > 0)!;
  const best = [...some].sort((a, b) => a.load - b.load || (t.hard ? (a.hard ?? 0) - (b.hard ?? 0) : 0) || (b.wins_bp ?? 0) - (a.wins_bp ?? 0) || a.last - b.last || (a.id < b.id ? -1 : 1))[0]!;
  return { helper: best.id, step };
}
/** The order inside a line: urgent, a promise about to be missed (soonest first), support level, how much it stops the person, then who asked first. */
export interface SrOrder { fast: boolean; risk: boolean; promise: number; level: string; stops?: SrStops; asked: number; n: number }
export function srOrder(a: SrOrder, b: SrOrder): number {
  const L = SUPPORT_RULES.levels as readonly string[], s = (x: SrOrder): number => SRR.stops.indexOf(x.stops ?? "question");
  return Number(b.fast) - Number(a.fast) || Number(b.risk) - Number(a.risk) || (a.risk ? a.promise - b.promise : 0) || L.indexOf(b.level) - L.indexOf(a.level) || s(a) - s(b) || a.asked - b.asked || a.n - b.n;
}
