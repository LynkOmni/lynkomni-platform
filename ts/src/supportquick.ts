/** Quicker work on LynkOmni's own support desk (SUPPORT, 2026-12-29): short breaks with a name, several tickets at once, and one key for what is done often.
 *  A helper on a break gets no new ticket and keeps their own; nothing of a break is kept afterwards. Each ticket of several keeps its own rules. Words: prefix sud_. */
import type { LiveSupport, SuCase } from "./supportlive.js";
import type { SudLook, SudState } from "./supportdesk.js";
import { noticeHtml } from "./errorbox.js";
import { SUPPORT_RULES } from "./support.generated.js";

export type SqWhat = "solve" | "note" | "lead";
export interface SqState { pick: string[] | null; what: SqWhat; text: string; wrong: boolean; keys: boolean }
export const newSqState = (): SqState => ({ pick: null, what: "solve", text: "", wrong: false, keys: true });
export const SQ_WORD: Readonly<Record<string, string>> = { lunch: "ex_meal_lunch", meeting: "dr_meeting", training: "cs_step_training" }, SQ_WHAT: Readonly<Record<SqWhat, string>> = { solve: "sud_solve", note: "sud_add_note", lead: "sud_lead" };
const sqTag = (L: SudLook, act: string, label: string, on: boolean): string => `<button type="button" class="btn ghost sq-on" data-act="${L.esc(act)}" aria-pressed="${on}">${L.esc(label)}</button>`;
/** What one key does while nobody is typing. */
export const SQ_KEYS = [["a", "#chIn", "sud_hint_answer"], ["n", "#sudNote", "sud_add_note"], ["s", "sud:solve", "sud_solve"]] as const;
export const supportKey = (st: SudState, key: string): string => (st.quick.keys ? SQ_KEYS.find(([k]) => k === key.toLowerCase())?.[1] ?? "" : "");

/** Above the list: the breaks, choosing several, and the keys. */
export function quickHtml(H: LiveSupport, L: SudLook, st: SudState, mine: readonly SuCase[]): string {
  const { t, esc } = L, h = H.helpers.find((x) => x.id === st.me); if (!h) return ""; const Q = st.quick, n = Q.pick?.length ?? 0;
  const breaks = h.online ? `<div class="sud-acts" role="group" aria-label="${esc(t("ohf_breaks"))}">${sqTag(L, "sud:break:", t("sul_on"), !h.away)}${SUPPORT_RULES.routing.breaks.list.map((k) => ({ k, label: t(SQ_WORD[k]!) })).sort((a, b) => a.label.localeCompare(b.label, L.lang)).map((x) => sqTag(L, `sud:break:${x.k}`, x.label, h.away === x.k)).join("")}</div>` : "";
  const several = !Q.pick ? (mine.length > 1 ? `<button type="button" class="btn ghost" data-act="sud:several">${esc(t("ohb_several"))}</button>` : "") : `<section class="sud-block" data-form><p role="status"><strong>${esc(t("ohb_chosen", { n }))}</strong></p><div class="sud-acts" role="group" aria-label="${esc(t("ohb_several"))}">${(Object.keys(SQ_WHAT) as SqWhat[]).map((w) => sqTag(L, `sud:qwhat:${w}`, t(SQ_WHAT[w]), Q.what === w)).join("")}</div>
    ${Q.what === "solve" ? "" : `<label class="field" for="sqText"><span>${esc(t("sud_note"))}</span><textarea id="sqText" rows="2" data-must data-in="sud:qtext" data-draft="support:several" placeholder="${esc(t("sud_note_hint"))}">${esc(Q.text)}</textarea></label>${Q.wrong ? noticeHtml(t, { level: "error", text: t("sud_empty"), fix: { label: t("sud_note"), focus: "sqText" } }) : ""}`}
    <div class="sud-acts"><button type="button" class="btn" data-act="sud:qdo"${n ? " data-send" : ` disabled data-why="${esc(t("sul_choose"))}"`}>${esc(t("ohb_do"))}</button><button type="button" class="btn ghost" data-act="sud:several">${esc(t("sul_stay"))}</button></div></section>`;
  const keys = `<details class="sq-keys"><summary>${esc(t("ohi_keys"))}</summary><dl>${SQ_KEYS.map(([k, , w]) => `<div><dt>${esc(t(w))}</dt><dd><kbd>${k.toUpperCase()}</kbd></dd></div>`).join("")}</dl>${sqTag(L, "sud:keys", t("ohi_keys"), Q.keys)}</details>`;
  return `<div class="sq-bar">${breaks}${several}${keys}</div>`;
}
/** One press; true: draw again. false: not one of these. */
export function quickAct(H: LiveSupport, st: SudState, t: SudLook["t"], what: string, a: string): boolean {
  const Q = st.quick;
  if (what === "keys") { Q.keys = !Q.keys; return true; }
  if (what === "several") { Q.pick = Q.pick ? null : []; Q.text = ""; Q.wrong = false; return true; }
  if (what === "pickit") { if (Q.pick) Q.pick = Q.pick.includes(a) ? Q.pick.filter((x) => x !== a) : [...Q.pick, a]; return true; }
  if (what === "qwhat") { Q.what = a as SqWhat; Q.wrong = false; return true; }
  if (what !== "break" && what !== "qdo") return false; if (!st.online) { st.msg = { level: "error", text: t("offline"), how: t("fd_go_online") }; return true; }
  if (what === "break") { H.takeBreak(st.me, a); if (!a) H.assign(st.now); return true; }
  const note = Q.text.trim(); if (Q.what !== "solve" && !note) { Q.wrong = true; return true; }
  const left = (Q.pick ?? []).filter((id) => { const c = H.find(id); return !c || !(Q.what === "solve" ? c.answered !== null && H.resolve(st.me, id, st.now).ok : Q.what === "note" ? H.note(st.me, id, note, st.now).ok : H.toLead(st.me, id, note, st.now).ok); }), done = (Q.pick ?? []).length - left.length;
  if (done) H.assign(st.now); if (!left.includes(st.open) && Q.what === "solve") st.open = H.cases.find((c) => c.helper === st.me && c.step === "assigned")?.id ?? ""; Q.pick = left.length ? left : null; if (!left.length) Q.text = ""; Q.wrong = false;
  st.msg = { level: left.length ? "info" : "success", text: t("ohb_many", { n: done, m: left.length }) }; return true;
}
