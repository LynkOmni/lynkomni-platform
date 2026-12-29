/** LynkAssist beside the people who check (CHECK UPDATE, blueprint 117; the TypeScript port of core/checkcases.py explain and draft_flow):
 *  what a reviewer is told about an open check, and a drafted flow. Never a yes or a no, a score or a guess about a person; a draft is kept
 *  only when somebody saves it. Words live in web/check (prefix kh_). */
import { CHECKS_REG } from "./checks.generated.js";
const KH_REG = CHECKS_REG.cases, KH = CHECKS_REG.helper;
const KH_LOOK = KH.look;
const KH_NEED = KH.needs;
/** In the order the reference adds them. */
export const KH_NEEDS = ["money", "children", "drives", "homes"].filter((n) => n in KH_NEED);
export const khNeedsFor = (template) => KH.needs_for.includes(template);
const KH_STEP = new Map(KH_REG.steps.map((s) => [s.id, s]));
export function khExplain(steps, signs, disputed = false, have = 0) {
    if (steps.some(([x]) => !KH_STEP.has(x)) || signs.some((s) => !KH_REG.signs.includes(s)))
        throw new Error("unknown step or sign");
    const careful = (x) => !!KH_STEP.get(x)?.sensitive;
    const why = (x, r) => (r === "waiting" ? "waiting" : r === "not_passed" ? "said_no" : careful(x) ? "sensitive" : "unclear");
    const people = steps.some(([x, r]) => careful(x) && (r === "please_check" || disputed)) ? KH_REG.review.sensitive_people : 1;
    return { clear: steps.filter(([, r]) => r === "passed").map(([x]) => x), open: steps.filter(([, r]) => r !== "passed").map(([x, r]) => ({ step: x, why: why(x, r), look: KH_LOOK[x] })),
        signs: KH_REG.signs.filter((s) => signs.includes(s)), level: KH_REG.levels[Math.min(new Set(signs).size, 2)], disputed, people, left: Math.max(people - have, 0) };
}
export function khDraft(template, needs = [], levels = false) {
    const base = KH_REG.templates[template];
    if (!base || needs.some((n) => !(n in KH_NEED)) || (needs.length && !khNeedsFor(template)))
        throw new Error("unknown choice");
    const steps = [...base], high = [], why = {};
    for (const n of KH_NEEDS.filter((x) => needs.includes(x))) {
        for (const x of KH_NEED[n].steps)
            if (!steps.includes(x)) {
                steps.push(x);
                why[x] = n;
            }
        if (levels)
            for (const x of KH_NEED[n].high)
                if (!steps.includes(x) && !high.includes(x)) {
                    high.push(x);
                    why[x] = n;
                }
    }
    return { steps, ...(high.length ? { more: { high } } : {}), why, law: [...steps, ...high].filter((x) => KH_STEP.get(x)?.law) };
}
const khEsc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** The explanation as the reviewer reads it: always labelled, always ending with the people who decide. */
export function khToldHtml(t, icon, x) {
    const line = (a, b = "") => `<li>${khEsc(a)}${b ? ` <span class="note">${khEsc(b)}</span>` : ""}</li>`, step = (s) => t(`mc_s_${s}`);
    const lines = [x.disputed ? line(t("kh_dispute")) : "", ...x.open.map((o) => line(t(`kh_${o.why}`, { step: step(o.step) }), o.why === "waiting" ? "" : t(`kh_look_${o.look}`))),
        ...x.signs.map((s) => line(`${t(`kd_sg_${s}`)}:`, t(`kh_sg_${s}`))), x.clear.length ? line(t("kh_clear", { steps: x.clear.map(step).join(" · ") })) : "", x.left ? line(t("kh_left", { n: x.left })) : ""];
    return `<div class="kh-told" role="status"><p class="of-sample">${icon("ui-info")}<span>${khEsc(t("kh_label"))}</span></p><ul>${lines.join("")}</ul></div>`;
}
