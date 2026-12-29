/** LynkGrow's campaigns on screen (enterprise step 8; catalog/campaigns.v1.json; Johnny's CRM-07): campaigns with their state and
 *  next step (simulate, test, send for review, approve, send back, launch, pause, resume, close), the journey drawn as a chain of
 *  step cards (add, move and remove steps on a draft only), the audience with segments, the consent check before sending, the
 *  suppressions and the frequency caps, the email studio with sending domains, the test list and the compliance log, and the
 *  results with each step's sends and skips, the experiment's split and attribution shown as views. LynkCRM shows the campaigns that
 *  touched its customers and the leads they made (crm_marketing). Pages are drawn only here, from LynkGrow's engine
 *  (ts/src/growlive.ts), which works on its own. Words live in web/office (prefix gr_). The host binds data-act (of:gr:...) and
 *  data-in (of:gr:...). */
import { CAMPAIGNS } from "./campaigns.generated.js";
import { LiveGrow, grDomainCheck } from "./growlive.js";
import { GrowTime } from "./growtime.js";
import { GrowDelivery, SandboxSendPartner } from "./growsend.js";
import { glCountryDefaults } from "./glcore.js";
import { noticeHtml } from "./errorbox.js";
import { DataGrid } from "./datagrid.js";
export const GR_PAGES = ["gr_campaigns", "gr_journey", "gr_audience", "gr_email", "gr_results", "crm_marketing"];
const GRV = CAMPAIGNS;
const grEsc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** The sample business's people (sample names, never translated). */
const GR_SEATS = [
    { id: "grace", role: "owner", name: "Grace" }, { id: "ana", role: "manager", name: "Ana" }, { id: "kofi", role: "accountant", name: "Kofi" }, { id: "johnny", role: "staff", name: "Johnny" },
];
const GR_BUSINESS = "sample";
const GR_DOMAIN = "mail.sample.example";
/** Ready-made starting points; each becomes the business's own draft. Targets count steps from 0. */
const GR_KITS = {
    journey: { goal: "purchased", steps: [{ kind: "send", channel: "email", message: "gr_msg_intro" }, { kind: "wait", days: 2 }, { kind: "split", event: "opened", yes: 3, no: 4 },
            { kind: "send", channel: "in_app", message: "gr_msg_offer", to: 5 }, { kind: "send", channel: "text", message: "gr_msg_offer" }, { kind: "wait", days: 3 }, { kind: "send", channel: "email", message: "gr_msg_last" }] },
    newsletter: { goal: null, steps: [{ kind: "send", channel: "email", message: "gr_msg_news" }] },
    subject_test: { goal: "opened", steps: [{ kind: "experiment", variants: [{ name: "A", bp: 4500, to: 1 }, { name: "B", bp: 4500, to: 2 }], holdout_bp: 1000 },
            { kind: "send", channel: "email", message: "gr_msg_subject_a", to: 3 }, { kind: "send", channel: "email", message: "gr_msg_subject_b" }] },
};
/** A step added from the palette starts with these settings, then the person changes them. */
const GR_NEW = {
    send: { kind: "send", channel: "email", message: "gr_msg_news" }, wait: { kind: "wait", days: 1 },
    split: { kind: "split", event: "opened" }, goal_check: { kind: "goal_check" },
};
const GR_WHY = new Set(["rights", "name", "segment", "steps", "step_kind", "step_target", "send", "wait", "split", "experiment", "experiment_shares", "goal", "paths",
    "not_draft", "simulate_first", "test_list", "test_first", "test_many", "test_phone", "test_customer", "domain", "domain_name", "domain_records", "own", "reason", "not_in_review",
    "not_approved", "channel_off", "not_live", "not_paused", "cap_raise", "audience", "missing"]);
export class GrView {
    c;
    who = "ana";
    note = null;
    sampleOn = false;
    f = {};
    open = "";
    sim = null;
    E = null;
    clock = 0;
    added = new Set();
    time = null;
    box = null;
    zones = new Map();
    notices = 0;
    constructor(c) {
        this.c = c;
    }
    t = (k, v) => this.c.t(k, v);
    get X() {
        if (!this.E) {
            const people = GR_SEATS.map((s) => ({ id: s.id, name: s.name, role: s.role, business: GR_BUSINESS }));
            this.E = new LiveGrow(people, GR_BUSINESS, () => this.clock, this.delivery, grDomainCheck(this.added));
            this.box.G = this.E;
            this.time = new GrowTime(this.E, (c) => this.offset(c.country));
        }
        return this.E;
    }
    /** Email and text wait for a signed partner in the business's country; the labelled sample runs on test partners. */
    get delivery() {
        const p = (n) => new SandboxSendPartner(n);
        return (this.box ??= new GrowDelivery({ email: [p("main"), p("spare")], text: [p("text")], in_app: [p("own")] }, () => this.clock, () => this.sampleOn));
    }
    get T() { void this.X; return this.time; }
    /** A country's minutes ahead of UTC on the day shown (its main time zone, from the country's defaults). */
    offset(country) {
        const k = `${country}|${Math.floor(this.clock / 1440)}`, had = this.zones.get(k);
        if (had !== undefined)
            return had;
        const at = new Date(`${this.c.today}T00:00:00Z`), when = new Date((Number.isNaN(at.getTime()) ? 0 : at.getTime()) + Math.floor(this.clock / 1440) * 86_400_000);
        let m = 0;
        const zone = glCountryDefaults(country)?.time_zone; // a country nobody knows is not guessed: no difference
        if (zone)
            try {
                const parts = new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" }).formatToParts(when), v = (t) => Number(parts.find((x) => x.type === t)?.value ?? 0);
                m = Math.round((Date.UTC(v("year"), v("month") - 1, v("day"), v("hour"), v("minute")) - when.getTime()) / 60_000);
            }
            catch {
                m = 0;
            }
        this.zones.set(k, m);
        return m;
    }
    /** Hands on what waits; in the sample the test partners also report what they delivered. */
    deliver() {
        this.delivery.pump();
        if (this.sampleOn)
            for (const i of this.delivery.items)
                if (i.state === "accepted")
                    this.delivery.notice(i.partner, `n${++this.notices}`, i.id, "delivered");
    }
    pass(minutes) { for (let m = 0; m < minutes; m += 60) {
        this.clock += 60;
        this.X.tick();
        this.deliver();
    } }
    title(page) { return this.t(`of_page_${page}`); }
    reset() { this.note = null; }
    // ---- parts -------------------------------------------------------------------------------------------------------------------
    name(id) { return GR_SEATS.find((s) => s.id === id)?.name ?? id; }
    /** A time on LynkGrow's clock in words (the freshness of LynkCRM's customer view). */
    stamp(min) { return this.when(min); }
    when(min) { const d = Math.floor(min / 1440), m = min % 1440; return this.t("fw_at", { day: d + 1, time: `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}` }); }
    top(page) {
        const n = this.note ? (this.note.ok ? noticeHtml(this.t, { level: "success", text: this.note.text }) : noticeHtml(this.t, { level: "error", text: this.note.text, how: this.t("wf_fix") })) : "";
        const who = `<label class="of-field acl-who" for="grWho"><span>${grEsc(this.t("acl_working_as"))}</span><select id="grWho" data-in="of:gr:who">${GR_SEATS.map((p) => `<option value="${p.id}"${p.id === this.who ? " selected" : ""}>${grEsc(`${p.name} · ${this.t(`fw_role_${p.role}`)}`)}</option>`).join("")}</select></label>`;
        return `<h1>${grEsc(this.title(page))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${grEsc(this.t("gr_sample_on"))}</span></p>` : ""}<div class="acl-form">${who}</div><p class="note">${grEsc(this.t(`gr_rule_${page}`))}</p>${n}`;
    }
    btn(act, word, cls = "secondary") { return `<button class="${cls}" data-act="of:gr:${grEsc(act)}">${grEsc(this.t(word))}</button>`; }
    field(id, key, label, hint) {
        return `<label class="of-field" for="${id}"><span>${grEsc(this.t(label))}</span><input id="${id}" data-in="of:gr:f:${key}" autocomplete="off" value="${grEsc(this.f[key] ?? "")}" placeholder="${grEsc(this.t("of_grid_eg", { x: hint.startsWith("=") ? hint.slice(1) : this.t(hint) }))}"></label>`;
    }
    select(id, key, label, opts) {
        const v = key === "open" ? (this.current()?.id ?? "") : (this.f[key] ?? opts[0]?.[0] ?? "");
        return `<label class="of-field" for="${id}"><span>${grEsc(this.t(label))}</span><select id="${id}" data-in="of:gr:f:${key}">${opts.map(([a, b]) => `<option value="${grEsc(a)}"${a === v ? " selected" : ""}>${grEsc(b)}</option>`).join("")}</select></label>`;
    }
    table(head, rows, num = []) {
        const h = head.map((x) => this.t(x));
        return `<div class="dg-wrap${h.length >= 3 ? " acl-wrap acl-wide" : ""}"><table class="of-table${h.length >= 3 ? " of-stack" : ""}"><thead><tr>${h.map((x, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${grEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${grEsc(h[i] ?? "")}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    }
    section(title, body, rule) { return `<section class="of-form"><h2>${grEsc(this.t(title))}</h2>${rule ? `<p class="note">${grEsc(this.t(rule))}</p>` : ""}${body}</section>`; }
    none() { return `<p class="note">${grEsc(this.t("sd_none"))}</p>`; }
    whyWord(why) { return why ? this.t(GR_WHY.has(why) ? `gr_why_${why}` : GRV.skip_reasons.includes(why) ? `gr_skip_${why}` : "sd_why_state") : ""; }
    /** Only a real reason is shown in the log: why it was skipped or left, or the words typed when it was sent back. */
    logWhy(kind, why) { return kind === "sent_back" ? why : GRV.skip_reasons.includes(why) ? this.t(`gr_skip_${why}`) : ""; }
    said(r, okWord, v) { this.note = r.ok ? { ok: true, text: this.t(okWord, v) } : { ok: false, text: this.whyWord(r.why ?? "") }; return r.ok; }
    empty(page) {
        return `${this.top(page)}<div class="of-empty"><p>${grEsc(this.t("gr_empty"))}</p><p class="note">${grEsc(this.t("gr_first"))}</p><div class="acl-acts">${this.btn("sample", "wf_load_sample", "primary")}</div></div>`;
    }
    current() { return this.X.campaign(this.open) ?? this.X.campaigns[0]; }
    skips(s) { return Object.entries(s).map(([k, n]) => `${this.t(`gr_skip_${k}`)} ${n}`).join(" · ") || "—"; }
    msg(m) { return m.startsWith("gr_msg_") ? this.t(m) : m; }
    stepText(s) {
        const k = this.t(`gr_step_${s.kind}`);
        const set = s.kind === "send" ? `${this.t(`gr_ch_${s.channel}`)} · ${this.msg(s.message ?? "")}` : s.kind === "wait" ? this.t("fw_set_wait", { n: s.days })
            : s.kind === "split" ? this.t("gr_set_split", { event: this.t(`gr_ev_${s.event ?? "opened"}`), yes: (s.yes ?? 0) + 1, no: (s.no ?? 0) + 1 })
                : s.kind === "experiment" ? (s.variants ?? []).map((v) => `${v.name} ${v.bp / 100}%`).concat(s.holdout_bp ? [`${this.t("gr_holdout")} ${s.holdout_bp / 100}%`] : []).join(" · ") : "";
        return set ? `${k} · ${set}` : k;
    }
    // ---- pages -------------------------------------------------------------------------------------------------------------------
    nextActs(c) {
        const id = c.id, out = [];
        if (c.state === "draft" || c.state === "testing") {
            out.push(this.btn(`simulate:${id}`, "gr_simulate"));
            out.push(this.btn(`test:${id}`, "gr_test"));
        }
        if (c.state === "testing")
            out.push(this.btn(`submit:${id}`, "fw_submit"));
        if (c.state === "in_review") {
            out.push(this.btn(`approve:${id}`, "fw_approve", "primary"));
            out.push(this.btn(`back:${id}`, "fw_send_back"));
        }
        if (c.state === "approved")
            out.push(this.btn(`launch:${id}`, "gr_launch", "primary"));
        if (c.state === "live")
            out.push(this.btn(`pause:${id}`, "fw_pause"));
        if (c.state === "paused")
            out.push(this.btn(`resume:${id}`, "fw_resume"));
        if (c.state === "live" || c.state === "paused")
            out.push(this.btn(`close:${id}`, "gr_close"));
        return out.join("");
    }
    /** Why a live campaign stopped by itself, beside its state. */
    guardNote(c) { return c.state === "paused" && c.why.startsWith("guard_") ? `<p class="note">${grEsc(this.t(`gr_${c.why}`))}</p>` : ""; }
    pct(bp) { return `${(bp / 100).toFixed(1)}%`; }
    /** What each experiment shows about the goal, a view and never proof. */
    experimentSection(c) {
        return this.X.experiments(c.id).filter(() => c.launched !== null).map((x) => this.section("gr_exp_title", this.table(["of_group", "gr_col_people", "gr_log_goal", "gr_exp_rate", "gr_exp_lift"], x.groups.map((g) => [grEsc(g.group === "holdout" ? this.t("gr_holdout") : g.group), String(g.people), String(g.goal), this.pct(g.rate), g.lift === null ? "—" : `${g.lift > 0 ? "+" : ""}${this.pct(g.lift)}`]), [1, 2, 3, 4])
            + (x.enough ? "" : `<p class="note">${grEsc(this.t("gr_exp_few", { n: GRV.experiment.min_people }))}</p>`), "gr_exp_rule")).join("");
    }
    campaignsPage() {
        const X = this.X;
        const rows = X.campaigns.map((c) => [`<button class="secondary" data-act="of:gr:open:${c.id}">${grEsc(c.name)}</button>`, grEsc(X.segments.find((s) => s.id === c.segment)?.name ?? ""),
            grEsc(this.t(`gr_state_${c.state}`)) + this.guardNote(c), String(X.sentBy(c.id)), grEsc(this.name(c.builder)), `<div class="acl-acts">${this.nextActs(c)}</div>`]);
        const kits = Object.keys(GR_KITS).map((k) => [k, this.t(`gr_kit_${k}`)]);
        const segs = X.segments.map((s) => [s.id, s.name]);
        const make = `${this.field("grName", "name", "gr_name", "gr_hint_name")}${this.select("grKit", "kit", "fw_start_from", kits)}${segs.length ? this.select("grSeg", "segment", "gr_segment", segs) : ""}${this.select("grWhen", "when", "gr_when", [["now", this.t("gr_when_now")], ["best", this.t("gr_when_best")]])}<div class="acl-acts">${this.btn("create", "gr_create", "primary")}</div>`;
        const sim = this.sim ? this.section("gr_sim_title", this.table(["gr_col_step", "gr_col_reached", "gr_col_sent", "gr_col_skipped"], this.sim.steps.map((s) => [grEsc(this.stepText(this.current().steps[s.pc])), String(s.reached), String(s.sent), grEsc(this.skips(s.skipped))]), [1, 2])
            + `<p class="note">${grEsc(this.t("gr_sim_note", { entered: this.sim.entered }))}</p>`, "gr_sim_rule") : "";
        return `${this.top("gr_campaigns")}${rows.length ? this.section("of_page_gr_campaigns", this.table(["gr_col_campaign", "gr_segment", "of_col_state", "gr_col_sent", "fw_col_by", "of_col_action"], rows, [3]) + this.field("grWhy", "why", "fw_reason", "gr_hint_reason")) : ""}${sim}${this.section("gr_new", make, "gr_new_rule")}`;
    }
    journeyPage() {
        const c = this.current();
        if (!c)
            return `${this.top("gr_journey")}${this.none()}`;
        const draft = c.state === "draft";
        const pick = this.select("grOpen", "open", "gr_col_campaign", this.X.campaigns.map((x) => [x.id, x.name]));
        const card = (body, idx) => `<li class="of-form fw-card"><p><strong>${idx === null ? grEsc(this.t("gr_enters")) : grEsc(String(idx + 1))}</strong> ${body}</p>${draft && idx !== null ? `<div class="acl-acts">${idx > 0 ? this.btn(`up:${idx}`, "fw_move_up") : ""}${this.btn(`remove:${idx}`, "fw_remove")}</div>` : ""}</li>`;
        const seg = this.X.segments.find((s) => s.id === c.segment);
        const chain = `<ol class="fw-chain" aria-label="${grEsc(this.t("gr_chain"))}">${card(grEsc(seg?.name ?? ""), null)}${c.steps.map((s, i) => `<li class="fw-arrow" aria-hidden="true">↓</li>${card(grEsc(this.stepText(s)), i)}`).join("")}</ol>`;
        const goal = `<p class="note">${grEsc(c.goal ? this.t("gr_goal_is", { goal: this.t(`gr_ev_${c.goal}`) }) : this.t("gr_goal_none"))} ${grEsc(this.t("gr_exits_always"))}</p>`;
        const palette = draft ? this.section("fw_add_step", `${this.select("grKind", "kind", "fw_step", Object.keys(GR_NEW).map((k) => [k, this.t(`gr_step_${k}`)]))}<div class="acl-acts">${this.btn("add", "fw_add", "primary")}</div>`, "gr_add_rule") : `<p class="note">${grEsc(this.t("gr_locked"))}</p>`;
        return `${this.top("gr_journey")}<div class="acl-form">${pick}</div>${this.section("gr_journey_title", chain + goal + palette)}${this.whenSection(c)}`;
    }
    hour(h) { return `${String(h).padStart(2, "0")}:00`; }
    /** When it goes: quiet hours always, and each person's best time as a labelled suggestion the builder may take on a draft. */
    whenSection(c) {
        const s = this.T.suggest(c.segment), tm = GRV.timing, top = s.hours.map((n, h) => ({ n, h })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n || a.h - b.h).slice(0, 5);
        const now = `<p><strong>${grEsc(this.t(c.timing === "best" ? "gr_when_best" : "gr_when_now"))}</strong></p>`;
        const sug = `<p class="note">${grEsc(this.t("of_suggestion"))}: ${grEsc(this.t("gr_when_from", { own: s.basis.own, group: s.basis.group, rest: s.basis.default, hour: this.hour(tm.default_hour) }))}</p>`;
        const act = c.state === "draft" ? `<div class="acl-acts">${c.timing === "best" ? this.btn("when:now", "gr_when_use_now") : this.btn("when:best", "gr_when_use_best")}</div>` : "";
        return this.section("gr_when", now + sug + (top.length ? this.table(["gr_col_hour", "gr_col_people"], top.map((x) => [this.hour(x.h), String(x.n)]), [1]) : "") + act).replace("</h2>", `</h2><p class="note">${grEsc(this.t("gr_when_rule", { from: this.hour(tm.quiet_start_hour), to: this.hour(tm.quiet_end_hour) }))}</p>`);
    }
    tiredSection() {
        let n = 0;
        for (const k of this.X.contacts.keys())
            if (this.T.suggestLimit(k, "email") !== null)
                n++;
        return this.section("gr_tired", `<p>${grEsc(this.t("gr_tired_n", { n }))}</p><div class="acl-acts">${this.T.tired ? this.btn("tired:off", "gr_tired_off") : this.btn("tired:on", "gr_tired_on")}</div>`, "gr_tired_rule");
    }
    channelsSection() {
        const rows = Object.keys(GRV.channels).map((k) => {
            const mine = this.delivery.items.filter((i) => i.channel === k && !i.test), n = (st) => String(mine.filter((i) => i.state === st).length);
            return [grEsc(this.t(`gr_ch_${k}`)), grEsc(this.t(GRV.delivery.channels[k] === null ? "gr_chan_own" : this.sampleOn ? "gr_chan_test" : "gr_chan_soon")), n("confirmed"), n("failed")];
        });
        return this.section("gr_channels", this.table(["gr_col_channel", "of_col_state", "bu_run_confirmed", "bu_run_failed"], rows, [2, 3]), "gr_channels_rule");
    }
    deliverySection(c) {
        const s = this.delivery.states(c.id), line = GRV.delivery.states.map((k) => `${this.t(k === "queued" ? "bd_ds_queued" : `bu_run_${k}`)} ${s[k]}`).join(" · ");
        let out = this.section("gr_delivery", `<p>${grEsc(line)}</p>`, "gr_delivery_rule");
        if (c.timing === "best") {
            const m = this.T.compare(c.id);
            out += this.section("gr_compare", this.table(["gr_when", "gr_col_sent", "gr_ev_opened"], [[grEsc(this.t("gr_when_best")), String(m.best.sent), String(m.best.opened)], [grEsc(this.t("gr_when_now")), String(m.now.sent), String(m.now.opened)]], [1, 2])
                + (m.enough ? "" : `<p class="note">${grEsc(this.t("gr_compare_few", { n: GRV.timing.compare_min }))}</p>`), "gr_compare_rule");
        }
        return out;
    }
    audiencePage() {
        const X = this.X, ch = this.f["channel"] || "email";
        const segs = X.segments.map((s) => { const p = X.preview(s.id, ch); return [grEsc(s.name), grEsc(this.t(`gr_kind_${s.kind}`)), String(p.matched), String(p.eligible), grEsc(this.skips(p.skipped))]; });
        const counts = new Map();
        for (const m of X.suppressed.values())
            for (const set of m.values())
                for (const r of set)
                    counts.set(r, (counts.get(r) ?? 0) + 1);
        const sup = this.table(["gr_col_reason", "gr_col_people"], GRV.suppressions.map((r) => [grEsc(this.t(`gr_skip_${r}`)), String(counts.get(r) ?? 0)]), [1]);
        const caps = this.table(["gr_col_channel", "gr_col_cap"], Object.keys(GRV.channels).map((k) => [grEsc(this.t(`gr_ch_${k}`)), grEsc(this.t("gr_cap_is", { n: X.caps.per[k], days: GRV.caps.days }))]));
        const lower = `${this.select("grCapCh", "capch", "gr_col_channel", Object.keys(GRV.channels).map((k) => [k, this.t(`gr_ch_${k}`)]))}${this.field("grCapN", "capn", "gr_col_cap", "gr_hint_cap")}<div class="acl-acts">${this.btn("cap", "gr_lower")}</div>`;
        const chPick = this.select("grCh", "channel", "gr_col_channel", Object.keys(GRV.channels).map((k) => [k, this.t(`gr_ch_${k}`)]));
        return `${this.top("gr_audience")}<p class="note">${grEsc(this.t("gr_people", { n: X.contacts.size }))}</p>${this.section("gr_segments", `<div class="acl-form">${chPick}</div>` + (segs.length ? this.table(["gr_segment", "gr_col_kind", "gr_col_matched", "gr_col_eligible", "gr_col_skipped"], segs, [2, 3]) : this.none()), "gr_segments_rule")}${this.section("gr_suppressions", sup, "gr_suppressions_rule")}${this.section("gr_caps", caps + lower, "gr_caps_rule")}${this.tiredSection()}`;
    }
    /** The test list is typed or pasted as one table (name, email); Save checks every row and keeps the list only when all are good,
     *  since the engine replaces the list as a whole (at most the register's number, never a customer). */
    tl = new DataGrid("tl", [], 0);
    tlWhy = [];
    tlGrid() {
        const cols = [{ key: "name", label: "crl_f_name", kind: "text", hint: "gw_hint_fld_name" }, { key: "email", label: "crl_f_email", kind: "text", format: "email" }, { key: "phone", label: "crl_f_phone", kind: "text", format: "phone" }];
        const g = new DataGrid("tl", cols, 0);
        g.rows = this.tl.rows.length ? this.tl.rows : [{ name: "", email: "", phone: "" }, { name: "", email: "", phone: "" }];
        g.pasted = this.tl.pasted ?? "";
        this.tl = g;
        return g;
    }
    saveTestList() {
        const g = this.tlGrid(), rows = g.filled();
        const why = rows.map((r) => !(r["name"] ?? "").trim() ? "gr_why_name" : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((r["email"] ?? "").trim()) ? "gw_why_bad_email" : (r["phone"] ?? "").trim() && !/^\+?[0-9][0-9 ()-]{5,18}$/.test((r["phone"] ?? "").trim()) ? "gw_why_bad_phone" : null);
        this.tlWhy = why;
        if (!rows.length) {
            this.said({ ok: false, why: "name" }, "");
            return;
        }
        if (why.some((x) => x)) {
            g.rows = rows;
            this.note = { ok: false, text: this.t("crl_rows_to_fix", { n: why.filter((x) => x).length }) };
            return;
        }
        const r = this.X.setSeeds(rows.map((x) => ({ name: (x["name"] ?? "").trim(), email: (x["email"] ?? "").trim(), phone: (x["phone"] ?? "").trim() })), this.who);
        if (this.said(r, "acl_rows_saved", { n: rows.length })) {
            g.reset(2);
            this.tlWhy = [];
        }
    }
    emailPage() {
        const X = this.X;
        const doms = [...X.domains.values()].map((d) => [grEsc(d.name), grEsc(this.t(`gr_dom_${d.state}`)), grEsc(GRV.domains.records.map((r) => `${r.toUpperCase()} ${this.t(d.records[r] ? "gr_found" : "gr_missing")}`).join(" · ")),
            d.state === "verified" ? "" : this.btn(`verify:${d.name}`, "gr_check")]);
        const add = `${this.field("grDom", "domain", "gr_domain", "=mail.yourshop.example")}<div class="acl-acts">${this.btn("domain", "gr_add_domain")}</div>`;
        const seeds = `${X.seeds.length ? `<ul class="rows">${X.seeds.map((s) => `<li class="crl-row"><span>${grEsc(s.name)}</span><span class="note">${grEsc([s.email, s.phone].filter(Boolean).join(" · "))}</span></li>`).join("")}</ul>` : this.none()}
      ${this.tlGrid().html(this.c.t, grEsc, "of:gr:grid", this.tlWhy)}<div class="acl-acts">${this.btn("testlist", "acl_save", "primary")}</div>`; // the whole test list at once, typed or pasted
        const log = X.log.slice(-30).reverse().map((l) => [grEsc(this.when(l.at)), grEsc(l.who === "system" ? this.t("fw_system") : this.name(l.who)), grEsc(this.t(`gr_log_${l.kind}`)), grEsc(X.campaign(l.campaign)?.name ?? ""), grEsc(l.channel ? (l.channel in GRV.channels ? this.t(`gr_ch_${l.channel}`) : l.channel) : ""), grEsc(this.logWhy(l.kind, l.why))]);
        return `${this.top("gr_email")}<!--channels-->${this.section("gr_domains", (doms.length ? this.table(["gr_domain", "of_col_state", "gr_col_records", "of_col_action"], doms) : this.none()) + add, "gr_domains_rule")}${this.section("gr_test_list", seeds, "gr_test_rule")}${this.section("gr_log", log.length ? this.table(["of_col_date", "fw_col_by", "fw_col_what", "gr_col_campaign", "gr_col_channel", "fw_col_why"], log) : this.none(), "gr_log_rule")}`.replace("<!--channels-->", this.channelsSection());
    }
    resultsPage() {
        const X = this.X, c = this.current();
        if (!c)
            return `${this.top("gr_results")}${this.none()}`;
        const pick = this.select("grOpenR", "open", "gr_col_campaign", X.campaigns.map((x) => [x.id, x.name]));
        const rep = X.reports.get(c.id) ?? [];
        const steps = rep.map((s) => [grEsc(this.stepText(c.steps[s.pc])), String(s.reached), String(s.sent), grEsc(s.kind === "split" ? this.t("gr_yes_no", { yes: s.yes, no: s.no }) : s.kind === "experiment" ? Object.entries(s.variants).map(([k, n]) => `${k === "holdout" ? this.t("gr_holdout") : k} ${n}`).join(" · ") : this.skips(s.skipped))]);
        const states = ["active", "waiting", "done", "goal", "exited"].map((s) => `${this.t(`gr_entry_${s}`)} ${X.count(c.id, s)}`).join(" · ");
        const buys = X.purchases(); // only sales whose worth is known
        const money = this.c.money ?? ((m) => String(m));
        const views = GRV.attribution.models.map((m) => {
            const a = X.attribution(m, buys);
            return [grEsc(this.t(`gr_model_${m}`)), grEsc(a.rows.map((r) => `${X.campaign(r.campaign)?.name ?? ""} ${money(r.credit)}`).join(" · ") || "—"), grEsc(money(a.untouched))];
        });
        return `${this.top("gr_results")}<div class="acl-form">${pick}</div><p class="note">${grEsc(states)}</p>${this.guardNote(c)}${this.experimentSection(c)}${this.section("gr_steps", steps.length ? this.table(["gr_col_step", "gr_col_reached", "gr_col_sent", "gr_col_skipped"], steps, [1, 2]) : this.none())}<!--delivery-->${this.section("gr_attribution", this.table(["gr_col_model", "gr_col_credit", "gr_col_untouched"], views), "gr_attribution_rule")}`.replace("<!--delivery-->", this.deliverySection(c));
    }
    crmPage() {
        const X = this.X;
        const rows = X.campaigns.filter((c) => c.state !== "draft").map((c) => [grEsc(c.name), grEsc(this.t(`gr_state_${c.state}`)), String(X.sentBy(c.id)), String(X.logCount("unsubscribed", c.id)), String(X.logCount("lead", c.id))]);
        return `${this.top("crm_marketing")}${this.section("gr_crm_title", rows.length ? this.table(["gr_col_campaign", "of_col_state", "gr_col_sent", "gr_col_unsubs", "gr_col_leads"], rows, [2, 3, 4]) : this.none(), "gr_crm_rule")}`;
    }
    // ---- the sample --------------------------------------------------------------------------------------------------------------
    /** The sample: 200 invented people with their consents, a newsletter sent yesterday, the journey launched and run to its end with
     *  opens, an unsubscribe and purchases, and a subject test waiting for review. */
    loadSample() {
        const X = this.X;
        if (X.campaigns.length) {
            this.sampleOn = true;
            return;
        }
        this.sampleOn = true;
        this.clock = 5 * 1440 + 600; // day 6, mid-morning UTC, after some days of opens
        // The first four are LynkCRM's sample contacts, so LynkCRM's customer view shows their marketing (matched by email).
        const crmSample = ["maya.lindqvist@halden.example", "arjun.mehta@halden.example", "sophie.laurent@halden.example", "kenji.sato@halden.example"];
        const rows = Array.from({ length: 200 }, (_, j) => {
            const i = j + 1, consent = {};
            if (i % 5)
                consent.email = "asked";
            if (i % 10 === 0)
                consent.sms = "asked";
            if (i % 4 === 0)
                consent.push = "asked";
            return { key: `s${i}`, name: `Sample ${i}`, email: crmSample[j] ?? `p${i}@sample.example`, phone: i % 2 ? "" : `+25078${String(i).padStart(7, "0")}`, app: i % 4 === 0, country: i % 2 ? "RW" : "KE", language: ["en", "fr", "sw"][i % 3], consent };
        });
        X.addContacts(rows, "ana");
        for (const [n, c] of [...X.contacts.values()].entries())
            if (n % 2)
                for (let d = 0; d < 5; d++)
                    c.events.push({ kind: "opened", campaign: "", at: d * 1440 + (9 + (n % 9)) * 60 - this.offset(c.country) });
        X.suppress("s199", "do_not_contact", "all", "ana");
        X.suppress("s51", "hard_bounce", "email", "ana");
        X.setCap("email", 2, "ana");
        X.addDomain(GR_DOMAIN, "ana");
        this.added.add(GR_DOMAIN);
        X.verifyDomain(GR_DOMAIN, "ana");
        X.setSeeds([{ name: "Ana (test)", email: "ana.test@sample.example", phone: "+250780009999" }], "ana");
        const everyone = X.addSegment(this.t("gr_seg_everyone"), "dynamic", { rules: [{ field: "language", op: "in", value: ["en", "fr", "sw"] }] }, "ana").id;
        X.addSegment(this.t("gr_seg_country", { code: "RW" }), "dynamic", { rules: [{ field: "country", op: "eq", value: "RW" }] }, "ana");
        const ship = (name, kit, timing = "now") => {
            const id = X.create({ name, segment: everyone, ...GR_KITS[kit], domain: GR_DOMAIN, timing }, "ana").id;
            X.simulate(id, "ana");
            X.test(id, "ana");
            X.submit(id, "ana");
            X.approve(id, "grace");
            X.launch(id, "grace");
            this.deliver();
            return id;
        };
        const news = ship(this.t("gr_kit_newsletter"), "newsletter", "best");
        this.pass(1440);
        for (const s of X.sends.filter((x) => x.campaign === news && !x.test))
            if (Number(s.key.slice(1)) % 4 === 1)
                X.event(s.key, "opened", news);
        const j = ship(this.t("gr_kit_journey"), "journey");
        X.unsubscribe("s3", "email", j);
        this.pass(1440);
        for (const s of X.sends.filter((x) => x.campaign === j && !x.test))
            if (Number(s.key.slice(1)) % 3 === 0)
                X.event(s.key, "opened", j);
        this.pass(1440);
        this.pass(2 * 1440);
        for (let i = 21; i <= 200; i += 21)
            X.event(`s${i}`, "purchased", "", "system", 10_000);
        this.pass(1440);
        const st = X.create({ name: this.t("gr_kit_subject_test"), segment: everyone, ...GR_KITS["subject_test"], domain: GR_DOMAIN }, "ana").id;
        X.simulate(st, "ana");
        X.test(st, "ana");
        X.submit(st, "ana");
        this.pass(8 * 1440);
        const tried = ship(`${this.t("gr_kit_subject_test")} 1`, "subject_test"); // one that ran, so its result can be seen
        const got = new Set(X.sends.filter((s) => s.campaign === tried && !s.test).map((s) => s.key));
        for (const e of X.entries.filter((x) => x.campaign === tried && got.has(x.key)))
            if (Number(e.key.slice(1)) % (e.groups?.[0] === "A" ? 6 : 4) === 0)
                X.event(e.key, "opened", tried);
        this.open = j;
        this.sampleOn = true;
    }
    act(a) {
        if (!a.startsWith("of:gr:"))
            return false;
        const parts = a.split(":"), k = parts[2] ?? "", v = parts.slice(3).join(":"), X = this.X, f = this.f;
        this.note = null;
        if (k === "sample")
            this.loadSample();
        else if (k === "open") {
            this.open = v;
            this.sim = null;
            this.note = { ok: true, text: this.t("fw_ok_opened") };
        }
        else if (k === "create") {
            const kit = GR_KITS[f["kit"] || "journey"], seg = f["segment"] || X.segments[0]?.id || "";
            const r = X.create({ name: f["name"] ?? "", segment: seg, ...kit, domain: X.domains.size ? [...X.domains.keys()][0] : null, timing: f["when"] === "best" ? "best" : "now" }, this.who);
            if (this.said(r, "gr_ok_created")) {
                this.open = r.id;
                f["name"] = "";
                this.sim = null;
            }
        }
        else if (k === "simulate") {
            const r = X.simulate(v, this.who);
            if ("entered" in r) {
                this.open = v;
                this.sim = r;
                this.note = { ok: true, text: this.t("gr_ok_simulated", { n: r.entered }) };
            }
            else
                this.said(r, "");
        }
        else if (k === "test")
            this.said(X.test(v, this.who), "gr_ok_tested");
        else if (k === "submit")
            this.said(X.submit(v, this.who), "fw_ok_submitted");
        else if (k === "approve")
            this.said(X.approve(v, this.who), "fw_ok_approved");
        else if (k === "back")
            this.said(X.sendBack(v, this.who, f["why"] ?? ""), "fw_ok_back");
        else if (k === "launch") {
            const r = X.launch(v, this.who);
            this.said(r, "gr_ok_launched", { n: r.entered ?? 0 });
        }
        else if (k === "pause")
            this.said(X.pause(v, this.who), "fw_ok_paused");
        else if (k === "resume")
            this.said(X.resume(v, this.who), "fw_ok_resumed");
        else if (k === "close")
            this.said(X.close(v, this.who), "gr_ok_closed");
        else if (k === "testlist")
            this.saveTestList();
        else if (k === "grid") {
            const added = this.tlGrid().act(parts.slice(3).join(":"));
            if (added > 0)
                this.note = { ok: true, text: this.t("of_grid_added", { n: added }) };
        }
        else if (k === "cap")
            this.said(X.setCap((f["capch"] || "email"), Number(f["capn"] ?? ""), this.who), "fw_ok_saved");
        else if (k === "domain") {
            if (this.said(X.addDomain((f["domain"] ?? "").trim().toLowerCase(), this.who), "gr_ok_domain"))
                f["domain"] = "";
        }
        else if (k === "when") {
            const c = this.current();
            if (c)
                this.said(X.edit(c.id, { timing: v === "best" ? "best" : "now" }, this.who), "fw_ok_saved");
        }
        else if (k === "tired")
            this.said(this.T.setTired(v === "on", this.who), "fw_ok_saved");
        else if (k === "verify") {
            this.added.add(v);
            this.said(X.verifyDomain(v, this.who), "gr_ok_verified");
        }
        else if (k === "add" || k === "remove" || k === "up") {
            const c = this.current();
            if (!c)
                return true;
            const steps = c.steps.map((s) => ({ ...s })), i = Number(v);
            if (k === "add")
                steps.push({ ...GR_NEW[f["kind"] || "send"] });
            if (k === "remove")
                steps.splice(i, 1);
            if (k === "up" && i > 0)
                [steps[i - 1], steps[i]] = [steps[i], steps[i - 1]];
            this.said(X.edit(c.id, { steps }, this.who), "fw_ok_saved");
        }
        else
            return false;
        this.deliver();
        return true;
    }
    input(key, value) {
        if (!key.startsWith("of:gr:"))
            return false;
        const k = key.slice(6);
        if (k === "who") {
            this.who = value;
            this.note = null;
            return true;
        }
        if (k === "f:open") {
            this.open = value;
            this.sim = null;
            return true;
        }
        if (k.startsWith("grid:")) {
            this.tl.input(k.slice(5), value);
            return false;
        }
        if (k.startsWith("f:")) {
            this.f[k.slice(2)] = value;
            return ["f:kit", "f:kind", "f:segment", "f:channel", "f:capch", "f:when"].includes(k);
        }
        return false;
    }
    draw(page) {
        if (!this.X.campaigns.length && page !== "gr_campaigns" && page !== "gr_audience" && page !== "gr_email")
            return this.empty(page);
        if (!this.X.contacts.size && page === "gr_campaigns")
            return this.empty(page);
        switch (page) {
            case "gr_campaigns": return this.campaignsPage();
            case "gr_journey": return this.journeyPage();
            case "gr_audience": return this.audiencePage();
            case "gr_email": return this.emailPage();
            case "gr_results": return this.resultsPage();
            case "crm_marketing": return this.crmPage();
            default: return "";
        }
    }
}
