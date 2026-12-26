/** Is this agent real? (CHECK UPDATE, blueprint 117.18 rows 81 and 83; section 9). The rules are core/badges.py and catalog/checks.v1.json
 *  badges; contract/vectors/checks.v1.json badges proves the two agree. In real use only the cloud answers and only the cloud makes the
 *  changing numbers (services/check_papers.py ask and proof): here a sample stands in for it. */
import { CHECKS_REG } from "./checks.generated.js";

export const BA = CHECKS_REG.badges;
export type BaNative = "here" | "number_only" | "wrong_proof" | "not_here" | "mistyped" | "too_many";
export interface BaSaid { native: BaNative; business: string | null; kind: string | null }
const baLuhn = (p: string): number => [...p].reverse().reduce((s, c, i) => { const d = Number(c) * (i % 2 ? 1 : 2); return s + (d > 9 ? d - 9 : d); }, 0);
/** The digits of what a person typed, in any script; null when it is something else. */
export function baTidy(text: string): string | null {
  let out = "";
  for (const c of text.replace(/[\s-]/gu, "")) { if (!/\p{Nd}/u.test(c)) return null; let z = c.codePointAt(0)!, n = 0; while (n < 9 && /\p{Nd}/u.test(String.fromCodePoint(z - 1))) { z -= 1; n += 1; } out += /\d/.test(c) ? c : String(n); }
  return out || null;
}
export function baNumber(n: number): string { const d = BA.number_digits - 1, p = String(10 ** (d - 1) + (n % (9 * 10 ** (d - 1)))); return p + String((10 - (baLuhn(p) % 10)) % 10); }
export const baRight = (n: string | null): n is string => n !== null && n.length === BA.number_digits && (baLuhn(n.slice(0, -1)) + Number(n.at(-1))) % 10 === 0;
export const baAnswer = (works: boolean, proof: boolean | null): BaNative => (!works ? "not_here" : proof === null ? "number_only" : proof ? "here" : "wrong_proof");
export const baCopied = (wrong: number): boolean => wrong >= BA.copied_after;

/** The sample's changing numbers: the same on every sample page, so a tester reads them on one and types them on another. */
export function baSampleProof(number: string, now: number): { numbers: string; left: number } {
  const c = BA.change_seconds, step = Math.floor(now / c); let h = 2166136261; for (const x of `${number}:${step}`) h = Math.imul(h ^ x.charCodeAt(0), 16777619) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; h = (h ^ (h >>> 13)) >>> 0; return { numbers: String(h % 10 ** BA.proof_digits).padStart(BA.proof_digits, "0"), left: c - (now % c) };
}
export interface BaRow { id: string; name: string; kind: string; number: string; on: boolean; copied: boolean }
/** The sample badges of one business; the names are never shown to whoever asks. */
export const BA_SAMPLE: { business: string; rows: readonly BaRow[] } = { business: "Mama's Kitchen", rows: [
  { id: "b1", name: "Grace K.", kind: "agent", number: baNumber(3_716_402), on: true, copied: false }, { id: "b2", name: "Paul N.", kind: "rider", number: baNumber(5_230_917), on: true, copied: true },
  { id: "b3", name: "Tom W.", kind: "guard", number: baNumber(1_904_355), on: false, copied: false }] };
/** What the cloud would answer, for a sample's badges. */
export function baAsk(rows: readonly BaRow[], business: string, number: string, proof: string | null, now: number, asks = 1): BaSaid {
  const n = baTidy(number), no = (native: BaNative): BaSaid => ({ native, business: null, kind: null }); if (!baRight(n)) return no("mistyped"); if (asks > BA.asks_per_day) return no("too_many");
  const b = rows.find((x) => x.number === n && x.on), typed = proof === null ? null : baTidy(proof), a = baAnswer(!!b, proof === null ? null : !!b && Array.from({ length: BA.typed_late_steps + 1 }, (_, i) => baSampleProof(b.number, now - i * BA.change_seconds).numbers).includes(typed ?? ""));
  return b && (a === "here" || a === "number_only") ? { native: a, business, kind: b.kind } : no(a);
}
