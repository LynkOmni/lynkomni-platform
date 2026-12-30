/** Name protection: who sends emails in the name of a domain of ours. The big mail services write a report about it every day (DMARC, RFC 7489); this reads them, keeps the sums for each day, says who sent, and leads the domain step by step to "refuse them". It never sees an email: a report holds only numbers and addresses of machines. */
import { type Sql, one } from "./store.js"; import { asciiDomain } from "./address.js"; import { MailError } from "./wrong.js";
const need = (x: unknown, code: string, detail = ""): void => { if (!x) throw new MailError(code, detail); };
const DAY = 86_400_000, KEEP = 400;
export type Policy = "none" | "quarantine" | "reject";
export interface SourceRow { /** The web name of the service that sent, or the network it came from. */ source: string; count: number; passed: boolean; refused: boolean }
export interface NameReport { id: string; domain: string; from: number; to: number; policy: Policy; rows: SourceRow[] }

export const LEVEL: Policy[] = ["none", "quarantine", "reject"]; export const level = (s: string): Policy => LEVEL.includes(s.trim().toLowerCase() as Policy) ? s.trim().toLowerCase() as Policy : "none";
export const SHIELD_STEP = ["CREATE TABLE shield_had (org TEXT NOT NULL, id TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (org, id)) WITHOUT ROWID", "CREATE TABLE shield_days (domain TEXT NOT NULL, day INTEGER NOT NULL, source TEXT NOT NULL, passed INTEGER NOT NULL, count INTEGER NOT NULL, refused INTEGER NOT NULL, PRIMARY KEY (domain, day, source, passed)) WITHOUT ROWID", "CREATE TABLE shield_seen (domain TEXT NOT NULL, day INTEGER NOT NULL, org TEXT NOT NULL, policy TEXT NOT NULL, PRIMARY KEY (domain, day, org)) WITHOUT ROWID", "CREATE TABLE shield_said (domain TEXT NOT NULL, source TEXT NOT NULL, ours INTEGER NOT NULL, who TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (domain, source)) WITHOUT ROWID", "CREATE TABLE shield_told (domain TEXT PRIMARY KEY, at INTEGER NOT NULL) WITHOUT ROWID"];
export interface NameSender { source: string; /** A service with a name of its own, or only a network of machines. */ kind: "service" | "network"; count: number; refused: number; first: number; last: number; /** What a person here said about it. */ says: "" | "ours" | "stranger" }
export interface ShieldSum { days: number; reporters: string[]; first: number; last: number; good: number; bad: number; refused: number; senders: NameSender[]; /** Since when every report has seen this answer to strangers. */ since: Record<Policy, number> }

/** The part of the company's store about its names. */
export class Shield {
  constructor(private s: Sql) {}
  /** Takes one report. The same one again changes nothing. Gives true when somebody new sent so much that the people who run the mail should hear of it now. */
  take(org: string, r: NameReport, now: number): { fresh: boolean; tell: number } {
    return this.s.tx(() => {
      if (r.from > now + 2 * DAY || r.to < now - 60 * DAY || !this.s.run("INSERT OR IGNORE INTO shield_had (org, id, at) VALUES (?, ?, ?)", org, `${r.domain} ${r.id}`, now)) return { fresh: false, tell: 0 }; const day = Math.floor((r.from + r.to) / 2 / DAY); let strange = 0;
      for (const x of r.rows) {
        if (!x.passed) { const known = one(this.s, "SELECT 1 FROM shield_days WHERE domain = ? AND source = ? AND day < ? LIMIT 1", r.domain, x.source, day - 1) || one(this.s, "SELECT 1 FROM shield_said WHERE domain = ? AND source = ?", r.domain, x.source); if (!known) strange += x.count; }
        this.s.run("INSERT INTO shield_days (domain, day, source, passed, count, refused) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (domain, day, source, passed) DO UPDATE SET count = count + excluded.count, refused = refused + excluded.refused", r.domain, day, x.source, x.passed ? 1 : 0, x.count, x.refused ? x.count : 0);
      }
      this.s.run("INSERT INTO shield_seen (domain, day, org, policy) VALUES (?, ?, ?, ?) ON CONFLICT (domain, day, org) DO UPDATE SET policy = excluded.policy", r.domain, day, org, r.policy); const old = Math.floor(now / DAY) - KEEP; this.s.run("DELETE FROM shield_days WHERE day < ?", old); this.s.run("DELETE FROM shield_seen WHERE day < ?", old); this.s.run("DELETE FROM shield_had WHERE at < ?", now - KEEP * DAY);
      const told = one<{ at: number }>(this.s, "SELECT at FROM shield_told WHERE domain = ?", r.domain)?.at ?? 0; if (strange < 100 || told > now - 7 * DAY) return { fresh: true, tell: 0 }; this.s.run("INSERT INTO shield_told (domain, at) VALUES (?, ?) ON CONFLICT (domain) DO UPDATE SET at = excluded.at", r.domain, now); return { fresh: true, tell: strange };
    });
  }
  sum(domain: string, days: number, now: number): ShieldSum {
    const d = asciiDomain(domain), from = Math.floor(now / DAY) - days, t = one<{ good: number; bad: number; refused: number }>(this.s, "SELECT coalesce(sum(CASE WHEN passed = 1 THEN count END), 0) good, coalesce(sum(CASE WHEN passed = 0 THEN count END), 0) bad, coalesce(sum(CASE WHEN passed = 0 THEN refused END), 0) refused FROM shield_days WHERE domain = ? AND day > ?", d, from)!;
    const l = this.s.all<{ source: string; count: number; refused: number; first: number; last: number; ours: number | null }>("SELECT x.source, sum(x.count) count, sum(x.refused) refused, min(x.day) first, max(x.day) last, max(s.ours) ours FROM shield_days x LEFT JOIN shield_said s ON s.domain = x.domain AND s.source = x.source WHERE x.domain = ? AND x.day > ? AND x.passed = 0 GROUP BY x.source ORDER BY count DESC, x.source LIMIT 200", d, from), seen = one<{ first: number | null; last: number | null }>(this.s, "SELECT min(day) first, max(day) last FROM shield_seen WHERE domain = ?", d)!;
    const since = (p: Policy): number => { const weak = LEVEL.slice(0, LEVEL.indexOf(p)), w = weak.length ? one<{ day: number | null }>(this.s, `SELECT max(day) day FROM shield_seen WHERE domain = ? AND policy IN (${weak.map(() => "?").join(", ")})`, d, ...weak)!.day : null, f = one<{ day: number | null }>(this.s, "SELECT min(day) day FROM shield_seen WHERE domain = ? AND day > ?", d, w ?? 0)!.day; return f === null ? 0 : f * DAY; };
    return { days, reporters: this.s.all<{ org: string }>("SELECT DISTINCT org FROM shield_seen WHERE domain = ? AND day > ? ORDER BY org LIMIT 50", d, from).map((x) => x.org), first: (seen.first ?? 0) * DAY, last: (seen.last ?? 0) * DAY, ...t, senders: l.map((x) => ({ source: x.source, kind: x.source.includes("/") ? "network" : "service", count: x.count, refused: x.refused, first: x.first * DAY, last: x.last * DAY, says: x.ours === null ? "" : x.ours ? "ours" : "stranger" })), since: { none: since("none"), quarantine: since("quarantine"), reject: since("reject") } };
  }
  say(domain: string, source: string, ours: boolean | null, who: string, now: number): void {
    const d = asciiDomain(domain); need(one(this.s, "SELECT 1 FROM shield_days WHERE domain = ? AND source = ? LIMIT 1", d, source), "shield_gone", source.slice(0, 60)); if (ours === null) this.s.run("DELETE FROM shield_said WHERE domain = ? AND source = ?", d, source); else this.s.run("INSERT INTO shield_said (domain, source, ours, who, at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (domain, source) DO UPDATE SET ours = excluded.ours, who = excluded.who, at = excluded.at", d, source, ours ? 1 : 0, who, now);
  }
  forget(domain: string): void { for (const t of ["shield_days", "shield_seen", "shield_said", "shield_told"]) this.s.run(`DELETE FROM ${t} WHERE domain = ?`, asciiDomain(domain)); }
}

/** What stands in the domain's record now. */
export interface Live { policy: Policy; reports: boolean; state: "missing" | "several" | "unknown" | "right"; record: string }
/** `start`: no record yet. `ask`: the reports don't come here. `one`: more than one record. `wait`: too early to judge. `sort`: somebody has to say who these are. `repair`: a service of ours isn't set up, so it would be refused too. `spam` and `refuse`: the next step is safe. `full`: strangers are refused. */
export interface NextStep { step: "unknown" | "one" | "start" | "ask" | "wait" | "sort" | "repair" | "spam" | "refuse" | "full"; record: string; until: number; names: string[] }
const parts = (r: string): [string, string][] => r.split(";").map((x) => x.trim()).filter(Boolean).map((x) => { const i = x.indexOf("="); return i < 0 ? [x.toLowerCase(), ""] : [x.slice(0, i).trim().toLowerCase(), x.slice(i + 1).trim()]; });
/** The record with another answer to strangers. Everything else the owner wrote stays; a part only, or a weaker answer for names below, would leave a hole. */
export function recordWith(old: string, policy: Policy, reports: string): string {
  const l = parts(old).filter(([k]) => !["v", "p", "sp", "pct", "np", "t"].includes(k)), rua = l.find(([k]) => k === "rua"), mine = `mailto:${reports}`; if (reports) { if (!rua) l.unshift(["rua", mine]); else if (!goes(rua[1], reports)) rua[1] = rua[1] ? `${rua[1]},${mine}` : mine; }
  return [["v", "DMARC1"], ["p", policy], ...l].map(([k, v]) => `${k}=${v}`).join("; ");
}
const goes = (rua: string, reports: string): boolean => rua.toLowerCase().split(",").some((x) => x.trim().replace(/!\d+[kmgt]?$/, "") === `mailto:${reports.toLowerCase()}`);
export function liveOf(state: "right" | "missing" | "several" | "unknown" | "other" | "full", seen: string[], reports: string): Live {
  if (state !== "right" || !seen[0]) return { policy: "none", reports: false, state: state === "several" || state === "unknown" ? state : "missing", record: "" }; const t = new Map(parts(seen[0])); let p = LEVEL.indexOf(level(t.get("p") ?? "")); if (t.get("t") === "y" && p) p--; const part = Number(t.get("pct") ?? 100); if (part < 100 && p) p--; const sub = t.has("sp") ? LEVEL.indexOf(level(t.get("sp")!)) : p;
  return { policy: LEVEL[Math.min(p, Math.max(sub, 0))]!, reports: !!reports && goes(t.get("rua") ?? "", reports), state: "right", record: seen[0].trim() };
}
/** Two quiet weeks on every step before the next one. */
export const QUIET = 14 * DAY;
export function nextStep(live: Live, sum: ShieldSum, reports: string, now: number): NextStep {
  const none = { record: "", until: 0, names: [] as string[] }; if (live.state === "unknown") return { step: "unknown", ...none }; if (live.state === "several") return { step: "one", ...none }; if (live.state === "missing") return { step: "start", ...none, record: recordWith("", "none", reports) };
  if (!live.reports) return reports ? { step: "ask", ...none, record: recordWith(live.record, live.policy, reports) } : live.policy === "reject" ? { step: "full", ...none } : { step: "unknown", ...none }; const strong = sum.senders.filter((s) => s.count >= 3);
  const ours = strong.filter((s) => s.says === "ours" && s.last > now - 7 * DAY); if (ours.length) return { step: "repair", ...none, names: ours.map((s) => s.source) }; if (live.policy === "reject") return { step: "full", ...none };
  const since = sum.since[live.policy]; if (!since || since > now - QUIET) return { step: "wait", ...none, until: (since || Math.floor(now / DAY) * DAY) + QUIET }; const open = strong.filter((s) => !s.says); if (open.length) return { step: "sort", ...none, names: open.map((s) => s.source) };
  return live.policy === "none" ? { step: "spam", ...none, record: recordWith(live.record, "quarantine", reports) } : { step: "refuse", ...none, record: recordWith(live.record, "reject", reports) };
}
