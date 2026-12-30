/** Large files, both ways, by link. A file travels in pieces, so an upload that stops goes on from where it was. Behind each link is a
 * code nobody can guess, of which only a digest is kept; a link always ends, can have a password, and can be taken back at any moment. */
import { one, shape, type Blobs, type Row, type Sql } from "./store.js";
import { MailError } from "./company.js";
import { hex, join, randomName, sha256Hex, utf8 } from "./bytes.js";
import { riskOf, type Risk } from "./parcel.js";

export const PIECE = 8 * 1024 * 1024, HALF_DONE = 2 * 86_400_000, DAY = 86_400_000;
export interface BigFile { id: string; name: string; type: string; size: number; have: number; whole: boolean; came: "out" | "in"; from: string; risk: Risk; at: number; ends: number | null; link: string }
export interface ShareLink { id: string; kind: "file" | "door"; ends: number; locked: boolean; most: number | null; used: number; last: number | null; over: boolean; files: string[]; note: string }
/** What a tier allows: the largest file, how long a link may live, and all big files together. */
export interface ShareLimits { file: number; days: number; all: number | null }
/** A door for strangers: how large a file, how many files and how much a day. */
export interface DoorRules { file: number; files_a_day: number; bytes_a_day: number }
const need = (ok: unknown, code: string, x = ""): void => { if (!ok) throw new MailError(code, x); };
const SHAPE = [[
  "CREATE TABLE big (id TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL, size INTEGER NOT NULL, came TEXT NOT NULL, who TEXT NOT NULL DEFAULT '', risk TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL, touched INTEGER NOT NULL, whole INTEGER NOT NULL DEFAULT 0, door TEXT NOT NULL DEFAULT '', gone INTEGER NOT NULL DEFAULT 0)",
  "CREATE TABLE pieces (file TEXT NOT NULL, n INTEGER NOT NULL, size INTEGER NOT NULL, PRIMARY KEY (file, n)) WITHOUT ROWID",
  "CREATE TABLE links (id TEXT PRIMARY KEY, kind TEXT NOT NULL, code TEXT NOT NULL, pass TEXT NOT NULL DEFAULT '', ends INTEGER NOT NULL, most INTEGER, used INTEGER NOT NULL DEFAULT 0, last INTEGER, over INTEGER NOT NULL DEFAULT 0, wrong INTEGER NOT NULL DEFAULT 0, wait INTEGER NOT NULL DEFAULT 0, rules TEXT NOT NULL DEFAULT '{}', note TEXT NOT NULL DEFAULT '')",
  "CREATE TABLE link_files (link TEXT NOT NULL, file TEXT NOT NULL, PRIMARY KEY (link, file)) WITHOUT ROWID", "CREATE INDEX link_files_file ON link_files (file)",
  "CREATE TABLE opened (link TEXT NOT NULL, file TEXT NOT NULL, at INTEGER NOT NULL)", "CREATE INDEX opened_link ON opened (link, at)",
  "CREATE TABLE door_days (door TEXT NOT NULL, day INTEGER NOT NULL, files INTEGER NOT NULL, bytes INTEGER NOT NULL, PRIMARY KEY (door, day)) WITHOUT ROWID",
], ["CREATE TABLE passes (pass TEXT PRIMARY KEY, link TEXT NOT NULL, ends INTEGER NOT NULL)"], ["CREATE TABLE held (one INTEGER PRIMARY KEY)"]];
/** Slow on purpose, so a stolen list of passwords is of little use. Cloudflare allows at most 100,000 rounds. */
export async function slow(password: string, salt: string): Promise<string> { const k = await crypto.subtle.importKey("raw", utf8(password.normalize("NFC")) as Uint8Array<ArrayBuffer>, "PBKDF2", false, ["deriveBits"]); return `${salt}:${hex(new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: utf8(salt) as Uint8Array<ArrayBuffer>, iterations: 100_000 }, k, 256)))}`; }
/** Compares without telling, by the time it takes, how much of it was right. */
export function same(a: string, b: string): boolean { let d = a.length ^ b.length; for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0); return d === 0; }

export class Shares {
  private home: string;
  constructor(private s: Sql, private blobs: Blobs, company: string, readonly mailbox: string, private limits: ShareLimits = { file: 5 * 1024 ** 3, days: 365, all: null }) { shape(s, "shares", SHAPE); this.home = `co/${company}/big/${mailbox}`; }
  private at = (file: string, n: number): string => `${this.home}/${file}/${String(n).padStart(5, "0")}`;
  private row = (r: Row): BigFile => { const p = one<{ b: number | null }>(this.s, "SELECT sum(size) b FROM pieces WHERE file = ?", r["id"]!)!, l = one<{ id: string; ends: number }>(this.s, "SELECT l.id, l.ends FROM link_files f JOIN links l ON l.id = f.link WHERE f.file = ? AND l.over = 0 ORDER BY l.ends DESC LIMIT 1", r["id"]!); return { id: r["id"] as string, name: r["name"] as string, type: r["type"] as string, size: r["size"] as number, have: p.b ?? 0, whole: r["whole"] === 1, came: r["came"] as "out" | "in", from: r["who"] as string, risk: r["risk"] as Risk, at: r["at"] as number, ends: l?.ends ?? null, link: l?.id ?? "" }; };
  files(came?: "out" | "in"): BigFile[] { return this.s.all(`SELECT * FROM big WHERE gone = 0 ${came ? "AND came = ?" : ""} ORDER BY at DESC, id LIMIT 1000`, ...(came ? [came] : [])).map(this.row); }
  file(id: string): BigFile | null { const r = one(this.s, "SELECT * FROM big WHERE id = ? AND gone = 0", id); return r ? this.row(r) : null; }
  bytes(): number { return one<{ b: number | null }>(this.s, "SELECT sum(size) b FROM big WHERE gone = 0")!.b ?? 0; }

  /** Begins an upload. The space is taken now, so many uploads at once can't fill more than there is. */
  begin(f: { name: string; type: string; size: number }, now: number, x: { came?: "out" | "in"; from?: string; door?: string } = {}): BigFile {
    need(Number.isInteger(f.size) && f.size > 0, "file_empty"); need(f.size <= this.limits.file, "file_too_large", String(this.limits.file)); need(this.limits.all === null || this.bytes() + f.size <= this.limits.all, "storage_full");
    const id = randomName(), name = f.name.replace(/[\x00-\x1f\x7f/\\\u202a-\u202e\u2066-\u2069]+/g, "_").trim().slice(0, 200) || "file", type = /^[\w.+-]+\/[\w.+-]+$/.test(f.type) ? f.type : "application/octet-stream";
    this.s.run("INSERT INTO big (id, name, type, size, came, who, risk, at, touched, door) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", id, name, type, f.size, x.came ?? "out", (x.from ?? "").slice(0, 320), riskOf({ name, type }), now, now, x.door ?? ""); return this.file(id)!;
  }
  /** Which pieces are still missing: an upload that stopped begins again with these. */
  missing(id: string): number[] { const f = this.file(id); need(f, "file_unknown", id); const have = new Set(this.s.all<{ n: number }>("SELECT n FROM pieces WHERE file = ?", id).map((r) => r.n)); return Array.from({ length: Math.ceil(f!.size / PIECE) }, (_x, i) => i).filter((i) => !have.has(i)); }
  /** Keeps one piece; the same piece again changes nothing. True when the file is whole. */
  async piece(id: string, n: number, bytes: Uint8Array, now: number): Promise<boolean> {
    const f = this.file(id); need(f, "file_unknown", id); if (f!.whole) return true; const count = Math.ceil(f!.size / PIECE), want = n === count - 1 ? f!.size - n * PIECE : PIECE; need(Number.isInteger(n) && n >= 0 && n < count && bytes.length === want, "piece_wrong", String(n));
    await this.blobs.put(this.at(id, n), bytes); const risk = n === 0 ? riskOf({ name: f!.name, type: f!.type }, bytes.subarray(0, 64)) : "";
    return this.s.tx(() => { if (!this.file(id)) return false; this.s.run("INSERT INTO pieces (file, n, size) VALUES (?, ?, ?) ON CONFLICT (file, n) DO NOTHING", id, n, bytes.length); this.s.run("UPDATE big SET touched = ?, risk = CASE WHEN ? != '' THEN ? ELSE risk END WHERE id = ?", now, risk, risk, id); if (one<{ n: number }>(this.s, "SELECT count(*) n FROM pieces WHERE file = ?", id)!.n < count) return false; this.s.run("UPDATE big SET whole = 1 WHERE id = ?", id); return true; });
  }
  /** A part of the file, from one byte to another, so a player or a broken download can begin in the middle. */
  async *read(id: string, from = 0, to = Infinity): AsyncGenerator<Uint8Array> { const f = this.file(id); need(f?.whole, "file_unknown", id); const end = Math.min(to, f!.size - 1); for (let n = Math.floor(from / PIECE); n * PIECE <= end; n++) { const b = await this.blobs.get(this.at(id, n)); need(b, "file_missing", id); yield b!.subarray(Math.max(0, from - n * PIECE), Math.min(b!.length, end - n * PIECE + 1)); } }

  /** A whole file of ordinary size, for the look for leaks. Nothing when it is larger than one can look into. */
  async whole(id: string): Promise<Uint8Array | null> { const f = this.file(id); if (!f?.whole || f.size > 24 * 1024 * 1024) return null; const out = new Uint8Array(f.size); let at = 0; for await (const b of this.read(id)) { out.set(b, at); at += b.length; } return out; }
  /** Makes a link. The code is told once, here, and goes after the # of the address, so no server ever writes it down. */
  async link(files: string[], x: { now: number; days: number; password?: string; most?: number }): Promise<{ id: string; code: string; ends: number }> { need(files.length && files.length <= 100, "nothing"); for (const f of files) need(this.file(f), "file_unknown", f); return this.make("file", files, x, {}, ""); }
  /** A door through which anybody with the link can put files into this mailbox. */
  async door(x: { now: number; days: number; password?: string; note?: string; rules?: Partial<DoorRules> }): Promise<{ id: string; code: string; ends: number }> { return this.make("door", [], x, { file: Math.min(x.rules?.file ?? this.limits.file, this.limits.file), files_a_day: x.rules?.files_a_day ?? 50, bytes_a_day: x.rules?.bytes_a_day ?? 2 * this.limits.file }, x.note ?? ""); }
  private async make(kind: "file" | "door", files: string[], x: { now: number; days: number; password?: string; most?: number }, rules: object, note: string): Promise<{ id: string; code: string; ends: number }> {
    need(x.days > 0 && x.days <= this.limits.days, "days_too_many", String(this.limits.days)); const id = randomName(), code = randomName(24), ends = x.now + Math.round(x.days * DAY), pass = x.password ? await slow(x.password, randomName()) : "", digest = await sha256Hex(utf8(code));
    this.s.tx(() => { this.s.run("INSERT INTO links (id, kind, code, pass, ends, most, rules, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", id, kind, digest, pass, ends, x.most ?? null, JSON.stringify(rules), note.slice(0, 500)); for (const f of files) this.s.run("INSERT OR IGNORE INTO link_files (link, file) VALUES (?, ?)", id, f); }); return { id, code, ends };
  }
  links(kind?: "file" | "door"): ShareLink[] { return this.s.all<Row>(`SELECT * FROM links ${kind ? "WHERE kind = ?" : ""} ORDER BY ends DESC LIMIT 1000`, ...(kind ? [kind] : [])).map((r) => ({ id: r["id"] as string, kind: r["kind"] as "file" | "door", ends: r["ends"] as number, locked: r["pass"] !== "", most: r["most"] as number | null, used: r["used"] as number, last: r["last"] as number | null, over: r["over"] === 1, note: r["note"] as string, files: this.s.all<{ file: string }>("SELECT file FROM link_files WHERE link = ? ORDER BY file", r["id"] as string).map((f) => f.file) })); }
  /** Ends a link at once. Files no other link leads to go with it, unless they came in through a door. */
  cancel(id: string): void { this.s.run("UPDATE links SET over = 1 WHERE id = ?", id); }
  /** Swaps a wrong file for the right one behind the same link, also after the email has gone. */
  replace(link: string, old: string, next: string): void { need(this.file(next)?.whole, "file_unknown", next); this.s.tx(() => { need(this.s.run("DELETE FROM link_files WHERE link = ? AND file = ?", link, old), "file_unknown", old); this.s.run("INSERT OR IGNORE INTO link_files (link, file) VALUES (?, ?)", link, next); }); }
  /** Every wrong answer sounds the same, so nobody learns whether a link exists. Five wrong passwords, and it rests for longer each time. */
  async enter(id: string, code: string, password: string, now: number): Promise<ShareLink> {
    const r = one<{ code: string; pass: string; ends: number; over: number; wrong: number; wait: number; most: number | null; used: number }>(this.s, "SELECT code, pass, ends, over, wrong, wait, most, used FROM links WHERE id = ?", id), right = same(await sha256Hex(utf8(code)), r?.code ?? ""); need(r && right, "link_unknown"); need(!r!.over && r!.ends > now && (r!.most === null || r!.used < r!.most), "link_over");
    if (r!.pass) { need(r!.wait <= now, "please_wait", String(r!.wait)); need(password, "password_needed"); if (!same(await slow(password, r!.pass.split(":")[0]!), r!.pass)) { const w = r!.wrong + 1; this.s.run("UPDATE links SET wrong = wrong + 1, wait = ? WHERE id = ?", w % 5 ? 0 : now + Math.min(DAY, 60_000 * 2 ** (w / 5 - 1)), id); throw new MailError("password_wrong"); } this.s.run("UPDATE links SET wrong = 0, wait = 0 WHERE id = ?", id); }
    return this.links().find((l) => l.id === id)!;
  }
  /** After the right code (and password) a visitor gets a pass for a few hours, so the code itself never stands in an address a server writes down. */
  async visit(id: string, code: string, password: string, now: number): Promise<{ link: ShareLink; files: Pick<BigFile, "id" | "name" | "size" | "type" | "risk">[]; pass: string; most: DoorRules | null }> {
    const link = await this.enter(id, code, password, now), pass = randomName(24), digest = await sha256Hex(utf8(pass)); this.s.tx(() => { this.s.run("DELETE FROM passes WHERE ends <= ?", now); this.s.run("INSERT INTO passes (pass, link, ends) VALUES (?, ?, ?)", digest, id, Math.min(link.ends, now + 6 * 3_600_000)); });
    return { link, pass, files: link.files.flatMap((f) => { const x = this.file(f); return x?.whole ? [{ id: x.id, name: x.name, size: x.size, type: x.type, risk: x.risk }] : []; }), most: link.kind === "door" ? JSON.parse(one<{ rules: string }>(this.s, "SELECT rules FROM links WHERE id = ?", id)!.rules) as DoorRules : null };
  }
  /** The link a pass still opens. Ending a link ends its passes with it. */
  async passed(pass: string, now: number): Promise<string> { const r = one<{ link: string }>(this.s, "SELECT p.link FROM passes p JOIN links l ON l.id = p.link WHERE p.pass = ? AND p.ends > ? AND l.over = 0 AND l.ends > ?", await sha256Hex(utf8(pass)), now, now); need(r, "link_over"); return r!.link; }
  /** For a download: which file, and under which names its pieces lie. A download counts once, when it begins at the start. */
  async fetching(pass: string, file: string, first: boolean, now: number): Promise<BigFile & { home: string }> { const link = await this.passed(pass, now); if (first) { const l = one<{ most: number | null; used: number }>(this.s, "SELECT most, used FROM links WHERE id = ?", link)!; need(l.most === null || l.used < l.most, "link_over"); this.took(link, file, now); } else need(one(this.s, "SELECT 1 FROM link_files WHERE link = ? AND file = ?", link, file), "file_unknown", file); const f = this.file(file); need(f?.whole, "file_unknown", file); return { ...f!, home: `${this.home}/${file}` }; }
  async bring(pass: string, f: { name: string; type: string; size: number }, from: string, now: number): Promise<{ id: string; missing: number[] }> { const b = this.comes(await this.passed(pass, now), f, from, now); return { id: b.id, missing: this.missing(b.id) }; }
  async bringPiece(pass: string, file: string, n: number, bytes: Uint8Array, now: number): Promise<boolean> { need(one(this.s, "SELECT 1 FROM big WHERE id = ? AND door = ? AND gone = 0", file, await this.passed(pass, now)), "file_unknown", file); return this.piece(file, n, bytes, now); }
  /** Someone begins to download. Only the moment is kept: not who, and not from where. */
  took(link: string, file: string, now: number): BigFile { need(one(this.s, "SELECT 1 FROM link_files WHERE link = ? AND file = ?", link, file) && this.file(file)?.whole, "file_unknown", file); this.s.tx(() => { this.s.run("INSERT INTO opened (link, file, at) VALUES (?, ?, ?)", link, file, now); this.s.run("UPDATE links SET used = used + 1, last = ? WHERE id = ?", now, link); }); return this.file(file)!; }
  history(link: string): { file: string; at: number }[] { return this.s.all("SELECT file, at FROM opened WHERE link = ? ORDER BY at LIMIT 1000", link); }
  /** A stranger's upload through a door, inside its limits for the day. */
  comes(door: string, f: { name: string; type: string; size: number }, from: string, now: number): BigFile {
    const r = one<{ rules: string }>(this.s, "SELECT rules FROM links WHERE id = ? AND kind = 'door' AND over = 0 AND ends > ?", door, now); need(r, "link_over"); const rules = JSON.parse(r!.rules) as DoorRules, day = Math.floor(now / DAY), d = one<{ files: number; bytes: number }>(this.s, "SELECT files, bytes FROM door_days WHERE door = ? AND day = ?", door, day) ?? { files: 0, bytes: 0 };
    need(f.size <= rules.file, "file_too_large", String(rules.file)); need(d.files < rules.files_a_day && d.bytes + f.size <= rules.bytes_a_day, "door_full");
    return this.s.tx(() => { const b = this.begin(f, now, { came: "in", from, door }); this.s.run("INSERT INTO door_days (door, day, files, bytes) VALUES (?, ?, 1, ?) ON CONFLICT (door, day) DO UPDATE SET files = files + 1, bytes = bytes + excluded.bytes", door, day, f.size); this.s.run("UPDATE links SET used = used + 1, last = ? WHERE id = ?", now, door); return b; });
  }
  drop(id: string): void { this.s.tx(() => { this.s.run("UPDATE big SET gone = 1 WHERE id = ?", id); this.s.run("DELETE FROM link_files WHERE file = ?", id); }); }
  /** While a case holds this mailbox, files leave the lists but not the store. */
  hold(on: boolean): void { this.s.run("DELETE FROM held"); if (on) this.s.run("INSERT INTO held (one) VALUES (1)"); }
  /** What the clock does: links end, files nobody can reach any more go, and uploads that never finished. A stop half way is finished next time. */
  async tidy(now: number): Promise<number> {
    this.s.tx(() => {
      this.s.run("UPDATE links SET over = 1 WHERE over = 0 AND ends <= ?", now); this.s.run("DELETE FROM door_days WHERE day < ?", Math.floor(now / DAY) - 2);
      this.s.run("UPDATE big SET gone = 1 WHERE gone = 0 AND whole = 0 AND touched < ?", now - HALF_DONE);
      this.s.run("UPDATE big SET gone = 1 WHERE gone = 0 AND whole = 1 AND came = 'out' AND touched < ? AND NOT EXISTS (SELECT 1 FROM link_files f JOIN links l ON l.id = f.link WHERE f.file = big.id AND l.over = 0)", now - 3_600_000 * 24);
      for (const l of this.s.all<{ id: string }>("SELECT id FROM links WHERE over = 1 AND ends < ?", now - 90 * DAY)) { for (const t of ["link_files", "opened"]) this.s.run(`DELETE FROM ${t} WHERE link = ?`, l.id); this.s.run("DELETE FROM links WHERE id = ?", l.id); }
    });
    if (one(this.s, "SELECT 1 FROM held")) return 0; let n = 0; for (const { id } of this.s.all<{ id: string }>("SELECT id FROM big WHERE gone = 1 LIMIT 200")) { for (const k of await this.blobs.list(`${this.home}/${id}/`)) await this.blobs.del(k); this.s.tx(() => { this.s.run("DELETE FROM pieces WHERE file = ?", id); this.s.run("DELETE FROM big WHERE id = ?", id); }); n++; } return n;
  }
}
/** For tests and small files: the whole file at once. */
export async function whole(g: AsyncGenerator<Uint8Array>): Promise<Uint8Array> { const p: Uint8Array[] = []; for await (const x of g) p.push(x); return join(p); }
