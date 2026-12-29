/** NOTICE on a device (owner 2026-12-25, points 9 to 22): how LynkOmni's notifications look in the device's own top bar and on its locked
 *  screen, drawn on every emulator from the same rules the real ones follow (ts/src/noticeout.ts). Private by default; a shared device
 *  shows nothing personal when locked; danger shows only its level and the service. Words: nx_ in web/notice. */
import { bannerNow, noticeFamily, presentNotice } from "./notice.js";
import { iconCount, outsideLine } from "./noticeout.js";
import { lockScreen, priorityOf } from "./notify.js";
const nxEsc = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const NX_MOST = 3; // the rest is the count: a top bar is for what matters now
let nxLines = null, nxClock = null;
/** A device shell hands over its bell once; every page that has one shows the same lines outside. */
export function outsideFrom(lines, clock) { nxLines = lines; nxClock = clock ?? null; }
/** The device's own clock where it has one, so the locked screen never tells another time than the screen under it. */
export const outsideClock = (or) => nxClock ?? or;
export const outsideNotes = (t, now, all = false) => {
    const own = (nxLines?.() ?? []).filter((l) => all || !l.read && !l.acknowledged && !l.doneBy);
    return own.length ? own : [{ nid: "test", kind: "personal_reminder", title: t("nx_h_test_title"), body: t("nx_h_test_body"), at: now }];
};
/** Progress as steps and a bar, always in words too: never a position. */
export function liveHtml(l, t) {
    return `<div class="nx-live"><span>${nxEsc(l.now)}</span><progress max="100" value="${l.pct}" aria-label="${nxEsc(l.now)}"></progress><span class="nx-small">${nxEsc(t("nx_step_of", { n: l.at, m: l.of }))}${l.stale && l.from ? ` · ${nxEsc(t("nx_as_of", { time: l.from }))}` : ""}</span></div>`;
}
/** The device's own top bar or locked screen, laid over the emulator's screen. shared: a staff device; chosen: the person's own choice. */
export function outsideHtml(mode, notes, t, icon, o) {
    if (mode === "open")
        return "";
    const where = mode === "locked" ? "locked" : "closed", service = o.service ?? "LynkOmni", first = bannerNow(notes), rest = notes.filter((n) => n !== first).sort((a, b) => b.at - a.at);
    const all = first ? [first, ...rest] : rest, seen = new Set(), out = [];
    for (const n of all) {
        const l = outsideLine(n.kind, n.record ?? null, where, { chosen: o.chosen ?? "neutral", shared: o.shared && mode === "locked" });
        if (seen.has(l.tag) || presentNotice(n.kind, where).level === "passive")
            continue;
        seen.add(l.tag);
        if (l.words === "none" || out.length >= NX_MOST)
            continue;
        const plain = l.words === "full" ? n.title : lockScreen(service, "neutral", "", t, n.kind), title = o.discreet && noticeFamily(n.kind) !== "danger" ? t("nx_f_neutral") : plain;
        const acts = l.actions.map((a) => { const label = n.actions?.find((x) => x.id === a.id)?.label; return !label ? "" : a.way === "here" ? `<button type="button" class="nx-btn" data-act="nx:here:${nxEsc(n.nid)}:${nxEsc(a.id)}">${nxEsc(label)}</button>` : ""; }).join("");
        out.push(`<li class="nx-note p-${priorityOf(n.kind)}"><span class="nx-ic" aria-hidden="true">${icon("ui-bell")}</span><div class="nx-text"><p class="nx-head"><strong>${nxEsc(o.discreet ? "" : n.business ? t("nx_g_from", { business: n.business }) : service)}${n.practice ? ` · ${nxEsc(t("nx_t_practice"))}` : ""}</strong><span>${nxEsc(o.clock(n.at))}</span></p><p class="nx-title">${nxEsc(title)}</p>${l.words === "full" && n.cause ? `<p>${nxEsc(t("nx_f_cause", { what: n.cause }))}</p>` : n.count && n.count > 1 ? `<p>${nxEsc(t("nx_f_alike", { n: n.count }))}</p>` : ""}${l.words === "full" && n.body && !o.discreet ? `<p>${nxEsc(n.body)}</p>` : ""}${n.live && l.words === "full" ? liveHtml(n.live, t) : ""}
      <div class="nx-acts">${acts}<button type="button" class="nx-btn" data-act="nx:open:${nxEsc(n.nid)}">${nxEsc(mode === "locked" ? t("nx_unlock_first") : t("nx_open"))}</button></div></div></li>`);
    }
    const count = iconCount(notes), more = count - out.length;
    const list = `${out.length ? `<ul class="nx-list">${out.join("")}</ul>` : ""}${more > 0 ? `<p class="nx-more">${nxEsc(t("nx_new_n", { n: more }))}</p>` : out.length ? "" : `<p class="nx-more">${nxEsc(t("nx_nothing"))}</p>`}`;
    const undo = o.undo ? `<p class="nx-more"><button type="button" class="nx-btn" data-act="nx:undo:${nxEsc(o.undo.nid)}">${nxEsc(t("nx_f_undo", { n: o.undo.left }))}</button></p>` : ""; // ten seconds to change one's mind
    return `<section class="nx-over ${mode === "locked" ? "nx-locked" : "nx-bar"}" aria-label="${nxEsc(t(mode === "locked" ? "nx_show_locked" : "nx_show_bar"))}">${mode === "locked" ? `<p class="nx-clock">${nxEsc(o.clock(o.now))}</p>` : ""}${undo}${list}
    ${mode === "locked" && o.shared ? `<p class="nx-small">${nxEsc(t("nx_lock_shared"))}</p>` : ""}<button type="button" class="nx-btn nx-back" data-act="nx:open:">${nxEsc(t("nx_show_open"))}</button></section>`;
}
/** The reviewer's choice beside a device: LynkOmni open, the top bar, or the locked screen. */
export const outsideChoiceHtml = (mode, t) => `<label><span>${nxEsc(t("nx_show_as"))}</span> <select data-kit="outside">${[["open", t("nx_show_open")], ["bar", t("nx_show_bar")], ["locked", t("nx_show_locked")]].map(([v, w]) => `<option value="${v}"${mode === v ? " selected" : ""}>${nxEsc(w)}</option>`).join("")}</select></label>`;
