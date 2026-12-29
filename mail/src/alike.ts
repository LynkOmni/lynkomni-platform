/** Lookalike watch: somebody who wants to pass for a company registers a name that looks like its own. This makes the names such people choose and asks the internet's address book which of them exist. It asks about names only and writes nothing about people. A name that is registered but has no entry in the address book can't be seen this way. */
import { mustBe as need } from "./deeds.js"; import { NotNow, type Dns } from "./dns.js"; import { houseOf } from "./links.js"; import { readable } from "./twin.js"; import { one, shape, type Row, type Sql } from "./store.js";
/** What was done to the name: a sign that looks the same, a letter of another alphabet, a slip of the finger, a word beside it, another ending. */
export type AlikeHow = "look" | "foreign" | "typo" | "word" | "ending"; export type AlikeSays = "" | "ours" | "fine" | "stop";
export interface Alike { name: string; /** As people read it. */ shown: string; domain: string; how: AlikeHow; first: number; /** Emails can come from it, or go to it. */ mail: boolean; /** It has a web page. */ web: boolean; gone: boolean; says: AlikeSays; /** It was not there when the watch looked before. */ fresh: boolean }
const SIGNS: [string, string[]][] = [["rn", ["m"]], ["m", ["rn", "nn"]], ["w", ["vv"]], ["vv", ["w"]], ["d", ["cl"]], ["cl", ["d"]], ["o", ["0"]], ["0", ["o"]], ["l", ["1", "i"]], ["i", ["1", "l", "j"]], ["1", ["l", "i"]], ["s", ["5"]], ["e", ["3"]], ["a", ["4"]], ["b", ["8"]], ["g", ["q", "9"]], ["q", ["g"]], ["u", ["v"]], ["v", ["u"]], ["z", ["2"]], ["t", ["7"]]];
const OTHER: Record<string, string> = { a: "а", c: "с", e: "е", i: "і", j: "ј", o: "о", p: "р", s: "ѕ", x: "х", y: "у" };
const WORDS = ["login", "secure", "support", "pay", "payments", "mail", "account", "accounts", "billing", "invoice", "verify", "help", "online", "portal", "service", "team", "hr", "office", "group", "app"];
const ENDINGS = ["com", "net", "org", "co", "info", "biz", "io", "app", "online", "site", "shop", "store", "xyz", "top", "click", "live", "support", "email", "pro", "cc", "me", "us", "eu", "co.uk"];
const KEYS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"]; const beside = (c: string): string[] => { for (const r of KEYS) { const i = r.indexOf(c); if (i >= 0) return [r[i - 1], r[i + 1]].filter((x): x is string => !!x); } return []; };
const plainName = (s: string): boolean => /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(s) && !s.includes("--");
/** At most so many names are watched for one of ours, the most dangerous first. */ export const ALIKE_MOST = 400;
/** The names people choose who want to be taken for this one. Always the same list in the same order. */
export function namesLike(domain: string, own: string[] = []): { name: string; how: AlikeHow }[] {
  const house = houseOf(domain.toLowerCase()), dot = house.indexOf("."), l = readable(house.slice(0, dot)), end = house.slice(dot + 1), out = new Map<string, AlikeHow>(), mine = new Set([house, ...own.map((d) => houseOf(d))]), ascii = /^[a-z0-9-]+$/.test(l);
  const put = (label: string, how: AlikeHow, e = end): void => { if (!plainName(label)) return; const n = `${label}.${e}`; if (!mine.has(n) && !out.has(n)) out.set(n, how); };
  if (!ascii) { for (const e of ENDINGS) put(house.slice(0, dot), "ending", e); return [...out].map(([name, how]) => ({ name, how })).slice(0, ALIKE_MOST); }
  if (l.length > 3) for (const [from, to] of SIGNS) for (let i = l.indexOf(from); i >= 0; i = l.indexOf(from, i + 1)) for (const t of to) put(l.slice(0, i) + t + l.slice(i + from.length), "look");
  const abroad = (s: string): void => { try { const n = new URL(`https://${s}.${end}`).hostname; if (n.startsWith("xn--") && !out.has(n)) out.set(n, "foreign"); } catch { /* no such name can be registered */ } }; for (let i = 0; i < l.length; i++) if (OTHER[l[i]!]) abroad(l.slice(0, i) + OTHER[l[i]!]! + l.slice(i + 1)); if ([...l].every((c) => OTHER[c])) abroad([...l].map((c) => OTHER[c]!).join(""));
  for (const w of WORDS) { put(`${l}-${w}`, "word"); put(`${w}-${l}`, "word"); } for (const e of ENDINGS) put(l, "ending", e); if (l.includes("-")) put(l.replace(/-/g, ""), "typo");
  if (l.length > 3) { for (let i = 0; i < l.length; i++) put(l.slice(0, i) + l.slice(i + 1), "typo"); for (let i = 0; i + 1 < l.length; i++) if (l[i] !== l[i + 1]) put(l.slice(0, i) + l[i + 1]! + l[i]! + l.slice(i + 2), "typo"); for (let i = 0; i < l.length; i++) put(l.slice(0, i) + l[i]! + l.slice(i), "typo"); for (let i = 0; i < l.length; i++) for (const c of beside(l[i]!)) put(l.slice(0, i) + c + l.slice(i + 1), "typo"); }
  for (const w of WORDS) { put(`${l}${w}`, "word"); put(`${w}${l}`, "word"); } return [...out].map(([name, how]) => ({ name, how })).slice(0, ALIKE_MOST);
}
export interface AlikeSeen { name: string; there: boolean; mail: boolean; web: boolean }
/** Asks about these names, a few at a time. A name nobody could answer for is left out, so that it is asked again. */
export async function askAlike(dns: Dns, names: string[]): Promise<AlikeSeen[]> {
  const out: AlikeSeen[] = [], one = async (name: string): Promise<void> => { try {
    if (dns.ns) { if (!(await dns.ns(name)).length) { out.push({ name, there: false, mail: false, web: false }); return; } }
    const [mx, a] = await Promise.all([dns.mx(name), dns.a(name)]), mail = mx.some((m) => m.host && m.host !== "."), web = a.length > 0; out.push({ name, there: !!dns.ns || mail || web, mail, web });
  } catch (e) { if (!(e instanceof NotNow)) throw e; } }; const line = [...names]; await Promise.all(Array.from({ length: 10 }, async () => { for (let n = line.shift(); n; n = line.shift()) await one(n); })); return out;
}
/** So many names in one go, and so many goes in one night. */ export const ALIKE_STEP = 60, ALIKE_NIGHT = 5;
const DAY = 86_400_000, HOUR = 3_600_000;
export interface AlikeState { rows: Alike[]; /** How far the watch has come with the first look at all names. */ done: number; all: number; /** When it last had looked at all of them. */ last: number }
export class AlikeBook {
  constructor(private s: Sql) {
    shape(s, "alikes", [["CREATE TABLE alikes (name TEXT PRIMARY KEY, domain TEXT NOT NULL, how TEXT NOT NULL, first INTEGER NOT NULL, seen INTEGER NOT NULL, mail INTEGER NOT NULL, web INTEGER NOT NULL, gone INTEGER NOT NULL DEFAULT 0, says TEXT NOT NULL DEFAULT '', who TEXT NOT NULL DEFAULT '', fresh INTEGER NOT NULL DEFAULT 0, told INTEGER NOT NULL DEFAULT 0) WITHOUT ROWID",
      "CREATE TABLE alike_rounds (domain TEXT PRIMARY KEY, n INTEGER NOT NULL DEFAULT 0, rounds INTEGER NOT NULL DEFAULT 0, began INTEGER NOT NULL DEFAULT 0, last INTEGER NOT NULL DEFAULT 0, stood INTEGER NOT NULL DEFAULT 0) WITHOUT ROWID"]]);
  }
  private round(d: string): { n: number; rounds: number; last: number } { return one<{ n: number; rounds: number; last: number }>(this.s, "SELECT n, rounds, last FROM alike_rounds WHERE domain = ?", d) ?? { n: 0, rounds: 0, last: 0 }; }
  /** The next names to ask about: the domain that has waited longest, from where the last look stopped. */
  next(domains: string[], most = ALIKE_STEP): { domain: string; names: { name: string; how: AlikeHow }[] } | null {
    if (!domains.length) return null; const l = domains.map((d) => ({ d, ...this.round(d) })).sort((a, b) => a.rounds - b.rounds || b.n - a.n || a.last - b.last || (a.d < b.d ? -1 : 1))[0]!; return { domain: l.d, names: namesLike(l.d, domains).slice(l.n, l.n + most) };
  }
  /** Writes down what was found, and moves on. The first look at all names of a domain only shows how things stand; what appears later is new. */
  found(domain: string, asked: { name: string; how: AlikeHow }[], seen: AlikeSeen[], all: number, now: number): void {
    const r = this.round(domain), by = new Map(asked.map((a) => [a.name, a.how])); for (const x of seen) {
      const how = by.get(x.name); if (!how) continue; const had = one<{ gone: number }>(this.s, "SELECT gone FROM alikes WHERE name = ?", x.name);
      if (!x.there) { if (had && !had.gone) this.s.run("UPDATE alikes SET gone = 1, mail = 0, web = 0, seen = ? WHERE name = ?", now, x.name); continue; } const fresh = r.rounds > 0 && (!had || had.gone) ? 1 : 0;
      this.s.run("INSERT INTO alikes (name, domain, how, first, seen, mail, web, fresh) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (name) DO UPDATE SET seen = excluded.seen, mail = excluded.mail, web = excluded.web, gone = 0, first = CASE WHEN gone = 1 THEN excluded.first ELSE first END, fresh = max(fresh, excluded.fresh), told = CASE WHEN gone = 1 OR (excluded.mail > mail AND says = '') THEN 0 ELSE told END", x.name, domain, how, now, now, x.mail ? 1 : 0, x.web ? 1 : 0, fresh);
    }
    const n = r.n + asked.length, over = !asked.length || n >= all; this.s.run("INSERT INTO alike_rounds (domain, n, rounds, last) VALUES (?, ?, ?, ?) ON CONFLICT (domain) DO UPDATE SET n = excluded.n, rounds = excluded.rounds, last = excluded.last", domain, over ? 0 : n, r.rounds + (over ? 1 : 0), over ? now : r.last);
  }
  state(domains: string[], now: number): AlikeState {
    const mine = new Set(domains), rows = this.s.all<Row>("SELECT * FROM alikes ORDER BY says = '' DESC, gone, fresh DESC, mail DESC, first DESC, name LIMIT 2000").filter((r) => mine.has(r["domain"] as string)).map((r): Alike => ({ name: r["name"] as string, shown: (r["name"] as string).split(".").map(readable).join("."), domain: r["domain"] as string, how: r["how"] as AlikeHow, first: r["first"] as number, mail: r["mail"] === 1, web: r["web"] === 1, gone: r["gone"] === 1, says: r["says"] as AlikeSays, fresh: r["fresh"] === 1 && (r["first"] as number) > now - 30 * DAY }));
    const at = domains.map((d) => ({ ...this.round(d), all: namesLike(d, domains).length })); return { rows, done: at.reduce((n, r) => n + (r.rounds ? r.all : r.n), 0), all: at.reduce((n, r) => n + r.all, 0), last: at.length ? Math.min(...at.map((r) => r.last)) : 0 };
  }
  /** Whether somebody may look again now: the whole list once an hour at most. */
  may(domains: string[], now: number): boolean { return domains.some((d) => { const r = this.round(d); return !r.rounds || r.n > 0 || r.last < now - HOUR; }); }
  say(name: string, says: AlikeSays, who: string): void { need(["", "ours", "fine", "stop"].includes(says) && this.s.run("UPDATE alikes SET says = ?, who = ? WHERE name = ?", says, who, name), "alike_unknown", name.slice(0, 80)); }
  /** An email from there is held back, and so is one from a name below it. */
  stops(domain: string): boolean { return !!one(this.s, "SELECT 1 FROM alikes WHERE name = ? AND says = 'stop'", houseOf(domain)); }
  /** New names nobody has been told about, once. */
  tell(): { name: string; domain: string; mail: boolean }[] { const l = this.s.all<{ name: string; domain: string; mail: number }>("SELECT name, domain, mail FROM alikes WHERE fresh = 1 AND told = 0 AND gone = 0 AND says = '' ORDER BY mail DESC, name LIMIT 50").map((r) => ({ name: r.name, domain: r.domain, mail: r.mail === 1 })); this.s.run("UPDATE alikes SET told = 1 WHERE fresh = 1"); return l; }
  /** The first look at every name of a domain is over, and it wasn't said yet: how many of them exist. */
  stood(domains: string[]): { domain: string; count: number }[] { const out: { domain: string; count: number }[] = []; for (const d of domains) if (this.round(d).rounds && this.s.run("UPDATE alike_rounds SET stood = 1 WHERE domain = ? AND stood = 0", d)) { const count = one<{ n: number }>(this.s, "SELECT count(*) n FROM alikes WHERE domain = ? AND gone = 0 AND says = ''", d)!.n; if (count) out.push({ domain: d, count }); } return out; }
}
