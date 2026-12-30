/** Where data stays. A company chooses the region in which its mail is kept and worked on; everything of it lies in machines and storage that never leave it. A machine can't be carried from one region to another, so a move makes a new one there, copies everything, compares
 * every row, and only then takes the old one down. A mailbox is closed only while it is copied itself; an email that comes in then is sent again by its sender's server. */
import { MailError } from "./wrong.js"; import { mustBe as need } from "./deeds.js"; import { sha256Hex, utf8 } from "./bytes.js"; import { one, shape, type Blobs, type Row, type Sql, type Value } from "./store.js";
/** The regions we know. "" stands for no choice: kept wherever it is quickest. */
export const REGIONS = ["eu", "us"] as const;
export interface RegionState { /** Where a machine of this company is asked first. */ at: string; /** While something still lies in a second region: which one. */ other: string | null; phase: "" | "going" | "sweeping"; /** Where something new is made. */ born: string; since: number; /** How far a move is. */ done: number; all: number; files: number; wrong: string }
export const HERE: RegionState = { at: "", other: null, phase: "", born: "", since: 0, done: 0, all: 0, files: 0, wrong: "" };
/** The region everything ends up in. */
export const headed = (r: RegionState): string => r.phase === "going" ? r.other! : r.at;

/** A place is a house and a region in it: "eu" in the first house, "b:" or "b:eu" in a second one that the whole system moves to. */
export const houseOf = (place: string): string => { const i = place.indexOf(":"); return i < 0 ? "" : place.slice(0, i + 1); }, regionIn = (place: string): string => place.slice(houseOf(place).length);
/** What a company sees of it: its region. That the servers behind it change isn't its business. */
export function seenBy(r: RegionState): RegionState { const at = regionIn(r.at), other = r.other === null ? null : regionIn(r.other); return other === null || other === at ? { ...r, at, other: null, phase: "", born: regionIn(r.born) } : { ...r, at, other, born: regionIn(r.born) }; }

/** The part of the registry that knows where each company is. */
export class RegionBook {
  constructor(private s: Sql) { shape(s, "regions", [["CREATE TABLE regions (company TEXT PRIMARY KEY, at TEXT NOT NULL, other TEXT, phase TEXT NOT NULL DEFAULT '', born TEXT NOT NULL, since INTEGER NOT NULL, done INTEGER NOT NULL DEFAULT 0, whole INTEGER NOT NULL DEFAULT 0, files INTEGER NOT NULL DEFAULT 0, wrong TEXT NOT NULL DEFAULT '') WITHOUT ROWID"], ["CREATE TABLE region_home (one INTEGER PRIMARY KEY CHECK (one = 1), at TEXT NOT NULL)"]]); }
  /** The place of everybody who never chose: these servers, or after a move of the whole system the new ones. */ home(): string { return one<{ at: string }>(this.s, "SELECT at FROM region_home")?.at ?? ""; }
  /** From now on whoever is new begins there. Everybody who is here already is written down where they are. */
  homeTo(to: string, all: string[], now: number): void { const was = this.home(); if (was === to) return; this.s.tx(() => { for (const c of all) this.first(c, was, now); this.s.run("INSERT INTO region_home (one, at) VALUES (1, ?) ON CONFLICT (one) DO UPDATE SET at = excluded.at", to); }); }
  /** Companies that aren't in this house yet, and those on their way. */
  outside(house: string, n: number): { company: string; at: string; phase: string }[] { return this.s.all<{ company: string; at: string; phase: string }>("SELECT company, at, phase FROM regions WHERE phase <> '' OR (CASE WHEN instr(at, ':') THEN substr(at, 1, instr(at, ':')) ELSE '' END) <> ? ORDER BY phase = '', company LIMIT ?", house, n); }
  inside(house: string): { in: number; all: number } { const r = one<{ a: number; b: number }>(this.s, "SELECT count(*) b, sum(phase = '' AND (CASE WHEN instr(at, ':') THEN substr(at, 1, instr(at, ':')) ELSE '' END) = ?) a FROM regions", house)!; return { in: r.a ?? 0, all: r.b }; }
  of(company: string): RegionState { const r = one<Row>(this.s, "SELECT * FROM regions WHERE company = ?", company); return r ? { at: r["at"] as string, other: r["other"] as string | null, phase: r["phase"] as RegionState["phase"], born: r["born"] as string, since: r["since"] as number, done: r["done"] as number, all: r["whole"] as number, files: r["files"] as number, wrong: r["wrong"] as string } : { ...HERE, at: this.home(), born: this.home() }; }
  /** For a company that has nothing yet: it is made there from the start. */
  first(company: string, to: string, now: number): void { this.s.run("INSERT INTO regions (company, at, born, since) VALUES (?, ?, ?, ?) ON CONFLICT (company) DO NOTHING", company, to, to, now); }
  go(company: string, to: string, now: number): RegionState { const r = this.of(company); need(!r.phase, "region_moving"); need(r.at !== to, "region_same"); this.s.run("INSERT INTO regions (company, at, other, phase, born, since) VALUES (?, ?, ?, 'going', ?, ?) ON CONFLICT (company) DO UPDATE SET other = excluded.other, phase = 'going', born = excluded.born, since = excluded.since, done = 0, whole = 0, files = 0, wrong = ''", company, r.at, to, r.at, now); return this.of(company); }
  /** The company itself is there now, so whatever is new is made there. */
  late(company: string): void { this.s.run("UPDATE regions SET born = other WHERE company = ? AND phase = 'going'", company); }
  flip(company: string): void { this.s.run("UPDATE regions SET at = other, other = at, phase = 'sweeping' WHERE company = ? AND phase = 'going'", company); }
  over(company: string, now: number): void { this.s.run("UPDATE regions SET other = NULL, phase = '', since = ?, wrong = '' WHERE company = ? AND phase = 'sweeping'", now, company); }
  forget(company: string): void { this.s.run("DELETE FROM regions WHERE company = ?", company); }
  say(company: string, x: { done: number; all: number; files: number; wrong: string }): void { this.s.run("UPDATE regions SET done = ?, whole = ?, files = ?, wrong = ? WHERE company = ?", x.done, x.all, x.files, x.wrong.slice(0, 200), company); }
}

/** One machine's own ground: whether it is open, and everything it keeps, page by page. */
export interface Page { rows: { t: string; r: Record<string, Value>[] }[]; next: After | null; hash: string }
export interface After { t: number; k: Value[] | null }
export interface Plan { first: string[]; last: string[]; /** Nothing was ever kept here. */ empty: boolean; /** Everything was taken over before; only the answer got lost. */ moved: boolean }
const PAGE = 1_000_000, KEY = "_n_", name = (t: string): string => `"${t.replace(/"/g, '""')}"`, tidy = (r: Record<string, Value>): Record<string, Value> => { for (const [k, v] of Object.entries(r)) if ((v as unknown) instanceof ArrayBuffer) r[k] = new Uint8Array(v as unknown as ArrayBuffer); return r; }, sizeOf = (r: Record<string, Value>): number => { let n = 16; for (const v of Object.values(r)) n += typeof v === "string" ? v.length + 8 : v instanceof Uint8Array ? v.length * 1.4 + 20 : 12; return n; };
export class Ground {
  constructor(private s: Sql) {}
  private has(t: string): boolean { return !!one(this.s, "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?", t); }
  /** Nothing was ever kept here. */
  empty(): boolean { return !this.has("shape") && !this.has("ground"); }
  state(now: number): { is: "open" | "shut" | "loading" | "moved"; to: string } { if (!this.has("ground")) return { is: "open", to: "" }; const r = one<{ state: string; to_at: string; until: number }>(this.s, "SELECT * FROM ground"); if (!r || (r.state === "shut" && r.until <= now)) return { is: "open", to: "" }; return { is: r.state as "shut", to: r.to_at }; }
  private set(state: string, to: string, until: number): void { this.s.run("CREATE TABLE IF NOT EXISTS ground (one INTEGER PRIMARY KEY CHECK (one = 1), state TEXT NOT NULL, to_at TEXT NOT NULL, until INTEGER NOT NULL)"); this.s.run("INSERT INTO ground (one, state, to_at, until) VALUES (1, ?, ?, ?) ON CONFLICT (one) DO UPDATE SET state = excluded.state, to_at = excluded.to_at, until = excluded.until", state, to, until); }
  /** The tables that hold something of their own. A search list keeps its inner tables itself. */
  private tables(): { name: string; sql: string }[] { const all = this.s.all<{ name: string; sql: string }>("SELECT name, sql FROM sqlite_master WHERE type = 'table' AND sql IS NOT NULL ORDER BY rowid").filter((t) => !/^(sqlite_|_cf_|__cf|ground$)/.test(t.name)), lists = all.filter((t) => /^\s*CREATE VIRTUAL/i.test(t.sql)).map((t) => t.name); return all.filter((t) => !lists.some((l) => t.name.startsWith(`${l}_`) && /^(data|idx|content|docsize|config)$/.test(t.name.slice(l.length + 1)))); }
  /** Closes the ground for everybody but the move, for a while: if the move breaks off, it opens again by itself. */
  /** What a move finds here: nothing yet, a copy that was never finished, or the thing itself. */
  found(now: number): "none" | "half" | "here" | "moved" { if (this.empty()) return "none"; const is = this.state(now).is; return is === "moved" ? "moved" : is === "loading" ? "half" : "here"; }
  shut(now: number, until: number): Plan { if (this.state(now).is === "moved") return { empty: true, moved: true, first: [], last: [] }; const empty = !this.has("shape"); this.set("shut", "", until); return { empty, moved: false, first: this.tables().map((t) => t.sql), last: this.s.all<{ sql: string }>("SELECT sql FROM sqlite_master WHERE type IN ('index', 'trigger', 'view') AND sql IS NOT NULL ORDER BY type, rowid").map((r) => r.sql) }; }
  /** Stays closed for longer. What opened by itself in between may have changed, so then the copy is begun again. */
  longer(now: number, until: number): void { need(this.state(now).is === "shut", "region_not_shut"); this.set("shut", "", until); }
  open(): void { this.s.run("DROP TABLE IF EXISTS ground"); }
  /** Something that never held anything comes back: the sign that it had gone away is taken down. */ free(now: number): void { if (this.state(now).is === "moved") this.open(); }
  /** Opens it, unless it lies elsewhere now. */ reopen(now: number): void { if (this.state(now).is !== "moved") this.open(); }
  private keys(sql: string): { where: string; order: string; rowid: boolean } { if (!/WITHOUT\s+ROWID/i.test(sql)) return { where: `rowid > ?`, order: "rowid", rowid: true }; const k = (/PRIMARY\s+KEY\s*\(([^)]+)\)/i.exec(sql)?.[1]?.split(",") ?? [/[(,]\s*("?\w+"?)[^,()]*(?:\([^)]*\))?[^,()]*PRIMARY\s+KEY/i.exec(sql)?.[1] ?? ""]).map((x) => x.trim().split(/\s+/)[0]!); need(k[0], "region_table", sql.slice(0, 60)); return { where: `(${k.join(", ")}) > (${k.map(() => "?").join(", ")})`, order: k.join(", "), rowid: false }; }
  /** The next part of everything, in an order that is the same on every ground. */
  async page(after: After | null, only = false): Promise<Page> {
    const l = this.tables(), rows: Page["rows"] = []; let at: After | null = after ?? { t: 0, k: null }, size = 0;
    while (at && size < PAGE) {
      const t: { name: string; sql: string } | undefined = l[at.t]; if (!t) { at = null; break; } const k = this.keys(t.sql), got: Record<string, Value>[] = this.s.all<Record<string, Value>>(`SELECT ${k.rowid ? `rowid AS ${KEY}, ` : ""}* FROM ${name(t.name)} ${at.k ? `WHERE ${k.where}` : ""} ORDER BY ${k.order} LIMIT 100`, ...(at.k ?? [])).map(tidy), part: Record<string, Value>[] = [];
      for (const r of got) { part.push(r); size += sizeOf(r); if (size >= PAGE) break; } if (part.length) rows.push({ t: t.name, r: part }); const last = part.at(-1);
      at = part.length === got.length && got.length < 100 ? { t: at.t + 1, k: null } : { t: at.t, k: k.rowid ? [last![KEY]!] : k.order.split(", ").map((c) => last![c.replace(/"/g, "")]!) };
    }
    const next = at && l[at.t] ? at : null; return { rows: only ? [] : rows, next, hash: await sha256Hex(utf8(JSON.stringify(rows, (_k, v: unknown) => v instanceof Uint8Array ? [...v] : v))) };
  }
  /** Makes room for what comes: the same tables, and nothing in them. */
  begin(first: string[]): void { this.clear(); this.set("loading", "", 0); this.s.tx(() => { for (const q of first) this.s.run(q); }); }
  load(rows: Page["rows"]): void {
    need(this.state(0).is === "loading", "region_not_loading"); this.s.tx(() => { for (const { t, r } of rows) { const own = /\b"?(\w+)"?\s+INTEGER\s+PRIMARY\s+KEY/i.exec(one<{ sql: string }>(this.s, "SELECT sql FROM sqlite_master WHERE name = ?", t)!.sql) !== null; for (const x of r) { const c = Object.keys(x).filter((k) => k !== KEY || !own); this.s.run(`INSERT OR REPLACE INTO ${name(t)} (${c.map((k) => k === KEY ? "rowid" : name(k)).join(", ")}) VALUES (${c.map(() => "?").join(", ")})`, ...c.map((k) => x[k]!)); } } });
  }
  /** Everything is here and was compared: the indexes are made, and the ground opens, or stays closed until the old one is taken down. */
  finish(last: string[], open = true): void { need(this.state(0).is === "loading", "region_not_loading"); this.s.tx(() => { for (const q of last) this.s.run(q); }); if (open) this.open(); }
  /** What lay here lies elsewhere now. Only a sign stays, so that whoever comes here is sent on. */
  gone(to: string, now: number): void { need(this.state(now).is === "shut", "region_not_shut"); this.clear(); this.set("moved", to, 0); }
  /** Nothing of it stays, not even a sign. */
  wipe(): void { this.clear(); }
  private clear(): void { this.s.tx(() => { for (const x of this.s.all<{ type: string; name: string }>("SELECT type, name FROM sqlite_master WHERE type IN ('trigger', 'view')")) this.s.run(`DROP ${x.type} ${name(x.name)}`); for (const t of this.tables()) this.s.run(`DROP TABLE ${name(t.name)}`); this.s.run("DROP TABLE IF EXISTS ground"); }); }
}

/** The storage for files, in as many regions as there are. While a company moves, what is new goes to the new region, and what isn't there yet is still read in the old one. */
export class RegionBlobs implements Blobs {
  constructor(private in_: (region: string) => Blobs, private where: (company: string) => Promise<RegionState>) {}
  private async at(key: string): Promise<{ to: Blobs; old: Blobs | null }> { const c = /^co\/([^/]+)\//.exec(key)?.[1], r = c ? await this.where(c) : HERE, to = headed(r); return { to: this.in_(to), old: r.other === null ? null : this.in_(to === r.at ? r.other : r.at) }; }
  async put(key: string, b: Uint8Array): Promise<void> { await (await this.at(key)).to.put(key, b); }
  async putNew(key: string, b: Uint8Array): Promise<void> { const x = await this.at(key), had = x.old ? await x.old.get(key) : null; await x.to.putNew(key, had ?? b); }
  async get(key: string): Promise<Uint8Array | null> { const x = await this.at(key); return await x.to.get(key) ?? (x.old ? await x.old.get(key) ?? await x.to.get(key) : null); }                    // the last look: it may have been carried over between the first two
  /** The old one first: a copy that is on its way at this moment sees that, and doesn't bring it back. */
  async del(key: string): Promise<void> { const x = await this.at(key); if (x.old) await x.old.del(key); await x.to.del(key); }
  async list(prefix: string, limit = 100_000): Promise<string[]> { const x = await this.at(prefix), a = await x.to.list(prefix, limit); return x.old ? [...new Set([...a, ...await x.old.list(prefix, limit)])].sort().slice(0, limit) : a; }
}

/** What the move needs from the server it runs on. */
export interface Yard {
  now(): number; /** After this time every machine has heard of a change in the registry. */ told: number;
  registry: { of(c: string): Promise<RegionState>; late(c: string): Promise<void>; flip(c: string): Promise<void>; over(c: string, now: number): Promise<void>; say(c: string, x: { done: number; all: number; files: number; wrong: string }): Promise<void> };
  /** The mailboxes of the company, asked where it is now. */ boxes(company: string): Promise<string[]>;
  ground(region: string, kind: Kind, name: string, do_: string, ...a: unknown[]): Promise<unknown>;
  /** The storage as it lies there, without our own lock on it. */ files(region: string): Blobs & { some(prefix: string, after: string, n: number): Promise<string[]> };
  /** Everything is over: written into the company's record of actions. */ tell(company: string, from: string, to: string): Promise<void>;
}
export type Kind = "COMPANY" | "MAILBOX" | "OUTBOX" | "SHARES"; export const ROAMS: readonly string[] = ["COMPANY", "MAILBOX", "OUTBOX", "SHARES"];
interface Going { company: string; from: string; to: string; step: "told" | "files" | "boxes" | "company" | "rest" | "flip" | "sweep"; wait: number; after: string; files: number; done: string[]; todo: [Kind, string][]; now: Stage | null; tries: number; wrong: string }
const SHUT = 10 * 60_000, FEW = 20;
export class Mover {
  constructor(private s: Sql, private y: Yard) { shape(s, "mover", [["CREATE TABLE going (one INTEGER PRIMARY KEY CHECK (one = 1), data TEXT NOT NULL)"]]); }
  private get(): Going | null { const r = one<{ data: string }>(this.s, "SELECT data FROM going"); return r ? JSON.parse(r.data) as Going : null; }
  private set(g: Going): void { this.s.run("INSERT INTO going (one, data) VALUES (1, ?) ON CONFLICT (one) DO UPDATE SET data = excluded.data", JSON.stringify(g)); }
  start(company: string, from: string, to: string): void { if (!this.get()) this.set({ company, from, to, step: "told", wait: this.y.now() + this.y.told, after: "", files: 0, done: [], todo: [], now: null, tries: 0, wrong: "" }); }
  nextWake(): number | null { const g = this.get(); return g ? Math.max(g.wait, this.y.now()) : null; }
  /** Works for a while and stops at a point it can go on from. */
  async work(until: number): Promise<void> {
    let first = true; for (let g = this.get(); g && (first || this.y.now() < until) && g.wait <= this.y.now(); g = this.get()) {
      first = false;
      try { await this.next(g); if (g.tries) { g.tries = 0; g.wrong = ""; } } catch (e) { g.tries++; g.wrong = e instanceof Error ? e.message : String(e); if (g.now && !/^place_shut/.test(g.wrong)) g.now = null; g.wait = this.y.now() + Math.min(30 * 60_000, 2000 * 2 ** Math.min(g.tries, 10)); }                    // whatever broke, this one is begun again from its first row; what was closed opens by itself
      if (g.step === "sweep" && g.after === "over") { this.s.run("DELETE FROM going"); return; } this.set(g); await this.y.registry.say(g.company, { done: g.done.length, all: g.done.length + g.todo.length, files: g.files, wrong: g.tries > 2 ? g.wrong : "" });
    }
  }
  private grounds(id: string, c: string): [Kind, string][] { return [["OUTBOX", `${c}/${id}`], ["SHARES", `${c}/${id}`], ["MAILBOX", `${c}/${id}`]]; }
  private async left(g: Going): Promise<[Kind, string][]> { const all: [Kind, string][] = [["OUTBOX", `${g.company}/_team`], ...(await this.y.boxes(g.company)).flatMap((id) => this.grounds(id, g.company))], had = new Set(g.done); return all.filter(([k, n]) => !had.has(`${k} ${n}`)); }
  private async next(g: Going): Promise<void> {
    const y = this.y; switch (g.step) {
      case "told": g.step = "files"; return;
      case "files": if (!await this.carry(g, false)) { g.step = "boxes"; g.after = ""; g.todo = await this.left(g); } return;
      case "boxes": if (g.todo.length) { await this.move(g); return; } g.todo = await this.left(g); if (!g.todo.length) { g.step = "company"; g.todo = [["COMPANY", g.company]]; } return;
      case "company": if (g.todo.length) { await this.move(g); return; } await y.registry.late(g.company); g.step = "rest"; g.todo = await this.left(g); return;
      case "rest": if (g.todo.length) { await this.move(g); return; } g.todo = await this.left(g); if (g.todo.length) return; g.step = "flip"; return;
      case "flip": await y.registry.flip(g.company); g.step = "sweep"; g.wait = y.now() + y.told; g.after = ""; return;
      case "sweep": if (await this.carry(g, true)) return; if ((await y.files(g.from).some(`co/${g.company}/`, "", 1)).length) { g.after = ""; return; } await y.registry.over(g.company, y.now()); await y.tell(g.company, g.from, g.to); g.after = "over"; return;
    }
  }
  /** Carries some files over. True while there may be more. */
  private async carry(g: Going, away: boolean): Promise<boolean> {
    const a = this.y.files(g.from), b = this.y.files(g.to), l = await a.some(`co/${g.company}/`, g.after, FEW); if (!l.length) return false;
    await Promise.all(l.map(async (k) => { const x = await a.get(k); if (!x) return; await b.putNew(k, x); if (away) { need(await b.get(k), "region_file", k); await a.del(k); } else if (!(await a.some(k, "", 1)).includes(k)) await b.del(k); })); g.after = l.at(-1)!; g.files += away ? 0 : l.length; return true;
  }
  private async move(g: Going): Promise<void> { const [kind, n] = g.todo[0]!; g.now = await carryOver(async (r, d, ...a) => this.y.ground(r, kind, n, d, ...a), g.from, g.to, n, g.now); if (g.now) return; g.done.push(`${kind} ${n}`); g.todo.shift(); }
}
/** How far one machine is on its way. */ export interface Stage { stage: "shut" | "copy" | "check" | "open" | "gone"; after: After | null; last: string[]; hashes: string }
/** One machine, a step at a time: closed, copied, compared, opened there, and only then taken down here. Null: it is over there. */
export async function carryOver(at: (place: string, what: string, ...a: unknown[]) => Promise<unknown>, from: string, to: string, n: string, m: Stage | null, /** How long the old one stays closed at the very end. */ end = SHUT): Promise<Stage | null> {
  if (!m) { const p = await at(from, "shut", SHUT) as Plan; if (p.moved) { await at(to, "reopen"); await at(to, "wake"); return null; } if (p.empty) { await at(to, "free"); await at(from, "gone", to); return null; } await at(to, "begin", p.first); return { stage: "copy", after: null, last: p.last, hashes: "" }; }
  if (m.stage === "copy") { const p = await at(from, "page", m.after, false, SHUT) as Page; await at(to, "load", p.rows); m.hashes = await sha256Hex(utf8(m.hashes + p.hash)); m.after = p.next; if (!p.next) { m.stage = "check"; m.last.push(m.hashes); m.hashes = ""; } return m; }
  if (m.stage === "check") { const p = await at(to, "page", m.after, true, 0) as Page; m.hashes = await sha256Hex(utf8(m.hashes + p.hash)); m.after = p.next; if (!p.next) { need(m.hashes === m.last.pop(), "region_differs", n); m.stage = "open"; } return m; }
  if (m.stage === "open") { await at(from, "page", null, true, end); await at(to, "finish", m.last, false); m.stage = "gone"; } await at(from, "gone", to); await at(to, "reopen"); await at(to, "wake"); return null;                    // never do two of them answer
}
/** A call that came while its machine was being moved. */
export const shutNow = (): never => { throw new MailError("place_shut"); };
