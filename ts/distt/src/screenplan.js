/** What a fixed screen shows, which way it is held, and when it rests (build section 13, rows 73.9, 76.8 and 70.16). Rules:
 *  catalog/shared-screens.v1.json plan; the Python reference is core/shared_screens.py plan_now and plan_problems (shared cases). The owner or a
 *  manager sets it; the screen keeps it and follows it without internet. */
import { noticeHtml } from "./errorbox.js";
import { SHARED_SCREENS } from "./sharedscreens.generated.js";
const SP = SHARED_SCREENS.plan;
export const spNew = () => ({ direction: "free", view: "calls", slots: [], rest: null });
const spMinute = (m) => typeof m === "number" && Number.isInteger(m) && m >= 0 && m < 1440;
export function spProblems(p) {
    const out = [];
    if (!SP.direction.includes(p.direction))
        out.push("direction");
    if (!SP.views.includes(p.view))
        out.push("view");
    if (p.slots.some((x) => !SP.views.includes(x.view) || !spMinute(x.from) || !(spMinute(x.until) || x.until === 1440)))
        out.push("slots");
    else if (p.slots.some((x) => x.until <= x.from))
        out.push("end");
    if (p.slots.length > SP.most)
        out.push("full");
    if (p.rest && !(p.rest.length === 2 && spMinute(p.rest[0]) && spMinute(p.rest[1]) && p.rest[0] !== p.rest[1]))
        out.push("rest");
    if ([p.view, ...p.slots.map((x) => x.view)].includes("vehicles") && p.private !== true)
        out.push("private");
    return out;
}
/** The view at this minute of the place's own day, or "rest". busy: a ticket is being called or something is due soon. */
export function spNow(p, minute, busy = false) {
    const r = p.rest;
    if (r && !busy && (r[0] < r[1] ? minute >= r[0] && minute < r[1] : minute >= r[0] || minute < r[1]))
        return "rest";
    const v = p.slots.find((x) => minute >= x.from && minute < x.until)?.view ?? p.view;
    return v === "vehicles" && p.private !== true ? "calls" : v;
}
/** The minute of the day at the place, whatever the clock of the screen says about other places. */
export const spMinuteAt = (now, tz) => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: tz, hourCycle: "h23", hour: "2-digit", minute: "2-digit" }).formatToParts(now).map((x) => [x.type, Number(x.value)])); return p["hour"] * 60 + p["minute"]; };
/** How far the drawn device is turned from its own natural way: the plan's lock, else as it is held. In the plan, upright is always tall and
 *  sideways always wide; a wall screen is wide by nature (wide), so holding it upright means turning it. */
export const spTurn = (p, held, wide = false) => (p.direction === "free" ? held : (p.direction === "upright") === wide ? "sideways" : "upright");
const spE = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const spNewForm = () => ({ view: "board", from: "08:00", until: "12:00", why: [] });
const spWord = { calls: "sp_v_calls", in: "sp_in", out: "sp_out", board: "sp_board", map: "sp_map", vehicles: "sp_vehicles", check: "sp_check" }, spDir = { free: "sp_free", upright: "sp_upright", sideways: "sp_sideways" };
const spRead = (s) => { const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(s); return m ? +m[1] * 60 + +m[2] : -1; };
const spWrite = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
/** The owner's or manager's card. Acts and typed fields start with sp:. */
export function spCardHtml(p, f, L) {
    const { t } = L, off = L.may ? "" : " disabled", b = (act, word, on) => `<button type="button" data-act="sp:${act}" aria-pressed="${on}"${off}>${spE(word)}</button>`, when = (a, z) => t("sp_when", { from: L.time(a), until: L.time(z % 1440) });
    const time = (id, label, v) => `<label class="field" for="sp-${id}"><span>${spE(label)}</span><input id="sp-${id}" type="time" data-in="sp:${id}" value="${v}" placeholder="08:00"${off}></label>`;
    return `<section class="sp" data-item="screen_plan"><h2>${spE(t("sp_title"))}</h2><p><strong>${spE(t("sp_always"))}</strong></p><div class="sp-row" data-order="fixed" data-why="most_used">${SP.views.map((v) => b(`view:${v}`, t(spWord[v]), p.view === v)).join("")}</div>
    <p><strong>${spE(t("sp_other"))}</strong></p>${p.slots.length ? `<ul class="sp-slots" data-order="fixed" data-why="time_size">${p.slots.map((x, i) => `<li><span>${spE(t(spWord[x.view]))} · ${spE(when(x.from, x.until))}</span>${L.may ? `<button type="button" data-act="sp:drop:${i}">${spE(t("sp_remove"))}</button>` : ""}</li>`).join("")}</ul>` : ""}
    ${L.may && p.slots.length < SP.most ? `<div class="sp-row" data-order="fixed" data-why="most_used">${SP.views.map((v) => b(`slot:${v}`, t(spWord[v]), f.view === v)).join("")}</div><div class="sp-times">${time("from", t("sp_starts"), f.from)}${time("until", t("sp_ends"), f.until)}<button type="button" data-act="sp:add">${spE(t("sp_add"))}</button></div>${f.why.length ? noticeHtml(t, { level: "error", field: "sp-until", text: t("sp_other"), how: t(f.why.includes("private") ? "sp_vehicles_rule" : "sp_end") }) : ""}` : ""}
    ${[p.view, f.view, ...p.slots.map((x) => x.view)].includes("vehicles") ? `<p class="sub">${spE(t("sp_vehicles_rule"))}</p><div class="sp-row">${b("private", t("sp_private"), p.private === true)}</div>` : ""}
    <p><strong>${spE(t("sp_direction"))}</strong></p><div class="sp-row" data-order="fixed" data-why="most_used">${SP.direction.map((d) => b(`dir:${d}`, t(spDir[d]), p.direction === d)).join("")}</div>
    <div class="sp-row">${b("rest", t("sp_rest"), p.rest !== null)}</div>${p.rest ? `<p class="sub">${spE(when(p.rest[0], p.rest[1]))}. ${spE(t("sp_rest_help"))}</p><div class="sp-times">${time("rfrom", t("sp_starts"), spWrite(p.rest[0]))}${time("runtil", t("sp_ends"), spWrite(p.rest[1]))}</div>` : ""}</section>`;
}
/** One tap on the card. True: it was ours. */
export function spAct(a, p, f, may) {
    if (!a.startsWith("sp:"))
        return false;
    if (!may)
        return true;
    const [, what = "", v = ""] = a.split(":");
    if (what === "view" && SP.views.includes(v)) {
        p.view = v;
    }
    else if (what === "slot" && SP.views.includes(v))
        f.view = v;
    else if (what === "dir" && SP.direction.includes(v))
        p.direction = v;
    else if (what === "private")
        p.private = !p.private;
    else if (what === "rest")
        p.rest = p.rest ? null : [22 * 60, 6 * 60];
    else if (what === "drop")
        p.slots.splice(Number(v), 1);
    else if (what === "add") {
        const n = { ...p, slots: [...p.slots, { view: f.view, from: spRead(f.from), until: spRead(f.until) }].sort((x, y) => x.from - y.from) };
        f.why = spProblems(n);
        if (!f.why.length) {
            p.slots = n.slots;
            Object.assign(f, spNewForm());
        }
    }
    return true;
}
export function spInput(k, v, p, f) {
    if (k === "sp:from")
        f.from = v;
    else if (k === "sp:until")
        f.until = v;
    else if ((k === "sp:rfrom" || k === "sp:runtil") && p.rest) {
        const m = spRead(v), r = k === "sp:rfrom" ? [m, p.rest[1]] : [p.rest[0], m];
        if (m >= 0 && r[0] !== r[1])
            p.rest = r;
    }
    else
        return false;
    return true;
}
/** The resting screen: dim, with the time only. It moves a little every minute, so nothing burns into the screen. */
export const spRestHtml = (clock, minute) => `<div class="sp-rest"><span style="inset-inline-start:${10 + ((minute * 7) % 40)}%;inset-block-start:${10 + ((minute * 11) % 60)}%">${spE(clock)}</span></div>`;
