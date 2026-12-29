/** NOTICE outside LynkOmni's own screen (owner 2026-12-25, points 9 to 22 and 54 to 60): the device's top bar, its locked screen, live
 *  lines, the count on the icon, installing, and notification health. The port of core/notice.py on catalog/notice.v1.json outside,
 *  install and health; contract/vectors/notice.v1.json proves the two agree. The browser's own notifications are used: free for
 *  LynkOmni, and what is sent through them is locked end to end, so no browser maker can read it. */
import { NOTICE_OUT, NOTICE_PERSON } from "./notice.generated.js";
import { MESSAGES } from "./parts.generated.js";
import { mayShowPopup, noticeFamily, noticeLevel, presentNotice } from "./notice.js";
export const matterOf = (kind, record = null) => (record ? `r:${record}` : `k:${kind}`);
export function outsideLine(kind, record = null, where = "closed", o = {}) {
    const p = presentNotice(kind, where, o), danger = p.family === "danger";
    return { tag: matterOf(kind, record), words: p.words, silent: p.sound === null || o.soundPlays === true || (o.again === true && !danger), ring_again: o.again === true && danger,
        stay: NOTICE_OUT.outside.stay_for.includes(p.family), actions: p.actions };
}
/** The count on the icon: matters nobody has seen that somebody must or may act on. */
export function iconCount(lines) {
    const o = NOTICE_OUT.outside;
    return Math.min(o.badge_most, new Set(lines.filter((l) => !l.seen && o.badge_for.includes(noticeFamily(l.kind)) && noticeLevel(l.kind) !== "passive").map((l) => matterOf(l.kind, l.record ?? null))).size);
}
export function liveLine(tracker, step, steps, now, updated, overAt = null) {
    const v = NOTICE_OUT.outside.live;
    if (!v.kinds.includes(tracker) || steps < 2 || step < 0 || step >= steps || (overAt !== null && now >= overAt + v.over_min * 60))
        return null;
    return { at: step + 1, of: steps, pct: overAt !== null ? 100 : Math.floor((step * 100) / (steps - 1)), stale: overAt === null && now > updated + v.stale_min * 60, over: overAt !== null };
}
export function installWay(browser, canPrompt = false, standalone = false) {
    if (standalone)
        return "none";
    if (canPrompt)
        return "button";
    return (Object.entries(NOTICE_OUT.install.way_for).find(([, bs]) => bs.includes(browser))?.[0] ?? "menu");
}
export function installOffer(browser, weak, canPrompt, standalone, now, f = {}) {
    const i = NOTICE_OUT.install, way = installWay(browser, canPrompt, standalone);
    if (way === "none")
        return null;
    if (!f.opened && (f.shared || f.reading || !i.offer_on_roles.includes(f.role ?? "person") || !((f.visits ?? 1) >= i.after_visits || (f.ordered && i.or_after_order))))
        return null;
    if (mayShowPopup("install", { screen: f.screen ?? null, busy: f.busy ?? null, asked: f.opened ?? false, askedThisVisit: f.asked_this_visit ?? 0, said: f.said ?? [], now }) !== "show")
        return null;
    return weak ? { way, app: "lite", other: "full", why: weak } : { way, app: "full", other: "lite", why: null };
}
export function switchOffer(installed, weakDays) {
    const n = NOTICE_OUT.install.switch.days, last = weakDays.slice(-n);
    if (last.length < n)
        return null;
    return installed === "full" && last.every(Boolean) ? "lite" : installed === "lite" && !last.some(Boolean) ? "full" : null;
}
export function healthOf(supported, allowed, needsInstall, sound, lastArrived, now) {
    const h = NOTICE_OUT.health, arrives = lastArrived === null || now - lastArrived > h.quiet_after_days * 86400 ? "unsure" : "ok";
    const out = { can: supported || needsInstall ? "ok" : "fix", installed: needsInstall ? "fix" : "ok", allowed: allowed === "granted" ? "ok" : allowed === null ? "unsure" : "fix", sound, arrives };
    return h.order.map((k) => [k, out[k]]);
}
export const firstFix = (c) => c.find(([, s]) => s === "fix")?.[0] ?? null;
const ntHas = (list, x) => list.includes(x);
export function wantedKind(kind, much = "everything") {
    const f = noticeFamily(kind);
    if (ntHas(NOTICE_PERSON.important_families, f) || much === "everything")
        return f === "danger" || f === "security" || much !== "danger";
    return much === "important" && ntHas(NOTICE_PERSON.important_priorities, MESSAGES.kinds[kind]?.priority ?? "normal");
}
export function inQuiet(times, weekday, minute) {
    const i = times.findIndex((q) => (q.from < q.to && q.days.includes(weekday) && q.from <= minute && minute < q.to) || (q.from > q.to && ((q.days.includes(weekday) && minute >= q.from) || (q.days.includes((weekday + 6) % 7) && minute < q.to))));
    return i < 0 ? null : i;
}
export function ringsNow(kind, much, times, weekday, minute, onShift = null, onCall = false) {
    const f = noticeFamily(kind);
    if (f === "danger" || f === "security")
        return "ring";
    if (!wantedKind(kind, much))
        return "chosen";
    if (inQuiet(times, weekday, minute) !== null)
        return "quiet";
    return onShift === false && !onCall && ntHas(NOTICE_PERSON.off_shift_holds, f) ? "off_shift" : "ring";
}
/** One line for one cause: many devices of one place at once, or very many alike; danger is never folded as a storm. */
export function foldFacts(facts) {
    const c = NOTICE_PERSON.cause, st = NOTICE_PERSON.storm, used = new Set(), out = [];
    for (const f of facts) {
        if (used.has(f.id))
            continue;
        const near = facts.filter((x) => !used.has(x.id) && x.place === f.place && x.at >= f.at && x.at - f.at <= c.within_s), devices = near.filter((x) => x.device), alike = near.filter((x) => x.kind === f.kind && x.at - f.at <= st.within_s);
        const line = f.device && new Set(devices.map((x) => x.device)).size >= c.least ? { ids: devices.map((x) => x.id), why: "cause" } : alike.length >= st.least && noticeFamily(f.kind) !== "danger" ? { ids: alike.map((x) => x.id), why: "storm" } : { ids: [f.id], why: "one" };
        line.ids.forEach((i) => used.add(i));
        out.push(line);
    }
    return out;
}
/** The browser's kind for the install steps and the permission help only; never for how a screen looks (that is the device's shape). */
export function browserKind(b) {
    const ua = b.ua, ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && b.touch > 1);
    if (ios)
        return /CriOS|FxiOS|EdgiOS|OPT\//.test(ua) ? "ios_other" : "ios_safari";
    if (/Android/.test(ua))
        return /SamsungBrowser/.test(ua) ? "samsung" : /Firefox/.test(ua) ? "android_firefox" : /Chrome/.test(ua) ? "android_chrome" : "android_other";
    if (/Edg\//.test(ua))
        return "desktop_edge";
    if (/Firefox/.test(ua))
        return "desktop_firefox";
    if (/Chrome\//.test(ua))
        return "desktop_chrome";
    return /Macintosh/.test(ua) && /Safari/.test(ua) ? "mac_safari" : "desktop_other";
}
export function browserHere() {
    const n = (typeof navigator === "undefined" ? { userAgent: "", maxTouchPoints: 0 } : navigator);
    let alone = n.standalone === true;
    try {
        alone ||= matchMedia("(display-mode: standalone)").matches;
    }
    catch { /* a browser that cannot say */ }
    return { ua: n.userAgent ?? "", touch: n.maxTouchPoints ?? 0, standalone: alone };
}
/** Whether this browser can show notifications at all, whether the person allowed them, and whether an iPhone needs the Home Screen first. */
export function outsideHere(b = browserHere()) {
    const N = globalThis.Notification, ios = browserKind(b).startsWith("ios_");
    return { supported: N !== undefined, allowed: N ? (N.permission === "granted" ? "granted" : N.permission === "denied" ? "denied" : "ask") : null, needsInstall: ios && !b.standalone && N === undefined };
}
/** Asked only after LynkOmni's own card (ts/src/permissions.ts AccessGate), by the person's tap. */
export async function askOutside() {
    const N = globalThis.Notification;
    if (!N)
        return null;
    try {
        const p = await N.requestPermission();
        return p === "granted" ? "granted" : p === "denied" ? "denied" : "ask";
    }
    catch {
        return null;
    }
}
/** What the browser gets for one line. words: already chosen for the lock-screen rule by the caller (hidden, neutral, level or full);
 *  address: the exact record inside LynkOmni; only its path travels, never an outside address. */
export function outsideOptions(l, w, o) {
    if (!o.address.startsWith("/") || o.address.startsWith("//"))
        throw new Error("only an address inside LynkOmni");
    return { body: w.body, tag: l.tag, renotify: l.ring_again, silent: l.silent && !l.ring_again, requireInteraction: l.stay, timestamp: o.at, lang: o.lang ?? "en", dir: o.rtl ? "rtl" : "ltr", ...(o.icon ? { icon: o.icon, badge: o.icon } : {}),
        data: { address: o.address, ways: Object.fromEntries(l.actions.map((a) => [a.id, a.way])) }, actions: l.actions.map((a) => ({ action: a.id, title: o.labels?.[a.id] ?? "" })).filter((a) => a.title) };
}
/** Shows a line, or moves the one of the same matter on. False when this browser cannot (the bell, email and tab count take over). */
export async function showOutside(reg, l, w, o) {
    if (!reg || l.words === "none")
        return false;
    const opt = outsideOptions(l, w, o);
    if (new TextEncoder().encode(JSON.stringify([w.title, opt])).length > NOTICE_OUT.outside.bytes_most)
        return false;
    try {
        await reg.showNotification(w.title, opt);
        return true;
    }
    catch {
        return false;
    }
}
/** Takes back what is over, read elsewhere or no longer true; with no tags, everything (Lock everything, sign out). */
export async function takeBackOutside(reg, tags = null) {
    if (!reg)
        return 0;
    const all = (await reg.getNotifications()).filter((n) => tags === null || tags.includes(n.tag));
    all.forEach((n) => n.close());
    return all.length;
}
/** The count on the icon where the device has one, and always in the tab's own title: "(3) LynkOmni". */
let ntTitle = null;
export function showCount(n) {
    const nav = (typeof navigator === "undefined" ? {} : navigator);
    try {
        void (n > 0 ? nav.setAppBadge?.(n) : nav.clearAppBadge?.())?.catch(() => undefined);
    }
    catch { /* no count on this icon */ }
    if (typeof document === "undefined")
        return;
    const plain = document.title.replace(/^\(\d+\+?\) /, "");
    if (ntTitle !== plain)
        ntTitle = plain;
    document.title = n > 0 ? `(${n >= NOTICE_OUT.outside.badge_most ? `${NOTICE_OUT.outside.badge_most}+` : n}) ${ntTitle}` : ntTitle;
}
