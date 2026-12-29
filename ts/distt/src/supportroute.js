/** LynkSupport's routing: right person, first time (SUPPORT, owner locked 2026-12-25). The rules live only in catalog/support.v1.json;
 *  core/support_route.py is the reference and contract/vectors/support-route.v1.json proves both agree. A ticket is offered only to
 *  someone who has the skill and the right to solve its issue; being free is never enough. Names here start with sr. */
import { SUPPORT_RULES, SUPPORT_REGIONS } from "./support.generated.js";
const SRR = SUPPORT_RULES.routing;
export const srIssue = (id) => (id ? SRR.issues.find((i) => i.id === id) : undefined);
export const srFamily = (service) => Object.entries(SRR.families).find(([, s]) => s.includes(service))?.[0];
export const srRegion = (country) => Object.entries(SUPPORT_REGIONS).find(([, list]) => (` ${list} `).includes(` ${country} `))?.[0] ?? null;
/** What a helper must have: the issue's skill, else the topic's, else the service family's (or the topic's own name), and a right. */
export function srNeeds(topic, service = "", issue) {
    const i = srIssue(issue);
    return { skill: i?.skill || SRR.topic_skill[topic] || srFamily(service) || topic, right: i?.right ?? null };
}
/** Skill and right, and none of the people a ticket is closed to. */
export function srCanSolve(t, h) {
    if (t.about?.includes(h.id) || t.account === h.id || h.knows?.includes(t.account))
        return false;
    if (t.fresh && !h.refreshed?.includes(t.fresh))
        return false;
    if (h.skills === undefined ? h.desk !== t.desk : !h.skills.includes(t.skill))
        return false;
    return !t.right || h.rights === undefined || h.rights.includes(t.right);
}
/** The helper and the step that found them; no helper and "lead" when nobody can solve it now. */
export function srChoose(t, helpers) {
    const ok = helpers.filter((h) => srCanSolve(t, h));
    if (ok.length === 0)
        return { helper: null, step: "lead" };
    if (t.before && ok.some((h) => h.id === t.before))
        return { helper: t.before, step: "same_helper" };
    const speak = ok.filter((h) => h.langs.includes(t.lang));
    const steps = [["country", speak.filter((h) => !!h.country && h.country === t.country)], ["region", speak.filter((h) => !!h.region && h.region === t.region)], ["any_country", speak], ["translation", ok]];
    const [step, some] = steps.find(([, x]) => x.length > 0);
    const best = [...some].sort((a, b) => a.load - b.load || (t.hard ? (a.hard ?? 0) - (b.hard ?? 0) : 0) || (b.wins_bp ?? 0) - (a.wins_bp ?? 0) || a.last - b.last || (a.id < b.id ? -1 : 1))[0];
    return { helper: best.id, step };
}
export function srOrder(a, b) {
    const L = SUPPORT_RULES.levels, s = (x) => SRR.stops.indexOf(x.stops ?? "question");
    return Number(b.fast) - Number(a.fast) || Number(b.risk) - Number(a.risk) || (a.risk ? a.promise - b.promise : 0) || L.indexOf(b.level) - L.indexOf(a.level) || s(a) - s(b) || a.asked - b.asked || a.n - b.n;
}
