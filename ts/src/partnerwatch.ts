/** What the Partner Hub watches after a partner is connected (catalog/partner-watch.v1.json; build section 12, blueprint 44 G and table
 *  117.16), the same as core/partner_watch.py on contract/vectors/partner-watch.v1.json: papers and their last days, the scorecard, and
 *  which partner takes the next request. Whole numbers only; times are whole minutes, days are whole days since 1970. */
import { PARTNER_WATCH } from "./partnerwatch.generated.js";

export type PwPaperKind = keyof typeof PARTNER_WATCH.papers;
export type PwPart = keyof typeof PARTNER_WATCH.score.parts;
export interface PwPaper { ends: number; by: string; signed: string }
export type PwPapers = Partial<Record<PwPaperKind, PwPaper>>;
export type PwPaperState = "missing" | "waiting" | "ended" | "ending" | "fine";
export interface PwFigures { requests: number; answered: number; in_time: number; money_rows: number; money_right: number; troubles: number; promises: number; promises_kept: number; sudden_changes: number }
export type PwSuggest = "keep" | "improve" | "replace";
export interface PwScore { parts: Record<PwPart, number | null>; score: number | null; suggest: PwSuggest | "" }
export interface PwFacts { price: number; speed: number; finished_bp: number }
export interface PwState { is: "up" | "down" | "paused"; at: number; by: string; good: number }
export type PwAnswer = "ok" | "error" | "silent";
export type PwHow = "order" | "best";

export const PW_PAPERS = Object.keys(PARTNER_WATCH.papers) as PwPaperKind[];
const PW_NEEDED = PW_PAPERS.filter((k) => PARTNER_WATCH.papers[k].needed);
export const pwMay = (role: string, what: keyof typeof PARTNER_WATCH.roles): boolean => (PARTNER_WATCH.roles[what] as readonly string[]).includes(role);
/** May this role check this kind of paper? */
export const pwMaySign = (role: string, k: PwPaperKind): boolean => pwMay(role, PARTNER_WATCH.papers[k].sign);

export function pwPaperState(p: PwPaper | undefined, day: number): PwPaperState {
  if (!p) return "missing";
  if (p.ends && p.ends < day) return "ended";
  if (!p.signed) return "waiting";
  return p.ends && p.ends - day <= PARTNER_WATCH.warn_days[0] ? "ending" : "fine";
}
export const pwLacking = (ps: PwPapers, day: number): PwPaperKind[] => PW_NEEDED.filter((k) => !["ending", "fine"].includes(pwPaperState(ps[k], day)));
export function pwWarn(p: PwPaper | undefined, day: number, told: number | null): number | null {
  if (!p?.ends) return null;
  const left = p.ends - day, hit = PARTNER_WATCH.warn_days.filter((w) => left <= w), now = left < 0 ? 0 : hit.length ? Math.min(...hit) : null;
  return now === null || (told !== null && now >= told) ? null : now;
}

type PwShare = Exclude<PwPart, "compliance" | "ease">;
function pwBetween(part: PwShare, good: number, total: number): number {
  const p = PARTNER_WATCH.score.parts[part], bp = Math.floor((good * 10_000) / total);
  return Math.max(0, Math.min(100, Math.floor(((bp - p.zero_bp) * 100) / (p.full_bp - p.zero_bp))));
}
export function pwScore(f: PwFigures, ps: PwPapers, day: number): PwScore {
  const s = PARTNER_WATCH.score, enough = f.requests >= s.min, states = PW_NEEDED.map((k) => pwPaperState(ps[k], day));
  const parts: Record<PwPart, number | null> = {
    reliability: enough ? pwBetween("reliability", f.answered, f.requests) : null, speed: f.answered >= s.min ? pwBetween("speed", f.in_time, f.answered) : null,
    accuracy: f.money_rows >= s.min ? pwBetween("accuracy", f.money_right, f.money_rows) : null, impact: enough ? pwBetween("impact", Math.max(0, f.requests - f.troubles), f.requests) : null,
    compliance: states.every((x) => x === "fine") ? 100 : states.every((x) => x === "fine" || x === "ending") ? 50 : 0,
    contract: f.promises ? pwBetween("contract", f.promises_kept, f.promises) : null, ease: Math.max(0, 100 - f.sudden_changes * s.parts.ease.each),
  };
  if (!enough) return { parts, score: null, suggest: "" };
  const known = (Object.keys(parts) as PwPart[]).filter((k) => parts[k] !== null), sum = (g: (k: PwPart) => number): number => known.reduce((n, k) => n + g(k), 0);
  const total = Math.floor(sum((k) => parts[k]! * s.parts[k].weight) / sum((k) => s.parts[k].weight));
  return { parts, score: total, suggest: total >= s.suggest.keep ? "keep" : total >= s.suggest.improve ? "improve" : "replace" };
}

export function pwBest(order: readonly string[], facts: Readonly<Record<string, PwFacts>>): string[] {
  const w = PARTNER_WATCH.best, f = (i: string): PwFacts => facts[i] ?? { price: 0, speed: 0, finished_bp: 0 };
  const low = (k: "price" | "speed"): number => { const xs = order.map((i) => f(i)[k]).filter((x) => x > 0); return xs.length ? Math.min(...xs) : 0; };
  const lp = low("price"), ls = low("speed"), part = (l: number, x: number): number => (x > 0 ? Math.floor((l * 1000) / x) : 0);
  const points = (i: string): number => w.price * part(lp, f(i).price) + w.speed * part(ls, f(i).speed) + Math.floor((w.finished * f(i).finished_bp) / 10);
  return [...order].sort((a, b) => points(b) - points(a) || order.indexOf(a) - order.indexOf(b));
}

export class PartnerRoutes {
  on: Record<string, { order: string[]; how: PwHow }> = {};
  asked: Record<string, { order: string[]; how: PwHow; by: string }> = {};
  state: Record<string, PwState> = {};
  seen: Record<string, [number, PwAnswer][]> = {};
  facts: Record<string, PwFacts> = {};
  requests: Record<string, string> = {};
  waiting: [string, string][] = [];
  constructor(readonly conns: Readonly<Record<string, string>>) {}

  propose(place: string, order: string[], how: string, by: string): string {
    if ((how !== "order" && how !== "best") || !order.length || new Set(order).size !== order.length || order.some((i) => this.conns[i] !== place)) return "order";
    this.asked[place] = { order: [...order], how, by }; return "";
  }
  approve(place: string, by: string): string {
    const a = this.asked[place]; if (!a) return "nothing"; if (a.by === by) return "same_person";
    this.on[place] = { order: a.order, how: a.how }; delete this.asked[place]; return "";
  }
  st(i: string): PwState { return (this.state[i] ??= { is: "up", at: 0, by: "", good: 0 }); }
  answer(i: string, at: number, how: PwAnswer): boolean {
    const s = this.st(i), b = PARTNER_WATCH.breaker;
    if (s.is !== "up") { s.good = how === "ok" ? s.good + 1 : 0; return false; }
    const xs: [number, PwAnswer][] = [...(this.seen[i] ?? []).filter((x) => x[0] > at - b.minutes), [at, how]]; this.seen[i] = xs;
    const bad = xs.filter((x) => x[1] !== "ok").length, silent = xs.length >= b.silent && xs.slice(-b.silent).every((x) => x[1] === "silent");
    if (!silent && (xs.length < b.min || bad * 10_000 < b.bad_bp * xs.length)) return false;
    this.state[i] = { is: "down", at, by: "", good: 0 }; this.seen[i] = []; return true;
  }
  pause(i: string, by: string, at: number): string {
    if (this.st(i).is === "paused") return "already";
    this.state[i] = { is: "paused", at, by, good: 0 }; this.seen[i] = []; return "";
  }
  back(i: string): string {
    const s = this.st(i); if (s.is === "up") return "already"; if (s.good < PARTNER_WATCH.breaker.good_again) return "try_first";
    this.state[i] = { is: "up", at: 0, by: "", good: 0 }; return "";
  }
  reviews(at: number): string[] { return Object.keys(this.state).filter((i) => this.state[i]!.is === "paused" && at - this.state[i]!.at > PARTNER_WATCH.pause_review_minutes).sort(); }
  line(place: string): string[] {
    const r = this.on[place]; if (!r) return Object.keys(this.conns).filter((i) => this.conns[i] === place).slice(0, 1);
    return r.how === "best" ? pwBest(r.order, this.facts) : [...r.order];
  }
  pick(place: string, usable: readonly string[]): string | null { return this.line(place).find((i) => usable.includes(i) && this.st(i).is === "up") ?? null; }
  send(request: string, place: string, usable: readonly string[]): string | null {
    if (this.requests[request]) return this.requests[request]!;
    const i = this.pick(place, usable);
    if (i === null) { if (!this.waiting.some((x) => x[0] === request && x[1] === place)) this.waiting.push([request, place]); return null; }
    this.requests[request] = i; this.waiting = this.waiting.filter((x) => x[0] !== request); return i;
  }
  not_sent(request: string): void { delete this.requests[request]; }
  drain(usable: readonly string[]): [string, string][] { return [...this.waiting].map(([q, p]) => [q, this.send(q, p, usable)] as const).filter((x): x is [string, string] => x[1] !== null); }
  needs_backup(place: string, month: number, usable: readonly string[]): boolean { return month > PARTNER_WATCH.backup_above && (this.on[place]?.order ?? []).filter((i) => usable.includes(i)).length < 2; }
}
