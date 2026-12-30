/** LynkVote's security core (VOTE UPDATE, master blueprint 68.7; section 4 step E1): the TypeScript port of core/vote_crypto.py,
 *  checked against contract/vectors/vote.v1.json. It runs on the voter's own device, in a browser and offline, so it carries its
 *  own SHA-256 and HMAC (checked against Node's in ts/test/vote.test.ts). Exponential ElGamal in the subgroup of order q of the
 *  RFC 7919 group ffdhe2048; trustees' key parts with commitments and proofs; every locked choice proved allowed; totals opened
 *  by a threshold of trustees with proofs; a shuffle with a cut-and-choose proof; tracking codes that chain the public list. */
import { VOTE } from "./vote.generated.js";

export type Ct = [bigint, bigint];
export const VC_P = BigInt("0x" + VOTE.group.p_hex);
export const VC_Q = (VC_P - 1n) / 2n;
export const VC_G = BigInt(VOTE.group.g);

// ---- SHA-256 and HMAC (FIPS 180-4, RFC 2104) -------------------------------------------------------------------------------------
import { sha256, shaHex, shaUtf8 } from "./sha256.js";
export const vcHex = shaHex;
const utf8 = shaUtf8;
export function hmacSha256(key: Uint8Array, msg: Uint8Array): Uint8Array {
  let k = key.length > 64 ? sha256(key) : key; const kk = new Uint8Array(64); kk.set(k); k = kk;
  const ip = new Uint8Array(64 + msg.length), op = new Uint8Array(96);
  for (let i = 0; i < 64; i++) { ip[i] = k[i]! ^ 0x36; op[i] = k[i]! ^ 0x5c; }
  ip.set(msg, 64); op.set(sha256(ip), 64);
  return sha256(op);
}
const vcBig = (b: Uint8Array): bigint => (b.length ? BigInt("0x" + vcHex(b)) : 0n);

// ---- numbers ---------------------------------------------------------------------------------------------------------------
export function modPow(b: bigint, e: bigint, m: bigint): bigint {
  let r = 1n; b %= m; if (b < 0n) b += m;
  while (e > 0n) { if (e & 1n) r = (r * b) % m; e >>= 1n; if (e) b = (b * b) % m; }
  return r;
}
export function vcInv(x: bigint): bigint {
  let [a, b, x0, x1] = [((x % VC_P) + VC_P) % VC_P, VC_P, 1n, 0n];
  while (b) { const q = a / b; [a, b] = [b, a - q * b]; [x0, x1] = [x1, x0 - q * x1]; }
  return ((x0 % VC_P) + VC_P) % VC_P;
}
const vcMd = (x: bigint, m: bigint): bigint => ((x % m) + m) % m;

export type Rng = () => bigint;
export function seededRng(seed: string): Rng {
  let n = 0;
  return () => { n++; const d = new Uint8Array(64); d.set(hmacSha256(utf8(seed), utf8(`${n}:a`))); d.set(hmacSha256(utf8(seed), utf8(`${n}:b`)), 32); return vcBig(d) % (VC_Q - 1n) + 1n; };
}
export function realRng(): Rng {
  return () => { const d = new Uint8Array(64); globalThis.crypto.getRandomValues(d); return vcBig(d) % (VC_Q - 1n) + 1n; };
}
type Item = bigint | number | string;
const enc = (x: Item): string => (typeof x === "string" ? x : x.toString(16));
export const challenge = (...items: Item[]): bigint => vcBig(sha256(utf8(items.map(enc).join("|")))) % VC_Q;

// ---- the trustees' key ------------------------------------------------------------------------------------------------------
export interface PublicPart { index: number; commits: bigint[]; proof: { t: bigint; z: bigint } }
export interface Part { index: number; coeffs: bigint[]; public: PublicPart }
export function trusteePart(index: number, threshold: number, rng: Rng, voteId: string): Part {
  const coeffs = Array.from({ length: threshold }, () => rng()), commits = coeffs.map((a) => modPow(VC_G, a, VC_P));
  const w = rng(), t = modPow(VC_G, w, VC_P), c = challenge("key", voteId, index, commits[0]!, t);
  return { index, coeffs, public: { index, commits, proof: { t, z: vcMd(w + c * coeffs[0]!, VC_Q) } } };
}
export function checkPart(pub: PublicPart, voteId: string): boolean {
  const c = challenge("key", voteId, pub.index, pub.commits[0]!, pub.proof.t);
  return modPow(VC_G, pub.proof.z, VC_P) === (pub.proof.t * modPow(pub.commits[0]!, c, VC_P)) % VC_P;
}
export const shareFor = (part: Part, j: number): bigint => vcMd(part.coeffs.reduce((s, a, k) => s + a * modPow(BigInt(j), BigInt(k), VC_Q), 0n), VC_Q);
export function checkShare(pub: PublicPart, j: number, s: bigint): boolean {
  let rhs = 1n; pub.commits.forEach((ck, k) => { rhs = (rhs * modPow(ck, modPow(BigInt(j), BigInt(k), VC_Q), VC_P)) % VC_P; });
  return modPow(VC_G, s, VC_P) === rhs;
}
export const jointKey = (pubs: readonly PublicPart[]): bigint => pubs.reduce((h, p) => (h * p.commits[0]!) % VC_P, 1n);
export function publicShare(pubs: readonly PublicPart[], j: number): bigint {
  let y = 1n; for (const p of pubs) p.commits.forEach((ck, k) => { y = (y * modPow(ck, modPow(BigInt(j), BigInt(k), VC_Q), VC_P)) % VC_P; });
  return y;
}

// ---- locking a choice --------------------------------------------------------------------------------------------------------
export const encrypt = (h: bigint, m: number, r: bigint): Ct => [modPow(VC_G, r, VC_P), (modPow(VC_G, BigInt(m), VC_P) * modPow(h, r, VC_P)) % VC_P];
export function proveIn(h: bigint, ct: Ct, m: number, r: bigint, allowed: readonly number[], rng: Rng, ctx: string): [bigint, bigint][] {
  const [A, B] = ct, parts = new Map<number, [bigint, bigint]>(), sim = new Map<number, [bigint, bigint]>();
  for (const v of allowed) {
    if (v === m) continue;
    const cv = rng(), zv = rng(), Bv = (B * vcInv(modPow(VC_G, BigInt(v), VC_P))) % VC_P;
    parts.set(v, [(modPow(VC_G, zv, VC_P) * vcInv(modPow(A, cv, VC_P))) % VC_P, (modPow(h, zv, VC_P) * vcInv(modPow(Bv, cv, VC_P))) % VC_P]);
    sim.set(v, [cv, zv]);
  }
  const w = rng(); parts.set(m, [modPow(VC_G, w, VC_P), modPow(h, w, VC_P)]);
  const c = challenge("in", ctx, A, B, ...allowed.flatMap((v) => parts.get(v)!));
  let simSum = 0n; for (const [cv] of sim.values()) simSum += cv;
  const cm = vcMd(c - simSum, VC_Q);
  return allowed.map((v): [bigint, bigint] => (v === m ? [cm, vcMd(w + cm * r, VC_Q)] : sim.get(v)!));
}
export function checkIn(h: bigint, ct: Ct, allowed: readonly number[], proof: readonly [bigint, bigint][], ctx: string): boolean {
  const [A, B] = ct;
  if (proof.length !== allowed.length) return false;
  const xs: bigint[] = [];
  allowed.forEach((v, i) => { const [cv, zv] = proof[i]!, Bv = (B * vcInv(modPow(VC_G, BigInt(v), VC_P))) % VC_P;
    xs.push((modPow(VC_G, zv, VC_P) * vcInv(modPow(A, cv, VC_P))) % VC_P, (modPow(h, zv, VC_P) * vcInv(modPow(Bv, cv, VC_P))) % VC_P); });
  return challenge("in", ctx, A, B, ...xs) === vcMd(proof.reduce((s, [cv]) => s + cv, 0n), VC_Q);
}
export const multiply = (cts: readonly Ct[]): Ct => cts.reduce<Ct>((acc, [a, b]) => [(acc[0] * a) % VC_P, (acc[1] * b) % VC_P], [1n, 1n]);

export interface Contest { id: string; options: number; values: number[]; totals: number[]; /** how many blocks of words go with it (a written name, a comment) */ text?: number }
export interface LockedContest { contest: string; cts: Ct[]; proofs: [bigint, bigint][][]; total_proof: [bigint, bigint][]; text?: Ct[]; text_proofs?: [bigint, bigint][]; _r?: bigint[]; _t?: bigint[] }
export type VcTexts = Readonly<Record<string, readonly Uint8Array[]>>;

// ---- locking words -------------------------------------------------------------------------------------------------------------
const VC_BLOCK = VOTE.written.block_bytes;
/** Up to one block of bytes as one number of the group. Every block has the same size, so a locked one never tells whether anything was
 *  written. A number that is no square is swapped for its opposite, which is one. */
export function textNumber(data: Uint8Array): bigint {
  if (data.length > VC_BLOCK) throw new Error("too long for one block");
  const raw = new Uint8Array(VC_BLOCK + 1); raw[0] = data.length; raw.set(data, 1); const m = vcBig(raw) + 1n;
  return modPow(m, VC_Q, VC_P) === 1n ? m : VC_P - m;
}
/** The bytes of an opened block, or null where it holds no words this service could have locked. */
export function textBytes(x: bigint): Uint8Array | null {
  const m = (x <= VC_Q ? x : VC_P - x) - 1n; if (m < 0n || m >> BigInt(8 * (VC_BLOCK + 1))) return null;
  const hex = m.toString(16).padStart(2 * (VC_BLOCK + 1), "0"), raw = Uint8Array.from({ length: VC_BLOCK + 1 }, (_, i) => parseInt(hex.slice(2 * i, 2 * i + 2), 16)), n = raw[0]!;
  return n <= VC_BLOCK && !raw.slice(1 + n).some((b) => b) ? raw.slice(1, 1 + n) : null;
}
export const lockText = (h: bigint, data: Uint8Array, r: bigint): Ct => [modPow(VC_G, r, VC_P), (textNumber(data) * modPow(h, r, VC_P)) % VC_P];
function checkTexts(con: Contest, ctx: string, c: LockedContest): boolean {
  const many = con.text ?? 0, locked = c.text ?? [], proofs = c.text_proofs ?? []; if (locked.length !== many || proofs.length !== many || locked.some((ct) => ct.length !== 2)) return false;
  if (!locked.every((ct) => ct.every((x) => x > 0n && x < VC_P && modPow(x, VC_Q, VC_P) === 1n))) return false;
  const every = [...c.cts, ...locked].flat();
  return locked.every((ct, i) => { const [k, z] = proofs[i]!; return challenge("text", `${ctx}:${i}`, (modPow(VC_G, z, VC_P) * vcInv(modPow(ct[0], k, VC_P))) % VC_P, ...every) === k; });
}
export function lockBallot(h: bigint, voteId: string, contests: readonly Contest[], choices: readonly number[][], rng: Rng, texts: VcTexts = {}): LockedContest[] {
  return contests.map((con, ci) => {
    const vals = choices[ci]!;
    if (vals.length !== con.options || vals.some((v) => !con.values.includes(v)) || !con.totals.includes(vals.reduce((a, b) => a + b, 0))) throw new Error("a choice outside the contest's rules");
    const rs = vals.map(() => rng()), cts = vals.map((v, i) => encrypt(h, v, rs[i]!)), ctx = `${voteId}:${con.id}`;
    const proofs = cts.map((ct, i) => proveIn(h, ct, vals[i]!, rs[i]!, con.values, rng, `${ctx}:${i}`));
    const total_proof = proveIn(h, multiply(cts), vals.reduce((a, b) => a + b, 0), vcMd(rs.reduce((a, b) => a + b, 0n), VC_Q), con.totals, rng, `${ctx}:total`);
    const out: LockedContest = { contest: con.id, cts, proofs, total_proof, _r: rs }; if (!con.text) return out;
    const blocks = [...(texts[con.id] ?? [])]; if (blocks.length > con.text) throw new Error("more words than the contest has room for"); while (blocks.length < con.text) blocks.push(new Uint8Array(0));
    const ts = blocks.map(() => rng()), text = blocks.map((b, i) => lockText(h, b, ts[i]!)), every = [...cts, ...text].flat();
    const text_proofs = ts.map((r, i): [bigint, bigint] => { const w = rng(), c = challenge("text", `${ctx}:${i}`, modPow(VC_G, w, VC_P), ...every); return [c, vcMd(w + c * r, VC_Q)]; });      // this device made the lock itself: nobody can copy another voter's words to read them later
    return { ...out, text, text_proofs, _t: ts };
  });
}
/** What leaves the device: a copy without the random numbers (nothing done to it changes the device's own ballot). */
export const publicBallot = (b: readonly LockedContest[]): LockedContest[] =>
  b.map(({ contest, cts, proofs, total_proof, text, text_proofs }) => ({ contest, cts: cts.map(([a, x]): Ct => [a, x]), proofs: proofs.map((p) => p.map(([c, z]): [bigint, bigint] => [c, z])), total_proof: total_proof.map(([c, z]): [bigint, bigint] => [c, z]),
    ...(text ? { text: text.map(([a, x]): Ct => [a, x]), text_proofs: (text_proofs ?? []).map(([c, z]): [bigint, bigint] => [c, z]) } : {}) }));
export function checkBallot(h: bigint, voteId: string, contests: readonly Contest[], ballot: readonly LockedContest[]): boolean {
  if (ballot.length !== contests.length) return false;
  return contests.every((con, i) => {
    const c = ballot[i]!, ctx = `${voteId}:${con.id}`;
    if (c.contest !== con.id || c.cts.length !== con.options || c.proofs.length !== con.options || c.cts.some((ct) => ct.length !== 2)) return false;   // one proof for every option: a missing one would hide a value outside the rules
    if (!c.cts.every((ct) => ct.every((x) => x > 0n && x < VC_P && modPow(x, VC_Q, VC_P) === 1n))) return false;
    if (!c.cts.every((ct, k) => checkIn(h, ct, con.values, c.proofs[k]!, `${ctx}:${k}`))) return false;
    return checkIn(h, multiply(c.cts), con.totals, c.total_proof, `${ctx}:total`) && checkTexts(con, ctx, c);
  });
}

// ---- the voter checks the device, and the receipt -------------------------------------------------------------------------------
export const challengeDevice = (h: bigint, ballot: readonly LockedContest[], choices: readonly number[][], texts: VcTexts = {}): boolean =>
  ballot.every((c) => (c._t ?? []).every((r, i) => { const e = lockText(h, texts[c.contest]?.[i] ?? new Uint8Array(0), r), ct = c.text![i]!; return e[0] === ct[0] && e[1] === ct[1]; })) &&
  ballot.every((c, i) => choices[i]!.every((v, k) => { const e = encrypt(h, v, c._r![k]!), ct = c.cts[k]!; return e[0] === ct[0] && e[1] === ct[1]; }));
export function trackingCode(previous: string, voteId: string, ballot: readonly LockedContest[]): string {
  const body = publicBallot(ballot).flatMap((c) => [...c.cts, ...(c.text ?? [])].flatMap((ct) => ct.map((x) => x.toString(16)))).join("|");
  return vcHex(sha256(utf8(`${previous}|${voteId}|${body}`)));
}
export const publicList = (entries: readonly { code: string }[]): { codes: string[]; head: string } =>
  ({ codes: entries.map((e) => e.code).sort(), head: entries.length ? entries[entries.length - 1]!.code : vcHex(sha256(utf8("empty"))) });

// ---- opening the total ---------------------------------------------------------------------------------------------------------
export interface Partial { index: number; d: bigint; proof: { a: bigint; b: bigint; z: bigint } }
export function partialOpen(j: number, xj: bigint, ct: Ct, rng: Rng, ctx: string): Partial {
  const A = ct[0], d = modPow(A, xj, VC_P), w = rng(), a = modPow(VC_G, w, VC_P), b = modPow(A, w, VC_P), c = challenge("open", ctx, j, A, d, a, b);
  return { index: j, d, proof: { a, b, z: vcMd(w + c * xj, VC_Q) } };
}
export function checkPartial(pubs: readonly PublicPart[], part: Partial, ct: Ct, ctx: string): boolean {
  if (![part.d, part.proof.a, part.proof.b].every((x) => x > 0n && x < VC_P && modPow(x, VC_Q, VC_P) === 1n)) return false;   // outside the group a false part could pass one time in two
  const A = ct[0], y = publicShare(pubs, part.index), c = challenge("open", ctx, part.index, A, part.d, part.proof.a, part.proof.b);
  return modPow(VC_G, part.proof.z, VC_P) === (part.proof.a * modPow(y, c, VC_P)) % VC_P && modPow(A, part.proof.z, VC_P) === (part.proof.b * modPow(part.d, c, VC_P)) % VC_P;
}
export function lagrangeAtZero(j: number, indices: readonly number[]): bigint {
  let num = 1n, den = 1n;
  for (const k of indices) if (k !== j) { num = vcMd(num * BigInt(-k), VC_Q); den = vcMd(den * BigInt(j - k), VC_Q); }
  return vcMd(num * modPow(den, VC_Q - 2n, VC_Q), VC_Q);
}
/** What a threshold of parts opens: g to the power of the locked number. */
export function combineValue(ct: Ct, parts: readonly Partial[]): bigint {
  const idx = parts.map((p) => p.index);
  let D = 1n; for (const p of parts) D = (D * modPow(p.d, lagrangeAtZero(p.index, idx), VC_P)) % VC_P;
  return (ct[1] * vcInv(D)) % VC_P;
}
export function combine(ct: Ct, parts: readonly Partial[], limit: number): number {
  const gm = combineValue(ct, parts);
  let acc = 1n;
  for (let m = 0; m <= limit; m++) { if (acc === gm) return m; acc = (acc * VC_G) % VC_P; }
  throw new Error("the opened value is out of range");
}

// ---- shuffling before ballots are read one by one ------------------------------------------------------------------------------
const reenc = (h: bigint, ct: Ct, s: bigint): Ct => [(ct[0] * modPow(VC_G, s, VC_P)) % VC_P, (ct[1] * modPow(h, s, VC_P)) % VC_P];
function perm(n: number, rng: Rng): number[] {
  const idx = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) { const j = Number(rng() % BigInt(i + 1)); [idx[i], idx[j]] = [idx[j]!, idx[i]!]; }
  return idx;
}
function apply(h: bigint, rows: readonly Ct[][], p: readonly number[], rand: readonly bigint[][]): Ct[][] {
  const out: Ct[][] = new Array(rows.length);
  rows.forEach((row, i) => { out[p[i]!] = row.map((ct, k) => reenc(h, ct, rand[i]![k]!)); });
  return out;
}
export interface ShuffleProofRound { shadow: Ct[][]; open: "in" | "out"; perm: number[]; rand: bigint[][] }
export interface Shuffled { rows: Ct[][]; proof: ShuffleProofRound[] }
const flat = (rows: readonly Ct[][]): bigint[] => rows.flatMap((row) => row.flatMap((ct) => ct));
export function shuffle(h: bigint, rows: readonly Ct[][], rng: Rng, ctx: string, rounds: number = VOTE.shuffle.rounds): Shuffled {
  const n = rows.length, width = n ? rows[0]!.length : 0;
  const p = perm(n, rng), rand = Array.from({ length: n }, () => Array.from({ length: width }, () => rng())), out = apply(h, rows, p, rand);
  const shadows: [number[], bigint[][], Ct[][]][] = [];
  for (let t = 0; t < rounds; t++) {
    const sp = perm(n, rng), sr = Array.from({ length: n }, () => Array.from({ length: width }, () => rng()));
    shadows.push([sp, sr, apply(h, rows, sp, sr)]);
  }
  const bits = challenge("shuffle", ctx, ...flat(out), ...shadows.flatMap(([, , sh]) => flat(sh)));
  const proof = shadows.map(([sp, sr, sh], t): ShuffleProofRound => {
    if (((bits >> BigInt(t)) & 1n) === 0n) return { shadow: sh, open: "in", perm: sp, rand: sr };
    const p2 = new Array<number>(n).fill(0), r2: bigint[][] = Array.from({ length: n }, () => new Array<bigint>(width).fill(0n));
    for (let i = 0; i < n; i++) { p2[sp[i]!] = p[i]!; r2[sp[i]!] = rand[i]!.map((a, k) => vcMd(a - sr[i]![k]!, VC_Q)); }
    return { shadow: sh, open: "out", perm: p2, rand: r2 };
  });
  return { rows: out, proof };
}
const sameRows = (a: readonly Ct[][], b: readonly Ct[][]): boolean => a.length === b.length && a.every((row, i) => row.length === b[i]!.length && row.every((ct, k) => ct[0] === b[i]![k]![0] && ct[1] === b[i]![k]![1]));
export function checkShuffle(h: bigint, rows: readonly Ct[][], s: Shuffled, ctx: string, least: number = VOTE.shuffle.rounds): boolean {   // least: the fewest rounds a proof may have; a proof with none proves nothing
  if (s.rows.length !== rows.length || s.proof.length < least || s.proof.length > 256 || s.rows.some((r, i) => r.length !== rows[i]!.length)) return false;
  const bits = challenge("shuffle", ctx, ...flat(s.rows), ...s.proof.flatMap((p) => flat(p.shadow)));
  return s.proof.every((p, t) => {
    const want = ((bits >> BigInt(t)) & 1n) === 0n ? "in" : "out";
    if (p.open !== want || [...p.perm].sort((a, b) => a - b).some((v, i) => v !== i)) return false;
    const [src, dst] = want === "in" ? [rows, p.shadow] : [p.shadow, s.rows];
    return sameRows(apply(h, src, p.perm, p.rand), dst);
  });
}
