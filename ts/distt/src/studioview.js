/** Own apps and spaces on screen (build section 11; ts/src/studiolive.ts): the spaces a person belongs to with what waits for them, the business's own
 *  apps in use (several records at once in the shared table, one record with its steps and history, totals), and the builder: tables, fields, steps and
 *  who may do what, tried and sent for someone else's yes. Pages are drawn only here; words live in web/office (prefix ow_). The host binds data-act and
 *  data-in (of:ow:...). */
import { copyIconHtml } from "./copyfield.js";
import { STUDIO } from "./studio.generated.js";
import { LiveStudio } from "./studiolive.js";
import { noticeHtml } from "./errorbox.js";
import { StDevice, SY_OFFLINE, SyCloud, syRun } from "./studiosync.js";
import { DataGrid } from "./datagrid.js";
import { asciiDigits } from "./codefield.js";
export const OW_PAGES = ["ow_spaces", "ow_use", "ow_build", "ow_people"];
const owEsc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const ALL = { owner: "all", manager: "all", accountant: "all", staff: "all" }, TEAM = ["owner", "manager", "staff"], LEAD = ["owner", "manager"];
/** The services a space may gather. */
const OW_SERVICES = ["lynkpos", "lynkstock", "lynkacc", "lynkinv", "lynkcrm", "lynkstat", "lynkchat", "lynkhr", "lynkproject", "lynkfiles", "lynkqueue", "lynkattend"], OW_NAMES = { lynkpos: "LynkPOS", lynkstock: "LynkStock", lynkacc: "LynkAcc", lynkinv: "LynkInv", lynkcrm: "LynkCRM", lynkstat: "LynkStat", lynkchat: "LynkChat", lynkhr: "LynkHR", lynkproject: "LynkProj", lynkfiles: "LynkFiles", lynkqueue: "LynkQueue", lynkattend: "LynkAttend" };
const OW_MANY = ["text", "number", "money", "date", "yes_no", "choice", "person", "link"];
/** Words this page shares with the other office pages. */
const OW_SAME = { "ow_why_online": "fd_go_online", "ow_why_refused": "ow_why_needs", "ow_kit_requests": "bu_requests", "ow_state_draft": "of_state_draft", "ow_state_sent": "of_claim_submitted", "ow_state_live": "fb_state_live", "ow_kind_text": "sd_col_text", "ow_kind_number": "of_ftype_number", "ow_kind_money": "of_col_amount", "ow_kind_date": "of_col_date", "ow_kind_yes_no": "gv_t_yes_no", "ow_kind_choice": "of_ftype_choice", "ow_kind_person": "gl_col_person", "ow_kind_formula": "of_formula", "ow_link_customer": "of_customer", "ow_link_invoice": "of_doc_invoice", "ow_link_item": "of_item", "ow_link_project": "gl_dim_project", "ow_did_added": "acl_mv_add", "ow_did_changed": "fw_log_edited", "ow_did_removed": "pt_ps_removed", "ow_did_restored": "gw_put_back", "ow_why_name": "fw_why_name", "ow_bad_link": "ag_why_not_found", "ow_w_name": "crl_f_name", "ow_w_what": "of_col_what", "ow_w_customer": "of_customer", "ow_w_hours": "co_unit_hours", "ow_w_parts": "cpq_f_parts", "ow_w_total": "of_total", "ow_w_s_new": "of_stage_new", "ow_w_s_check": "of_col_check", "ow_w_s_done": "of_done", "ow_w_cost": "acl_e_expense", "ow_w_visits": "of_fig_visits", "ow_w_day": "sc_f_day", "ow_w_s_left": "gr_entry_exited", "ow_w_requests": "cd_requests", "ow_w_why": "of_credit_reason", "ow_w_s_yes": "of_claim_approved", "ow_w_s_no": "sc_f_refused", "ow_bad_limit": "gl_why_bulk_max", "ow_bad_double": "ow_why_double", "ow_bad_name": "fw_why_name", "ow_bad_needed": "mk_col_needed", "ow_bad_empty": "mk_col_needed", "ow_bad_text": "gl_why_bulk_max", "ow_bad_unknown": "ag_why_not_found", "ow_bad_number": "ow_bad_fit", "ow_why_role": "fw_why_role", "ow_why_step": "sd_why_state", "ow_why_state": "sd_why_state", "ow_why_changed": "ow_why_needs", "ow_why_unknown": "fw_why_missing", "ow_why_empty": "acl_why_choose_first", "ow_why_roles": "acl_why_choose_first", "ow_why_gone": "fw_why_missing", "ow_kit_blank": "bd_kind_table", "ow_did_moved": "pl_f_step", "ow_w_s_asked": "of_claim_submitted", "ow_w_due": "acl_f_due", "ow_w_meets": "gl_col_person", "ow_bad_number_short": "ow_bad_fit", "ow_bad_low": "ow_bad_fit", "ow_bad_high": "ow_bad_fit", "ow_bad_date": "ow_bad_fit", "ow_bad_yes_no": "ow_bad_fit", "ow_bad_choice": "ow_bad_fit", "ow_bad_worked_out": "ow_bad_fit", "ow_bad_field": "ow_bad_fit", "ow_bad_choices": "ow_bad_fit", "ow_why_field": "ow_why_needs", "ow_why_choices": "ow_why_needs", "ow_why_link": "ow_why_needs", "ow_why_formula": "ow_why_needs", "ow_why_circle": "ow_why_needs", "ow_why_steps": "ow_why_needs", "ow_see_none": "c3_none", "ow_w_list": "bd_kind_table", "ow_w_job": "ow_w_jobs", "ow_w_s_here": "of_stage_new", "ow_bad_circle": "ow_bad_formula", "ow_bad_steps": "ow_bad_fit", "ow_why_limit": "gl_why_bulk_max" };
const owDigits = (cur) => { try {
    return new Intl.NumberFormat("en", { style: "currency", currency: cur }).resolvedOptions().maximumFractionDigits ?? 2;
}
catch {
    return 2;
} };
/** What a person typed as a whole number of the smallest part, or null: never rounded, never a guess. */
export function owWhole(text, places) {
    const s = asciiDigits(text).replace(/[\s\u00a0\u202f]/g, ""), m = /^(-?)(\d{1,12})(?:[.,](\d{1,3}))?$/.exec(s);
    if (!m || (m[3] ?? "").length > places)
        return null;
    const n = Number(m[2] + (m[3] ?? "").padEnd(places, "0"));
    return Number.isSafeInteger(n) ? (m[1] ? -n : n) : null;
}
const owPlain = (n, places) => { const s = String(Math.abs(n)).padStart(places + 1, "0"); return (n < 0 ? "-" : "") + (places ? `${s.slice(0, -places)}.${s.slice(-places)}` : s); };
export class OwView {
    c;
    who = "ana";
    note = null;
    sampleOn = false;
    f = {};
    app = "";
    table = "";
    row = "";
    bin = false;
    jump = "";
    C = null;
    devs = new Map();
    stamp = 1;
    keys = 0;
    grid = null;
    gridOf = "";
    probs = [];
    ticks = new Set();
    constructor(c) {
        this.c = c;
    }
    t = (k, v) => this.c.t(OW_SAME[k] ?? k, v);
    door = { list: (k) => (k === "customer" ? [{ id: "cu1", name: "Amina Uwase" }, { id: "cu2", name: "Kigali Bakery" }] : k === "item" ? [{ id: "it1", name: "Water pump" }] : []) };
    /** The cloud's side, played here by the same engine: every person's device talks only to this. */
    get cloud() {
        if (!this.C) {
            let n = 0;
            const E = new LiveStudio(this.door);
            E.now = () => ++n;
            E.may = (role, s) => role !== "staff" || !["lynkacc", "lynkstat"].includes(s);
            this.C = new SyCloud(E);
            E.people = [{ id: "grace", name: "Grace", role: "owner", teams: [] }, { id: "ana", name: "Ana", role: "manager", teams: ["floor"] }, { id: "kofi", name: "Kofi", role: "accountant", teams: ["office"] }, { id: "johnny", name: "Johnny", role: "staff", teams: ["floor"] }];
        }
        const g = owDigits(this.c.currency());
        if (this.C.X.digits !== g) {
            this.C.X.digits = g;
            this.stamp++;
        }
        return this.C;
    }
    on() { return this.c.online?.() ?? true; }
    /** This person's own device. With a connection its waiting work goes in first, then it takes what changed. */
    dev() {
        const C = this.cloud;
        let x = this.devs.get(this.who);
        if (!x) {
            x = { d: new StDevice(this.who, this.door, () => `on-this-device-${++this.keys}`), at: 0 };
            x.d.X.may = C.X.may;
            x.d.X.now = C.X.now;
            this.devs.set(this.who, x);
        }
        const { d } = x;
        if (this.on() ? d.waiting.length > 0 || x.at !== this.stamp : !d.known) {
            do {
                const o = d.out();
                if (o.items.length)
                    this.stamp++;
                d.got(C.exchange(this.who, o.items, o.mark));
            } while (d.waiting.length);
            x.at = this.stamp;
        }
        return d;
    }
    get X() { return this.dev().X; }
    /** Everything a person does goes through here: to the cloud, or onto the device until there is a connection. */
    go(name, args) {
        const off = SY_OFFLINE.find((x) => x === name), d = this.dev();
        if (!this.on())
            return off ? d.do(off, args) : { ok: false, why: "online" };
        const r = syRun(this.cloud.X, this.who, name, args);
        this.stamp++;
        return r;
    }
    link() {
        const d = this.dev(), n = d.waiting.length, on = this.on(), line = on ? "" : `<p class="gl-status" role="status" data-online="false">${this.c.icon("ui-offline")}<span>${owEsc(this.t("gl_offline_waiting", { n }))}</span></p>`;
        const no = d.refused.length ? this.box("acl_t_refused", this.grids([this.word("of_col_record"), this.word("acl_f_reason"), this.word("of_col_action")], d.refused.map((x) => [owEsc(x.name || "—"), owEsc(this.why(x.why)), this.acts(this.btn(`forget:${x.key}`, "gl_remove"))]))) : "";
        return line + no;
    }
    reset() { this.note = null; this.row = ""; }
    // ---- parts
    btn(act, word, cls = "secondary", more = "") { return `<button type="button" class="${cls}" data-act="of:ow:${owEsc(act)}"${more}>${owEsc(this.t(word))}</button>`; }
    raw(act, text, cls = "secondary") { return `<button type="button" class="${cls}" data-act="of:ow:${owEsc(act)}" data-names="off">${owEsc(text)}</button>`; }
    acts(h) { return h ? `<div class="acl-acts">${h}</div>` : ""; }
    field(key, label, hint, own = false) { return `<label class="of-field" for="ow_${key}"><span${own ? ' data-names="off"' : ""}>${owEsc(own ? label : this.t(label))}</span><input id="ow_${key}" data-in="of:ow:f:${key}" autocomplete="off" value="${owEsc(this.f[key] ?? "")}" placeholder="${owEsc(this.t("of_grid_eg", { x: hint }))}"></label>`; }
    pick(key, label, opts, own = false) { const v = opts.some(([a]) => a === this.f[key]) ? this.f[key] : opts[0]?.[0] ?? ""; this.f[key] = v; return `<label class="of-field" for="ow_${key}"><span${own ? ' data-names="off"' : ""}>${owEsc(own ? label : this.t(label))}</span><select id="ow_${key}" data-in="of:ow:f:${key}">${opts.map(([a, b]) => `<option value="${owEsc(a)}"${a === v ? " selected" : ""}>${owEsc(b)}</option>`).join("")}</select></label>`; }
    ticksHtml(legend, group, opts) { return `<fieldset class="dp-ticks"><legend>${owEsc(this.t(legend))}</legend>${opts.map(([id, name]) => `<label class="dp-tick"><input type="checkbox" data-act="of:ow:tick:${owEsc(`${group}|${id}`)}"${this.ticks.has(`${group}|${id}`) ? " checked" : ""}><span>${owEsc(name)}</span></label>`).join("")}</fieldset>`; }
    box(title, body, rule = "") { return `<section class="of-form"><h2>${owEsc(this.t(title))}</h2>${rule ? `<p class="note">${owEsc(this.t(rule))}</p>` : ""}${body}</section>`; }
    /** Own words (field names a person wrote) stay exactly as they are; every other heading is a word key. */
    grids(head, rows) { return `<div class="dg-wrap${head.length >= 3 ? " acl-wrap acl-wide" : ""}"><table class="of-table${head.length >= 3 ? " of-stack" : ""}"><thead><tr>${head.map((h) => `<th${h.num ? ' class="of-num"' : ""}>${owEsc(h.text)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td data-label="${owEsc(head[i].text)}"${head[i].num ? ' class="of-num"' : ""}>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`; }
    word(k) { return { text: this.t(k) }; }
    name(id) { return this.X.person(id)?.name ?? id; }
    role(r) { return this.t(`fw_role_${r}`); }
    roles() { return STUDIO.roles.map((r) => [r, this.role(r)]); }
    top(page) {
        const n = this.note ? (this.note.ok ? noticeHtml(this.t, { level: "success", text: this.note.text }) : noticeHtml(this.t, { level: "error", text: this.note.text, how: this.note.how ?? this.t("wf_fix") })) : "";
        const who = `<label class="of-field acl-who" for="ow_who"><span>${owEsc(this.t("acl_working_as"))}</span><select id="ow_who" data-in="of:ow:who">${this.X.people.map((p) => `<option value="${p.id}"${p.id === this.who ? " selected" : ""}>${owEsc(`${p.name} · ${this.role(p.role)}`)}</option>`).join("")}</select></label>`;
        return `<h1>${owEsc(this.t(`of_page_${page}`))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${owEsc(this.t("fw_sample_on"))}</span></p>` : ""}<div class="acl-form">${who}</div>${n}${this.link()}${page === "ow_spaces" || page === "ow_build" ? `<p class="note">${owEsc(this.t(`ow_rule_${page}`))}</p>` : ""}`;
    }
    why(w) { return this.t(`ow_why_${w}`); }
    badText(b, d) { const t = d.tables.find((x) => x.id === b.table), f = t?.fields.find((x) => x.id === b.field), at = [t?.name, f?.name].filter(Boolean).join(" · "), row = /^row:(\d+)$/.exec(b.why); return `${at}${at ? ": " : ""}${row ? this.t("ow_bad_row", { n: row[1] }) : this.t(`ow_bad_${b.why}`)}`; }
    said(r, okWord, d) { const plan = d ?? (this.X.app(this.app) && this.X.live(this.X.app(this.app))?.def) ?? { tables: [] }; this.note = r.ok ? { ok: true, text: this.t(okWord) } : { ok: false, text: this.why(r.why ?? ""), ...(r.bad?.length ? { how: r.bad.slice(0, 5).map((b) => this.badText(b, plan)).join(" · ") } : {}) }; return r.ok; }
    leads() { return LEAD.includes(this.X.person(this.who)?.role ?? "staff"); }
    empty(page) { return `${this.top(page)}<div class="of-empty"><p>${owEsc(this.t("so_none"))}</p>${this.acts(this.btn("sample", "wf_load_sample", "primary"))}</div>`; }
    itemName(i) { return i.kind === "own" ? this.X.app(i.id)?.name ?? "" : OW_NAMES[i.id] ?? i.id; }
    // ---- spaces
    spacesPage() {
        const X = this.X, mine = X.mySpaces(this.who), wait = X.waiting(this.who), out = mine.map((s) => `<section class="of-form"><h2 data-names="off">${owEsc(s.name)}</h2>${s.note ? `<p class="note" data-names="off" dir="auto">${owEsc(s.note)}</p>` : ""}${this.acts(s.items.map((i) => { const act = i.kind === "own" ? `of:ow:use:${i.id}` : this.c.openAct?.(i.id) ?? ""; return act ? `<button type="button" class="secondary" data-act="${owEsc(act)}">${owEsc(this.itemName(i))}</button>` : `<span class="note">${owEsc(this.itemName(i))}</span>`; }).join(""))}</section>`).join("");
        const waits = wait.length ? this.box("ex_waiting", this.grids([this.word("dp_app"), this.word("of_col_record"), this.word("pl_f_step"), this.word("of_col_action")], wait.slice(0, 50).map((w) => [owEsc(w.app.name), owEsc(X.nameOf(w.row, this.who)), owEsc(w.step.name), this.acts(this.btn(`open:${w.row.id}`, "dp_open"))]))) : "";
        return `${this.top("ow_spaces")}${waits}${out || `<p class="note">${owEsc(this.t("so_none"))}</p>`}`;
    }
    /** Making and changing spaces: what is in it, and who sees it. */
    peoplePage() {
        const X = this.X, items = [...OW_SERVICES.map((s) => [`service:${s}`, OW_NAMES[s]]), ...X.apps.map((a) => [`own:${a.id}`, a.name])], who = (s) => [...s.roles.map((r) => this.role(r)), ...s.teams, ...s.people.map((p) => this.name(p))].join(", ");
        const list = X.spaces.length ? this.box("of_page_ow_spaces", this.grids([this.word("cu_f_space"), this.word("of_col_what"), this.word("pt_col_audience"), this.word("of_col_action")], X.spaces.map((s) => [`<strong data-names="off">${owEsc(s.name)}</strong>`, owEsc(s.items.map((i) => this.itemName(i)).join(", ")), owEsc(who(s)), this.leads() ? this.acts(this.btn(`spedit:${s.id}`, "bu_change") + this.btn(`spdrop:${s.id}`, "of_grid_remove_short")) : ""]))) : "";
        const form = this.leads() ? this.box(this.f["sp_id"] ? "cu_f_space" : "cu_f_space", `<div class="acl-form">${this.field("sp_name", "crl_f_name", this.t("ow_kit_repairs"))}${this.field("sp_note", "acl_f_note", this.t("of_hint_item"))}</div>${this.ticksHtml("of_col_what", "it", items)}${this.ticksHtml("of_col_role", "ro", this.roles())}${this.ticksHtml("of_people", "pe", X.people.map((p) => [p.id, p.name]))}${this.acts(this.btn("spsave", "acl_save", "primary"))}`) : "";
        return `${this.top("ow_people")}${list}${form}`;
    }
    // ---- an own app in use
    cur() {
        const X = this.X, open = X.apps.filter((a) => X.opens(a, this.who)), a = open.find((x) => x.id === this.app) ?? open[0];
        if (!a)
            return null;
        this.app = a.id;
        const d = X.live(a).def, role = X.person(this.who).role, T = d.tables.filter((t) => role === "owner" || t.see[role] !== "none"), t = T.find((x) => x.id === this.table) ?? T[0];
        if (!t)
            return null;
        this.table = t.id;
        return { a, t, d };
    }
    show(f, v, app) {
        if (v === null || v === "" || v === undefined)
            return "—";
        if (typeof v === "boolean")
            return this.t(v ? "fw_yes" : "fw_no");
        if (typeof v === "number")
            return this.X.isMoney(app, f) ? this.c.money(v) : owPlain(v, this.X.placesOf(app, f));
        if (f.kind === "person")
            return this.name(v);
        if (f.kind === "link")
            return this.X.targets(app, f, this.who).find((x) => x.id === v)?.name ?? this.t("ow_not_yours");
        return v;
    }
    numeric(f) { return ["number", "money", "formula", "rollup"].includes(f.kind); }
    opts(app, f) { const l = f.kind === "yes_no" ? [["yes", this.t("fw_yes")], ["no", this.t("fw_no")]] : f.kind === "choice" ? f.choices.map((c) => [c, c]) : this.X.targets(app, f, this.who).map((x) => [x.id, x.name]); return [["", "—"], ...l]; }
    /** Typed text as the field's own value; undefined says it does not fit. */
    read(f, s) { const x = s.trim(); if (!x)
        return null; if (f.kind === "number" || f.kind === "money") {
        const n = owWhole(x, f.kind === "money" ? this.X.digits : f.places ?? 0);
        return n === null ? undefined : n;
    } return f.kind === "yes_no" ? x === "yes" : f.kind === "date" ? asciiDigits(x) : x; }
    eg(f) { return f.kind === "date" ? this.c.today : f.kind === "money" ? "25000" : f.kind === "number" ? (f.places ? "2.5" : "12") : this.t("of_hint_item"); }
    sheet(app, t) {
        const F = this.X.shownFields(t, this.who).filter((f) => OW_MANY.includes(f.kind)), key = `${app}|${t.id}|${this.who}|${F.map((f) => f.id)}`;
        if (this.grid && this.gridOf === key)
            return this.grid;
        const cols = F.map((f) => { const l = `=${f.name}${f.required ? " *" : ""}`; return ["yes_no", "choice", "person", "link"].includes(f.kind) ? { key: f.id, label: l, kind: "choice", options: this.opts(app, f) } : { key: f.id, label: l, kind: f.kind === "date" ? "date" : this.numeric(f) ? "amount" : "text", eg: this.eg(f) }; });
        this.grid = new DataGrid("rows", cols, 2);
        this.gridOf = key;
        this.probs = [];
        return this.grid;
    }
    usePage() {
        const x = this.cur(), X = this.X;
        if (!x)
            return `${this.top("ow_use")}<p class="note">${owEsc(this.t("so_none"))}</p>`;
        const { a, t, d } = x, one = X.rows.find((r) => r.id === this.dev().idOf(this.row) && r.app === a.id);
        if (one)
            return this.recordPage(a, one);
        const role = X.person(this.who).role, F = X.shownFields(t, this.who), shown = F.filter((f) => f.kind !== "long").slice(0, 6), T = d.tables.filter((y) => role === "owner" || y.see[role] !== "none"), list = X.list(a.id, t.id, this.who, this.f["q"] ?? "", this.bin), edit = t.edit.includes(role), step = (id) => t.steps.find((s) => s.id === id)?.name ?? "";
        this.f["u_app"] = a.id;
        this.f["u_table"] = t.id;
        const picks = `<div class="acl-form">${this.pick("u_app", "dp_app", X.apps.filter((y) => X.opens(y, this.who)).map((y) => [y.id, y.name]))}${T.length > 1 ? this.pick("u_table", "bd_kind_table", T.map((y) => [y.id, y.name])) : ""}${this.field("q", "hb_search", this.t("of_hint_item"))}</div>`;
        const rows = list.slice(0, 100).map(({ row, v }) => [this.dev().stateOf(row.id) ? `${this.c.icon("ui-offline")} ${owEsc(this.t("bd_ds_queued"))}` : String(row.no), ...shown.map((f) => owEsc(this.show(f, v[f.id] ?? null, a.id))), ...(t.steps.length ? [owEsc(step(row.step))] : []), this.acts(this.bin ? this.btn(`restore:${row.id}`, "gw_put_back") : this.btn(`open:${row.id}`, "dp_open"))]);
        const table = rows.length ? this.grids([this.word("ag_col_n"), ...shown.map((f) => ({ text: f.name, num: this.numeric(f) })), ...(t.steps.length ? [this.word("pl_f_step")] : []), this.word("of_col_action")], rows) : `<p class="note">${owEsc(this.t(this.bin ? "so_none" : "so_none"))}</p>`, tr = (k, vars) => (k.startsWith("=") ? k.slice(1) : this.t(k, vars));
        const add = edit && !this.bin ? this.box("fw_add", `${this.sheet(a.id, t).html(tr, owEsc, "of:ow:grid", this.probs)}${this.acts(this.btn("addrows", "acl_save", "primary"))}`) : "";
        const by = [...(t.steps.length ? [["step", this.t("pl_f_step")]] : []), ...F.filter((f) => ["choice", "person", "yes_no"].includes(f.kind)).map((f) => [f.id, f.name])], sums = F.filter((f) => this.numeric(f)).map((f) => [f.id, f.name]);
        let totals = "";
        if (by.length && list.length && !this.bin) {
            const pickBy = this.pick("by", "ct_col_by", by), pickSum = sums.length ? this.pick("sum", "ow_add_up", [["", this.t("bd_unit_count")], ...sums]) : "", sf = F.find((f) => f.id === this.f["sum"]), bf = F.find((f) => f.id === this.f["by"]), T2 = X.totals(a.id, t.id, this.who, this.f["by"], sf?.id ?? ""), key = (k) => (bf ? (bf.kind === "yes_no" ? (k ? this.t(k === "true" ? "fw_yes" : "fw_no") : "—") : this.show(bf, k, a.id)) : step(k));
            totals = this.box("of_total", `<div class="acl-form">${pickBy}${pickSum}</div>${this.grids([{ text: by.find(([k]) => k === this.f["by"])[1] }, { text: this.t("bd_unit_count"), num: true }, ...(sf ? [{ text: sf.name, num: true }] : [])], [...T2.groups.map((g) => [owEsc(key(g.key)), String(g.count), ...(sf ? [owEsc(this.show(sf, g.sum, a.id))] : [])]), [`<strong>${owEsc(this.t("of_total"))}</strong>`, `<strong>${T2.count}</strong>`, ...(sf ? [`<strong>${owEsc(this.show(sf, T2.sum, a.id))}</strong>`] : [])]])}${T2.part ? `<p class="note">${owEsc(this.t("ow_part"))}</p>` : ""}`);
        }
        const clash = X.clashes.filter((c) => !c.settled && X.rows.find((r) => r.id === c.row)?.table === t.id && X.rows.find((r) => r.id === c.row)?.app === a.id), cl = clash.length && this.leads() ? this.box("ow_two_changes", this.grids([this.word("of_col_record"), this.word("of_col_field"), this.word("cs_col_before"), this.word("cs_col_after"), this.word("of_col_action")], clash.map((c) => { const f = t.fields.find((y) => y.id === c.field), r = X.rows.find((y) => y.id === c.row); return [owEsc(X.nameOf(r, this.who)), owEsc(f.name), owEsc(this.show(f, c.theirs, a.id)), owEsc(this.show(f, c.mine, a.id)), this.acts(this.raw(`settle:${c.id}:theirs`, this.show(f, c.theirs, a.id)) + this.raw(`settle:${c.id}:mine`, this.show(f, c.mine, a.id)))]; })), "ow_why_own") : "";
        return `${this.top("ow_use")}<section class="of-form">${picks}${table}${this.acts(this.btn("bin", this.bin ? "of_back_to_list" : "pt_ps_removed"))}</section>${cl}${add}${totals}`;
    }
    recordPage(a, r) {
        const X = this.X, t = X.tableOf(r), F = X.shownFields(t, this.who), v = X.list(a.id, t.id, this.who).find((x) => x.row === r)?.v;
        if (!v) {
            this.row = "";
            return this.usePage();
        }
        const role = X.person(this.who).role, s = t.steps.find((x) => x.id === r.step), open = t.edit.includes(role) && !(s && !s.to.length);
        const inputs = F.filter((f) => f.kind !== "formula" && f.kind !== "rollup"), calc = F.filter((f) => f.kind === "formula" || f.kind === "rollup"), val = (f) => { const x = v[f.id] ?? null; return x === null ? "" : typeof x === "boolean" ? (x ? "yes" : "no") : typeof x === "number" ? owPlain(x, f.kind === "money" ? X.digits : f.places ?? 0) : x; };
        if (this.f["r_of"] !== `${r.id}|${r.rev}|${this.who}`) {
            for (const f of inputs)
                this.f[`r_${f.id}`] = val(f);
            this.f["r_of"] = `${r.id}|${r.rev}|${this.who}`;
            this.f["r_rev"] = String(r.rev);
        }
        const cell = (f) => { const l = `${f.name}${f.required ? " *" : ""}`; return ["yes_no", "choice", "person", "link"].includes(f.kind) ? this.pick(`r_${f.id}`, l, this.opts(a.id, f), true) : this.field(`r_${f.id}`, l, this.eg(f), true); }, line = (f) => `<li><span class="wy-main" data-names="off"><span class="wy-nm">${owEsc(f.name)}</span></span><span data-names="off">${owEsc(this.show(f, v[f.id] ?? null, a.id))}</span></li>`;
        const steps = s?.to.length ? this.box("pl_f_step", `<p><strong data-names="off">${owEsc(s.name)}</strong></p>${s.approve ? `<p class="note">${owEsc(this.t("ow_other_person"))}</p>` : ""}${s.who.includes(role) ? this.acts(s.to.map((x) => this.raw(`move:${r.id}:${x}`, t.steps.find((y) => y.id === x).name, "primary")).join("")) : ""}`) : s ? `<p class="note">${owEsc(`${this.t("ow_why_locked")} ${s.name}`)}</p>` : "";
        const h = X.history(r.id, this.who).slice(-20).reverse(), hist = this.box("ct_history", this.grids([this.word("fw_col_by"), this.word("fw_col_what"), this.word("cs_col_before"), this.word("fc_col_now")], h.map((n) => { const f = t.fields.find((x) => x.id === n.field); return [owEsc(this.name(n.who)), owEsc(f ? f.name : this.t(`ow_did_${n.what}`)), f ? owEsc(this.show(f, n.from, a.id)) : "", f ? owEsc(this.show(f, n.to, a.id)) : ""]; })));
        return `${this.top("ow_use")}<section class="of-form"><h2 data-names="off">${owEsc(`${t.name} ${r.no}`)}</h2>${open ? `<div class="acl-form">${inputs.map(cell).join("")}</div>` : `<ul class="wy-rows">${inputs.map(line).join("")}</ul>`}${calc.length ? `<ul class="wy-rows">${calc.map(line).join("")}</ul>` : ""}${this.acts((open ? this.btn(`save:${r.id}`, "acl_save", "primary") : "") + this.btn("list", "of_back_to_list") + (open ? this.btn(`remove:${r.id}`, "of_grid_remove_short") : ""))}</section>${steps}${hist}`;
    }
    // ---- the builder
    plan() { const X = this.X, a = X.app(this.f["b_app"] ?? "") ?? X.apps[0]; if (!a)
        return null; this.f["b_app"] = a.id; const v = X.draft(a) ?? X.live(a); return { a, d: v.def, state: v.state, n: v.n }; }
    kindWord(k) { return this.t(`ow_kind_${k}`); }
    fieldSays(f, d) { return [this.kindWord(f.kind), f.required ? this.t("mk_col_needed") : "", f.unique ? this.t("ow_only_once") : "", f.kind === "choice" ? f.choices.join(", ") : "", f.kind === "link" ? d.tables.find((t) => t.id === f.to)?.name ?? this.t(`ow_link_${f.to}`) : "", f.kind === "formula" ? this.formula(f, d) : "", f.hidden?.length ? `${this.t("ow_hide_from")}: ${f.hidden.map((r) => this.role(r)).join(", ")}` : ""].filter(Boolean).join(" · "); }
    /** A formula with the names people gave their fields. */
    formula(f, d) { const t = d.tables.find((x) => x.fields.includes(f)); return (f.expr ?? "").replace(/\{([a-z0-9_]+)\}/g, (_, id) => `[${t?.fields.find((x) => x.id === id)?.name ?? id}]`); }
    buildPage() {
        const X = this.X, p = this.plan();
        if (!this.leads())
            return `${this.top("ow_build")}<p class="note">${owEsc(this.why("role"))}</p>`;
        const kits = Object.keys(OW_KITS).map((k) => [k, this.t(`ow_kit_${k}`)]), make = this.box("ow_new_app", `<div class="acl-form">${this.field("m_name", "crl_f_name", this.t("ow_kit_repairs"))}${this.pick("m_kit", "fw_start_from", kits)}</div>${this.acts(this.btn("make", "fw_create", "primary"))}`);
        if (!p)
            return `${this.top("ow_build")}${make}`;
        const { a, d, state, n } = p, draft = state === "draft" || state === "live", t = d.tables.find((x) => x.id === this.f["b_table"]) ?? d.tables[0];
        if (t)
            this.f["b_table"] = t.id;
        const pick = `<div class="acl-form">${this.pick("b_app", "dp_app", X.apps.map((x) => [x.id, x.name]))}${d.tables.length ? this.pick("b_table", "bd_kind_table", d.tables.map((x) => [x.id, x.name])) : ""}</div>`, next = state === "draft" ? this.btn("try", "fw_try") + this.btn("send", "fw_submit", "primary") : state === "sent" ? this.btn("approve", "fw_approve", "primary") + this.btn("back", "fw_send_back") : "";
        const head = `<section class="of-form">${pick}<p><strong>${owEsc(this.t("gl_version_n", { n }))}</strong> · ${owEsc(this.t(`ow_state_${state}`))}</p>${this.acts(next + copyIconHtml(this.t, { name: this.t("of_page_ow_build"), value: this.X.plan(p.a.id) }))}</section>`;
        const fields = t ? this.box("of_col_field", t.fields.length ? this.grids([this.word("of_col_field"), this.word("acl_col_journal_kind"), ...(draft ? [this.word("of_col_action")] : [])], t.fields.map((f) => [`<strong data-names="off">${owEsc(f.name)}</strong>`, owEsc(this.fieldSays(f, d)), ...(draft ? [this.acts(this.btn(`fdrop:${f.id}`, "of_grid_remove_short"))] : [])])) : `<p class="note">${owEsc(this.t("so_none"))}</p>`) : "";
        const kind = (this.f["f_kind"] ?? "text"), links = [...d.tables.map((x) => [x.id, x.name]), ...STUDIO.links.map((k) => [k, this.t(`ow_link_${k}`)])], from = d.tables.flatMap((x) => x.fields.filter((f) => f.kind === "link" && f.to === t?.id).map((f) => [`${x.id}|${f.id}`, `${x.name} · ${f.name}`])), sumOf = d.tables.find((x) => x.id === (this.f["f_from"] ?? "").split("|")[0]) ?? d.tables.find((x) => x.id === from[0]?.[0].split("|")[0]);
        const extra = kind === "choice" ? this.field("f_choices", "ow_choices", this.t("gv_hint_options")) : kind === "number" ? this.pick("f_places", "of_ftype_number", [["0", "12"], ["1", "12.5"], ["2", "12.50"], ["3", "12.500"]]) : kind === "link" ? this.pick("f_to", "ow_kind_link", links) : kind === "formula" ? `${this.field("f_expr", "of_formula", "[Hours] * [Rate]")}${this.pick("f_money", "acl_col_journal_kind", [["money", this.kindWord("money")], ["0", this.kindWord("number")], ["2", `${this.kindWord("number")} (0.00)`]])}` : kind === "rollup" && from.length ? `${this.pick("f_from", "acl_f_from", from)}${this.pick("f_sum", "ow_add_up", [["", this.t("bd_unit_count")], ...(sumOf?.fields ?? []).filter((f) => ["number", "money", "formula"].includes(f.kind)).map((f) => [f.id, f.name])])}` : "";
        const plain = !["formula", "rollup"].includes(kind), addField = t && draft ? this.box("gv_add_field", `<div class="acl-form">${this.field("f_name", "of_col_field", this.t("co_unit_hours"))}${this.pick("f_kind", "acl_col_journal_kind", STUDIO.fields.map((k) => [k, this.kindWord(k)]))}${extra}</div>${kind === "formula" ? `<p class="note">${owEsc(this.t("ow_formula_rule"))}</p>` : ""}${kind === "rollup" && !from.length ? `<p class="note">${owEsc(this.t("so_none"))}</p>` : ""}${plain ? this.ticksHtml("cpq_f_rules", "fr", [["required", this.t("mk_col_needed")], ["unique", this.t("ow_only_once")]]) : ""}${this.ticksHtml("ow_hide_from", "fh", this.roles().filter(([r]) => r !== "owner"))}${this.acts(this.btn("fadd", "fw_add", "primary"))}`) : "";
        const steps = t ? this.box("ex_col_steps", `${t.steps.length ? this.grids([this.word("pl_f_step"), this.word("pl_next"), this.word("ow_who_moves"), ...(draft ? [this.word("of_col_action")] : [])], t.steps.map((s) => [`<strong data-names="off">${owEsc(s.name)}</strong>`, owEsc(s.to.map((x) => t.steps.find((y) => y.id === x)?.name ?? x).join(", ") || "—"), owEsc(s.to.length ? [...s.who.map((r) => this.role(r)), ...(s.approve ? [this.t("ow_other_person")] : [])].join(" · ") : "—"), ...(draft ? [this.acts(this.btn(`sdrop:${s.id}`, "of_grid_remove_short"))] : [])])) : ""}${draft ? `<div class="acl-form">${this.field("s_name", "pl_f_step", this.t("of_col_check"))}</div>${this.ticksHtml("ow_who_moves", "sw", this.roles())}${this.ticksHtml("cpq_f_rules", "sa", [["approve", this.t("ow_other_person")]])}${this.acts(this.btn("sadd", "fw_add", "primary"))}` : ""}`, "ow_steps_rule") : "";
        const rights = t ? this.box("ow_rights", `${this.grids([this.word("of_col_role"), this.word("ow_sees"), this.word("ow_changes")], STUDIO.roles.map((r) => [owEsc(this.role(r)), owEsc(this.t(`ow_see_${t.see[r]}`)), owEsc(this.t(t.edit.includes(r) ? "fw_yes" : "fw_no"))]))}${draft ? `<div class="acl-form">${this.pick("r_role", "of_col_role", this.roles().filter(([r]) => r !== "owner"))}${this.pick("r_see", "ow_sees", ["all", "own", "none"].map((x) => [x, this.t(`ow_see_${x}`)]))}${this.pick("r_edit", "ow_changes", [["yes", this.t("fw_yes")], ["no", this.t("fw_no")]])}</div>${this.acts(this.btn("rset", "acl_save", "primary"))}` : ""}`) : "";
        const tables = draft ? this.box("bd_kind_table", `<div class="acl-form">${this.field("t_name", "bd_kind_table", this.t("ow_w_jobs"))}</div>${this.acts(this.btn("tadd", "fw_add", "primary") + (t && d.tables.length > 1 ? this.raw(`tdrop:${t.id}`, `${this.t("of_grid_remove_short")}: ${t.name}`) : ""))}`) : "";
        const copy = this.box("cm_col_plan", `<label class="of-field" for="ow_p_text"><span>${owEsc(this.t("cm_col_plan"))}</span><textarea id="ow_p_text" rows="3" data-draft="ow_plan" dir="ltr" data-in="of:ow:f:p_text" placeholder="${owEsc(this.t("of_grid_eg", { x: '{"name": …}' }))}">${owEsc(this.f["p_text"] ?? "")}</textarea></label>${this.acts(this.btn("bring", "fw_create", "primary"))}`, "ow_plan_rule");
        return `${this.top("ow_build")}${head}${fields}${addField}${steps}${rights}${tables}${make}${copy}`;
    }
    /** The sample: a repair desk in use, a visitor book waiting for a yes, and two spaces. */
    loadSample() {
        const X = this.cloud.X;
        this.sampleOn = true;
        if (X.apps.length)
            return;
        this.stamp++;
        const c = 10 ** X.digits, m = X.make("ana", this.t("ow_kit_repairs"), "ui-settings", owKit("repairs", this.t));
        if (!m.ok)
            return;
        const id = m.app.id;
        X.tryOut(id, "ana");
        X.send(id, "ana");
        X.approve(id, "grace");
        const add = (t, who, v) => { const r = X.add(id, t, who, v); return r.ok ? r.row.id : ""; }, a = add("jobs", "ana", { what: "Water pump", customer: "cu1", hours: 25, rate: 4000 * c, due: this.c.today }), b = add("jobs", "johnny", { what: "Bread oven", customer: "cu2", hours: 40, due: this.c.today });
        add("jobs", "johnny", { what: "Ceiling fan" });
        add("parts", "johnny", { name: "Seal", job: a, cost: 1250 * c });
        add("parts", "johnny", { name: "Bearing", job: a, cost: 3400 * c });
        X.move(a, "ana", "check");
        X.change(b, "ana", { rate: 5000 * c }, 1);
        X.move(b, "johnny", "check");
        const v = X.make("ana", this.t("ow_kit_visitors"), "ui-user", owKit("visitors", this.t));
        if (v.ok) {
            X.tryOut(v.app.id, "ana");
            X.send(v.app.id, "ana");
        }
        X.saveSpace("ana", { name: "Shop floor", items: [{ kind: "own", id }, { kind: "service", id: "lynkpos" }, { kind: "service", id: "lynkstock" }, { kind: "service", id: "lynkchat" }], roles: ["owner", "manager", "staff"], teams: [], people: [], note: "" });
        X.saveSpace("ana", { name: "Month end", items: [{ kind: "service", id: "lynkacc" }, { kind: "service", id: "lynkinv" }, { kind: "service", id: "lynkstat" }, { kind: "own", id }], roles: ["owner", "accountant"], teams: [], people: ["ana"], note: "" });
        this.app = id;
        this.f["b_app"] = id;
    }
    group(g) { return [...this.ticks].filter((x) => x.startsWith(`${g}|`)).map((x) => x.slice(g.length + 1)); }
    clear(...gs) { for (const x of [...this.ticks])
        if (gs.includes(x.split("|")[0]))
            this.ticks.delete(x); }
    /** A short id for what a person named: from the name when it can be, else a number. */
    idFor(name, taken) { const s = name.trim().toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "_").replace(/^[^a-z]+|_+$/g, "").slice(0, 30) || "f"; let id = s; for (let i = 2; taken.includes(id); i++)
        id = `${s}_${i}`; return id; }
    change(fn) { const p = this.plan(); if (!p)
        return; const d = structuredClone(p.d), ok = fn(d, d.tables.find((x) => x.id === this.f["b_table"])); if (!ok) {
        this.note = { ok: false, text: this.why("name") };
        return;
    } this.said(this.go("edit", { app: p.a.id, plan: d }), "fw_ok_saved", d); }
    act(a) {
        if (!a.startsWith("of:ow:"))
            return false;
        const [k = "", v = "", w = ""] = a.slice(6).split(":"), X = this.X, f = this.f, p = this.plan();
        if (k !== "tick" && k !== "grid")
            this.note = null;
        if (k === "sample")
            this.loadSample();
        else if (k === "tick") {
            const x = a.slice(11);
            if (this.ticks.has(x))
                this.ticks.delete(x);
            else
                this.ticks.add(x);
        }
        else if (k === "use") {
            this.app = v;
            this.table = "";
            this.row = "";
            this.bin = false;
            this.jump = "ow_use";
        }
        else if (k === "open") {
            const r = X.rows.find((x) => x.id === v);
            if (r) {
                this.app = r.app;
                this.table = r.table;
                this.row = r.id;
                this.bin = false;
                this.jump = "ow_use";
            }
        }
        else if (k === "list")
            this.row = "";
        else if (k === "bin")
            this.bin = !this.bin;
        else if (k === "restore")
            this.said(this.go("restore", { record: v }), "ag_ok_done");
        else if (k === "remove") {
            if (this.said(this.go("remove", { record: v }), "gl_ok_removed"))
                this.row = "";
        }
        else if (k === "move")
            this.said(this.go("move", { record: v, to: w }), "ag_ok_done");
        else if (k === "settle")
            this.said(this.go("settle", { clash: Number(v), take: w === "mine" ? "mine" : "theirs" }), "ag_ok_done");
        else if (k === "grid") {
            const n = this.grid?.act(a.slice(11)) ?? 0;
            if (n > 0)
                this.note = { ok: true, text: this.t("of_grid_added", { n }) };
        }
        else if (k === "addrows")
            this.addRows();
        else if (k === "save")
            this.saveRow(v);
        else if (k === "spedit") {
            const s = X.spaces.find((x) => x.id === v);
            if (s) {
                this.clear("it", "ro", "pe");
                f["sp_id"] = s.id;
                f["sp_name"] = s.name;
                f["sp_note"] = s.note;
                for (const i of s.items)
                    this.ticks.add(`it|${i.kind}:${i.id}`);
                for (const r of s.roles)
                    this.ticks.add(`ro|${r}`);
                for (const x of s.people)
                    this.ticks.add(`pe|${x}`);
            }
        }
        else if (k === "forget")
            this.dev().forget(v);
        else if (k === "spdrop")
            this.said(this.go("drop_space", { space_id: v }), "gl_ok_removed");
        else if (k === "spsave") {
            const old = X.spaces.find((x) => x.id === f["sp_id"]), r = this.go("save_space", { space: { ...(old ? { id: old.id } : {}), name: f["sp_name"] ?? "", note: (f["sp_note"] ?? "").trim(), items: this.group("it").map((x) => ({ kind: x.startsWith("own:") ? "own" : "service", id: x.slice(x.indexOf(":") + 1) })), roles: this.group("ro"), teams: old?.teams ?? [], people: this.group("pe") } });
            if (this.said(r, "fb_ok_saved")) {
                f["sp_id"] = f["sp_name"] = f["sp_note"] = "";
                this.clear("it", "ro", "pe");
            }
        }
        else if (k === "make") {
            const name = f["m_name"] ?? "", r = this.go("make", { name, icon: "", plan: owKit(f["m_kit"] || "blank", this.t) });
            if (this.said(r, "ct_h_drafted") && r.ok) {
                f["b_app"] = r["app"].id;
                f["b_table"] = "";
                f["m_name"] = "";
            }
        }
        else if (k === "bring") {
            const x = LiveStudio.readPlan(f["p_text"] ?? "");
            if (!x)
                this.note = { ok: false, text: this.t("ow_why_needs") };
            else {
                const r = this.go("make", { name: x.name, icon: x.icon, plan: x.def });
                if (this.said(r, "ct_h_drafted", x.def) && r.ok) {
                    f["b_app"] = r["app"].id;
                    f["p_text"] = "";
                }
            }
        }
        else if (!p)
            return true;
        else if (k === "try") {
            const r = this.go("try_out", { app: p.a.id });
            this.said(r, "ow_tried", p.d);
        }
        else if (k === "send")
            this.said(this.go("send", { app: p.a.id }), "fw_ok_submitted", p.d);
        else if (k === "back")
            this.said(this.go("back", { app: p.a.id }), "fw_ok_back");
        else if (k === "approve")
            this.said(this.go("approve", { app: p.a.id }), "fw_ok_published", p.d);
        else if (k === "tadd")
            this.change((d) => { const n = (f["t_name"] ?? "").trim(); if (!n)
                return false; const id = this.idFor(n, d.tables.map((x) => x.id)); d.tables.push({ id, name: n, fields: [], steps: [], see: { ...ALL }, edit: [...TEAM] }); f["b_table"] = id; f["t_name"] = ""; return true; });
        else if (k === "tdrop")
            this.change((d) => { d.tables = d.tables.filter((x) => x.id !== v); f["b_table"] = ""; return true; });
        else if (k === "fadd")
            this.change((d, t) => { const x = t && this.fieldFrom(t); if (!t || !x)
                return false; t.fields.push(x); for (const q of ["f_name", "f_choices", "f_expr"])
                f[q] = ""; this.clear("fr", "fh"); return true; });
        else if (k === "fdrop")
            this.change((d, t) => { if (t)
                t.fields = t.fields.filter((x) => x.id !== v); return !!t; });
        else if (k === "sadd")
            this.change((d, t) => { const n = (f["s_name"] ?? "").trim(), who = this.group("sw"); if (!t || !n)
                return false; const last = t.steps[t.steps.length - 1], id = this.idFor(n, t.steps.map((x) => x.id)); if (last) {
                last.to = [id];
                if (!last.who.length)
                    last.who = [...LEAD];
            } t.steps.push({ id, name: n, to: [], who, ...(this.ticks.has("sa|approve") ? { approve: true } : {}) }); f["s_name"] = ""; this.clear("sw", "sa"); return true; });
        else if (k === "sdrop")
            this.change((d, t) => { if (!t)
                return false; const i = t.steps.findIndex((x) => x.id === v), next = t.steps[i + 1]; t.steps = t.steps.filter((x) => x.id !== v); for (const s of t.steps)
                if (s.to.includes(v))
                    s.to = [...new Set([...s.to.filter((x) => x !== v), ...(next && next.id !== s.id ? [next.id] : [])])]; return true; });
        else if (k === "rset")
            this.change((d, t) => { const r = f["r_role"]; if (!t || !r)
                return false; t.see[r] = (f["r_see"] || "all"); t.edit = t.edit.filter((x) => x !== r); if (f["r_edit"] === "yes")
                t.edit.push(r); return true; });
        else
            return false;
        return true;
    }
    fieldFrom(t) {
        const f = this.f, name = (f["f_name"] ?? "").trim(), kind = (f["f_kind"] || "text"), hidden = this.group("fh");
        if (!name)
            return null;
        const x = { id: this.idFor(name, t.fields.map((y) => y.id)), name, kind, ...(hidden.length ? { hidden } : {}) };
        if (!["formula", "rollup"].includes(kind)) {
            if (this.ticks.has("fr|required"))
                x.required = true;
            if (this.ticks.has("fr|unique"))
                x.unique = true;
        }
        if (kind === "choice")
            x.choices = (f["f_choices"] ?? "").split(/[,;\n\u060c\u3001]/).map((s) => s.trim()).filter(Boolean);
        if (kind === "number")
            x.places = Number(f["f_places"] || 0);
        if (kind === "link")
            x.to = f["f_to"] ?? "";
        if (kind === "formula") {
            x.expr = asciiDigits(f["f_expr"] ?? "").replace(/\[([^\]]+)\]/g, (_, n) => `{${t.fields.find((y) => y.name.trim().toLowerCase() === n.trim().toLowerCase())?.id ?? "unknown"}}`);
            if (f["f_money"] === "money")
                x.money = true;
            else
                x.places = Number(f["f_money"] || 0);
        }
        if (kind === "rollup") {
            const [from = "", via = ""] = (f["f_from"] ?? "").split("|");
            x.from = from;
            x.via = via;
            if (f["f_sum"])
                x.sum = f["f_sum"];
        }
        return x;
    }
    addRows() {
        const x = this.cur(), g = this.grid;
        if (!x || !g)
            return;
        const rows = g.filled(), F = x.t.fields, vals = [], early = [];
        if (!rows.length) {
            this.note = { ok: false, text: this.t("acl_why_nothing") };
            return;
        }
        for (const r of rows) {
            const v = {};
            let bad = null;
            for (const f of F) {
                if (!(f.id in r))
                    continue;
                const y = this.read(f, r[f.id]);
                if (y === undefined)
                    bad = `=${f.name}: ${this.t("ow_bad_fit")}`;
                else if (y !== null)
                    v[f.id] = y;
            }
            vals.push(v);
            early.push(bad);
        }
        const good = vals.map((v, i) => ({ v, i })).filter(({ i }) => !early[i]), why = [...early];
        for (const y of good) {
            const a = this.go("add", { app: x.a.id, table: x.t.id, values: y.v });
            if (!a.ok)
                why[y.i] = `=${a.bad?.length ? a.bad.map((b) => this.badText(b, x.d)).join(" · ") : this.why(a.why)}`;
        }
        g.rows = rows.filter((_, i) => why[i]);
        this.probs = why.filter(Boolean);
        if (!g.rows.length) {
            g.reset(2);
            this.probs = [];
        }
        this.note = this.probs.length ? { ok: false, text: this.t("ow_some_left", { n: rows.length - this.probs.length, left: this.probs.length }) } : { ok: true, text: this.t("of_grid_added", { n: rows.length - this.probs.length }) };
    }
    saveRow(id) {
        const r = this.X.rows.find((x) => x.id === id), t = r && this.X.tableOf(r);
        if (!r || !t)
            return;
        const v = {};
        for (const f of this.X.shownFields(t, this.who)) {
            if (["formula", "rollup"].includes(f.kind) || !(`r_${f.id}` in this.f))
                continue;
            const y = this.read(f, this.f[`r_${f.id}`]);
            if (y === undefined) {
                this.note = { ok: false, text: `${f.name}: ${this.t("ow_bad_fit")}` };
                return;
            }
            if ((r.v[f.id] ?? null) !== y)
                v[f.id] = y;
        }
        const x = this.go("change", { record: id, values: v, version: Number(this.f["r_rev"]) });
        if (this.said(x, "fb_ok_saved") && x["clashes"]?.length)
            this.note = { ok: false, text: this.t("ow_two_changes"), how: this.t("ow_why_own") };
    }
    input(key, value) {
        if (!key.startsWith("of:ow:"))
            return false;
        const k = key.slice(6);
        if (k === "who") {
            this.who = value;
            this.note = null;
            this.row = "";
            return true;
        }
        if (k.startsWith("grid:"))
            return this.grid?.input(k.slice(5), value) ?? false;
        if (!k.startsWith("f:"))
            return false;
        const n = k.slice(2);
        this.f[n] = value;
        if (n === "u_app") {
            this.app = value;
            this.table = "";
        }
        if (n === "u_table")
            this.table = value;
        if (n === "b_app")
            this.f["b_table"] = "";
        return n === "q" || ["u_app", "u_table", "b_app", "b_table", "f_kind", "f_from", "by", "sum"].includes(n);
    }
    draw(page) { if (!this.X.apps.length && !this.X.spaces.length && page !== "ow_build")
        return this.empty(page); return page === "ow_use" ? this.usePage() : page === "ow_build" ? this.buildPage() : page === "ow_people" ? this.peoplePage() : this.spacesPage(); }
}
/** Ready plans to start from; every name comes in the reader's own language and is then the business's to change. */
const OW_KITS = {
    blank: (w) => ({ tables: [{ id: "list", name: w("list"), fields: [{ id: "name", name: w("name"), kind: "text", required: true }], steps: [], see: { ...ALL }, edit: [...TEAM] }] }),
    repairs: (w) => ({ tables: [
            { id: "jobs", name: w("jobs"), see: { ...ALL }, edit: [...TEAM], fields: [{ id: "what", name: w("what"), kind: "text", required: true }, { id: "customer", name: w("customer"), kind: "link", to: "customer" }, { id: "hours", name: w("hours"), kind: "number", places: 1, min: 0 }, { id: "rate", name: w("rate"), kind: "money", min: 0, hidden: ["staff"] }, { id: "parts", name: w("parts"), kind: "rollup", from: "parts", via: "job", sum: "cost" }, { id: "total", name: w("total"), kind: "formula", expr: "{hours} * {rate} + {parts}", money: true, hidden: ["staff"] }, { id: "due", name: w("due"), kind: "date" }],
                steps: [{ id: "new", name: w("s_new"), to: ["check"], who: [...TEAM], needs: ["hours"] }, { id: "check", name: w("s_check"), to: ["done", "new"], who: [...LEAD], approve: true }, { id: "done", name: w("s_done"), to: [], who: [] }] },
            { id: "parts", name: w("parts"), see: { ...ALL }, edit: [...TEAM], steps: [], fields: [{ id: "name", name: w("name"), kind: "text", required: true }, { id: "job", name: w("job"), kind: "link", to: "jobs", required: true }, { id: "cost", name: w("cost"), kind: "money", min: 0 }] }
        ] }),
    visitors: (w) => ({ tables: [{ id: "visits", name: w("visits"), see: { ...ALL }, edit: [...TEAM], fields: [{ id: "name", name: w("name"), kind: "text", required: true }, { id: "meets", name: w("meets"), kind: "person", required: true }, { id: "day", name: w("day"), kind: "date", required: true }], steps: [{ id: "here", name: w("s_here"), to: ["left"], who: [...TEAM] }, { id: "left", name: w("s_left"), to: [], who: [] }] }] }),
    requests: (w) => ({ tables: [{ id: "requests", name: w("requests"), see: { ...ALL, staff: "own" }, edit: [...TEAM], fields: [{ id: "what", name: w("what"), kind: "text", required: true }, { id: "cost", name: w("cost"), kind: "money", min: 0, required: true }, { id: "why", name: w("why"), kind: "long" }], steps: [{ id: "asked", name: w("s_asked"), to: ["yes", "no"], who: [...LEAD], approve: true }, { id: "yes", name: w("s_yes"), to: [], who: [] }, { id: "no", name: w("s_no"), to: [], who: [] }] }] }),
};
export function owKit(kit, t) { return (OW_KITS[kit] ?? OW_KITS["blank"])((k) => t(`ow_w_${k}`)); }
