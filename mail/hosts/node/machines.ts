/** The same program that runs on Cloudflare, on ordinary servers. Each of its machines is a database file here, its storage is a folder, and one clock wakes whatever is due, also after a stop. So the whole system can move from one to the other and back (removal.ts), and we never depend on one provider. */
import { mkdir, readdir, readFile } from "node:fs/promises"; import { join as path } from "node:path";
import { FileSql, FolderBlobs } from "./store.js"; import type { Value } from "../../src/store.js"; import { CompanyMachine, CloserMachine, HouseMachine, MailboxMachine, MoverMachine, OutboxMachine, RegistryMachine, SharesMachine, SignInMachine, WatchMachine, type Assets, type Bucket, type Env, type Namespace, type State, type Storage } from "../cloudflare/worker.js";

/** What is due when, for every machine together: kept on the disk, so a stop forgets nothing. */
class Clocks {
  constructor(readonly s: FileSql) { s.run("CREATE TABLE IF NOT EXISTS clocks (room TEXT NOT NULL, name TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (room, name)) WITHOUT ROWID"); s.run("CREATE INDEX IF NOT EXISTS clocks_at ON clocks (at)"); }
  get(room: string, name: string): number | null { return this.s.all<{ at: number }>("SELECT at FROM clocks WHERE room = ? AND name = ?", room, name)[0]?.at ?? null; }
  set(room: string, name: string, at: number): void { this.s.run("INSERT INTO clocks (room, name, at) VALUES (?, ?, ?) ON CONFLICT (room, name) DO UPDATE SET at = excluded.at", room, name, at); }
  drop(room: string, name: string): void { this.s.run("DELETE FROM clocks WHERE room = ? AND name = ?", room, name); }
  due(now: number, n: number): { room: string; name: string; at: number }[] { return this.s.all("SELECT room, name, at FROM clocks WHERE at <= ? ORDER BY at LIMIT ?", now, n); }
  next(): number | null { return this.s.all<{ at: number | null }>("SELECT min(at) at FROM clocks")[0]?.at ?? null; }
}
class DiskStorage implements Storage {
  constructor(readonly db: FileSql, private c: Clocks, private room: string, private name: string, private changed: () => void) {}
  sql = { exec: (q: string, ...p: Value[]): { toArray(): Record<string, Value>[] } => { const rows = this.db.all<Record<string, Value>>(q, ...p); return { toArray: () => rows }; } };
  transactionSync<T>(f: () => T): T { return this.db.tx(f); }
  async setAlarm(at: number): Promise<void> { this.c.set(this.room, this.name, Math.floor(at)); this.changed(); } async getAlarm(): Promise<number | null> { return this.c.get(this.room, this.name); } async deleteAlarm(): Promise<void> { this.c.drop(this.room, this.name); }
  async deleteAll(): Promise<void> { for (const x of this.db.all<{ type: string; name: string }>("SELECT type, name FROM sqlite_master WHERE type IN ('table', 'view') AND name NOT LIKE 'sqlite_%' ORDER BY sql NOT LIKE 'CREATE VIRTUAL%'")) if (this.db.all("SELECT 1 FROM sqlite_master WHERE name = ?", x.name).length) this.db.run(`DROP ${x.type} "${x.name}"`); }
}
interface Live { fetch(q: { url: string; text(): Promise<string> }): Promise<Response>; alarm?(): Promise<void> }
type Make = new (s: State, e: Env) => Live;
/** One kind of machine in one region. Only so many are open at once; whoever wasn't asked for the longest is put away, never while it works. */
class Rooms implements Namespace {
  private open = new Map<string, { m: Live; st: DiskStorage; busy: number }>(); private regions = new Map<string, Rooms>();
  constructor(private o: { root: string; room: string; region: string; make: Make; env: () => Env; clocks: Clocks; most: number; changed: () => void }) {}
  jurisdiction(region: string): Rooms { let r = this.regions.get(region); if (!r) { r = new Rooms({ ...this.o, region }); this.regions.set(region, r); } return r; }
  idFromName(n: string): unknown { return n; }
  get(id: unknown): { fetch(url: string, init: { method: string; body: string }): Promise<Response> } { return { fetch: (url, init) => this.with(String(id), (m) => m.fetch({ url, text: async () => init.body })) }; }
  alarm(name: string): Promise<void> { return this.with(name, async (m) => { await m.alarm?.(); }); }
  private at(name: string): { m: Live; st: DiskStorage; busy: number } {
    const { root, room, region, make, env, clocks, changed } = this.o; let x = this.open.get(name); if (this.over) throw new Error("closing");
    if (!x) { const key = region ? `${room}:${region}` : room, st = new DiskStorage(new FileSql(path(root, "machines", key.replace(":", "-"), `${encodeURIComponent(name).replace(/%2F/g, "+").replace(/\./g, "%2E")}.db`)), clocks, key, name, changed); x = { st, busy: 0, m: new make({ id: { name, ...(region ? { jurisdiction: region } : {}) }, storage: st }, env()) }; }
    this.open.delete(name); this.open.set(name, x); return x;
  }
  private over = false;
  private async with<T>(name: string, f: (m: Live) => Promise<T>): Promise<T> {
    const x = this.at(name); x.busy++; try { return await f(x.m); } finally { x.busy--; if (this.open.size > this.o.most) for (const [k, o] of this.open) { if (o.busy) continue; this.open.delete(k); o.st.db.close(); if (this.open.size <= this.o.most) break; } }
  }
  /** Whoever is at work may finish first, for a few seconds. */
  async close(): Promise<void> { for (let i = 0; i < 100 && [...this.open.values()].some((x) => x.busy); i++) await new Promise((r) => { setTimeout(() => { r(null); }, 50); }); this.over = true; for (const x of this.open.values()) x.st.db.close(); this.open.clear(); for (const r of this.regions.values()) await r.close(); }
}
/** A folder that answers like Cloudflare's storage: names in one order, and a list that goes on behind any name. */
export class FolderBucket implements Bucket {
  private f: FolderBlobs; constructor(private root: string) { this.f = new FolderBlobs(root); }
  async put(k: string, b: Uint8Array, o?: { onlyIf?: unknown }): Promise<unknown> { await (o?.onlyIf ? this.f.putNew(k, b) : this.f.put(k, b)); return {}; }
  async get(k: string): Promise<{ arrayBuffer(): Promise<ArrayBuffer> } | null> { const b = await this.f.get(k); return b ? { arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer } : null; }
  delete(k: string): Promise<void> { return this.f.del(k); }
  async list(o: { prefix: string; limit?: number; cursor?: string; startAfter?: string }): Promise<{ objects: { key: string }[]; truncated: boolean; cursor?: string }> {
    const most = Math.min(1000, o.limit ?? 1000), after = o.cursor ?? o.startAfter ?? "", out: string[] = [];
    const walk = async (dir: string): Promise<void> => {
      const got = await readdir(path(this.root, dir), { withFileTypes: true }).catch(() => []); for (const [name, folder] of got.filter((e) => !e.name.includes(".part-")).map((e): [string, boolean] => [e.isDirectory() ? `${dir}${e.name}/` : `${dir}${e.name}`, e.isDirectory()]).sort((a, b) => a[0] < b[0] ? -1 : 1)) {
        if (out.length > most) return; if (folder ? !(name.startsWith(o.prefix) || o.prefix.startsWith(name)) || name < after && !after.startsWith(name) : !name.startsWith(o.prefix) || name <= after) continue; if (folder) await walk(name); else out.push(name);
      }
    };
    await walk(""); const more = out.length > most, l = out.slice(0, most); return { objects: l.map((key) => ({ key })), truncated: more, ...(more ? { cursor: l.at(-1)! } : {}) };
  }
}
/** The page itself, out of a folder. */
export function folderAssets(root: string): Assets { return { fetch: async (r) => { const p = decodeURIComponent(new URL(r.url).pathname); if (!/^(\/[\w-][\w.-]*)+$/.test(p) || p.includes("..")) return new Response("", { status: 404 }); try { return new Response(new Uint8Array(await readFile(path(root, p)))); } catch { return new Response("", { status: 404 }); } } }; }

export interface Ground { env: Env; /** Wakes whatever is due, and says how many. */ run(now?: number): Promise<number>; /** Goes on waking by itself. */ start(): void; stop(): Promise<void> }
/** Every machine and all storage under one folder. `more` holds the settings and what this server does itself (Env.OWN). */
export async function ground(root: string, more: Partial<Env>, o: { open?: number; atOnce?: number } = {}): Promise<Ground> {
  await mkdir(root, { recursive: true }); const clocks = new Clocks(new FileSql(path(root, "clocks.db"))), env = {} as Env, kinds: Record<string, [string, Make]> = { REGISTRY: ["registry", RegistryMachine], COMPANY: ["company", CompanyMachine], MAILBOX: ["mailbox", MailboxMachine], OUTBOX: ["outbox", OutboxMachine], SIGNIN: ["signin", SignInMachine], SHARES: ["shares", SharesMachine], MOVER: ["mover", MoverMachine], CLOSER: ["closer", CloserMachine], MOVING: ["moving", HouseMachine], WATCH: ["watch", WatchMachine] } as unknown as Record<string, [string, Make]>;
  let on = false, timer: number | null = null, going: Promise<unknown> = Promise.resolve(); const busy = new Set<string>(), changed = (): void => { if (on) soon(); };
  const rooms = Object.fromEntries(Object.entries(kinds).map(([k, [room, make]]) => [k, new Rooms({ root, room, region: "", make, env: () => env, clocks, most: o.open ?? 500, changed })])), byRoom = Object.fromEntries(Object.entries(kinds).map(([k, [room]]) => [room, rooms[k]!])), bucket = (n: string): Bucket => new FolderBucket(path(root, "files", n));
  Object.assign(env, { ...rooms, MAIL: bucket("mail"), ...(more.REGIONS ? { MAIL_EU: bucket("eu"), MAIL_US: bucket("us") } : {}), ...more });
  const one = async (x: { room: string; name: string; at: number }): Promise<void> => {
    const id = `${x.room} ${x.name}`, [kind, region] = x.room.split(":") as [string, string?]; busy.add(id); clocks.drop(x.room, x.name);
    try { const r = byRoom[kind]!; await (region ? r.jurisdiction(region) : r).alarm(x.name); } catch (e) { console.error("mail", e); if (clocks.get(x.room, x.name) === null) clocks.set(x.room, x.name, Date.now() + 2000); } finally { busy.delete(id); }
  };
  const run = async (now = Date.now()): Promise<number> => { let n = 0; for (;;) { const l = clocks.due(now, 200).filter((x) => !busy.has(`${x.room} ${x.name}`)); if (!l.length) return n; n += l.length; for (let i = 0; i < l.length; i += o.atOnce ?? 16) await Promise.all(l.slice(i, i + (o.atOnce ?? 16)).map(one)); if (on === false && n > 100_000) return n; } };
  const soon = (): void => { if (timer !== null) clearTimeout(timer); const at = clocks.next(); timer = setTimeout(() => { timer = null; going = going.then(() => run()).catch((e: unknown) => { console.error("mail", e); }).then(() => { if (on && timer === null) soon(); }); }, Math.min(60_000, Math.max(5, (at ?? Infinity) - Date.now()))) as unknown as number; };
  return { env, run, start: () => { on = true; soon(); }, stop: async () => { on = false; if (timer !== null) clearTimeout(timer); await going; await Promise.all(Object.values(rooms).map((r) => r.close())); clocks.s.close(); } };
}
