/** A business's own news and offers on its big screens between calls (build section 13; LynkQueue's calling screen and the order
 *  board). Rules only in catalog/screen-show.v1.json. A call always comes first and the numbers never leave the screen. What staff
 *  write waits for the owner or a manager; an offer has a last day and leaves by itself. Works from the device's own copy offline. */
import { SCREEN_SHOW } from "./screenshow.generated.js";
import { noticeHtml } from "./errorbox.js";
const SSR = SCREEN_SHOW;
const ssDay = (d) => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(d); if (!m)
    return null; const x = Date.UTC(+m[1], +m[2] - 1, +m[3]); return new Date(x).toISOString().slice(0, 10) === d ? x / 86_400_000 : null; };
/** The day at the place, whatever the clock of the screen says about other places. */
export const ssToday = (now, tz) => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
const ssLen = (s) => [...s.trim()].length;
/** Every problem at once, each with the field it is about. */
export function ssProblems(d) {
    const out = [], a = ssDay(d.from), z = d.until ? ssDay(d.until) : null;
    if (!ssLen(d.title) || ssLen(d.title) > SSR.title_max)
        out.push("title");
    if (ssLen(d.text) > SSR.text_max)
        out.push("text");
    if (SSR.needs_last_day.includes(d.kind) && !d.until)
        out.push("end");
    else if (a === null || (d.until && (z === null || z < a || z - a > SSR.longest_days)))
        out.push("dates");
    return out;
}
const ssMay = (role) => SSR.approvers.includes(role);
const ssWord = { news: "ss_news", offer: "ss_offer", event: "ss_event", job: "ss_job" };
/** The day a message carries: an event is on its day, everything else runs until its last one. */
const ssWhen = (x, L) => (x.until ? L.t(x.kind === "event" ? "ss_on_day" : "ss_until", { date: L.day(x.until) }) : "");
export class ScreenShow {
    items = [];
    log = [];
    n = 0;
    line(who, what, id, at) { this.log.unshift({ at, who, what, id }); }
    get(id) { const x = this.items.find((i) => i.id === id); if (!x)
        throw new Error("there is no such message"); return x; }
    state(x, today) { return x.approvedBy === null ? "waiting" : x.until && x.until < today ? "ended" : x.off ? "off" : x.from > today ? "soon" : "on"; }
    /** The owner's or a manager's own message needs no second yes; anyone else's waits for one. */
    add(d, who, now, today) {
        const why = ssProblems(d);
        if (!why.length && this.items.filter((x) => this.state(x, today) !== "ended").length >= SSR.most)
            why.push("full");
        if (why.length)
            return { why };
        const id = `s${++this.n}`;
        this.items.push({ ...d, title: d.title.trim(), text: d.text.trim(), id, by: who.id, approvedBy: ssMay(who.role) ? who.id : null, off: false });
        this.line(who.id, "added", id, now);
        return { id };
    }
    approve(id, who, now) { if (!ssMay(who.role))
        throw new Error("the owner or a manager says yes"); const x = this.get(id); if (x.approvedBy === null) {
        x.approvedBy = who.id;
        this.line(who.id, "approved", id, now);
    } }
    turn(id, on, who, now) { if (!ssMay(who.role))
        throw new Error("the owner or a manager switches a message"); const x = this.get(id); if (x.off === on) {
        x.off = !on;
        this.line(who.id, on ? "on" : "off", id, now);
    } }
    /** Whoever wrote it may take it back while it waits; after that the owner or a manager. */
    remove(id, who, now) { const x = this.get(id); if (!ssMay(who.role) && !(x.by === who.id && x.approvedBy === null))
        throw new Error("the owner or a manager removes a message"); this.items = this.items.filter((i) => i !== x); this.line(who.id, "removed", id, now); }
    /** What the screen shows now: nothing while a call is fresh, then each message in turn for the same time. */
    current(now, today, lastCall) {
        if (lastCall !== null && now - lastCall < SSR.quiet_after_call_seconds * 1000)
            return null;
        const l = this.items.filter((x) => this.state(x, today) === "on");
        return l[Math.floor(now / (SSR.seconds * 1000)) % l.length] ?? null;
    }
    /** The whole screen as a notice board: what comes soonest first, news without an end last, page by page. */
    board(now, today) {
        const l = this.items.filter((x) => this.state(x, today) === "on").sort((a, b) => (a.until || "9") < (b.until || "9") ? -1 : (a.until || "9") > (b.until || "9") ? 1 : a.id < b.id ? -1 : 1), pages = Math.max(1, Math.ceil(l.length / SSR.board_cards)), page = Math.floor(now / (SSR.board_seconds * 1000)) % pages;
        return { cards: l.slice(page * SSR.board_cards, (page + 1) * SSR.board_cards), page, pages };
    }
}
const ssEsc = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
/** The band under the numbers. It takes no room from them: an empty band is not drawn. */
export function ssBandHtml(x, L) {
    if (!x)
        return "";
    return `<aside class="ss-band ss-${x.kind}"><span class="ss-kind">${ssEsc(L.t(ssWord[x.kind]))}</span><span class="ss-words" dir="auto"><strong>${ssEsc(x.title)}</strong>${x.text ? ` <span>${ssEsc(x.text)}</span>` : ""}</span>${x.until ? `<span class="ss-until">${ssEsc(ssWhen(x, L))}</span>` : ""}</aside>`;
}
/** The notice board. jobs: the drawn code of the place's own page of open jobs, shown once on a page that has a job. */
export function ssBoardHtml(v, L) {
    const job = v.cards.some((x) => x.kind === "job") && L.jobs;
    return `<header class="ss-top"><h2>${ssEsc(L.t("ss_board"))}</h2><span>${ssEsc(L.place)}</span><span class="ss-clock">${ssEsc(L.clock)}</span></header><div class="ss-board" data-wait-area data-shape="cards">${v.cards.length ? `<ul class="ss-cards" data-n="${v.cards.length}">${v.cards.map((x) => `<li class="ss-card ss-${x.kind}"><p><span class="ss-kind">${ssEsc(L.t(ssWord[x.kind]))}</span>${x.until ? `<strong class="ss-when">${ssEsc(ssWhen(x, L))}</strong>` : ""}</p><h3 dir="auto">${ssEsc(x.title)}</h3>${x.text ? `<p dir="auto">${ssEsc(x.text)}</p>` : ""}</li>`).join("")}</ul>` : `<p>${ssEsc(L.t("ss_none"))}</p>`}${job ? `<aside class="ss-jobs">${job}<span>${ssEsc(L.t("ss_apply"))}</span></aside>` : ""}</div>
    <footer class="ss-foot">${v.pages > 1 ? `<span><bdi dir="ltr">${L.digits(v.page + 1)} / ${L.digits(v.pages)}</bdi></span>` : ""}${L.footer}</footer>`;
}
export const ssNewForm = (today) => ({ kind: "news", title: "", text: "", from: today, until: "", open: false, why: [] });
/** The owner's list and form. Acts and typed fields start with ss:. */
export function ssManageHtml(s, f, role, today, L) {
    const { t } = L, may = ssMay(role), word = { waiting: "ss_waiting", soon: "ss_from", on: "ss_on", off: "ss_off", ended: "ss_ended" };
    const FIELD = { title: "ss-title", text: "ss-text", end: "ss-until", dates: "ss-until", full: "ss-title" };
    const say = (w) => (f.why.includes(w) ? noticeHtml(t, { level: "error", field: FIELD[w], text: t(w === "full" ? "ss_title" : w === "title" ? "ss_f_title" : w === "text" ? "ss_f_text" : "ss_f_until"), how: t(w === "dates" ? "ss_dates" : `ss_e_${w}`, { n: w === "title" ? SSR.title_max : w === "text" ? SSR.text_max : SSR.most }) }) : "");
    const rows = [...s.items].reverse().map((x) => {
        const st = s.state(x, today);
        return `<li class="ss-item"><p><strong dir="auto">${ssEsc(x.title)}</strong> <span class="tag">${ssEsc(t(ssWord[x.kind]))}</span></p>${x.text ? `<p dir="auto">${ssEsc(x.text)}</p>` : ""}
    <p class="sub">${ssEsc(t(word[st]))}${st === "soon" ? `: ${ssEsc(L.day(x.from))}` : ""}${x.until ? ` · ${ssEsc(ssWhen(x, L))}` : ""}</p>
    ${may ? `<div class="ss-acts">${st === "waiting" ? `<button type="button" class="ghost small" data-act="ss:yes:${x.id}">${ssEsc(t("ss_approve"))}</button>` : st === "ended" ? "" : `<button type="button" class="ghost small" data-act="ss:${x.off ? "on" : "off"}:${x.id}" aria-pressed="${!x.off}">${ssEsc(t(x.off ? "ss_off" : "ss_on"))}</button>`}<button type="button" class="ghost small" data-act="ss:del:${x.id}">${ssEsc(t("ss_remove"))}</button></div>` : ""}</li>`;
    }).join("");
    const kind = (k) => `<button type="button" class="ghost small" data-act="ss:kind:${k}" aria-pressed="${f.kind === k}">${ssEsc(t(ssWord[k]))}</button>`;
    const form = f.open ? `<div class="ss-form"><div class="ss-acts">${SSR.kinds.map(kind).join("")}</div>${say("full")}
      <label class="fld" for="ss-title"><span>${ssEsc(t("ss_f_title"))}</span><input id="ss-title" type="text" data-in="ss:title" value="${ssEsc(f.title)}" placeholder="${ssEsc(t("ss_h_title"))}"></label>${say("title")}
      <label class="fld" for="ss-text"><span>${ssEsc(t("ss_f_text"))}</span><textarea id="ss-text" rows="2" data-in="ss:text" data-draft="ss:text" placeholder="${ssEsc(t("ss_h_text"))}">${ssEsc(f.text)}</textarea></label>${say("text")}
      <div class="ss-days"><label class="fld" for="ss-from"><span>${ssEsc(t("ss_f_from"))}</span><input id="ss-from" type="date" placeholder="${ssEsc(L.day(today))}" data-in="ss:from" value="${ssEsc(f.from)}"></label><label class="fld" for="ss-until"><span>${ssEsc(t("ss_f_until"))}</span><input id="ss-until" type="date" placeholder="${ssEsc(L.day(today))}" data-in="ss:until" value="${ssEsc(f.until)}"></label></div>${say("end")}${say("dates")}
      <button type="button" class="primary" data-act="ss:save" data-saves>${ssEsc(t("ss_save"))}</button></div>` : `<button type="button" class="ghost" data-act="ss:new">+ ${ssEsc(t("ss_new"))}</button>`;
    return `<section class="ss-manage" data-item="screen_show"><h2>${ssEsc(t("ss_title"))}</h2><p class="sub">${ssEsc(t("ss_help"))}</p><p class="sub">${ssEsc(t("ss_board"))}: ${ssEsc(t("ss_board_help"))}</p>${rows ? `<ul class="ss-list">${rows}</ul>` : `<p class="sub">${ssEsc(t("ss_none"))}</p>`}${form}</section>`;
}
/** One tap or save from the list. True: it was ours. */
export function ssAct(a, s, f, who, now, today) {
    const [k, what = "", id = ""] = a.split(":");
    if (k !== "ss")
        return false;
    if (what === "new") {
        Object.assign(f, ssNewForm(today), { open: true });
        return true;
    }
    if (what === "kind") {
        f.kind = id;
        return true;
    }
    if (what === "save") {
        const r = s.add(f, who, now, today);
        if ("why" in r)
            f.why = r.why;
        else
            Object.assign(f, ssNewForm(today));
        return true;
    }
    if (what === "yes")
        s.approve(id, who, now);
    else if (what === "on" || what === "off")
        s.turn(id, what === "on", who, now);
    else if (what === "del")
        s.remove(id, who, now);
    return true;
}
/** What is typed: the field's data-in and its value. True: it was ours (nothing is drawn again while typing). */
export const ssInput = (k, value, f) => { const x = k.startsWith("ss:") ? k.slice(3) : ""; if (x !== "title" && x !== "text" && x !== "from" && x !== "until")
    return false; f[x] = value; return true; };
