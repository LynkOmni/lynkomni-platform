/** The arrivals board (build section 13, rows 72.9 and 91.9): what is coming to a stop, a station, a port or a loading dock, and what is
 *  leaving it, on LynkDScreen. Rules only in catalog/arrivals-board.v1.json. The timetable, LynkMotion and the staff say what they know
 *  (AbFact); the board works everything out from that and never makes a time up. A fact may come twice or in the wrong order: the
 *  outcome is the same. Never a driver, a passenger, a number plate or a position. */
import { ARRIVALS_BOARD } from "./arriveboard.generated.js";
const AB = ARRIVALS_BOARD, ABMIN = 60_000;
/** Why a trip cannot go on the board, or null. A number plate or a contact detail is refused as a line or a place name. */
export function abProblem(x) {
    const n = (s) => [...s.trim()].length, contact = (s) => /@|:\/\//.test(s) || [...s].filter((c) => /\p{Nd}/u.test(c)).length >= 7;
    if (!n(x.line) || n(x.line) > AB.limits.line_letters || contact(x.line))
        return "line";
    if (!n(x.place) || n(x.place) > AB.limits.place_letters || contact(x.place))
        return "place";
    return n(x.bay) > AB.limits.bay_letters || contact(x.bay) ? "bay" : null;
}
/** The moment of a wall time (08:30) at the place, so many days from now's day there; null when it is not a time. */
export function abWall(hhmm, day, tz, now) {
    const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm);
    if (!m)
        return null;
    const there = (ms) => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(ms).map((x) => [x.type, Number(x.value)])); return Date.UTC(p["year"], p["month"] - 1, p["day"], p["hour"], p["minute"]); };
    const d = new Date(there(now)), want = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + day, Number(m[1]), Number(m[2]));
    let ms = want;
    for (let i = 0; i < 2; i++)
        ms += want - there(ms);
    return ms;
}
export class LiveArrivals {
    wall;
    trips = new Map();
    facts = new Map();
    seen = new Set();
    heardAt = null;
    /** The moment of a wall time at the place, so many days from today; needed for trips that run every day. */
    constructor(wall = () => null) {
        this.wall = wall;
    }
    heard(now) { this.heardAt = Math.max(this.heardAt ?? 0, now); }
    /** Puts a trip of the timetable on the board. The same trip again only corrects it. */
    plan(x) { if (abProblem(x) || (!this.trips.has(x.id) && this.trips.size >= AB.limits.trips))
        return false; this.trips.set(x.id, { ...x, line: x.line.trim(), place: x.place.trim(), bay: x.bay.trim() }); return true; }
    take(f, now) {
        this.heard(now);
        if (this.seen.has(f.id))
            return false;
        if (f.what === "expected" && !Number.isSafeInteger(f.time))
            throw new Error("an expected time is a time");
        this.seen.add(f.id);
        const l = this.facts.get(f.trip) ?? [];
        l.push(f);
        l.sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
        this.facts.set(f.trip, l);
        return true;
    }
    /** One trip as it stands now; null once it is off the board. */
    row(id, now) {
        const y = this.trips.get(id);
        if (!y)
            return null;
        const days = y.daily ? [-1, 0, 1].flatMap((d) => this.wall(y.daily, d) ?? []) : [], x = days.length ? { ...y, planned: days.reduce((a, b) => (Math.abs(b - now) < Math.abs(a - now) ? b : a)) } : y;
        let here = null, left = null, off = false, bay = x.bay, room = "plenty", exp = null;
        for (const f of this.facts.get(id) ?? []) {
            if (f.at > now || (days.length && f.at < x.planned - 720 * ABMIN))
                continue; // yesterday's words are not today's
            if (f.what === "expected")
                exp = f;
            else if (f.what === "here")
                here ??= f.at;
            else if (f.what === "not_here")
                here = null;
            else if (f.what === "left")
                left ??= f.at;
            else if (f.what === "not_left")
                left = null;
            else if (f.what === "cancelled")
                off = true;
            else if (f.what === "not_cancelled")
                off = false;
            else if (f.what === "bay" && f.bay !== undefined && !abProblem({ line: "x", place: "x", bay: f.bay }))
                bay = f.bay.trim();
            else if (f.what === "room" && f.room)
                room = f.room;
        }
        const live = exp !== null && (exp.by === "staff" || now - exp.at <= AB.report_fresh_seconds * 1000), time = live ? exp.time : x.planned, late = Math.max(0, Math.round((time - x.planned) / ABMIN));
        const base = { id, way: x.way, line: x.line, place: x.place, bay, ramp: x.ramp === true, planned: x.planned, time, late: late >= AB.late_from_minutes ? late : 0, room, hereAt: here };
        if (left !== null)
            return now - left <= AB.left_shows_seconds * 1000 ? { ...base, state: "left" } : null;
        if (off)
            return now - x.planned <= AB.cancelled_shows_minutes * ABMIN && x.planned - now <= AB.show_minutes * ABMIN ? { ...base, time: x.planned, late: 0, state: "cancelled" } : null;
        if (here !== null)
            return { ...base, state: "here" };
        if (time - now > AB.show_minutes * ABMIN || now - time > AB.off_after_minutes * ABMIN)
            return null;
        return { ...base, state: now - time > AB.no_word_after_minutes * ABMIN ? "no_word" : live ? (base.late ? "late" : "on_time") : "timetable" };
    }
    rows(now, way) {
        const top = (r) => (r.state === "left" ? 0 : r.state === "here" ? 1 : 2);
        return [...this.trips.keys()].flatMap((id) => this.row(id, now) ?? []).filter((r) => !way || r.way === way).sort((a, b) => top(a) - top(b) || a.time - b.time || (a.line < b.line ? -1 : a.line > b.line ? 1 : a.id < b.id ? -1 : 1));
    }
    /** Until somebody speaks, the timetable alone is enough; once a source was there and falls silent, the board says so. */
    fresh(now) { return this.heardAt === null || now - this.heardAt <= AB.silent_after_seconds * 1000; }
    view(now, way, shape) {
        const all = this.rows(now, way), size = AB.page[shape], pages = Math.max(1, Math.ceil(all.length / size)), page = Math.floor(now / (AB.page.seconds * 1000)) % pages;
        const call = all.filter((r) => r.state === "here" && r.hereAt !== null).sort((a, b) => b.hereAt - a.hereAt)[0];
        return { rows: all.slice(page * size, (page + 1) * size), page, pages, fresh: this.fresh(now), call: call ? { row: call, key: `${call.id}:${call.hereAt}` } : null };
    }
    /** Staff say it will be later: one step more than what the board shows now. */
    later(id, now, fact) { const r = this.row(id, now); if (!r || !["on_time", "late", "timetable", "no_word"].includes(r.state))
        return null; const time = r.time + AB.late_step_minutes * ABMIN; return time - r.planned > AB.late_max_minutes * ABMIN ? null : { id: fact, trip: id, what: "expected", at: now, by: "staff", time }; }
}
const abE = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const abMinutes = (n, locale) => new Intl.NumberFormat(locale, { style: "unit", unit: "minute", unitDisplay: "short" }).format(n);
/** The time as people read it: minutes only while the time is known to be right, otherwise the clock. */
export function abTime(r, now, L) {
    if (!["on_time", "late"].includes(r.state))
        return L.clock(r.time);
    const m = Math.ceil((r.time - now) / ABMIN);
    return m <= 0 ? new Intl.RelativeTimeFormat(L.locale, { numeric: "auto" }).format(0, "second") : m <= AB.minutes_until ? abMinutes(m, L.locale) : L.clock(r.time);
}
export const abState = (r, L) => (r.state === "late" ? L.t("ab_late", { n: abMinutes(r.late, L.locale) }) : L.t({ on_time: "ab_on", here: "ab_here", cancelled: "ab_off", timetable: "ab_plan", no_word: "ab_noword", left: "ab_left" }[r.state]));
const abIcon = { on_time: "ui-check", late: "ui-warning", here: "ui-bell", cancelled: "ui-close", timetable: "ui-clock", no_word: "ui-info", left: "ui-chevron-right" };
/** What the voice says when something is here. */
export const abVoice = (r, t) => t("ab_say", { line: r.line, place: r.place, bay: r.bay || "–" });
export function abBoardHtml(v, way, o) {
    const { t } = o, head = (k, c = "") => `<th scope="col"${c}>${abE(t(k))}</th>`;
    const rows = v.rows.map((r) => `<tr data-trip="${r.state}"${o.flash && v.call?.row.id === r.id ? ' class="on"' : ""}><td class="ab-time"><bdi>${abE(abTime(r, o.now, o))}</bdi></td><th scope="row" class="ab-line"><bdi>${abE(r.line)}</bdi></th><td class="ab-place"><bdi>${abE(r.place)}</bdi>${r.ramp || r.room !== "plenty" ? `<small>${[r.ramp ? t("ab_ramp") : "", r.room === "few" ? t("ab_few") : r.room === "full" ? t("ab_full") : ""].filter(Boolean).map(abE).join(" · ")}</small>` : ""}</td>
      <td class="ab-bay"><bdi>${abE(r.bay)}</bdi></td><td class="ab-state">${o.icon(abIcon[r.state])}<span>${abE(abState(r, o))}</span></td></tr>`).join("");
    return `<header class="ab-head"><h2>${abE(t(way === "in" ? "ab_in" : "ab_out"))}</h2><span>${abE(o.place)}</span><span class="ab-clock">${abE(o.clock(o.now))}</span></header>${v.fresh ? "" : `<p class="notice" role="status">${abE(t("ab_stale"))}</p>`}
    <div class="ab-body" data-wait-area data-shape="table">${rows ? `<table class="ab-table" aria-live="polite"><thead><tr>${head("ab_time")}${head("ab_line")}${head(way === "in" ? "ab_from" : "ab_to")}${head("ab_bay")}<td></td></tr></thead><tbody>${rows}</tbody></table>` : `<p class="ab-none">${abE(t("ab_none"))}</p>`}</div>
    <footer class="ab-foot">${v.pages > 1 ? `<span><bdi dir="ltr">${o.digits(v.page + 1)} / ${o.digits(v.pages)}</bdi></span>` : ""}${o.footer}</footer>`;
}
export const abNewForm = () => ({ way: "out", line: "", place: "", bay: "", time: "", daily: false, bad: "" });
/** The staff's side: every trip with what may be said about it, and the form for a new one. */
export function abStaffHtml(b, now, L, form) {
    const { t } = L, step = abMinutes(AB.late_step_minutes, L.locale), btn = (what, id, w, on) => `<button type="button" data-act="ab:${what}:${abE(id)}"${on === undefined ? "" : ` aria-pressed="${on}"`}>${abE(w)}</button>`;
    const list = b.rows(now).map((r) => `<li><p><strong><bdi>${abE(r.line)}</bdi> <bdi>${abE(r.place)}</bdi></strong> <span>${abE(L.clock(r.time))}${r.bay ? ` · ${abE(t("ab_bay"))} <bdi>${abE(r.bay)}</bdi>` : ""} · ${abE(abState(r, L))}</span></p><div class="ab-say" data-order="fixed" data-why="steps">${r.state === "left" ? btn("not_left", r.id, t("ab_undo")) : r.state === "cancelled" ? btn("not_cancelled", r.id, t("ab_undo"))
        : r.state === "here" ? btn("left", r.id, t("ab_left")) + btn("not_here", r.id, t("ab_undo")) : btn("here", r.id, t("ab_here")) + btn("later", r.id, t("ab_more", { n: step })) + btn("cancelled", r.id, t("ab_off"))}</div></li>`).join("");
    const f = form, fld = (k, w, hint, type = "text") => `<label class="field" for="ab-${k}"><span>${abE(w)}</span><input id="ab-${k}" type="${type}" data-in="ab:${k}" value="${abE(f[k])}" placeholder="${abE(hint)}" autocomplete="off"${f.bad === k ? ' aria-invalid="true"' : ""}></label>`;
    return `${list ? `<ul class="ab-staff" data-order="fixed" data-why="time_size">${list}</ul>` : `<p class="sub">${abE(t("ab_none"))}</p>`}${f ? `<div class="ab-form"><div class="ab-say">${["in", "out"].map((w) => btn("way", w, t(w === "in" ? "ab_in" : "ab_out"), f.way === w)).join("")}</div>${fld("line", t("ab_line"), "12")}${fld("place", t(f.way === "in" ? "ab_from" : "ab_to"), L.sample ?? "")}${fld("time", t("ab_time"), "08:30", "time")}${fld("bay", t("ab_bay"), "3")}
    <div class="ab-say">${btn("daily", "", t("ab_every"), f.daily)}</div><button type="button" class="primary" data-act="ab:add">${abE(t("ab_add"))}</button></div>` : ""}`;
}
/** What a press on the staff's side means. The host gives the ids and the moment of a wall time today. */
export function abAct(a, b, now, id, form, at) {
    if (!a.startsWith("ab:"))
        return null;
    const [, what = "", ...rest] = a.split(":"), trip = rest.join(":");
    if (what === "way" && form) {
        form.way = trip === "in" ? "in" : "out";
        return "form";
    }
    if (what === "daily" && form) {
        form.daily = !form.daily;
        return "form";
    }
    if (what === "add" && form) {
        const planned = at?.(form.time) ?? null;
        form.bad = abProblem(form) ?? (planned === null ? "time" : "");
        if (!form.bad && planned !== null && b.plan({ id: id(), way: form.way, line: form.line, place: form.place, bay: form.bay, planned, ...(form.daily ? { daily: form.time } : {}) }))
            Object.assign(form, abNewForm(), { way: form.way });
        return "form";
    }
    if (what === "later") {
        const f = b.later(trip, now, id());
        if (f)
            b.take(f, now);
        return f;
    }
    if (!["here", "not_here", "left", "not_left", "cancelled", "not_cancelled"].includes(what) || !b.row(trip, now))
        return null;
    const f = { id: id(), trip, what: what, at: now, by: "staff" };
    b.take(f, now);
    return f;
}
