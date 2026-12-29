/** A software helper's proof on a device (LynkCheck, build section 11): the port of core/helper_proof.py, checked against
 *  contract/vectors/helper-proof.v1.json. It says for whom a helper acts, what it may do, its limits and its end. The helper signs a fresh number
 *  the other side chose, with its own key, so a copied proof is worthless. Works with no internet; only a stop is news. */
import { HELPER_PROOF } from "./helperproof.generated.js";

export interface HpMost { minor: number; currency: string }
export interface HpProof { v: number; id: string; for: string; does: string[]; most?: HpMost; a_day: number; since: number; until: number; pub: string; k?: string }
export interface HpUse { nonce: string; to: string; act: string; at: number; minor?: number; currency?: string }
export interface HpAsked { nonce: string; to: string; act: string; minor?: number; currency?: string }
export interface HpNews { stopped: boolean; today: number }
export type HpWord = "acts_for" | "not_heard" | "unknown" | "not_the_holder" | "too_old" | "ended" | "stopped" | "not_allowed" | "over_limit";

const hpBytes = (s: string): Uint8Array<ArrayBuffer> => { const b = new TextEncoder().encode(s), o = new Uint8Array(new ArrayBuffer(b.length)); o.set(b); return o; };
const hpB64 = (b: Uint8Array): string => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
function hpUnb64(s: string): Uint8Array<ArrayBuffer> { const t = atob(s.replace(/-/g, "+").replace(/_/g, "/")), o = new Uint8Array(new ArrayBuffer(t.length)); for (let i = 0; i < t.length; i++) o[i] = t.charCodeAt(i); if (hpB64(o) !== s) throw new Error("not one way to write it"); return o; }
const hpJoin = (a: string, b: Uint8Array): Uint8Array<ArrayBuffer> => { const h = hpBytes(a), o = new Uint8Array(new ArrayBuffer(h.length + b.length)); o.set(h); o.set(b, h.length); return o; };
const hpWhole = (v: unknown, lo: number, hi = Number.MAX_SAFE_INTEGER): v is number => Number.isSafeInteger(v) && (v as number) >= lo && (v as number) <= hi;
const HP_CURVE = { name: "ECDSA", namedCurve: "P-256" } as const, HP_SIGN = { name: "ECDSA", hash: "SHA-256" } as const, HP_ONE = "lynkcheck-helper|", HP_TWO = "lynkcheck-helper-use|";

function hpWell(p: HpProof): boolean {
  const does = HELPER_PROOF.does as readonly string[]; let pub = false; try { pub = hpUnb64(p.pub).length === 65; } catch { /* not a key */ }
  return p.v === 1 && /^[0-9a-f]{12}$/.test(p.id) && /^[a-z0-9._]{3,30}$/.test(p.for) && Array.isArray(p.does) && p.does.length > 0 && new Set(p.does).size === p.does.length && p.does.every((x) => does.includes(x)) && hpWhole(p.since, 1) && hpWhole(p.until, p.since + 1, p.since + HELPER_PROOF.most_days * 86400)
    && hpWhole(p.a_day, 1, HELPER_PROOF.most_a_day) && (p.most === undefined || (hpWhole(p.most.minor, 0) && /^[A-Z]{3}$/.test(p.most.currency))) && pub;
}
async function hpSigned<T>(text: string, pubs: readonly string[], head: string): Promise<T | null> {
  const parts = text.split("."); if (parts.length !== 2) return null; const raw = hpUnb64(parts[0]!), sig = hpUnb64(parts[1]!); if (sig.length !== 64) return null;
  for (const p of pubs) { const key = await crypto.subtle.importKey("raw", hpUnb64(p), HP_CURVE, false, ["verify"]); if (await crypto.subtle.verify(HP_SIGN, key, sig, hpJoin(head, raw))) { const d: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(raw)); return d && typeof d === "object" ? (d as T) : null; } }
  return null;
}
/** The proof when LynkOmni signed it, and what the helper signed for this one use; null for a part that is missing or false. `roots` are LynkOmni's public keys. */
export async function hpRead(text: string, roots: readonly string[]): Promise<{ proof: HpProof | null; use: HpUse | null }> {
  const s = text.trim(), i = s.indexOf("~"); let proof: HpProof | null = null, use: HpUse | null = null;
  try { proof = await hpSigned<HpProof>(i < 0 ? s : s.slice(0, i), roots, HP_ONE); if (!proof || !hpWell(proof)) return { proof: null, use: null }; } catch { return { proof: null, use: null }; }
  try { use = i < 0 ? null : await hpSigned<HpUse>(s.slice(i + 1), [proof.pub], HP_TWO); } catch { /* the helper's part is false */ }
  return { proof, use };
}
/** What the checker's own question decides, never what the helper says it was asked. Times in seconds; heard: when this device last had news, null for just now. */
export function hpWord(p: HpProof | null, u: HpUse | null, asked: HpAsked, now: number, news: HpNews | null = null, heard: number | null = null): HpWord {
  if (!p) return "unknown"; if (!u || asked.nonce.length < HELPER_PROOF.nonce_least || u.nonce !== asked.nonce || u.to !== asked.to || u.act !== asked.act || u.minor !== asked.minor || u.currency !== asked.currency) return "not_the_holder";
  if (!hpWhole(u.at, 1) || Math.abs(now - u.at) > HELPER_PROOF.fresh_seconds) return "too_old"; if (now < p.since || now >= p.until) return "ended"; if (news?.stopped) return "stopped"; if (!p.does.includes(asked.act)) return "not_allowed";
  if (asked.minor !== undefined) { if (!(HELPER_PROOF.with_money as readonly string[]).includes(asked.act) || !hpWhole(asked.minor, 0)) return "not_allowed"; if (!p.most || p.most.currency !== asked.currency || asked.minor > p.most.minor) return "over_limit"; }
  if ((news?.today ?? 0) >= p.a_day) return "over_limit"; return news === null || (heard !== null && now - heard > HELPER_PROOF.news_hours * 3600) ? "not_heard" : "acts_for";
}
export async function hpCheck(text: string, roots: readonly string[], asked: HpAsked, now: number, news: HpNews | null = null, heard: number | null = null): Promise<{ word: HpWord; proof: HpProof | null }> { const { proof, use } = await hpRead(text, roots); return { word: hpWord(proof, use, asked, now, news, heard), proof }; }
/** A fresh number for one question. */
export const hpNonce = (): string => [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, "0")).join("");

// ---- the helper's own side
export interface HpKeys { pub: string; key: CryptoKey }
/** The key never leaves the helper: only its public half goes to LynkOmni. */
export async function hpKeys(): Promise<HpKeys> { const k = await crypto.subtle.generateKey(HP_CURVE, false, ["sign", "verify"]); return { key: k.privateKey, pub: hpB64(new Uint8Array(await crypto.subtle.exportKey("raw", k.publicKey))) }; }
/** Shows the proof for one question of one checker. */
export async function hpShow(proof: string, key: CryptoKey, asked: HpAsked, at: number): Promise<string> {
  const x: Record<string, unknown> = { act: asked.act, at, currency: asked.currency, minor: asked.minor, nonce: asked.nonce, to: asked.to }, raw = hpBytes(JSON.stringify(x)); return `${proof}~${hpB64(raw)}.${hpB64(new Uint8Array(await crypto.subtle.sign(HP_SIGN, key, hpJoin(HP_TWO, raw))))}`;
}
/** Makes a proof with a signing key; LynkOmni's cloud does this, and practice does it with a practice key. */
export async function hpMake(root: CryptoKey, p: HpProof): Promise<string> { if (!hpWell(p)) throw new Error("not a whole proof"); const raw = hpBytes(JSON.stringify(p)); return `${hpB64(raw)}.${hpB64(new Uint8Array(await crypto.subtle.sign(HP_SIGN, root, hpJoin(HP_ONE, raw))))}`; }
