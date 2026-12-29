/** What a prescriber still has to answer (MED): the pharmacist's questions about a prescription, and medicines about to run out. The one
 *  part both the clinic tablet and the pharmacy screen draw, so a doctor answers wherever they are. A page's words start with ma_. */
import { alertNoteHtml } from "./alertcard.js";
export const maCount = (P) => P.questions().length + P.refills().length;
/** One card for each: what was asked, by whom, and the two answers. A reason is always written down when it stops or goes on after a warning. */
export function medAskHtml(P, o) {
    const { t, esc } = o, box = (id) => `<label class="field" for="f_ma_${esc(id)}"><span>${esc(t("ma_answer"))}</span><input id="f_ma_${esc(id)}" data-field="ma_${esc(id)}" value="${esc(o.typed(`ma_${id}`))}" placeholder="${esc(t("ma_answer_hint"))}" aria-label="${esc(t("ma_answer"))}" maxlength="200" autocomplete="off"></label>`;
    const card = (id, title, sub, warn, yes, no, a) => `<section class="card" aria-label="${esc(title)}"><h3>${esc(title)}</h3><p class="sub">${esc(sub)}</p>${warn.length ? alertNoteHtml(t, { word: "please_check", text: o.warn(warn), how: t("ma_why") }) : ""}${box(id)}<div class="acts"><button class="primary" data-act="${a}yes:${esc(id)}" data-saves>${esc(yes)}</button><button class="secondary" data-act="${a}no:${esc(id)}" data-saves>${esc(no)}</button></div></section>`;
    return P.questions().map((r) => card(r.id, `${o.name(r.p)} · ${r.item} · ${o.num(r.left)}`, `${o.who(r.asked.by)}: ${r.asked.why}`, P.M.news(r), t("ma_go"), t("ma_stop"), "maq")).join("")
        + P.refills().map((r) => card(r.id, `${o.name(r.p)} · ${r.item} · ${o.num(r.qty)}`, t("ma_ending"), P.M.check(r.p, r.item, r.id).warnings, t("ma_again"), t("ma_not_again"), "mar")).join("");
}
/** Runs a button of medAskHtml. Null when the act is not one of them; otherwise whether it is done, or the box that needs words. */
export function medAskAct(P, by, a, typed) {
    const m = /^ma([qr])(yes|no):(.+)$/.exec(a);
    if (!m)
        return null;
    const id = m[3], why = typed(`ma_${id}`).trim(), r = m[1] === "q" ? P.answer(by, id, m[2] === "yes", why) : P.answerAgain(by, id, m[2] === "yes", why || undefined);
    return r.ok ? { done: true } : r.why === "reason" || r.why === "warning" ? { need: `ma_${id}` } : { gone: true };
}
