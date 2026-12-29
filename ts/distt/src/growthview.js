/** LynkGrow's brand kits, landing pages, forms and account-based programmes on screen (enterprise step 8; catalog/growth.v1.json;
 *  Johnny's GRW-01): each kit, page and form with its versions (make, save a new version, send for approval, approve, send back, put
 *  an older version back), the brand kit's contrast checks, the live page as a visitor sees it with its form and unticked consent
 *  boxes, the consent records of every form sent (wording fingerprint, form and page versions, confirmation), the target accounts
 *  typed or pasted into the shared table, the buying-group roles, meetings, the account board with scores and stages, opportunities
 *  and the programmes with their tiers. LynkCRM shows the account board (crm_abm). Pages are drawn only here, from LynkGrow's growth
 *  engine (ts/src/growthlive.ts), which works on its own; joined with LynkGrow's campaigns through the doors when the host hands
 *  them in. Words live in web/office (prefix gw_, with the shared gr_, fw_ and of_ words). The host binds data-act (of:gw:...) and
 *  data-in (of:gw:...). */
import { GROWTH } from "./growth.generated.js";
import { LiveGrowth, gwContrast, gwGrowDoor, gwGrowSignals, gwSegmentDoor } from "./growthlive.js";
import { DataGrid } from "./datagrid.js";
import { noticeHtml } from "./errorbox.js";
import { hintFor } from "./hints.js";
export const GW_PAGES = ["gr_brand", "gr_pages", "gr_forms", "gr_abm", "crm_abm"];
const GWV = GROWTH;
const gwEsc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** The sample business's people (sample names, never translated). */
const GW_SEATS = [
    { id: "grace", role: "owner", name: "Grace" }, { id: "ana", role: "manager", name: "Ana" }, { id: "kofi", role: "accountant", name: "Kofi" }, { id: "johnny", role: "staff", name: "Johnny" },
];
const GW_BUSINESS = "sample";
const GW_WHY = new Set(["rights", "name", "missing", "in_review", "not_draft", "not_in_review", "own", "reason", "not_approved", "in_use", "versions",
    "kit_colour", "kit_contrast", "kit_font", "kit_words", "page_slug", "page_slug_taken", "page_lang", "page_kit", "page_blocks", "page_claim", "page_avoid", "page_empty", "page_alt",
    "page_form", "page_privacy", "form_fields", "form_contact", "form_needs", "form_consent", "form_thanks", "bad_email", "bad_phone", "token", "token_old",
    "account_domain", "account_free_mail", "account_twice", "account_tier", "account_owner", "account_many", "no_account", "role", "deal", "deal_missing", "not_qualified",
    "programme_accounts", "not_live"]);
const GW_PLAYS = { t1: [1], t12: [1, 2], t123: [1, 2, 3] };
export class GwView {
    c;
    who = "ana";
    note = null;
    sampleOn = false;
    f = {};
    v = {};
    ticks = new Set();
    open = { kit: "", page: "", form: "" };
    programme = "";
    tokens = [];
    thanks = "";
    grid = new DataGrid("ga", [], 0);
    gridWhy = [];
    E = null;
    clock = 0;
    constructor(c) {
        this.c = c;
    }
    t = (k, v) => this.c.t(k, v);
    get X() {
        if (!this.E) {
            const people = GW_SEATS.map((s) => ({ id: s.id, name: s.name, role: s.role, business: GW_BUSINESS }));
            const g = this.c.grow ? this.c.grow() : null;
            this.E = new LiveGrowth(people, GW_BUSINESS, () => this.clock, g ? gwGrowDoor(g) : null, g ? gwGrowSignals(g) : null, g ? gwSegmentDoor(g) : null);
        }
        return this.E;
    }
    title(page) { return this.t(`of_page_${page}`); }
    reset() { this.note = null; }
    // ---- parts -------------------------------------------------------------------------------------------------------------------
    name(id) { return GW_SEATS.find((s) => s.id === id)?.name ?? id; }
    when(min) { const d = Math.floor(min / 1440), m = min % 1440; return this.t("fw_at", { day: d + 1, time: `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}` }); }
    top(page) {
        const n = this.note ? (this.note.ok ? noticeHtml(this.t, { level: "success", text: this.note.text }) : noticeHtml(this.t, { level: "error", text: this.note.text, how: this.t("wf_fix") })) : "";
        const who = `<label class="of-field acl-who" for="gwWho"><span>${gwEsc(this.t("acl_working_as"))}</span><select id="gwWho" data-in="of:gw:who">${GW_SEATS.map((p) => `<option value="${p.id}"${p.id === this.who ? " selected" : ""}>${gwEsc(`${p.name} · ${this.t(`fw_role_${p.role}`)}`)}</option>`).join("")}</select></label>`;
        return `<h1>${gwEsc(this.title(page))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${gwEsc(this.t("gw_sample_on"))}</span></p>` : ""}<div class="acl-form">${who}</div><p class="note">${gwEsc(this.t(`gw_rule_${page}`))}</p>${n}`;
    }
    btn(act, word, cls = "secondary") { return `<button class="${cls}" data-act="of:gw:${gwEsc(act)}">${gwEsc(this.t(word))}</button>`; }
    whyWord(why) { return why ? this.t(GW_WHY.has(why) ? `gw_why_${why}` : why.startsWith("need_") ? "gw_why_need" : "sd_why_state", why.startsWith("need_") ? { field: this.t(`gw_fld_${why.slice(5)}`) } : undefined) : ""; }
    said(r, okWord, v) { this.note = r.ok ? { ok: true, text: this.t(okWord, v) } : { ok: false, text: this.whyWord(r.why ?? "") }; return r.ok; }
    field(id, key, label, hint, store = this.f, prefix = "f") {
        return `<label class="of-field" for="${id}"><span>${gwEsc(this.t(label))}</span><input id="${id}" data-in="of:gw:${prefix}:${key}" autocomplete="off" value="${gwEsc(store[key] ?? "")}" placeholder="${gwEsc(this.t("of_grid_eg", { x: hint.startsWith("=") ? hint.slice(1) : this.t(hint) }))}"></label>`;
    }
    select(id, key, label, opts) {
        const v = this.f[key] ?? opts[0]?.[0] ?? "";
        return `<label class="of-field" for="${id}"><span>${gwEsc(this.t(label))}</span><select id="${id}" data-in="of:gw:f:${key}">${opts.map(([a, b]) => `<option value="${gwEsc(a)}"${a === v ? " selected" : ""}>${gwEsc(b)}</option>`).join("")}</select></label>`;
    }
    table(head, rows, num = []) {
        const h = head.map((x) => this.t(x));
        return `<div class="dg-wrap${h.length >= 3 ? " acl-wrap acl-wide" : ""}"><table class="of-table${h.length >= 3 ? " of-stack" : ""}"><thead><tr>${h.map((x, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${gwEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${gwEsc(h[i] ?? "")}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    }
    section(title, body, rule) { return `<section class="of-form"><h2>${gwEsc(this.t(title))}</h2>${rule ? `<p class="note">${gwEsc(this.t(rule))}</p>` : ""}${body}</section>`; }
    none() { return `<p class="note">${gwEsc(this.t("c3_none"))}</p>`; }
    stateWord(s) { return this.t(s === "retired" ? "gw_state_retired" : `gr_state_${s}`); }
    cur(kind) { const l = kind === "kit" ? this.X.kits : kind === "page" ? this.X.pages : this.X.forms; return (l.find((x) => x.id === this.open[kind]) ?? l[0]); }
    /** Every kit, page or form with its live version, its newest version's state and the next step. */
    things(kind) {
        const l = (kind === "kit" ? this.X.kits : kind === "page" ? this.X.pages : this.X.forms);
        if (!l.length)
            return this.none();
        const rows = l.map((x) => {
            const v = this.X.latest(x), acts = [];
            if (v.state === "draft")
                acts.push(this.btn(`submit:${kind}:${x.id}`, "fw_submit"));
            if (v.state === "in_review") {
                acts.push(this.btn(`approve:${kind}:${x.id}`, "fw_approve", "primary"));
                acts.push(this.btn(`back:${kind}:${x.id}`, "fw_send_back"));
            }
            return [`<button class="secondary" data-act="of:gw:open:${kind}:${x.id}">${gwEsc(x.name)}</button>`, gwEsc(x.live === null ? "—" : this.t("gw_v", { n: x.live })),
                gwEsc(`${this.t("gw_v", { n: v.n })} · ${this.stateWord(v.state)}`), gwEsc(this.name(v.maker)), `<div class="acl-acts">${acts.join("")}</div>`];
        });
        return this.table(["gw_col_name", "gw_col_live", "gw_col_newest", "fw_col_by", "of_col_action"], rows) + this.field(`gwWhy${kind}`, "why", "fw_reason", "gw_hint_reason");
    }
    /** One kit, page or form: every version, who made and approved it, and Put back on an older approved one. */
    versions(kind, x) {
        const rows = [...x.versions].reverse().map((v) => [gwEsc(this.t("gw_v", { n: v.n })), gwEsc(`${this.stateWord(v.state)}${x.live === v.n ? ` · ${this.t("gw_live")}` : ""}`), gwEsc(this.name(v.maker)),
            gwEsc(v.approver ? this.name(v.approver) : "—"), ...(kind === "page" ? [String(v.views)] : []), v.state === "approved" && x.live !== v.n ? this.btn(`putback:${kind}:${x.id}:${v.n}`, "gw_put_back") : ""]);
        return this.section("gw_versions", this.table(["gw_col_version", "of_col_state", "gw_col_made_by", "gw_col_approved_by", ...(kind === "page" ? ["gw_col_views"] : []), "of_col_action"], rows, kind === "page" ? [4] : []), "gw_versions_rule");
    }
    /** An email, a phone number and a country code show their format, the same in every language; the rest an example in words. */
    fieldHint(name) {
        const fmt = { email: "email", phone: "phone", country: "country" };
        const k = fmt[name];
        return k ? hintFor(k, this.t, undefined, "RW") : this.t(`gw_hint_fld_${name}`);
    }
    ratio(x100) { return `${Math.floor(x100 / 100)}.${String(x100 % 100).padStart(2, "0")}`; }
    // ---- pages -------------------------------------------------------------------------------------------------------------------
    brandPage() {
        const x = this.cur("kit"), body = x ? this.X.latest(x).body : null;
        if (body && !this.f["k_loaded"])
            this.loadKit(body);
        const cols = GWV.brand.colour_roles.map((r) => this.field(`gwCol${r}`, `k_${r}`, `gw_colour_${r}`, `=${hintFor("colour", this.t)}`)).join("");
        const fonts = GWV.brand.fonts.map((f) => [f, f]);
        const checks = GWV.brand.contrast_pairs.map(([a, b]) => {
            const ca = this.f[`k_${a}`] ?? "", cb = this.f[`k_${b}`] ?? "";
            if (!/^#[0-9a-f]{6}$/.test(ca) || !/^#[0-9a-f]{6}$/.test(cb))
                return `<li>${gwEsc(this.t("gw_contrast_unknown", { a: this.t(`gw_colour_${a}`), b: this.t(`gw_colour_${b}`) }))}</li>`;
            const r = gwContrast(ca, cb), ok = r >= GWV.brand.min_contrast_x100;
            return `<li>${gwEsc(this.t(ok ? "gw_contrast_ok" : "gw_contrast_low", { a: this.t(`gw_colour_${a}`), b: this.t(`gw_colour_${b}`), r: this.ratio(r), need: this.ratio(GWV.brand.min_contrast_x100) }))}</li>`;
        }).join("");
        const edit = `<div class="acl-form">${this.field("gwKitName", "k_name", "gw_col_name", "gw_hint_kit")}${cols}${this.select("gwHead", "k_heading", "gw_heading_font", fonts)}${this.select("gwBody", "k_body", "gw_body_font", fonts)}${this.field("gwAvoid", "k_avoid", "gw_avoid", "gw_hint_avoid")}</div>
      <ul class="rows rows-wide gw-checks">${checks}</ul><div class="acl-acts">${this.btn("make:kit", "gw_make_new", "primary")}${x ? this.btn("save:kit", "gw_save_version") : ""}</div>`;
        return `${this.top("gr_brand")}${this.section("gw_kits", this.things("kit"))}${this.section(x ? "gw_edit_kit" : "gw_new_kit", edit, "gw_kit_rule")}${x ? this.versions("kit", x) : ""}`;
    }
    formsPage() {
        const x = this.cur("form"), body = x ? this.X.latest(x).body : null;
        if (body && !this.f["m_loaded"])
            this.loadForm(body);
        const use = [["off", this.t("gw_use_off")], ["optional", this.t("gw_use_optional")], ["required", this.t("gw_use_required")]];
        const fields = GWV.forms.fields.map((fd) => this.select(`gwFld${fd}`, `m_${fd}`, `gw_fld_${fd}`, use)).join("");
        const consents = GWV.forms.consent_channels.map((ch) => this.field(`gwCon${ch}`, `m_c_${ch}`, `gw_consent_${ch}`, "gw_hint_consent")).join("");
        const edit = `<div class="acl-form">${this.field("gwFormName", "m_name", "gw_col_name", "gw_hint_form")}${fields}${consents}${this.field("gwThanks", "m_thanks", "gw_thanks", "gw_hint_thanks")}</div>
      <p class="note">${gwEsc(this.t("gw_consent_rule"))}</p><div class="acl-acts">${this.btn("make:form", "gw_make_new", "primary")}${x ? this.btn("save:form", "gw_save_version") : ""}</div>`;
        const subs = this.X.subs.slice(-20).reverse().map((s) => [gwEsc(this.when(s.at)), gwEsc(s.email || s.values["phone"] || ""),
            gwEsc(s.consents.map((cn) => `${this.t(`gw_consent_${cn.channel}`)}: ${this.t(`gw_cs_${cn.state}`)}`).join(" · ") || this.t("gw_no_consent")),
            gwEsc(this.t("gw_versions_of", { form: s.formVersion, page: s.pageVersion })), s.merged ? String(s.merged) : "0"]);
        return `${this.top("gr_forms")}${this.section("gw_forms", this.things("form"))}${this.section(x ? "gw_edit_form" : "gw_new_form", edit)}${x ? this.versions("form", x) : ""}
      ${this.section("gw_sent", subs.length ? this.table(["of_col_date", "gw_col_person", "gw_col_consents", "gw_col_versions", "gw_col_merged"], subs, [4]) : this.none(), "gw_sent_rule")}<p class="note">${gwEsc(this.t("gw_bots", { n: this.X.bots }))}</p>`;
    }
    pagesPage() {
        const X = this.X, x = this.cur("page"), body = x ? X.latest(x).body : null;
        if (body && !this.f["p_loaded"])
            this.loadPage(body);
        const kits = X.kits.filter((k) => k.live !== null).map((k) => [k.id, k.name]), forms = X.forms.filter((k) => k.live !== null).map((k) => [k.id, k.name]);
        const edit = `<div class="acl-form">${this.field("gwPgName", "p_name", "gw_col_name", "gw_hint_page")}${this.field("gwSlug", "p_slug", "gw_slug", "=spring-demo-days")}${this.field("gwLang", "p_lang", "gw_lang", "=en")}
      ${kits.length ? this.select("gwPgKit", "p_kit", "gw_kit", kits) : ""}${forms.length ? this.select("gwPgForm", "p_form", "gw_form", forms) : ""}${this.field("gwPriv", "p_privacy", "gw_privacy", "=/legal/privacy")}
      ${this.field("gwHead", "p_heading", "gw_b_heading", "gw_hint_heading")}${this.field("gwText", "p_text", "gw_b_text", "gw_hint_text")}${this.field("gwButton", "p_button", "gw_b_button", "gw_hint_button")}</div>
      <div class="acl-acts">${this.btn("make:page", "gw_make_new", "primary")}${x ? this.btn("save:page", "gw_save_version") : ""}</div>`;
        return `${this.top("gr_pages")}${this.section("gw_pages", this.things("page"))}${x ? this.preview(x) : ""}${this.section(x ? "gw_edit_page" : "gw_new_page", edit, "gw_page_rule")}${x ? this.versions("page", x) : ""}`;
    }
    /** The live version as a visitor sees it: the form's fields and its consent boxes, never ticked. */
    preview(x) {
        const v = this.X.liveOf(x);
        if (!v)
            return this.section("gw_preview", `<p class="note">${gwEsc(this.t("gw_not_live"))}</p>`);
        const fb = v.body.blocks.find((b) => b.kind === "form"), form = fb ? this.X.form(fb.form ?? "") : undefined, fv = form ? this.X.liveOf(form) : null;
        const blocks = v.body.blocks.map((b) => b.kind === "heading" ? `<h3>${gwEsc(b.text)}</h3>` : b.kind === "text" ? `<p>${gwEsc(b.text)}</p>` : "").join("");
        const fields = fv ? fv.body.fields.map((fd) => `<label class="of-field" for="gwV${fd.name}"><span>${gwEsc(this.t(`gw_fld_${fd.name}`))}${fd.required ? "" : ` ${gwEsc(this.t("gw_optional"))}`}</span><input id="gwV${fd.name}" data-in="of:gw:v:${fd.name}" autocomplete="off" value="${gwEsc(this.v[fd.name] ?? "")}" placeholder="${gwEsc(this.t("of_grid_eg", { x: this.fieldHint(fd.name) }))}"></label>`).join("") : "";
        const ticks = fv ? fv.body.consents.map((cn) => `<label class="gw-tick" for="gwT${cn.channel}"><input type="checkbox" id="gwT${cn.channel}" data-act="of:gw:tick:${cn.channel}"${this.ticks.has(cn.channel) ? " checked" : ""}><span>${gwEsc(cn.text)}</span></label>`).join("") : "";
        const button = v.body.blocks.find((b) => b.kind === "button")?.text ?? this.t("gw_send");
        const after = this.thanks ? `<p class="note">${gwEsc(this.thanks)}</p>${this.tokens.length ? `<div class="acl-acts">${this.btn("confirm", "gw_confirm_link")}</div>` : ""}` : "";
        return this.section("gw_preview", `<p class="note">${gwEsc(this.t("gw_preview_of", { n: v.n, slug: v.body.slug }))}</p><div class="of-form gw-page">${blocks}${fv ? `<div class="acl-form">${fields}</div><div class="gw-ticks">${ticks}</div><p class="note">${gwEsc(this.t("gw_privacy_line", { path: v.body.privacy }))}</p><div class="acl-acts"><button class="primary" data-act="of:gw:send">${gwEsc(button)}</button></div>${after}` : ""}</div>`, "gw_preview_rule");
    }
    gridCols() {
        return [{ key: "name", label: "gw_col_account", kind: "text", hint: "gw_hint_account" }, { key: "domain", label: "gw_col_domain", kind: "text", format: "domain" },
            { key: "tier", label: "gw_col_tier", kind: "choice", options: GWV.abm.tiers.map((t) => [String(t), this.t("gw_tier", { n: t })]) },
            { key: "owner", label: "gw_col_owner", kind: "choice", options: GW_SEATS.map((s) => [s.id, s.name]) }];
    }
    gridOf() {
        const old = this.grid, cols = this.gridCols(), g = new DataGrid("ga", cols, 0);
        g.rows = old.rows.length ? old.rows : [Object.fromEntries(cols.map((c) => [c.key, ""])), Object.fromEntries(cols.map((c) => [c.key, ""]))];
        g.pasted = old.pasted ?? "";
        this.grid = g;
        return g;
    }
    board(limit = 30) {
        return this.X.board().sort((a, b) => b.score - a.score || a.domain.localeCompare(b.domain)).slice(0, limit).map((a) => [gwEsc(a.name), gwEsc(this.t("gw_tier", { n: a.tier })), String(a.score),
            gwEsc(this.t(`gw_stage_${a.stage}`)), gwEsc(a.roles.map((r) => this.t(`gw_role_${r}`)).join(", ") || "—"), String(a.engaged), gwEsc(this.name(a.owner))]);
    }
    abmPage() {
        const X = this.X;
        const add = `${this.gridOf().html(this.c.t, gwEsc, "of:gw:grid", this.gridWhy)}<div class="acl-acts">${this.btn("saveaccounts", "crl_check_add", "primary")}</div>`;
        const roles = GWV.abm.roles.map((r) => [r, this.t(`gw_role_${r}`)]);
        const people = `<div class="acl-form">${this.field("gwEmail", "a_email", "gw_fld_email", `=${hintFor("email", this.t)}`)}${this.select("gwRole", "a_role", "gw_col_role", roles)}</div><div class="acl-acts">${this.btn("role", "gw_set_role")}${this.btn("meeting", "gw_add_meeting")}</div>`;
        const qual = X.board().filter((a) => a.stage === "qualified").map((a) => [a.domain, a.name]);
        const opp = qual.length ? `<div class="acl-form">${this.select("gwOpp", "a_opp", "gw_col_account", qual)}${this.field("gwDeal", "a_deal", "gw_deal", "=LODEAL-2206-3269-5668")}</div><div class="acl-acts">${this.btn("opportunity", "gw_mark_opp")}</div>` : `<p class="note">${gwEsc(this.t("gw_no_qualified"))}</p>`;
        const plays = Object.keys(GW_PLAYS).map((k) => [k, this.t(`gw_plays_${k}`)]);
        const progs = X.programmes.map((p) => {
            const acts = [];
            if (p.state === "draft")
                acts.push(this.btn(`psubmit:${p.id}`, "fw_submit"));
            if (p.state === "in_review") {
                acts.push(this.btn(`papprove:${p.id}`, "fw_approve", "primary"));
                acts.push(this.btn(`pback:${p.id}`, "fw_send_back"));
            }
            if (p.state === "approved")
                acts.push(this.btn(`plaunch:${p.id}`, "gr_launch", "primary"));
            if (p.state === "live")
                acts.push(this.btn(`pclose:${p.id}`, "gr_close"));
            return [`<button class="secondary" data-act="of:gw:popen:${p.id}">${gwEsc(p.name)}</button>`, String(p.accounts.length), gwEsc(p.plays.map((t) => this.t("gw_tier", { n: t })).join(", ")), gwEsc(this.t(`gr_state_${p.state}`)), gwEsc(this.name(p.maker)), `<div class="acl-acts">${acts.join("")}</div>`];
        });
        const pr = X.programme(this.programme) ?? X.programmes[0];
        const rep = pr ? this.table(["gw_col_tier", "gw_col_accounts", "gw_col_score", ...GWV.abm.stages.map((s) => `gw_stage_${s}`)], X.report(pr.id).map((r) => [gwEsc(this.t("gw_tier", { n: r.tier })), String(r.accounts), String(r.score), ...GWV.abm.stages.map((s) => String(r.stages[s]))]), [1, 2, 3, 4, 5, 6, 7]) : "";
        const make = `<div class="acl-form">${this.field("gwProg", "a_prog", "gw_col_name", "gw_hint_programme")}${this.select("gwPlays", "a_plays", "gw_plays", plays)}</div><div class="acl-acts">${this.btn("pmake", "gw_make_programme", "primary")}</div>`;
        return `${this.top("gr_abm")}${this.section("gw_accounts", add, "gw_accounts_rule")}
      ${this.section("gw_board", X.accounts.size ? this.table(["gw_col_account", "gw_col_tier", "gw_col_score", "of_col_state", "gw_col_roles", "gw_col_engaged", "gw_col_owner"], this.board(), [2, 5]) : this.none(), "gw_board_rule")}
      ${this.section("gw_people", people, "gw_people_rule")}${this.section("gw_opps", opp, "gw_opps_rule")}
      ${this.section("gw_programmes", (progs.length ? this.table(["gw_col_name", "gw_col_accounts", "gw_plays", "of_col_state", "fw_col_by", "of_col_action"], progs, [1]) + this.field("gwPWhy", "why", "fw_reason", "gw_hint_reason") : this.none()) + rep + make, "gw_programmes_rule")}`;
    }
    crmPage() {
        return `${this.top("crm_abm")}${this.section("gw_board", this.X.accounts.size ? this.table(["gw_col_account", "gw_col_tier", "gw_col_score", "of_col_state", "gw_col_roles", "gw_col_engaged", "gw_col_owner"], this.board(50), [2, 5]) : this.none(), "gw_board_rule")}`;
    }
    // ---- reading the editors -----------------------------------------------------------------------------------------------------
    loadKit(k) { for (const r of GWV.brand.colour_roles)
        this.f[`k_${r}`] = k.colours[r] ?? ""; this.f["k_heading"] = k.heading; this.f["k_body"] = k.body; this.f["k_avoid"] = k.avoid.join(", "); this.f["k_name"] = this.cur("kit")?.name ?? ""; this.f["k_loaded"] = "1"; }
    loadForm(m) {
        for (const fd of GWV.forms.fields) {
            const x = m.fields.find((y) => y.name === fd);
            this.f[`m_${fd}`] = x ? (x.required ? "required" : "optional") : "off";
        }
        for (const ch of GWV.forms.consent_channels)
            this.f[`m_c_${ch}`] = m.consents.find((c) => c.channel === ch)?.text ?? "";
        this.f["m_thanks"] = m.thanks;
        this.f["m_name"] = this.cur("form")?.name ?? "";
        this.f["m_loaded"] = "1";
    }
    loadPage(p) {
        const txt = (k) => p.blocks.find((b) => b.kind === k)?.text ?? "";
        Object.assign(this.f, { p_slug: p.slug, p_lang: p.lang, p_kit: p.kit, p_form: p.blocks.find((b) => b.kind === "form")?.form ?? "", p_privacy: p.privacy, p_heading: txt("heading"), p_text: txt("text"), p_button: txt("button"), p_name: this.cur("page")?.name ?? "", p_loaded: "1" });
    }
    kitBody() {
        return { colours: Object.fromEntries(GWV.brand.colour_roles.map((r) => [r, (this.f[`k_${r}`] ?? "").trim().toLowerCase()])), heading: this.f["k_heading"] || GWV.brand.fonts[0], body: this.f["k_body"] || GWV.brand.fonts[0],
            logo: "", avoid: (this.f["k_avoid"] ?? "").split(",").map((w) => w.trim()).filter(Boolean) };
    }
    formBody() {
        return { fields: GWV.forms.fields.filter((fd) => (this.f[`m_${fd}`] ?? "off") !== "off").map((fd) => ({ name: fd, required: this.f[`m_${fd}`] === "required" })),
            consents: GWV.forms.consent_channels.filter((ch) => (this.f[`m_c_${ch}`] ?? "").trim()).map((ch) => ({ channel: ch, text: this.f[`m_c_${ch}`].trim() })), thanks: this.f["m_thanks"] ?? "" };
    }
    pageBody() {
        const blocks = [];
        if ((this.f["p_heading"] ?? "").trim())
            blocks.push({ kind: "heading", text: this.f["p_heading"].trim() });
        if ((this.f["p_text"] ?? "").trim())
            blocks.push({ kind: "text", text: this.f["p_text"].trim() });
        if (this.f["p_form"] || this.X.forms.some((x) => x.live !== null))
            blocks.push({ kind: "form", form: this.f["p_form"] || this.X.forms.find((x) => x.live !== null).id });
        if ((this.f["p_button"] ?? "").trim())
            blocks.push({ kind: "button", text: this.f["p_button"].trim() });
        return { slug: (this.f["p_slug"] ?? "").trim(), lang: (this.f["p_lang"] ?? "").trim(), kit: this.f["p_kit"] || (this.X.kits.find((k) => k.live !== null)?.id ?? ""), privacy: (this.f["p_privacy"] ?? "").trim(), blocks };
    }
    body(kind) { return kind === "kit" ? this.kitBody() : kind === "form" ? this.formBody() : this.pageBody(); }
    nameOf(kind) { return this.f[kind === "kit" ? "k_name" : kind === "form" ? "m_name" : "p_name"] ?? ""; }
    // ---- the sample --------------------------------------------------------------------------------------------------------------
    /** The sample: an approved kit and form, a page with version 1 live and version 2 waiting for approval, 40 target accounts in three
     *  tiers with their buying groups, a week of visits, forms and meetings, and a programme waiting for approval. */
    loadSample() {
        const X = this.X;
        if (X.kits.length) {
            this.sampleOn = true;
            return;
        }
        this.clock = 9 * 60;
        const kit = X.make("kit", this.t("gw_sample_kit"), { colours: { primary: "#4b2bbf", text: "#1a1a2e", background: "#ffffff", accent: "#0f766e" }, heading: "Montserrat", body: "Inter", logo: "", avoid: [this.t("gw_sample_avoid")] }, "ana").id;
        X.submit("kit", kit, "ana");
        X.approve("kit", kit, "grace");
        const fields = [{ name: "name", required: true }, { name: "email", required: true }, { name: "company", required: false }, { name: "job_title", required: false }];
        if (this.c.grow)
            fields.push({ name: "country", required: true });
        const form = X.make("form", this.t("gw_sample_form"), { fields, consents: [{ channel: "email", text: this.t("gw_sample_consent_email") }, { channel: "sms", text: this.t("gw_sample_consent_sms") }], thanks: this.t("gw_sample_thanks") }, "ana").id;
        X.submit("form", form, "ana");
        X.approve("form", form, "grace");
        const pg = (h) => ({ slug: "spring-demo-days", lang: "en", kit, privacy: "/legal/privacy", blocks: [{ kind: "heading", text: h }, { kind: "text", text: this.t("gw_sample_text") }, { kind: "form", form }, { kind: "button", text: this.t("gw_sample_button") }] });
        const page = X.make("page", this.t("gw_sample_page"), pg(this.t("gw_sample_heading")), "ana").id;
        X.submit("page", page, "ana");
        X.approve("page", page, "grace");
        X.importAccounts(Array.from({ length: 40 }, (_, k) => ({ name: `${this.t("gw_sample_account")} ${k + 1}`, domain: `acct${k + 1}.example`, tier: k < 5 ? 1 : k < 15 ? 2 : 3, owner: k % 2 ? "grace" : "ana" })), "ana");
        const roles = ["decision_maker", "champion", "influencer"];
        for (let i = 1; i <= 40; i++)
            for (const r of i <= 5 ? roles : i <= 15 ? roles.slice(0, 2) : roles.slice(1, 2))
                X.setRole(`${r}@acct${i}.example`, r, "ana");
        for (let day = 0; day < 5; day++) {
            this.clock = day * 1440 + 10 * 60;
            for (let i = 1; i <= 15; i++)
                if ((i + day) % 3 === 0) {
                    X.view("spring-demo-days", `champion@acct${i}.example`);
                    this.clock++;
                }
            for (let i = 1; i <= 5; i++)
                if ((i + day) % 2 === 0) {
                    X.send("spring-demo-days", { name: `${this.t("gw_sample_person")} ${i}`, email: `decision_maker@acct${i}.example`, country: "RW" }, ["email"]);
                    this.clock++;
                }
            if (day === 3)
                for (let i = 1; i <= 3; i++) {
                    X.meeting(`decision_maker@acct${i}.example`, "ana");
                    X.meeting(`influencer@acct${i}.example`, "ana");
                }
        }
        X.edit("page", page, pg(this.t("gw_sample_heading_2")), "ana");
        X.submit("page", page, "ana");
        const p = X.makeProgramme(this.t("gw_sample_programme"), [...X.accounts.keys()], [1, 2], "ana").id;
        X.submitProgramme(p, "ana");
        this.programme = p;
        this.open = { kit, page, form };
        this.sampleOn = true;
        for (const k of ["k_loaded", "m_loaded", "p_loaded"])
            delete this.f[k];
    }
    // ---- acts and typing ---------------------------------------------------------------------------------------------------------
    act(a) {
        if (!a.startsWith("of:gw:"))
            return false;
        const parts = a.split(":"), k = parts[2] ?? "", X = this.X, f = this.f;
        if (k !== "grid")
            this.note = null;
        const kind = parts[3], id = parts[4] ?? "";
        if (k === "sample")
            this.loadSample();
        else if (k === "open") {
            this.open[kind] = id;
            for (const x of ["k_loaded", "m_loaded", "p_loaded"])
                delete f[x];
        }
        else if (k === "make") {
            const r = X.make(kind, this.nameOf(kind), this.body(kind), this.who);
            if (this.said(r, "gw_ok_made")) {
                this.open[kind] = r.id;
            }
        }
        else if (k === "save") {
            const t = this.cur(kind);
            if (t) {
                const r = X.edit(kind, t.id, this.body(kind), this.who);
                this.said(r, "gw_ok_saved", { n: r.value ?? X.latest(t).n });
            }
        }
        else if (k === "tick") {
            if (this.ticks.has(kind))
                this.ticks.delete(kind);
            else
                this.ticks.add(kind);
        }
        else if (k === "submit")
            this.said(X.submit(kind, id, this.who), "fw_ok_submitted");
        else if (k === "approve")
            this.said(X.approve(kind, id, this.who), "fw_ok_approved");
        else if (k === "back")
            this.said(X.sendBack(kind, id, this.who, f["why"] ?? ""), "fw_ok_back");
        else if (k === "putback")
            this.said(X.putBack(kind, id, Number(parts[5]), this.who), "gw_ok_put_back", { n: Number(parts[5]) });
        else if (k === "send") {
            const x = this.cur("page"), v = x ? X.liveOf(x) : null;
            if (!v)
                return true;
            const r = X.send(v.body.slug, this.v, [...this.ticks]);
            if (r.ok) {
                const fb = v.body.blocks.find((b) => b.kind === "form"), fv = fb ? X.liveOf(X.form(fb.form ?? "")) : null;
                this.thanks = fv?.body.thanks ?? "";
                this.tokens = r.tokens ?? [];
                this.v = {};
                this.ticks.clear();
                this.note = { ok: true, text: this.t(r.merged ? "gw_ok_merged" : "gw_ok_sent") };
            }
            else
                this.said(r, "");
        }
        else if (k === "confirm") {
            const tok = this.tokens.shift();
            if (tok)
                this.said(X.confirm(tok), "gw_ok_confirmed");
        }
        else if (k === "grid") {
            const n = this.gridOf().act(a.split(":").slice(3).join(":"));
            if (n > 0)
                this.note = { ok: true, text: this.t("of_grid_added", { n }) };
        }
        else if (k === "saveaccounts") {
            const g = this.gridOf(), rows = g.filled();
            if (!rows.length) {
                this.note = { ok: false, text: this.t("gw_why_name") };
                return true;
            }
            const r = X.importAccounts(rows.map((x) => ({ name: x["name"] ?? "", domain: x["domain"] ?? "", tier: Number(x["tier"]), owner: x["owner"] ?? "" })), this.who);
            if (!r.ok) {
                this.said(r, "");
                return true;
            }
            const bad = new Set((r.problems ?? []).map((p) => p.row - 1));
            this.gridWhy = (r.problems ?? []).map((p) => `gw_why_${p.why}`);
            g.rows = rows.filter((_, i) => bad.has(i));
            if (!g.rows.length)
                g.reset(2);
            this.note = this.gridWhy.length ? { ok: false, text: `${r.value ? `${this.t("crl_added", { n: r.value })} ` : ""}${this.t("crl_rows_to_fix", { n: this.gridWhy.length })}` } : { ok: true, text: this.t("crl_added", { n: r.value ?? 0 }) };
        }
        else if (k === "role")
            this.said(X.setRole((f["a_email"] ?? "").trim(), (f["a_role"] || GWV.abm.roles[0]), this.who), "fw_ok_saved");
        else if (k === "meeting")
            this.said(X.meeting((f["a_email"] ?? "").trim(), this.who), "fw_ok_saved");
        else if (k === "opportunity")
            this.said(X.markOpportunity(f["a_opp"] || (X.board().find((b) => b.stage === "qualified")?.domain ?? ""), f["a_deal"] ?? "", this.who), "gw_ok_opportunity");
        else if (k === "pmake") {
            const r = X.makeProgramme(f["a_prog"] ?? "", [...X.accounts.keys()], GW_PLAYS[f["a_plays"] || "t1"], this.who);
            if (this.said(r, "gw_ok_made"))
                this.programme = r.id;
        }
        else if (k === "popen")
            this.programme = kind;
        else if (k === "psubmit")
            this.said(X.submitProgramme(kind, this.who), "fw_ok_submitted");
        else if (k === "papprove")
            this.said(X.approveProgramme(kind, this.who), "fw_ok_approved");
        else if (k === "pback")
            this.said(X.sendBackProgramme(kind, this.who, f["why"] ?? ""), "fw_ok_back");
        else if (k === "plaunch") {
            const r = X.launchProgramme(kind, this.who);
            this.said(r, "gw_ok_launched", { n: r.value ?? 0 });
        }
        else if (k === "pclose")
            this.said(X.closeProgramme(kind, this.who), "gr_ok_closed");
        else
            return false;
        return true;
    }
    /** Typing returns true when the page must be drawn again (a choice changed), false when the typing box keeps its own value. */
    input(key, value) {
        if (!key.startsWith("of:gw:"))
            return false;
        const k = key.slice(6);
        if (k === "who") {
            this.who = value;
            this.note = null;
            return true;
        }
        if (k.startsWith("grid:")) {
            this.gridOf().input(k.slice(5), value);
            return true;
        }
        if (k.startsWith("v:")) {
            this.v[k.slice(2)] = value;
            return false;
        }
        if (k.startsWith("f:")) {
            const name = k.slice(2);
            this.f[name] = value;
            return name.startsWith("k_") && name !== "k_name" && name !== "k_avoid" || name === "a_plays" || name === "a_role" || name === "a_opp" || name === "p_kit" || name === "p_form" || /^m_[a-z_]+$/.test(name) && !name.startsWith("m_c_") && name !== "m_name" && name !== "m_thanks";
        }
        return false;
    }
    draw(page) {
        if (!this.X.kits.length && !this.X.accounts.size && page !== "gr_brand") {
            return `${this.top(page)}<div class="of-empty"><p>${gwEsc(this.t("gw_empty"))}</p><p class="note">${gwEsc(this.t("gw_first"))}</p><div class="acl-acts">${this.btn("sample", "wf_load_sample", "primary")}</div></div>`;
        }
        switch (page) {
            case "gr_brand": return this.X.kits.length ? this.brandPage() : `${this.brandPage()}<div class="acl-acts">${this.btn("sample", "wf_load_sample")}</div>`;
            case "gr_pages": return this.pagesPage();
            case "gr_forms": return this.formsPage();
            case "gr_abm": return this.abmPage();
            case "crm_abm": return this.crmPage();
            default: return "";
        }
    }
}
