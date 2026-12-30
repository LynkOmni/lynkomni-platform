/** The lists of a mailbox under lock too. Emails and files lie encrypted in the storage (vault.ts); here the same holds for what stands in the database: subjects, first lines, notes, drafts, names of files and the words of the search. Whoever opens the database itself, one of our own
 * engineers too, sees who wrote to whom and when, but no word of what. It is one layer between the engine and its database: the engine asks as always, this layer locks what goes in and opens what comes out. The search keeps no words either, only a mark for each word that nobody can turn back without the mailbox's key.
 * ChaCha20 (RFC 8439) with a seal of keyed BLAKE2s (RFC 7693); the key is made for one mailbox alone and lies beside it, locked with the master key. */
import { base64, unbase64, utf8 } from "./bytes.js"; import type { Sql, Value } from "./store.js"; import { lockText, openText, type Ring } from "./vault.js";

// ---- the lock
const IV2 = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]), ORDER = "0123456789abcdefea489fd61c02b753b8c052fdae3671947931dcbe265a40f8905724afe1bc683d2c6a0b834d75fe19c51fed4a0763928bdb7ec13950f4862a6fe9b308c2d714a5a2847615fb9e3cd0", SIG = Uint8Array.from(ORDER, (c) => parseInt(c, 16));
/** The hash of RFC 7693 in its small form, with a key of 32 bytes. */
export function blake2s(key: Uint8Array, data: Uint8Array, size: number): Uint8Array {
  const h = IV2.slice(), m = new Uint32Array(16), v = new Uint32Array(16), block = new Uint8Array(64), dv = new DataView(block.buffer), first = key.length ? 1 : 0, n = first + Math.max(first ? 0 : 1, Math.ceil(data.length / 64)); h[0]! ^= 0x01010000 ^ key.length << 8 ^ size;
  for (let b = 0; b < n; b++) {
    block.fill(0); let end: number; if (first && !b) { block.set(key); end = 64; } else { const at = (b - first) * 64, part = data.subarray(at, at + 64); block.set(part); end = first * 64 + at + part.length; } for (let i = 0; i < 16; i++) m[i] = dv.getUint32(i * 4, true);
    v.set(h); v.set(IV2, 8); v[12]! ^= end; if (b === n - 1) v[14] = ~v[14]!;
    for (let r = 0; r < 160; r += 16) for (let i = 0; i < 8; i++) {
      const a = i & 3, y = 4 + (i < 4 ? i : (i + 1) & 3), z = 8 + (i < 4 ? i : (i + 2) & 3), w = 12 + (i < 4 ? i : (i + 3) & 3); let A = v[a]!, B = v[y]!, C = v[z]!, D = v[w]!;
      A = A + B + m[SIG[r + 2 * i]!]! | 0; D ^= A; D = D >>> 16 | D << 16; C = C + D | 0; B ^= C; B = B >>> 12 | B << 20; A = A + B + m[SIG[r + 2 * i + 1]!]! | 0; D ^= A; D = D >>> 8 | D << 24; C = C + D | 0; B ^= C; B = B >>> 7 | B << 25; v[a] = A; v[y] = B; v[z] = C; v[w] = D;
    }
    for (let i = 0; i < 8; i++) h[i]! ^= v[i]! ^ v[i + 8]!;
  }
  return new Uint8Array(h.buffer).slice(0, size);
}
function stream(key: Uint32Array, nonce: Uint8Array, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(data.length), n = new DataView(nonce.buffer, nonce.byteOffset, 12), n0 = n.getUint32(0, true), n1 = n.getUint32(4, true), n2 = n.getUint32(8, true), w = new Uint32Array(16), b = new Uint8Array(w.buffer);
  for (let at = 0, c = 1; at < data.length; at += 64, c++) {
    let x0 = 0x61707865, x1 = 0x3320646e, x2 = 0x79622d32, x3 = 0x6b206574, x4 = key[0]!, x5 = key[1]!, x6 = key[2]!, x7 = key[3]!, x8 = key[4]!, x9 = key[5]!, xa = key[6]!, xb = key[7]!, xc = c, xd = n0, xe = n1, xf = n2;
    for (let i = 0; i < 10; i++) {
      x0 = x0 + x4 | 0; xc ^= x0; xc = xc << 16 | xc >>> 16; x8 = x8 + xc | 0; x4 ^= x8; x4 = x4 << 12 | x4 >>> 20; x0 = x0 + x4 | 0; xc ^= x0; xc = xc << 8 | xc >>> 24; x8 = x8 + xc | 0; x4 ^= x8; x4 = x4 << 7 | x4 >>> 25;
      x1 = x1 + x5 | 0; xd ^= x1; xd = xd << 16 | xd >>> 16; x9 = x9 + xd | 0; x5 ^= x9; x5 = x5 << 12 | x5 >>> 20; x1 = x1 + x5 | 0; xd ^= x1; xd = xd << 8 | xd >>> 24; x9 = x9 + xd | 0; x5 ^= x9; x5 = x5 << 7 | x5 >>> 25;
      x2 = x2 + x6 | 0; xe ^= x2; xe = xe << 16 | xe >>> 16; xa = xa + xe | 0; x6 ^= xa; x6 = x6 << 12 | x6 >>> 20; x2 = x2 + x6 | 0; xe ^= x2; xe = xe << 8 | xe >>> 24; xa = xa + xe | 0; x6 ^= xa; x6 = x6 << 7 | x6 >>> 25;
      x3 = x3 + x7 | 0; xf ^= x3; xf = xf << 16 | xf >>> 16; xb = xb + xf | 0; x7 ^= xb; x7 = x7 << 12 | x7 >>> 20; x3 = x3 + x7 | 0; xf ^= x3; xf = xf << 8 | xf >>> 24; xb = xb + xf | 0; x7 ^= xb; x7 = x7 << 7 | x7 >>> 25;
      x0 = x0 + x5 | 0; xf ^= x0; xf = xf << 16 | xf >>> 16; xa = xa + xf | 0; x5 ^= xa; x5 = x5 << 12 | x5 >>> 20; x0 = x0 + x5 | 0; xf ^= x0; xf = xf << 8 | xf >>> 24; xa = xa + xf | 0; x5 ^= xa; x5 = x5 << 7 | x5 >>> 25;
      x1 = x1 + x6 | 0; xc ^= x1; xc = xc << 16 | xc >>> 16; xb = xb + xc | 0; x6 ^= xb; x6 = x6 << 12 | x6 >>> 20; x1 = x1 + x6 | 0; xc ^= x1; xc = xc << 8 | xc >>> 24; xb = xb + xc | 0; x6 ^= xb; x6 = x6 << 7 | x6 >>> 25;
      x2 = x2 + x7 | 0; xd ^= x2; xd = xd << 16 | xd >>> 16; x8 = x8 + xd | 0; x7 ^= x8; x7 = x7 << 12 | x7 >>> 20; x2 = x2 + x7 | 0; xd ^= x2; xd = xd << 8 | xd >>> 24; x8 = x8 + xd | 0; x7 ^= x8; x7 = x7 << 7 | x7 >>> 25;
      x3 = x3 + x4 | 0; xe ^= x3; xe = xe << 16 | xe >>> 16; x9 = x9 + xe | 0; x4 ^= x9; x4 = x4 << 12 | x4 >>> 20; x3 = x3 + x4 | 0; xe ^= x3; xe = xe << 8 | xe >>> 24; x9 = x9 + xe | 0; x4 ^= x9; x4 = x4 << 7 | x4 >>> 25;
    }
    w[0] = x0 + 0x61707865; w[1] = x1 + 0x3320646e; w[2] = x2 + 0x79622d32; w[3] = x3 + 0x6b206574; w[4] = x4 + key[0]!; w[5] = x5 + key[1]!; w[6] = x6 + key[2]!; w[7] = x7 + key[3]!; w[8] = x8 + key[4]!; w[9] = x9 + key[5]!; w[10] = xa + key[6]!; w[11] = xb + key[7]!; w[12] = xc + c; w[13] = xd + n0; w[14] = xe + n1; w[15] = xf + n2;
    for (let i = 0, m = Math.min(64, data.length - at); i < m; i++) out[at + i] = data[at + i]! ^ b[i]!;
  }
  return out;
}
/** Only for the tests: the plain stream, to hold it against the standard's own example. */ export const chacha20 = (key: Uint8Array, nonce: Uint8Array, data: Uint8Array): Uint8Array => stream(new Uint32Array(key.slice().buffer), nonce, data);
const glue = (...l: Uint8Array[]): Uint8Array => { const o = new Uint8Array(l.reduce((a, b) => a + b.length, 0)); let at = 0; for (const b of l) { o.set(b, at); at += b.length; } return o; };
const MAGIC = [0x4c, 0x4b, 0x48, 0x31], HEAD = 4 + 12 + 12, IN = "\u0002", END = "\u0003", DONE = "\u0004", ABC = "abcdefghijklmnopqrstuvwxyz234567", say = new TextDecoder(), u64 = (b: Uint8Array): string => base64(b).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""), b64 = (s: string): Uint8Array => unbase64(utf8(s.replace(/-/g, "+").replace(/_/g, "/")));

export class Hush {
  private lock: Uint32Array; private seal: Uint8Array; private mark: Uint8Array; private pool = new Uint8Array(0); private at = 0; private had = new Map<string, string>();
  constructor(key: Uint8Array) { if (key.length !== 32) throw new Error("hush_key_wrong"); const part = (n: number): Uint8Array => blake2s(key, new Uint8Array([n]), 32); this.lock = new Uint32Array(part(1).slice().buffer); this.seal = part(2); this.mark = part(3); }
  private nonce(): Uint8Array { if (this.at + 12 > this.pool.length) { this.pool = crypto.getRandomValues(new Uint8Array(3072)); this.at = 0; } return this.pool.slice(this.at, this.at += 12); }
  close(text: string): Uint8Array { const n = this.nonce(), c = stream(this.lock, n, utf8(text)), out = new Uint8Array(HEAD + c.length); out.set(MAGIC); out.set(n, 4); out.set(blake2s(this.seal, glue(n, c), 12), 16); out.set(c, HEAD); return out; }
  /** Null: it isn't ours, or somebody changed it. */
  open(b: Uint8Array): string | null { if (b.length < HEAD || MAGIC.some((x, i) => b[i] !== x)) return null; const n = b.slice(4, 16), c = b.subarray(HEAD), t = blake2s(this.seal, glue(n, c), 12); let d = 0; for (let i = 0; i < 12; i++) d |= t[i]! ^ b[16 + i]!; return d ? null : say.decode(stream(this.lock, n, c)); }
  inText(text: string): string { return IN + u64(this.close(text).subarray(4)); }
  /** A file keeps its ending in the open, so that all pictures or all tables can be asked for. */
  file(name: string): string { const e = /\.[A-Za-z0-9]{1,8}$/.exec(name)?.[0] ?? ""; return this.inText(name.slice(0, name.length - e.length)) + END + e; }
  outText(s: string): string { const i = s.indexOf(END), k = i < 0 ? s.slice(1) : s.slice(1, i); let got: string | null = null; try { got = this.open(glue(new Uint8Array(MAGIC), b64(k))); } catch { /* it only looks like ours */ } return got === null ? s : got + (i < 0 ? "" : s.slice(i + 1)); }
  /** The same word always gets the same mark, in this mailbox alone. */
  word(w: string): string { let m = this.had.get(w); if (m === undefined) { const h = blake2s(this.mark, utf8(w), 5); let v = 0, n = 0; m = ""; for (const x of h) { v = (v << 8 | x) & 0xffff; n += 8; while (n >= 5) { n -= 5; m += ABC[v >> n & 31]; } } this.had.set(w, m); if (this.had.size > 60_000) { let i = 0; for (const k of this.had.keys()) { if (++i > 20_000) break; this.had.delete(k); } } } return m; }
  same(s: string): string { return `=${u64(blake2s(this.mark, glue(new Uint8Array([0]), utf8(s)), 12))}`; }
}

// ---- the words of the search, cut and written as the search itself would do it
const WORD = /[\p{L}\p{N}\p{Co}\p{M}]+/gu, plainWord = (w: string): string => w.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").normalize("NFC");

// ---- what is locked
type How = "all" | "file" | "in" | "same" | "words";
/** `all`: the whole text. `file`: all but the ending. `in`: the texts inside a record that the database itself looks into. `same`: only a mark, for what is compared and never shown. `words`: the search. */
export const LOCKED: Record<string, Record<string, How>> = {
  threads: { key: "same", subject: "all", preview: "all", people: "all" }, messages: { from_name: "all", subject: "all", preview: "all", info: "in" }, files: { name: "file" }, words: { subject: "words", sender: "words", people: "words", body: "words", files: "words" }, inside: { name: "file", body: "words" }, inside_text: { body: "all" },
  undo: { data: "all" }, letters: { data: "all" }, templates: { data: "all" }, signatures: { data: "all" }, searches: { q: "all" }, lore: { word: "same" }, lost: { info: "in", row: "in", words: "all" }, notes: { text: "all" }, notes_gone: { text: "all" }, trips: { words: "all" },
  checks: { words: "all", data: "all" }, vows: { words: "all", name: "all" }, learnt: { name: "all", text: "all", html: "all" }, learnt_words: { word: "same" }, learnt_sent: { words: "all" }, aids: { data: "all" }, tasks: { title: "all", notes: "all", steps: "all" }, jots: { title: "all", text: "all" }, todo_undo: { row: "all" },
  logins: { totp: "all", totp_new: "all" }, big: { name: "file" }, links: { note: "all" }, happens: { data: "all" }, cal_undo: { rows: "all" },
  polls: { question: "all", choices: "all", subject: "all", sender: "all", say: "all" }, musts: { subject: "all", text: "all" }, masses: { subject: "all", words: "all" }, mass_people: { data: "all" }, joints: { doc: "all" }, joint_ops: { op: "all" }, locks: { hint: "all", say: "all" }, booked: { data: "all" },
};
const INSIDE = new Set(["name", "from_name", "subject", "title", "words", "text", "preview", "note", "shown", "question"]);

interface Plan { p: { i: number; how: How | "match" }[] }
/** Where the question marks stand: outside of texts in quotes. */
const holes = (sql: string): number[] => { const out: number[] = []; let q = ""; for (let i = 0; i < sql.length; i++) { const c = sql[i]!; if (q) { if (c === q) q = ""; } else if (c === "'" || c === '"') q = c; else if (c === "?") out.push(i); } return out; };
/** The parts between commas, not looking inside brackets and quotes; ends at a closing bracket or at one of these words. */
function parts(sql: string, from: number, until: RegExp | null): { l: [number, number][]; end: number } {
  const l: [number, number][] = []; let deep = 0, q = "", at = from, i = from; for (; i < sql.length; i++) { const c = sql[i]!; if (q) { if (c === q) q = ""; continue; } if (c === "'" || c === '"') { q = c; continue; } if (c === "(") deep++; else if (c === ")") { if (!deep) break; deep--; } else if (!deep && c === ",") { l.push([at, i]); at = i + 1; } else if (!deep && until && /\s/.test(c) && until.test(sql.slice(i, i + 14))) break; } l.push([at, i]); return { l, end: i };
}
function planOf(sql: string): Plan {
  const p: Plan["p"] = [], at = holes(sql), index = (a: number, b: number): number[] => at.flatMap((x, i) => x >= a && x < b ? [i] : []), put = (table: string, col: string, a: number, b: number): void => { const how = LOCKED[table]?.[col]; if (!how) return; const text = sql.slice(a, b).trim(), l = index(a, b); if (!l.length) return; if (text === "?") p.push({ i: l[0]!, how }); else if (how === "in" && /^json_set\(info, '[^']+', \?\)$/.test(text)) return; else throw new Error(`hush: ${table}.${col} = ${text}`); };
  const ins = /^\s*INSERT(?: OR \w+)? INTO (\w+)\s*\(([^()]*)\)\s*VALUES\s*/i.exec(sql); if (ins) {
    const cols = ins[2]!.split(",").map((c) => c.trim()); let i = ins[0].length; for (;;) { while (/[\s,]/.test(sql[i] ?? "")) i++; if (sql[i] !== "(") break; const t = parts(sql, i + 1, null); t.l.forEach(([a, b], n) => { put(ins[1]!, cols[n] ?? "", a, b); }); i = t.end + 1; }
    const up = /\bDO UPDATE SET\s+/i.exec(sql); if (up) for (const [a, b] of parts(sql, up.index + up[0].length, /^\s(WHERE|RETURNING)\b/i).l) { const m = /^\s*(\w+)\s*=/.exec(sql.slice(a, b)); if (m) put(ins[1]!, m[1]!, a + m[0].length, b); }
  } else if (/^\s*INSERT/i.test(sql)) { const m = /INTO (\w+)/i.exec(sql); if (m && LOCKED[m[1]!] && at.length && !/\(([^()]*)\)\s*SELECT/i.test(sql)) throw new Error(`hush: ${sql.slice(0, 80)}`); }
  const up = /^\s*UPDATE (\w+) SET\s+/i.exec(sql); if (up) for (const [a, b] of parts(sql, up[0].length, /^\s(WHERE|RETURNING|FROM)\b/i).l) { const m = /^\s*(\w+)\s*=/.exec(sql.slice(a, b)); if (m) put(up[1]!, m[1]!, a + m[0].length, b); }
  const tables = [...sql.matchAll(/\b(?:FROM|JOIN|UPDATE|INTO)\s+(\w+)/gi)].map((m) => m[1]!), sames = new Set(tables.flatMap((t) => Object.entries(LOCKED[t] ?? {}).filter(([, h]) => h === "same").map(([c]) => c))), taken = new Set(p.map((x) => x.i));
  for (const c of sames) for (const m of sql.matchAll(new RegExp(`(?<![\\w$'])(?:\\w+\\.)?${c}\\s*(?:=|!=|IN\\s*\\()\\s*((?:\\?\\s*,?\\s*)+)`, "gi"))) { const a = m.index + m[0].length - m[1]!.length; for (const i of index(a, a + m[1]!.length)) if (!taken.has(i)) { taken.add(i); p.push({ i, how: "same" }); } }
  for (const m of sql.matchAll(/\bMATCH \?/g)) p.push({ i: index(m.index, m.index + m[0].length)[0]!, how: "match" }); return { p };
}
/** On in the tests. */ const WATCHED = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env["MAIL_HUSH"] === "1";
/** What the database can't do with a locked column: look into it or put it in order. The tests ask this of every question the engine has. */
export function wrongUse(sql: string): string[] { const out: string[] = []; for (const [t, cols] of Object.entries(LOCKED)) { if (!new RegExp(`\\b(?:FROM|JOIN|UPDATE|INTO)\\s+${t}\\b`, "i").test(sql)) continue; for (const [c, how] of Object.entries(cols)) if (how === "all" && new RegExp(`(?:instr|lower|upper|substr|json_extract|json_each|json_set|json_remove)\\((?:lower\\()?(?:\\w+\\.)?${c}\\b|(?<![\\w'])${c}\\s*(?:LIKE|GLOB|<|>)|ORDER BY [^)]*(?<![\\w'])${c}\\b`, "i").test(sql)) out.push(`${t}.${c}`); } return out; }
const PLANS = new Map<string, Plan>(), plan = (sql: string): Plan => { let p = PLANS.get(sql); if (!p) { p = planOf(sql); PLANS.set(sql, p); if (WATCHED) { const w = wrongUse(sql); if (w.length) throw new Error(`hush: ${w.join(" ")} in ${sql.slice(0, 300)}`); } if (PLANS.size > 5000) PLANS.delete(PLANS.keys().next().value!); } return p; };

/** The key of one database. It is made on the first day and lies in it, itself locked with the master key; a new master key locks it anew. A database that already held mail before there was a lock stays as it is, because its search would no longer be found. */
export async function hushOf(s: Sql, ring: Promise<Ring> | null, at: string): Promise<Hush | null> {
  if (!ring) return null; const r = await ring, has = (t: string): boolean => s.all("SELECT 1 x FROM sqlite_master WHERE name = ?", t).length > 0, kept = (): string => has("hush_key") ? s.all<{ v: string }>("SELECT v FROM hush_key")[0]?.v ?? "" : ""; let v = kept();
  if (!v) { if (has("shape")) return null; const made = await lockText(r, base64(crypto.getRandomValues(new Uint8Array(32))), at); s.run("CREATE TABLE IF NOT EXISTS hush_key (one INTEGER PRIMARY KEY CHECK (one = 1), v TEXT NOT NULL)"); s.run("INSERT OR IGNORE INTO hush_key (one, v) VALUES (1, ?)", made); v = kept(); }
  const key = await openText(r, v, at); if (!v.startsWith(`${r.now}:`)) s.run("UPDATE hush_key SET v = ?", await lockText(r, key, at)); return new Hush(unbase64(utf8(key)));
}
/** The database as the engine sees it, with the lock in between. */
export class HushSql implements Sql {
  private seen = new Set<string>(); readonly hushed = true;
  constructor(private s: Sql, private h: Hush) { s.run("CREATE TABLE IF NOT EXISTS hush_words (mark TEXT PRIMARY KEY, two TEXT NOT NULL, word BLOB NOT NULL) WITHOUT ROWID"); s.run("CREATE INDEX IF NOT EXISTS hush_two ON hush_words (two)"); }
  private index(text: string): string { if (text.startsWith(DONE)) return text; return DONE + text.replace(WORD, (w) => this.learn(plainWord(w))); }
  /** The word itself is kept once, locked, so that invo* still finds invoice. */
  private learn(w: string): string { const m = this.h.word(w); if (!this.seen.has(m)) { if (this.seen.size > 60_000) this.seen.clear(); this.seen.add(m); if (w.length > 1 && w.length < 30 && !(w.length > 12 && /\d/.test(w))) this.s.run("INSERT OR IGNORE INTO hush_words (mark, two, word) VALUES (?, ?, ?)", m, this.h.word(`${w.slice(0, 2)}*`), this.h.close(w)); } return m; }
  private match(q: string): string {
    return q.replace(/"([^"]*)"(\*?)/g, (_m, inner: string, star: string) => {
      const l = [...inner.matchAll(WORD)].map((m) => plainWord(m[0])); if (!l.length) return '""'; if (!star) return `"${l.map((w) => this.h.word(w)).join(" ")}"`; const last = l.pop()!, before = l.map((w) => this.h.word(w)), found = last.length < 2 ? [] : this.s.all<{ mark: string; word: Uint8Array | ArrayBuffer }>("SELECT mark, word FROM hush_words WHERE two = ? LIMIT 20000", this.h.word(`${last.slice(0, 2)}*`)).filter((r) => (this.h.open(bytesOf(r.word)) ?? "").startsWith(last)).slice(0, 300).map((r) => r.mark), all = [...new Set([this.h.word(last), ...found])];
      return all.length === 1 ? `"${[...before, all[0]!].join(" ")}"` : `(${all.map((x) => `"${[...before, x].join(" ")}"`).join(" OR ")})`;
    });
  }
  private inside(x: unknown, key: string): unknown { if (typeof x === "string") return x && INSIDE.has(key) ? key === "name" && /\.[A-Za-z0-9]{1,8}$/.test(x) ? this.h.file(x) : this.h.inText(x) : x; if (Array.isArray(x)) return x.map((y) => this.inside(y, "")); if (x && typeof x === "object") return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, this.inside(v, k)])); return x; }
  private way(sql: string, p: Value[]): Value[] {
    const l = plan(sql).p; if (!l.length) return p; const out = p.slice(); for (const { i, how } of l) { const v = out[i]; if (typeof v !== "string" || !v) continue; out[i] = how === "all" ? this.h.close(v) : how === "file" ? this.h.file(v) : how === "same" ? this.h.same(v) : how === "words" ? this.index(v) : how === "match" ? this.match(v) : JSON.stringify(this.inside(JSON.parse(v), "")); } return out;
  }
  private back(v: unknown): unknown {
    if (typeof v === "string") { if (v.charCodeAt(0) === 2) return this.h.outText(v); return v.includes("\\u0002") ? v.replace(/"\\u0002([\w-]+(?:\\u0003[^"\\]*)?)"/g, (_m, k: string) => JSON.stringify(this.h.outText(IN + k.replace("\\u0003", END)))) : v; }
    if (v instanceof Uint8Array || v instanceof ArrayBuffer) return this.h.open(bytesOf(v)) ?? v; return v;
  }
  run(sql: string, ...p: Value[]): number { return this.s.run(sql, ...this.way(sql, p)); }
  all<T>(sql: string, ...p: Value[]): T[] { const l = this.s.all<Record<string, unknown>>(sql, ...this.way(sql, p)); for (const r of l) for (const k in r) { const v = r[k]; if (typeof v === "string" || v !== null && typeof v === "object") r[k] = this.back(v); } return l as T[]; }
  tx<T>(f: () => T): T { return this.s.tx(f); }
}
const bytesOf = (b: Uint8Array | ArrayBuffer): Uint8Array => b instanceof Uint8Array ? b : new Uint8Array(b);
