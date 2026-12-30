/** The house rules of one company: how long each kind of mail stays, what happens to mail on its way in and out, and the figures of
 * every mailbox. The company keeps them; each mailbox and the post room ask for them. */
import { CHECKERS } from "./check.js"; import { TURN_KINDS, type Turn } from "./turn.js";
import { asciiDomain, domainOf, isAddress, plain, type Person } from "./address.js";
import { mustBe as need } from "./deeds.js";
import { fits, type Condition, type Field } from "./rules.js";
import { one, shape, type Row, type Sql } from "./store.js"; import { MARK_START, MARK_STEP, markRules, type MarkRules } from "./secrecy.js"; import { LEAK_START, LEAK_STEP, leakRules, type LeakDay, type LeakRules } from "./leaks.js";
import type { FileNote, Parcel } from "./parcel.js";

const DAY = 86_400_000;
// ---- how long mail stays
/** all: everything no other rule speaks about; sent, received; news: newsletters and offers; bills; from: one address or a whole domain (as @name). */
export const KEPT = ["all", "sent", "received", "news", "bills", "from"] as const;
export interface Keep { id: string; what: (typeof KEPT)[number]; value: string; days: number; /** Only these mailboxes; empty: all. */ boxes: string[]; /** Emails with a star stay. */ stars: boolean }

// ---- the line an email goes over
/** none: a locked line wherever the other side has one; some: to these domains only over a locked line; all: never over an open one. */
export interface LineRule { must: "none" | "some" | "all"; to: string[] }
export const mustLine = (r: LineRule, domain: string): boolean => r.must === "all" || r.must === "some" && r.to.some((d) => d === domain || domain.endsWith(`.${d}`));
// ---- mail on its way
/** What happens to an email the rule fits. Outgoing: a footer, a copy, somebody looks at it first, or it is stopped. Incoming: refused, put into spam, a copy, or it goes to another mailbox. */
export type FlowDo = { do: "footer"; text: string } | { do: "refuse"; text: string } | { do: "spam" } | { do: "copy" | "route"; to: string } | { do: "check"; /** Whoever of these people looks first; nobody: the owners of the mail. */ who: string[] };
export interface Flow { id: string; name: string; way: "in" | "out"; all: boolean; when: Condition[]; /** Only when somebody outside the company is part of it. */ outside: boolean; /** File endings; one of them is enough. */ endings: string[]; then: FlowDo[]; on: boolean }
const FIELDS: Field[] = ["from", "to", "subject", "words", "file", "list", "larger", "smaller", "has_file", "machine"];
/** The endings that can run something on a computer. */
export const RISKY = ["exe", "scr", "com", "bat", "cmd", "ps1", "vbs", "vbe", "js", "jse", "wsf", "hta", "msi", "msp", "jar", "lnk", "reg", "iso", "img", "vhd", "chm", "cpl", "dll", "pif", "apk", "dmg", "pkg"];
const endOf = (name: string): string => name.toLowerCase().trim().replace(/[.\s]+$/, "").split(".").pop() ?? "";
export interface Passing { from: Person; to: Person[]; cc: Person[]; subject: string; words: string; files: { name: string; inline?: boolean }[]; size: number; list: string; machine: string }
/** The rules that fit an email, in their order. `mine` are the company's own domains. */
export function flowFor(flows: Flow[], way: "in" | "out", p: Passing, mine: string[], others: string[]): Flow[] {
  const ours = new Set(mine.map(asciiDomain)), away = (a: string): boolean => a !== "" && !ours.has(domainOf(plain(a))), out = way === "in" ? away(p.from.address) : others.some(away), as = { ...p, files: p.files as FileNote[] } as unknown as Parcel;
  return flows.filter((f) => f.on && f.way === way && (!f.outside || out) && (!f.endings.length || p.files.some((x) => !x.inline && f.endings.includes(endOf(x.name)))) && (!f.when.length || (f.all ? f.when.every((c) => fits(c, as)) : f.when.some((c) => fits(c, as)))));
}
export const doingsOf = (l: Flow[]): FlowDo[] => l.flatMap((f) => f.then);

// ---- figures
export interface Figures { came: number; went: number; spam: number; failed: number; size: number; count: number }
export interface Report { from: number; to: number; days: { day: number; came: number; went: number; spam: number; failed: number }[]; boxes: ({ mailbox: string; last: number } & Figures)[]; total: Figures }

export class HouseRules {
  constructor(private s: Sql) {
    shape(s, "house", [["CREATE TABLE keeping (id TEXT PRIMARY KEY, data TEXT NOT NULL)", "CREATE TABLE flows (id TEXT PRIMARY KEY, sort INTEGER NOT NULL, data TEXT NOT NULL)", "CREATE TABLE figures (mailbox TEXT NOT NULL, day INTEGER NOT NULL, came INTEGER NOT NULL, went INTEGER NOT NULL, spam INTEGER NOT NULL, failed INTEGER NOT NULL, size INTEGER NOT NULL, count INTEGER NOT NULL, PRIMARY KEY (mailbox, day)) WITHOUT ROWID", "CREATE INDEX figures_day ON figures (day)"], ["CREATE TABLE turns (kind TEXT PRIMARY KEY, mailbox TEXT NOT NULL)"], LEAK_STEP, ["CREATE TABLE lines (domain TEXT PRIMARY KEY, locked INTEGER NOT NULL, at INTEGER NOT NULL)", "CREATE TABLE line_rule (one INTEGER PRIMARY KEY CHECK (one = 1), data TEXT NOT NULL)"], MARK_STEP]);
  }
  /** Over which line our emails went to a place the last time: a locked one, or an open one that anybody on the way can read. */
  lines(domains: string[]): Record<string, boolean> { return Object.fromEntries(domains.slice(0, 500).flatMap((d) => { const r = one<{ locked: number }>(this.s, "SELECT locked FROM lines WHERE domain = ?", d); return r ? [[d, r.locked === 1]] : []; })); }
  lineSeen(domain: string, locked: boolean, now: number): void { this.s.run("INSERT INTO lines (domain, locked, at) VALUES (?, ?, ?) ON CONFLICT (domain) DO UPDATE SET locked = excluded.locked, at = excluded.at WHERE lines.locked != excluded.locked OR lines.at < excluded.at - 86400000", domain, locked ? 1 : 0, now); }
  openLines(): { domain: string; at: number }[] { return this.s.all<{ domain: string; at: number }>("SELECT domain, at FROM lines WHERE locked = 0 ORDER BY at DESC LIMIT 200").map((r) => ({ ...r })); }
  lineRule(): LineRule { const r = one<{ data: string }>(this.s, "SELECT data FROM line_rule"); return r ? JSON.parse(r.data) as LineRule : { must: "none", to: [] }; }
  setLineRule(x: LineRule): void { need(["none", "some", "all"].includes(x.must), "asked_wrong", "must"); const to = [...new Set(x.to.filter((d) => String(d).trim()).map((d) => asciiDomain(String(d).trim().replace(/^(https?:\/\/)?(www\.)?@?/i, "").split("/")[0]!)))]; need(to.length <= 500, "rules_full"); for (const d of to) need(d && isAddress(`x@${d}`), "address_wrong", d); need(x.must !== "some" || to.length, "line_nobody"); this.s.run("INSERT INTO line_rule (one, data) VALUES (1, ?) ON CONFLICT (one) DO UPDATE SET data = excluded.data", JSON.stringify({ must: x.must, to })); }
  secrecy(): MarkRules { const r = one<{ data: string }>(this.s, "SELECT data FROM secrecy"); return r ? { ...MARK_START, ...JSON.parse(r.data) as MarkRules } : structuredClone(MARK_START); }
  setSecrecy(x: MarkRules): MarkRules { const r = markRules(x, this.secrecy()); this.s.run("INSERT INTO secrecy (one, data) VALUES (1, ?) ON CONFLICT (one) DO UPDATE SET data = excluded.data", JSON.stringify(r)); return r; }
  leaks(): LeakRules & { at: number } { const r = one<{ at: number; data: string }>(this.s, "SELECT at, data FROM leaks"); return r ? { ...LEAK_START, ...JSON.parse(r.data) as LeakRules, at: r.at } : { ...LEAK_START, at: 0 }; }
  setLeaks(x: LeakRules, now: number): void { const old = this.leaks(); this.s.run("INSERT INTO leaks (one, at, data) VALUES (1, ?, ?) ON CONFLICT (one) DO UPDATE SET at = excluded.at, data = excluded.data", Math.max(now, old.at + 1), JSON.stringify(leakRules(x, old))); }
  leaked(what: string[], did: string, now: number): void { const day = Math.floor(now / DAY); this.s.tx(() => { for (const w of new Set(what)) this.s.run("INSERT INTO leaked (day, what, did, n) VALUES (?, ?, ?, 1) ON CONFLICT (day, what, did) DO UPDATE SET n = n + 1", day, w, did); this.s.run("DELETE FROM leaked WHERE day < ?", day - 800); }); }
  leakDays(from: number): LeakDay[] { return this.s.all<Row>("SELECT day, what, did, n FROM leaked WHERE day >= ? ORDER BY day, what, did", from).map((r) => ({ ...r }) as unknown as LeakDay); }
  /** Which mailbox takes which kind of alert. */
  turns(): Partial<Record<Turn, string>> { return Object.fromEntries(this.s.all<{ kind: Turn; mailbox: string }>("SELECT kind, mailbox FROM turns ORDER BY kind").map((r) => [r.kind, r.mailbox])); }
  setTurn(kind: Turn, mailbox: string): void { need(TURN_KINDS.includes(kind), "asked_wrong", "kind"); if (mailbox) this.s.run("INSERT INTO turns (kind, mailbox) VALUES (?, ?) ON CONFLICT (kind) DO UPDATE SET mailbox = excluded.mailbox", kind, mailbox); else this.s.run("DELETE FROM turns WHERE kind = ?", kind); }
  keeping(): Keep[] { return this.s.all<{ data: string }>("SELECT data FROM keeping ORDER BY id").map((r) => JSON.parse(r.data) as Keep); }
  saveKeep(k: Keep): void {
    need(/^[a-z0-9]{4,40}$/.test(k.id), "id_wrong", k.id); need(KEPT.includes(k.what), "asked_wrong", "what"); need(Number.isSafeInteger(k.days) && k.days >= 1 && k.days <= 36_500, "days_wrong"); const v = k.what === "from" ? (k.value.trim().startsWith("@") ? `@${asciiDomain(k.value.trim().slice(1))}` : plain(k.value)) : ""; need(k.what !== "from" || v.length > 3 && (v.startsWith("@") || isAddress(v)), "address_wrong", k.value);
    need(k.what !== "all" || !this.keeping().some((x) => x.id !== k.id && x.what === "all" && (!x.boxes.length || !k.boxes.length || x.boxes.some((b) => k.boxes.includes(b)))), "keep_twice");
    this.s.run("INSERT INTO keeping (id, data) VALUES (?, ?) ON CONFLICT (id) DO UPDATE SET data = excluded.data", k.id, JSON.stringify({ id: k.id, what: k.what, value: v, days: k.days, boxes: k.boxes.slice(0, 5000), stars: k.stars }));
  }
  dropKeep(id: string): void { this.s.run("DELETE FROM keeping WHERE id = ?", id); }
  keepFor(mailbox: string): Keep[] { return this.keeping().filter((k) => !k.boxes.length || k.boxes.includes(mailbox)); }

  flows(): Flow[] { return this.s.all<{ data: string }>("SELECT data FROM flows ORDER BY sort, id").map((r) => JSON.parse(r.data) as Flow); }
  saveFlow(f: Flow, ours: (address: string) => boolean): void {
    need(/^[a-z0-9]{4,40}$/.test(f.id), "id_wrong", f.id); need(f.name.trim(), "name_missing"); need(f.way === "in" || f.way === "out", "asked_wrong", "way"); need(f.then.length > 0 && f.then.length <= 10, "rule_does_nothing"); need(f.when.length <= 20 && f.when.every((c) => FIELDS.includes(c.field) && typeof c.value === "string" && c.value.length <= 500), "asked_wrong", "when");
    const endings = [...new Set(f.endings.map((x) => endOf(`x.${x.trim().replace(/^[*.]+/, "")}`)).filter((x) => /^[a-z0-9]{1,12}$/.test(x)))], then = f.then.map((d): FlowDo => {
      switch (d.do) {
        case "footer": need(f.way === "out", "flow_way"); need(d.text.trim() && d.text.length <= 5000, "words_missing"); return { do: "footer", text: d.text.trim() };
        case "refuse": need(d.text.trim() && d.text.length <= 500, "words_missing"); return { do: "refuse", text: d.text.replace(/\s+/g, " ").trim() };
        case "spam": need(f.way === "in", "flow_way"); return { do: "spam" };
        case "copy": case "route": { need(d.do === "copy" || f.way === "in", "flow_way"); const to = plain(d.to); need(isAddress(to), "address_wrong", d.to); need(ours(to), "address_unknown", to); return { do: d.do, to }; }          // only to a mailbox of the company, so mail never leaves by a rule nobody sees
        case "check": need(f.way === "out", "flow_way"); need(Array.isArray(d.who) && d.who.length <= CHECKERS && d.who.every((p) => typeof p === "string" && p.length <= 100), "asked_wrong", "who"); return { do: "check", who: [...new Set(d.who)] };
        default: need(false, "asked_wrong", "then"); return { do: "spam" };
      }
    });
    need(f.way !== "in" || f.when.length || f.endings.length || f.outside || !then.some((d) => d.do === "refuse" || d.do === "spam"), "rule_for_everything");       // one tap too many must not stop all mail
    const sort = one<{ sort: number }>(this.s, "SELECT sort FROM flows WHERE id = ?", f.id)?.sort ?? one<{ n: number }>(this.s, "SELECT coalesce(max(sort), 0) + 1 n FROM flows")!.n; need(sort < 1000, "rules_full");
    this.s.run("INSERT INTO flows (id, sort, data) VALUES (?, ?, ?) ON CONFLICT (id) DO UPDATE SET data = excluded.data", f.id, sort, JSON.stringify({ id: f.id, name: f.name.trim().slice(0, 100), way: f.way, all: f.all, when: f.when.map((c) => ({ field: c.field, value: c.value, ...(c.not ? { not: true } : {}) })), outside: f.outside, endings, then, on: f.on }));
  }
  dropFlow(id: string): void { this.s.run("DELETE FROM flows WHERE id = ?", id); }

  /** One mailbox tells what happened in it on one day. Told again, it replaces the first. */
  told(mailbox: string, days: ({ day: number } & Figures)[], now: number): void { this.s.tx(() => { for (const d of days) this.s.run("INSERT INTO figures (mailbox, day, came, went, spam, failed, size, count) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (mailbox, day) DO UPDATE SET came = excluded.came, went = excluded.went, spam = excluded.spam, failed = excluded.failed, size = excluded.size, count = excluded.count", mailbox, d.day, d.came, d.went, d.spam, d.failed, d.size, d.count); this.s.run("DELETE FROM figures WHERE day < ?", Math.floor(now / DAY) - 800); }); }
  report(days: number, now: number): Report {
    const to = Math.floor(now / DAY), from = to - days, n = (r: Record<string, unknown>): { came: number; went: number; spam: number; failed: number } => ({ came: r["came"] as number, went: r["went"] as number, spam: r["spam"] as number, failed: r["failed"] as number }), SUMS = "sum(came) came, sum(went) went, sum(spam) spam, sum(failed) failed";
    const size = new Map(this.s.all<{ mailbox: string; size: number; count: number }>("SELECT f.mailbox, f.size, f.count FROM figures f JOIN (SELECT mailbox, max(day) d FROM figures GROUP BY mailbox) l ON l.mailbox = f.mailbox AND l.d = f.day").map((r) => [r.mailbox, r])), use = new Map(this.s.all<Record<string, unknown>>(`SELECT mailbox, ${SUMS}, max(CASE WHEN went > 0 THEN day ELSE 0 END) last FROM figures WHERE day >= ? AND day < ? GROUP BY mailbox`, from, to).map((r) => [r["mailbox"] as string, r]));
    const boxes = [...size.values()].map((s) => { const u = use.get(s.mailbox); return { mailbox: s.mailbox, ...(u ? n(u) : { came: 0, went: 0, spam: 0, failed: 0 }), size: s.size, count: s.count, last: (u?.["last"] as number | undefined) ?? 0 }; }), sum = (k: keyof Figures): number => boxes.reduce((t, b) => t + b[k], 0);
    return { from, to, days: this.s.all<Record<string, unknown>>(`SELECT day, ${SUMS} FROM figures WHERE day >= ? AND day < ? GROUP BY day ORDER BY day`, from, to).map((r) => ({ day: r["day"] as number, ...n(r) })), boxes, total: { came: sum("came"), went: sum("went"), spam: sum("spam"), failed: sum("failed"), size: sum("size"), count: sum("count") } };
  }
}
