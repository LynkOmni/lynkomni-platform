/** Closing an account for good, in the app that is sold. The owner asks once more who they are, a week goes by in which everything works and one press takes it back, and then every place where something of it lay is emptied: the sign-ins, the names, every mailbox, every file,
 * the company's own record. Nothing can be brought back after that, by us neither. While a case is open nothing goes, and the closing waits for it. */
import { mustBe as need } from "./deeds.js"; import { blake2b } from "./argon2.js"; import { hex, randomName, sha256Hex, utf8 } from "./bytes.js"; import { plain } from "./address.js"; import { one, shape, type Sql } from "./store.js"; import type { Far } from "./post.js"; import type { Company, Registry } from "./company.js"; import type { SignIn } from "./signin.js"; import type { Kind } from "./region.js";
const DAY = 86_400_000;
/** How long one can change one's mind, and when it is said once more. */ export const BYE_WAIT = 7 * DAY, BYE_SOON = DAY;
/** What the company itself remembers of it. */ export const BYE_STEP = ["CREATE TABLE bye (one INTEGER PRIMARY KEY CHECK (one = 1), at INTEGER NOT NULL, was TEXT NOT NULL)"];
export interface ByeState { asked: number; at: number; /** wait: the week. held: over, but a case keeps it. going: it is being emptied, and nothing stops it. */ phase: "wait" | "held" | "going"; /** What it can't get past. */ wrong: string }

/** The part of the registry that knows who is leaving, and which names were somebody's once. */
export class ByeBook {
  constructor(private s: Sql) { shape(s, "byes", [["CREATE TABLE byes (company TEXT PRIMARY KEY, asked INTEGER NOT NULL, at INTEGER NOT NULL, phase TEXT NOT NULL, wrong TEXT NOT NULL DEFAULT '') WITHOUT ROWID", "CREATE TABLE bye_names (code TEXT PRIMARY KEY) WITHOUT ROWID", "CREATE TABLE bye_salt (one INTEGER PRIMARY KEY CHECK (one = 1), salt TEXT NOT NULL)", "CREATE TABLE bye_days (day INTEGER PRIMARY KEY, n INTEGER NOT NULL)"]]); }
  of(company: string): ByeState | null { return one<ByeState>(this.s, "SELECT asked, at, phase, wrong FROM byes WHERE company = ?", company) ?? null; }
  all(): { company: string; at: number }[] { return this.s.all("SELECT company, at FROM byes ORDER BY company"); }
  ask(company: string, now: number): ByeState { this.s.run("INSERT INTO byes (company, asked, at, phase) VALUES (?, ?, ?, 'wait') ON CONFLICT (company) DO NOTHING", company, now, now + BYE_WAIT); return this.of(company)!; }
  /** Taken back. Once the emptying has begun there is nothing to go back to. */
  stop(company: string): void { need(this.of(company)?.phase !== "going", "bye_late"); this.s.run("DELETE FROM byes WHERE company = ?", company); }
  say(company: string, phase: "wait" | "held", wrong: string): void { this.s.run("UPDATE byes SET phase = CASE phase WHEN 'going' THEN phase ELSE ? END, wrong = ? WHERE company = ?", phase, wrong.slice(0, 200), company); }
  /** From here on nobody can take it back. False: somebody just did. */
  go(company: string): boolean { return this.s.run("UPDATE byes SET phase = 'going', wrong = '' WHERE company = ?", company) > 0; }
  /** Of a closed account only this stays: that there was one more on this day. */
  over(company: string, now: number): void { this.s.tx(() => { if (this.s.run("DELETE FROM byes WHERE company = ?", company)) this.s.run("INSERT INTO bye_days (day, n) VALUES (?, 1) ON CONFLICT (day) DO UPDATE SET n = n + 1", Math.floor(now / DAY)); }); }
  count(): number { return one<{ n: number }>(this.s, "SELECT coalesce(sum(n), 0) n FROM bye_days")!.n; }
  // ---- a name that was somebody's never becomes somebody else's: mail for the one must not reach the other. It is kept as a code that nobody can read back.
  private code(bare: string): string { let salt = one<{ salt: string }>(this.s, "SELECT salt FROM bye_salt")?.salt; if (!salt) { salt = randomName(24); this.s.run("INSERT INTO bye_salt (one, salt) VALUES (1, ?)", salt); } return hex(blake2b(utf8(`${salt} ${bare}`), 20)); }
  had(bare: string): boolean { return !!one(this.s, "SELECT 1 FROM bye_names WHERE code = ?", this.code(bare)); }
  keep(bare: string): void { this.s.run("INSERT INTO bye_names (code) VALUES (?) ON CONFLICT DO NOTHING", this.code(bare)); }
}

/** Hands an account over to whoever empties it at its hour. */ export interface ByeDesk { ask(company: string, at: number): Promise<void> }
/** What the closing needs from the server it runs on. */
export interface ByeYard {
  now(): number; /** After this time every program has heard of a change in the registry. */ told: number;
  registry: Far<Registry>; company(id: string): Far<Company>; signin(shard: string): Far<SignIn>;
  /** Empties one machine, in every region it could be in. */ erase(kind: Kind, name: string): Promise<void>;
  /** The files as they lie there, in every region: some names, and one gone. */ files(company: string, n: number): Promise<string[]>; drop(key: string): Promise<void>;
  /** A web address of its own is taken down. */ host(name: string): Promise<void>;
  /** The day before, once, to everybody in it. */ soon(company: string, at: number): Promise<void>;
}
interface Job { company: string; at: number; step: "wait" | "doors" | "names" | "told" | "boxes" | "files" | "last"; wait: number; soon: boolean; logins: string[]; hosts: string[]; todo: [Kind, string][]; had: string[]; tries: number }
const FEW = 50;
/** Works for one account, a little at a time, and goes on after any stop. Every step can run twice. */
export class Closer {
  constructor(private s: Sql, private y: ByeYard) { shape(s, "closer", [["CREATE TABLE closing (one INTEGER PRIMARY KEY CHECK (one = 1), data TEXT NOT NULL)"]]); }
  private get(): Job | null { const r = one<{ data: string }>(this.s, "SELECT data FROM closing"); return r ? JSON.parse(r.data) as Job : null; }
  private set(j: Job): void { this.s.run("INSERT INTO closing (one, data) VALUES (1, ?) ON CONFLICT (one) DO UPDATE SET data = excluded.data", JSON.stringify(j)); }
  /** Asked again it goes on where it was. */
  start(company: string, at: number): void { const j = this.get(); if (!j || j.step === "wait") this.set({ company, at, step: "wait", wait: Math.max(this.y.now(), at - BYE_SOON), soon: j?.at === at && j.soon, logins: [], hosts: [], todo: [], had: [], tries: 0 }); }
  /** Somebody else does it now. */ drop(): void { this.s.run("DELETE FROM closing"); }
  nextWake(): number | null { const j = this.get(); return j ? Math.max(j.wait, this.y.now()) : null; }
  /** Works until then and stops at a point it can go on from. True: there is nothing left to do, and nothing left here either. */
  async work(until: number): Promise<boolean> {
    let first = true; for (let j = this.get(); j; j = this.get()) {
      if (j.wait > this.y.now() || !first && this.y.now() >= until) return false; first = false; const was = JSON.stringify(j);
      try { const n = j.tries; if (await this.next(j)) { this.s.run("DELETE FROM closing"); return true; } if (j.tries === n) j.tries = 0; }
      catch (e) { j = JSON.parse(was) as Job; await this.rest(j, e); }
      this.set(j);
    }
    return true;
  }
  /** Does it for each, and gives back those that broke: what went well is never done again, and one place that is down never holds up the others. */
  private async each<T>(j: Job, l: T[], f: (x: T) => Promise<unknown>): Promise<T[]> { let why: unknown = null; const bad = (await Promise.all(l.map((x) => f(x).then(() => null, (e: unknown) => { why = e; return x; })))).filter((x): x is Awaited<T> & T => x !== null); if (bad.length) await this.rest(j, why); return bad; }
  private async rest(j: Job, e: unknown): Promise<void> { j.tries++; j.wait = this.y.now() + Math.min(6 * 3_600_000, 2000 * 2 ** Math.min(j.tries, 14)); if (j.tries === 3) await this.y.registry.byeSay(j.company, j.step === "wait" ? "wait" : "held", e instanceof Error ? e.message : String(e)).catch(() => undefined); }
  private async next(j: Job): Promise<boolean> {
    const y = this.y, c = j.company, now = y.now(); switch (j.step) {
      case "wait": {
        const st = await y.registry.byeOf(c); if (!st) return true; if (st.at !== j.at) { j.at = st.at; j.soon = false; }
        if (now >= j.at - BYE_SOON && now < j.at && !j.soon) { await y.soon(c, j.at); j.soon = true; } if (now < j.at) { j.wait = j.soon ? j.at : Math.max(now, j.at - BYE_SOON); return false; }
        const co = y.company(c); if (await co.byeHeld(now)) { await y.registry.byeSay(c, "held", ""); j.wait = now + DAY; return false; }                    // the law first: a case keeps everything until it is over
        const logins = await Promise.all((await co.byeLogins()).map(async (p) => `${(await sha256Hex(utf8(plain(p.login)))).slice(0, 2)}-${c}-${p.person}`)); if (!await y.registry.byeGo(c)) return true; j.logins = logins; j.step = "doors"; return false;
      }
      /** First nobody gets in any more, then nothing comes in any more, and only then is anything emptied. */
      case "doors": j.logins.unshift(...await this.each(j, j.logins.splice(0, FEW), (id) => y.signin(id.slice(0, 2)).forget(id, now))); if (!j.logins.length) j.step = "names"; return false;
      case "names": j.hosts = await y.registry.leave(c); j.step = "told"; j.wait = now + y.told; return false;
      case "told": for (const h of j.hosts) await y.host(h); j.step = "boxes"; return false;
      case "boxes": {
        if (!j.todo.length) { const had = new Set(j.had); j.todo = ([["OUTBOX", `${c}/_team`], ...(await y.company(c).mailboxes()).flatMap(({ id }): [Kind, string][] => [["OUTBOX", `${c}/${id}`], ["SHARES", `${c}/${id}`], ["MAILBOX", `${c}/${id}`]])] as [Kind, string][]).filter(([k, n]) => !had.has(`${k} ${n}`)); if (!j.todo.length) j.step = "files"; return false; }
        const l = j.todo.splice(0, FEW), bad = await this.each(j, l, ([k, n]) => y.erase(k, n)); j.had.push(...l.filter((x) => !bad.includes(x)).map(([k, n]) => `${k} ${n}`)); j.todo.unshift(...bad); return false;
      }
      case "files": { const l = await y.files(c, FEW); await this.each(j, l, (k) => y.drop(k)); if (!l.length) j.step = "last"; return false; }
      case "last": await y.erase("COMPANY", c); if ((await y.files(c, 1)).length) { j.step = "files"; return false; } await y.registry.byeOver(c, now); return true;
    }
  }
}
