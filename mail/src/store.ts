/** The two things the engine keeps mail in, behind small doors, so the same engine runs on Cloudflare (a Durable Object's own database
 * and R2) and on an ordinary server (a file for each mailbox and a folder or any S3 store). Nothing else in the engine knows which. */
import { guessText, randomName, sha256Hex, utf8 } from "./bytes.js";
export type Value = string | number | null | Uint8Array;
export type Row = Record<string, Value>;
export interface Sql {
  run(sql: string, ...p: Value[]): number;                    // how many rows changed
  all<T = Row>(sql: string, ...p: Value[]): T[];
  /** The lists are locked too (hush.ts): the search holds marks and no words. */ readonly hushed?: boolean;
  tx<T>(f: () => T): T;                                       // everything in it is kept, or nothing
}
export interface Blobs {
  put(key: string, bytes: Uint8Array): Promise<void>;         // returns only once the bytes are safe
  putNew(key: string, bytes: Uint8Array): Promise<void>;      // the same, but what is there already stays as it is
  get(key: string): Promise<Uint8Array | null>;
  del(key: string): Promise<void>;
  list(prefix: string, limit?: number): Promise<string[]>;
}
export const one = <T = Row>(s: Sql, sql: string, ...p: Value[]): T | undefined => s.all<T>(sql, ...p)[0];

/** Brings a database to the newest shape, one step at a time. A step that ran is never changed; a new shape is a new step. */
export function shape(s: Sql, name: string, steps: string[][]): void {
  s.run("CREATE TABLE IF NOT EXISTS shape (name TEXT PRIMARY KEY, step INTEGER NOT NULL)");
  const at = one<{ step: number }>(s, "SELECT step FROM shape WHERE name = ?", name)?.step ?? 0;
  for (let i = at; i < steps.length; i++) s.tx(() => { for (const q of steps[i]!) s.run(q); s.run("INSERT INTO shape (name, step) VALUES (?, ?) ON CONFLICT (name) DO UPDATE SET step = excluded.step", name, i + 1); });
}
/** For questions with many names: SQLite on Cloudflare takes at most 100 values at once. */
export function* pieces<T>(list: T[], n = 90): Generator<T[]> { for (let i = 0; i < list.length; i += n) yield list.slice(i, i + n); }
export const marks = (n: number): string => Array(n).fill("?").join(",");

/** Emails are kept once for each company, however many of its mailboxes hold them. Each mailbox puts a marker beside the email; when the
 * last marker is gone the email is first named for deletion and only deleted a day later, so an email that is just arriving again is
 * never lost to one that is just being deleted. */
export class Keeper {
  private home: string;
  /** A branch is a part of a company whose mail is kept apart: in the group's own mail, one for each product. */
  constructor(private blobs: Blobs, company: string, branch = "main") { this.home = `co/${company}/${branch}`; }
  key = (family: string): string => `${this.home}/raw/${family}`;
  private side = (raw: string, what: string): string => raw.replace("/raw/", `/${what}/`);
  mine(raw: string): boolean { return raw.startsWith(`${this.home}/raw/`); }
  async save(raw: string, bytes: Uint8Array): Promise<void> { await this.blobs.putNew(raw, bytes); }
  async hold(raw: string, mailbox: string, now: number): Promise<void> { await this.blobs.putNew(`${this.side(raw, "held-by")}/${mailbox}`, utf8(String(now))); }
  async read(raw: string): Promise<Uint8Array | null> { return this.mine(raw) ? this.blobs.get(raw) : null; }
  /** Files a person puts with a draft: kept apart, under a name nobody can guess, until the email is made. */
  async saveFile(bytes: Uint8Array): Promise<string> { const k = `${this.home}/files/${randomName()}`; await this.blobs.put(k, bytes); return k; }
  /** Pictures in signatures, and photos: kept once for each picture, and readable in every part of the same company. */
  async savePicture(bytes: Uint8Array): Promise<string> { const k = `${this.home}/pictures/${await sha256Hex(bytes)}`; await this.blobs.putNew(k, bytes); return k; }
  async readPicture(key: string): Promise<Uint8Array | null> { return key.startsWith(this.home.slice(0, this.home.lastIndexOf("/") + 1)) && /^co\/[^/]+\/[^/]+\/pictures\/[0-9a-f]{64}$/.test(key) ? this.blobs.get(key) : null; }
  async readFile(key: string): Promise<Uint8Array | null> { return this.isFile(key) ? this.blobs.get(key) : null; }
  async dropFile(key: string): Promise<void> { if (this.isFile(key)) await this.blobs.del(key); }
  private isFile(key: string): boolean { return key.startsWith(`${this.home}/files/`) && /\/files\/[0-9a-f]{32}$/.test(key); }
  async letGo(raw: string, mailbox: string, now: number): Promise<void> {
    await this.blobs.del(`${this.side(raw, "held-by")}/${mailbox}`);
    if (!(await this.blobs.list(this.side(raw, "held-by") + "/", 1)).length) await this.blobs.put(`${this.side(raw, "leaving")}/${now}`, new Uint8Array(0));
  }
  /** Deletes what nobody has held for a day. Returns how many emails went. */
  async sweep(now: number, wait = 86_400_000): Promise<number> {
    let gone = 0;
    for (const k of await this.blobs.list(`${this.home}/leaving/`)) {
      const [, family, at] = /\/leaving\/([^/]+)\/(\d+)$/.exec(k) ?? []; if (!family || now - Number(at) < wait) continue;
      const raw = this.key(family);
      const held = async (): Promise<boolean> => (await this.blobs.list(this.side(raw, "held-by") + "/", 1)).length > 0;
      if (!(await held())) {
        const bytes = await this.blobs.get(raw); await this.blobs.del(raw); gone++;
        if (bytes && await held()) { await this.blobs.put(raw, bytes); gone--; }      // it arrived again at this very moment
      }
      await this.blobs.del(k);
    }
    return gone;
  }
  /** An email that was saved and then never accepted, because the line broke and its sender gave up, has a marker but no mailbox that
   * knows it. After a week its marker goes, and the sweep does the rest. */
  async strays(now: number, knows: (mailbox: string, family: string) => Promise<boolean>, wait = 7 * 86_400_000): Promise<number> {
    let n = 0;
    for (const k of await this.blobs.list(`${this.home}/held-by/`)) {
      const [, family, mailbox] = /\/held-by\/([^/]+)\/([^/]+)$/.exec(k) ?? [], at = Number(guessText((await this.blobs.get(k)) ?? new Uint8Array(0)));
      if (family && mailbox && now - at > wait && !(await knows(mailbox, family))) { await this.letGo(this.key(family), mailbox, now); n++; }
    }
    return n;
  }
}
/** Puts rows in the order of one of their texts, as the database does; what is equal keeps its place. */
export const ordered = <K extends string>(k: K) => (a: Record<K, string>, b: Record<K, string>): number => a[k] < b[k] ? -1 : a[k] > b[k] ? 1 : 0;
