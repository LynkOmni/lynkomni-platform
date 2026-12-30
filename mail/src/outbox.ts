/** The way out. Every email that leaves is written down first, with everyone it must reach, and crossed off person by person. It is tried
 * again for five days, more slowly each time. The same email is never written down twice, so nothing is sent twice by us; only when a
 * line breaks in the very moment the other side says yes can they get it again, with the same name, and every mail program shows it once. */
import { one, shape, type Row, type Sql } from "./store.js";
import { domainOf } from "./address.js"; import { causeOf, type Cause } from "./cause.js"; import type { WentRow } from "./doctor.js";

export interface Out { key: string; mailbox: string; from: string; to: string[]; raw: string; size: number }
/** handed: a sending service took it and will tell us later what became of it; `ref` is the name it gave the email. */
export interface Answer { address: string; how: "there" | "later" | "never" | "handed"; code: number; words: string; ref?: string; /** Whether it went over a locked line; left out where nobody can know. */ locked?: boolean }
export interface Load { out: number; key: string; from: string; raw: string; domain: string; to: string[]; /** Only over a locked line, or not at all. */ must?: boolean }
export interface Told { out: number; key: string; mailbox: string; news: { address: string; state: "there" | "late" | "refused"; code: number; words: string; locked?: boolean }[]; over: boolean }
export const GIVE_UP = 5 * 86_400_000, LATE = 4 * 3_600_000, HELD = 15 * 60_000;
const SHAPE = [[
  "CREATE TABLE outs (n INTEGER PRIMARY KEY, key TEXT NOT NULL UNIQUE, mailbox TEXT NOT NULL, sender TEXT NOT NULL, raw TEXT NOT NULL, size INTEGER NOT NULL, made INTEGER NOT NULL, over INTEGER)",
  "CREATE TABLE goes (out INTEGER NOT NULL, address TEXT NOT NULL, domain TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'open', tries INTEGER NOT NULL DEFAULT 0, due INTEGER NOT NULL, code INTEGER NOT NULL DEFAULT 0, words TEXT NOT NULL DEFAULT '', told TEXT NOT NULL DEFAULT '', ref TEXT NOT NULL DEFAULT '', PRIMARY KEY (out, address)) WITHOUT ROWID",
  "CREATE INDEX goes_due ON goes (due) WHERE state = 'open'",
  "CREATE INDEX goes_tell ON goes (out) WHERE state != told AND state != 'open' AND state != 'handed'",
  "CREATE INDEX goes_ref ON goes (ref) WHERE ref != ''",
  "CREATE INDEX outs_over ON outs (over) WHERE over IS NOT NULL",
], ["CREATE TABLE sums (day INTEGER NOT NULL, domain TEXT NOT NULL, cause TEXT NOT NULL, n INTEGER NOT NULL, words TEXT NOT NULL, fresh INTEGER NOT NULL DEFAULT 1, PRIMARY KEY (day, domain, cause)) WITHOUT ROWID", "CREATE INDEX sums_fresh ON sums (day) WHERE fresh = 1", "CREATE INDEX goes_late ON goes (domain) WHERE state = 'open' AND told != ''", "CREATE TABLE sums_late (one INTEGER PRIMARY KEY CHECK (one = 1), was TEXT NOT NULL)"], ["ALTER TABLE goes ADD COLUMN line INTEGER"]];
/** For the figures a closed mailbox is an address that nobody has any more. */ const outOf = (c: Cause): Cause => c === "shut" ? "nobody" : c;
export class Outbox {
  constructor(private s: Sql) { shape(s, "outbox", SHAPE); }
  has(key: string): boolean { return one(this.s, "SELECT 1 FROM outs WHERE key = ?", key) !== undefined; }
  /** Written down once: the same key again changes nothing. */
  add(o: Out, now: number): boolean {
    return this.s.tx(() => {
      if (this.has(o.key)) return false; const n = one<{ n: number }>(this.s, "INSERT INTO outs (key, mailbox, sender, raw, size, made) VALUES (?, ?, ?, ?, ?, ?) RETURNING n", o.key, o.mailbox, o.from, o.raw, o.size, now)!.n;
      for (const a of new Set(o.to)) this.s.run("INSERT INTO goes (out, address, domain, due) VALUES (?, ?, ?, ?)", n, a, domainOf(a), now); return true;
    });
  }
  /** What can go now, one load for each email and place. A load is held for a quarter of an hour, so two workers never carry the same one. */
  take(now: number, most = 20, together = 100): Load[] {
    return this.s.tx(() => {
      const loads = new Map<string, Load>();
      for (const r of this.s.all<{ out: number; address: string; domain: string; key: string; sender: string; raw: string }>("SELECT g.out, g.address, g.domain, o.key, o.sender, o.raw FROM goes g JOIN outs o ON o.n = g.out WHERE g.state = 'open' AND g.due <= ? ORDER BY g.due, g.out LIMIT 2000", now)) {
        const k = `${r.out} ${r.domain}`; let l = loads.get(k); if (!l) { if (loads.size >= most) continue; l = { out: r.out, key: r.key, from: r.sender, raw: r.raw, domain: r.domain, to: [] }; loads.set(k, l); }
        if (l.to.length < together) { l.to.push(r.address); this.s.run("UPDATE goes SET due = ? WHERE out = ? AND address = ?", now + HELD, r.out, r.address); }
      }
      return [...loads.values()];
    });
  }
  /** What the other side said. Later: again after 1, 2, 5, 15, 30 minutes, then every hour and a half to four hours. */
  answered(out: number, said: Answer[], now: number): void {
    this.s.tx(() => {
      const made = one<{ made: number }>(this.s, "SELECT made FROM outs WHERE n = ?", out)?.made; if (made === undefined) return;
      for (const a of said) {
        const g = one<{ tries: number; state: string }>(this.s, "SELECT tries, state FROM goes WHERE out = ? AND address = ?", out, a.address); if (!g || g.state !== "open") continue;
        const wait = [1, 2, 5, 15, 30, 90, 180][g.tries] ?? 240, over = a.how === "later" && now + wait * 60_000 > made + GIVE_UP, state = a.how === "there" || a.how === "handed" ? a.how : a.how === "never" || over ? "refused" : "open";
        this.s.run("UPDATE goes SET state = ?, tries = tries + 1, due = ?, code = ?, words = ?, ref = ?, line = ? WHERE out = ? AND address = ?", state, now + wait * 60_000, a.code, a.words.replace(/[\x00-\x1f\x7f]+/g, " ").slice(0, 500), (a.ref ?? "").slice(0, 300), a.locked === undefined ? null : a.locked ? 1 : 0, out, a.address);
        if (state === "open" && now - made > LATE) this.s.run("UPDATE goes SET told = CASE WHEN told = '' THEN 'say_late' ELSE told END WHERE out = ? AND address = ?", out, a.address);
      }
    });
  }
  /** The sending service says what became of an email it took. True when it was one of ours and this is news. */
  heard(ref: string, how: "there" | "never", code: number, words: string): boolean { return ref !== "" && this.s.run("UPDATE goes SET state = ?, code = ?, words = ? WHERE ref = ? AND state = 'handed'", how === "there" ? "there" : "refused", code, words.replace(/[\x00-\x1f\x7f]+/g, " ").slice(0, 500), ref) > 0; }
  /** Emails that are out of our hands need no copy here any more. */
  spent(most = 50): { out: number; raw: string }[] { return this.s.all("SELECT n AS out, raw FROM outs WHERE raw != '' AND NOT EXISTS (SELECT 1 FROM goes g WHERE g.out = outs.n AND g.state = 'open') LIMIT ?", most); }
  dropped(out: number): void { this.s.run("UPDATE outs SET raw = '' WHERE n = ?", out); }
  /** News the mailbox has not heard yet. It is only crossed off by `told`, so a stop in between tells it again. */
  toTell(most = 50): Told[] {
    const ids = this.s.all<{ out: number }>("SELECT DISTINCT out FROM goes WHERE (state != told AND state != 'open' AND state != 'handed') OR told = 'say_late' ORDER BY out LIMIT ?", most);
    return ids.map(({ out }) => {
      const o = one<{ key: string; mailbox: string }>(this.s, "SELECT key, mailbox FROM outs WHERE n = ?", out)!;
      const news = this.s.all<{ address: string; state: string; code: number; words: string; line: number | null }>("SELECT address, state, code, words, line FROM goes WHERE out = ? AND ((state != told AND state != 'open' AND state != 'handed') OR told = 'say_late') ORDER BY address", out).map((g) => ({ address: g.address, state: g.state === "open" ? "late" as const : g.state as "there" | "refused", code: g.code, words: g.words, ...(g.line === null ? {} : { locked: g.line === 1 }) }));
      return { out, ...o, news, over: one(this.s, "SELECT 1 FROM goes WHERE out = ? AND state IN ('open', 'handed')", out) === undefined };
    });
  }
  told(t: { out: number; news: { address: string; state: string }[]; over: boolean }, now: number): void {
    this.s.tx(() => {
      for (const n of t.news) {                                                                       // the sums change in the same moment, so nothing counts twice
        const g = one<{ domain: string; told: string; code: number; words: string }>(this.s, "SELECT domain, told, code, words FROM goes WHERE out = ? AND address = ?", t.out, n.address); if (!g) continue; const day = Math.floor(now / 86_400_000), add = (cause: Cause | "", c: number, words = ""): void => { this.s.run("INSERT INTO sums (day, domain, cause, n, words) VALUES (?, ?, ?, ?, ?) ON CONFLICT (day, domain, cause) DO UPDATE SET n = n + excluded.n, words = CASE WHEN excluded.words = '' THEN words ELSE excluded.words END, fresh = 1", day, g.domain, cause, c, words); };
        if (n.state !== g.told && n.state !== "late") { if (n.state === "there") add("", 1); if (n.state === "refused") { if (g.told === "there") add("", -1); add(outOf(causeOf({ state: "refused", code: g.code, words: g.words }) || "other"), 1, g.words); } }
        this.s.run("UPDATE goes SET told = ? WHERE out = ? AND address = ?", n.state, t.out, n.address);
      }
      if (t.over) this.s.run("UPDATE outs SET over = ? WHERE n = ?", now, t.out); });
  }
  /** The sums that changed since they were last handed on, with how many wait for a slow service now. Null when nothing changed. */
  tally(): { rows: WentRow[]; mark: string } | null {
    const late = new Map<string, WentRow>(); for (const g of this.s.all<{ domain: string; code: number; words: string }>("SELECT domain, code, words FROM goes WHERE state = 'open' AND told != '' LIMIT 20000")) { const cause = outOf(causeOf({ state: "late", code: g.code, words: g.words }) || "late"), k = `${g.domain} ${cause}`, r = late.get(k); if (r) r.n++; else late.set(k, { day: 0, domain: g.domain, cause, n: 1, words: g.words }); }
    const waits = [...late.values()].sort((a, b) => a.domain.localeCompare(b.domain) || a.cause.localeCompare(b.cause)), mark = JSON.stringify(waits.map((r) => [r.domain, r.cause, r.n])), rows = this.s.all<WentRow>("SELECT day, domain, cause, n, words FROM sums WHERE fresh = 1 ORDER BY day LIMIT 2000").map((r) => ({ ...r }));
    return rows.length || mark !== (one<{ was: string }>(this.s, "SELECT was FROM sums_late")?.was ?? "[]") ? { rows: [...rows, ...waits], mark } : null;
  }
  /** They were taken. A sum that grew meanwhile stays to be handed on. */
  tallied(t: { rows: WentRow[]; mark: string }): void { this.s.tx(() => { for (const r of t.rows) if (r.day) this.s.run("UPDATE sums SET fresh = 0 WHERE day = ? AND domain = ? AND cause = ? AND n = ?", r.day, r.domain, r.cause, r.n); this.s.run("INSERT INTO sums_late (one, was) VALUES (1, ?) ON CONFLICT (one) DO UPDATE SET was = excluded.was", t.mark); }); }
  /** Another service took an email and sent it back later. Gives whom it knew; whoever is not here any more is left to the mailbox. */
  back(key: string, gone: { address: string; code: number; words: string }[]): string[] {
    return this.s.tx(() => { const l = this.s.all<{ n: number }>("SELECT n FROM outs WHERE key = ? OR key > ? || ':' AND key < ? || ';'", key, key, key); return gone.filter((g) => l.some((o) => this.s.run("UPDATE goes SET state = 'refused', code = ?, words = ? WHERE out = ? AND address = ? AND state != 'refused'", g.code, g.words.replace(/[\x00-\x1f\x7f]+/g, " ").slice(0, 500), o.n, g.address) > 0 || one(this.s, "SELECT 1 FROM goes WHERE out = ? AND address = ?", o.n, g.address))).map((g) => g.address); });
  }
  /** After a month what is over is forgotten; until then its key stops a second sending. */
  tidy(now: number): number { return this.s.tx(() => { this.s.run("DELETE FROM sums WHERE fresh = 0 AND day < ?", Math.floor(now / 86_400_000) - 40); this.s.run("UPDATE outs SET over = ? WHERE over IS NULL AND made < ? AND NOT EXISTS (SELECT 1 FROM goes g WHERE g.out = outs.n AND g.state = 'open')", now, now - 30 * 86_400_000); const l = this.s.all<{ n: number }>("SELECT n FROM outs WHERE over IS NOT NULL AND over < ? LIMIT 5000", now - 30 * 86_400_000); for (const { n } of l) { this.s.run("DELETE FROM goes WHERE out = ?", n); this.s.run("DELETE FROM outs WHERE n = ?", n); } return l.length; }); }
  nextWake(): number | null { if (one(this.s, "SELECT 1 FROM goes WHERE (state != told AND state != 'open' AND state != 'handed') OR told = 'say_late' LIMIT 1")) return 0; return one<{ t: number | null }>(this.s, "SELECT min(due) t FROM goes WHERE state = 'open'")!.t; }
  waiting(): Row[] { return this.s.all("SELECT o.key, o.mailbox, g.address, g.tries, g.due, g.code, g.words FROM goes g JOIN outs o ON o.n = g.out WHERE g.state = 'open' ORDER BY g.due LIMIT 500"); }
}
