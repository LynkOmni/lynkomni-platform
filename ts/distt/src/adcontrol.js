/** Who may do what with adverts, a second person for big money, and a business's own rules (LynkAds; build section 12): the TypeScript twin of
 *  core/ad_control.py, checked against contract/vectors/ad-control.v1.json. Whole US cents. */
import { AD_FORMATS } from "./adformats.generated.js";
import { adtAt } from "./adresults.js";
export const AD_CONTROL = AD_FORMATS.control;
export function adMay(role, act) {
    if (!AD_CONTROL.roles.includes(role) || role === "reader")
        return "no";
    if (act === "pause" || act === "stop" || act === "draft")
        return "yes";
    if (role === "maker")
        return act === "start" || act === "budget" ? "ask" : "no";
    return act === "settings" && role !== "owner" ? "no" : "yes";
}
export const adNeeds = (role, more, line) => more > 0 && (adMay(role, "budget") === "ask" || (line !== null && more > line));
export const adMayDecide = (role, asker, who) => who !== asker && (role === "owner" || role === "manager");
export function adRuleWrong(r) {
    const out = [];
    if (!AD_CONTROL.if.includes(r.if))
        out.push("if");
    if (!AD_CONTROL.then.includes(r.then))
        out.push("then");
    if (!Number.isInteger(r.over) || r.over < 1)
        out.push("over");
    if (!Number.isInteger(r.days) || r.days < AD_CONTROL.days[0] || r.days > AD_CONTROL.days[1])
        out.push("days");
    return out;
}
export function adRuleHits(rule, days, first, today) {
    const a = today - rule.days;
    if (a < first)
        return false;
    let s = 0, n = 0;
    for (const k of new Set(Object.values(days).flatMap((v) => Object.keys(v)))) {
        const x = adtAt(days, k, today - 1), y = adtAt(days, k, a - 1);
        s += x[0] - y[0];
        n += x[1] - y[1];
    }
    return rule.if === "cost" ? s > rule.over * Math.max(1, n) : rule.if === "day" ? s > rule.over * rule.days : n <= 0 && s >= rule.over;
}
export function adLowered(total, spent, least) { const left = Math.floor(((total - spent) * (100 - AD_CONTROL.lower_pct)) / 100); return left < least || spent + left >= total ? null : spent + left; }
