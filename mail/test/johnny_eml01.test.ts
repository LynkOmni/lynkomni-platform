/** EML-01, Ten million in a day. The size of the plan is 50,000 mailboxes with 10,000,000 emails: MAILBOXES=50000 and MAIL_TEST_DISK. The ordinary run takes a hundredth of a company, with the same 200 emails for each mailbox.
 *  Worked out before it runs: every mailbox gets 200 emails, so MAILBOXES x 200 in all, and the company has offices of 5,000 people in ten time zones: the emails of one office come after those of the one before it, and inside an office number k goes to person k modulo 5,000.
 *  Receiving is cut off 200 times, in five ways taken in turn, 40 times each: the store of the emails fails before it writes, the answer of the store is lost after it wrote,
 *  the database stops in the middle of a change, everything is kept but the sender never hears it, and the power goes in the middle of a change so that the whole house starts again from what is kept.
 *  Every sender who hears nothing, or "try again", sends the same email once more, as mail services do: so 200 emails are sent twice, and still MAILBOXES x 200 arrive, each once, in the right mailbox. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { House } from "../hosts/node/house.js";
import { FileSql, MemoryBlobs } from "../hosts/node/store.js";
import type { Sql, Value } from "../src/store.js";
import { mail, PASS, T0, who } from "./help.js";

declare const process: { env: Record<string, string | undefined>; memoryUsage(): { rss: number } };
const BOXES = Number(process.env["MAILBOXES"] ?? 100), EACH = 200, ALL = BOXES * EACH, CUTS = 200, DISK = process.env["MAIL_TEST_DISK"], OFFICE = Math.min(BOXES, 5000), /** Who gets email number k. */ boxOf = (k: number): number => Math.floor(k / (OFFICE * EACH)) * OFFICE + k % OFFICE, WAYS = ["store before", "store after", "database", "answer lost", "power"] as const;
/** What is still to be cut: a countdown of writes, and what stops then. */
const cut = { writes: -1, store: "" as "" | "before" | "after" };
/** A database that can stop in the middle of a change. */
class Breaks implements Sql {
  constructor(private s: FileSql, private gone: () => void) {}
  run(q: string, ...p: Value[]): number { if (cut.writes === 0) { cut.writes = -1; throw new Error("the database stopped"); } if (cut.writes > 0) cut.writes--; return this.s.run(q, ...p); }
  all<T>(q: string, ...p: Value[]): T[] { return this.s.all<T>(q, ...p); }
  tx<T>(f: () => T): T { return this.s.tx(f); }
  close(): void { this.gone(); this.s.close(); }
}
/** The store of the emails. For millions of them only the names are kept, in a database on the disk. */
class Store extends MemoryBlobs {
  private names = DISK ? new FileSql(`${DISK}/names.db`, false) : null; constructor() { super(); this.names?.run("CREATE TABLE names (k TEXT PRIMARY KEY) WITHOUT ROWID"); this.names?.all("PRAGMA synchronous = OFF"); }
  override async put(k: string, b: Uint8Array): Promise<void> { const how = cut.store; cut.store = ""; if (how === "before") throw new Error("the store failed"); if (this.names) this.names.run("INSERT OR IGNORE INTO names VALUES (?)", k); else await super.put(k, b); if (how === "after") throw new Error("its answer was lost"); }
  override async putNew(k: string, b: Uint8Array): Promise<void> { if (this.names) await this.put(k, b); else await super.putNew(k, b); }
  /** The emails, and the signs beside them that say which mailbox holds one. */ count(): [number, number] { const n = (like: string): number => this.names!.all<{ n: number }>(`SELECT count(*) n FROM names WHERE k ${like} '%/held-by/%'`)[0]!.n, all = [...this.kept.keys()], held = all.filter((k) => k.includes("/held-by/")).length; return this.names ? [n("NOT LIKE"), n("LIKE")] : [all.length - held, held]; }
}

test(`EML-01: ${ALL} emails for ${BOXES} mailboxes, receiving cut off 200 times, and every email arrives once in the right one`, async () => {
  const dbs = new Map<string, Breaks>(), blobs = new Store(), start = (): House => new House({ sql: (n) => { let d = dbs.get(n); if (!d) { d = new Breaks(new FileSql(DISK ? `${DISK}/${n}.db` : ":memory:", true), () => dbs.delete(n)); dbs.set(n, d); } return d; }, blobs, open: DISK ? 6000 : 100_000, site: "https://mail.example", send: async () => {}, alert: async () => {} });
  let h = start(); h.registryHere.take("x.example", "co"); { const c = h.companyHere("co"); c.addDomain("x.example"); for (let i = 0; i < BOXES; i++) c.addMailbox(`box-${i}`, `b${i}@x.example`, `Person ${i}`); }
  const every = Math.floor(ALL / CUTS), cuts = new Map<string, number>(), t = Date.now(); let twice = 0, starts = 0, seed = 7; const rnd = (n: number): number => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n;
  for (let k = 0; k < ALL; k++) {
    const to = `b${boxOf(k)}@x.example`, at = T0 + Math.floor(k * 86_400_000 / ALL), from = `no.${k % 5000}@z${k % 40}.example`, raw = mail({ from: who(from), to: [who(to)], subject: `No ${k}`, text: `This is email number ${k}.`, date: at }), give = (): ReturnType<House["post"]["receive"]> => h.post.receive({ from, to: [to], raw, proof: PASS, at });
    if (k % every === every - 1) {
      const n = (k + 1) / every - 1, way = WAYS[n % WAYS.length]!; cuts.set(way, (cuts.get(way) ?? 0) + 1); twice++;
      if (way === "answer lost") assert.ok((await give()).ok);                                                    // it is kept, and nobody told the sender
      else { if (way === "store before") cut.store = "before"; else if (way === "store after") cut.store = "after"; else cut.writes = rnd(12); const r = await give(); assert.ok(!r.ok && r.code === 451, `${way}: ${JSON.stringify(r)}`); assert.deepEqual(cut, { writes: -1, store: "" }, way); }
      if (way === "power") { h = start(); starts++; }
    }
    const r = await give(); assert.ok(r.ok && r.copies === 1, `No ${k}: ${JSON.stringify(r)}`); if (k % 200_000 === 199_999) console.log(`# ${k + 1} emails in ${Math.round((Date.now() - t) / 1000)} s, ${Math.round(process.memoryUsage().rss / 1e6)} MB`);
  }
  const took = Date.now() - t; assert.deepEqual([...cuts.values()], [40, 40, 40, 40, 40]); assert.equal(twice, CUTS); assert.equal(starts, 40);
  let all = 0; for (let b = 0; b < BOXES; b++) { const m = h.mailboxHere("co", `box-${b}`), seen: number[] = []; let next = ""; do { const r = m.search("in:inbox", { now: T0 + 90_000_000, limit: 200, next }); seen.push(...r.rows.map((x) => Number(x.subject.slice(3)))); next = r.next; } while (next); assert.equal(m.counts().emails, EACH, `b${b}`); assert.deepEqual(seen.sort((x, y) => x - y), Array.from({ length: EACH }, (_, i) => Math.floor(b / OFFICE) * OFFICE * EACH + i * OFFICE + b % OFFICE)); all += seen.length; }
  assert.equal(all, ALL); assert.deepEqual(blobs.count(), [ALL, ALL], "each email is kept once with one sign of who holds it, also where the first try failed after it was written");
  console.log(`# ${ALL} emails in ${Math.round(took / 1000)} s: ${Math.round(ALL / took * 86_400)} thousand in a day on one computer`);
});
