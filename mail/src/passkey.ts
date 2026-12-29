/** Passkeys and security keys (WebAuthn), checked here with no outside helper: the page asks the device, and this side trusts only what the device signed,
 * for this web address, for this one question. */
import { fromLatin, latin, utf8 } from "./bytes.js";
export const b64url = (b: Uint8Array): string => btoa(latin(b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""), unb64url = (s: string): Uint8Array => fromLatin(atob(s.replace(/-/g, "+").replace(/_/g, "/")));
type Cbor = number | string | Uint8Array | boolean | null | Cbor[] | Map<Cbor, Cbor>;
/** Reads the small part of CBOR that keys use, never deeper than eight levels and never past the end. */
export function cbor(b: Uint8Array, at = 0, deep = 0): { v: Cbor; end: number } {
  if (deep > 8 || at >= b.length) throw new Error("key_wrong"); const major = b[at]! >> 5, low = b[at]! & 31; let n = low, p = at + 1; if (low >= 24) { const size = { 24: 1, 25: 2, 26: 4 }[low]; if (!size || p + size > b.length) throw new Error("key_wrong"); n = 0; for (let i = 0; i < size; i++) n = n * 256 + b[p++]!; }
  switch (major) { case 0: return { v: n, end: p }; case 1: return { v: -1 - n, end: p }; case 2: case 3: { if (p + n > b.length) throw new Error("key_wrong"); const x = b.slice(p, p + n); return { v: major === 2 ? x : new TextDecoder().decode(x), end: p + n }; }
    case 4: { const l: Cbor[] = []; for (let i = 0; i < n; i++) { const x = cbor(b, p, deep + 1); l.push(x.v); p = x.end; } return { v: l, end: p }; } case 5: { const m = new Map<Cbor, Cbor>(); for (let i = 0; i < n; i++) { const k = cbor(b, p, deep + 1), x = cbor(b, k.end, deep + 1); m.set(k.v, x.v); p = x.end; } return { v: m, end: p }; }
    case 7: if (low === 20 || low === 21) return { v: low === 21, end: p }; if (low === 22) return { v: null, end: p }; } throw new Error("key_wrong");
}
export interface KeptKey { id: string; alg: -7 | -257 | -8; key: string; count: number }
export interface Fresh { id: string; clientData: string; attestation: string }
export interface Proof { id: string; clientData: string; auth: string; sign: string }
const bytesOf = (v: Cbor | undefined, size?: number): Uint8Array => { if (!(v instanceof Uint8Array) || (size && v.length !== size)) throw new Error("key_wrong"); return v; }, sha = async (b: Uint8Array): Promise<Uint8Array> => new Uint8Array(await crypto.subtle.digest("SHA-256", b as Uint8Array<ArrayBuffer>)), equal = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((x, i) => x === b[i]);
async function said(clientData: string, type: string, challenge: string, site: string): Promise<Uint8Array> { const raw = unb64url(clientData), c = JSON.parse(new TextDecoder().decode(raw)) as { type: string; challenge: string; origin: string; crossOrigin?: boolean }; if (c.type !== type || c.challenge !== challenge || c.origin !== new URL(site).origin || c.crossOrigin) throw new Error("key_wrong"); return sha(raw); }
async function place(auth: Uint8Array, site: string): Promise<{ present: boolean; sure: boolean; count: number }> { if (auth.length < 37 || !equal(auth.subarray(0, 32), await sha(utf8(new URL(site).hostname)))) throw new Error("key_wrong"); return { present: (auth[32]! & 1) > 0, sure: (auth[32]! & 4) > 0, count: new DataView(auth.buffer, auth.byteOffset + 33, 4).getUint32(0) }; }

/** A new passkey: what is worth keeping of it, or an error. */
export async function newKey(f: Fresh, challenge: string, site: string): Promise<KeptKey> {
  await said(f.clientData, "webauthn.create", challenge, site); const top = cbor(unb64url(f.attestation)).v; if (!(top instanceof Map)) throw new Error("key_wrong"); const auth = bytesOf(top.get("authData")), p = await place(auth, site); if (!p.present || !(auth[32]! & 64) || auth.length < 55) throw new Error("key_wrong");
  const size = auth[53]! * 256 + auth[54]!, id = auth.slice(55, 55 + size), k = cbor(auth, 55 + size).v; if (!size || size > 1023 || b64url(id) !== f.id || !(k instanceof Map)) throw new Error("key_wrong"); const alg = k.get(3);
  if (alg === -7 && k.get(1) === 2 && k.get(-1) === 1) { const raw = new Uint8Array(65); raw[0] = 4; raw.set(bytesOf(k.get(-2), 32), 1); raw.set(bytesOf(k.get(-3), 32), 33); return { id: f.id, alg, key: b64url(raw), count: p.count }; }
  if (alg === -8 && k.get(1) === 1 && k.get(-1) === 6) return { id: f.id, alg, key: b64url(bytesOf(k.get(-2), 32)), count: p.count };
  if (alg === -257 && k.get(1) === 3) { const n = bytesOf(k.get(-1)); if (n.length < 256) throw new Error("key_wrong"); return { id: f.id, alg, key: `${b64url(n)}.${b64url(bytesOf(k.get(-2)))}`, count: p.count }; } throw new Error("key_wrong");
}
/** A signature of ES256 comes in a wrapping of its own; the checker wants the two bare numbers. */
function bare(sig: Uint8Array): Uint8Array { const out = new Uint8Array(64); let at = 2; if (sig[0] !== 0x30) throw new Error("key_wrong"); for (let i = 0; i < 2; i++) { if (sig[at] !== 2) throw new Error("key_wrong"); const n = sig[at + 1]!, x = sig.subarray(at + 2, at + 2 + n), y = x.length > 32 ? x.subarray(x.length - 32) : x; if (x.length !== n || (x.length > 32 && x[0] !== 0)) throw new Error("key_wrong"); out.set(y, 32 * i + 32 - y.length); at += 2 + n; } return out; }
/** Whether this really is the kept key answering this question now. `sure` means the device also checked the person, by face, finger or PIN. */
export async function fits(p: Proof, k: KeptKey, challenge: string, site: string): Promise<{ sure: boolean; count: number; copied: boolean }> {
  if (p.id !== k.id) throw new Error("key_wrong"); const h = await said(p.clientData, "webauthn.get", challenge, site), auth = unb64url(p.auth), at = await place(auth, site); if (!at.present) throw new Error("key_wrong"); const text = new Uint8Array(auth.length + 32); text.set(auth); text.set(h, auth.length); const sig = unb64url(p.sign);
  const [key, how, s]: [CryptoKey, AlgorithmIdentifier | EcdsaParams, Uint8Array] = k.alg === -7 ? [await crypto.subtle.importKey("raw", unb64url(k.key) as Uint8Array<ArrayBuffer>, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]), { name: "ECDSA", hash: "SHA-256" }, bare(sig)] : k.alg === -8 ? [await crypto.subtle.importKey("raw", unb64url(k.key) as Uint8Array<ArrayBuffer>, { name: "Ed25519" }, false, ["verify"]), { name: "Ed25519" }, sig] : [await crypto.subtle.importKey("jwk", { kty: "RSA", n: k.key.split(".")[0]!, e: k.key.split(".")[1]!, alg: "RS256", ext: true }, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]), { name: "RSASSA-PKCS1-v1_5" }, sig];
  if (!await crypto.subtle.verify(how, key, s as Uint8Array<ArrayBuffer>, text)) throw new Error("key_wrong"); return { sure: at.sure, count: at.count, copied: (at.count > 0 || k.count > 0) && at.count <= k.count };
}
