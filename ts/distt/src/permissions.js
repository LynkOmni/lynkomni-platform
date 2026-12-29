/** Device and browser access, and staff roles (PERMISSIONS UPDATE, owner 2026-12-08, master blueprint section 109).
 *  Rules from catalog/permissions.v1.json and the roles of catalog/enterprise.v1.json (ts/src/permissions.generated.ts,
 *  `python3 tools/permissions_vectors.py`); core/permissions.py is the reference and contract/vectors/permissions.v1.json proves
 *  the two agree. This is the only code that asks a phone, computer or browser for access: a feature calls AccessGate.need(kind),
 *  which shows LynkOmni's own card first (why, in the person's language), then the system's question, and always leaves another
 *  way when the answer is no. Nothing is asked when an app opens, nor on a protected screen; a shared staff device never asks
 *  staff (the owner or a manager decides it once). Words: pm_ in web/permissions. */
import { PERMISSIONS, ROLE_RIGHTS, AREA_NAME, KEPT_APART } from "./permissions.generated.js";
export const ACCESS_KINDS = Object.keys(PERMISSIONS.kinds);
export const BASE_ROLES = Object.keys(ROLE_RIGHTS);
/** What happens when a feature needs an access (the same rule as core/permissions.py decide). */
export function pmDecide(kind, device, screen, state, where = "browser") {
    const k = PERMISSIONS.kinds[kind];
    if (!k)
        throw new Error(`${String(kind)} is not an access in catalog/permissions.v1.json`);
    if (screen && PERMISSIONS.never_on.includes(screen))
        return "later";
    if (device === "button_phone" || !k.where.includes(where) || state === "not_on_device")
        return "instead";
    if (state === "allowed")
        return "use";
    if (state === "blocked")
        return "instead";
    if (device === "shared" || device === "customer")
        return "manager";
    return "card";
}
/** Whether a position may be kept while someone works, or the first thing that is missing (catalog/permissions.v1.json at_work). */
export function pmWorkSays(deviceOn, consent, onShift, scope = "always", appOpen = true) {
    if (!deviceOn)
        return "device_off";
    if (!consent)
        return "no_consent";
    if (!onShift)
        return "off_shift";
    if (scope === "while_using")
        return appOpen ? "only_while_open" : "phone_refused";
    return scope === "always" ? "yes" : "phone_refused";
}
/** What a feature that needs a place says (the same rule as core/permissions.py place_says). */
export function pmPlaceSays(state, error = 0, acc_m = null, precise = true, background = false, scope = "always") {
    if (state === "not_on_device" || state === "blocked")
        return state;
    if (error === 1)
        return state === "allowed" ? "switched_off" : "refused";
    if (error === 2)
        return "switched_off";
    if (error === 3 || acc_m === null)
        return state === "allowed" || error === 3 ? "not_found" : "refused";
    if (!precise)
        return "approximate_only";
    if (acc_m > PERMISSIONS.place.rough_over_m)
        return "rough";
    return background && scope === "while_using" ? "only_while_open" : "here";
}
/** A base role's rights in one area. */
export const pmRights = (role, area) => ROLE_RIGHTS[role]?.[area] ?? [];
export const pmOwnRights = (r, area) => pmRights(r.base, area).filter((p) => (r.perms[area] ?? []).includes(p));
export function pmOwnProblems(r, taken = []) {
    const O = PERMISSIONS.roles.own, out = [], n = r.name.trim(), low = (s) => s.trim().toLowerCase();
    if (!n || [...n].length > O.name_letters || taken.map(low).includes(low(n)))
        out.push("name");
    if (!O.base.includes(r.base))
        return [...out, "base"];
    const l = Object.entries(r.perms).filter(([, v]) => v.length);
    if (!l.length)
        out.push("nothing");
    if (l.some(([a, v]) => v.some((p) => !pmRights(r.base, a).includes(p))))
        out.push("more");
    if (l.some(([, v]) => KEPT_APART.some(([a, b]) => v.includes(a) && v.includes(b))))
        out.push("both");
    return out;
}
/** null when a role change may go ahead (after the step-up card), else the reason it may not (core/permissions.py role_change). */
export function pmRoleChange(actorId, actorRole, targetId, targetRole, newRole, own = []) {
    const rr = PERMISSIONS.roles;
    if ((!BASE_ROLES.includes(newRole) && !own.includes(newRole)) || (!BASE_ROLES.includes(targetRole) && !own.includes(targetRole)))
        return "unknown_role";
    if (actorId === targetId)
        return "own_role";
    if (!rr.change_by.includes(actorRole))
        return "not_allowed";
    if ((targetRole === "owner" || newRole === "owner") && !rr.owner_role_by.includes(actorRole))
        return "owner_only";
    if (targetRole === newRole)
        return "same_role";
    return null;
}
const pEsc = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]));
/** The one contact the person picked in the device's own list, until the feature that asked takes it; never kept or sent from here. */
let pickedEmail = "";
export const takeContactEmail = () => { const e = pickedEmail; pickedEmail = ""; return e; };
const hasApi = (kind) => {
    if (typeof navigator === "undefined")
        return false;
    const n = navigator, w = globalThis;
    switch (kind) {
        case "camera":
        case "microphone": return !!n.mediaDevices?.getUserMedia;
        case "location": return !!n.geolocation;
        case "notifications": return typeof w["Notification"] !== "undefined";
        case "bluetooth": return !!n.bluetooth;
        case "contacts": return !!n.contacts;
        case "files": return false; // a browser's file picker needs no access
        case "nfc": return typeof w["NDEFReader"] !== "undefined";
        case "motion": return typeof w["DeviceMotionEvent"]?.requestPermission === "function";
        case "clipboard": return !!n.clipboard?.readText;
    }
    return false;
};
/** What the device says now about one access, without asking anything. */
export async function accessState(kind) {
    if (!hasApi(kind))
        return "not_on_device";
    const q = PERMISSIONS.kinds[kind].query, n = navigator;
    if (!q || !n.permissions?.query)
        return "ask";
    try {
        const s = (await n.permissions.query({ name: q })).state;
        return s === "granted" ? "allowed" : s === "denied" ? "blocked" : "ask";
    }
    catch {
        return "ask";
    }
}
/** Asks the device itself (only after LynkOmni's card). Nothing is kept: a camera or microphone opened to ask is closed at once. */
export async function askDevice(kind) {
    const n = navigator, w = globalThis;
    try {
        switch (kind) {
            case "camera":
            case "microphone": {
                const s = await n.mediaDevices.getUserMedia(kind === "camera" ? { video: true } : { audio: true });
                s.getTracks().forEach((tr) => tr.stop());
                return true;
            }
            case "location": return await new Promise((done) => n.geolocation.getCurrentPosition(() => done(true), () => done(false), { maximumAge: 600000, timeout: 15000 }));
            case "notifications": return (await w["Notification"].requestPermission()) === "granted";
            case "bluetooth":
                await n.bluetooth.requestDevice({ acceptAllDevices: true });
                return true;
            case "contacts": {
                const got = await n.contacts.select(["name", "email"], { multiple: false });
                pickedEmail = got?.[0]?.email?.[0] ?? "";
                return got.length > 0;
            }
            case "nfc": {
                const R = w["NDEFReader"];
                await new R().scan();
                return true;
            }
            case "motion": return (await w["DeviceMotionEvent"].requestPermission()) === "granted";
            case "clipboard":
                await n.clipboard.readText();
                return true;
            case "files": return true;
        }
    }
    catch {
        return false;
    }
    return false;
}
/** Opens the back camera to read a code, after AccessGate said "use". The caller stops every track when it is done; nothing is kept. */
export async function openCamera() {
    try {
        return await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
    }
    catch {
        return null;
    }
}
/** Opens the microphone to record a person's own words, after AccessGate said "use". The caller stops every track when it is done. */
export async function openMicrophone() {
    try {
        return await navigator.mediaDevices.getUserMedia({ audio: true });
    }
    catch {
        return null;
    }
}
/** Follows where the device is, after AccessGate said "use", until the returned function is called. Whole numbers only (millionths of a
 *  degree, metres, millimetres a second). Nothing is kept or sent here. */
export function watchPlace(on, bad) {
    const g = typeof navigator === "undefined" ? undefined : navigator.geolocation;
    if (!g) {
        bad(2);
        return () => undefined;
    }
    const id = g.watchPosition((p) => on({ t: Math.floor(p.timestamp / 1000), at: [Math.round(p.coords.latitude * 1e6), Math.round(p.coords.longitude * 1e6)], acc_m: Math.ceil(p.coords.accuracy), speed_mms: p.coords.speed === null || !Number.isFinite(p.coords.speed) ? null : Math.round(p.coords.speed * 1000) }), (e) => bad(e.code), { enableHighAccuracy: true, maximumAge: 5000, timeout: PERMISSIONS.place.find_s * 1000 });
    return () => g.clearWatch(id);
}
// ---- What people see -------------------------------------------------------------------------------------------------------------
/** LynkOmni's own card before the system's question: what, why, the other way, Continue and Not now. */
export function accessCardHtml(t, kind, icon) {
    const mark = icon ? `<span class="pm-mark" aria-hidden="true">${icon("ui-lock")}</span>` : "";
    return `<div class="pm-ask" role="alertdialog" aria-modal="true" aria-labelledby="pmAskT" aria-describedby="pmAskD"><div class="pm-box">
    <h2 id="pmAskT">${mark}${pEsc(t(`pm_k_${kind}`))}</h2><p id="pmAskD">${pEsc(t(`pm_why_${kind}`))}</p>
    <p class="pm-next">${pEsc(t("pm_card_next"))}</p>
    <div class="pm-row"><button type="button" class="secondary" data-pm="not_now">${pEsc(t("pm_not_now"))}</button><button type="button" class="primary" data-pm="continue">${pEsc(t("pm_continue"))}</button></div></div></div>`;
}
/** The other way, shown when an access is blocked, refused or not on the device. */
export const otherWayHtml = (t, kind) => `<p class="pm-instead" role="status"><strong>${pEsc(t("pm_instead_title"))}</strong> ${pEsc(t(`pm_in_${PERMISSIONS.kinds[kind].instead}`))}</p>`;
/** One access: what it is for, its state now, how to change it, and Ask now. The page that needs it may show its own row too. */
export function accessRowHtml(t, k, s) {
    const how = s === "blocked" ? "pm_change_blocked" : s === "allowed" ? "pm_change_allowed" : s === "not_on_device" ? "pm_st_not_on_device" : "pm_change_ask";
    const act = s === "ask" ? `<button type="button" class="secondary" data-pm="ask:${k}">${pEsc(t("pm_ask_now"))}</button>` : "";
    return `<li class="pm-item" data-access="${k}" data-state="${s}"><div class="pm-what"><strong>${pEsc(t(`pm_k_${k}`))}</strong><span class="pm-for">${pEsc(t(`pm_why_${k}`))}</span></div>
      <div class="pm-now"><span class="pm-state">${pEsc(t(`pm_st_${s}`))}</span><span class="pm-how">${pEsc(t(how))}</span>${act}</div></li>`;
}
/** Every access with what it is for, its state now and how to change it (a person's own device: account site, apps). */
export function permissionsPageHtml(t, states) {
    const rows = ACCESS_KINDS.map((k) => accessRowHtml(t, k, states[k] ?? "ask")).join("");
    return `<section class="pm-page" aria-labelledby="pmPageT"><h2 id="pmPageT">${pEsc(t("pm_page"))}</h2><p class="pm-intro">${pEsc(t("pm_page_intro"))}</p>
    <ul class="pm-list">${rows}</ul><p class="pm-note">${pEsc(t("pm_never_asked"))}</p></section>`;
}
/** A shared staff device's access, decided once by the owner or a manager; staff see it and are never asked. */
export function deviceAccessHtml(t, on, canChange, kinds = ACCESS_KINDS) {
    const rows = kinds.map((k) => `<li class="pm-item"><label class="pm-switch"><span><strong>${pEsc(t(`pm_k_${k}`))}</strong><span class="pm-for">${pEsc(t(`pm_why_${k}`))}</span></span>
    <input type="checkbox" data-pm-in="device:${k}"${on[k] ? " checked" : ""}${canChange ? "" : ' disabled data-why="pm_why_not_allowed"'}><span class="pm-state">${pEsc(t(on[k] ? "pm_on" : "pm_off"))}</span></label></li>`).join("");
    return `<section class="pm-page" aria-labelledby="pmDevT"><h2 id="pmDevT">${pEsc(t("pm_device_title"))}</h2><p class="pm-intro">${pEsc(t("pm_device_intro"))}</p>${canChange ? "" : `<p class="pm-why" role="note">${pEsc(t("pm_why_not_allowed"))}</p>`}<ul class="pm-list">${rows}</ul></section>`;
}
/** The team: each person, their role, what that role may do in each service, and Change role where the viewer may. */
export function teamRolesHtml(t, people, me, open, areas, own = []) {
    const ids = own.map((x) => x.id), roleWord = (r) => own.find((x) => x.id === r)?.name ?? t(`pm_role_${r}`);
    const rows = people.map((p) => {
        const options = [...BASE_ROLES, ...ids].filter((r) => !pmRoleChange(me.id, me.role, p.id, p.role, r, ids) || r === p.role);
        const can = options.some((r) => r !== p.role);
        const why = pmRoleChange(me.id, me.role, p.id, p.role, p.role === "staff" ? "manager" : "staff", ids);
        const pick = can ? `<select data-pm-in="role:${pEsc(p.id)}" aria-label="${pEsc(t("pm_change_role"))}">${options.map((r) => `<option value="${r}"${r === p.role ? " selected" : ""}>${pEsc(roleWord(r))}</option>`).join("")}</select>`
            : `<span class="pm-why">${pEsc(t(`pm_why_${why ?? "not_allowed"}`))}</span>`;
        const cell = (label, body, cls = "") => `<td data-label="${pEsc(t(label))}"${cls ? ` class="${cls}"` : ""}>${body}</td>`;
        return `<tr>${cell("pm_col_person", `<strong>${pEsc(p.name)}</strong>`, "pm-name")}${cell("pm_col_role", pEsc(roleWord(p.role)))}${cell("pm_change_role", pick)}${cell("pm_col_rights", `<button type="button" class="pm-link" data-pm="rights:${pEsc(p.id)}" aria-expanded="${open === p.id}">${pEsc(t("pm_col_rights"))}</button>`, "pm-name")}</tr>`;
    }).join("");
    const who = people.find((p) => p.id === open);
    const detail = who ? `<div class="pm-rights" aria-label="${pEsc(t("pm_col_rights"))}"><h3>${pEsc(who.name)} · ${pEsc(roleWord(who.role))}</h3><ul class="pm-list">${areas.map((a) => {
        const o = own.find((x) => x.id === who.role), r = o ? pmOwnRights(o, a) : pmRights(who.role, a);
        return `<li class="pm-item"><strong>${pEsc(AREA_NAME[a] ?? a)}</strong><span class="pm-for">${r.length ? r.map((x) => pEsc(t(`pm_right_${x}`))).join(", ") : pEsc(t("pm_right_none"))}</span></li>`;
    }).join("")}</ul></div>` : "";
    return `<section class="pm-page" aria-labelledby="pmRolesT"><h2 id="pmRolesT">${pEsc(t("pm_roles_title"))}</h2><p class="pm-intro">${pEsc(t("pm_roles_intro"))}</p>
    <div class="pm-scroll"><table class="pm-table"><thead><tr><th>${pEsc(t("pm_col_person"))}</th><th>${pEsc(t("pm_col_role"))}</th><th>${pEsc(t("pm_change_role"))}</th><th>${pEsc(t("pm_col_rights"))}</th></tr></thead><tbody>${rows}</tbody></table></div>${detail}</section>`;
}
/** The one gate every feature goes through before it uses an access. need(kind) resolves to use (go ahead), instead (offer the
 *  other way, already shown), manager (a shared or customer device: the owner or a manager switches it on in the device's
 *  settings) or later (a protected screen: nothing asked). */
export class AccessGate {
    o;
    constructor(o) {
        this.o = o;
    }
    async need(kind) {
        let state = await (this.o.state ?? accessState)(kind);
        if ((this.o.device === "shared" || this.o.device === "customer") && state !== "not_on_device")
            state = this.o.deviceOn?.()[kind] ? (state === "blocked" ? "blocked" : "allowed") : "ask"; // not switched on: the manager decides
        const d = pmDecide(kind, this.o.device, this.o.screen?.() ?? null, state, this.o.where ?? "browser");
        if (d !== "card")
            return d;
        const r = this.o.root();
        if (!r)
            return "instead";
        r.querySelector(".pm-ask")?.remove();
        if (getComputedStyle(r).position === "static")
            r.style.position = "relative";
        r.insertAdjacentHTML("beforeend", accessCardHtml(this.o.t(), kind, this.o.icon));
        const box = r.querySelector(".pm-ask");
        if (r.clientWidth >= 600)
            box.dataset["wide"] = "";
        box.querySelector('[data-pm="continue"]')?.focus({ preventScroll: true });
        const go = await new Promise((done) => {
            box.addEventListener("click", (ev) => { const b = ev.target.closest("[data-pm]"); ev.stopPropagation(); if (b)
                done(b.dataset["pm"] === "continue"); });
            box.addEventListener("keydown", (ev) => { if (ev.key === "Escape") {
                ev.stopPropagation();
                done(false);
            } });
        });
        box.remove();
        if (!go)
            return "instead";
        return (await (this.o.ask ?? askDevice)(kind)) ? "use" : "instead";
    }
}
