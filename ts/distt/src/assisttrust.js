import { mask } from "./chat.js";
// ---- better answers --------------------------------------------------------------------------------------------------------
export function certainty(o) {
    if ((o.sources ?? 0) <= 0)
        return "dont_know";
    if (o.disagree || o.unconfirmed || o.checked === false)
        return "not_sure";
    if (o.estimate || o.missing)
        return "likely";
    return "certain";
}
/** A figure from its parts: integer minor units of one currency, added up twice in two orders; a figure that fails is never shown. */
export function work(parts) {
    const no = (why) => ({ ok: false, total: null, currency: null, checked: false, why });
    if (!parts.length)
        return no("no_records");
    const curs = new Set(parts.map((p) => p.currency));
    if (curs.size !== 1)
        return no("mixed_currencies");
    if (parts.some((p) => typeof p.minor !== "number" || !Number.isSafeInteger(p.minor)))
        return no("not_whole_minor_units");
    const vals = parts.map((p) => p.minor);
    let first = 0;
    for (const v of vals)
        first += v;
    let second = 0;
    for (let i = vals.length - 1; i >= 0; i--)
        second += vals[i];
    if (first !== second)
        return no("checks_differ");
    return { ok: true, total: first, currency: [...curs][0] ?? null, checked: true, why: "worked_out_twice" };
}
export const needsNotAdviser = (T, topic) => T.not_adviser.topics.includes(topic);
// ---- cannot be tricked -----------------------------------------------------------------------------------------------------
export function mayAct(T, source) {
    if (T.content.instruction_sources.includes(source))
        return { ok: true, why: "person" };
    return { ok: false, why: T.content.content_sources.includes(source) ? "content_not_instructions" : "unknown_source" };
}
// ---- memory with control ---------------------------------------------------------------------------------------------------
export function remember(T, C, o) {
    const m = T.memory;
    if (o.memory_on === false)
        return { keep: false, why: "memory_off" };
    if (!m.kinds.includes(o.kind) || !m.scopes.includes(o.scope) || o.scope !== o.ctx_scope)
        return { keep: false, why: "kept_apart" };
    if (mask(C, o.text, o.code_words ?? []).found.length)
        return { keep: false, why: "never_secrets" };
    if ((o.sensitive ?? []).some((s) => m.sensitive_unless_asked.includes(s)) && !o.asked)
        return { keep: false, why: "sensitive_not_asked" };
    if ((o.count ?? 0) >= m.max_items)
        return { keep: false, why: "full" };
    return { keep: true, why: "kept" };
}
export function recall(T, items, scope, role) {
    const rank = T.memory.role_rank, mine = rank[role] ?? 0;
    return items.filter((i) => i.scope === scope && (rank[i.role_min ?? "cashier"] ?? 0) <= mine).map((i) => i.id);
}
// ---- doing things safely ---------------------------------------------------------------------------------------------------
export function effectiveLimit(registerLimit, ownerLimit) {
    const vals = [registerLimit, ownerLimit].filter((v) => v !== null && v !== undefined);
    return vals.length ? Math.min(...vals) : null;
}
export function bulk(T, items) {
    const b = T.safety.bulk;
    return { sample: items >= b.from ? Math.min(b.sample, items) : items, show_all: items < b.from };
}
export function isBig(T, items = 0, amountMinor, ownerAmount) {
    const s = T.safety.second_approver;
    const limit = effectiveLimit(s.amount_over_minor, ownerAmount) ?? s.amount_over_minor;
    return items > s.items_over || (amountMinor !== undefined && amountMinor !== null && amountMinor > limit);
}
/** The first step still to do for one action, after the register's own decision. */
export function guard(T, g) {
    const items = g.items ?? 0;
    const out = (outcome, why) => ({ outcome, why, ...bulk(T, items) });
    const src = mayAct(T, g.source ?? "person");
    if (!src.ok)
        return out("content_not_instructions", src.why);
    if (g.paused)
        return out("paused", "lynkassist_actions_paused");
    if (g.role_off)
        return out("role_off", "owner_switched_off_for_role");
    const amt = g.amount_minor ?? null;
    if ((g.max_items != null && items > g.max_items) || (g.max_amount_minor != null && amt !== null && amt > g.max_amount_minor))
        return out("over_limit", "over_owner_limit");
    if (["refused", "hand_over", "ask_owner", "fresh_check"].includes(g.register_needs))
        return out("register", g.register_needs);
    if (g.cls !== null && T.safety.preview_classes.includes(g.cls) && !g.confirmed)
        return out("preview", "before_and_after_first");
    if (isBig(T, items, amt, g.owner_amount ?? null)) {
        const s = T.safety.second_approver;
        if (g.approver == null || g.approver === g.asker || !s.approver_roles.includes(g.approver_role ?? ""))
            return out("second_approver", "another_person_confirms");
    }
    if (g.practice)
        return out("practice", "nothing_real_changes");
    if (!g.register_run && g.register_needs !== "confirm")
        return out("register", g.register_needs);
    return out("run", "allowed");
}
export const planMove = (T, from, to) => (T.safety.plans.next[from] ?? []).includes(to);
export const laterOk = (T, days) => days > 0 && days <= T.safety.later.max_days;
// ---- help before being asked -----------------------------------------------------------------------------------------------
export function warning(T, check, o = {}) {
    const w = T.warnings, c = w.checks[check];
    if (!c)
        return { show: false, why: "not_registered" };
    if (w.never_in.includes(o.screen ?? "home"))
        return { show: false, why: "protected_screen" };
    if (o.told || o.fine)
        return { show: false, why: "told_once" };
    if ((o.shown_today ?? 0) >= (w.pace[o.pace ?? "normal"] ?? w.pace["normal"] ?? 5))
        return { show: false, why: "daily_limit" };
    return { show: true, why: "show", words: c.words, fix: c.fix };
}
export function askAbout(T, target, rows = 1) {
    const a = T.ask_about;
    if (!a.targets.includes(target))
        return { ok: false, why: "not_a_target" };
    if (target === "rows" && !(rows >= 1 && rows <= a.max_rows))
        return { ok: false, why: "too_many_rows" };
    return { ok: true, why: "ask" };
}
// ---- quality you can measure -----------------------------------------------------------------------------------------------
export function gate(T, before, after) {
    const worse = [];
    for (const [m, dir] of Object.entries(T.quality.metrics)) {
        const b = before[m], a = after[m];
        if (b === undefined || a === undefined)
            continue;
        if ((dir === "up" ? b - a : a - b) > T.quality.max_drop_bp)
            worse.push(m);
    }
    return { pass: !worse.length, worse };
}
export function languageReady(T, samples, solvedAloneBp, wrongBp) {
    const b = T.quality.language_bar;
    return samples >= b.min_samples && solvedAloneBp >= b.solved_alone_min_bp && wrongBp <= b.wrong_max_bp;
}
export function skillLevel(T, runs, acceptedBp, wrongBp) {
    const a = T.quality.new_skill.act_after;
    return runs >= a.runs && acceptedBp >= a.accepted_min_bp && wrongBp <= a.wrong_max_bp ? "act" : T.quality.new_skill.starts;
}
