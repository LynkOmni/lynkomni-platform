/** The ordinary server's two stores: a SQLite file for each mailbox, and a folder for the emails. Used by the server that takes mail for
 * customers' own domains, and by the move to another provider. */
import { DatabaseSync, type StatementSync } from "node:sqlite";
import { mkdir, open, readFile, readdir, rename, rm } from "node:fs/promises";
import { existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Blobs, Sql, Value } from "../../src/store.js";

export class FileSql implements Sql {
  private db: DatabaseSync; private ready = new Map<string, StatementSync>(); private depth = 0;
  constructor(path: string, small = path === ":memory:") {
    if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
    this.db = new DatabaseSync(path);
    if (small) this.db.exec("PRAGMA page_size = 512");                          // thousands of them side by side in the tests
    this.db.exec("PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA foreign_keys = OFF; PRAGMA busy_timeout = 5000;");      // FULL: accepted means it is on the disk
  }
  private st(sql: string): StatementSync { let s = this.ready.get(sql); if (!s) { if (this.ready.size > 400) this.forget(); s = this.db.prepare(sql); this.ready.set(sql, s); FileSql.kept++; FileSql.busy.delete(this); FileSql.busy.add(this); if (FileSql.kept > 30_000) for (const o of FileSql.busy) { if (o === this) continue; o.forget(); if (FileSql.kept <= 25_000) break; } } return s; }
  /** Questions made ready are kept for all databases together, so that thousands of them side by side don't fill the memory: whoever asked nothing new for the longest gives theirs back. */
  private static busy = new Set<FileSql>(); private static kept = 0; private forget(): void { FileSql.kept -= this.ready.size; this.ready.clear(); FileSql.busy.delete(this); }
  run(sql: string, ...p: Value[]): number { return Number(this.st(sql).run(...p).changes); }
  all<T>(sql: string, ...p: Value[]): T[] { return this.st(sql).all(...p) as T[]; }
  tx<T>(f: () => T): T {
    const inner = this.depth > 0, name = `s${this.depth}`; this.db.exec(inner ? `SAVEPOINT ${name}` : "BEGIN IMMEDIATE"); this.depth++;
    try { const r = f(); this.depth--; this.db.exec(inner ? `RELEASE ${name}` : "COMMIT"); return r; }
    catch (e) { this.depth--; this.db.exec(inner ? `ROLLBACK TO ${name}; RELEASE ${name}` : "ROLLBACK"); throw e; }
  }
  close(): void { this.forget(); this.db.close(); }
}
/** Each email is written beside its place, made safe on the disk and only then given its name, so half an email never exists. */
export class FolderBlobs implements Blobs {
  private n = 0;
  constructor(private root: string) {}
  private at(key: string): string { if (!/^[A-Za-z0-9._@+=/-]+$/.test(key) || key.split("/").some((p) => !p || p === "." || p === "..")) throw new Error(`key_wrong: ${key}`); return join(this.root, ...key.split("/")); }
  async put(key: string, bytes: Uint8Array): Promise<void> {
    const p = this.at(key), t = `${p}.part-${++this.n}`; await mkdir(dirname(p), { recursive: true });
    const f = await open(t, "w"); try { await f.writeFile(bytes); await f.sync(); } finally { await f.close(); }
    await rename(t, p);
  }
  async putNew(key: string, bytes: Uint8Array): Promise<void> { if (!existsSync(this.at(key))) await this.put(key, bytes); }
  async get(key: string): Promise<Uint8Array | null> { try { return await readFile(this.at(key)); } catch (e) { if ((e as { code?: string }).code === "ENOENT") return null; throw e; } }
  async del(key: string): Promise<void> { await rm(this.at(key), { force: true }); }
  async list(prefix: string, limit = 100_000): Promise<string[]> {
    const out: string[] = [], dir = prefix.replace(/\/$/, "");
    const walk = async (d: string): Promise<void> => { let got; try { got = await readdir(this.at(d), { withFileTypes: true }); } catch { return; } for (const e of got.sort((a, b) => a.name < b.name ? -1 : 1)) { if (out.length >= limit) return; if (e.isDirectory()) await walk(`${d}/${e.name}`); else if (!e.name.includes(".part-")) out.push(`${d}/${e.name}`); } };
    await walk(dir); return out;
  }
}
/** Everything in memory, for tests and for trying things out. */
/** The names, also filed by the folder they lie in, so that looking into one folder never walks through all of them. */
class Names extends Map<string, Uint8Array> {
  private in: Map<string, Set<string>> | undefined;
  private folders(k: string): string[] { const out: string[] = []; for (let i = k.indexOf("/"); i >= 0; i = k.indexOf("/", i + 1)) out.push(k.slice(0, i + 1)); return out; }
  override set(k: string, b: Uint8Array): this { if (!this.has(k)) { const all = this.in ??= new Map<string, Set<string>>(); for (const f of this.folders(k)) { const l = all.get(f); if (l) l.add(k); else all.set(f, new Set([k])); } } return super.set(k, b); }
  override delete(k: string): boolean { if (this.has(k)) for (const f of this.folders(k)) { const l = this.in!.get(f)!; l.delete(k); if (!l.size) this.in!.delete(f); } return super.delete(k); }
  override clear(): void { this.in = undefined; super.clear(); }
  under(prefix: string): Iterable<string> { const at = prefix.lastIndexOf("/") + 1; return at ? this.in?.get(prefix.slice(0, at)) ?? [] : this.keys(); }
}
export class MemoryBlobs implements Blobs {
  kept = new Names();
  async put(k: string, b: Uint8Array): Promise<void> { this.kept.set(k, b.slice()); }
  async putNew(k: string, b: Uint8Array): Promise<void> { if (!this.kept.has(k)) await this.put(k, b); }
  async get(k: string): Promise<Uint8Array | null> { return this.kept.get(k) ?? null; }
  async del(k: string): Promise<void> { this.kept.delete(k); }
  async list(prefix: string, limit = 100_000): Promise<string[]> { const out: string[] = []; for (const k of this.kept.under(prefix)) if (k.startsWith(prefix)) { out.push(k); if (out.length >= limit) break; } return out.sort(); }
}
