/** Which plan a company has, in the app that is sold. LynkOmni's side (services/mail_plans.py) keeps the plan and takes the money; here it is asked, remembered and lived by. When that side can't be reached, everything goes on as it was:
 *  nobody loses mail because of a line that is down. A plan that got smaller deletes nothing: the mailboxes over the limit can be read, and wait with sending until the company has chosen which ones go on. */
import { one, shape, type Row, type Sql } from "./store.js"; import { MailError } from "./wrong.js";
export type Level = 0 | 1 | 2 | 3; export type Period = "month" | "year";
export interface PlanWish { tier: Level; period: Period; boxes: number; domains: number }
/** What LynkOmni says. Times are seconds there and milliseconds here. `n` only grows. */
export interface PlanSaid extends PlanWish { until: number; trial: boolean; /** The paid time is over and the payment is tried again. */ late: boolean; tried: boolean; next: PlanWish | null; n: number }
export interface PlanPrices { month: number[]; boxes: number[]; extra_box: (number | null)[]; most_boxes: (number | null)[]; domains: number[]; extra_domain: (number | null)[]; most_domains: (number | null)[]; year_months: number; trial_tier: number }
export type PlanChange = { state: "pay"; cents: number; link: string } | { state: "done"; plan: PlanSaid } | { state: "later"; from: number; plan: PlanSaid };
/** Why LynkOmni says no, in its own short words. */ export const PLAN_NO = ["trial_used", "no_prices", "pay_away", "over_boxes", "over_domains", "wrong"] as const;
export interface PlanHouse { plan(company: string): Promise<{ plan: PlanSaid; prices: PlanPrices | null }>; try(company: string): Promise<PlanSaid>; change(company: string, w: PlanWish): Promise<PlanChange> }
const DAY = 86_400_000, need = (ok: unknown, code: string, x = ""): void => { if (!ok) throw new MailError(code, x); };
export const FREE_PLAN: PlanSaid = { tier: 0, period: "month", boxes: 1, domains: 0, until: 0, trial: false, late: false, tried: false, next: null, n: 0 };
/** How long a paid plan goes on without a new word from LynkOmni after its time is over. */ export const PATIENT = 30 * DAY; /** How often the plan is asked for by itself. */ export const PLAN_AGAIN = 6 * 3_600_000;
const whole = (n: unknown): n is number => Number.isSafeInteger(n) && (n as number) >= 0, wish = (x: unknown): PlanWish | null => { const w = x as PlanWish | null; return w && [0, 1, 2, 3].includes(w.tier) && ["month", "year"].includes(w.period) && whole(w.boxes) && whole(w.domains) ? { tier: w.tier, period: w.period, boxes: w.boxes, domains: w.domains } : null; };
/** Reads what came over the line. Anything that isn't a whole plan is no plan. */
export function readPlan(x: unknown): PlanSaid | null { const p = x as PlanSaid | null, w = wish(p); if (!p || !w || !whole(p.until) || p.until > 1e11 || !whole(p.n) || p.n < 1 || typeof p.trial !== "boolean" || typeof p.late !== "boolean" || typeof p.tried !== "boolean" || p.next !== null && !wish(p.next)) return null; return { ...w, until: p.until * 1000, trial: p.trial, late: p.late, tried: p.tried, next: p.next ? wish(p.next) : null, n: p.n }; }
export function readPrices(x: unknown): PlanPrices | null { const p = x as PlanPrices | null, four = (l: unknown, free = false): boolean => Array.isArray(l) && l.length === 4 && l.every((n) => whole(n) || free && n === null); return p && four(p.month) && four(p.boxes) && four(p.domains) && four(p.extra_box, true) && four(p.most_boxes, true) && four(p.extra_domain, true) && four(p.most_domains, true) && whole(p.year_months) && whole(p.trial_tier) && p.trial_tier < 4 ? p : null; }
/** Every line of a bill, worked out here the same way as in services/mail_plans.py, so that a price shows while somebody is still choosing. What is paid is always LynkOmni's own figure. Null: this plan can't hold that many. */
export function billOf(p: PlanPrices, w: PlanWish): { lines: { what: "plan" | "box" | "domain"; count: number; cents: number }[]; cents: number } | null {
  const t = w.tier, times = w.period === "year" ? p.year_months : 1, lines: { what: "plan" | "box" | "domain"; count: number; cents: number }[] = [{ what: "plan", count: 1, cents: p.month[t]! * times }];
  for (const [what, have, held, most, each] of [["box", w.boxes, p.boxes, p.most_boxes, p.extra_box], ["domain", w.domains, p.domains, p.most_domains, p.extra_domain]] as const) { const extra = Math.max(0, have - held[t]!); if (most[t] !== null && have > most[t]! || extra && each[t] === null) return null; if (extra) lines.push({ what, count: extra, cents: extra * each[t]! * times }); }
  return { lines, cents: lines.reduce((n, l) => n + l.cents, 0) };
}
export class PlanBook {
  constructor(private s: Sql) { shape(s, "plan", [["CREATE TABLE plan (one INTEGER PRIMARY KEY CHECK (one = 1), said TEXT NOT NULL, n INTEGER NOT NULL, asked INTEGER NOT NULL DEFAULT 0, prices TEXT NOT NULL DEFAULT '')", "CREATE TABLE plan_keeps (mailbox TEXT PRIMARY KEY)"]]); }
  private row(): (Row & { said: string; n: number; asked: number; prices: string }) | undefined { return one(this.s, "SELECT * FROM plan WHERE one = 1"); }
  /** Only a company of the sold app has a plan. One of our own has none and no limits. */
  born(now: number): void { this.s.run("INSERT INTO plan (one, said, n, asked) VALUES (1, ?, 0, ?) ON CONFLICT (one) DO NOTHING", JSON.stringify(FREE_PLAN), now - PLAN_AGAIN); }
  said(): PlanSaid | null { const r = this.row(); return r ? JSON.parse(r.said) as PlanSaid : null; }
  prices(): PlanPrices | null { const r = this.row(); return r?.prices ? JSON.parse(r.prices) as PlanPrices : null; }
  /** An older word never beats a newer one. */
  keep(p: PlanSaid, prices: PlanPrices | null, now: number): boolean { const r = this.row(); if (!r) return false; this.s.run("UPDATE plan SET asked = ?" + (prices ? ", prices = ?" : ""), ...(prices ? [now, JSON.stringify(prices)] : [now])); if (p.n < r.n) return false; this.s.run("UPDATE plan SET said = ?, n = ?", JSON.stringify(p), p.n); return true; }
  /** Whether it is time to ask LynkOmni again; the next question waits its turn even when this one fails. */
  due(now: number): boolean { const r = this.row(); if (!r || now - r.asked < PLAN_AGAIN) return false; this.s.run("UPDATE plan SET asked = ?", now); return true; }
  now(at: number): PlanSaid | null { const p = this.said(); if (!p || !p.tier) return p; const ends = p.trial ? p.until : p.until + PATIENT; return at < ends ? p : { ...FREE_PLAN, tried: p.tried, n: p.n }; }
  /** The mailboxes that wait: everything over the plan, after those the company chose and then the oldest. `open` comes oldest first. */
  waiting(open: string[], at: number): string[] { const p = this.now(at); if (!p || open.length <= p.boxes) return []; const kept = new Set(this.s.all<{ mailbox: string }>("SELECT mailbox FROM plan_keeps").map((r) => r.mailbox)); return [...open.filter((b) => kept.has(b)), ...open.filter((b) => !kept.has(b))].slice(p.boxes); }
  choose(boxes: string[], open: string[], at: number): void { const p = this.now(at); need(p, "asked_wrong", "boxes"); need(boxes.length <= p!.boxes, "mailboxes_full", String(p!.boxes)); need(boxes.every((b) => open.includes(b)), "mailbox_unknown"); this.s.tx(() => { this.s.run("DELETE FROM plan_keeps"); for (const b of new Set(boxes)) this.s.run("INSERT INTO plan_keeps (mailbox) VALUES (?)", b); }); }
}
import { TIER_LIMITS } from "./plan.generated.js";
/** What a company may have of each, on this plan. */
export const limitsOfPlan = (p: PlanSaid): { mailboxes: number | null; domains: number | null; levels: number | null; teams: number | null; catch_all: boolean; masters: number | null } => ({ mailboxes: p.boxes, domains: p.domains, levels: TIER_LIMITS.forwarding_levels[p.tier]!, teams: TIER_LIMITS.group_addresses[p.tier]!, catch_all: p.tier !== 0, masters: TIER_LIMITS.master_signatures[p.tier]! });
