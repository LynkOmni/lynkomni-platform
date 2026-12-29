/** What a person learns from a practice scam: that nothing happened, what gave it away, and what to do with a real one. The same words come after opening its link, after an answer, and when it was reported. */
import type { Word } from "./words.js"; import type { Practice, Trick } from "../src/drill.js";
type T = (w: Word, x?: Record<string, string | number>) => string;
const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** What gives each kind away, the plainest first. */
export const SIGNS: Record<Trick, Word[]> = { password: ["pj_s_sender", "pj_s_sign_in", "pj_s_hurry"], parcel: ["pj_s_sender", "pj_s_fee", "pj_s_hurry"], bill: ["pj_s_sender", "pj_s_account", "pj_s_link"], share: ["pj_s_sender", "pj_s_nobody", "pj_s_hurry"], voice: ["pj_s_sender", "pj_s_sign_in", "pj_s_link"], boss: ["pj_s_sender", "pj_s_quiet", "pj_s_hurry"] };
export const KIND: Record<Trick, [Word, Word]> = { password: ["pj_k_password", "pj_k_password_say"], parcel: ["pj_k_parcel", "pj_k_parcel_say"], bill: ["pj_k_bill", "pj_k_bill_say"], share: ["pj_k_share", "pj_k_share_say"], voice: ["pj_k_voice", "pj_k_voice_say"], boss: ["pj_k_boss", "pj_k_boss_say"] };
export function lessonHtml(p: Practice, t: T, i: (n: string) => string): string {
  const good = p.did === "told", said: Record<Practice["did"], Word> = { told: "pj_told_say", pressed: "pj_pressed_say", answered: "pj_answered_say", over: "pj_over_say" };
  return `<div class="menu sheet lesson" role="dialog" aria-labelledby="pjT"><h2 id="pjT"${good ? " data-good" : ""}>${i(good ? "check" : "info")}${t(good ? "pj_told" : "pj_was")}</h2><p>${t(said[p.did])}</p><h3>${t("pj_signs")}</h3><ul data-order="fixed" data-why="safety">${SIGNS[p.kind].map((w) => `<li>${t(w, { x: `<bdi dir="ltr">${esc(p.from)}</bdi>` })}</li>`).join("")}</ul><p>${t("pj_next")}</p><p class="hint">${t(p.names ? "pj_named" : "pj_unnamed")}</p><div class="feet"><button class="btn main" data-act="shut">${t("done")}</button></div></div>`;
}
/** What stands above it once the person knows. */
export const practiceNote = (p: Practice, id: string, t: T, i: (n: string) => string): string => `<div class="note practice" role="group">${i(p.did === "told" ? "check" : "info")}<span><b>${t("pj_was")}</b> ${t("pj_note")}</span><button class="btn" data-act="lesson" data-v="${esc(id)}">${t("pj_signs")}</button></div>`;
