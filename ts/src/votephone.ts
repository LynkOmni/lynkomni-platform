/** Vote on a basic phone (LynkVote; core/channels.py vote_start, vote_page and vote_step are the reference, contract/vectors/channels.v1.json
 *  proves the two agree): number menus, a call and a text message with a voting sheet. The menu takes a code and never learns which
 *  choice it stands for. Rules: catalog/vote.v1.json voter.phone. Words: vb_ in web/emulators/button-phone. */
import { CH_MAIN_MENU, CH_MORE, CH_PER_PAGE } from "./channels.js";
import type { ChLine } from "./channels.js";

export const VB = { number: 10, pin: 6, code: 8, word: "VOTE" } as const;
type VbScreen = "home" | "number" | "pin" | "choices" | "code" | "done" | "arrived" | "no" | "bye";
export type VbLook = { choices: readonly string[]; blank: boolean; voted: boolean; again: boolean };
export interface VbState { screen: VbScreen; off: number; want: "vote" | "check"; number: string; pin: string; look: VbLook | null; check: string | null; why: string | null }
export interface VbCtx { say: (word: string) => string; look: (number: string, pin: string) => VbLook | { refused: string }; vote: (number: string, pin: string, code: string) => { check: string } | { refused: string } }

export const vbStart = (): VbState => ({ screen: "home", off: 0, want: "vote", number: "", pin: "", look: null, check: null, why: null });
const vbChoices = (s: VbState, c: VbCtx): string[] => [...s.look!.choices, ...(s.look!.blank ? [c.say("vb_blank")] : [])];
export function vbPage(s: VbState, c: VbCtx): ChLine[] {
  const back: ChLine[] = [["ch_back", { n: 0 }]], end: ChLine[] = [...back, ["ch_main_menu", { n: CH_MAIN_MENU }]], line = (n: number, w: string): ChLine => ["ch_s_choice", { n, name: c.say(w) }];
  switch (s.screen) {
    case "home": return [line(1, "vb_vote"), line(2, "vb_arrived_ask"), ["ch_end", { n: 0 }]];
    case "number": return [["vb_number", {}], ...back];
    case "pin": return [["vb_pin", {}], ...back];
    case "choices": {
      const all = vbChoices(s, c);
      return [...(s.look!.voted ? [["vb_again", {}] as ChLine] : []), ["vb_on_ballot", {}], ...all.slice(s.off, s.off + CH_PER_PAGE).map((name): ChLine => ["vb_line", { name }]), ...(s.off + CH_PER_PAGE < all.length ? [["ch_more", { n: CH_MORE }] as ChLine] : []), line(1, "vb_type_code"), ...end];
    }
    case "code": return [...(s.why === "code" ? [["vb_no_code", {}] as ChLine] : []), ["vb_code", {}], ...back];
    case "done": return [["vb_done", {}], ["vb_compare", { check: s.check! }]];
    case "arrived": return [[s.look!.voted ? "vb_in" : "vb_not_in", {}], ...end];
    case "no": return [[`vb_no_${s.why}`, {}], ...end];
    default: return [["ch_bye", {}]];
  }
}
/** One reply; { voted: true } is given once, when the cloud took the ballot. */
export function vbStep(state: VbState, text: string, c: VbCtx): [VbState, boolean, { voted: true } | null] {
  const s = { ...state }, t = (text ?? "").replace(/\s+/g, ""), stay = (x: Partial<VbState> = {}): [VbState, boolean, null] => [{ ...s, ...x }, false, null];
  if (s.screen === "done" || s.screen === "bye") return [s, true, null];
  if (s.screen === "home") return t === "0" ? [{ ...s, screen: "bye" }, true, null] : t === "1" || t === "2" ? stay({ screen: "number", want: t === "1" ? "vote" : "check" }) : stay();
  if (t === CH_MAIN_MENU && s.screen !== "number" && s.screen !== "pin" && s.screen !== "code") return [vbStart(), false, null];
  if (t === "0") {
    if (s.screen === "choices" && s.off > 0) return stay({ off: Math.max(0, s.off - CH_PER_PAGE) });
    if (s.screen === "pin") return stay({ screen: "number" });
    if (s.screen === "choices") return stay({ screen: "number", pin: "", look: null });
    if (s.screen === "code") return stay({ screen: "choices", off: 0, why: null });
    return [vbStart(), false, null];
  }
  if (s.screen === "number") return t ? stay({ number: t, screen: "pin" }) : stay();
  if (s.screen === "pin") {
    if (!t) return stay();
    const r = c.look(s.number, t);
    if ("refused" in r) return stay({ screen: "no", why: r.refused, pin: "" });
    if (s.want === "vote" && r.voted && !r.again) return stay({ screen: "no", why: "voted", pin: "" });
    return stay({ pin: s.want === "vote" ? t : "", look: r, off: 0, screen: s.want === "vote" ? "choices" : "arrived" });
  }
  if (s.screen === "choices") {
    if (t === CH_MORE && s.off + CH_PER_PAGE < vbChoices(s, c).length) return stay({ off: s.off + CH_PER_PAGE });
    return t === "1" ? stay({ screen: "code", why: null }) : stay();
  }
  if (s.screen === "code") {
    if (!t) return stay();
    const r = c.vote(s.number, s.pin, t);
    if ("refused" in r) return r.refused === "code" ? stay({ why: "code" }) : stay({ screen: "no", why: r.refused, pin: "" });
    return [{ ...s, screen: "done", check: r.check, pin: "", why: null }, true, { voted: true }];
  }
  return stay();
}
/** A text message VOTE, the sheet number, the PIN and the code, with any spaces between the digits; null when it is not one. */
export function vbText(text: string): { number: string; pin: string; code: string } | null {
  const m = new RegExp(`^${VB.word}([\\s.0-9-]*)$`, "i").exec((text ?? "").trim()), d = (m?.[1] ?? "").replace(/[^0-9]/g, "");
  return m && d.length === VB.number + VB.pin + VB.code ? { number: d.slice(0, VB.number), pin: d.slice(VB.number, VB.number + VB.pin), code: d.slice(VB.number + VB.pin) } : null;
}
