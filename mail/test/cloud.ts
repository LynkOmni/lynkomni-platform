/** A stand-in for Cloudflare that keeps its limits: at most 100 values in one question, no BEGIN and no PRAGMA, machines that forget everything but their database, calls that travel as text, and for each region machines and storage of its own. */
import assert from "node:assert/strict";
import { cloudFar, cloudWorld, OutboxMachine, CloserMachine, SignInMachine, HouseMachine, MoverMachine, CompanyMachine, MailboxMachine, RegistryMachine, SharesMachine, type Bucket, type CloudMail, type Env, type Namespace, type State, type Storage } from "../hosts/cloudflare/worker.js";
import { FileSql } from "../hosts/node/store.js";
import type { Value } from "../src/store.js"; import type { World } from "../src/post.js";

declare const process: { env: Record<string, string | undefined> };
export class Store implements Storage {
  db = new FileSql(":memory:"); at: number | null = null;
  sql = { exec: (q: string, ...p: Value[]) => { assert.ok(p.length <= 100, `${p.length} values`); assert.ok(q.length <= 100_000); assert.ok(!/^\s*(BEGIN|COMMIT|SAVEPOINT|PRAGMA)/i.test(q), q); assert.ok(!p.some((x) => x === undefined)); for (const x of p) if (typeof x === "string") assert.ok(x.length < 2_000_000); const rows = this.db.all<Record<string, Value>>(q, ...p); return { toArray: () => rows }; } };
  transactionSync<T>(f: () => T): T { return this.db.tx(f); }
  async setAlarm(at: number): Promise<void> { this.at = at; } async getAlarm(): Promise<number | null> { return this.at; } async deleteAlarm(): Promise<void> { this.at = null; }
  async deleteAll(): Promise<void> { for (const x of this.db.all<{ type: string; name: string }>("SELECT type, name FROM sqlite_master WHERE type IN ('table', 'view') AND name NOT LIKE 'sqlite_%' ORDER BY sql NOT LIKE 'CREATE VIRTUAL%'")) if (this.db.all("SELECT 1 FROM sqlite_master WHERE name = ?", x.name).length) this.db.run(`DROP ${x.type} "${x.name}"`); }
}
export type M = { fetch(q: { url: string; text(): Promise<string> }): Promise<Response>; alarm?(): Promise<void> };
export class Space implements Namespace {
  stores = new Map<string, Store>(); private live = new Map<string, M>(); down = ""; /** Called before each call: may break it. */ fault: (() => void) | null = null;
  other = new Map<string, Space>(); constructor(private make: (s: State, e: Env) => M, private env: () => Env, readonly region = "") {}
  /** The same machines in another region: for the same name another one, with a database of its own. */ jurisdiction(x: string): Space { let s = this.other.get(x); if (!s) { s = new Space(this.make, this.env, x); this.other.set(x, s); } return s; }
  idFromName(n: string): unknown { return n; }
  machine(n: string): M { let s = this.stores.get(n); if (!s) { s = new Store(); this.stores.set(n, s); } let m = this.live.get(n); if (!m) { m = this.make({ id: { name: n, ...(this.region ? { jurisdiction: this.region } : {}) }, storage: s }, this.env()); this.live.set(n, m); } return m; }
  get(id: unknown): { fetch(url: string, init: { body: string }): Promise<Response> } { return { fetch: async (url, init) => { this.fault?.(); if (this.down && String(id).includes(this.down)) throw new Error("machine down"); return this.machine(String(id)).fetch({ url, text: async () => init.body }); } }; }
  forget(): void { this.live.clear(); }
}
export class R2 implements Bucket {
  kept = new Map<string, Uint8Array>(); down = false;
  async put(k: string, b: Uint8Array, o?: { onlyIf?: unknown }): Promise<unknown> { if (this.down) throw new Error("R2 down"); if (o?.onlyIf && this.kept.has(k)) return null; this.kept.set(k, b.slice()); return {}; }
  async get(k: string): Promise<{ arrayBuffer(): Promise<ArrayBuffer> } | null> { const b = this.kept.get(k); return b ? { arrayBuffer: async () => b.slice().buffer as ArrayBuffer } : null; } async delete(k: string): Promise<void> { this.kept.delete(k); }
  async list(o: { prefix: string; limit?: number; cursor?: string; startAfter?: string }): Promise<{ objects: { key: string }[]; truncated: boolean; cursor?: string }> { const all = [...this.kept.keys()].filter((k) => k.startsWith(o.prefix) && k > (o.startAfter ?? "")).sort(), from = Number(o.cursor ?? 0), n = Math.min(o.limit ?? 1000, 3); return { objects: all.slice(from, from + n).map((key) => ({ key })), truncated: from + n < all.length, cursor: String(from + n) }; }
}
export interface Cloud { moving: Space; closer: Space; signin: Space; env: Env; mailbox: Space; outbox: Space; company: Space; registry: Space; shares: Space; mover: Space; r2: R2; eu: R2; us: R2; settle: () => Promise<number>; ask: (s: Space, n: string, what: string, ...a: unknown[]) => Promise<unknown>; /** Asked as the program itself asks: in the region where the company is. */ far: (room: "MAILBOX" | "COMPANY" | "OUTBOX" | "SHARES", n: string, what: string, ...a: unknown[]) => Promise<unknown>; world: () => World; /** Every kind of machine in every region. */ all: () => Space[] }
/** `regions`: those a company can choose. `house`: one of two houses, while the whole system moves. */
export function cloud(regions = "", house: { place: string; twin: object } | null = null): Cloud {
  const r2 = new R2(), eu = new R2(), us = new R2(), env = {} as Env, of = (C: new (s: State, e: Env) => unknown): Space => new Space((s, e) => new C(s, e) as M, () => env), mailbox = of(MailboxMachine), company = of(CompanyMachine), registry = of(RegistryMachine), outbox = of(OutboxMachine), shares = of(SharesMachine), mover = of(MoverMachine), closer = of(CloserMachine), signin = of(SignInMachine), moving = of(HouseMachine); Object.assign(env, { MAILBOX: mailbox, COMPANY: company, REGISTRY: registry, MAIL: r2, CLOSER: closer, SIGNIN: signin, SITE: "https://mail.example.test", ...(regions ? { REGIONS: regions, MAIL_EU: eu, MAIL_US: us, MOVER: mover, SHARES: shares, OUTBOX: outbox } : {}), ...(house ? { MOVER: mover, SHARES: shares, OUTBOX: outbox, MOVING: moving, PLACE: house.place, TWIN: JSON.stringify(house.twin) } : {}) });
  const all = (): Space[] => [mailbox, company, outbox, shares].flatMap((s) => [s, ...s.other.values()]);
  const settle = async (): Promise<number> => { let n = 0; for (let again = true; again && n < 500;) { again = false; for (const sp of [mailbox, outbox].flatMap((s) => [s, ...s.other.values()])) for (const [k, s] of [...sp.stores]) if (s.at !== null && s.at <= Date.now()) { s.at = null; again = true; n++; await sp.machine(k).alarm!(); } } return n; };
  const ask = async (s: Space, n: string, what: string, ...a: unknown[]): Promise<unknown> => { const r = JSON.parse(await (await s.get(n).fetch(`https://mail/${encodeURIComponent(n)}`, { body: JSON.stringify({ do: what, a }) })).text()) as { v?: unknown; e?: string }; if (r.e !== undefined) throw new Error(r.e); return r.v; };
  /* the tests run once more with everything under our own lock */ if (process.env["MAIL_HUSH"] === "1" && !env.VAULT_KEYS) env.VAULT_KEYS = JSON.stringify({ now: "k1", k1: btoa("k".repeat(32)) });
  return { moving, closer, signin, env, mailbox, outbox, company, registry, shares, mover, r2, eu, us, settle, ask, all, world: () => cloudWorld(env), far: (room, n, what, ...a) => (cloudFar<Record<string, (...x: unknown[]) => unknown>>(env, room, n) as Record<string, (...x: unknown[]) => Promise<unknown>>)[what]!(...a) };
}
export const letter = (raw: Uint8Array, to: string, from = "z@z.example"): CloudMail & { refused: string } => { const m = { from, to, rawSize: raw.length, refused: "", raw: new Blob([raw as Uint8Array<ArrayBuffer>]).stream() as ReadableStream<Uint8Array>, setReject(w: string): void { m.refused = w; } }; return m; };
