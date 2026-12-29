/** NOTICE (owner 2026-12-25): the one controller of everything that pops up, rings or asks. The port of core/notice.py on
 *  catalog/notice.v1.json (ts/src/notice.generated.ts, `python3 tools/notice_vectors.py`); contract/vectors/notice.v1.json proves
 *  the two agree. A part that wants to show something asks here first; it works without internet and tells nobody anything. */
import { NOTICE, NOTICE_POPUPS } from "./notice.generated.js";
import { MESSAGES } from "./parts.generated.js";
const NO_ORDER = NOTICE.order;
const NO_AREA = NOTICE.areas;
const NO_SHORT = NOTICE.short;
const NO_DAY = 86400;
const noKind = (kind) => { const k = MESSAGES.kinds[kind]; if (!k)
    throw new Error(`${kind} is not in catalog/messages.v1.json`); return k; };
const noArea = (kind) => { const a = NO_AREA[noKind(kind).area]; if (!a)
    throw new Error(`${kind}: its area has no place in catalog/notice.v1.json`); return a; };
/** Where a message stands in the one order: a real-life alert is danger, whatever its area. */
export function noticeFamily(kind) {
    const k = noKind(kind), own = NOTICE.family_of[kind];
    if (own)
        return own;
    if (k.alert || (k.basis === "safety" && k.priority === "critical"))
        return "danger";
    const f = noArea(kind).family;
    if (f === "danger")
        return "security";
    if (f === "security" && (k.priority === "normal" || k.priority === "low"))
        return "waited";
    return f;
}
/** The phone makers' level, by what the message is, never higher to get attention. */
export function noticeLevel(kind) {
    const k = noKind(kind);
    if (k.alert === "sos")
        return "critical";
    if (k.priority === "critical" || k.alert || noticeFamily(kind) === "security")
        return "time_sensitive";
    if (k.priority === "low" || k.group === "daily" || k.group === "summary")
        return "passive";
    return (NO_SHORT[kind]?.level ?? "active");
}
export function noticeSound(kind) {
    if (noticeFamily(kind) === "danger")
        return "danger";
    const s = noArea(kind).sound;
    return s === "danger" ? "security" : s;
}
/** The last second a message is worth ringing for, or null (until answered). */
export function usefulUntil(kind, at, until = null) {
    if (noticeFamily(kind) === "danger")
        return null;
    const m = NO_SHORT[kind]?.min ?? NOTICE.useful_min[noKind(kind).priority] ?? null;
    const ends = [m === null ? null : at + m * 60, until].filter((x) => x !== null);
    return ends.length ? Math.min(...ends) : null;
}
export const stillUseful = (kind, at, now, until = null) => { const e = usefulUntil(kind, at, until); return e === null || now <= e; };
export function actionWay(kind, action) {
    const own = NOTICE.actions.by_kind[kind]?.[action];
    return (own ?? (NOTICE.actions.here.includes(action) ? "here" : NOTICE.actions.unlock.includes(action) ? "unlock" : "open"));
}
/** What a locked screen shows. isPrivate: the record itself is private (a clinic's booking), whatever the message's area says. */
export function lockedWords(kind, chosen = "neutral", shared = false, sharingScreen = false, isPrivate = false) {
    if (noticeFamily(kind) === "danger" && noKind(kind).alert)
        return "level";
    if (shared || chosen === "none")
        return "none";
    if (chosen === "full" && !sharingScreen && !isPrivate && !noArea(kind).sensitive)
        return "full";
    return "neutral";
}
/** How a message shows: LynkOmni open on the screen, closed while the device is in use, or the device locked. */
export function presentNotice(kind, where = "closed", o = {}) {
    const level = noticeLevel(kind), family = noticeFamily(kind), k = noKind(kind);
    const lock = lockedWords(kind, o.chosen, o.shared, o.sharingScreen, o.isPrivate);
    const shape = where === "open" ? (level !== "passive" && (k.priority === "critical" || k.priority === "high") ? "banner" : "badge")
        : where === "locked" && lock === "none" ? "badge" : level === "critical" ? "full_screen" : "top_bar";
    const actions = (k.actions ?? []).slice(0, NOTICE.actions.max).map((id) => { const w = actionWay(kind, id); return { id, way: where === "locked" && w !== "here" ? "unlock" : w }; });
    return { family, level, shape, sound: level === "passive" ? null : noticeSound(kind), words: where === "locked" ? lock : o.sharingScreen ? (family === "danger" ? "level" : "neutral") : "full", actions };
}
/** One pop-up, alone: show, wait (it comes back when the person is free) or never (only when the person opens it). */
export function mayShowPopup(family, o = {}) {
    if (!NO_ORDER.includes(family))
        throw new Error(`${family} is not in the order of catalog/notice.v1.json`);
    if (o.screen && NOTICE.protected.includes(o.screen) && !NOTICE.let_through.includes(family))
        return "wait";
    if (o.asked)
        return "show";
    if (o.busy && !NOTICE.busy[o.busy].includes(family))
        return "wait";
    if (NOTICE.asks.includes(family)) {
        const r = NOTICE.asking, said = o.said ?? [], last = said[said.length - 1];
        if (said.length >= r.never_after)
            return "never";
        if (last !== undefined && (o.now ?? 0) < last + (r.not_now_days[Math.min(said.length, r.not_now_days.length) - 1] ?? 0) * NO_DAY)
            return "wait";
        if ((o.askedThisVisit ?? 0) >= r.per_visit)
            return "wait";
    }
    return "show";
}
/** Which one of the waiting pop-ups shows now: one at a time, by the order, then the one that came first; null: nothing. */
export function pickPopup(waiting, o = {}) {
    const can = waiting.filter((w) => mayShowPopup(w.family, { ...o, ...(w.asked ? { asked: true } : {}), said: w.said ?? [] }) === "show");
    can.sort((a, b) => NO_ORDER.indexOf(a.family) - NO_ORDER.indexOf(b.family) || a.at - b.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    return can[0]?.id ?? null;
}
/** The one line shown inside LynkOmni now, of the messages that would show a banner: never two at once. */
export function bannerNow(lines, o = {}) {
    const id = pickPopup(lines.filter((l) => presentNotice(l.kind, "open").shape === "banner").map((l) => ({ id: l.nid, family: noticeFamily(l.kind), at: l.at })), o);
    return lines.find((l) => l.nid === id) ?? null;
}
export class AskDesk {
    memory;
    now;
    asked = 0;
    open = null;
    constructor(memory, now = () => Math.floor(Date.now() / 1000)) {
        this.memory = memory;
        this.now = now;
    }
    /** True when this pop-up may be drawn now; it is then the one that is open until said() or closed(). */
    ask(id, o = {}) {
        const p = NOTICE_POPUPS[id];
        if (!p)
            throw new Error(`${id} is not a pop-up of catalog/notice.v1.json`);
        if (this.open === id)
            return true;
        if (this.open !== null)
            return false;
        const fam = p.family;
        if (mayShowPopup(fam, { screen: o.screen ?? null, busy: o.busy ?? null, asked: Boolean(o.opened), askedThisVisit: this.asked, said: this.memory.get(id), now: this.now() }) !== "show")
            return false;
        if (!o.opened && NOTICE.asks.includes(fam))
            this.asked++;
        this.open = id;
        return true;
    }
    /** The person said Not now (or closed it, which is the same answer). */
    notNow(id) { this.memory.add(id, this.now()); this.closed(id); }
    closed(id) { if (this.open === id)
        this.open = null; }
}
