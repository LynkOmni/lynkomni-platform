/** LynkHub on screen (build section 11): a business finds an app, sees what it may do and what was looked at, joins with a yes for each
 *  permission, tries it, reviews it and leaves it; a developer writes the app's page and sends it to be checked. Drawn only here, inside
 *  LynkDev's view (ts/src/devview.ts), on ts/src/hublive.ts. Addresses of others are shown as text. Words live in web/office (prefix hb_). */
import { DEVELOPERS } from "./developers.generated.js";
import { devWrites } from "./devrules.js";
import { LiveHub, hbPersonal } from "./hublive.js";
import { noticeHtml } from "./errorbox.js";
const HVR = DEVELOPERS.hub;
const hvEsc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const hvWeb = (...x) => ["https:", "", ...x].join("/");
/** Sample apps of other developers, so there is something to find; their names and texts are samples and never translated. */
const HV_SAMPLES = [
    { who: "studio.sample", name: "Busy Hours", short: "Shows which hours are busy.", long: "It reads the sales of the day and draws them by the hour, so the owner sees when one more person is needed.", kind: "app", group: "sell", scopes: [["pos:sales.read", "It counts the sales of each hour.", true]], cents: 0, stars: [5, 4, 4, 5, 3] },
    { who: "studio.sample", name: "Shelf Helper", short: "Says what to order before it runs out.", long: "It reads the stock and the sales, works out how many days are left, and prepares an order that a person sends.", kind: "agent", group: "sell", scopes: [["pos:sales.read", "It learns how fast things sell.", false], ["stock:stock.read", "It needs to know what is left.", true]], cents: 500, stars: [4, 5] },
    { who: "bridge.sample", name: "Ledger Bridge", short: "Copies invoices to another program.", long: "It reads each new invoice and sends it to the accounting program that the business already uses.", kind: "connection", group: "run_the_office", scopes: [["invoicing:invoices.read", "It copies the invoices.", true], ["crm:contacts.read", "It writes the customer's name on the copy.", false]], cents: 900, stars: [] }
];
export class HbView {
    v;
    L = null;
    open = "";
    ticks = new Set();
    sure = "";
    made = false;
    filled = "";
    constructor(v) {
        this.v = v;
    }
    get hub() { return (this.L ??= new LiveHub(this.v.X)); }
    t(k, x) { return this.v.t(k, x); }
    day(at) { return new Date(at * 1000).toISOString().slice(0, 10); }
    get shop() { return this.v.f["shop"] || this.v.shops[0].id; }
    shopName() { return this.v.shops.find((s) => s.id === this.shop)?.name ?? ""; }
    /** The apps of others are there from the first look; each went through the same check, by practice reviewers. */
    samples() {
        if (this.made)
            return;
        this.made = true;
        const X = this.v.X, h = this.hub;
        for (const s of HV_SAMPLES) {
            const r = X.create(s.who, s.name, s.scopes.map((x) => x[0]));
            if (!r.ok)
                continue;
            const id = r.app.id, hk = X.addHook(id, s.who, "live", hvWeb("apps.example.com", id), X.eventsFor(r.app).slice(0, 1));
            if (!hk.ok)
                continue;
            const p = { name: s.name, short: s.short, long: s.long, notes: "The first version.", kind: s.kind, group: s.group, seen_by: "everyone", privacy: hvWeb("example.com", "privacy"), help: hvWeb("example.com", "help"), permissions: Object.fromEntries(s.scopes.map(([k, why, needed]) => [k, { why, needed }])), price: s.cents ? { cents: s.cents, period: "month" } : null, leave_hook: hk.hook.id };
            h.write(id, s.who, p);
            const w = h.row(id);
            w.sent = X.now();
            for (let i = 0; i < 2 && w.sent !== null; i++)
                h.look(id, true);
            s.stars.forEach((n, i) => h.reviews.push({ app: id, business: `other-${i}`, stars: n, words: "", at: X.now() }));
        }
    }
    /** The developer's own sample app is already checked, and one practice shop has joined it. */
    joinSample(a, who, shop, scopes) {
        const hk = a.hooks.find((x) => x.env === "live");
        if (!hk)
            return;
        const p = { ...this.blank(a), short: "Each day's sales in one picture.", long: "It reads the sales of the day and draws them, so the owner sees at once which hours are busy and which are quiet.", notes: "The first version.", privacy: hvWeb("example.com", "privacy"), help: hvWeb("example.com", "help"), leave_hook: hk.id };
        a.scopes.forEach((s) => { p.permissions[s] = { why: devWrites(s) ? "It makes an invoice when you ask for one." : "It draws this in the picture of the day.", needed: s === scopes[0] }; });
        this.hub.write(a.id, who, p);
        const r = this.hub.row(a.id);
        r.sent = this.v.X.now();
        r.test = { id: "sample", answered: true };
        for (let i = 0; i < 2 && r.sent !== null; i++)
            this.hub.look(a.id, true);
        this.hub.join(shop, a.id, scopes);
    }
    blank(a) { return { name: a.name, short: "", long: "", notes: "", kind: "app", group: "sell", seen_by: "everyone", privacy: "", help: "", permissions: {}, price: null, leave_hook: a.hooks.find((h) => h.env === "live")?.id ?? a.hooks[0]?.id ?? "" }; }
    // ---- the business
    shopPick() { return `<div class="acl-form">${this.v.pick("hbShop", "shop", "of_entity_business", this.v.shops.map((s) => [s.id, s.name]))}</div>`; }
    price(p) { return p ? this.t("hb_month", { x: this.v.c.money(p.cents, "USD") }) : this.t("hb_free"); }
    stars(s) { return s.stars.tenths === null ? this.t("hb_few") : this.t("hb_stars", { x: (s.stars.tenths / 10).toLocaleString(typeof document === "undefined" ? "en" : document.documentElement.lang || "en", { minimumFractionDigits: 1 }), n: s.stars.reviews }); }
    findPage() {
        this.samples();
        const f = this.v.f, l = this.hub.find(this.shop, f["hb_words"] ?? "", f["hb_group"] || "", f["hb_kind"] || ""), one = this.open ? this.hub.show(this.open) : null;
        if (one)
            return `${this.v.top("hub_find", false)}${this.shopPick()}${this.appPage(one)}`;
        const rows = l.map((x) => [`<strong data-names="off">${hvEsc(x.name)}</strong> <span class="of-why" data-names="off">${hvEsc(x.short)}</span>${x.quality ? ` <strong>${hvEsc(this.t("hb_quality"))}</strong>` : ""}`, hvEsc(this.t(`hb_kind_${x.kind}`)), hvEsc(this.t(`hb_risk_${x.risk}`)), hvEsc(this.stars(x)), hvEsc(this.price(x.page.price)), this.v.btn(`hub:show:${x.app}`, "dp_open")]);
        const all = (w, o) => [["", this.t(w)], ...o];
        return `${this.v.top("hub_find", false)}${this.shopPick()}<section class="of-form"><div class="acl-form">${this.v.field("hbWords", "hb_words", "hb_words", this.t("of_grid_eg", { x: "sales" }))}${this.v.pick("hbGroup", "hb_group", "acl_f_category", all("of_filter_all", HVR.groups.map((g) => [g, this.t(`hb_g_${g}`)])))}${this.v.pick("hbKind", "hb_kind", "crl_f_kind", all("of_filter_all", HVR.kinds.map((g) => [g, this.t(`hb_kind_${g}`)])))}</div><div class="acl-acts">${this.v.btn("hub:search", "hb_search", "primary")}</div>
      ${rows.length ? this.v.table(["dp_app", "crl_f_kind", "dp_permissions", "hb_reviews", "of_price", "of_col_action"], rows) : `<p class="note">${hvEsc(this.t("hb_none"))}</p>`}</section>${this.offered()}`;
    }
    offersBox() {
        const l = this.hub.offers.filter((o) => o.business === this.shop && o.state === "open");
        if (!l.length)
            return "";
        return this.v.box("hb_offers", this.v.table(["dp_app", "of_price", "of_col_action"], l.map((o) => [`<strong data-names="off">${hvEsc(this.hub.row(o.app)?.live?.name)}</strong>`, hvEsc(this.price(o.price)), `<div class="acl-acts">${this.v.btn(`hub:take:${o.id}`, "acl_yes", "primary")}${this.v.btn(`hub:refuse:${o.id}`, "acl_no")}</div>`])));
    }
    offered() { return `<p class="note">${hvEsc(this.t("hb_order"))}</p>`; }
    appPage(x) {
        const p = x.page, inside = this.hub.inside(x.app, this.shop), was = this.hub.joined.some((j) => j.app === x.app && j.business === this.shop), text = (s) => `<span data-names="off">${hvEsc(s)}</span>`;
        const asks = Object.entries(p.permissions).sort(([a], [b]) => (a < b ? -1 : 1)).map(([s, a]) => `<li data-label="${hvEsc(s)}"><label class="dp-tick"><input type="checkbox" data-act="of:dp:hub:tick:${hvEsc(s)}"${this.ticks.has(s) ? " checked" : ""}${inside ? ` disabled data-why="shown"` : ""}>${this.v.scope(s)}</label><p class="note">${text(a.why)} <strong>${hvEsc(this.t(a.needed ? "hb_needed" : "hb_choice"))}</strong>${hbPersonal(s) ? ` · ${hvEsc(this.t("hb_risk_middle"))}` : ""}</p></li>`).join("");
        const rev = this.hub.reviews.filter((r) => r.app === x.app && r.words).map((r) => `<li><strong>${hvEsc(r.stars)} / 5</strong> ${text(r.words)}</li>`).join(""), addr = (s) => `<code dir="ltr" data-names="off" class="dp-url">${hvEsc(s)}</code>`;
        return `<section class="of-form"><h2 data-names="off">${hvEsc(x.name)}</h2><p class="hv-p">${text(x.short)}</p><p class="hv-p">${text(x.long)}</p><p class="hv-p"><strong>${hvEsc(this.price(this.hub.priceFor(x.app, this.shop)))}</strong> · ${hvEsc(this.stars(x))} · ${hvEsc(this.t(`hb_risk_${x.risk}`))}</p>${x.quality ? `<p><strong>${hvEsc(this.t("hb_quality"))}</strong> ${hvEsc(this.t("hb_quality_rule"))}</p>` : ""}${p.price ? `<p class="note">${hvEsc(this.t("hb_charge"))}</p>` : ""}<div class="acl-acts">${this.v.btn("hub:list", "dp_all")}</div></section>
      ${this.v.box("dp_permissions", `<ul class="rows dp-list" data-order="alpha">${asks}</ul><div class="acl-acts">${inside ? this.v.btn("hub:mine", "of_page_hub_mine", "primary") : `${this.v.btn("hub:join", "hb_join", "primary")}${this.v.btn("hub:joinall", "hb_join_all")}${was ? "" : `<button type="button" class="secondary" data-act="of:dp:hub:try">${hvEsc(this.t("hb_try", { n: HVR.trial.days }))}</button>`}`}</div>${inside || was ? "" : `<p class="note">${hvEsc(this.t("hb_try_rule"))}</p>`}`)}
      ${this.v.box("hb_looked", `<p class="hv-p">${hvEsc(this.t("hb_checked", { day: this.day(x.looked) }))}</p><ul class="rows" data-order="fixed" data-why="steps">${HVR.people.questions.map((q) => `<li>${hvEsc(this.t(`hb_q_${q}`))}</li>`).join("")}</ul>`)}
      ${this.v.box("hb_f_notes", `<ul class="rows" data-order="fixed" data-why="time_size">${x.news.map((n) => `<li><strong>${hvEsc(this.day(n.at))}</strong> ${text(n.notes)}</li>`).join("")}</ul><p class="hv-p">${hvEsc(this.t("hb_f_privacy"))}: ${addr(p.privacy)}</p><p class="hv-p">${hvEsc(this.t("hb_f_help"))}: ${addr(p.help)}</p>`)}
      ${this.v.box("hb_reviews", `${rev ? `<ul class="rows" data-order="fixed" data-why="time_size">${rev}</ul>` : ""}<div class="acl-form">${this.v.pick("hbStarsIn", "hb_give", "hb_review", ["5", "4", "3", "2", "1"].map((n) => [n, `${n} / 5`]), true)}${this.v.field("hbSay", "hb_say", "hb_your_words", this.t("of_grid_eg", { x: "It saves me an hour a day." }))}</div><div class="acl-acts">${this.v.btn("hub:review", "of_send_open")}</div>`)}
      ${this.v.box("hb_report", `<div class="acl-form">${this.v.pick("hbWhy", "hb_why", "of_credit_reason", HVR.reports.map((r) => [r, this.t(`hb_r_${r}`)]))}</div><div class="acl-acts">${this.v.btn("hub:report", "of_send_open")}</div>`)}`;
    }
    minePage() {
        this.samples();
        const h = this.hub, l = h.joined.filter((j) => j.business === this.shop && j.left === null), name = (id) => hvEsc(h.row(id)?.live?.name ?? "");
        const rows = l.map((j) => [`<strong data-names="off">${name(j.app)}</strong>`, hvEsc(j.ends === null ? this.t("hb_since", { day: this.day(j.at) }) : this.t("hb_trial_ends", { day: this.day(j.ends) })), hvEsc(this.price(j.price)), `<div class="acl-acts">${this.v.btn(`hub:show:${j.app}`, "cm_details")}${this.v.btn(`hub:leave:${j.app}`, "hb_leave")}</div>`]);
        const sure = this.sure ? `<section class="of-form" role="group"><p class="hv-p">${hvEsc(this.t("hb_leave_sure", { name: h.row(this.sure)?.live?.name ?? "" }))}</p><div class="acl-acts">${this.v.btn(`hub:gone:${this.sure}`, "hb_leave", "primary")}${this.v.btn("hub:stay", "dp_cancel")}</div></section>` : "";
        const left = h.gone.filter((g) => g.business === this.shop).map((g) => [`<strong data-names="off">${name(g.app)}</strong>`, hvEsc(g.done !== null ? this.t("hb_lf_deleted", { day: this.day(g.done) }) : g.late ? this.t("hb_lf_late") : this.t("hb_lf_waiting", { day: this.day(h.deleteBy(g)) })), g.done === null ? this.v.btn(`hub:answers:${g.id}`, "dp_answer") : ""]);
        return `${this.v.top("hub_mine", false)}${this.shopPick()}${this.offersBox()}${sure}${rows.length ? this.v.box("of_page_hub_mine", this.v.table(["dp_app", "of_col_state", "of_price", "of_col_action"], rows)) : `<div class="of-empty"><p class="hv-p">${hvEsc(this.t("hb_no_apps"))}</p><div class="acl-acts">${this.v.btn("hub:list", "of_page_hub_find", "primary")}</div></div>`}${left.length ? this.v.box("hb_left", this.v.table(["dp_app", "of_col_state", "of_col_action"], left)) : ""}`;
    }
    // ---- the developer
    fill(a) {
        if (this.filled === a.id)
            return;
        this.filled = a.id;
        const r = this.hub.row(a.id), p = r?.draft ?? r?.live ?? this.blank(a), f = this.v.f;
        for (const k of ["name", "short", "long", "notes", "kind", "group", "seen_by", "privacy", "help", "leave_hook"])
            f[`hs_${k}`] = p[k];
        f["hs_price"] = p.price ? (p.price.cents / 100).toFixed(2).replace(/\.00$/, "") : "";
        for (const s of a.scopes) {
            f[`hs_why_${s}`] = p.permissions[s]?.why ?? "";
            f[`hs_need_${s}`] = p.permissions[s]?.needed === false ? "no" : "yes";
        }
    }
    typed(a) {
        const f = this.v.f, g = (k) => (f[`hs_${k}`] ?? "").trim(), m = /^(\d{1,6})(?:[.,](\d{1,2}))?$/.exec(g("price"));
        return { name: g("name"), short: g("short"), long: g("long"), notes: g("notes"), kind: g("kind"), group: g("group"), seen_by: g("seen_by"), privacy: g("privacy"), help: g("help"), leave_hook: g("leave_hook"), price: g("price") ? { cents: m ? Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0")) : 0, period: "month" } : null,
            permissions: Object.fromEntries(a.scopes.map((s) => [s, { why: (f[`hs_why_${s}`] ?? "").trim(), needed: f[`hs_need_${s}`] !== "no" }])) };
    }
    /** A problem in the reader's words. */
    problem(at, why) {
        const k = at, len = HVR.listing[k], [w = "", more = ""] = why.split(":");
        return w === "length" && len ? this.t("hb_p_length", { a: len[0], b: len[1] }) : w === "never_say" ? this.t("hb_p_never_say", { word: more }) : w === "address" ? this.t("dp_why_url_bad") : w === "why" ? this.t("hb_p_length", { a: HVR.listing.why[0], b: HVR.listing.why[1] }) : w === "price" ? this.t("dp_why_cents") : w === "choose" || w === "not_asked" ? this.t("of_issue_required_empty") : w === "none_needed" ? this.t("dp_why_last_scope") : w === "not_answered" ? this.t("hb_test_leave") : this.t(`hb_p_${w}`, { n: HVR.automatic.good_calls });
    }
    where(at) {
        if (at.startsWith("permissions."))
            return `<code dir="ltr" data-names="off">${hvEsc(at.slice(12))}</code>`;
        const w = { name: "crl_f_name", kind: "crl_f_kind", group: "acl_f_category", privacy: "hb_f_privacy", help: "hb_f_help", permissions: "dp_permissions", price: "of_price", leave_hook: "hb_f_leave", leave: "hb_f_leave", practice: "dp_env_test", seen_by: "hb_f_seen" };
        return hvEsc(this.t(w[at] ?? `hb_f_${at}`));
    }
    showPage(a) {
        this.samples();
        this.fill(a);
        const h = this.hub, r = h.row(a.id), v = this.v, st = r ? `hb_st_${r.state}` : "", n = h.figures(a.id), web = ' dir="ltr" inputmode="url"', bad = r?.draft ? h.problems(a.id) : [];
        const word = { hb_st_draft: "of_state_draft", hb_st_checking: "hb_st_sent", hb_st_removed: "acl_col_eliminated" }, state = r ? `<p><strong>${hvEsc(this.t(word[st] ?? st))}</strong>${r.live ? ` · ${hvEsc(this.t("hb_checked", { day: this.day(r.looked) }))}` : ""}</p>${r.live ? `<p class="hv-p">${hvEsc(this.t("hb_figures", { a: n.inside, b: n.trying, c: n.left }))}</p>` : ""}${r.note ? noticeHtml(this.t.bind(this), { level: "warning", text: r.note, how: this.t("dp_fix") }) : ""}` : "";
        const mend = r?.draft && r.sent === null && bad.length ? v.box("hb_mend", v.table(["of_col_what", "of_col_problem"], bad.map(([at, why]) => [this.where(at), hvEsc(this.problem(at, why))]))) : "";
        const play = r?.sent != null ? v.box("dp_play", `<div class="acl-acts">${v.btn("hub:lookyes", "fw_approve", "primary")}${v.btn("hub:lookno", "fw_send_back")}</div>`) : "";
        const hooks = a.hooks.map((x) => [x.id, x.url]), asks = a.scopes.map((s) => `<fieldset class="dp-ticks"><legend>${v.scope(s)}</legend><div class="acl-form">${v.field(`hbY_${s.replace(/\W/g, "_")}`, `hs_why_${s}`, "hb_f_why", this.t("of_grid_eg", { x: "It counts the sales of each hour." }))}${v.pick(`hbN_${s.replace(/\W/g, "_")}`, `hs_need_${s}`, "of_col_what", [["yes", this.t("hb_needed")], ["no", this.t("hb_choice")]])}</div></fieldset>`).join("");
        return `${v.top("hub_show")}${state ? `<section class="of-form">${state}</section>` : ""}${play}${mend}${v.box("of_page_hub_show", `<div class="acl-form">${v.field("hbName", "hs_name", "crl_f_name", this.t("of_grid_eg", { x: "Till Reports" }))}${v.pick("hbKindIn", "hs_kind", "crl_f_kind", HVR.kinds.map((k) => [k, this.t(`hb_kind_${k}`)]))}${v.pick("hbGroupIn", "hs_group", "acl_f_category", HVR.groups.map((k) => [k, this.t(`hb_g_${k}`)]))}${v.pick("hbSeen", "hs_seen_by", "hb_f_seen", [["everyone", this.t("sd_aud_public")], ["invited", this.t("hb_invited")]])}</div>
      <div class="acl-form">${v.field("hbShort", "hs_short", "hb_f_short", this.t("of_grid_eg", { x: "Shows which hours are busy." }))}</div><div class="acl-form">${v.area("hbLong", "hs_long", "hb_f_long", this.t("of_grid_eg", { x: "It reads the sales of the day and draws them by the hour." }))}</div><div class="acl-form">${v.field("hbNotes", "hs_notes", "hb_f_notes", this.t("of_grid_eg", { x: "Faster on small phones." }))}</div>
      <div class="acl-form">${v.field("hbPriv", "hs_privacy", "hb_f_privacy", hvWeb("example.com", "privacy"), web)}${v.field("hbHelp", "hs_help", "hb_f_help", hvWeb("example.com", "help"), web)}${v.field("hbPrice", "hs_price", "hb_f_price", this.t("of_grid_eg", { x: "5" }), ' inputmode="decimal"')}${hooks.length ? v.pick("hbHook", "hs_leave_hook", "hb_f_leave", hooks) : ""}</div>${hooks.length ? "" : `<p class="note">${hvEsc(this.t("dp_add_hook"))}</p>`}${asks}
      <div class="acl-acts">${v.btn("hub:save", "acl_save", bad.length || !r?.draft ? "primary" : "secondary")}${v.btn("hub:test", "hb_test_leave")}${v.btn("hub:send", "hb_send", r?.draft && !bad.length && r.sent === null ? "primary" : "secondary")}</div><p class="note">${hvEsc(this.t("hb_identity"))}</p>`)}${r?.live ? v.box("hb_offer", `<div class="acl-form">${v.pick("hbOffTo", "hs_offer_to", "of_entity_business", v.shops.map((s) => [s.id, s.name]))}${v.field("hbOffP", "hs_offer", "hb_f_price", this.t("of_grid_eg", { x: "5" }), ' inputmode="decimal"')}</div><div class="acl-acts">${v.btn("hub:offer", "of_send_open")}</div>`) : ""}`;
    }
    // ---- what a person does
    said(r, ok, x) { this.v.note = r.ok ? { ok: true, text: this.t(ok, x) } : { ok: false, text: this.t(r.why === "mend" ? "hb_mend" : r.why === "closed" ? "hb_st_paused" : r.why === "gone" ? "dp_why_gone" : r.why === "owner" ? "dp_why_rights" : r.why === "nothing" ? "of_issue_required_empty" : r.why === "trial_reads" ? "hb_try_rule" : `hb_w_${r.why}`) }; return r.ok; }
    act(k, x, who) {
        const h = this.hub, app = this.v.app, open = this.open, name = h.row(open)?.live?.name ?? "";
        switch (k) {
            case "show": {
                this.open = x;
                const p = h.row(x)?.live, j = h.inside(x, this.shop);
                this.ticks = new Set(j ? [...this.v.X.gives(this.shop, x)] : Object.entries(p?.permissions ?? {}).filter(([, a]) => a.needed).map(([s]) => s));
                return "hub_find";
            }
            case "list":
                this.open = "";
                return "hub_find";
            case "mine":
                this.open = "";
                return "hub_mine";
            case "search": break;
            case "tick":
                if (this.ticks.has(x))
                    this.ticks.delete(x);
                else
                    this.ticks.add(x);
                break;
            case "join":
                this.said(h.join(this.shop, open, [...this.ticks]), "hb_joined", { name });
                break;
            case "joinall":
                this.said(h.joinAll(this.v.shops.map((s) => s.id), open, [...this.ticks]), "hb_joined", { name });
                break;
            case "take":
            case "refuse":
                this.said(h.answer(x, k === "take"), "dp_saved");
                break;
            case "offer":
                if (app) {
                    const m = /^(\d{1,6})(?:[.,](\d{1,2}))?$/.exec((this.v.f["hs_offer"] ?? "").trim()), r = h.offer(app.id, who, this.v.f["hs_offer_to"] ?? "", { cents: m ? Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0")) : 0, period: "month" });
                    if (this.said(r, "hb_offer_sent"))
                        this.v.f["hs_offer"] = "";
                    else
                        this.v.note = { ok: false, text: this.t("dp_why_cents") };
                }
                break;
            case "try": {
                const r = h.join(this.shop, open, [...this.ticks], true);
                this.said(r, "hb_trial_ends", { day: r.ok && r.ends ? this.day(r.ends) : "" });
                break;
            }
            case "review":
                if (this.said(h.review(this.shop, open, Number(this.v.f["hb_give"] ?? 5), this.v.f["hb_say"] ?? ""), "dp_saved"))
                    this.v.f["hb_say"] = "";
                else if (this.v.note.text === this.t("hb_mend"))
                    this.v.note = { ok: false, text: this.t("hb_p_reach_outside") };
                break;
            case "report":
                this.said(h.report(this.shop, open, this.v.f["hb_why"] ?? "other", ""), "hb_reported");
                break;
            case "leave":
                this.sure = x;
                break;
            case "stay":
                this.sure = "";
                break;
            case "gone":
                this.sure = "";
                this.said(h.leave(this.shop, x), "dp_denied");
                break;
            case "answers":
                h.deleted(x);
                this.v.note = { ok: true, text: this.t("hb_lf_deleted", { day: this.day(this.v.X.now()) }) };
                break;
            case "save":
                if (app)
                    this.said(h.write(app.id, who, this.typed(app)), "dp_saved");
                break;
            case "test":
                if (app) {
                    h.write(app.id, who, this.typed(app));
                    this.said(h.testLeave(app.id, who), "dp_fine");
                }
                break;
            case "send":
                if (app) {
                    const r = h.row(app.id);
                    if (r?.sent == null)
                        h.write(app.id, who, this.typed(app));
                    const z = h.send(app.id, who);
                    this.said(z, z.ok && z.listed ? "hb_st_listed" : "hb_sent", { n: HVR.people.answer_days });
                }
                break;
            case "lookyes":
                if (app) {
                    const s = h.look(app.id, true);
                    this.v.note = { ok: true, text: this.t(s === "listed" ? "hb_st_listed" : "hb_second") };
                }
                break;
            case "lookno":
                if (app) {
                    h.look(app.id, false, this.t("hb_p_reach_outside"));
                    this.v.note = { ok: true, text: this.t("hb_st_returned") };
                }
                break;
            default: return null;
        }
        return "";
    }
    redraws(key) { return ["hb_group", "hb_kind", "hb_give", "hb_why"].includes(key) || /^hs_(kind|group|seen_by|leave_hook|offer_to|need_.*)$/.test(key); }
}
