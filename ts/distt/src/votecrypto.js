/** LynkVote's security core (VOTE UPDATE, master blueprint 68.7; section 4 step E1): the TypeScript port of core/vote_crypto.py,
 *  checked against contract/vectors/vote.v1.json. It runs on the voter's own device, in a browser and offline, so it carries its
 *  own SHA-256 and HMAC (checked against Node's in ts/test/vote.test.ts). Exponential ElGamal in the subgroup of order q of the
 *  RFC 7919 group ffdhe2048; trustees' key parts with commitments and proofs; every locked choice proved allowed; totals opened
 *  by a threshold of trustees with proofs; a shuffle with a cut-and-choose proof; tracking codes that chain the public list. */
import { VOTE } from "./vote.generated.js";
export const P = BigInt("0x" + VOTE.group.p_hex);
export const Q = (P - 1n) / 2n;
export const G = BigInt(VOTE.group.g);
// ---- SHA-256 and HMAC (FIPS 180-4, RFC 2104) -------------------------------------------------------------------------------------
import { sha256, shaHex, shaUtf8 } from "./sha256.js";
export const hex = shaHex;
const utf8 = shaUtf8;
export function hmacSha256(key, msg) {
    let k = key.length > 64 ? sha256(key) : key;
    const kk = new Uint8Array(64);
    kk.set(k);
    k = kk;
    const ip = new Uint8Array(64 + msg.length), op = new Uint8Array(96);
    for (let i = 0; i < 64; i++) {
        ip[i] = k[i] ^ 0x36;
        op[i] = k[i] ^ 0x5c;
    }
    ip.set(msg, 64);
    op.set(sha256(ip), 64);
    return sha256(op);
}
const big = (b) => (b.length ? BigInt("0x" + hex(b)) : 0n);
// ---- numbers ---------------------------------------------------------------------------------------------------------------
export function modPow(b, e, m) {
    let r = 1n;
    b %= m;
    if (b < 0n)
        b += m;
    while (e > 0n) {
        if (e & 1n)
            r = (r * b) % m;
        e >>= 1n;
        if (e)
            b = (b * b) % m;
    }
    return r;
}
export function inv(x) {
    let [a, b, x0, x1] = [((x % P) + P) % P, P, 1n, 0n];
    while (b) {
        const q = a / b;
        [a, b] = [b, a - q * b];
        [x0, x1] = [x1, x0 - q * x1];
    }
    return ((x0 % P) + P) % P;
}
const md = (x, m) => ((x % m) + m) % m;
export function seededRng(seed) {
    let n = 0;
    return () => { n++; const d = new Uint8Array(64); d.set(hmacSha256(utf8(seed), utf8(`${n}:a`))); d.set(hmacSha256(utf8(seed), utf8(`${n}:b`)), 32); return big(d) % (Q - 1n) + 1n; };
}
export function realRng() {
    return () => { const d = new Uint8Array(64); globalThis.crypto.getRandomValues(d); return big(d) % (Q - 1n) + 1n; };
}
const enc = (x) => (typeof x === "string" ? x : x.toString(16));
export const challenge = (...items) => big(sha256(utf8(items.map(enc).join("|")))) % Q;
export function trusteePart(index, threshold, rng, voteId) {
    const coeffs = Array.from({ length: threshold }, () => rng()), commits = coeffs.map((a) => modPow(G, a, P));
    const w = rng(), t = modPow(G, w, P), c = challenge("key", voteId, index, commits[0], t);
    return { index, coeffs, public: { index, commits, proof: { t, z: md(w + c * coeffs[0], Q) } } };
}
export function checkPart(pub, voteId) {
    const c = challenge("key", voteId, pub.index, pub.commits[0], pub.proof.t);
    return modPow(G, pub.proof.z, P) === (pub.proof.t * modPow(pub.commits[0], c, P)) % P;
}
export const shareFor = (part, j) => md(part.coeffs.reduce((s, a, k) => s + a * modPow(BigInt(j), BigInt(k), Q), 0n), Q);
export function checkShare(pub, j, s) {
    let rhs = 1n;
    pub.commits.forEach((ck, k) => { rhs = (rhs * modPow(ck, modPow(BigInt(j), BigInt(k), Q), P)) % P; });
    return modPow(G, s, P) === rhs;
}
export const jointKey = (pubs) => pubs.reduce((h, p) => (h * p.commits[0]) % P, 1n);
export function publicShare(pubs, j) {
    let y = 1n;
    for (const p of pubs)
        p.commits.forEach((ck, k) => { y = (y * modPow(ck, modPow(BigInt(j), BigInt(k), Q), P)) % P; });
    return y;
}
// ---- locking a choice --------------------------------------------------------------------------------------------------------
export const encrypt = (h, m, r) => [modPow(G, r, P), (modPow(G, BigInt(m), P) * modPow(h, r, P)) % P];
export function proveIn(h, ct, m, r, allowed, rng, ctx) {
    const [A, B] = ct, parts = new Map(), sim = new Map();
    for (const v of allowed) {
        if (v === m)
            continue;
        const cv = rng(), zv = rng(), Bv = (B * inv(modPow(G, BigInt(v), P))) % P;
        parts.set(v, [(modPow(G, zv, P) * inv(modPow(A, cv, P))) % P, (modPow(h, zv, P) * inv(modPow(Bv, cv, P))) % P]);
        sim.set(v, [cv, zv]);
    }
    const w = rng();
    parts.set(m, [modPow(G, w, P), modPow(h, w, P)]);
    const c = challenge("in", ctx, A, B, ...allowed.flatMap((v) => parts.get(v)));
    let simSum = 0n;
    for (const [cv] of sim.values())
        simSum += cv;
    const cm = md(c - simSum, Q);
    return allowed.map((v) => (v === m ? [cm, md(w + cm * r, Q)] : sim.get(v)));
}
export function checkIn(h, ct, allowed, proof, ctx) {
    const [A, B] = ct;
    if (proof.length !== allowed.length)
        return false;
    const xs = [];
    allowed.forEach((v, i) => {
        const [cv, zv] = proof[i], Bv = (B * inv(modPow(G, BigInt(v), P))) % P;
        xs.push((modPow(G, zv, P) * inv(modPow(A, cv, P))) % P, (modPow(h, zv, P) * inv(modPow(Bv, cv, P))) % P);
    });
    return challenge("in", ctx, A, B, ...xs) === md(proof.reduce((s, [cv]) => s + cv, 0n), Q);
}
export const multiply = (cts) => cts.reduce((acc, [a, b]) => [(acc[0] * a) % P, (acc[1] * b) % P], [1n, 1n]);
export function lockBallot(h, voteId, contests, choices, rng) {
    return contests.map((con, ci) => {
        const vals = choices[ci];
        if (vals.length !== con.options || vals.some((v) => !con.values.includes(v)) || !con.totals.includes(vals.reduce((a, b) => a + b, 0)))
            throw new Error("a choice outside the contest's rules");
        const rs = vals.map(() => rng()), cts = vals.map((v, i) => encrypt(h, v, rs[i])), ctx = `${voteId}:${con.id}`;
        const proofs = cts.map((ct, i) => proveIn(h, ct, vals[i], rs[i], con.values, rng, `${ctx}:${i}`));
        const total_proof = proveIn(h, multiply(cts), vals.reduce((a, b) => a + b, 0), md(rs.reduce((a, b) => a + b, 0n), Q), con.totals, rng, `${ctx}:total`);
        return { contest: con.id, cts, proofs, total_proof, _r: rs };
    });
}
/** What leaves the device: a copy without the random numbers (nothing done to it changes the device's own ballot). */
export const publicBallot = (b) => b.map(({ _r, contest, cts, proofs, total_proof }) => ({ contest, cts: cts.map(([a, x]) => [a, x]), proofs: proofs.map((p) => p.map(([c, z]) => [c, z])), total_proof: total_proof.map(([c, z]) => [c, z]) }));
export function checkBallot(h, voteId, contests, ballot) {
    if (ballot.length !== contests.length)
        return false;
    return contests.every((con, i) => {
        const c = ballot[i], ctx = `${voteId}:${con.id}`;
        if (c.contest !== con.id || c.cts.length !== con.options || c.proofs.length !== con.options || c.cts.some((ct) => ct.length !== 2))
            return false; // one proof for every option: a missing one would hide a value outside the rules
        if (!c.cts.every((ct) => ct.every((x) => x > 0n && x < P && modPow(x, Q, P) === 1n)))
            return false;
        if (!c.cts.every((ct, k) => checkIn(h, ct, con.values, c.proofs[k], `${ctx}:${k}`)))
            return false;
        return checkIn(h, multiply(c.cts), con.totals, c.total_proof, `${ctx}:total`);
    });
}
// ---- the voter checks the device, and the receipt -------------------------------------------------------------------------------
export const challengeDevice = (h, ballot, choices) => ballot.every((c, i) => choices[i].every((v, k) => { const e = encrypt(h, v, c._r[k]), ct = c.cts[k]; return e[0] === ct[0] && e[1] === ct[1]; }));
export function trackingCode(previous, voteId, ballot) {
    const body = publicBallot(ballot).flatMap((c) => c.cts.flatMap((ct) => ct.map((x) => x.toString(16)))).join("|");
    return hex(sha256(utf8(`${previous}|${voteId}|${body}`)));
}
export const publicList = (entries) => ({ codes: entries.map((e) => e.code).sort(), head: entries.length ? entries[entries.length - 1].code : hex(sha256(utf8("empty"))) });
export function partialOpen(j, xj, ct, rng, ctx) {
    const A = ct[0], d = modPow(A, xj, P), w = rng(), a = modPow(G, w, P), b = modPow(A, w, P), c = challenge("open", ctx, j, A, d, a, b);
    return { index: j, d, proof: { a, b, z: md(w + c * xj, Q) } };
}
export function checkPartial(pubs, part, ct, ctx) {
    if (![part.d, part.proof.a, part.proof.b].every((x) => x > 0n && x < P && modPow(x, Q, P) === 1n))
        return false; // outside the group a false part could pass one time in two
    const A = ct[0], y = publicShare(pubs, part.index), c = challenge("open", ctx, part.index, A, part.d, part.proof.a, part.proof.b);
    return modPow(G, part.proof.z, P) === (part.proof.a * modPow(y, c, P)) % P && modPow(A, part.proof.z, P) === (part.proof.b * modPow(part.d, c, P)) % P;
}
export function lagrangeAtZero(j, indices) {
    let num = 1n, den = 1n;
    for (const k of indices)
        if (k !== j) {
            num = md(num * BigInt(-k), Q);
            den = md(den * BigInt(j - k), Q);
        }
    return md(num * modPow(den, Q - 2n, Q), Q);
}
/** What a threshold of parts opens: g to the power of the locked number. */
export function combineValue(ct, parts) {
    const idx = parts.map((p) => p.index);
    let D = 1n;
    for (const p of parts)
        D = (D * modPow(p.d, lagrangeAtZero(p.index, idx), P)) % P;
    return (ct[1] * inv(D)) % P;
}
export function combine(ct, parts, limit) {
    const gm = combineValue(ct, parts);
    let acc = 1n;
    for (let m = 0; m <= limit; m++) {
        if (acc === gm)
            return m;
        acc = (acc * G) % P;
    }
    throw new Error("the opened value is out of range");
}
// ---- shuffling before ballots are read one by one ------------------------------------------------------------------------------
const reenc = (h, ct, s) => [(ct[0] * modPow(G, s, P)) % P, (ct[1] * modPow(h, s, P)) % P];
function perm(n, rng) {
    const idx = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) {
        const j = Number(rng() % BigInt(i + 1));
        [idx[i], idx[j]] = [idx[j], idx[i]];
    }
    return idx;
}
function apply(h, rows, p, rand) {
    const out = new Array(rows.length);
    rows.forEach((row, i) => { out[p[i]] = row.map((ct, k) => reenc(h, ct, rand[i][k])); });
    return out;
}
const flat = (rows) => rows.flatMap((row) => row.flatMap((ct) => ct));
export function shuffle(h, rows, rng, ctx, rounds = VOTE.shuffle.rounds) {
    const n = rows.length, width = n ? rows[0].length : 0;
    const p = perm(n, rng), rand = Array.from({ length: n }, () => Array.from({ length: width }, () => rng())), out = apply(h, rows, p, rand);
    const shadows = [];
    for (let t = 0; t < rounds; t++) {
        const sp = perm(n, rng), sr = Array.from({ length: n }, () => Array.from({ length: width }, () => rng()));
        shadows.push([sp, sr, apply(h, rows, sp, sr)]);
    }
    const bits = challenge("shuffle", ctx, ...flat(out), ...shadows.flatMap(([, , sh]) => flat(sh)));
    const proof = shadows.map(([sp, sr, sh], t) => {
        if (((bits >> BigInt(t)) & 1n) === 0n)
            return { shadow: sh, open: "in", perm: sp, rand: sr };
        const p2 = new Array(n).fill(0), r2 = Array.from({ length: n }, () => new Array(width).fill(0n));
        for (let i = 0; i < n; i++) {
            p2[sp[i]] = p[i];
            r2[sp[i]] = rand[i].map((a, k) => md(a - sr[i][k], Q));
        }
        return { shadow: sh, open: "out", perm: p2, rand: r2 };
    });
    return { rows: out, proof };
}
const sameRows = (a, b) => a.length === b.length && a.every((row, i) => row.length === b[i].length && row.every((ct, k) => ct[0] === b[i][k][0] && ct[1] === b[i][k][1]));
export function checkShuffle(h, rows, s, ctx, least = VOTE.shuffle.rounds) {
    if (s.rows.length !== rows.length || s.proof.length < least || s.proof.length > 256 || s.rows.some((r, i) => r.length !== rows[i].length))
        return false;
    const bits = challenge("shuffle", ctx, ...flat(s.rows), ...s.proof.flatMap((p) => flat(p.shadow)));
    return s.proof.every((p, t) => {
        const want = ((bits >> BigInt(t)) & 1n) === 0n ? "in" : "out";
        if (p.open !== want || [...p.perm].sort((a, b) => a - b).some((v, i) => v !== i))
            return false;
        const [src, dst] = want === "in" ? [rows, p.shadow] : [p.shadow, s.rows];
        return sameRows(apply(h, src, p.perm, p.rand), dst);
    });
}
