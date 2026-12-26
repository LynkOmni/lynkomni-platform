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
export interface CyCtx { find: (text: string) => CyFound | null }
export interface CyState { screen: "ask" | "said" | "bye"; code: string }
export const cyStart = (): CyState => ({ screen: "ask", code: "" });
export function cyPage(s: CyState, ctx: CyCtx): ChLine[] {
  if (s.screen === "ask") return [["kc_code", {}], ["ch_end", { n: 0 }]];
  if (s.screen !== "said") return [["ch_bye", {}]];
  const x = ctx.find(s.code) ?? { native: "not_found" }, how = (CY_HOW as readonly string[]).includes(x.native);
  return [[`kc_r_${x.native}`, {}], ...(how ? [[`kc_h_${x.native}`, { name: x.name ?? "" }] as ChLine] : []), ...(x.name ? [["kc_made", { name: x.name, day: x.day ?? "" }] as ChLine] : []), ["ch_back", { n: 0 }]];
}
/** One reply; 0 goes back, and ends the call on the first page. */
export function cyStep(state: CyState, text: string): [CyState, boolean] {
  const s = { ...state }, t = (text ?? "").trim();
  if (s.screen === "ask") return t === "0" ? [{ ...s, screen: "bye" }, true] : [t ? { screen: "said", code: t } : s, false];
  if (s.screen === "said") return [t === "0" || t === CH_MAIN_MENU ? cyStart() : s, false];
  return [s, true];
}
/** What a typed code says at once, the sample codes, as the cloud answers. */
export function cyTyped(text: string, now: number, day: (seconds: number) => string, S = CHECK_SAMPLES): CyFound | null {
  const code = ccTidy(text), r = S.rows.find((x) => x.code === code); if (!r) return null;
  try { const p = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(r.token.split(".")[0]!.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)))) as CcPayload; return { native: r.id === "false" ? "not_real" : ccState(p, r.news as CcNews, { now }), name: p.name, day: day(p.at) }; } catch { return null; }
}
