/** OpenPGP (RFC 4880, 6637 and 9580), the open standard behind the full lock: emails that only their reader can open. It runs where the reader sits, in the browser; the mail service only ever carries what comes out of here.
 * We make keys on the curve P-256, which every browser can use without help, and read what the usual programs make: RSA, the NIST curves and Curve25519. Old and broken ways (no check whether it was changed, SHA-1 signatures, DES) are refused, not read. */
import { cfb, Ocb } from "./aes.js";
import { base64, fromLatin, hex, join, latin, unbase64, utf8 } from "./bytes.js";
import { MailError } from "./wrong.js";
export type B = Uint8Array<ArrayBuffer>;
const web = (): SubtleCrypto => crypto.subtle, rnd = (n: number): B => crypto.getRandomValues(new Uint8Array(n)), u8 = (...x: number[]): B => Uint8Array.from(x), fail = (c: string, d = ""): never => { throw new MailError(c, d); };
export const be = (n: number, k: number): B => Uint8Array.from({ length: k }, (_x, i) => Math.floor(n / 256 ** (k - 1 - i)) & 255), num = (b: Uint8Array, at: number, k: number): number => { let n = 0; for (let i = 0; i < k; i++) n = n * 256 + (b[at + i] ?? fail("pgp_cut")); return n; };
const same = (a: Uint8Array, b: Uint8Array): boolean => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a[i]! ^ b[i]!; return d === 0; };
const sha = async (h: string, b: Uint8Array): Promise<B> => new Uint8Array(await web().digest(h, b as B)), pad = (b: Uint8Array, n: number): B => { let i = 0; while (i < b.length && b[i] === 0) i++; const x = b.subarray(i); if (x.length > n) fail("pgp_broken"); const o = new Uint8Array(n); o.set(x, n - x.length); return o; };
const big = (b: Uint8Array): bigint => b.length ? BigInt(`0x${hex(b)}`) : 0n, unbig = (n: bigint, k: number): B => { let s = n.toString(16); if (s.length % 2) s = `0${s}`; return pad(Uint8Array.from(s.match(/../g)!, (x) => parseInt(x, 16)), k); }, power = (b: bigint, e: bigint, m: bigint): bigint => { let r = 1n; b %= m; for (; e > 0n; e >>= 1n) { if (e & 1n) r = (r * b) % m; b = (b * b) % m; } return r; };
const HASH: Record<number, string> = { 8: "SHA-256", 9: "SHA-384", 10: "SHA-512" }, KEY: Record<number, number> = { 7: 16, 8: 24, 9: 32 };
interface Curve { oid: string; name: string; size: number }
const CURVES: Curve[] = [{ oid: "2a8648ce3d030107", name: "P-256", size: 32 }, { oid: "2b81040022", name: "P-384", size: 48 }, { oid: "2b81040023", name: "P-521", size: 66 }, { oid: "2b06010401da470f01", name: "Ed25519", size: 32 }, { oid: "2b060104019755010501", name: "X25519", size: 32 }];

// ---- text around it ("armor")
export function armor(kind: "MESSAGE" | "PUBLIC KEY BLOCK" | "PRIVATE KEY BLOCK" | "SIGNATURE", b: Uint8Array): string { return `-----BEGIN PGP ${kind}-----\n\n${base64(b, true).replace(/\r/g, "").trimEnd()}\n=${base64(be(crc24(b), 3))}\n-----END PGP ${kind}-----\n`; }
function crc24(b: Uint8Array): number { let c = 0xb704ce; for (const x of b) { c ^= x << 16; for (let i = 0; i < 8; i++) { c <<= 1; if (c & 0x1000000) c ^= 0x1864cfb; } } return c & 0xffffff; }
export function unarmor(x: Uint8Array | string): Uint8Array {
  if (typeof x !== "string" && x.length && x[0]! & 0x80) return x; const t = typeof x === "string" ? x : latin(x), m = /-----BEGIN PGP [A-Z ]+-----[ \t]*\r?\n((?:[A-Za-z][A-Za-z-]*:[^\n]*\n)*)[ \t]*\r?\n?([\s\S]*?)-----END PGP/.exec(t); if (!m) { const b = /^[A-Za-z0-9+/=\s]{20,}$/.test(t) ? unbase64(utf8(t)) : null; return b && b[0]! & 0x80 ? b : fail("pgp_none"); } return unbase64(utf8(m[2]!.replace(/^=[A-Za-z0-9+/]{4}\s*$/m, "")));
}
// ---- packets
export interface Packet { tag: number; body: Uint8Array }
export function packets(b: Uint8Array): Packet[] {
  const out: Packet[] = []; let i = 0; while (i < b.length) {
    const h = b[i++]!; if (!(h & 0x80)) fail("pgp_broken"); if (out.length > 5000) fail("pgp_broken"); if (h & 0x40) {
      const tag = h & 63, l: Uint8Array[] = []; for (;;) { const a = num(b, i, 1); let n = 0, more = false; if (a < 192) { n = a; i += 1; } else if (a < 224) { n = ((a - 192) << 8) + num(b, i + 1, 1) + 192; i += 2; } else if (a === 255) { n = num(b, i + 1, 4); i += 5; } else { n = 2 ** (a & 31); more = true; i += 1; } if (i + n > b.length) fail("pgp_cut"); l.push(b.subarray(i, i + n)); i += n; if (!more) break; }
      out.push({ tag, body: l.length === 1 ? l[0]! : join(l) });
    } else { const tag = (h >> 2) & 15, k = h & 3; let n = 0; if (k === 3) n = b.length - i; else { n = num(b, i, 2 ** k); i += 2 ** k; } if (i + n > b.length) fail("pgp_cut"); out.push({ tag, body: b.subarray(i, i + n) }); i += n; }
  }
  return out;
}
export const packet = (tag: number, body: Uint8Array): B => join([u8(0xc0 | tag), body.length < 192 ? u8(body.length) : body.length < 8384 ? u8(((body.length - 192) >> 8) + 192, (body.length - 192) & 255) : join([u8(255), be(body.length, 4)]), body]) as B;
const mpi = (b: Uint8Array): B => { let i = 0; while (i < b.length && b[i] === 0) i++; const x = b.subarray(i); return join([be(x.length ? (x.length - 1) * 8 + (32 - Math.clz32(x[0]!)) : 0, 2), x]) as B; };
class Read { at = 0; constructor(private b: Uint8Array) {} n(k: number): number { const v = num(this.b, this.at, k); this.at += k; return v; } take(k: number): Uint8Array { if (this.at + k > this.b.length) fail("pgp_cut"); return this.b.subarray(this.at, this.at += k); } mpi(): Uint8Array { return this.take(Math.ceil(this.n(2) / 8)); } get left(): number { return this.b.length - this.at; } rest(): Uint8Array { return this.b.subarray(this.at); } }

// ---- keys
export interface PubKey { algo: number; at: number; fp: string; id: string; body: Uint8Array; /** The numbers of the key as they stand in it. */ part: Uint8Array[]; curve?: Curve; kdf?: { hash: number; cipher: number } }
export interface SubKey { key: PubKey; seals: boolean; signs: boolean; until: number; gone: boolean; /** The ciphers its owner's program can read. */ can: number[] }
/** A public key as others hold it: whose it is, what it can do and until when. Only what its owner signed is believed. */
export interface Cert { main: SubKey; subs: SubKey[]; names: string[]; gone: boolean; raw: Uint8Array; id: string; fp: string }
async function pubKey(b: Uint8Array): Promise<PubKey> {
  const r = new Read(b), v = r.n(1); if (v !== 4) fail("pgp_key_kind", String(v)); const at = r.n(4) * 1000, algo = r.n(1), part: Uint8Array[] = []; let curve: Curve | undefined, kdf: PubKey["kdf"];
  if (algo >= 1 && algo <= 3) part.push(r.mpi(), r.mpi()); else if (algo === 18 || algo === 19 || algo === 22) { const oid = hex(r.take(r.n(1))); curve = CURVES.find((c) => c.oid === oid); part.push(r.mpi()); if (algo === 18) { const l = r.n(1), k = r.take(l); kdf = { hash: k[1] ?? 0, cipher: k[2] ?? 0 }; } } else if (algo === 25 || algo === 27) { part.push(r.take(32)); curve = CURVES.find((c) => c.name === (algo === 25 ? "X25519" : "Ed25519")); } else if (algo === 16) part.push(r.mpi(), r.mpi(), r.mpi()); else if (algo === 17) part.push(r.mpi(), r.mpi(), r.mpi(), r.mpi()); else fail("pgp_key_kind", String(algo));
  const body = b.slice(0, r.at), fp = hex(await sha("SHA-1", join([u8(0x99), be(body.length, 2), body]))); return { algo, at, fp, id: fp.slice(-16), body, part, ...(curve ? { curve } : {}), ...(kdf ? { kdf } : {}) };
}
const canSeal = (k: PubKey): boolean => k.algo === 1 || k.algo === 2 || k.algo === 25 || k.algo === 18 && !!k.curve && k.curve.name !== "Ed25519" && !!HASH[k.kdf!.hash] && !!KEY[k.kdf!.cipher];
interface Sig { type: number; algo: number; hash: number; head: Uint8Array; at: number; by: string; part: Uint8Array[]; flags: number | null; life: number; keyLife: number; can: number[] | null; back: Uint8Array | null }
function readSig(b: Uint8Array): Sig | null {
  try {
    const r = new Read(b); if (r.n(1) !== 4) return null; const type = r.n(1), algo = r.n(1), hash = r.n(1), hashed = r.take(r.n(2)), head = b.slice(0, r.at), loose = r.take(r.n(2)); r.take(2); const part: Uint8Array[] = []; if (algo >= 1 && algo <= 3) part.push(r.mpi()); else if (algo === 27) part.push(r.take(64)); else part.push(r.mpi(), r.mpi());
    const s: Sig = { type, algo, hash, head, at: 0, by: "", part, flags: null, life: 0, keyLife: 0, can: null, back: null };
    for (const [x, sure] of [[hashed, true], [loose, false]] as const) { const q = new Read(x); while (q.left) { let n = q.n(1); if (n >= 192 && n < 255) n = ((n - 192) << 8) + q.n(1) + 192; else if (n === 255) n = q.n(4); const y = q.take(n), kind = y[0]! & 127, v = y.subarray(1); if (kind === 16 && !s.by) s.by = hex(v); if (kind === 33 && v[0] === 4) s.by = hex(v.subarray(1)).slice(-16); if (kind === 32) s.back = v.slice(); if (!sure) continue; if (kind === 2) s.at = num(v, 0, 4) * 1000; else if (kind === 3) s.life = num(v, 0, 4) * 1000; else if (kind === 9) s.keyLife = num(v, 0, 4) * 1000; else if (kind === 27) s.flags = v[0] ?? 0; else if (kind === 11) s.can = [...v]; } }
    return s;
  } catch { return null; }
}
/** Whether this key made this signature over exactly these bytes. */
async function holds(k: PubKey, s: Sig, data: Uint8Array): Promise<boolean> {
  const h = HASH[s.hash]; if (!h || !s.at) return false; const all = join([data, s.head, u8(4, 255), be(s.head.length, 4)]) as B;
  try {
    if ((k.algo === 1 || k.algo === 3) && s.algo === k.algo) { const [n, e] = k.part as [Uint8Array, Uint8Array]; if (n.length < 256) return false; const key = await web().importKey("jwk", { kty: "RSA", n: url64(n), e: url64(e) }, { name: "RSASSA-PKCS1-v1_5", hash: h }, false, ["verify"]); return await web().verify("RSASSA-PKCS1-v1_5", key, pad(s.part[0]!, n.length), all); }
    if (k.algo === 19 && s.algo === 19 && k.curve) { const key = await web().importKey("raw", k.part[0]! as B, { name: "ECDSA", namedCurve: k.curve.name }, false, ["verify"]); return await web().verify({ name: "ECDSA", hash: h }, key, join(s.part.map((x) => pad(x, k.curve!.size))) as B, all); }
    if (k.algo === 22 && s.algo === 22 && k.curve?.name === "Ed25519" || k.algo === 27 && s.algo === 27) { const raw = k.algo === 22 ? k.part[0]!.slice(1) : k.part[0]!, sig = s.algo === 22 ? join(s.part.map((x) => pad(x, 32))) : s.part[0]!; return await web().verify("Ed25519", await web().importKey("raw", raw as B, "Ed25519", false, ["verify"]), sig as B, await sha(h, all)); }
  } catch { /* a signature that can't be read is none */ }
  return false;
}
const url64 = (b: Uint8Array): string => { let i = 0; while (i < b.length - 1 && b[i] === 0) i++; return base64(b.subarray(i)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }, un64 = (s: string): B => unbase64(utf8(s)).slice();
const keyData = (k: PubKey): B => join([u8(0x99), be(k.body.length, 2), k.body]) as B, nameData = (n: Uint8Array): B => join([u8(0xb4), be(n.length, 4), n]) as B;
/** Reads one public key, and everything its owner said about it. */
export async function readCert(x: Uint8Array | string, now: number): Promise<Cert> { return (await readCerts(x, now))[0] ?? fail("pgp_none"); }
export async function readCerts(x: Uint8Array | string, now: number): Promise<Cert[]> {
  const l = packets(unarmor(x)), out: Cert[] = [], groups: Packet[][] = []; for (const p of l) { if (p.tag === 6 || p.tag === 5) groups.push([]); groups.at(-1)?.push(p); } for (const g of groups.slice(0, 50)) { try { out.push(await oneCert(g, now)); } catch (e) { if (groups.length === 1) throw e; } } return out;
}
async function oneCert(l: Packet[], now: number): Promise<Cert> {
  if (l[0]!.tag !== 6) fail("pgp_not_public"); const key = await pubKey(l[0]!.body), names: { name: string; at: number }[] = [], subs: SubKey[] = [], live = (s: Sig): boolean => s.at <= now + 86_400_000 && (!s.life || s.at + s.life > now), main: SubKey = { key, seals: false, signs: false, until: 0, gone: false, can: [7] }; let best = 0, i = 1;
  const taken = async (data: Uint8Array): Promise<{ s: Sig; b: Uint8Array }[]> => { const r: { s: Sig; b: Uint8Array }[] = []; for (; i < l.length && (l[i]!.tag === 2 || l[i]!.tag === 12); i++) if (l[i]!.tag === 2 && r.length < 200) { const s = readSig(l[i]!.body); if (s && live(s) && (s.by === key.id || !s.by) && await holds(key, s, data)) r.push({ s, b: l[i]!.body }); } return r; };
  const about = (s: Sig): void => { if (s.at < best) return; best = s.at; main.until = s.keyLife ? key.at + s.keyLife : 0; main.signs = s.flags === null || (s.flags & 2) > 0; main.seals = s.flags === null ? key.algo === 1 : (s.flags & 12) > 0; if (s.can) main.can = [...new Set([...s.can, 7])]; };
  for (const { s } of await taken(keyData(key))) { if (s.type === 0x20) main.gone = true; if (s.type === 0x1f) about(s); }
  while (i < l.length) {
    const p = l[i++]!; if (p.tag === 13) { const good = await taken(join([keyData(key), nameData(p.body)])), said = good.filter((x) => x.s.type >= 0x10 && x.s.type <= 0x13).map((x) => x.s).sort((a, b) => b.at - a.at)[0], back = good.some((x) => x.s.type === 0x30 && x.s.at >= (said?.at ?? 0)); if (said && !back) { names.push({ name: new TextDecoder().decode(p.body), at: said.at }); about(said); } }
    else if (p.tag === 14) { const at = i; let k: PubKey; try { k = await pubKey(p.body); } catch { continue; } i = at; const both = join([keyData(key), keyData(k)]), good = await taken(both), s = good.filter((x) => x.s.type === 0x18).map((x) => x.s).sort((a, b) => b.at - a.at)[0]; if (!s) continue; let signs = s.flags !== null && (s.flags & 2) > 0; if (signs) { const b = s.back ? readSig(s.back) : null; signs = !!b && b.type === 0x19 && await holds(k, b, both); } subs.push({ key: k, signs, seals: s.flags === null || (s.flags & 12) > 0, until: s.keyLife ? k.at + s.keyLife : 0, gone: good.some((x) => x.s.type === 0x28), can: [] }); }
  }
  if (!best) fail("pgp_key_unsigned"); if (l.reduce((n, p) => n + p.body.length, 0) > 5_000_000) fail("pgp_key_large"); return { main, subs, names: names.sort((a, b) => b.at - a.at).map((x) => x.name), gone: main.gone, raw: join(l.map((p) => packet(p.tag, p.body))), id: key.id, fp: key.fp };
}
const alive = (s: SubKey, now: number): boolean => !s.gone && s.key.at <= now + 86_400_000 && (!s.until || s.until > now);
/** The part of the key that emails to its owner are locked with, or nothing when it has none (any more). */
export function sealWith(c: Cert, now: number): SubKey | null { if (c.gone || !alive(c.main, now)) return null; return c.subs.filter((s) => s.seals && canSeal(s.key) && alive(s, now)).sort((a, b) => b.key.at - a.key.at)[0] ?? (c.main.seals && canSeal(c.main.key) ? c.main : null); }
/** When it ends, as time; 0 is never. */
export const endsAt = (c: Cert): number => Math.min(...[c.main.until, ...c.subs.filter((s) => s.seals && !s.gone).map((s) => s.until)].map((x) => x || Infinity)) % Infinity || 0;
export const addressesOf = (c: Cert): string[] => [...new Set(c.names.map((n) => (/<([^<>\s]+@[^<>\s]+)>\s*$/.exec(n)?.[1] ?? (/^\S+@\S+$/.test(n) ? n : "")).toLowerCase()).filter(Boolean))];
/** The number two people read out to each other on the phone, in groups. */
export const spoken = (fp: string): string => fp.toUpperCase().replace(/(.{4})(?=.)/g, "$1 ");

// ---- one's own keys
export interface OwnPart { fp: string; /** The secret numbers, as base64: one for a curve, d p q u for RSA. */ secret: string[] }
/** Somebody's own key: the public side everybody may have, and the secret numbers, which never leave their devices unlocked. */
export interface Own { cert: string; parts: OwnPart[] }
const time = (now: number): B => be(Math.floor(now / 1000), 4), sub = (kind: number, b: Uint8Array): B => join([u8(b.length + 1, kind), b]) as B;
async function sigOver(k: PubKey, secret: string[], type: number, data: Uint8Array, now: number, more: Uint8Array[], loose: Uint8Array[] = []): Promise<B> {
  const hashed = join([sub(33, join([u8(4), fromHex(k.fp)])), sub(2, time(now)), ...more]), un = join([sub(16, fromHex(k.id)), ...loose]), head = join([u8(4, type, k.algo, 8), be(hashed.length, 2), hashed]), all = join([data, head, u8(4, 255), be(head.length, 4)]) as B, digest = await sha("SHA-256", all); let out: Uint8Array[];
  if (k.algo === 19) { const s = new Uint8Array(await web().sign({ name: "ECDSA", hash: "SHA-256" }, await web().importKey("jwk", ecJwk(k, secret[0]!), { name: "ECDSA", namedCurve: k.curve!.name }, false, ["sign"]), all)); out = [mpi(s.subarray(0, s.length / 2)), mpi(s.subarray(s.length / 2))]; }
  else if (k.algo === 1 || k.algo === 3) out = [mpi(new Uint8Array(await web().sign("RSASSA-PKCS1-v1_5", await web().importKey("jwk", rsaJwk(k, secret), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]), all)))];
  else if (k.algo === 22 || k.algo === 27) { const s = new Uint8Array(await web().sign("Ed25519", await web().importKey("pkcs8", okp("70", un64(secret[0]!)), "Ed25519", false, ["sign"]), digest)); out = k.algo === 27 ? [s] : [mpi(s.subarray(0, 32)), mpi(s.subarray(32))]; } else return fail("pgp_key_kind", String(k.algo));
  return join([head, be(un.length, 2), un, digest.subarray(0, 2), ...out]) as B;
}
const fromHex = (s: string): B => Uint8Array.from(s.match(/../g) ?? [], (x) => parseInt(x, 16)), okp = (kind: "70" | "6e", d: Uint8Array): B => join([fromHex(`302e020100300506032b65${kind}04220420`), pad(d, 32)]) as B;
const ecJwk = (k: PubKey, d: string): JsonWebKey => { const p = k.part[0]!, n = k.curve!.size, fix = (b: Uint8Array): string => base64(b).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); return { kty: "EC", crv: k.curve!.name, x: fix(p.slice(1, 1 + n)), y: fix(p.slice(1 + n)), d: fix(pad(un64(d), n)) }; };
function rsaJwk(k: PubKey, s: string[]): JsonWebKey { const [d, p, q] = s.map((x) => big(un64(x))) as [bigint, bigint, bigint], inv = (a: bigint, m: bigint): bigint => power(a % m, m - 2n, m), w = (n: bigint): string => url64(unbig(n, Math.ceil(n.toString(16).length / 2))); return { kty: "RSA", n: url64(k.part[0]!), e: url64(k.part[1]!), d: w(d), p: w(p), q: w(q), dp: w(d % (p - 1n)), dq: w(d % (q - 1n)), qi: w(inv(q, p)) }; }
const point = async (k: CryptoKey): Promise<B> => new Uint8Array(await web().exportKey("raw", k)), secretOf = async (k: CryptoKey): Promise<string> => base64(un64((await web().exportKey("jwk", k)).d!)), P256 = fromHex("2a8648ce3d030107");
/** A new key for one person: one part signs, the other opens. */
export async function makeOwn(name: string, address: string, now: number): Promise<Own> {
  const a = await web().generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]), b = await web().generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]), head = (algo: number): B => join([u8(4), time(now), u8(algo, P256.length), P256]) as B;
  const k1 = await pubKey(join([head(19), mpi(await point(a.publicKey))])), k2 = await pubKey(join([head(18), mpi(await point(b.publicKey)), u8(3, 1, 8, 9)])), s1 = [await secretOf(a.privateKey)], uid = utf8(`${name.replace(/[<>\x00-\x1f]/g, " ").replace(/\s+/g, " ").trim()} <${address}>`.trim());
  const says = [sub(27, u8(3)), sub(11, u8(9, 8, 7)), sub(21, u8(10, 9, 8)), sub(22, u8(0)), sub(25, u8(1)), sub(30, u8(1))], own = await sigOver(k1, s1, 0x13, join([keyData(k1), nameData(uid)]), now, says), tie = await sigOver(k1, s1, 0x18, join([keyData(k1), keyData(k2)]), now, [sub(27, u8(12))]);
  return { cert: base64(join([packet(6, k1.body), packet(13, uid), packet(2, own), packet(14, k2.body), packet(2, tie)])), parts: [{ fp: k1.fp, secret: s1 }, { fp: k2.fp, secret: [await secretOf(b.privateKey)] }] };
}
/** Another address of the same person, so that emails to it find the same key. */
export async function addName(o: Own, name: string, address: string, now: number): Promise<Own> { const c = await readCert(un64(o.cert), now); if (addressesOf(c).includes(address.toLowerCase())) return o; const k = c.main.key, s = part(o, k), uid = utf8(`${name.replace(/[<>\x00-\x1f]/g, " ").trim()} <${address}>`), sig = await sigOver(k, s, 0x13, join([keyData(k), nameData(uid)]), now, [sub(27, u8(3)), sub(11, u8(9, 8, 7)), sub(21, u8(10, 9, 8)), sub(22, u8(0)), sub(30, u8(1))]), l = packets(un64(o.cert)), at = l.findIndex((p) => p.tag === 14); l.splice(at < 0 ? l.length : at, 0, { tag: 13, body: uid }, { tag: 2, body: sig }); return { ...o, cert: base64(join(l.map((p) => packet(p.tag, p.body)))) }; }
const part = (o: Own, k: PubKey): string[] => o.parts.find((p) => p.fp === k.fp)?.secret ?? fail("pgp_no_secret");
/** Says to everybody that this key is not to be used any more. */
export async function endOwn(o: Own, now: number): Promise<string> { const c = await readCert(un64(o.cert), now), k = c.main.key, sig = await sigOver(k, part(o, k), 0x20, keyData(k), now, [sub(29, join([u8(1), utf8("Replaced")]))]), l = packets(un64(o.cert)); return base64(join([packet(6, l[0]!.body), packet(2, sig), ...l.slice(1).map((p) => packet(p.tag, p.body))])); }

// ---- taking one's key along, and bringing one
async function s2k(b: Read, pass: string): Promise<(n: number) => Promise<B>> { const kind = b.n(1), hash = b.n(1), h = hash === 2 ? "SHA-1" : HASH[hash] ?? fail("pgp_key_kind"), salt = kind ? b.take(8) : u8(), c = kind === 3 ? b.n(1) : 0; if (kind !== 0 && kind !== 1 && kind !== 3) fail("pgp_key_kind", "s2k"); const word = join([salt, utf8(pass)]), many = Math.max(kind === 3 ? (16 + (c & 15)) * 2 ** ((c >> 4) + 6) : 0, word.length), all = new Uint8Array(many); for (let i = 0; i < many; i += word.length) all.set(word.subarray(0, Math.min(word.length, many - i)), i); return async (n) => { const out: B[] = []; for (let z = 0; out.reduce((x, y) => x + y.length, 0) < n; z++) out.push(await sha(h, z ? join([new Uint8Array(z), all]) : all)); return join(out).slice(0, n); }; }
/** The whole key as a file for another program, locked with the words the person chose. */
export async function exportOwn(o: Own, pass: string, now: number): Promise<string> {
  const out: Uint8Array[] = []; for (const p of packets(un64(o.cert))) { if (p.tag !== 6 && p.tag !== 14) { out.push(packet(p.tag, p.body)); continue; } const k = await pubKey(p.body), nums = join(part(o, k).map((x) => mpi(un64(x)))), salt = rnd(8), iv = rnd(16), how = join([u8(3, 8), salt, u8(0xe0)]), key = await (await s2k(new Read(how), pass))(32), clear = join([nums, await sha("SHA-1", nums)]); out.push(packet(p.tag === 6 ? 5 : 7, join([k.body, u8(254, 9), how, iv, cfb(key, clear, false, iv)]))); }
  void now; return armor("PRIVATE KEY BLOCK", join(out));
}
/** A key from another program. */
export async function importOwn(x: Uint8Array | string, pass: string, now: number): Promise<Own> {
  const l = packets(unarmor(x)), end = l.findIndex((p, i) => i > 0 && (p.tag === 5 || p.tag === 6)), mine = end < 0 ? l : l.slice(0, end), parts: OwnPart[] = [], pub: Uint8Array[] = []; if (mine[0]?.tag !== 5) fail("pgp_not_private");
  for (const p of mine) { if (p.tag !== 5 && p.tag !== 7) { pub.push(packet(p.tag, p.body)); continue; } const k = await pubKey(p.body), r = new Read(p.body); r.take(k.body.length); pub.push(packet(p.tag === 5 ? 6 : 14, k.body)); const use = r.n(1); let nums: Uint8Array;
    if (!use) nums = r.rest(); else { if (use !== 254 && use !== 255) fail("pgp_key_kind", "lock"); const cipher = r.n(1), n = KEY[cipher] ?? fail("pgp_key_kind", "cipher"); if (r.rest()[0] === 101) continue; const make = await s2k(r, pass), iv = r.take(16), clear = cfb(await make(n), r.rest(), true, iv); if (use === 254) { nums = clear.subarray(0, -20); if (!same(await sha("SHA-1", nums), clear.subarray(-20))) fail("pgp_pass_wrong"); } else { nums = clear.subarray(0, -2); if (nums.reduce((a, b) => a + b, 0) % 65536 !== num(clear, clear.length - 2, 2)) fail("pgp_pass_wrong"); } }
    const q = new Read(nums), secret: string[] = []; if (k.algo === 25 || k.algo === 27) secret.push(base64(q.take(32))); else for (let i = 0; i < (k.algo <= 3 ? 4 : 1); i++) secret.push(base64(q.mpi())); parts.push({ fp: k.fp, secret }); }
  if (!parts.length) fail("pgp_no_secret"); const own = { cert: base64(join(pub)), parts }, c = await readCert(un64(own.cert), now); part(own, c.main.key); return own;
}

// ---- locking
const agreed = async (k: PubKey, shared: Uint8Array): Promise<CryptoKey> => { const oid = fromHex(k.curve!.oid), h = HASH[k.kdf!.hash]!, dig = await sha(h, join([u8(0, 0, 0, 1), shared, u8(oid.length), oid, u8(18, 3, 1, k.kdf!.hash, k.kdf!.cipher), utf8("Anonymous Sender    "), fromHex(k.fp)])); return web().importKey("raw", dig.slice(0, KEY[k.kdf!.cipher]!), "AES-KW", false, ["wrapKey", "unwrapKey"]); };
const wrap = async (kek: CryptoKey, b: Uint8Array): Promise<B> => new Uint8Array(await web().wrapKey("raw", await web().importKey("raw", b as B, { name: "HMAC", hash: "SHA-256" }, true, ["sign"]), kek, "AES-KW")), unwrap = async (kek: CryptoKey, b: Uint8Array): Promise<B> => new Uint8Array(await web().exportKey("raw", await web().unwrapKey("raw", b as B, kek, "AES-KW", { name: "HMAC", hash: "SHA-256" }, true, ["sign"])));
const newKek = async (ours: Uint8Array, theirs: Uint8Array, shared: Uint8Array): Promise<CryptoKey> => { const k = await web().importKey("raw", join([ours, theirs, shared]) as B, "HKDF", false, ["deriveBits"]); return web().importKey("raw", await web().deriveBits({ name: "HKDF", hash: "SHA-256", salt: u8(), info: utf8("OpenPGP X25519") as B }, k, 128), "AES-KW", false, ["wrapKey", "unwrapKey"]); };
const sum = (b: Uint8Array): B => be(b.reduce((a, x) => a + x, 0) % 65536, 2);
async function pairOn(c: Curve): Promise<{ pub: B; bits: (theirs: Uint8Array) => Promise<B> }> { const alg = c.name === "X25519" ? "X25519" : { name: "ECDH", namedCurve: c.name }, p = await web().generateKey(alg as EcKeyGenParams, true, ["deriveBits"]) as CryptoKeyPair; return { pub: await point(p.publicKey), bits: async (t) => new Uint8Array(await web().deriveBits({ name: c.name === "X25519" ? "X25519" : "ECDH", public: await web().importKey("raw", t as B, alg as EcKeyImportParams, false, []) }, p.privateKey, c.size * 8)) }; }
async function lockKey(k: PubKey, cipher: number, session: B, hide = false): Promise<B> {
  const head = join([u8(3), hide ? new Uint8Array(8) : fromHex(k.id), u8(k.algo)]);
  if (k.algo <= 2) { const n = k.part[0]!.length, m = join([u8(cipher), session, sum(session)]), fill = rnd(n - 3 - m.length); for (let i = 0; i < fill.length; i++) while (!fill[i]) fill[i] = rnd(1)[0]!; return packet(1, join([head, mpi(unbig(power(big(join([u8(0, 2), fill, u8(0), m])), big(k.part[1]!), big(k.part[0]!)), n))])); }
  const e = await pairOn(k.curve!), theirs = k.algo === 18 && k.curve!.name === "X25519" ? k.part[0]!.slice(1) : k.part[0]!, shared = await e.bits(theirs); if (k.algo === 25) { const w = await wrap(await newKek(e.pub, theirs, shared), session); return packet(1, join([head, e.pub, u8(w.length + 1, cipher), w])); }
  const m = join([u8(cipher), session, sum(session)]), room = 40 - m.length, w = await wrap(await agreed(k, shared), join([m, new Uint8Array(room).fill(room)])); return packet(1, join([head, mpi(k.curve!.name === "X25519" ? join([u8(0x40), e.pub]) : e.pub), u8(w.length), w]));
}
const literal = (b: Uint8Array): B => packet(11, join([utf8("b"), u8(0), be(0, 4), b]));
/** Locks the bytes for these people, signed by the writer. Everybody named can open it, nobody else. That somebody hidden is among them can be counted, but not who. */
export async function lockFor(data: Uint8Array, to: Cert[], by: Own | null, now: number, hidden: Cert[] = []): Promise<B> {
  const all = [...to, ...hidden], keys = all.map((c) => sealWith(c, now) ?? fail("pgp_key_over", addressesOf(c)[0] ?? "")), cipher = all.every((c) => c.main.can.includes(9)) ? 9 : 7, session = rnd(KEY[cipher]!); let inner: Uint8Array = literal(data);
  if (by) { const c = await readCert(un64(by.cert), now), s = signer(c, by, now); inner = join([packet(4, join([u8(3, 0, 8, s.algo), fromHex(s.id), u8(1)])), inner, packet(2, await sigOver(s, part(by, s), 0, data, now, []))]); }
  const front = rnd(16), clear = join([front, front.subarray(14), inner, u8(0xd3, 0x14)]), body = cfb(session, join([clear, await sha("SHA-1", clear)]), false); return join([...await Promise.all(keys.map((k, i) => lockKey(k.key, cipher, session, i >= to.length))), packet(18, join([u8(1), body]))]) as B;
}
const signer = (c: Cert, o: Own, now: number): PubKey => ([...c.subs.filter((s) => s.signs && alive(s, now)), ...(c.main.signs ? [c.main] : [])].map((s) => s.key).find((k) => o.parts.some((p) => p.fp === k.fp) && k.algo !== 17)) ?? fail("pgp_no_secret");

// ---- opening
export interface Opened { data: B; /** What stands under it: nobody signed; a signature by a key we don't have; one that is right, by this key; one that doesn't fit. */ signed: { state: "none" | "unknown" | "good" | "bad"; id: string; fp: string; at: number } }
async function openKey(k: PubKey, secret: string[], r: Read): Promise<{ cipher: number; session: B }> {
  let m: Uint8Array; if (k.algo <= 2) { const c = big(r.mpi()), n = k.part[0]!.length, [d, p, q] = secret.map((x) => big(un64(x))) as [bigint, bigint, bigint], qi = power(q % p, p - 2n, p), a = power(c, d % (p - 1n), p), b = power(c, d % (q - 1n), q), h = (((a - b) % p + p) * qi) % p, x = unbig(b + h * q, n), z = x.indexOf(0, 2); if (x[0] !== 0 || x[1] !== 2 || z < 10) return fail("pgp_not_for_you"); m = x.subarray(z + 1); }
  else if (k.algo === 25) { const e = r.take(32), l = r.n(1), cipher = r.n(1), w = r.take(l - 1); return { cipher, session: await unwrap(await newKek(e, k.part[0]!, await bitsOf(k, secret[0]!, e)), w) }; }
  else { const e = r.mpi(), w = r.take(r.n(1)), x = await unwrap(await agreed(k, await bitsOf(k, secret[0]!, k.curve!.name === "X25519" ? e.slice(1) : e)), w), over = x.at(-1)!; if (over > x.length || !x.subarray(-over).every((y) => y === over)) return fail("pgp_not_for_you"); m = x.subarray(0, -over); }
  const session = m.slice(1, -2); if (KEY[m[0]!] !== session.length || !same(sum(session), m.subarray(-2))) return fail("pgp_not_for_you"); return { cipher: m[0]!, session };
}
async function bitsOf(k: PubKey, d: string, theirs: Uint8Array): Promise<B> { if (k.curve!.name === "X25519") { const raw = pad(un64(d), 32); return new Uint8Array(await web().deriveBits({ name: "X25519", public: await web().importKey("raw", theirs as B, "X25519", false, []) }, await web().importKey("pkcs8", okp("6e", k.algo === 18 ? raw.reverse() : raw), "X25519", false, ["deriveBits"]), 256)); } const alg = { name: "ECDH", namedCurve: k.curve!.name }; return new Uint8Array(await web().deriveBits({ name: "ECDH", public: await web().importKey("raw", theirs as B, alg, false, []) }, await web().importKey("jwk", ecJwk(k, d), alg, false, ["deriveBits"]), k.curve!.size * 8)); }
export const MOST_OPEN = 100_000_000;
async function unpack(b: Uint8Array, how: string): Promise<B> { const r = new Blob([b as B]).stream().pipeThrough(new DecompressionStream(how as CompressionFormat)).getReader(), out: Uint8Array[] = []; let n = 0; try { for (;;) { const x = await r.read(); if (x.done) break; n += x.value.length; if (n > MOST_OPEN) fail("pgp_large"); out.push(x.value as Uint8Array); } } catch (e) { if (e instanceof MailError) throw e; fail("pgp_broken"); } return join(out) as B; }
/** The way newer programs lock: in pieces, each with its own seal, and one more that counts them. */
function inPieces(key: Uint8Array, b: Uint8Array): Uint8Array {
  if (b[2] !== 2 || (KEY[b[1]!] ?? 0) !== key.length || b[3]! > 22) return fail("pgp_new_kind"); const o = new Ocb(key), size = 2 ** (b[3]! + 6), iv = b.subarray(4, 19), all = b.subarray(19), last = all.subarray(-16), body = all.subarray(0, -16), head = join([u8(0xd4), b.subarray(0, 4)]), nonce = (i: number): B => { const n = iv.slice() as B, k = be(i, 8); for (let j = 0; j < 8; j++) n[7 + j]! ^= k[j]!; return n; }, out: Uint8Array[] = []; let i = 0, n = 0;
  for (let at = 0; at < body.length; at += size + 16, i++) { const p = o.open(nonce(i), body.subarray(at, at + size + 16), join([head, be(i, 8)])) ?? fail("pgp_changed"); out.push(p); n += p.length; } if (!o.open(nonce(i), last, join([head, be(i, 8), be(n, 8)]))) return fail("pgp_changed"); return join(out);
}
/** Which keys a locked email is for. An id of only zeros hides whom it is for. */
export const lockedFor = (x: Uint8Array | string): string[] => packets(unarmor(x)).filter((p) => p.tag === 1).map((p) => hex(p.body.subarray(1, 9)));
/** Opens an email with one of the person's keys and looks who signed it. What was changed on the way doesn't open at all. */
export async function openWith(x: Uint8Array | string, own: Own[], from: Cert[], now: number): Promise<Opened> {
  const l = packets(unarmor(x)), box = l.find((p) => p.tag === 18 || p.tag === 20) ?? fail(l.some((p) => p.tag === 9) ? "pgp_unsafe" : "pgp_none"); let got: { cipher: number; session: B } | null = null;
  const mine: { k: PubKey; s: string[] }[] = []; for (const o of own) { const c = await readCert(un64(o.cert), now); for (const s of [...c.subs, c.main]) { const p = o.parts.find((y) => y.fp === s.key.fp); if (p && canSeal(s.key)) mine.push({ k: s.key, s: p.secret }); } }
  for (const p of l.filter((y) => y.tag === 1 && y.body[0] === 3)) { const id = hex(p.body.subarray(1, 9)), algo = p.body[9]; for (const m of mine.filter((y) => (y.k.id === id || /^0+$/.test(id)) && y.k.algo === algo)) { try { got = await openKey(m.k, m.s, new Read(p.body.subarray(10))); break; } catch { /* the next one may fit */ } } if (got) break; }
  if (!got) return fail("pgp_not_for_you"); let inner: Uint8Array; if (box.body[0] !== 1) return fail("pgp_new_kind"); if (box.tag === 20) inner = inPieces(got.session, box.body); else { const clear = cfb(got.session, box.body.subarray(1), true), body = clear.subarray(0, -20); if (clear.length < 40 || body.at(-2) !== 0xd3 || body.at(-1) !== 0x14 || !same(await sha("SHA-1", body), clear.subarray(-20))) return fail("pgp_changed"); inner = body.subarray(18, -2); }
  let ps = packets(inner); for (let deep = 0; ps[0]?.tag === 8; deep++) { if (deep > 3) fail("pgp_broken"); const c = ps[0].body, how = c[0]; ps = packets(how === 0 ? c.subarray(1) : how === 1 ? await unpack(c.subarray(1), "deflate-raw") : how === 2 ? await unpack(c.subarray(1), "deflate") : fail("pgp_packed")); }
  const lit = ps.find((p) => p.tag === 11) ?? fail("pgp_broken"), data = lit.body.slice(2 + (lit.body[1] ?? 0) + 4), sigs = ps.filter((p) => p.tag === 2).map((p) => readSig(p.body)).filter((s): s is Sig => !!s && (s.type === 0 || s.type === 1)); return { data, signed: await whoSigned(data, sigs, from, now) };
}
async function whoSigned(data: Uint8Array, sigs: Sig[], from: Cert[], now: number): Promise<Opened["signed"]> {
  let out: Opened["signed"] = { state: "none", id: "", fp: "", at: 0 }; for (const s of sigs) { const c = from.find((y) => !y.gone && [y.main, ...y.subs].some((k) => k.key.id === s.by)), k = c && [c.main, ...c.subs].find((y) => y.key.id === s.by && y.signs && !y.gone && (!y.until || y.until > s.at)); if (!c || !k) { if (out.state === "none") out = { state: "unknown", id: s.by, fp: "", at: s.at }; continue; } const text = s.type === 1 ? utf8(new TextDecoder().decode(data).replace(/\r?\n/g, "\r\n")) : data; if (await holds(k.key, s, text) && s.at <= now + 86_400_000) return { state: "good", id: c.id, fp: c.fp, at: s.at }; out = { state: "bad", id: c.id, fp: c.fp, at: s.at }; } return out;
}
/** A signature that travels beside the text (multipart/signed). */
export const checkBeside = (data: Uint8Array, sig: Uint8Array | string, from: Cert[], now: number): Promise<Opened["signed"]> => whoSigned(data, packets(unarmor(sig)).filter((p) => p.tag === 2).map((p) => readSig(p.body)).filter((s): s is Sig => !!s && (s.type === 0 || s.type === 1)), from, now);
export const certOf = (o: Own): B => un64(o.cert);
export { fromLatin };
