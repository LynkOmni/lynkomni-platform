/** Applying with more than a profile (build section 8B; claude/lynkomni-options-lynkjobs.md piece 2): work and school the person writes down, a CV
 *  made on their own device, words and a CV file for one job, asking for other times and asking to change an offer. Drawn only here, on the rules of jobslive.ts. What somebody confirmed always stands apart from what the person wrote. The way
 *  to reach the person goes only into the file they make and is never kept. Words jc_ in web/jobs. */
import { JOBS } from "./jobs.generated.js";
import type { JbFile, JbJob, JbMeet, JbOffer, JbPast, JbShares } from "./jobslive.js";
import { jbCvOk } from "./jobslive.js";
import type { JmEngines, JmLook, JmState } from "./jobsme.js";
import { juBtn, juCard, juP, juRow } from "./jobsui.js";
import type { JuLook } from "./jobsui.js";
import { jcLang, jcLine } from "./jobsgave.js";
import { uploadHtml } from "./placeholder.js";
import type { OutDoc } from "./outputs.js";

const JCV = JOBS.apply.cv;
const jcBox = (L: JuLook, id: string, key: string, box: string, value: string, hint: string, o: { area?: boolean; date?: boolean; num?: boolean } = {}): string => `<label class="jo-field" for="${id}"><span>${L.esc(L.t(key))}</span>${o.area ? `<textarea id="${id}" rows="3" data-in="jo:${box}" data-draft="jobs:${id}" placeholder="${L.esc(hint)}">${L.esc(value)}</textarea>` : `<input id="${id}" data-in="jo:${box}" value="${L.esc(value)}" placeholder="${L.esc(hint)}"${o.date ? ' type="date"' : o.num ? ' inputmode="decimal"' : ""} autocomplete="off">`}</label>`;

// ---- the person's own page ----
export function jcPast(L: JmLook, E: JmEngines, st: JmState): string {
  const p = E.S.profile(st.person); if (!p) return ""; const v = (k: string): string => st.answers[`past:${k}`] ?? "", l = p.past ?? [];
  return juCard(`<h2>${L.esc(L.t("jc_past"))}</h2>${juP(L, L.t("jc_past_why"))}${l.length ? `<ul class="jo-parts">${l.map((x, i) => `<li><span data-names="off" dir="auto">${L.esc(jcLine(L, x))}</span>${juRow([juBtn(L, `jo:pastoff:${i}`, "jf_off", "", x.what)])}</li>`).join("")}</ul>` : ""}
    ${st.more === "past" ? `<label class="jo-field" for="jcKind"><span>${L.esc(L.t("jc_kind"))}</span><select id="jcKind" data-order="fixed" data-why="most_used" data-in="jo:past:kind">${JOBS.apply.past_kinds.map((k) => `<option value="${k}"${v("kind") === k ? " selected" : ""}>${L.esc(L.t(`jc_${k}`))}</option>`).join("")}</select></label>${jcBox(L, "jcWhat", "jc_what", "past:what", v("what"), L.t("jc_what_hint"))}${jcBox(L, "jcWhere", "jf_where", "past:where", v("where"), L.t("jc_where_hint"))}<div class="jo-two">${jcBox(L, "jcFrom", "jc_from", "past:from", v("from"), "2024-03-01", { date: true })}${jcBox(L, "jcTo", "jc_to", "past:to", v("to"), "2026-08-31", { date: true })}</div>${juP(L, L.t("jc_to_why"))}${juRow([juBtn(L, "jo:pastin", "jc_add", "jo-main"), juBtn(L, "jo:more:", "jo_back")])}` : juRow([juBtn(L, "jo:more:past", "jc_more")])}`);
}
/** What was typed as one line of work or school. */
export const jcTyped = (st: JmState): JbPast => { const v = (k: string): string => (st.answers[`past:${k}`] ?? "").trim(); return { kind: v("kind") === "school" ? "school" : "work", what: v("what"), where: v("where"), from: v("from"), to: v("to") || null, words: "" }; };
export function jcMine(L: JmLook, E: JmEngines, st: JmState): string {
  if (!E.S.profile(st.person)) return "";
  return juCard(`<h2>${L.esc(L.t("jc_cv"))}</h2>${juP(L, L.t("jc_cv_why"))}${jcBox(L, "jcReach", "jc_reach", "past:reach", st.answers["past:reach"] ?? "", L.t("jc_reach_hint"))}${juP(L, L.t("jc_reach_why"))}${juRow([juBtn(L, "jo:cv:print", "jc_print"), juBtn(L, "jo:cv:pdf", "jc_pdf"), juBtn(L, "jo:cv:docx", "jc_docx")])}`);
}
/** The CV: the profile, what the person wrote and, apart from it, what others confirmed. */
export function jcDoc(L: JmLook, E: JmEngines, st: JmState): OutDoc | null {
  const p = E.S.profile(st.person); if (!p) return null; const g = E.S.gives(st.person)!, sec = (heading: string, lines: string[]): OutDoc["sections"] => (lines.length ? [{ heading, lines }] : []), own = (k: JbPast["kind"]): string[] => (p.past ?? []).filter((x) => x.kind === k).sort((a, b) => (a.from < b.from ? 1 : -1)).map((x) => jcLine(L, x));
  const sure = E.S.passport(st.person).filter((x) => !x.replaced && x.kind !== "skill").map((x) => [x.what, L.t(`jo_p_${x.kind}`), x.to ? `${L.date(x.from)} – ${L.date(x.to)}` : L.date(x.from), L.t("jo_pass_by", { who: (x.org && E.H.org(x.org)?.name) || x.by })].join(" · "));
  return { title: p.name, about: [L.country(p.country), (st.answers["past:reach"] ?? "").trim()].filter(Boolean), lang: L.lang, dir: L.dir, file: `${p.name} CV`,
    sections: [...sec(L.t("jo_me_note"), p.note ? [p.note] : []), ...sec(L.t("jc_confirmed"), sure), ...sec(L.t("jc_work"), own("work")), ...sec(L.t("jc_school"), [...own("school"), ...(p.school ? [p.school] : [])]), ...sec(L.t("jc_licence"), own("licence")), ...sec(L.t("jo_me_skills"), g.skills.map((x) => (g.proved.includes(x) ? `${x} · ${L.t("jo_proved")}` : x))), ...sec(L.t("jf_langs"), [g.langs.map((x) => jcLang(L, x, g)).join(", ")].filter(Boolean)), ...sec(L.t("jf_refs"), (g.refs ?? []).map((x) => `${x.name}, ${x.how}: ${x.words}`))] };
}

// ---- for one job ----
export function jcApply(L: JmLook, st: JmState, j: JbJob): string {
  return `${jcBox(L, "jcLetter", "jc_letter", "a:~letter", st.answers["~letter"] ?? "", L.t("jc_letter_hint"), { area: true })}${j.blind ? juP(L, L.t("jc_letter_blind")) : ""}
    ${st.cv ? `<h3>${L.esc(L.t("jc_file"))}</h3><div data-names="off">${uploadHtml(st.cv.name, 0, "queued", L.t)}</div>${juRow([juBtn(L, "jo:cvoff", "jf_off", "", st.cv.name)])}` : `<label class="jo-field" for="jcFile"><span>${L.esc(L.t("jc_file"))}</span><input id="jcFile" type="file" data-file="jo:cv" accept="${JCV.types.map((x) => `.${x}`).join()}"></label>${juP(L, L.t("jc_file_rule", { n: L.num(JCV.mb) }))}`}${j.blind && st.cv ? juP(L, L.t("jc_file_blind")) : ""}`;
}
/** A chosen file: its kind is read from its first bytes, never only from its name. The cloud looks again before it keeps it. */
export function jcChoose(st: JmState, f: JbFile, head: Uint8Array): boolean {
  const hex = [...head.slice(0, 8)].map((x) => x.toString(16).padStart(2, "0")).join(""), start = (JCV.starts as Record<string, string>)[f.name.split(".").at(-1)!.toLowerCase()]; const ok = jbCvOk(f) && !!start && hex.startsWith(start);
  st.cv = ok ? f : null; st.note = ok ? null : { ok: false, key: "jc_x_file" }; return ok;
}
/** What goes with this application beyond the profile. */
export const jcMore = (st: JmState): Pick<JbShares, "letter" | "file"> => { const w = (st.answers["~letter"] ?? "").trim(); return { ...(w ? { letter: w } : {}), ...(st.cv ? { file: st.cv } : {}) }; };
export function jcTimes(L: JmLook, st: JmState, m: JbMeet): string {
  if (m.asked !== undefined) return juP(L, L.t("jc_times_sent"), "jo-tag"); if (st.more !== `times:${m.id}`) return juRow([juBtn(L, `jo:askform:times:${m.id}`, "jc_times")]);
  return `<div class="jo-help">${jcBox(L, "jcTimes", "jc_times_words", "words", st.words, L.t("jc_times_hint"), { area: true })}${juRow([juBtn(L, `jo:asktimes:${m.id}`, "jo_send", "jo-main"), juBtn(L, "jo:more:", "jo_back")])}</div>`;
}
export function jcOffer(L: JmLook, st: JmState, o: JbOffer, j: JbJob): string {
  if (o.asked) return juP(L, L.t(o.asked.kept ? "jc_offer_kept" : "jc_offer_sent"), "jo-tag"); if (st.more !== `offer:${o.id}`) return juRow([juBtn(L, `jo:askform:offer:${o.id}`, "jc_offer")]);
  return `<div class="jo-help"><h3>${L.esc(L.t("jc_offer"))}</h3>${juP(L, L.t("jc_offer_rule", { day: L.date(o.until) }))}<div class="jo-two">${j.pay.per === "none" ? "" : jcBox(L, "jcPay", "jc_offer_pay", "past:pay", st.answers["past:pay"] ?? "", L.typed(o.amount, j.pay.currency), { num: true })}${jcBox(L, "jcStart", "jc_offer_start", "past:start", st.answers["past:start"] ?? "", o.start, { date: true })}</div>${jcBox(L, "jcWhy", "jc_offer_words", "words", st.words, L.t("jc_offer_hint"), { area: true })}${juRow([juBtn(L, `jo:askoffer:${o.id}`, "jo_send", "jo-main"), juBtn(L, "jo:more:", "jo_back")])}</div>`;
}
