/** How full a place is, now and over time (LynkAttend, build section 13). Rules: catalog/occupancy.v1.json; the Python reference is
 *  core/occupancy.py (contract/vectors/occupancy.v1.json, `python3 tools/occupancy_vectors.py` after a change). Only totals for each
 *  hour, never who was inside; a usual hour is shown only after enough such days; the door never stops anyone because of it. */
import { OCCUPANCY } from "./occupancy.generated.js";
import { noticeHtml } from "./errorbox.js";
import { asciiDigits } from "./codefield.js";
import { deliverOutput, outputsHtml } from "./outputs.js";
export function ocDayHours(slots, stays, now) {
    const ends = stays.map(([a, b]) => [a, b ?? Math.min(now, a + OCCUPANCY.open_hours * 3600)]).filter(([a, b]) => b > a), out = new Map();
    for (const [hour, x, y] of slots) {
        if (x >= now)
            continue;
        let inside = 0, secs = 0;
        const steps = [];
        for (const [a, b] of ends) {
            if (b <= x || a >= y)
                continue;
            secs += Math.max(0, Math.min(b, y, now) - Math.max(a, x));
            if (a <= x)
                inside++;
            else
                steps.push([a, 1]);
            if (b < y)
                steps.push([b, -1]);
        }
        let most = inside;
        for (const [, d] of steps.sort((p, q) => p[0] - q[0] || p[1] - q[1])) {
            inside += d;
            most = Math.max(most, inside);
        }
        const was = out.get(hour) ?? [0, 0];
        out.set(hour, [Math.max(was[0], most), was[1] + secs]);
    }
    return out;
}
const ocOpen = (h) => Object.values(h).some((v) => v > 0);
export function ocUsualWeek(days) {
    return Array.from({ length: 7 }, (_, d) => Array.from({ length: 24 }, (_x, k) => {
        const v = days.filter((x) => x[1] === d && ocOpen(x[2]) && x[2][k] !== undefined).map((x) => x[2][k]).sort((a, b) => a - b);
        return v.length >= OCCUPANCY.least_days ? v[Math.floor(v.length / 2)] : null;
    }));
}
export function ocSummary(days, room) {
    const opened = days.filter((x) => ocOpen(x[2])), week = ocUsualWeek(opened);
    let busiest = null, top = null, over = 0;
    week.forEach((r, d) => r.forEach((v, k) => { if (v && (!busiest || v > busiest[2]))
        busiest = [d, k, v]; }));
    const tops = opened.map(([n, , h]) => { const v = Object.values(h), m = Math.max(...v); if (room)
        over += v.filter((x) => x > room).length; if (!top || m >= top[0])
        top = [m, n]; return m; }).sort((a, b) => a - b);
    return { days: opened.length, week, busiest, top, usual: tops.length >= OCCUPANCY.least_days ? tops[Math.floor((tops.length * OCCUPANCY.usual_percent + 99) / 100) - 1] : null, over: room ? over : null };
}
export function ocLevel(n, room) {
    if (!room)
        return null;
    if (n > room)
        return "over";
    return [...OCCUPANCY.levels].reverse().find(([, p]) => n * 100 >= p * room)[0];
}
const ocFormats = new Map();
/** How far the place's clock is from UTC at a moment, in seconds. */
function ocOffset(tz, at) {
    let f = ocFormats.get(tz);
    if (!f) {
        f = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" });
        ocFormats.set(tz, f);
    }
    const p = {};
    for (const x of f.formatToParts(at * 1000))
        p[x.type] = Number(x.value);
    return Date.UTC(p["year"], p["month"] - 1, p["day"], p["hour"], p["minute"], p["second"]) / 1000 - at;
}
export const ocDayOf = (tz, at) => Math.floor((at + ocOffset(tz, at)) / 86_400);
/** 0 is Monday (1 January 1970 was a Thursday). */
export const ocWeekday = (day) => (((day + 3) % 7) + 7) % 7;
function ocMidnight(tz, day) { const g = day * 86_400, x = g - ocOffset(tz, g), o = ocOffset(tz, x); return g - o; }
/** The hours of one day on the place's own clock; 23 or 25 of them when the clocks change. */
export function ocSlots(tz, day) {
    const out = [], end = ocMidnight(tz, day + 1);
    for (let x = ocMidnight(tz, day); x < end; x += 3600)
        out.push([Math.floor((((x + ocOffset(tz, x)) % 86_400) + 86_400) % 86_400 / 3600), x, Math.min(x + 3600, end)]);
    return out;
}
const ocE = (x) => String(x).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export class OcFull {
    p;
    room = null;
    typed = null;
    wrong = false;
    saved = false;
    kept = null;
    constructor(p) {
        this.p = p;
    }
    secs() { return Math.floor(this.p.now() / 1000); }
    today() { return ocDayOf(this.p.tz(), this.secs()); }
    inside() { const n = this.secs(); return this.p.stays().filter(([a, b]) => a <= n && (b === null ? n - a < OCCUPANCY.open_hours * 3600 : b > n)).length; }
    hoursOf(day) { const s = ocSlots(this.p.tz(), day), a = s[0][1] - OCCUPANCY.open_hours * 3600, z = s[s.length - 1][2]; return Object.fromEntries([...ocDayHours(s, this.p.stays().filter(([i, o]) => i < z && (o === null ? i > a : o > s[0][1])), this.secs())].map(([h, v]) => [h, v[0]])); }
    /** The days that are over, back to the number of weeks shown. */
    days() {
        const t = this.today(), st = this.p.stays(), key = `${t} ${this.p.tz()} ${st.length} ${st.filter((x) => x[1] === null).length}`;
        if (this.kept?.key !== key)
            this.kept = { key, days: Array.from({ length: OCCUPANCY.weeks * 7 }, (_, i) => t - OCCUPANCY.weeks * 7 + i).map((d) => [d, ocWeekday(d), this.hoursOf(d)]) };
        return this.kept.days;
    }
    setRoom(text) {
        const x = asciiDigits(text.trim());
        this.saved = false;
        if (!x) {
            this.room = null;
            this.wrong = false;
            return this.saved = true;
        }
        const n = /^\d{1,6}$/.test(x) ? Number(x) : 0;
        this.wrong = n < 1 || n > OCCUPANCY.room_max;
        if (this.wrong)
            return false;
        this.room = n;
        return this.saved = true;
    }
    words(L) {
        const n = (x) => new Intl.NumberFormat(L.locale).format(x), at = (o, x) => new Intl.DateTimeFormat(L.locale, { timeZone: "UTC", ...o }).format(x);
        return { n, week: (d, w) => at({ weekday: w }, (4 + d) * 86_400_000), hour: (h) => at({ hour: "numeric" }, h * 3_600_000), day: (d) => at({ day: "numeric", month: "short", weekday: "short" }, d * 86_400_000) };
    }
    first(locale) { const x = new Intl.Locale(locale); return ((x.getWeekInfo?.() ?? x.weekInfo)?.firstDay ?? 1) - 1; }
    figures(L, s) {
        const w = this.words(L), f = [];
        if (s.busiest)
            f.push([L.t("oc_busiest"), `${w.week(s.busiest[0], "long")}, ${w.hour(s.busiest[1])}: ${w.n(s.busiest[2])}`]);
        if (s.usual !== null)
            f.push([L.t("oc_enough"), w.n(s.usual)]);
        if (s.top)
            f.push([L.t("oc_top"), `${w.n(s.top[0])} (${w.day(s.top[1])})`]);
        if (s.over !== null)
            f.push([L.t("oc_over_hours"), w.n(s.over)]);
        return f;
    }
    /** The usual week and today, hour by hour: the same figures for the screen, print and the spreadsheet. */
    grid(L, s) {
        const f = this.first(L.locale), today = this.hoursOf(this.today()), order = Array.from({ length: 7 }, (_, i) => (f + i) % 7), has = Array.from({ length: 24 }, (_, h) => h).filter((h) => (today[h] ?? 0) > 0 || s.week.some((r) => (r[h] ?? 0) > 0));
        return { order, today, hours: has.length ? Array.from({ length: has[has.length - 1] - has[0] + 1 }, (_, i) => has[0] + i) : [] };
    }
    doc(L) {
        const s = ocSummary(this.days(), this.room), g = this.grid(L, s), w = this.words(L), v = (x) => (x === null || x === undefined ? "" : String(x));
        return { title: L.t("oc_title"), about: [L.place, w.day(this.today()), ...(L.sample ? [L.t("oc_sample")] : [])], lang: L.locale, dir: L.dir, file: `${L.t("oc_title")} ${L.place}`,
            sections: [{ heading: L.t("oc_title"), lines: [`${L.t("oc_now")}: ${w.n(this.inside())}`, ...this.figures(L, s).map(([a, b]) => `${a}: ${b}`)] },
                { heading: L.t("oc_week"), table: { head: [L.t("oc_hour"), ...g.order.map((d) => w.week(d, "long")), L.t("ppl_today")], rows: g.hours.map((h) => [w.hour(h), ...g.order.map((d) => v(s.week[d][h])), v(g.today[h])]) } }] };
    }
    html(L) {
        const { t } = L, w = this.words(L), s = ocSummary(this.days(), this.room), g = this.grid(L, s), now = this.inside(), lv = ocLevel(now, this.room), most = Math.max(1, ...s.week.flat().map((x) => x ?? 0), ...Object.values(g.today));
        const cell = (x, cls = "") => { const l = x ? ocLevel(x, this.room) : null, tint = x ? (l === "over" ? "over" : `t${this.room ? { quiet: 1, busy: 2, nearly: 3, full: 4, over: 4 }[l] : Math.max(1, Math.ceil((x * 4) / most))}`) : ""; return `<td class="${tint}${cls}">${x === null || x === undefined ? `<span aria-hidden="true">·</span>` : ocE(w.n(x))}${l === "over" ? `<span class="sr"> ${ocE(t("oc_l_over"))}</span>` : ""}</td>`; };
        const card = (item, title, body) => `<section class="card oc-card" data-item="${item}"><h2>${ocE(title)}</h2>${body}</section>`;
        const field = `<label class="fld" for="oc-room"><span>${ocE(t("oc_room"))}</span><input id="oc-room" type="text" inputmode="numeric" autocomplete="off" aria-label="${ocE(t("oc_room"))}" data-in="oc:room" placeholder="${ocE(w.n(40))}" value="${ocE(this.typed ?? this.room ?? "")}"></label>`;
        const table = g.hours.length ? `<div class="oc-wrap"><table class="oc-grid"><caption class="sr">${ocE(t("oc_week"))}</caption><colgroup><col class="oc-h"><col span="7"><col class="oc-t"></colgroup><thead><tr><th scope="col"><span class="sr">${ocE(t("oc_hour"))}</span></th>${g.order.map((d) => `<th scope="col" aria-label="${ocE(w.week(d, "long"))}"><span class="oc-s">${ocE(w.week(d, "short"))}</span><span class="oc-n">${ocE(w.week(d, "narrow"))}</span></th>`).join("")}<th scope="col" class="now">${ocE(t("ppl_today"))}</th></tr></thead><tbody>${g.hours.map((h) => `<tr><th scope="row">${ocE(w.hour(h))}</th>${g.order.map((d) => cell(s.week[d][h])).join("")}${cell(g.today[h], " now")}</tr>`).join("")}</tbody></table></div>` : `<p class="sub">${ocE(t("oc_few"))}</p>`;
        return card("occupancy_now", t("oc_title"), `<p class="oc-now"><span>${ocE(t("oc_now"))}</span> <strong>${ocE(this.room ? t("oc_of", { n: w.n(now), most: w.n(this.room) }) : w.n(now))}</strong>${lv ? ` <span class="oc-level ${lv}">${ocE(t(`oc_l_${lv}`))}</span>` : ""}</p>
      ${this.figures(L, s).length ? `<dl class="oc-figs">${this.figures(L, s).map(([a, b]) => `<div><dt>${ocE(a)}</dt><dd>${ocE(b)}</dd></div>`).join("")}</dl>` : ""}<p class="sub">${ocE(t("oc_total"))}</p>`)
            + card("occupancy_week", t("oc_week"), `${L.sample ? `<p class="sub">${ocE(t("oc_sample"))}</p>` : ""}<p class="sub">${ocE(t("oc_week_help", { n: w.n(OCCUPANCY.weeks), d: w.n(OCCUPANCY.least_days) }))}</p>${table}${g.hours.length ? outputsHtml((k) => t(k), ocE, "oc:out", "ghost") : ""}<p class="sub">${ocE(t("oc_open", { h: w.n(OCCUPANCY.open_hours) }))}</p>`)
            + card("occupancy_room", t("oc_room"), `<p class="sub">${ocE(t("oc_room_help"))}</p>${field}${this.wrong ? noticeHtml((k) => t(k), { level: "error", text: t("oc_e_room", { n: w.n(OCCUPANCY.room_max) }), field: "oc-room", how: t("oc_e_how") }) : ""}<div class="oc-acts"><button type="button" class="primary" data-act="oc:save" data-saves>${ocE(t("ppl_sv_save"))}</button></div>`);
    }
    act(a, L) {
        if (a === "oc:save") {
            if (this.setRoom(this.typed ?? String(this.room ?? "")))
                this.typed = null;
            return true;
        }
        if (a.startsWith("oc:out:")) {
            deliverOutput(this.doc(L()), a.slice(7));
            return true;
        }
        return false;
    }
    input(k, value) { if (k !== "oc:room")
        return false; this.typed = value; return true; }
}
