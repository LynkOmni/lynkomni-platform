/** Visitors invited before the day (LynkAttend, build section 13). Rules: catalog/visitors.v1.json; the Python reference is core/visitors.py
 *  (contract/vectors/visitors.v1.json, `python3 tools/visitors_vectors.py` after a change). The kiosk never refuses anybody and never says
 *  why someone waits; names, codes and signatures never go into an event. */
import { screenName } from "./screenname.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";
import { VISITORS } from "./visitors.generated.js";
import { noticeHtml } from "./errorbox.js";
export function vpDayNo(d) { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(d); if (!m)
    return null; const x = Date.UTC(+m[1], +m[2] - 1, +m[3]); return new Date(x).toISOString().slice(0, 10) === d ? x / 86_400_000 : null; }
export function vpProblems(v, today) {
    const names = v.names.map((n) => n.trim()).filter(Boolean), a = vpDayNo(v.from), z = vpDayNo(v.until), t = vpDayNo(today), out = [];
    if (!names.length || names.length > VISITORS.names_at_once || names.some((n) => [...n].length > VISITORS.name_max))
        out.push("names");
    if (!v.host)
        out.push("host");
    if (a === null || z === null || a < t || z < a || z - a >= VISITORS.longest_days || a - t > VISITORS.ahead_days)
        out.push("days");
    if (!(v.start >= 0 && v.start < v.end && v.end <= 1439))
        out.push("times");
    return out;
}
export const vpPlainName = (name) => name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").normalize("NFC").toLowerCase().replace(/[^\p{L}\p{N}\p{M}]/gu, " ").split(/\s+/).filter(Boolean).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)).join(" ");
export function vpOnList(name, rows, today) {
    const n = vpPlainName(name), t = vpDayNo(today);
    return (n && rows.find((r) => vpPlainName(r.name) === n && t - vpDayNo(r.added) <= VISITORS.list_kept_days)) || null;
}
export function vpState(v, today) {
    if (v.cancelled)
        return "cancelled";
    if (v.refused)
        return "refused";
    if (v.log.length && v.log[v.log.length - 1].out === null)
        return "inside";
    if (v.approved === null)
        return today <= v.until ? "waiting" : "over";
    return today <= v.until ? "expected" : v.log.length ? "over" : "no_show";
}
export function vpDoor(v, today, minute) {
    const s = vpState(v, today);
    if (s === "inside")
        return "inside";
    if (s !== "expected")
        return "ask";
    if (today < v.from)
        return "other_day";
    if (minute < v.start - VISITORS.early_minutes)
        return "early";
    return minute > v.end ? "ask" : "ok";
}
export const vpPaperMark = (title, text) => shaHex(sha256(shaUtf8(`${title}\n${text}`)));
export function vpStep(v, paper, doc, listed) {
    if (v.paper && paper && v.signed?.mark !== paper.mark)
        return "paper";
    if (!VISITORS.documents.includes(doc))
        return "document";
    return doc === "none" || listed ? "manager" : "in";
}
export class LiveVisits {
    p;
    visits = [];
    list = [];
    paper = null;
    note = [];
    shown = [];
    form = { open: false, names: "", host: "", from: "", until: "", start: "09:00", end: "17:00", paper: false };
    pform = { title: "", text: "" };
    nform = { name: "", reason: "" };
    /** The kiosk's own steps; forgotten when the visitor leaves it. */
    kiosk = LiveVisits.fresh();
    wrong = 0;
    until = 0;
    constructor(p) {
        this.p = p;
    }
    static fresh() { return { step: "code", typed: "", say: "", visit: "", sign: "", agree: false, waits: false }; }
    today() { return new Intl.DateTimeFormat("en-CA", { timeZone: this.p.tz(), year: "numeric", month: "2-digit", day: "2-digit" }).format(this.p.now()); }
    minute() { const x = new Intl.DateTimeFormat("en-GB", { timeZone: this.p.tz(), hour: "2-digit", minute: "2-digit", hour12: false }).format(this.p.now()).split(":").map(Number); return (x[0] % 24) * 60 + x[1]; }
    get(id) { const v = this.visits.find((x) => x.id === id); if (!v)
        throw new Error("there is no such visit"); return v; }
    newCode() { for (;;) {
        const c = this.p.digits(VISITORS.code_digits);
        if (!this.visits.some((v) => v.code === c))
            return c;
    } }
    said(v, state) { this.p.emit("VisitPlanned", { visit_id: v.id, state, host_id: v.host }); }
    invite(d, who) {
        const why = vpProblems(d, this.today());
        if (why.length)
            return why;
        this.shown = [];
        for (const n of d.names.map((x) => x.trim()).filter(Boolean)) {
            const v = { id: this.p.id(), name: n, host: d.host, by: who.id, code: this.newCode(), from: d.from, until: d.until, start: d.start, end: d.end, paper: d.paper && this.paper !== null, approved: who.boss ? who.id : null, refused: false, cancelled: false, log: [], signed: null };
            this.visits.push(v);
            this.shown.push({ id: v.id, code: v.code });
            this.said(v, who.boss ? "expected" : "waiting");
        }
        return [];
    }
    decide(id, yes, boss) { const v = this.get(id); if (vpState(v, this.today()) !== "waiting")
        return; if (yes)
        v.approved = boss;
    else
        v.refused = true; this.said(v, yes ? "expected" : "refused"); }
    cancel(id) { const v = this.get(id), s = vpState(v, this.today()); if (s !== "waiting" && s !== "expected")
        return; v.cancelled = true; this.said(v, "cancelled"); }
    again(id) { const v = this.get(id); v.code = this.newCode(); this.shown = [{ id, code: v.code }]; }
    setPaper(title, text) {
        title = title.trim();
        text = text.trim();
        if (!title || !text || [...title].length > VISITORS.paper.title_max || [...text].length > VISITORS.paper.text_max)
            return false;
        const mark = vpPaperMark(title, text);
        if (this.paper?.mark !== mark)
            this.paper = { version: (this.paper?.version ?? 0) + 1, title, text, mark };
        return true;
    }
    checkName(name, reason) { if (!vpPlainName(name) || !reason.trim() || [...reason].length > VISITORS.reason_max || [...name].length > VISITORS.name_max)
        return false; this.list.push({ id: this.p.id(), name: name.trim(), reason: reason.trim(), added: this.today() }); return true; }
    /** A code at the kiosk. A wrong one and one that opens nothing now say the same, so nobody learns who is expected. */
    enter(code) {
        const k = this.kiosk, t = this.p.now();
        if (t < this.until) {
            k.say = "pause";
            k.typed = "";
            return;
        }
        const v = this.visits.find((x) => x.code === code);
        k.typed = "";
        if (!v) {
            this.wrong += 1;
            const stop = this.wrong >= VISITORS.wrong_tries;
            if (stop) {
                this.wrong = 0;
                this.until = t + VISITORS.pause_seconds * 1000;
            }
            k.say = stop ? "pause" : "ask";
            return;
        }
        this.wrong = 0;
        k.say = vpDoor(v, this.today(), this.minute());
        k.visit = k.say === "ask" ? "" : v.id;
        if (k.say === "ok")
            k.step = vpStep(v, this.paper, "official", false) === "paper" ? "paper" : "doc";
    }
    sign() {
        const k = this.kiosk, v = this.get(k.visit);
        if (!this.paper || !k.agree || !k.sign.trim() || [...k.sign].length > VISITORS.name_max)
            return false;
        v.signed = { mark: this.paper.mark };
        this.p.emit("VisitorPaperSigned", { visit_id: v.id, mark: this.paper.mark });
        k.step = "doc";
        k.sign = "";
        return true;
    }
    arrive(doc) {
        const k = this.kiosk, v = this.get(k.visit), s = vpStep(v, this.paper, doc, vpOnList(v.name, this.list, this.today()) !== null);
        if (s === "paper" || s === "document")
            return;
        v.log.push({ in: this.p.now(), out: null, visitor: this.p.signIn(v, doc, s === "manager") });
        k.waits = s === "manager";
        k.step = "done";
    }
    /** LynkAttend says a visitor left, or was not let in. */
    left(visitor) { for (const v of this.visits)
        for (const l of v.log)
            if (l.visitor === visitor && l.out === null)
                l.out = this.p.now(); }
}
const vpE = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const vpMin = (s) => { const m = /^(\d\d):(\d\d)$/.exec(s); return m ? +m[1] * 60 + +m[2] : -1; };
const vpWhen = (v, L) => `${L.day(v.from)}${v.until === v.from ? "" : ` – ${L.day(v.until)}`}, ${L.time(v.start)} – ${L.time(v.end)}`;
const VP_WORD = { waiting: "vp_waiting", expected: "vp_is_expected", inside: "ppl_at_vstate_inside", over: "ppl_at_vstate_left", no_show: "ppl_missed", refused: "ppl_at_vstate_refused", cancelled: "vp_cancelled" };
const vpBtn = (act, text, cls = "ghost small", attrs = "") => `<button type="button" class="${cls}" data-act="${act}" ${attrs}>${vpE(text)}</button>`;
const vpField = (id, label, input) => `<label class="fld" for="${id}"><span>${vpE(label)}</span>${input}</label>`;
/** The business's side: who is expected, the invitation, the paper, and for managers the names to check. Acts and fields start with vp:. */
export function vpManageHtml(s, people, L) {
    const { t } = L, f = s.form, today = s.today(), host = (id) => people.find((p) => p.id === id)?.name ?? "", FIELD = { names: "vp-names", host: "vp-host", days: "vp-until", times: "vp-end" }, NAME = { names: "vp_names", host: "ppl_at_host", days: "vp_last", times: "vp_to" };
    const say = (w) => (s.note.includes(w) ? noticeHtml(t, { level: "error", field: FIELD[w], text: t(NAME[w]), how: t(`vp_e_${w}`, { n: w === "names" ? VISITORS.names_at_once : VISITORS.longest_days }) }) : "");
    const rows = s.visits.filter((v) => { const x = vpState(v, today); return x !== "over" && x !== "cancelled"; }).map((v) => {
        const st = vpState(v, today), c = s.shown.find((x) => x.id === v.id);
        return `<li class="vp-item"><p><strong dir="auto">${vpE(v.name)}</strong> <span class="tag">${vpE(t(VP_WORD[st]))}</span></p><p class="sub">${vpE(t("ppl_at_visiting", { name: host(v.host) }))} · ${vpE(vpWhen(v, L))}</p>${c ? `<p class="vp-code" role="status">${vpE(t("vp_code", { name: v.name, code: c.code }))}</p>` : ""}
    <div class="vp-acts">${st === "waiting" && L.boss ? vpBtn(`vp:yes:${v.id}`, t("vp_approve")) + vpBtn(`vp:no:${v.id}`, t("ppl_at_refuse")) : ""}${st === "expected" ? vpBtn(`vp:code:${v.id}`, t("vp_new_code")) : ""}${st === "waiting" || st === "expected" ? vpBtn(`vp:cancel:${v.id}`, t("vp_cancel")) : ""}</div></li>`;
    }).join("");
    const form = f.open ? `<div class="vp-form">${vpField("vp-names", t("vp_names"), `<textarea id="vp-names" aria-label="${vpE(t("vp_names"))}" rows="3" data-in="vp:names" data-draft="vp:names" placeholder="${vpE(t("hint_name"))}">${vpE(f.names)}</textarea>`)}${say("names")}
      ${vpField("vp-host", t("ppl_at_host"), `<select id="vp-host" data-in="vp:host"><option value="">${vpE(t("ppl_at_host"))}</option>${people.map((p) => `<option value="${p.id}"${f.host === p.id ? " selected" : ""}>${vpE(p.name)}</option>`).join("")}</select>`)}${say("host")}
      <div class="vp-two">${vpField("vp-from", t("vp_first"), `<input id="vp-from" aria-label="${vpE(t("vp_first"))}" type="date" placeholder="${vpE(L.day(today))}" data-in="vp:from" value="${vpE(f.from)}">`)}${vpField("vp-until", t("vp_last"), `<input id="vp-until" aria-label="${vpE(t("vp_last"))}" type="date" placeholder="${vpE(L.day(today))}" data-in="vp:until" value="${vpE(f.until)}">`)}</div>${say("days")}
      <div class="vp-two">${vpField("vp-start", t("vp_from"), `<input id="vp-start" aria-label="${vpE(t("vp_from"))}" type="time" placeholder="09:00" data-in="vp:start" value="${vpE(f.start)}">`)}${vpField("vp-end", t("vp_to"), `<input id="vp-end" aria-label="${vpE(t("vp_to"))}" type="time" placeholder="17:00" data-in="vp:end" value="${vpE(f.end)}">`)}</div>${say("times")}
      ${s.paper ? vpBtn("vp:paper", t("vp_need"), "ghost small", `aria-pressed="${f.paper}"`) : ""}${vpBtn("vp:save", t("vp_invite"), "primary", "data-saves")}</div>` : vpBtn("vp:open", `+ ${t("vp_invite")}`, "ghost");
    const card = (item, title, body) => `<section class="card ph-card vp-card" data-item="${item}"><h2>${vpE(title)}</h2>${body}</section>`, none = `<p class="sub">${vpE(t("ppl_at_no_visitors"))}</p>`;
    const P = s.pform, N = s.nform;
    return card("visits_expected", t("vp_expected"), `${rows ? `<ul class="vp-list">${rows}</ul>` : none}${form}`) + (L.boss ? card("visits_paper", t("vp_paper"), `${vpField("vp-pt", t("vp_f_title"), `<textarea id="vp-pt" aria-label="${vpE(t("vp_f_title"))}" rows="2" data-in="vp:ptitle" data-draft="vp:ptitle" placeholder="${vpE(t("vp_paper"))}">${vpE(P.title)}</textarea>`)}${vpField("vp-px", t("vp_f_text"), `<textarea id="vp-px" aria-label="${vpE(t("vp_f_text"))}" rows="5" data-in="vp:ptext" data-draft="vp:ptext" placeholder="${vpE(t("vp_k_agree"))}">${vpE(P.text)}</textarea>`)}${vpBtn("vp:psave", t("ppl_sv_save"), "primary", "data-saves")}`)
        + card("visits_check", t("vp_list"), `<p class="sub">${vpE(t("vp_list_help"))}</p>${s.list.length ? `<ul class="vp-list">${s.list.map((x) => `<li class="vp-item"><p><strong dir="auto">${vpE(x.name)}</strong></p><p class="sub" dir="auto">${vpE(x.reason)}</p><div class="vp-acts">${vpBtn(`vp:forget:${x.id}`, t("ppl_sv_remove"))}</div></li>`).join("")}</ul>` : ""}<div class="vp-two">${vpField("vp-nn", t("ppl_at_name"), `<input id="vp-nn" aria-label="${vpE(t("ppl_at_name"))}" type="text" autocomplete="off" data-in="vp:nname" placeholder="${vpE(t("hint_name"))}" value="${vpE(N.name)}">`)}${vpField("vp-nr", t("vp_reason"), `<input id="vp-nr" aria-label="${vpE(t("vp_reason"))}" type="text" autocomplete="off" data-in="vp:nreason" placeholder="${vpE(t("vp_reason"))}" value="${vpE(N.reason)}">`)}</div>${vpBtn("vp:nadd", t("vp_add"), "ghost", "data-saves")}`) : "");
}
/** The kiosk: the code, the paper, the document, then welcome or please wait. */
export function vpKioskHtml(s, people, L) {
    const { t } = L, k = s.kiosk, v = s.visits.find((x) => x.id === k.visit);
    if (k.step === "code") {
        const why = !k.say || k.say === "ok" ? "" : k.say === "pause" ? t("ppl_door_paused") : (k.say === "early" || k.say === "other_day") && v ? t("vp_k_when", { when: vpWhen(v, L) }) : t("vp_k_no");
        return `<div class="vp-kiosk"><h3>${vpE(t("vp_k_type"))}</h3><p class="vp-dots" dir="ltr" role="status" aria-label="${k.typed.length}">${Array.from({ length: VISITORS.code_digits }, (_, i) => `<span>${vpE(k.typed[i] ?? "")}</span>`).join("")}</p>${why ? `<p class="notice" role="status">${vpE(why)}</p>` : ""}
      <div class="ph-keys" dir="ltr">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button type="button" data-act="vp:d:${n}">${n}</button>`).join("")}<button type="button" data-act="vp:back" aria-label="${vpE(t("ppl_at_delete_key"))}">${L.icon("ui-arrow-left")}</button><button type="button" data-act="vp:d:0">0</button><span></span></div></div>`;
    }
    if (k.step === "paper" && s.paper)
        return `<div class="vp-kiosk"><h3 dir="auto">${vpE(s.paper.title)}</h3><div class="vp-text" dir="auto" tabindex="0">${vpE(s.paper.text)}</div>
      <button type="button" class="ghost vp-agree" data-act="vp:agree" aria-pressed="${k.agree}">${k.agree ? L.icon("ui-check") : ""}<span>${vpE(t("vp_k_agree"))}</span></button>${vpField("vp-sign", t("vp_k_sign"), `<input id="vp-sign" aria-label="${vpE(t("vp_k_sign"))}" type="text" autocomplete="off" data-in="vp:sign" placeholder="${vpE(t("hint_name"))}" value="${vpE(k.sign)}">`)}${vpBtn("vp:signed", t("vp_sign"), "primary")}</div>`;
    if (k.step === "doc")
        return `<div class="vp-kiosk"><h3>${vpE(t("vp_k_id"))}</h3>${VISITORS.documents.map((d) => vpBtn(`vp:doc:${d}`, t(`ppl_at_doc_${d}`), "kchoice")).join("")}</div>`;
    return `<div class="vp-kiosk" role="status"><span class="bigcheck">${L.icon(k.waits ? "ui-clock" : "ui-check")}</span><h3>${vpE(k.waits ? t("vp_k_hold") : t("vp_k_done", { host: screenName(people.find((p) => p.id === v?.host) ?? { name: "" }, L.names) }))}</h3>${vpBtn("go:home", t("ppl_at_done"), "primary")}</div>`;
}
export function vpAct(a, s, who) {
    const [x, what = "", id = ""] = a.split(":");
    if (x !== "vp")
        return false;
    const k = s.kiosk, f = s.form;
    if (what === "d") {
        if (k.typed.length < VISITORS.code_digits)
            k.typed += id;
        if (k.typed.length === VISITORS.code_digits)
            s.enter(k.typed);
        else
            k.say = "";
    }
    else if (what === "back")
        k.typed = k.typed.slice(0, -1);
    else if (what === "agree")
        k.agree = !k.agree;
    else if (what === "signed")
        s.sign();
    else if (what === "doc")
        s.arrive(id);
    else if (what === "open")
        Object.assign(f, { open: true, names: "", host: "", from: s.today(), until: s.today(), paper: s.paper !== null });
    else if (what === "paper")
        f.paper = !f.paper;
    else if (what === "save") {
        s.note = s.invite({ names: f.names.split("\n"), host: f.host, from: f.from, until: f.until, start: vpMin(f.start), end: vpMin(f.end), paper: f.paper }, who);
        if (!s.note.length)
            f.open = false;
    }
    else if (what === "code")
        s.again(id);
    else if (what === "cancel")
        s.cancel(id);
    else if (!who.boss)
        return true;
    else if (what === "yes" || what === "no")
        s.decide(id, what === "yes", who.id);
    else if (what === "psave")
        s.setPaper(s.pform.title, s.pform.text);
    else if (what === "nadd") {
        if (s.checkName(s.nform.name, s.nform.reason))
            s.nform = { name: "", reason: "" };
    }
    else if (what === "forget")
        s.list = s.list.filter((n) => n.id !== id);
    return true;
}
/** What is typed. True: it was ours. */
export function vpInput(key, value, s) {
    if (!key.startsWith("vp:"))
        return false;
    const x = key.slice(3), f = s.form;
    if (x === "names" || x === "host" || x === "from" || x === "until" || x === "start" || x === "end")
        f[x] = value;
    else if (x === "ptitle")
        s.pform.title = value.replace(/\s*\n\s*/g, " ");
    else if (x === "ptext")
        s.pform.text = value;
    else if (x === "nname")
        s.nform.name = value;
    else if (x === "nreason")
        s.nform.reason = value;
    else if (x === "sign")
        s.kiosk.sign = value;
    return true;
}
