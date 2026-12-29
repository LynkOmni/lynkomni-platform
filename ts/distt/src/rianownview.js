/** The owner's page for a business's own computer (LynkRian improvements 1, 24 and 25): the computer answers for the shop's own devices, the
 *  owner lets each device in once, other computers may share the hard questions, and the owner says when those run. The computer's program
 *  (services/rian_host.py) decides; this page only shows and asks. Prefix rn:own:. Words: web/rian (rn_own_), only on pages that import it. */
import { qrSvg } from "./qr.js";
import { esc } from "./shell.js";
const RN_TIME = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
/** Hands the code to this computer as a small file, for a computer without a camera; nothing is sent anywhere. */
function rnOwnKeep(name, text) { const u = URL.createObjectURL(new Blob([text], { type: "text/plain" })), a = document.createElement("a"); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 1000); }
export class RnOwnView {
    h;
    title;
    form = "";
    name = "";
    who = [];
    ticket = "";
    sure = "";
    why = "";
    time = null;
    constructor(h) {
        this.h = h;
        this.title = h.t("rn_own_title");
    }
    leave() { this.form = ""; this.ticket = ""; this.sure = ""; this.why = ""; this.time = null; }
    act(a) {
        const [, k, x = ""] = /^(\w+)(?::(.*))?$/s.exec(a) ?? [], p = this.h.place, was = this.time;
        this.why = "";
        if (k === "on") {
            if (!p.turn(!p.state().on))
                this.why = "rn_own_full";
            this.form = "";
            this.ticket = "";
        }
        else if (k === "add") {
            this.leave();
            this.time = was;
            this.form = x === "computer" ? "computer" : "device";
            this.name = "";
            this.who = [];
        }
        else if (k === "who")
            this.who = this.who.includes(x) ? this.who.filter((w) => w !== x) : [...this.who, x];
        else if (k === "show") {
            if (!this.name.trim() || this.form === "device" && !this.who.length) {
                this.why = "rn_why_empty";
                return;
            }
            const r = this.form === "device" ? p.device(this.name.trim(), this.who) : p.computer(this.name.trim());
            if (r.ok)
                this.ticket = r.ticket;
            else
                this.why = "rn_own_full";
        }
        else if (k === "file")
            (this.h.keep ?? rnOwnKeep)(`${this.name.trim().replace(/[^\p{L}\p{N} ._-]/gu, "")}.txt`, this.ticket);
        else if (k === "close") {
            this.form = "";
            this.ticket = "";
        }
        else if (k === "sure")
            this.sure = this.sure === x ? "" : x;
        else if (k === "remove") {
            p.remove(x);
            this.sure = "";
        }
        else if (k === "hours") {
            const [from, to] = (this.time ?? p.state().hours ?? ["", ""]).map((v) => v.trim());
            if (!from && !to) {
                p.hours(null);
                this.time = null;
            }
            else if (RN_TIME.test(from) && RN_TIME.test(to)) {
                p.hours([from, to]);
                this.time = null;
            }
            else
                this.why = "rn_own_bad";
        }
    }
    input(name, value) {
        if (name === "name")
            this.name = Array.from(value).slice(0, 40).join("");
        else if (name === "from" || name === "to") {
            const t = this.time ?? [...(this.h.place.state().hours ?? ["", ""])];
            t[name === "from" ? 0 : 1] = value;
            this.time = t;
        }
    }
    b(act, word, cls = "", icon = "", off = false) { return `<button type="button" class="${cls}" data-act="rn:own:${esc(act)}"${off ? " disabled" : ""}>${icon ? `<span class="ic" aria-hidden="true">${this.h.icon(icon)}</span>` : ""}<span>${esc(this.h.t(word))}</span></button>`; }
    field(name, word, hint, value, time = false) { return `<div class="rn-field"><label for="rn-own-${name}">${esc(this.h.t(word))}</label><input id="rn-own-${name}" data-in="rn:own:${name}" autocomplete="off" placeholder="${esc(hint)}" value="${esc(value)}"${time ? ' dir="ltr"' : ""}></div>`; }
    note(word) { return `<p class="rn-note warn" role="status"><span class="ic" aria-hidden="true">${this.h.icon("ui-warning")}</span><span>${esc(this.h.t(word))}</span></p>`; }
    formHtml() {
        const t = this.h.t;
        if (this.ticket)
            return `<div class="rn-own-code">${qrSvg(this.ticket, t("rn_own_scan"), esc)}<div class="rn-field"><strong>${esc(this.name)}</strong><p>${esc(t("rn_own_scan"))}</p><div class="rn-row">${this.b("file", "rn_own_file")}${this.b("close", "rn_back", "rn-plain")}</div></div></div>`;
        return `${this.field("name", "rn_own_name", t("rn_own_hint"), this.name)}${this.form === "device" ? `<fieldset class="rn-own-who"><legend class="rn-lab">${esc(t("rn_own_who"))}</legend><div class="rn-ticks">${this.h.people().map((p, i) => `<label class="rn-tick" for="rn-own-p${i}"><input type="checkbox" id="rn-own-p${i}" data-act="rn:own:who:${esc(p.id)}"${this.who.includes(p.id) ? " checked" : ""}><span dir="auto">${esc(p.name)}</span></label>`).join("")}</div></fieldset>` : ""}${this.why ? this.note(this.why) : ""}<div class="rn-row">${this.b("show", "rn_own_show", "rn-go")}${this.b("close", "rn_back", "rn-plain")}</div>`;
    }
    rows(list) {
        const names = new Map(this.h.people().map((p) => [p.id, p.name]));
        if (!list.length)
            return `<p class="rn-dim">${esc(this.h.t("rn_own_none"))}</p>`;
        return `<ul class="rn-figs" data-order="fixed" data-why="time_size">${list.map((d) => `<li><strong dir="auto">${esc(d.name)}</strong>${this.sure === d.key ? "" : this.b(`sure:${d.key}`, "rn_ts_remove", "rn-plain")}${d.people ? `<span dir="auto">${esc(d.people.map((p) => names.get(p) ?? "").filter(Boolean).join(" · "))}</span>` : ""}${this.sure === d.key ? `<div class="rn-row"><span>${esc(this.h.t("rn_own_sure"))}</span>${this.b(`remove:${d.key}`, "rn_ts_remove", "rn-go")}${this.b(`sure:${d.key}`, "rn_back", "rn-plain")}</div>` : ""}</li>`).join("")}</ul>`;
    }
    /** used and limit: the plan's own words for how many computers it holds ("2 of 3 used"), empty without a limit. */
    html(counted) {
        const t = this.h.t, s = this.h.place.state(), time = this.time ?? s.hours ?? ["", ""];
        if (s.weak)
            return `<p class="rn-dim">${esc(t("rn_own_lead"))}</p>${this.note("rn_own_weak")}`;
        return `<p class="rn-dim">${esc(t("rn_own_lead"))}</p><section class="rn-card"><label class="rn-tick" for="rn-own-on"><input type="checkbox" id="rn-own-on" data-act="rn:own:on"${s.on ? " checked" : ""}><span>${esc(t("rn_own_on"))}</span></label>${counted ? `<p class="rn-dim">${esc(counted)}</p>` : ""}${this.why === "rn_own_full" && !this.form ? this.note(this.why) : ""}</section>${s.on ? `<section class="rn-card"><h3>${esc(t("rn_own_devices"))}</h3>${this.rows(s.devices)}${this.form === "device" ? this.formHtml() : `<div class="rn-row">${this.b("add:device", "rn_own_let", "", "ui-plus")}</div>`}</section>
      <section class="rn-card"><h3>${esc(t("rn_own_help"))}</h3>${this.rows(s.computers)}${this.form === "computer" ? this.formHtml() : `<div class="rn-row">${this.b("add:computer", "rn_own_add", "", "ui-plus")}</div>`}</section>
      <section class="rn-card"><h3>${esc(t("rn_own_hours"))}</h3><p class="rn-dim">${esc(t("rn_own_any"))}</p><div class="rn-own-time">${this.field("from", "rn_own_from", "19:00", time[0], true)}${this.field("to", "rn_own_to", "07:00", time[1], true)}</div>${this.why === "rn_own_bad" ? this.note(this.why) : ""}<div class="rn-row">${this.b("hours", "rn_own_save", "rn-go")}</div></section>` : ""}`;
    }
}
/** The page on sample data: the same rules as the computer's program, with nothing running behind it. */
export class RnOwnSample {
    limit;
    n = 2;
    on = true;
    times = ["19:00", "07:00"];
    devices;
    computers = [];
    constructor(limit, first, people) {
        this.limit = limit;
        this.devices = [{ key: "d1", name: first, people }];
    }
    state() { return { on: this.on, weak: false, used: (this.on ? 1 : 0) + this.computers.length, devices: this.devices, computers: this.computers, hours: this.times }; }
    room() { const l = this.limit(); return l === null || this.state().used < l; }
    turn(on) { if (on && !this.room())
        return false; this.on = on; return true; }
    device(name, people) { if (!this.on)
        return { ok: false, why: "off" }; const key = `d${this.n++}`; this.devices.push({ key, name, people }); return { ok: true, ticket: `SAMPLE.${key}` }; }
    computer(name) { if (!this.on)
        return { ok: false, why: "off" }; if (!this.room())
        return { ok: false, why: "plan" }; const key = `c${this.n++}`; this.computers.push({ key, name }); return { ok: true, ticket: `SAMPLE.${key}` }; }
    remove(key) { for (const l of [this.devices, this.computers]) {
        const i = l.findIndex((d) => d.key === key);
        if (i >= 0)
            l.splice(i, 1);
    } }
    hours(h) { this.times = h; }
}
