/** This device (LITE UPDATE 96 L5, L7, L10 and L11 with COOKIE UPDATE 99, build section 7; account.lynkomni.com/device): the space
 *  LynkOmni uses here, the services downloaded, light LynkOmni and the month's mobile data with the person's own limit. The rules are
 *  catalog/lite.v1.json (core/lite.py is the reference; `python3 tools/lite_vectors.py` after a change) and what is kept is
 *  catalog/storage.v1.json. Clear my settings never touches what waits to be sent. Words dv_; acts and typing carry the host's prefix. */
import { LITE_DEVICE } from "./litedevice.generated.js";
import { noticeHtml } from "./errorbox.js";
const DV_MB = 1_000_000;
export function dvMove(state, action, unsent = 0) {
    if (action === "remove" && unsent > 0)
        return [state, "unsent"];
    const to = LITE_DEVICE.modules.moves[state]?.[action];
    return to ? [to, null] : [state, "state"];
}
export function dvAdd(kept, month, kind, size, wifi = false) {
    const same = kept?.month === month, by = same ? { ...kept.by } : {};
    let far = same ? kept.wifi : 0;
    if (LITE_DEVICE.meter.kinds.includes(kind) && Number.isInteger(size) && size > 0) {
        if (wifi)
            far += size;
        else
            by[kind] = (by[kind] ?? 0) + size;
    }
    return { month, by, wifi: far };
}
export function mdvState(kept, month, limitMb = 0) {
    const used = kept?.month === month ? Object.values(kept.by).reduce((s, n) => s + n, 0) : 0, limit = limitMb * DV_MB;
    return { used, limit, level: !limit ? "fine" : used >= limit ? "reached" : used * 10_000 >= limit * LITE_DEVICE.meter.near_bp ? "near" : "fine" };
}
export const dvMayUse = (what, level, wifi = false) => wifi || level !== "reached" || LITE_DEVICE.meter.past_limit.includes(what);
const mdvEsc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export class MyDevice {
    c;
    services;
    meter = null;
    limit = 0;
    note = null;
    constructor(c, services, sample) {
        this.c = c;
        this.services = services;
        this.meter = sample;
        try {
            const k = JSON.parse(c.read() ?? "null");
            if (k && typeof k.limit === "number" && LITE_DEVICE.meter.limits_mb.includes(k.limit))
                this.limit = k.limit;
            if (k?.meter?.month && k.meter.by)
                this.meter = k.meter;
        }
        catch { /* a damaged value counts as none */ }
    }
    save() { this.c.keep(JSON.stringify({ meter: this.meter, limit: this.limit })); }
    size(n) {
        const [v, unit] = n >= 1_000_000_000 ? [n / 1_000_000_000, "gigabyte"] : n >= DV_MB ? [n / DV_MB, "megabyte"] : [n / 1000, "kilobyte"];
        try {
            return new Intl.NumberFormat(this.c.lang(), { style: "unit", unit, unitDisplay: "short", maximumFractionDigits: n >= DV_MB && v < 100 ? 1 : 0 }).format(v);
        }
        catch {
            return `${Math.round(v)} ${unit === "gigabyte" ? "GB" : unit === "megabyte" ? "MB" : "KB"}`;
        }
    }
    month() { return this.c.today().slice(0, 7); }
    /** Something came over the network. */
    count(kind, size, wifi) { this.meter = dvAdd(this.meter, this.month(), kind, size, wifi); this.save(); }
    level() { return mdvState(this.meter, this.month(), this.limit).level; }
    html() {
        const t = this.c.t, p = this.c.prefix, k = this.c.kept(), here = this.services.filter((s) => s.state === "here"), got = here.reduce((s, x) => s + x.bytes, 0), n = this.c.waiting(), m = mdvState(this.meter, this.month(), this.limit);
        const btn = (act, word, cls = "secondary", v, why = "") => `<button type="button" class="${cls}" data-act="${mdvEsc(p + act)}"${why ? ` disabled data-why="${mdvEsc(why)}"` : ""}><span>${mdvEsc(t(word, v))}</span></button>`;
        const row = (word, right) => `<li><span>${mdvEsc(t(word))}</span><strong>${mdvEsc(right)}</strong></li>`;
        const list = (rows, why) => `<ul class="rw-list dv-list" role="list" data-order="fixed" data-why="${why}">${rows}</ul>`;
        const next = ((d) => { d.setUTCMonth(d.getUTCMonth() + 1); return new Intl.DateTimeFormat(this.c.lang(), { day: "numeric", month: "long", timeZone: "UTC" }).format(d); })(new Date(`${this.month()}-01T00:00:00Z`));
        const by = LITE_DEVICE.meter.kinds.map((x) => row(`dv_d_${x}`, this.size(this.meter?.month === this.month() ? this.meter.by[x] ?? 0 : 0))).join("");
        const told = this.note ? noticeHtml(t, this.note) : "", bar = m.limit ? `<progress max="100" value="${Math.min(100, Math.floor((m.used * 100) / m.limit))}" aria-label="${mdvEsc(t("dv_data"))}"></progress>` : "";
        return `<div class="rw dv">${told}<div class="rw-cards"><section class="card rw-card"><h2>${mdvEsc(t("dv_space"))}</h2><p class="dv-big">${mdvEsc(this.size(k.essential + k.your_choice + k.files + got))}</p>
        ${list(row("dv_k_files", this.size(k.files)) + row("dv_services", this.size(got)) + row("dv_k_choice", this.size(k.your_choice)) + row("dv_k_essential", this.size(k.essential)), "anchors")}
        <p class="note">${mdvEsc(n ? t("dv_unsent", { n }) : t("dv_nothing_waits"))}</p><div class="actions">${btn("clear", "dv_clear")}</div></section>
      <section class="card rw-card"><h2>${mdvEsc(t("dv_data"))}</h2><p class="dv-big">${mdvEsc(this.size(m.used))}</p>${bar}${m.level === "fine" ? "" : noticeHtml(t, { level: "warning", text: t(m.level === "near" ? "dv_near" : "dv_reached", { used: this.size(m.used), limit: this.size(m.limit), day: next }) })}${list(by, "anchors")}
        <label class="field" for="dv-limit"><span>${mdvEsc(t("dv_limit"))}</span><select id="dv-limit" data-in="${mdvEsc(p)}limit"><option value="0"${this.limit ? "" : " selected"}>${mdvEsc(t("dv_no_limit"))}</option>${LITE_DEVICE.meter.limits_mb.map((x) => `<option value="${x}"${x === this.limit ? " selected" : ""}>${mdvEsc(this.size(x * DV_MB))}</option>`).join("")}</select></label><p class="note">${mdvEsc(t("dv_data_rule"))}</p></section>
      <section class="card rw-card"><h2>${mdvEsc(t("dv_services"))}</h2><p class="note">${mdvEsc(t("dv_services_rule"))}</p><ul class="rw-list dv-list" role="list" data-order="alpha">${this.services.map((s) => `<li data-label="${mdvEsc(s.name)}"><span><strong>${mdvEsc(s.name)}</strong><span class="note">${mdvEsc(s.plain)} · ${mdvEsc(this.size(s.bytes))}</span></span>${s.state === "here" ? btn(`remove:${s.id}`, "remove", "link", undefined, s.unsent ? t("dv_unsent", { n: s.unsent }) : "") : s.state === "coming" ? `<span class="note" role="status">${mdvEsc(t("loading"))}</span>` : btn(`open:${s.id}`, "dv_download")}</li>`).join("")}</ul></section>
      <section class="card rw-card"><h2>${mdvEsc(t("dv_light"))}</h2><p class="note">${mdvEsc(t("dv_light_rule"))}</p><div class="kd-pick" role="group" aria-label="${mdvEsc(t("dv_light"))}">${LITE_DEVICE.choices.map((x) => `<button type="button" class="secondary${x === this.c.light() ? " on" : ""}" data-act="${mdvEsc(p)}light:${x}" aria-pressed="${x === this.c.light()}">${mdvEsc(t(`dv_l_${x}`))}</button>`).join("")}</div></section></div></div>`;
    }
    act(a) {
        if (!a.startsWith(this.c.prefix))
            return false;
        const [k = "", v = ""] = a.slice(this.c.prefix.length).split(":"), s = this.services.find((x) => x.id === v), t = this.c.t;
        this.note = null;
        if (k === "clear") {
            this.c.clear();
            this.limit = 0;
            this.save();
            this.note = { level: "success", text: t("dv_cleared") };
        }
        if (k === "light")
            this.c.setLight(v);
        if (s && k === "remove")
            s.state = dvMove(s.state, "remove", s.unsent)[0];
        if (s && k === "open") {
            if (!this.c.online() || !dvMayUse("pages", this.level()))
                this.note = { level: "warning", text: t(this.c.online() ? "dv_waits_wifi" : "state_offline_body") };
            else {
                s.state = dvMove(s.state, "open")[0];
                this.c.later(() => { s.state = dvMove(s.state, this.c.online() ? "arrived" : "stopped")[0]; if (s.state === "here")
                    this.count("pages", s.bytes, false); this.c.draw(); });
            }
        }
        return true;
    }
    input(name, value) { if (name !== `${this.c.prefix}limit`)
        return false; this.limit = Number(value) || 0; this.save(); return true; }
}
