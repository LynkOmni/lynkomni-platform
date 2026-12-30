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
type How = "all" | "file" | "in" | "same" | "words" | "mine";
/** `all`: the whole text. `file`: all but the ending. `in`: the texts inside a record that the database itself looks into. `same`: only a mark, for what is compared and never shown. `words`: the search. `mine`: stays readable and carries this database's own mark, so that the name of another mailbox's file opens nothing here. */
export const LOCKED: Record<string, Record<string, How>> = {
  threads: { key: "same", subject: "all", preview: "all", people: "all" }, messages: { from_name: "all", subject: "all", preview: "all", info: "in", raw: "mine" }, files: { name: "file" }, words: { subject: "words", sender: "words", people: "words", body: "words", files: "words" }, inside: { name: "file", body: "words" }, inside_text: { body: "all" },
  undo: { data: "all" }, letters: { data: "all" }, templates: { name: "all", data: "all" }, signatures: { name: "all", data: "all" }, searches: { name: "all", q: "all" }, ready: { name: "all", data: "all" }, cals: { name: "all" }, poll_people: { name: "all" }, joint_people: { name: "all" }, deeds: { about: "all" }, lore: { word: "same" }, lost: { info: "in", row: "in", words: "all", raw: "mine" }, notes: { text: "all" }, notes_gone: { text: "all" }, trips: { words: "all" },
  checks: { words: "all", data: "all" }, vows: { words: "all", name: "all" }, learnt: { name: "all", text: "all", html: "all" }, learnt_words: { word: "same" }, learnt_sent: { words: "all" }, aids: { data: "all" }, tasks: { title: "all", notes: "all", steps: "all" }, jots: { title: "all", text: "all" }, todo_undo: { row: "all" },
  logins: { totp: "all", totp_new: "all" }, big: { name: "file" }, links: { note: "all" }, happens: { data: "all" }, cal_undo: { rows: "all" },
  polls: { question: "all", choices: "all", subject: "all", sender: "all", say: "all" }, musts: { subject: "all", text: "all" }, masses: { subject: "all", words: "all" }, mass_people: { data: "all" }, joints: { doc: "all" }, joint_ops: { op: "all" }, locks: { hint: "all", say: "all" }, booked: { data: "all", key: "same" }, book_pages: { data: "all" },
  papers: { name: "all" }, sealed: { body: "all" }, contacts: { name: "all", sort: "all", words: "all", data: "all" }, contact_undo: { data: "all" }, contact_groups: { name: "all" }, known: { name: "all" }, labels: { name: "all" }, past_names: { name: "all" }, rules: { data: "all" }, quick: { name: "all", data: "all" }, hidden: { label: "all" }, moves: { name: "all", why: "all" }, learnt_from: { words: "all" },
  cases: { name: "all", number: "all", note: "all", why: "all" }, case_tickets: { data: "all" }, flows: { data: "all" }, leaks: { data: "all" }, masters: { name: "all", data: "all" }, hands: { note: "all" }, roles: { name: "all" }, twos: { data: "all", words: "all", answer: "all" }, details: { data: "all" }, jobs: { data: "all" }, about: { v: "all" }, cal_about: { v: "all" },
};
/** Who gets in, who may open what and where an email goes. These stay readable, but each row carries a seal that only the engine can make: whoever changes one in the database, or puts one in, opens nothing with it, because the engine refuses the row. The first list is the row's name, the second what the seal covers. Once mail lives here, a change to what is covered comes with a step that looks at every row under the old seal and gives it the new one. */
export const TRUE: Record<string, [string[], string[]]> = {
  logins: [["id"], ["name", "company", "person", "pass", "totp", "back", "state", "tight"]], sessions: [["id"], ["token", "login", "made", "setup", "by_company", "place"]], keys: [["id"], ["login", "key", "rp"]], backups: [["login", "code"], []], tickets: [["id"], ["kind", "login", "data", "ends"]], recoveries: [["id"], ["login", "way", "code", "opens", "ends", "state"]],
  mailboxes: [["id"], ["address", "kind", "state", "secret"]], addresses: [["address"], ["mailbox", "team"]], team_members: [["team", "member"], []], steps: [["from_box", "to_address"], ["climbs"]], people: [["id"], ["state", "login"]], scim_who: [["person"], ["outside", "shown", "gone"]], access: [["person", "mailbox"], ["may"]], admins: [["person"], ["kind"]], owners: [["mailbox"], ["person"]], role_of: [["person"], ["role", "only_at"]], roles: [["id"], ["areas"]], cal_shares: [["home", "cal", "mailbox"], ["may"]],
  trusts: [["id"], ["code", "mailbox", "owner", "address", "days", "state", "asked"]], sso: [["one"], ["data", "secret"]], sso_who: [["issuer", "sub"], ["person"]], scim: [["one"], ["key"]], two_rules: [["one"], ["data"]], domains: [["name"], ["company", "shared", "catch_all", "state"]], shared_addresses: [["address"], ["company"]], hosts: [["host"], ["company"]], houses: [["sub"], ["company", "address"]],
  links: [["id"], ["kind", "code", "pass", "ends", "most", "over", "place"]], link_files: [["link", "file"], []], passes: [["pass"], ["link", "ends"]], locks: [["id"], ["letter", "code", "open", "pass"]], lock_people: [["lock", "address"], ["digits", "until"]], lock_passes: [["pass"], ["lock", "address", "ends"]], sealed_links: [["id"], ["family", "ends"]], doors: [["ref"], ["request", "person", "scope", "state"]],
  pushes: [["endpoint"], ["person", "session", "data"]], full_own: [["person"], ["box", "pub", "papers", "fp"]], full_known: [["address", "kind"], ["data"]], cases: [["id"], ["people", "boxes", "over"]], case_tickets: [["id"], ["who", "ends"]], outs: [["n"], ["key", "mailbox", "sender", "raw"]], goes: [["out", "address"], ["domain"]],
};
const OWN = "\u0005", INSIDE = new Set(["name", "from_name", "subject", "title", "words", "text", "preview", "note", "shown", "question"]);

interface Plan { p: { i: number; how: How | "match" }[]; /** It makes or changes a table. */ makes: boolean; /** It changes rows that carry a seal. */ seals: boolean; /** The question with the names of the sealed rows it gives. */ asks: string; of: string[]; /** The name of a stored email is given: it has to be this mailbox's own. */ own: boolean; /** Columns that are always locked here: an open word in one was put there by somebody else. */ shut: string[] }
/** The words of a question that stand outside every bracket and quote. */
const outer = (sql: string): string => { let o = "", d = 0, q = ""; for (const c of sql) { if (q) { if (c === q) q = ""; o += " "; } else if (c === "'" || c === '"') { q = c; o += " "; } else if (c === "(") { d++; o += "("; } else if (c === ")") { d--; o += ")"; } else o += d ? " " : c; } return o; };
/** Which sealed rows a question gives: their names are asked for too, so that each can be looked at before it counts. A sum or a number of rows has none. */
function named(sql: string, mine: (t: string) => boolean): { asks: string; of: string[] } {
  const o = outer(sql); if (!/^\s*SELECT\b/i.test(o) || /\b(UNION|GROUP BY|DISTINCT)\b/i.test(o) || /\b(count|max|min|sum|total|group_concat|json_group_array)\(\)?/i.test(/^\s*SELECT\b(.*?)\bFROM\b/is.exec(o)?.[1] ?? "")) return { asks: sql, of: [] };
  const l = [...o.matchAll(/\b(?:FROM|JOIN)\s+(\w+)(?:\s+(?:AS\s+)?(?!(?:WHERE|JOIN|LEFT|INNER|CROSS|ON|ORDER|LIMIT|GROUP)\b)(\w+))?/gi)].filter((m) => TRUE[m[1]!] && mine(m[1]!)).map((m) => ({ t: m[1]!, as: m[2] ?? m[1]! })); if (!l.length) return { asks: sql, of: [] };
  return { asks: sql.replace(/^\s*SELECT\b/i, `SELECT ${l.map((x, i) => `json_array(${TRUE[x.t]![0].map((c) => `${x.as}.${c}`).join(", ")}) hush_k${i}`).join(", ")},`), of: l.map((x) => x.t) };
}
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
  const tables = [...sql.matchAll(/\b(?:FROM|JOIN|UPDATE|INTO)\s+(\w+)/gi)].map((m) => m[1]!), sames = new Set(tables.flatMap((t) => Object.entries(LOCKED[t] ?? {}).filter(([, h]) => h === "same" || h === "mine").map(([c]) => c))), taken = new Set(p.map((x) => x.i));
  for (const c of sames) for (const m of sql.matchAll(new RegExp(`(?<![\\w$'])(?:\\w+\\.)?${c}\\s*(?:=|!=|IN\\s*\\()\\s*((?:\\?\\s*,?\\s*)+)`, "gi"))) { const a = m.index + m[0].length - m[1]!.length; for (const i of index(a, a + m[1]!.length)) if (!taken.has(i)) { taken.add(i); p.push({ i, how: tables.some((t) => LOCKED[t]?.[c] === "same") ? "same" : "mine" }); } }
  for (const m of sql.matchAll(/\bMATCH \?/g)) p.push({ i: index(m.index, m.index + m[0].length)[0]!, how: "match" });
  const flat = outer(sql), all = new Set(tables.filter((t) => t !== "deeds" /* the record says itself which of its lines somebody changed */).flatMap((t) => Object.entries(LOCKED[t] ?? {}).filter(([, h]) => h === "all").map(([c]) => c))), change = /^\s*(INSERT|UPDATE|DELETE|REPLACE)\b/i.test(sql), n = change ? { asks: sql, of: [] } : named(sql, () => true);
  return { p, makes: /^\s*(CREATE|ALTER|DROP)\b/i.test(sql), seals: change && !!TRUE[/^\s*(?:INSERT(?:\s+OR\s+\w+)?\s+INTO|REPLACE\s+INTO|UPDATE(?:\s+OR\s+\w+)?|DELETE\s+FROM)\s+(\w+)/i.exec(sql)?.[1] ?? ""], ...n, shut: /\bAS\b/i.test(flat) ? [] : [...all], own: tables.some((t) => LOCKED[t]?.["raw"] === "mine") && /\braw\b/.test(flat) };
}
/** On in the tests. */ const WATCHED = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env["MAIL_HUSH"] === "1";
/** What the database can't do with a locked column: look into it or put it in order. The tests ask this of every question the engine has. */
export function wrongUse(sql: string): string[] { const out: string[] = []; for (const [t, cols] of Object.entries(LOCKED)) { if (!new RegExp(`\\b(?:FROM|JOIN|UPDATE|INTO)\\s+${t}\\b`, "i").test(sql)) continue; for (const [c, how] of Object.entries(cols)) if (how === "all" && new RegExp(`(?:instr|lower|upper|substr|json_extract|json_each|json_set|json_remove)\\((?:lower\\()?(?:\\w+\\.)?${c}\\b|(?<![\\w'])${c}\\s*(?:LIKE|GLOB|<|>)|ORDER BY [^)]*(?<![\\w'])${c}\\b`, "i").test(sql)) out.push(`${t}.${c}`); } return out; }
const PLANS = new Map<string, Plan>(), plan = (sql: string): Plan => { let p = PLANS.get(sql); if (!p) { p = planOf(sql); PLANS.set(sql, p); if (WATCHED) { const w = wrongUse(sql); if (w.length) throw new Error(`hush: ${w.join(" ")} in ${sql.slice(0, 300)}`); } if (PLANS.size > 5000) PLANS.delete(PLANS.keys().next().value!); } return p; };

/** The key of one database. It is made on the first day and lies in it, itself locked with the master key; a new master key locks it anew. A database without its key is not opened: somebody took it out. Only where the system held mail before it had keys (`later`) does such a database stay as it was. */
export async function hushOf(s: Sql, ring: Promise<Ring> | null, at: string, later = false): Promise<Hush | null> {
  if (!ring) return null; const r = await ring, has = (t: string): boolean => s.all("SELECT 1 x FROM sqlite_master WHERE name = ?", t).length > 0, kept = (): string => has("hush_key") ? s.all<{ v: string }>("SELECT v FROM hush_key")[0]?.v ?? "" : ""; let v = kept();
  if (!v) { if (has("shape")) { if (later) return null; throw new Error("Changed from outside: the key is gone"); } const made = await lockText(r, base64(crypto.getRandomValues(new Uint8Array(32))), at); s.run("CREATE TABLE IF NOT EXISTS hush_key (one INTEGER PRIMARY KEY CHECK (one = 1), v TEXT NOT NULL)"); s.run("INSERT OR IGNORE INTO hush_key (one, v) VALUES (1, ?)", made); v = kept(); }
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
    const l = plan(sql).p; if (!l.length) return p; const out = p.slice(); for (const { i, how } of l) { const v = out[i]; if (typeof v !== "string" || !v) continue; out[i] = how === "all" ? this.h.close(v) : how === "file" ? this.h.file(v) : how === "same" ? this.h.same(v) : how === "mine" ? this.own(v) : how === "words" ? this.index(v) : how === "match" ? this.match(v) : JSON.stringify(this.inside(JSON.parse(v), "")); } return out;
  }
  private own(v: string): string { return `${v}${OWN}${this.h.same(`own ${v}`)}`; }
  private back(v: unknown): unknown {
    if (typeof v === "string") { if (v.charCodeAt(0) === 2) return this.h.outText(v); const at = v.indexOf(OWN); if (at > 0) { const x = v.slice(0, at); return this.own(x) === v ? x : this.not("raw"); } return v.includes("\\u0002") ? v.replace(/"\\u0002([\w-]+(?:\\u0003[^"\\]*)?)"/g, (_m, k: string) => JSON.stringify(this.h.outText(IN + k.replace("\\u0003", END)))) : v; }
    if (v instanceof Uint8Array || v instanceof ArrayBuffer) return this.h.open(bytesOf(v)) ?? v; return v;
  }
  /** Something in the database isn't what the engine wrote. Nothing is opened with it, and our watch hears of it like of anything else that breaks. */ private not(what: string): never { throw new Error(`Changed from outside: ${what}`); }
  private made = true; /** The sealed tables that this database has, and its questions with the names in them. */ private mine = new Set<string>(); private asks = new Map<string, { asks: string; of: string[] }>();
  /** The database writes down which sealed row was touched; the seal itself is made here, right after the engine's own change. */
  private triggers(): void {
    this.made = false; const had = new Map(this.s.all<{ name: string; sql: string }>("SELECT name, sql FROM sqlite_master WHERE type IN ('table', 'trigger')").map((r) => [r.name, r.sql]));
    for (const [t, [key]] of Object.entries(TRUE)) { if (!had.has(t)) continue; if (!key.every((c) => new RegExp(`[(,]\\s*${c}\\s`).test(had.get(t)!))) continue; /* another table of the same name */ if (!this.mine.has(t)) { this.mine.add(t); this.asks.clear(); } const of = TRUE[t]![1].filter((c) => new RegExp(`[(,]\\s*${c}\\s`).test(had.get(t)!)), k = (w: string, was = "NULL"): string => { const j = `json_array(${key.map((c) => `${w}.${c}`).join(", ")})`; return `INSERT INTO hush_new (t, k, was) SELECT '${t}', ${j}, ${was} WHERE NOT EXISTS (SELECT 1 FROM hush_new WHERE t = '${t}' AND k = ${j});`; }; [["INSERT", k("new")], ["UPDATE", k("old", `json_object(${of.map((c) => `'${c}', CASE typeof(old.${c}) WHEN 'blob' THEN hex(old.${c}) ELSE old.${c} END`).join(", ")})`) + k("new")], ["DELETE", k("old")]].forEach(([on, does], n) => { const name = `hush_${t}_${n + 1}`, want = `CREATE TRIGGER ${name} AFTER ${on} ON ${t} BEGIN ${does} END`, is = had.get(name); if (is === want) return; if (is) this.s.run(`DROP TRIGGER ${name}`); this.s.run(want); }); }
    this.keep();
  }
  /** Everything in the database that acts by itself. One line of somebody else's there would work inside our own changes, so the engine knows each of them by its text and goes no further when there is another. */
  private text = ""; private begun = false; private acts(): string { return this.s.all<{ sql: string }>("SELECT sql FROM sqlite_master WHERE type IN ('trigger', 'view') ORDER BY name").map((r) => r.sql).join("\n"); }
  private begin(): void {
    if (this.begun) return; this.s.run("CREATE TABLE IF NOT EXISTS hush_true (t TEXT NOT NULL, k TEXT NOT NULL, seal TEXT NOT NULL, PRIMARY KEY (t, k)) WITHOUT ROWID"); this.s.run("CREATE TABLE IF NOT EXISTS hush_new (t TEXT NOT NULL, k TEXT NOT NULL, was TEXT, PRIMARY KEY (t, k)) WITHOUT ROWID");
    const now = this.acts(), l = this.s.all<{ t: string; seal: string }>("SELECT t, seal FROM hush_true ORDER BY t LIMIT 1")[0]; if (l || now) if (l?.t !== "" || l.seal !== this.h.same(`acts ${now}`)) this.not("triggers"); this.text = now; this.begun = true;
  }
  private keep(): void { const now = this.acts(); if (now === this.text) return; this.s.run("INSERT OR REPLACE INTO hush_true (t, k, seal) VALUES ('', 'acts', ?)", this.h.same(`acts ${now}`)); this.text = now; }
  private sealed(t: string, k: string, r: Record<string, unknown>): string { return this.h.same(JSON.stringify([t, k, ...TRUE[t]![1].flatMap((c) => { const v = r[c]; return v === undefined || v === null || v === "" || v === 0 ? [] : [[c, v instanceof Uint8Array || v instanceof ArrayBuffer ? hexOf(bytesOf(v)) : v]]; })])); }
  private sealOf(t: string, k: string): string | null { const r = this.s.all<Record<string, Value>>(`SELECT * FROM ${t} WHERE ${TRUE[t]![0].map((c) => `${c} = ?`).join(" AND ")}`, ...JSON.parse(k) as Value[])[0]; return r ? this.sealed(t, k, r) : null; }
  private sealFor(t: string, k: string): string | undefined { return this.s.all<{ seal: string }>("SELECT seal FROM hush_true WHERE t = ? AND k = ?", t, k)[0]?.seal; }
  /** A row that somebody else changed before gets no new seal by our changing it once more: what it was has to fit its old one. */
  private seal(): void { for (const { t, k, was } of this.s.all<{ t: string; k: string; was: string | null }>("SELECT t, k, was FROM hush_new")) { if (was !== null && this.sealed(t, k, JSON.parse(was) as Record<string, unknown>) !== this.sealFor(t, k)) this.not(t); const x = this.sealOf(t, k); if (x) this.s.run("INSERT OR REPLACE INTO hush_true (t, k, seal) VALUES (?, ?, ?)", t, k, x); else this.s.run("DELETE FROM hush_true WHERE t = ? AND k = ?", t, k); } this.s.run("DELETE FROM hush_new"); }
  /** A change of the engine's own. What was touched before it began was touched by somebody else and gets no seal. */
  private change<T>(p: Plan, f: () => T): T { if (!p.makes && !p.seals && !this.made) return f(); this.begin(); if (p.makes) { const v = f(); this.keep(); this.made = true; return v; } if (this.made) this.triggers(); if (!p.seals || !this.mine.size) return f(); if (this.acts() !== this.text) this.not("triggers"); return this.s.tx(() => { this.s.run("DELETE FROM hush_new"); const v = f(); this.seal(); return v; }); }
  run(sql: string, ...p: Value[]): number { return this.change(plan(sql), () => this.s.run(sql, ...this.way(sql, p))); }
  all<T>(sql: string, ...p: Value[]): T[] {
    const n = plan(sql); if (n.of.length && this.made) { this.begin(); this.triggers(); } let q = n.of.length ? this.asks.get(sql) : n; if (!q) { q = named(sql, (t) => this.mine.has(t)); this.asks.set(sql, q); } const asks = q.asks, l = this.change(n, () => this.s.all<Record<string, unknown>>(asks, ...this.way(sql, p))); q.of.forEach((t, i) => { for (const r of l) { const k = r[`hush_k${i}`] as string; delete r[`hush_k${i}`]; if (/^\[(null,?)+\]$/.test(k)) continue; if (this.sealOf(t, k) !== this.sealFor(t, k)) this.not(t); } });
    for (const r of l) { if (n.own && typeof r["raw"] === "string" && r["raw"] && !r["raw"].includes(OWN)) this.not("raw"); for (const c of n.shut) { const v = r[c]; if (typeof v === "string" && v && v.charCodeAt(0) !== 2) this.not(c); } for (const k in r) { const v = r[k]; if (typeof v === "string" || v !== null && typeof v === "object") r[k] = this.back(v); } } return l as T[];
  }
  tx<T>(f: () => T): T { return this.s.tx(f); }
}
const bytesOf = (b: Uint8Array | ArrayBuffer): Uint8Array => b instanceof Uint8Array ? b : new Uint8Array(b);
const hexOf = (b: Uint8Array): string => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("").toUpperCase();
