/** LynkCheck on a basic phone (CHECK UPDATE, blueprint 117; core/channels.py check_start, check_page and check_step are the reference,
 *  contract/vectors/channels.v1.json proves the two agree): the person types the code printed on a paper, a ticket or a label and hears
 *  whether it is real. No account is needed, nobody's name is said and nothing is kept. Words: web/check (kc_). */
import { CH_MAIN_MENU } from "./channels.js";
import type { ChLine } from "./channels.js";
import { ccState, ccTidy } from "./checkcode.js";
import type { CcNews, CcPayload } from "./checkcode.js";
import { CHECK_SAMPLES } from "./checksamples.generated.js";

/** The answers that say what to do next. */
export const CY_HOW = ["replaced", "cancelled", "expired", "not_real", "not_found", "used", "scanned_too_often", "recalled"] as const;
export interface CyFound { native: string; name?: string; day?: string }
/** `confirm`: the answer of a round that confirms everyone on a list (core/checkrounds.py; services/check_rounds.py by_phone). */
export type CyAnswer = "confirmed" | "in_person" | "held" | "code" | "closed";
/** Is this agent real? (core/badges.py; services/check_papers.py ask): the business and the kind of work, never a name. */
export interface CyBadge { native: string; business: string | null; kind: string | null }
export interface CyCtx { find: (text: string) => CyFound | null; confirm: (number: string, code: string) => CyAnswer; badge: (number: string, proof: string | null) => CyBadge }
export interface CyState { screen: "ask" | "said" | "letter" | "secret" | "answer" | "badge" | "proof" | "agent" | "bye"; code: string; number: string; answer: CyAnswer | null; badge: CyBadge | null }
export const cyStart = (): CyState => ({ screen: "ask", code: "", number: "", answer: null, badge: null });
export function cyPage(s: CyState, ctx: CyCtx): ChLine[] {
  if (s.screen === "ask") return [["kc_code", {}], ["kc_here", { n: 1 }], ["kg_menu", { n: 2 }], ["ch_end", { n: 0 }]];
  if (s.screen === "badge") return [["kg_number", {}], ["ch_back", { n: 0 }]];
  if (s.screen === "proof" || s.screen === "agent") { const b = s.badge!; return [[`kg_n_${b.native}`, b.business ? { name: b.business } : {}], ...(b.kind ? [[`kg_k_${b.kind}`, {}] as ChLine] : []), ...(s.screen === "proof" ? [["kg_proof", {}] as ChLine] : []), ["ch_back", { n: 0 }]]; }
  if (s.screen === "letter") return [["kc_letter", {}], ["ch_back", { n: 0 }]];
  if (s.screen === "secret") return [...(s.answer === "code" ? [["kc_a_code", {}] as ChLine] : []), ["kc_secret", {}], ["ch_back", { n: 0 }]];
  if (s.screen === "answer") return [[`kc_a_${s.answer}`, {}], ["ch_back", { n: 0 }]];
  if (s.screen !== "said") return [["ch_bye", {}]];
  const x = ctx.find(s.code) ?? { native: "not_found" }, how = (CY_HOW as readonly string[]).includes(x.native);
  return [[`kc_r_${x.native}`, {}], ...(how ? [[`kc_h_${x.native}`, { name: x.name ?? "" }] as ChLine] : []), ...(x.name ? [["kc_made", { name: x.name, day: x.day ?? "" }] as ChLine] : []), ["ch_back", { n: 0 }]];
}
/** One reply; 0 goes back, and ends the call on the first page. */
export function cyStep(state: CyState, text: string, ctx: Pick<CyCtx, "confirm" | "badge">): [CyState, boolean] {
  const s = { ...state }, t = (text ?? "").trim();
  if (s.screen === "ask") return t === "0" ? [{ ...s, screen: "bye" }, true] : [t === "1" ? { ...s, screen: "letter" } : t === "2" ? { ...s, screen: "badge" } : t ? { ...s, screen: "said", code: t } : s, false];
  if (s.screen === "badge" || s.screen === "proof") {
    const n = t.replace(/\s+/g, ""), first = s.screen === "badge"; if (n === "0") return [first ? cyStart() : { ...cyStart(), screen: "badge" }, false]; if (!/^\d+$/.test(n)) return [s, false];
    const number = first ? n : s.number, b = ctx.badge(number, first ? null : n); return [{ ...s, number, badge: b, screen: b.native === "number_only" || b.native === "wrong_proof" ? "proof" : "agent" }, false];
  }
  if (s.screen === "letter" || s.screen === "secret") {
    const n = t.replace(/\s+/g, "");
    if (n === "0") return [s.screen === "secret" ? { ...cyStart(), screen: "letter" } : cyStart(), false];
    if (!/^\d+$/.test(n)) return [s, false];
    if (s.screen === "letter") return [{ ...s, screen: "secret", number: n, answer: null }, false];
    const r = ctx.confirm(s.number, n); return [{ ...s, answer: r, screen: r === "code" ? "secret" : "answer" }, false];
  }
  if (s.screen === "answer" || s.screen === "agent") return [t === "0" || t === CH_MAIN_MENU ? cyStart() : s, false];
  if (s.screen === "said") return [t === "0" || t === CH_MAIN_MENU ? cyStart() : s, false];
  return [s, true];
}
/** What a typed code says at once, the sample codes, as the cloud answers. */
export function cyTyped(text: string, now: number, day: (seconds: number) => string, S = CHECK_SAMPLES): CyFound | null {
  const code = ccTidy(text), r = S.rows.find((x) => x.code === code); if (!r) return null;
  try { const p = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(r.token.split(".")[0]!.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)))) as CcPayload; return { native: r.id === "false" ? "not_real" : ccState(p, r.news as CcNews, { now }), name: p.name, day: day(p.at) }; } catch { return null; }
}
