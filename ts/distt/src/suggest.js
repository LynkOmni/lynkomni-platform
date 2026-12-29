// Suggested connections (owner, locked 2026-12-16; catalog/suggest.v1.json, master blueprint section 113).
// The port of core/suggest.py; contract/vectors/suggest.v1.json proves they agree (tools/suggest_vectors.py).
// A card is shown only from a real product link, at a calm moment, from counts of the person's own work.
import { SUGGEST, SUGGEST_KIND, SUGGEST_LINKS } from "./suggest.generated.js";
const CAPS = SUGGEST.caps;
const has = (list, v) => !!v && !!list && list.includes(v);
export function sgLinksFor(service) {
    const out = [];
    for (const l of SUGGEST_LINKS) {
        if (l.from === service)
            out.push({ id: l.id, journey: l.journey, other: l.to });
        else if (l.to === service)
            out.push({ id: l.id, journey: l.journey, other: l.from });
    }
    return out;
}
function sgCmp(a, b) {
    const ka = [a.in_plan ? 0 : 1, -a.value, a.journey ? 0 : 1];
    const kb = [b.in_plan ? 0 : 1, -b.value, b.journey ? 0 : 1];
    for (let i = 0; i < 3; i++) {
        const x = ka[i] ?? 0, y = kb[i] ?? 0;
        if (x !== y)
            return x - y;
    }
    return a.link < b.link ? -1 : a.link > b.link ? 1 : 0;
}
const ONLY_FOR = SUGGEST.only_for ?? {};
/** Whether a product is suggested to this kind of workspace (improvement 5); no kind means no limit. */
export const sgFits = (other, kind) => !kind || !(other in ONLY_FOR) || (ONLY_FOR[other] ?? []).includes(kind);
export function sgCandidates(service, on, counts, inPlan = [], moment = "after_save", kind = null) {
    const best = new Map();
    for (const l of sgLinksFor(service)) {
        if (on.includes(l.other) || !sgFits(l.other, kind))
            continue;
        const value = Math.trunc(counts[l.id] ?? 0);
        if (moment !== "first_open" && value < CAPS.min_pattern)
            continue;
        if (moment === "first_open" && kind && value <= 0 && !(SUGGEST_KIND[kind] ?? []).includes(l.other))
            continue;
        const card = { link: l.id, from: service, to: l.other, value, in_plan: inPlan.includes(l.other), journey: l.journey };
        const was = best.get(l.other);
        if (!was || sgCmp(card, was) < 0)
            best.set(l.other, card);
    }
    return [...best.values()].sort(sgCmp);
}
export function sgMayShow(ctx) {
    if (!has(SUGGEST.moments, ctx.moment))
        return "moment";
    if (has(SUGGEST.protected_screens, ctx.screen))
        return "protected";
    if (has(SUGGEST.never_audience, ctx.audience))
        return "audience";
    if (ctx.person_off || ctx.owner_off)
        return "off";
    if (has(ctx.off_roles, ctx.role))
        return "off";
    if (!has(SUGGEST.who_sees, ctx.role))
        return has(SUGGEST.who_sends_to_owner, ctx.role) ? "send_to_owner" : "role";
    if (ctx.moment !== "asked" && ((ctx.shown_today ?? 0) >= CAPS.per_day || (ctx.shown_week ?? 0) >= CAPS.per_week))
        return "cap";
    return "yes";
}
export function sgPick(service, ctx, on, counts, inPlan = [], state = {}) {
    const why = sgMayShow(ctx);
    if (why !== "yes")
        return { card: null, why };
    if (has(state.off_services, service))
        return { card: null, why: "off" };
    const today = Math.trunc(ctx.today ?? 0);
    for (const c of sgCandidates(service, on, counts, inPlan, ctx.moment, ctx.kind ?? null)) {
        const o = c.to;
        if (has(state.never, o) || has(state.off_services, o))
            continue;
        if ((state.declined?.[o] ?? 0) >= CAPS.decline_limit && ctx.moment !== "asked")
            continue;
        if ((state.remind_until?.[o] ?? 0) > today)
            continue;
        if (ctx.moment === "first_open" && has(state.asked_on_open, o))
            continue;
        return { card: { ...c, lite: !!ctx.lite }, why: "yes" };
    }
    return { card: null, why: "none" };
}
const sorted = (xs) => [...new Set(xs)].sort();
export function sgChoose(state, other, choice, today = 0, days) {
    if (!SUGGEST.choices.includes(choice))
        throw new Error(choice);
    const s = {
        declined: { ...(state.declined ?? {}) }, never: sorted(state.never ?? []), remind_until: { ...(state.remind_until ?? {}) },
        tried: sorted(state.tried ?? []), off_services: sorted(state.off_services ?? []), asked_on_open: sorted(state.asked_on_open ?? []),
    };
    if (choice === "not_now")
        s.declined[other] = (s.declined[other] ?? 0) + 1;
    else if (choice === "never")
        s.never = sorted([...s.never, other]);
    else if (choice === "remind_later")
        s.remind_until[other] = Math.trunc(today) + Math.max(1, Math.min(Math.trunc(days || 1), CAPS.remind_days_max));
    else if (choice === "try") {
        s.tried = sorted([...s.tried, other]);
        delete s.declined[other];
    }
    return s;
}
/** LynkAssist's honest answer to "should I connect this?": "on", "yes" from the person's own numbers, or "not_yet". */
export function sgAdvise(service, other, on, counts) {
    if (on.includes(other))
        return "on";
    let best = 0;
    for (const l of sgLinksFor(service))
        if (l.other === other)
            best = Math.max(best, Math.trunc(counts[l.id] ?? 0));
    return best >= CAPS.min_pattern ? "yes" : "not_yet";
}
