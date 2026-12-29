/** Which LynkRian model answers: the port of core/rian_choice.py. The smallest that can, on the customer's own machines first; what
 *  counts, the meter, the owner's controls, the ceiling and the off switches; and the check of every figure before it is shown. Rules:
 *  catalog/rian-choice.v1.json; cases: contract/vectors/rian-choice.v1.json (python3 tools/rian_choice_vectors.py). */
import { RIAN_CHOICE } from "./rianchoice.generated.js";
import { riMarks, riNumber, riNumbersIn, riPlain, riSame, riShown, riSpaces, riWorkOut } from "./rian.js";
const RCP = RIAN_CHOICE.plans, rcHolds = (plan, name) => RCP[plan].controls.includes(name);
/** off: ["all", "model:volt", "lang:sw", "country:RW", "skill:document"]. Zap is never off. */
export const rcOff = (off, model, a) => model !== "zap" && ["all", `model:${model}`, `lang:${a.lang}`, `country:${a.country}`, `skill:${a.kind}`].some((x) => off.includes(x));
/** The owner sets one control, only where the plan holds it. */
export function rcControl(rules, plan, role, name, value) {
    if (role !== "owner")
        return { ok: false, why: "role" };
    if (!rcHolds("max", name))
        return { ok: false, why: "unknown" };
    if (!rcHolds(plan, name))
        return { ok: false, why: "plan" };
    const fits = name === "on" ? typeof value === "boolean" : name === "person_day" ? value === null || Number.isInteger(value) && value >= 0 : Array.isArray(value) && value.every((v) => typeof v === "string");
    if (!fits)
        return { ok: false, why: "value" };
    rules[name] = value;
    return { ok: true };
}
/** Why the owner's controls refuse this person this subject, or null. */
export function rcControlled(rules, plan, p, kind) {
    const has = (n) => rcHolds(plan, n);
    if (has("on") && rules.on === false)
        return "off_by_owner";
    if (p.role === "owner")
        return null;
    if (has("roles_off") && rules.roles_off?.includes(p.role) || has("branches_off") && rules.branches_off?.includes(p.branch))
        return "not_for_you";
    if (has("subjects_off") && rules.subjects_off?.includes(kind))
        return "not_this_subject";
    return has("person_day") && rules.person_day != null && p.today >= rules.person_day ? "your_day_is_used" : null;
}
/** Who answers, where, and whether it counts; on "stop" Zap's next steps are shown with why. */
export function rcChoose(a, n) {
    const out = (d, model = null, place = null, counts = false, why = null) => ({ do: d, model, place, counts, why }), stop = (why) => out("stop", null, null, false, why);
    if (a.zap === "sure" && !a.crux)
        return out("answer", "zap", "device");
    const plan = RCP[n.plan], why = rcControlled(n.rules, n.plan, n.person, a.kind);
    if (why)
        return stop(why);
    if (a.pages > plan.pages)
        return stop("too_long");
    if (!a.crux && RIAN_CHOICE.kinds[a.kind] === "flex" && !a.unsure.includes("flex") && a.pages <= RIAN_CHOICE.flex_pages_max && n.flex.includes(a.lang) && !rcOff(n.off, "flex", a))
        return out("answer", "flex", "device");
    const model = a.crux ? "crux" : "volt";
    if (n.only_here)
        return stop("only_here");
    if (rcOff(n.off, model, a))
        return stop("paused");
    if (!n.volt.includes(a.lang))
        return stop("language");
    if (a.unsure.includes(model))
        return stop("unsure");
    const place = RIAN_CHOICE.own_places.find((p) => n.own[p]?.includes(model) && plan.own_computers !== 0);
    if (place)
        return out("answer", model, place);
    if (!n.online)
        return stop("offline");
    if (!n.server.includes(model))
        return stop("busy");
    if (model === "volt" && n.used.volt_day >= plan.volt_day)
        return stop("day_used");
    if (model === "crux" && n.used.crux_month >= plan.crux_month && n.pack < 1)
        return stop(plan.crux_month ? "month_used" : "plan");
    if (n.plan === "free" && (n.ceiling.limit === null || n.ceiling.used >= n.ceiling.limit))
        return stop("free_paused");
    return !a.clear && !a.asked_back ? out("ask_back", model, "lynkomni_server") : out("answer", model, "lynkomni_server", true);
}
// ---- the meter ----
export const rcNewMeter = () => ({ day: null, volt_day: 0, month: null, crux_month: 0, pack: 0, seen: [] });
function rcRoll(m, day) { if (m.day === null || day > m.day) {
    m.day = day;
    m.volt_day = 0;
} if (m.month === null || day.slice(0, 7) > m.month) {
    m.month = day.slice(0, 7);
    m.crux_month = 0;
} }
/** Counts one answered question on LynkOmni's server, once; Crux takes the plan's own first, then the extra ones. */
export function rcCount(m, plan, id, model, answered, day) {
    rcRoll(m, day);
    if (!answered || m.seen.includes(id) || model !== "volt" && model !== "crux")
        return false;
    m.seen = [...m.seen, id].slice(-RIAN_CHOICE.meter.seen_max);
    if (model === "volt")
        m.volt_day++;
    else if (m.crux_month < RCP[plan].crux_month)
        m.crux_month++;
    else
        m.pack = Math.max(0, m.pack - 1);
    return true;
}
export function rcMeter(m, plan, day) {
    rcRoll(m, day);
    const row = (what, used, limit, renews) => ({ what, used, limit, left: Math.max(0, limit - used), renews, notice: used * 10000 >= limit * RIAN_CHOICE.meter.notice_bp });
    return [row("volt", m.volt_day, RCP[plan].volt_day, "day"), ...(RCP[plan].crux_month ? [row("crux", m.crux_month, RCP[plan].crux_month, "month")] : []), ...(m.pack ? [{ what: "crux_extra", used: null, limit: null, left: m.pack, renews: null, notice: false }] : [])];
}
// ---- every figure, before it is shown ----
/** What a model wrote between the braces: a clean sum, or one with its thousands marks, its currency or its own result after "=" still in it. */
function rcSumIn(text, known, allowed, decimal) {
    const clean = riWorkOut(text, known, allowed);
    if (clean)
        return { v: clean, unit: "" };
    let t = text.split("=")[0].replace(/(?<=[0-9\s)])[xX×](?=[0-9\s(])/g, "*").replace(/÷/g, "/").replace(/[−–]/g, "-");
    const W = /\p{L}+/gu;
    const names = (t.replace(/F[0-9]+/g, " ").match(W) ?? []).filter((w) => w !== "up" && w !== "down");
    if (new Set(names).size > 1)
        return null;
    t = t.replace(W, (w) => (["up", "down", "F"].includes(w) ? w : " ")).replace(/[0-9](?:[0-9.,'’\u00a0\u202f ]*[0-9])?/g, (m) => { const n = riNumber(m, decimal); return n ? riPlain(n) : m; });
    const v = riWorkOut(t.trim(), known, allowed);
    return v ? { v, unit: names[0] ?? "" } : null;
}
/** A worked-out figure written the way the sources write theirs: 1176000 as 1,176,000 beside 28,000. */
export function rcWritten(v, sources, decimal = ".") {
    const [whole, part] = riShown(v).text.split(".");
    let mark = "";
    for (const s of sources)
        for (const m of s.text.matchAll(/(?<![0-9.,])[0-9]{1,3}([,.'\u2019\u00a0\u202f ])[0-9]{3}(?![0-9])/g))
            if (!mark && m[1] !== decimal)
                mark = m[1];
    const other = mark ? new RegExp(`[0-9][${mark}][0-9]{2}[${mark}][0-9]{3}`) : null, group = mark && whole.replace("-", "").length > 3 && !sources.some((s) => other.test(s.text));
    return (group ? whole.replace(/(?<=[0-9])(?=(?:[0-9]{3})+$)/g, mark) : whole) + (part ? decimal + part : "");
}
/** Works out the sums a model wrote between double braces and looks up every other figure and quote in the sources the answer stands on. */
export function rcCheck(text, sources, subject, known = {}, decimal = ".") {
    const stands = sources.map((s) => ({ name: s.name, has: riNumbersIn(s.text, decimal), flat: riMarks(riSpaces(s.text)) })), allowed = stands.flatMap((s) => s.has), SUM = /\{\{([^{}]*)\}\}/g;
    let bad = false;
    const worked = [];
    const show = text.replace(SUM, (_, s) => { const r = rcSumIn(s, known, [...allowed, ...worked], decimal); if (!r) {
        bad = true;
        return "";
    } worked.push(r.v); return rcWritten(r.v, sources, decimal) + (r.unit ? " " + r.unit : ""); });
    const left = text.replace(SUM, " ").replace(/^\s*[0-9]{1,2}[.)]\s+/gm, "");
    const figures = riNumbersIn(left, decimal).map((v) => ({ value: riShown(v).text, from: [...stands.filter((s) => s.has.some((x) => riSame(x, v))).map((s) => s.name), ...(worked.some((x) => riSame(x, v)) ? ["sum"] : [])] }));
    const quotes = [...left.matchAll(/"([^"]{3,})"|“([^”]{3,})”|«([^»]{3,})»/g)].map((m) => { const q = riMarks(riSpaces((m[1] ?? m[2] ?? m[3]))).replace(/^[ .,;:]+|[ .,;:]+$/g, ""); return { value: q, from: stands.filter((s) => s.flat.includes(q)).map((s) => s.name) }; });
    const loose = [...figures, ...quotes].some((x) => !x.from.length);
    if (bad || loose && RIAN_CHOICE.check.strict.includes(subject))
        return { show: null, state: "held", figures, quotes };
    return { show, state: loose ? "not_checked" : "checked", figures, quotes };
}
