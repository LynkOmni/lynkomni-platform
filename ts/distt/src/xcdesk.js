/** LynkExchange for a business on screen (EXCHANGE UPDATE, master blueprint section 65; catalog/exchange.v1.json): paying abroad at
 *  one full price, the second person's yes, many payments from one list, who may be paid, held rates and standing instructions,
 *  asking to be paid, the month with the partner's list matched, and the owner's own limits. Drawn only here from
 *  ts/src/xclive.ts and xcratelive.ts, which work on their own. LynkOmni never holds the money. Placing and approving ask for the
 *  shared Confirm it's you card: the host sees `pending`, shows the card and calls passed(). Words live in web/exchange (xc_, xd_).
 *  The host binds data-act and data-in (of:xd:...). */
import { EXCHANGE_RULES } from "./exchange.generated.js";
import { SAMPLE_USD_RATES } from "./fxsample.generated.js";
import { LiveExchange } from "./xclive.js";
import { LiveRates } from "./xcratelive.js";
import { xcTyped, xcUnit } from "./exchange.js";
import { GL } from "./gl.generated.js";
import { glCountryDefaults, glDecimals } from "./glcore.js";
import { glAmount } from "./glview.js";
import { xbBoardView, xbRows } from "./xcboard.js";
import { xpHtml } from "./xcpartner.js";
import { DataGrid } from "./datagrid.js";
import { noticeHtml } from "./errorbox.js";
export const XD_PAGES = ["xd_pay", "xd_approve", "xd_lists", "xd_people", "xd_later", "xd_asks", "xd_month", "xd_shop", "xd_rules"];
const xdEsc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** The currency the sample table counts in (its rate is 1). */
const XD_BASE = Object.entries(SAMPLE_USD_RATES).find(([, r]) => r === "1")[0];
const XD_DAY = 86_400, XD_PURPOSES = EXCHANGE_RULES.templates;
/** The papers the sample partners ask for each purpose. A real partner says its own. */
const XD_NEEDS = { supplier_invoice: ["invoice"], salaries: ["contract"], school_fees: ["letter"] };
const XD_SEATS = [{ id: "grace", role: "owner", name: "Grace" }, { id: "ana", role: "manager", name: "Ana" }, { id: "kofi", role: "accountant", name: "Kofi" }, { id: "johnny", role: "staff", name: "Johnny" }];
/** What the engine answers, in words, and where it is put right. */
const XD_WHY = {
    not_allowed: "xd_why_role", no_connection: "fd_go_online", amount: "xc_bad_amount", not_whole: "xc_bad_amount", no_price: "xc_none", no_way: "xc_none", coming_soon: "coming_soon", too_little: "xc_little", too_much: "xc_much", price_over: "xc_over", check_first: "xd_why_check",
    higher_plan: "xd_why_plan", shares: "xd_share_how", payee_other: "xd_why_other", papers: "xd_why_papers", hold_over: "xd_why_hold", no_payee: "xd_why_who", payee_waits: "xd_people_how", not_trusted: "xd_why_trust", limit_unknown: "xc_none", over_your_limit: "xc_over_limit", over_your_day: "xc_over_limit",
    paused: "xd_why_paused", needs_second: "xd_why_second", reason: "xd_why_reason", days: "xd_why_days", when: "xd_why_when", not_offered: "xd_why_hold_no", details: "xd_why_details", already: "xd_why_already", wrong_lines: "xd_list_how", empty: "xd_why_empty", too_late: "xd_why_late",
};
const XD_LOG = {
    person_let_in: "xd_l_in", person_out: "xd_take_out", rule_set: "xd_l_changed", payee_added: "xd_l_added", payee_changed: "xd_l_changed", payee_stopped: "xd_l_removed", prepared: "xd_l_prepared", approved: "xd_l_approved", approval_refused: "xd_l_refused", placed: "xd_l_placed", cancelled: "xd_s_cancelled",
    paid: "xc_b_paid", checking: "xc_checking", settled: "xc_arrived", failed: "xd_s_failed", refund_due: "xc_refund", refunded: "xc_refunded", paused: "xc_pause", instruction_asked: "xd_instr", instruction_live: "xd_l_live", instruction_ended: "xd_l_ended", held_rate: "xd_hold", hold_ended: "xd_why_hold", desk_asked: "xd_desk", ask_made: "of_page_xd_asks", ask_ended: "xd_l_ended",
    proof_made: "xc_proof", statement_checked: "xd_match", refused: "xd_l_refused",
};
export class XdView {
    c;
    who = "ana";
    note = null;
    sampleOn = false;
    f = {};
    /** What waits for the shared Confirm it's you card; the host draws the card and calls passed() or gives it up. */
    pending = null;
    E = null;
    home = "";
    shift = 0;
    began = Date.now();
    quote = "";
    ways = [];
    why = false;
    about = false;
    link = null;
    askCodes = {};
    open = "";
    less = null;
    grids = {};
    probs = {};
    matched = null;
    proofSaid = null;
    jump = null;
    constructor(c) {
        this.c = c;
    }
    takeJump() { const j = this.jump; this.jump = null; return j; }
    reset() { this.note = null; this.less = null; }
    t = (k, v) => this.c.t(k, v);
    now = () => Math.floor(Date.parse(`${this.c.today}T09:00:00Z`) / 1000) + Math.floor((Date.now() - this.began) / 1000) + this.shift;
    // ---- the engine, empty until a partner is signed or the sample is loaded ---------------------------------------------------------
    get X() { if (!this.E) {
        this.home = this.c.currency();
        this.E = this.fresh([]);
    } this.E.online = this.c.online?.() ?? true; return this.E; }
    fresh(partners, plan = "Pro") { const E = new LiveExchange(XD_SEATS.map((p) => ({ ...p })), "sample", this.now, plan, this.home, new LiveRates(this.now), partners); for (const p of XD_SEATS)
        if (p.role !== "owner")
            E.letIn(p.id, "grace"); return E; }
    mid(a, b) { const p = (k) => { const [i = "0", d = ""] = SAMPLE_USD_RATES[k].split("."); return [BigInt(i + d), 10n ** BigInt(d.length)]; }, x = p(a), y = p(b); let n = y[0] * x[1] * 10n ** BigInt(this.dec(b)), d = x[0] * y[1] * 10n ** BigInt(this.dec(a)), g = n, h = d; while (h)
        [g, h] = [h, g % h]; n /= g; d /= g; return [Number(n), Number(d)]; }
    dec = (cur) => glDecimals(cur) ?? 2;
    usd(n) { const m = this.mid(XD_BASE, this.home); return Math.max(1, Math.round((n * 100 * m[0]) / m[1])); }
    market() { const E = this.E; for (const c of Object.keys(SAMPLE_USD_RATES))
        if (c !== this.home)
            E.rates.put({ pair: `${this.home}-${c}`, rate: this.mid(this.home, c), t: this.now(), source: "Sample" }); }
    partner(id, name, bps, fees) {
        return { id, signed: true, page: { name, licence: `S-${id}`, regulator: this.t("xc_sample"), until: this.now() + 900 * XD_DAY, protects: "" }, quote: (a, b) => { const m = this.mid(a, b); return { rate: [m[0] * (10_000 - bps), m[1] * 10_000], mid: m, seconds: 120 }; },
            ways: () => [{ way: "bank", fee: this.usd(fees[0]), arrives_s: XD_DAY, promised: false }, { way: "mobile_money", fee: this.usd(fees[1]), arrives_s: 600, promised: true }], needs: (_c, purpose) => ({ least: this.usd(1), most: this.usd(50_000), papers: [...(XD_NEEDS[purpose] ?? [])] }),
            hold: (a, b, days) => { if (days > 90)
                return null; const m = this.mid(a, b); return { rate: [m[0] * (10_000 - bps - days), m[1] * 10_000], fee_bps: 20 + Math.ceil(days / 3) }; } };
    }
    countries() { return Object.keys(GL.country_money).flatMap((cc) => { const d = glCountryDefaults(cc); return d && d.currency !== this.home && SAMPLE_USD_RATES[d.currency] ? [[cc, `${this.land(cc)} · ${d.currency}`]] : []; }).sort((a, b) => a[1].localeCompare(b[1], this.lang())); }
    /** A currency's own country: its code starts the currency's code. */
    sampleLand = (cur) => cur.slice(0, 2);
    sample() {
        this.home = SAMPLE_USD_RATES[this.c.currency()] ? this.c.currency() : XD_BASE;
        this.shift = -9 * XD_DAY;
        this.began = Date.now();
        this.E = this.fresh([this.partner("204", "Baobab Transfers", 40, [4, 1.5]), this.partner("317", "Harbour Exchange", 25, [7, 5])]);
        const E = this.E;
        this.sampleOn = true;
        this.grids = {};
        this.probs = {};
        this.quote = "";
        this.link = null;
        this.matched = null;
        this.f = {};
        this.market();
        const others = Object.keys(SAMPLE_USD_RATES).filter((c) => c !== this.home && glCountryDefaults(c.slice(0, 2))?.currency === c), [a, b, d] = [others[0], others[1] ?? others[0], others[2] ?? others[0]];
        const add = (name, cur, own = false) => E.addPayee({ name, own, country: this.sampleLand(cur), currency: cur, details: `${name} ${cur}` }, "kofi").id, s1 = add("Blue Coast Textiles", a), s2 = add("Lakeside Parts", b), w1 = add("Amina Yusuf", d), w2 = add("Daniel Otieno", d);
        this.shift = -4 * XD_DAY;
        this.market();
        E.setRules({ approve_over: this.usd(1_000), each: this.usd(20_000), day: this.usd(40_000) }, "grace");
        const q1 = E.price({ from: this.home, to: a, amount: this.usd(640), country: E.payee(s1).country, purpose: "rent" }, "kofi"), o1 = E.place(q1.id, { payee: s1, checked: this.now() }, "kofi").id;
        E.paid(o1, "P-1");
        E.settled(o1, E.orders.find((o) => o.id === o1).to_amount, "R-1");
        this.shift = -XD_DAY;
        this.market();
        const q2 = E.price({ from: this.home, to: b, amount: this.usd(4_200), country: E.payee(s2).country, purpose: "supplier_invoice" }, "kofi");
        E.place(q2.id, { payee: s2, papers: ["invoice"], checked: this.now() }, "kofi");
        this.shift = 0;
        this.market();
        void w1;
        void w2;
        E.rates.sellers.push({ id: "own", name: "Old Market Change", country: "", home: this.home, licence: "S-own", regulator: this.t("xc_sample"), until: this.now() + 90 * XD_DAY, counter: true, sells: {} });
        E.rates.setPrices("own", this.home, others.slice(0, 5).map((cur) => { const m = this.mid(cur, this.home), one = (m[0] * 10 ** this.dec(cur)) / (m[1] * 10 ** this.dec(this.home)), per = one >= 1 ? 1 : one >= 0.01 ? 100 : 1000; return { cur, per, buy: Math.floor(one * per * 9_900), sell: Math.ceil(one * per * 10_100) }; }), 0, "ana", this.dec);
    }
    /** The shared card was passed: what waited goes on. */
    passed() { const go = this.pending; this.pending = null; go?.(); }
    /** One step of the sample for reviewing and for the checks of every screen (ts/src/officepages.ts XD_STATES). */
    show(step) {
        const X = this.X, f = this.f, P = X.payees, amount = (n) => String(Math.floor(this.usd(n) / 10 ** this.dec(this.home))), pay = (n, i, purpose) => { f["payee"] = P[i].id; f["purpose"] = purpose; f["amount"] = amount(n); f["side"] = "have"; this.price(); };
        this.who = "ana";
        this.about = step === "partner";
        if (["price", "partner", "card", "arrived"].includes(step))
            pay(300, 0, "rent");
        if (step === "price")
            this.why = true;
        if (step === "papers")
            pay(400, 1, "supplier_invoice");
        if (step === "card")
            this.act("of:xd:place");
        if (step === "arrived") {
            this.act("of:xd:place");
            this.passed();
            this.site("paid");
            this.site("arrive");
            this.act(`of:xd:proof:${X.orders.at(-1).id}`);
        }
        if (step === "share") {
            const g = this.shareGrid();
            g.rows = [{ payee: P[2].id, part: "60" }, { payee: P[3].id, part: "40" }];
            pay(500, 2, "");
        }
        if (step === "refuse")
            this.act(`of:xd:no:${X.orders.at(-1).id}`);
        if (step === "less")
            this.less = { id: X.orders.at(-1).id, text: this.t("xd_less", { amount: glAmount(4_200, P[1].currency) }) };
        if (step === "list" || step === "list_wrong") {
            const n = String(10 ** 3), g = this.listGrid();
            f["papers"] = "1";
            f["listname"] = this.t("xd_p_salaries");
            g.rows = [{ payee: P[2].id, want: n, purpose: "salaries" }, { payee: P[3].id, want: step === "list" ? n : "0", purpose: "salaries" }];
            this.saveList();
        }
        if (step === "people") {
            X.addPayee({ name: "Omar Diallo", country: P[0].country, currency: P[0].currency, details: "omar 1" }, "kofi");
            X.trust(P[0].id, true, "grace");
        }
        if (step === "held") {
            Object.assign(f, { holdto: P[1].currency, holdamount: amount(3_000), holddays: "60" });
            this.act("of:xd:hold");
            Object.assign(f, { ipayee: P[0].id, kind: "month", each: amount(150), cap: amount(900), start: this.dayText(5), end: this.dayText(200), second: "grace" });
            this.instruct();
            this.act(`of:xd:live:${X.instructions[0]?.id ?? ""}`);
        }
        if (step === "desk") {
            Object.assign(f, { dpayee: P[1].id, damount: amount(18_000) });
            this.act("of:xd:desk");
        }
        if (step === "ask") {
            Object.assign(f, { askamount: amount(900), asknote: this.t("xd_eg_template"), askdays: "14" });
            this.act("of:xd:ask");
        }
        if (step === "match") {
            const o = X.orders[0], d = this.dec(this.home), k = (n, c) => (n / 10 ** c).toFixed(c);
            this.matchGrid().rows = [{ ref: o.ref, amount: k(o.amount, d), arrived: k(o.arrived, this.dec(o.to)) }, { ref: "R-77", amount: "125", arrived: "430" }];
            f["partner"] = o.partner;
            this.act("of:xd:match");
            f["proof"] = X.proof(o.id, "ana").code;
            this.act("of:xd:checkproof");
        }
        if (step === "shop_far") {
            this.shopPage();
            this.shopGrid().rows[0]["sell"] = String(10 ** 6);
            this.act("of:xd:prices");
        }
        if (step === "shop_old")
            this.shift += 7_200;
        if (step === "shop_ended")
            this.shop().until = this.now();
        if (step === "rules" || step === "paused")
            this.who = "grace";
        if (step === "paused")
            this.act("of:xd:pause:3");
    }
    // ---- parts ----------------------------------------------------------------------------------------------------------------------
    lang() { return this.c.lang?.() ?? (globalThis.document?.getElementById("screen")?.lang || "en"); }
    land(cc) { try {
        return new Intl.DisplayNames([this.lang()], { type: "region" }).of(cc) ?? cc;
    }
    catch {
        return cc;
    } }
    when(s, time = true) { try {
        return new Intl.DateTimeFormat(this.lang(), { day: "numeric", month: "short", year: "numeric", ...(time ? { hour: "2-digit", minute: "2-digit" } : {}), timeZone: "UTC" }).format(s * 1000);
    }
    catch {
        return new Date(s * 1000).toISOString().slice(0, 16).replace("T", " ");
    } }
    money = (n, cur) => `<bdi class="of-nowrap">${xdEsc(glAmount(n, cur))}</bdi>`;
    name = (id) => XD_SEATS.find((s) => s.id === id)?.name ?? id;
    btn(act, word, cls = "secondary", v) { return `<button type="button" class="${cls}" data-act="of:xd:${xdEsc(act)}">${xdEsc(this.t(word, v))}</button>`; }
    acts = (...b) => { const s = b.filter(Boolean).join(""); return s ? `<div class="acl-acts">${s}</div>` : ""; };
    field(id, key, label, eg, mode = "text", v) { return `<label class="of-field" for="${id}"><span>${xdEsc(this.t(label, v))}</span><input id="${id}" data-in="of:xd:f:${key}" inputmode="${mode}" autocomplete="off" value="${xdEsc(this.f[key] ?? "")}" placeholder="${xdEsc(this.t("of_grid_eg", { x: eg }))}"></label>`; }
    select(id, key, label, opts) { const v = opts.some(([a]) => a === this.f[key]) ? this.f[key] : opts[0]?.[0] ?? ""; this.f[key] = v; return `<label class="of-field" for="${id}"><span>${xdEsc(this.t(label))}</span><select id="${id}" data-in="of:xd:f:${key}">${opts.map(([a, b]) => `<option value="${xdEsc(a)}"${a === v ? " selected" : ""}>${xdEsc(b)}</option>`).join("")}</select></label>`; }
    table(head, rows, num = []) { if (!rows.length)
        return `<p class="note">${xdEsc(this.t("xd_none"))}</p>`; const h = head.map((x) => this.t(x)); return `<div class="dg-wrap${h.length >= 3 ? " acl-wrap acl-wide" : ""}"><table class="of-table${h.length >= 3 ? " of-stack" : ""}"><thead><tr>${h.map((x, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${xdEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${xdEsc(h[i] ?? "")}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`; }
    section(title, body, rule) { return `<section class="of-form"><h2>${xdEsc(this.t(title))}</h2>${rule ? `<p class="note">${xdEsc(this.t(rule))}</p>` : ""}${body}</section>`; }
    said(r, ok) { const how = { too_little: "xc_bad_amount", over_your_limit: "xd_limit_how", over_your_day: "xd_limit_how", no_price: "xc_none_how", no_way: "xc_none_how", price_over: "xc_new", higher_plan: "fd_owner_plan" }; this.note = r.ok ? { ok: true, text: this.t(ok) } : { ok: false, text: this.t(XD_WHY[r.why ?? ""] ?? "acl_why_state"), ...(how[r.why ?? ""] ? { how: this.t(how[r.why]) } : {}) }; return r.ok; }
    top(page) {
        const n = this.note ? noticeHtml(this.t, this.note.ok ? { level: "success", text: this.note.text } : { level: "error", text: this.note.text, how: this.note.how ?? this.t("fd_check_retry") }) : "", X = this.X;
        return `<h1>${xdEsc(this.t(`of_page_${page}`))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${xdEsc(this.t("of_sample_note"))} ${xdEsc(this.t("xc_practice"))}</span></p>` : ""}<label class="of-field acl-who" for="xdWho"><span>${xdEsc(this.t("acl_working_as"))}</span><select id="xdWho" data-in="of:xd:who">${XD_SEATS.map((p) => `<option value="${p.id}"${p.id === this.who ? " selected" : ""}>${xdEsc(`${p.name} · ${this.t(`of_role_${p.role}`)}`)}</option>`).join("")}</select></label>${n}${X.now() < X.paused ? noticeHtml(this.t, { level: "warning", text: this.t("xc_paused", { time: this.when(X.paused) }) }) : ""}`;
    }
    payees(cur) { return this.X.payees.filter((p) => !p.stopped && (!cur || p.currency === cur)).map((p) => [p.id, `${p.name} · ${p.currency}`]); }
    currencies() { return Object.keys(SAMPLE_USD_RATES).filter((c) => c !== this.home).sort().map((c) => [c, c]); }
    purposes() { return [["", this.t("xd_p_other")], ...XD_PURPOSES.map((p) => [p, this.t(`xd_p_${p}`)])]; }
    grid(id, cols, start = 2) { const g = new DataGrid(id, cols, start), old = this.grids[id]; if (old)
        g.rows = old.rows; this.grids[id] = g; return g; }
    gridHtml(g) { return g.html(this.t, xdEsc, "of:xd:grid", this.probs[g.id] ?? []); }
    paperTick() { return `<label class="of-check"><input type="checkbox" data-in="of:xd:papers"${this.f["papers"] ? " checked" : ""}><span>${xdEsc(this.t("xd_papers"))}</span></label>`; }
    stateWord(o) { const w = o.state === "waiting" ? "xd_s_waiting" : o.state === "settled" ? "xc_arrived" : o.state === "checking" ? "xc_checking" : o.state === "refund_due" ? "xc_refund" : o.state === "refunded" ? "xc_refunded" : o.state === "failed" ? "xd_s_failed" : o.state === "cancelled" ? "xd_s_cancelled" : "xc_on_way"; return `${xdEsc(this.t(w))}${o.check.length ? ` <span class="of-why">${xdEsc(this.t("xd_check"))}</span>` : ""}${o.fee_back ? ` <span class="of-why">${this.t("xc_fee_back", { amount: glAmount(o.fee, o.from) })}</span>` : ""}`; }
    to = (o) => (o.shares.length ? o.shares.map((s) => this.X.payee(s.payee)?.name ?? "").join(", ") : this.X.payee(o.payee)?.name ?? "");
    // ---- paying -----------------------------------------------------------------------------------------------------------------------
    payPage() {
        const X = this.X, t = this.t, q = X.quotes.find((k) => k.id === this.quote), p = X.payee(this.f["payee"] ?? ""), live = !!q && X.now() < q.until, need = p ? X.before(p.country, this.f["purpose"] ?? "", []) : null, papers = need?.missing ?? [];
        const holds = X.holds.filter((h) => !h.ended && h.left > 0 && p && h.to === p.currency), form = `<div class="acl-form">${this.select("xdPayee", "payee", "xc_who", this.payees())}${this.select("xdSide", "side", "xd_side", [["have", t("xc_have")], ["want", t("xc_want")]])}${this.field("xdAmount", "amount", "xc_amount", "250", "decimal")}${this.select("xdPurpose", "purpose", "xd_for", this.purposes())}${holds.length ? this.select("xdRate", "rate", "xd_rate", [["", t("xd_today")], ...holds.map((h) => [h.id, `${t("xd_held")} · ${glAmount(h.left, h.from)}`])]) : ""}</div>
      ${papers.length ? this.paperTick() : ""}
      <details class="dg-paste"${this.grids["xdshare"]?.filled().length ? " open" : ""}><summary>${xdEsc(t("xd_share"))}</summary><p class="note">${xdEsc(t("xd_share_how"))}</p>${this.gridHtml(this.shareGrid())}</details>${this.acts(this.btn("price", q ? "xc_new" : "xc_see", live ? "secondary" : "primary"))}`;
        return `${this.top("xd_pay")}${this.section("xd_new", form)}${q ? this.priceCard(q, live, papers) : ""}${this.templatesHtml()}${this.orders()}${this.sampleOn ? this.section("xc_play", this.acts(this.btn("site:paid", "xc_b_paid"), this.btn("site:arrive", "xc_arrived"), this.btn("site:not", "xc_b_not"), this.btn("site:back", "xc_refunded"), this.btn("site:day", "xc_b_day"))) : ""}`;
    }
    shareGrid() { return this.grid("xdshare", [{ key: "payee", label: "xc_who", kind: "choice", options: [["", "—"], ...this.payees()] }, { key: "part", label: "xd_percent", kind: "amount", eg: "50" }], 2); }
    priceCard(q, live, papers) {
        const X = this.X, t = this.t, w = X.whyThis(q), P = X.partners.find((p) => p.id === q.partner), rows = [["xc_w_mid", w.at_mid, false], ["xc_w_part", -w.part, false], ["xc_w_way", -w.way, false], ["xc_w_partner", -w.partner, false], ["xc_sum", w.arrives, true]], missing = papers.length > 0 && !this.f["papers"], needs = P.needs(q.country, q.purpose);
        return `<section class="of-form" id="xdPrice"><h2>${xdEsc(t("xc_arrives", { amount: glAmount(q.to_amount, q.to) }))}</h2><p>${xdEsc(t("xc_have"))}: <strong>${this.money(q.amount, q.from)}</strong> · <bdi dir="ltr">1 ${xdEsc(q.from)} = ${xcUnit(q.rate, this.dec(q.from), this.dec(q.to))} ${xdEsc(q.to)}</bdi></p><p class="note">${xdEsc(live ? t("xd_until", { time: this.time(q.until) }) : t("xc_over"))}</p>
      ${this.ways.length > 1 ? this.table(["xd_way", "xd_arrives", "xd_when", "of_col_action"], this.ways.map((k) => [xdEsc(t(k.way === "bank" ? "method_bank_transfer" : k.way === "mobile_money" ? "method_mobile_money" : "xc_counter")), this.money(k.to_amount, k.to), xdEsc(k.arrives_s < 5_400 ? t("xc_in_min", { n: Math.round(k.arrives_s / 60) }) : t("xc_in_h", { n: Math.round(k.arrives_s / 3_600) })), k.way === q.way ? `<strong>${xdEsc(t("xd_chosen"))}</strong>` : this.btn(`way:${k.way}`, "xd_choose")]), [1]) : ""}
      <button type="button" class="link" aria-expanded="${this.why}" data-act="of:xd:why">${xdEsc(t("xc_why"))}</button>${this.why ? this.table(["xc_why", "xc_amount"], rows.filter(([, n, s]) => s || n !== 0).map(([k, n, s]) => [s ? `<strong>${xdEsc(t(k))}</strong>` : xdEsc(t(k)), s ? `<strong>${this.money(n, q.to)}</strong>` : this.money(n, q.to)]), [1]) : ""}
      <p class="note">${xdEsc(t("xc_w_full"))} ${xdEsc(t("xc_partner", { name: P.page.name }))}. ${this.about ? "" : `${xdEsc(t("xc_licence", { n: P.page.licence }))}. ${xdEsc(t("xc_kept"))}`}</p><button type="button" class="link" aria-expanded="${this.about}" data-act="of:xd:about">${xdEsc(t("xp_about"))}</button>${this.about ? xpHtml(P.page, needs && { least: needs.least, most: needs.most, cur: q.from }, { t, esc: xdEsc, date: (s) => this.when(s, false), money: glAmount }) : ""}${missing ? noticeHtml(t, { level: "warning", text: t("xd_why_papers") }) : ""}${this.acts(live && !missing ? `<button type="button" class="primary" data-act="of:xd:place">${xdEsc(t("xc_send_now", { amount: glAmount(q.amount, q.from) }))}</button>` : "")}</section>`;
    }
    time(s) { try {
        return new Intl.DateTimeFormat(this.lang(), { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "UTC" }).format(s * 1000);
    }
    catch {
        return new Date(s * 1000).toISOString().slice(11, 19);
    } }
    orders() {
        const X = this.X, L = [...X.orders].filter((o) => !o.batch).reverse().slice(0, 12), late = X.late();
        return this.section("xd_payments", this.table(["xd_to", "xc_have", "xd_arrives", "of_col_state", "of_col_action"], L.map((o) => [`<strong>${xdEsc(this.to(o))}</strong><span class="of-sub">${xdEsc(this.when(o.t))} · ${xdEsc(this.name(o.by))}</span>`, this.money(o.amount, o.from), this.money(o.arrived ?? o.to_amount, o.to), `${this.stateWord(o)}${late.includes(o.id) ? ` <span class="of-why">${xdEsc(this.t("xc_late"))}</span>` : ""}`,
            this.acts(o.state === "placed" ? this.btn(`stop:${o.id}`, "ch_stop") : "", ["placed", "paid", "checking", "settled"].includes(o.state) ? this.btn(`link:${o.id}`, "xc_link") : "", o.state === "settled" ? this.btn(`proof:${o.id}`, "xc_proof") : "") + (this.link && this.link.id === o.id ? this.linkHtml() : "")]), [1, 2]));
    }
    linkHtml() { const k = this.link; return `<p class="note">${xdEsc(this.t(k.kind === "xc_proof" ? "xc_proof_how" : k.kind === "xc_link" ? "xc_link" : "xd_ask_how"))}</p><p class="xd-code" dir="ltr"><bdi>${xdEsc(k.text)}</bdi></p>`; }
    templatesHtml() { const X = this.X; return X.has("templates") ? this.section("xd_templates", `${this.table(["xd_name", "xd_to", "xd_for", "of_col_action"], X.templates.map((m) => [xdEsc(m.name), xdEsc(X.payee(m.payee)?.name ?? ""), xdEsc(this.t(`xd_p_${m.purpose}`)), this.btn(`tpl:${m.id}`, "xd_choose")]))}<div class="acl-form">${this.field("xdTplName", "tplname", "xd_name", this.t("xd_eg_template"))}</div>${this.acts(this.btn("savetpl", "acl_save"))}`) : ""; }
    // ---- the second person ------------------------------------------------------------------------------------------------------------
    approvePage() {
        const X = this.X, t = this.t, one = X.orders.filter((o) => o.state === "waiting" && !o.batch), lists = X.batches.filter((b) => X.orders.some((o) => o.batch === b.id && o.state === "waiting")), act = (id, by) => (by === this.who ? `<span class="of-why">${xdEsc(t("xd_why_second"))}</span>` : this.acts(this.btn(`ok:${id}`, "of_do_approve", "primary"), this.btn(`no:${id}`, "acl_reject")));
        const less = this.less ? noticeHtml(t, { level: "warning", text: this.less.text }) + this.acts(this.btn(`yes:${this.less.id}`, "of_do_approve", "primary"), this.btn("noless", "cancel")) : "", refuse = this.open ? `<section class="of-form"><h2>${xdEsc(t("acl_reject"))}</h2><div class="acl-form">${this.field("xdReason", "reason", "xd_reason", t("xd_eg_reason"))}</div>${this.acts(this.btn("dono", "acl_reject", "primary"), this.btn("nono", "cancel"))}</section>` : "";
        return `${this.top("xd_approve")}${less}${refuse}${this.section("xd_waiting", this.table(["xd_to", "xd_for", "xc_have", "xd_arrives", "xd_prepared", "of_col_action"], one.map((o) => [`<strong>${xdEsc(this.to(o))}</strong>${o.check.length ? `<span class="of-why">${xdEsc(t("xd_check"))}</span>` : ""}`, xdEsc(t(`xd_p_${o.purpose || "other"}`)), this.money(o.amount, o.from), this.money(o.to_amount, o.to), `${xdEsc(this.name(o.by))}<span class="of-sub">${xdEsc(this.when(o.t))}</span>`, act(o.id, o.by)]), [2, 3]), "xd_fresh")}
      ${this.section("of_page_xd_lists", this.table(["xd_name", "xd_payments", "xc_have", "xd_prepared", "of_col_action"], lists.map((b) => { const L = X.orders.filter((o) => o.batch === b.id); return [`<strong>${xdEsc(b.name)}</strong>`, String(L.length), this.money(L.reduce((n, o) => n + o.amount, 0), b.from), xdEsc(this.name(b.by)), act(b.id, b.by)]; }), [1, 2]))}`;
    }
    // ---- many payments ----------------------------------------------------------------------------------------------------------------
    listGrid() { return this.grid("xdlist", [{ key: "payee", label: "xc_who", kind: "choice", options: this.payees() }, { key: "want", label: "xc_want", kind: "amount", eg: "1500" }, { key: "purpose", label: "xd_for", kind: "choice", options: this.purposes() }], 2); }
    listsPage() {
        const X = this.X, cap = X.limit("batch_payees"), rows = X.batches.map((b) => { const L = X.orders.filter((o) => o.batch === b.id), n = (s) => L.filter((o) => s.includes(o.state)).length; return [`<strong>${xdEsc(b.name)}</strong>`, String(L.length), this.money(L.reduce((k, o) => k + o.amount, 0), b.from), `${xdEsc(this.t("xc_arrived"))}: ${n(["settled"])} · ${xdEsc(this.t("xc_on_way"))}: ${n(["placed", "paid", "checking"])} · ${xdEsc(this.t("xd_s_waiting"))}: ${n(["waiting"])}`]; });
        return `${this.top("xd_lists")}${this.section("xd_new_list", `<div class="acl-form">${this.field("xdListName", "listname", "xd_name", this.t("xd_p_salaries"))}</div>${this.gridHtml(this.listGrid())}${this.paperTick()}${this.acts(this.btn("list", "xd_prepare", "primary"))}${cap === null ? "" : `<p class="note">${xdEsc(this.t("xd_list_cap", { n: cap }))}</p>`}`, "xd_list_how")}${this.section("of_page_xd_lists", this.table(["xd_name", "xd_payments", "xc_have", "of_col_state"], rows, [1, 2]))}`;
    }
    // ---- who may be paid --------------------------------------------------------------------------------------------------------------
    peopleGrid() { return this.grid("xdpeople", [{ key: "name", label: "xd_name", kind: "text", eg: "Blue Coast Textiles" }, { key: "country", label: "xd_country", kind: "choice", options: [["", "—"], ...this.countries()] }, { key: "details", label: "xc_account", kind: "text", eg: "0123 4567 8901" }], 1); }
    peoplePage() {
        const X = this.X, t = this.t, rows = X.payees.filter((p) => !p.stopped).map((p) => { const w = X.now() < p.ready; return [`<strong>${xdEsc(p.name)}</strong>${p.own ? `<span class="of-sub">${xdEsc(t("xc_own"))}</span>` : ""}`, `${xdEsc(this.land(p.country))} · ${xdEsc(p.currency)}`, w ? xdEsc(t("xd_from", { time: this.when(p.ready) })) : xdEsc(t("xd_ready")), xdEsc(this.name(p.by)), this.acts(w ? this.btn(`stopp:${p.id}`, "xc_not_me") : `<button type="button" class="secondary" aria-pressed="${p.trusted}" data-act="of:xd:trust:${p.id}">${xdEsc(t("xc_trust"))}</button>`, w ? "" : this.btn(`stopp:${p.id}`, "xc_remove"))]; });
        return `${this.top("xd_people")}${this.section("of_page_xd_people", this.table(["xd_name", "xd_country", "of_col_state", "xd_added_by", "of_col_action"], rows))}${this.section("xd_people_add", `${this.gridHtml(this.peopleGrid())}${this.acts(this.btn("people", "acl_save", "primary"))}`, "xd_people_how")}`;
    }
    // ---- later: a held rate, a standing instruction, a large amount -------------------------------------------------------------------
    laterPage() {
        const X = this.X, t = this.t, kind = this.f["kind"] ?? "month", second = XD_SEATS.filter((p) => p.id !== this.who && X.may(p.id, "approve")).map((p) => [p.id, p.name]);
        const holds = this.table(["xd_pair", "xd_rate", "xd_left", "xd_fee", "xd_until_col"], X.holds.map((h) => [`<bdi dir="ltr">${xdEsc(h.from)} → ${xdEsc(h.to)}</bdi>`, `<bdi dir="ltr">${xcUnit(h.rate, this.dec(h.from), this.dec(h.to))}</bdi>`, this.money(h.left, h.from), this.money(h.fee, h.from), xdEsc(h.ended ? t("xd_why_hold") : this.when(h.until, false))]), [1, 2, 3]);
        const instr = this.table(["xd_to", "xd_each", "xd_cap", "xd_how_often", "of_col_state", "of_col_action"], X.instructions.map((i) => { const next = X.dueTimes(i).find((d) => d > X.now()); return [xdEsc(X.payee(i.payee)?.name ?? ""), this.money(i.each, i.from), `${this.money(i.spent, i.from)} / ${this.money(i.cap, i.from)}`, xdEsc(i.kind === "target" ? `${t("xd_k_target")} ${xcUnit(i.target, this.dec(i.from), this.dec(i.to))}` : t(i.every === "week" ? "xd_k_week" : "xd_k_month")), xdEsc(i.state === "asked" ? t("xd_i_asked") : i.state === "ended" ? t("xd_l_ended") : next ? t("xd_next", { day: this.when(next, false) }) : t("xd_l_live")), this.acts(i.state === "asked" && this.sampleOn ? this.btn(`live:${i.id}`, "xd_l_live") : "", i.state === "ended" ? "" : this.btn(`end:${i.id}`, "xd_end"))]; }), [1, 2]);
        return `${this.top("xd_later")}${this.section("xd_hold", X.has("hold_rate") ? `<div class="acl-form">${this.select("xdHoldTo", "holdto", "xc_in", this.currencies())}${this.field("xdHoldAmount", "holdamount", "xd_amount_in", "5000", "decimal", { cur: this.home })}${this.field("xdHoldDays", "holddays", "xd_days", "60", "numeric")}</div>${this.holdFee()}${this.acts(this.btn("hold", "xd_hold", "primary"))}${holds}` : `<p class="note">${xdEsc(t("xd_why_plan"))}</p>`, "xd_hold_how")}
      ${this.section("xd_instr", `<div class="acl-form">${this.select("xdIPayee", "ipayee", "xc_who", this.payees())}${this.select("xdKind", "kind", "xd_how_often", [["month", t("xd_k_month")], ["week", t("xd_k_week")], ["target", t("xd_k_target")]])}${this.field("xdEach", "each", "xd_each", "200", "decimal")}${this.field("xdCap", "cap", "xd_cap", "2400", "decimal")}${kind === "target" ? this.field("xdTarget", "target", "xd_k_target", "1.25", "decimal") : this.field("xdStart", "start", "xd_starts", this.dayText(5), "numeric")}${this.field("xdEnd", "end", "xd_ends", this.dayText(300), "numeric")}${this.select("xdSecond", "second", "xd_second", second)}</div>${this.acts(this.btn("instruct", "xd_ask", "primary"))}${instr}`, "xd_instr_how")}
      ${this.section("xd_desk", X.has("large_amounts_desk") ? `<div class="acl-form">${this.select("xdDPayee", "dpayee", "xc_who", this.payees())}${this.field("xdDAmount", "damount", "xd_amount_in", "150000", "decimal", { cur: this.home })}</div>${this.acts(this.btn("desk", "xd_ask", "primary"))}${this.table(["xd_to", "xc_have", "of_col_state", "of_col_action"], X.desk.map((d) => [xdEsc(X.payee(d.payee)?.name ?? ""), this.money(d.amount, d.from), xdEsc(d.state === "asked" ? t("xd_i_asked") : d.person), d.state === "asked" && this.sampleOn ? this.btn(`answer:${d.id}`, "xd_answer") : ""]), [1])}` : `<p class="note">${xdEsc(t("xd_why_plan"))}</p>`, "xd_desk_how")}`;
    }
    dayText = (n) => new Date((this.now() + n * XD_DAY) * 1000).toISOString().slice(0, 10);
    /** What holding costs, shown before the yes. */
    holdFee() { const n = xcTyped(this.f["holdamount"] ?? "", this.dec(this.home)), d = Number(this.f["holddays"] ?? ""), to = this.f["holdto"] ?? ""; if (!n || !Number.isInteger(d) || d <= 0)
        return ""; const h = this.X.partners.filter((p) => this.X.open(p) && p.hold).map((p) => p.hold(this.home, to, d)).find((x) => x); return h ? `<p>${xdEsc(this.t("xd_fee"))}: <strong>${this.money(Math.ceil((n * h.fee_bps) / 10_000), this.home)}</strong></p>` : ""; }
    // ---- asking to be paid ------------------------------------------------------------------------------------------------------------
    asksPage() {
        const X = this.X, t = this.t, rows = X.asks.map((a) => [`<strong>${xdEsc(a.note || t("xd_p_other"))}</strong><span class="of-sub">${xdEsc(this.name(a.by))}</span>`, this.money(a.amount, a.to), xdEsc(a.state === "paid" ? t("xd_paid") : a.state === "ended" || X.now() >= a.until ? t("xd_l_ended") : t("xd_from_until", { date: this.when(a.until, false) })), a.state === "open" && X.now() < a.until ? this.acts(this.sampleOn && this.askCodes[a.id] ? this.btn(`payask:${a.id}`, "xd_play_pay") : "", this.btn(`endask:${a.id}`, "xd_end")) : ""]);
        return `${this.top("xd_asks")}${this.section("of_page_xd_asks", `<div class="acl-form">${this.field("xdAskAmount", "askamount", "xd_amount_in", "1200", "decimal", { cur: this.home })}${this.field("xdAskNote", "asknote", "xd_for", t("xd_eg_template"))}${this.field("xdAskDays", "askdays", "xd_days", "14", "numeric")}</div>${this.acts(this.btn("ask", "xd_make_link", "primary"))}${this.link?.kind === "xd_ask_link" ? this.linkHtml() : ""}`, "xd_ask_how")}${this.section("xd_ask_list", this.table(["xd_for", "xc_amount", "of_col_state", "of_col_action"], rows, [1]))}`;
    }
    // ---- the month --------------------------------------------------------------------------------------------------------------------
    matchGrid() { return this.grid("xdmatch", [{ key: "ref", label: "xd_ref", kind: "text", eg: "R-1" }, { key: "amount", label: "xc_have", kind: "amount", eg: "640.00" }, { key: "arrived", label: "xc_arrived", kind: "amount", eg: "2350.40" }], 2); }
    span() { return [this.now() - 31 * XD_DAY, this.now() + 1]; }
    monthPage() {
        const X = this.X, t = this.t, [from, until] = this.span(), R = X.report(from, until, this.who) ?? [], m = this.matched;
        const list = (word, L) => (L.length ? `<li>${xdEsc(t(word))}: <strong>${L.map((x) => { const o = X.orders.find((k) => k.id === x); return xdEsc(o ? `${this.to(o)} (${o.ref})` : x); }).join(", ")}</strong></li>` : "");
        return `${this.top("xd_month")}${this.section("xd_payments", this.table(["xd_pair", "xd_payments", "xc_have", "xc_arrived", "xc_w_part", "xd_above"], R.map((r) => { const [a, b] = r.pair.split("-"); return [`<bdi dir="ltr">${xdEsc(a)} → ${xdEsc(b)}</bdi>`, String(r.orders), this.money(r.amount, a), this.money(r.arrived, b), this.money(r.part, a), `${(r.above_mid_bps / 100).toFixed(2)}%`]; }), [1, 2, 3, 4, 5]))}
      ${this.section("xd_match", `<div class="acl-form">${this.select("xdPartner", "partner", "xd_partner", X.partners.map((p) => [p.id, p.page.name]))}</div>${this.gridHtml(this.matchGrid())}${this.acts(this.btn("match", "xd_match_do", "primary"))}${m ? `<ul class="xd-list"><li>${xdEsc(t("xd_m_same"))}: <strong>${m.same}</strong></li>${list("xd_m_us", m.not_with_us)}${list("xd_m_them", m.not_with_them)}${list("xd_m_differs", m.differs)}</ul>` : ""}`, "xd_match_how")}
      ${this.section("xd_check_proof", `<div class="acl-form">${this.field("xdProof", "proof", "xd_code", "57ec 068c e8b5")}</div>${this.acts(this.btn("checkproof", "xd_check_do"))}${this.proofSaid ? `<p role="status">${this.proofSaid}</p>` : ""}`)}`;
    }
    // ---- a licensed money changer's own prices (the Storefront side): typed here, shown on the wall and in LynkExchange for one hour -----
    shopGrid() { return this.grid("xdshop", [{ key: "cur", label: "xs_cur", kind: "choice", options: [["", "—"], ...this.currencies()] }, { key: "per", label: "xs_per", kind: "choice", options: [["1", "1"], ["10", "10"], ["100", "100"], ["1000", "1000"]] }, { key: "buy", label: "xb_buy", kind: "amount", eg: "13.5" }, { key: "sell", label: "xb_sell", kind: "amount", eg: "13.8" }], 3); }
    shop() { return this.X.rates.sellers.find((s) => s.id === "own"); }
    shopPage() {
        const X = this.X, t = this.t, R = X.rates, s = this.shop(), may = X.may(this.who, "approve");
        if (!s)
            return `${this.top("xd_shop")}<p class="note">${xdEsc(t("xs_need"))}</p>`;
        const ended = X.now() >= s.until, until = R.shownUntil(s.id), last = R.priced.filter((p) => p.seller === s.id).at(-1), g = this.shopGrid();
        if (!g.filled().length && !this.f["shopfilled"]) {
            this.f["shopfilled"] = "1";
            const rows = xbRows(R, s.id, this.home, this.dec, true);
            if (rows.length)
                g.rows = rows.map((r) => ({ cur: r.cur, per: String(r.per), buy: r.buy, sell: r.sell }));
            const fee = Object.values(s.sells)[0]?.fee ?? 0;
            this.f["shopfee"] = fee ? (fee / 10 ** this.dec(this.home)).toFixed(this.dec(this.home)) : "";
        }
        const state = noticeHtml(t, ended ? { level: "warning", text: t("xs_ended") } : until ? { level: "success", text: t("xs_shown", { time: this.time(until) }) } : { level: "warning", text: t("xs_hidden") });
        return `${this.top("xd_shop")}${state}${may && !ended && Object.keys(s.sells).length ? this.acts(this.btn("still", "xs_still")) : ""}
      ${this.section("xc_t_rates", `<p class="note">${xdEsc(t("xb_in", { cur: this.home }))}</p>${may && !ended ? `${this.gridHtml(g)}<div class="acl-form">${this.field("xdShopFee", "shopfee", "xd_fee", "0.50", "decimal")}</div>${this.f["shopfar"] ? `<label class="of-check"><input type="checkbox" data-in="of:xd:sure"${this.f["sure"] ? " checked" : ""}><span>${xdEsc(t("xs_sure"))}</span></label>` : ""}${this.acts(this.btn("prices", "acl_save", "primary"))}` : `<p class="note">${xdEsc(t(ended ? "xs_ended" : "xd_why_role"))}</p>`}${last ? `<p class="note">${xdEsc(t(last.what === "still" ? "xs_still" : "xd_l_changed"))}: ${xdEsc(this.name(last.by))}, ${xdEsc(this.when(last.t))}</p>` : ""}`, "xs_how")}
      ${this.section("xs_wall", `<div class="xd-wall">${xbBoardView(R, s.id, this.home, { t, esc: xdEsc, icon: this.c.icon, num: (n) => { const d = n.split(".")[1]?.length ?? 0; try {
                return new Intl.NumberFormat(this.lang(), { minimumFractionDigits: d, maximumFractionDigits: d }).format(n);
            }
            catch {
                return n;
            } }, money: glAmount, clock: (x) => this.time(x), name: () => "", decimals: this.dec }, 0, 99)}</div>`)}`;
    }
    savePrices() {
        const g = this.shopGrid(), rows = g.filled(), n = (v = "") => (v.trim() ? xcTyped(v, 4) ?? 0 : null), fee = (this.f["shopfee"] ?? "").trim() ? this.typed("shopfee") ?? -1 : 0, lines = rows.map((r) => ({ cur: r["cur"] ?? "", per: Number(r["per"] || "1"), buy: n(r["buy"]), sell: n(r["sell"]) })), WHY = { twice: "xs_twice", below: "xs_below", far: "xs_far", licence: "xs_ended", empty: "xd_why_empty", fee: "xc_bad_amount" };
        const r = this.X.rates.setPrices("own", this.home, lines, fee, this.who, this.dec, !!this.f["sure"]);
        this.probs["xdshop"] = [];
        for (const w of r.wrong)
            this.probs["xdshop"][g.rows.indexOf(rows[w.line])] = WHY[w.why] ?? "xs_price";
        if (r.wrong.some((w) => w.why === "far"))
            this.f["shopfar"] = "1";
        if (r.ok) {
            delete this.f["shopfar"];
            delete this.f["sure"];
            delete this.f["shopfilled"];
            delete this.grids["xdshop"];
        }
        this.note = r.ok ? { ok: true, text: this.t("xd_ok_saved") } : { ok: false, text: this.t(WHY[r.why] ?? "xs_price") };
    }
    // ---- the owner's limits -------------------------------------------------------------------------------------------------------------
    rulesPage() {
        const X = this.X, t = this.t, R = X.rules, owner = X.may(this.who, "set"), show = (n) => (n === null ? xdEsc(t("xd_no_limit")) : this.money(n, this.home)), log = [...X.log].reverse().filter((l) => XD_LOG[l.what]).slice(0, 12);
        const plain = (n) => (n === null ? "" : (n / 10 ** this.dec(this.home)).toFixed(this.dec(this.home)));
        this.f["over"] ??= plain(R.approve_over);
        this.f["eachmax"] ??= plain(R.each);
        this.f["daymax"] ??= plain(R.day); // the boxes start with today's limits, so saving one never clears another
        const now = this.table(["xd_rule", "xd_limit"], [[xdEsc(t("xd_r_second")), show(R.approve_over)], [xdEsc(t("xc_each")), show(R.each)], [xdEsc(t("xc_day")), show(R.day)], [xdEsc(t("xc_trusted")), xdEsc(t(R.trusted_only ? "xd_on" : "xd_off"))]], [1]);
        return `${this.top("xd_rules")}${this.section("xd_limits", `${now}${owner ? `<div class="acl-form">${this.field("xdOver", "over", "xd_r_second", "1000", "decimal")}${this.field("xdEachMax", "eachmax", "xc_each", "20000", "decimal")}${this.field("xdDayMax", "daymax", "xc_day", "40000", "decimal")}</div><p class="note">${xdEsc(t("xd_empty_none"))}</p><label class="of-check"><input type="checkbox" data-in="of:xd:trusted"${R.trusted_only ? " checked" : ""}><span>${xdEsc(t("xc_trusted"))}</span></label>${this.acts(this.btn("rules", "acl_save", "primary"))}` : `<p class="note">${xdEsc(t("xd_owner_only"))}</p>`}`)}
      ${this.section("xc_pause", this.acts(...[1, 3, 7].map((n) => `<button type="button" class="secondary" data-act="of:xd:pause:${n}">${xdEsc(this.days(n))}</button>`)), "xc_pause_how")}
      ${this.section("xd_may", this.table(["xd_name", "xd_role", "of_col_state", "of_col_action"], XD_SEATS.map((p) => { const on = X.may(p.id, "see"); return [xdEsc(p.name), xdEsc(t(`of_role_${p.role}`)), xdEsc(t(on ? "xd_may" : "xd_may_not")), owner && p.id !== this.who ? this.btn(on ? `out:${p.id}` : `in:${p.id}`, on ? "xd_take_out" : "xd_l_in") : ""]; })))}
      ${this.section("xd_happened", this.table(["xd_what", "xd_when_col"], log.map((l) => [`${xdEsc(t(XD_LOG[l.what]))}${this.subject(l.on)}<span class="of-sub">${l.by ? xdEsc(this.name(l.by)) : xdEsc(t("xd_partner"))}</span>`, xdEsc(this.when(l.t))])))}`;
    }
    /** What a line of the log is about: the person or business, or the owner's limits. */
    subject(on) { const X = this.X, o = X.orders.find((k) => k.id === on), n = X.payee(on)?.name ?? (o ? this.to(o) : X.batches.find((b) => b.id === on)?.name ?? XD_SEATS.find((p) => p.id === on)?.name ?? (/^(approve_over|each|day|trusted_only)/.test(on) ? this.t("xd_limits") : "")); return n ? `: <strong>${xdEsc(n)}</strong>` : ""; }
    days(n) { try {
        const f = new Intl.NumberFormat(this.lang(), { style: "unit", unit: "day", unitDisplay: "long" });
        if (f.resolvedOptions().locale.split("-")[0] === this.lang().split("-")[0])
            return f.format(n);
    }
    catch { /* the pack's word below */ } return this.t("xc_days", { n }); }
    draw(page) {
        if (!this.X.partners.length)
            return `<h1>${xdEsc(this.t(`of_page_${page}`))}</h1><div class="of-empty"><p>${xdEsc(this.t("coming_soon"))}</p>${this.acts(this.btn("sample", "xc_try", "primary"))}</div>`;
        switch (page) {
            case "xd_pay": return this.payPage();
            case "xd_approve": return this.approvePage();
            case "xd_lists": return this.listsPage();
            case "xd_people": return this.peoplePage();
            case "xd_later": return this.laterPage();
            case "xd_asks": return this.asksPage();
            case "xd_month": return this.monthPage();
            case "xd_shop": return this.shopPage();
            case "xd_rules": return this.rulesPage();
            default: return "";
        }
    }
    // ---- what a press does ------------------------------------------------------------------------------------------------------------
    step(go) { this.pending = go; this.note = null; }
    typed(key, cur = this.home) { return xcTyped(this.f[key] ?? "", this.dec(cur)); }
    price(way) {
        const X = this.X, p = X.payee(this.f["payee"] ?? ""), want = this.f["side"] === "want", hold = this.f["rate"] ?? "", n = p ? this.typed("amount", want ? p.currency : this.home) : null;
        this.quote = "";
        this.ways = [];
        if (!p) {
            this.said({ ok: false, why: "no_payee" }, "");
            return;
        }
        if (!n) {
            this.said({ ok: false, why: "amount" }, "");
            return;
        }
        if (hold) {
            const r = X.useHold(hold, n, p.country, this.who);
            if (r.ok) {
                this.quote = r.id;
                this.note = null;
            }
            else
                this.said(r, "");
            return;
        }
        const r = X.price({ from: this.home, to: p.currency, ...(want ? { want: n } : { amount: n }), country: p.country, purpose: this.f["purpose"] ?? "", ...(way ? { way } : {}) }, this.who);
        if (!r.ok) {
            this.said(r, "");
            return;
        }
        this.quote = r.id;
        this.ways = X.ways({ from: this.home, to: p.currency, amount: r.quote.amount, country: p.country }, this.who);
        this.note = null;
    }
    place() {
        const X = this.X, g = this.shareGrid().filled().filter((r) => r["payee"]), shares = g.map((r) => ({ payee: r["payee"], bp: xcTyped(r["part"] ?? "", 2) ?? 0 })), p = X.payee(this.f["payee"] ?? ""), papers = this.f["papers"] && p ? X.before(p.country, this.f["purpose"] ?? "", [])?.missing ?? [] : [];
        const r = X.place(this.quote, { ...(shares.length ? { shares } : { payee: this.f["payee"] ?? "" }), papers, checked: this.now() }, this.who);
        if (this.said(r, r.state === "waiting" ? "xd_ok_waiting" : "xd_ok_placed")) {
            this.quote = "";
            this.ways = [];
            this.f["amount"] = "";
            delete this.grids["xdshare"];
            if (r.check?.length)
                this.note = { ok: true, text: `${this.note.text} ${this.t("xd_check")}` };
        }
    }
    approve(id, yes) {
        const X = this.X, b = X.batches.find((k) => k.id === id);
        this.less = null;
        if (b) {
            const r = X.approveBatch(id, { checked: this.now(), more_ok: yes }, this.who);
            if (r.why === "less_arrives" || r.more)
                this.less = { id, text: this.t("xd_more", { amount: glAmount(r.more ?? 0, b.from) }) };
            else
                this.said(r, "xd_ok_placed");
            return;
        }
        const o = X.orders.find((k) => k.id === id);
        if (!o)
            return;
        const q = o.hold ? null : X.price({ from: o.from, to: o.to, amount: o.amount, country: o.country, purpose: o.purpose }, this.who), r = q && !q.ok ? q : X.approve(id, { checked: this.now(), ...(q ? { quote: q.id } : {}), less_ok: yes }, this.who);
        if (r.why === "less_arrives")
            this.less = { id, text: this.t("xd_less", { amount: glAmount(r.less ?? 0, o.to) }) };
        else
            this.said(r, "xd_ok_placed");
    }
    site(what) {
        const X = this.X, on = (...s) => X.orders.filter((o) => s.includes(o.state));
        if (what === "paid")
            for (const o of on("placed"))
                X.paid(o.id, `P-${o.id}`);
        if (what === "arrive")
            for (const o of on("paid", "checking"))
                X.settled(o.id, o.to_amount, `R-${o.id}`);
        if (what === "not")
            for (const o of on("placed", "paid", "checking"))
                X.notDelivered(o.id, "closed");
        if (what === "back")
            for (const o of on("refund_due"))
                X.refunded(o.id, o.amount, `B-${o.id}`);
        if (what === "day") {
            this.shift += XD_DAY;
            this.market();
            X.tick();
        }
        this.note = null;
    }
    saveList() {
        const X = this.X, g = this.listGrid(), rows = g.filled(), all = !!this.f["papers"], name = (this.f["listname"] ?? "").trim() || this.t("of_page_xd_lists"), lines = rows.map((r) => { const p = X.payee(r["payee"] ?? ""), purpose = r["purpose"] ?? ""; return { payee: r["payee"] ?? "", want: xcTyped(r["want"] ?? "", this.dec(p?.currency ?? this.home)) ?? 0, purpose, papers: all && p ? X.before(p.country, purpose, [])?.missing ?? [] : [] }; });
        const r = X.prepareBatch({ name, from: this.home, lines, checked: this.now() }, this.who);
        this.probs["xdlist"] = [];
        if (r.wrong) {
            for (const w of r.wrong)
                if (w.line) {
                    const at = g.rows.indexOf(rows[w.line - 1]);
                    this.probs["xdlist"][at] = XD_WHY[w.why] ?? "xc_bad_amount";
                }
            const whole = r.wrong.find((w) => !w.line);
            if (whole) {
                this.said({ ok: false, why: whole.why }, "");
                return;
            }
        }
        if (this.said(r, X.orders.some((o) => o.batch === r.id && o.state === "waiting") ? "xd_ok_waiting" : "xd_ok_placed")) {
            delete this.grids["xdlist"];
            this.f["listname"] = "";
            if (r.check?.length)
                this.note.text += ` ${this.t("xd_check")}`;
        }
    }
    savePeople() {
        const g = this.peopleGrid(), P = [];
        let n = 0, last = "";
        const left = [];
        for (const r of g.filled()) {
            const d = glCountryDefaults(r["country"] ?? ""), x = this.X.addPayee({ name: r["name"] ?? "", country: r["country"] ?? "", currency: d?.currency ?? "", details: r["details"] ?? "" }, this.who);
            if (x.ok)
                n++;
            else {
                left.push(r);
                last = x.why;
                P.push(XD_WHY[last] ?? "xd_why_details");
            }
        }
        this.probs["xdpeople"] = P;
        if (left.length)
            g.rows = left;
        else
            delete this.grids["xdpeople"];
        if (n && !left.length)
            this.note = { ok: true, text: this.t("xd_ok_people") };
        else
            this.said({ ok: false, why: last || "details" }, "");
    }
    seconds(day) { const s = Date.parse(`${day.trim()}T09:00:00Z`) / 1000; return /^\d{4}-\d{2}-\d{2}$/.test(day.trim()) && Number.isFinite(s) ? s : 0; }
    instruct() {
        const X = this.X, p = X.payee(this.f["ipayee"] ?? ""), kind = this.f["kind"] ?? "month", each = this.typed("each") ?? 0, cap = this.typed("cap") ?? 0, tg = xcTyped(this.f["target"] ?? "", 6), target = kind === "target" && tg && p ? [tg * 10 ** this.dec(p.currency), 1_000_000 * 10 ** this.dec(this.home)] : undefined;
        this.said(X.instruct({ kind: kind === "target" ? "target" : "schedule", from: this.home, to: p?.currency ?? "", each, cap, payee: this.f["ipayee"] ?? "", until: this.seconds(this.f["end"] ?? ""), ...(kind === "target" ? {} : { every: kind, start: this.seconds(this.f["start"] ?? "") }), ...(target ? { target } : {}), checked: this.now(), ...(this.f["second"] ? { second: this.f["second"] } : {}) }, this.who), "xd_ok_asked");
    }
    act(a) {
        if (!a.startsWith("of:xd:"))
            return false;
        const [k = "", v = ""] = [a.slice(6).split(":")[0], a.slice(6).split(":").slice(1).join(":")], X = this.X, f = this.f;
        if (k === "sample") {
            this.sample();
            this.note = null;
        }
        else if (k === "price")
            this.price();
        else if (k === "way")
            this.price(v);
        else if (k === "why")
            this.why = !this.why;
        else if (k === "about")
            this.about = !this.about;
        else if (k === "place")
            this.step(() => this.place());
        else if (k === "stop")
            this.said(X.cancel(v, this.who), "xd_s_cancelled");
        else if (k === "link")
            this.link = { id: v, text: `lynkomni.com/track#${X.followCode(v)}`, kind: "xc_link" };
        else if (k === "proof") {
            const r = X.proof(v, this.who);
            if (r.ok)
                this.link = { id: v, text: r.code, kind: "xc_proof" };
            else
                this.said(r, "");
        }
        else if (k === "tpl") {
            const m = X.templates.find((x) => x.id === v);
            if (m) {
                f["payee"] = m.payee;
                f["purpose"] = m.purpose;
                if (m.papers.length)
                    f["papers"] = "1";
                this.quote = "";
                this.note = null;
            }
        }
        else if (k === "savetpl") {
            if (!f["purpose"])
                this.said({ ok: false, why: "purpose" }, "");
            else if (!(f["tplname"] ?? "").trim())
                this.said({ ok: false, why: "details" }, "");
            else if (this.said(X.addTemplate({ name: f["tplname"], purpose: f["purpose"], payee: f["payee"] ?? "", from: this.home, papers: this.f["papers"] ? X.before(X.payee(f["payee"] ?? "")?.country ?? "", f["purpose"], [])?.missing ?? [] : [] }, this.who), "xd_ok_saved"))
                f["tplname"] = "";
            if (!this.note?.ok && !f["purpose"])
                this.note = { ok: false, text: this.t("xd_why_purpose") };
        }
        else if (k === "site")
            this.site(v);
        else if (k === "ok")
            this.step(() => this.approve(v, false));
        else if (k === "yes")
            this.step(() => this.approve(v, true));
        else if (k === "noless")
            this.less = null;
        else if (k === "no") {
            this.open = v;
            this.note = null;
        }
        else if (k === "nono")
            this.open = "";
        else if (k === "dono") {
            const b = X.batches.find((x) => x.id === this.open), ids = b ? b.orders : [this.open];
            let r = { ok: false, why: "reason" };
            for (const id of ids)
                r = X.refuse(id, f["reason"] ?? "", this.who);
            if (this.said(r, "xc_stopped")) {
                this.open = "";
                f["reason"] = "";
            }
        }
        else if (k === "list")
            this.step(() => this.saveList());
        else if (k === "people")
            this.savePeople();
        else if (k === "stopp")
            this.said(X.stopPayee(v, this.who), "xd_l_removed");
        else if (k === "trust")
            this.said(X.trust(v, !X.payee(v)?.trusted, this.who), "xd_ok_saved");
        else if (k === "hold") {
            const r = X.holdRate({ from: this.home, to: f["holdto"] ?? "", amount: this.typed("holdamount") ?? 0, days: Number(f["holddays"] ?? 0) }, this.who);
            this.said(r, "xd_ok_saved");
        }
        else if (k === "instruct")
            this.step(() => this.instruct());
        else if (k === "live") {
            X.instructionLive(v);
            this.note = null;
        }
        else if (k === "end")
            this.said(X.endInstruction(v, this.who), "xd_l_ended");
        else if (k === "desk")
            this.said(X.askDesk({ from: this.home, to: X.payee(f["dpayee"] ?? "")?.currency ?? "", amount: this.typed("damount") ?? 0, payee: f["dpayee"] ?? "" }, this.who), "xd_ok_asked");
        else if (k === "answer") {
            const d = X.desk.find((x) => x.id === v), m = this.mid(d.from, d.to), r = X.deskAnswers(v, { partner: "317", person: "Lena", rate: [m[0] * 9_988, m[1] * 10_000], fee: this.usd(20), seconds: 600, arrives_s: XD_DAY });
            if (r.ok) {
                this.quote = r.id;
                this.ways = [];
                f["payee"] = d.payee;
                f["purpose"] = "";
                this.note = null;
                this.jump = "xd_pay";
            }
            else
                this.said(r, "");
        }
        else if (k === "ask") {
            const r = X.ask({ amount: this.typed("askamount") ?? 0, currency: this.home, note: f["asknote"] ?? "", days: Number(f["askdays"] ?? 0) }, this.who);
            if (this.said(r, "xd_once")) {
                this.askCodes[r.id] = r.code;
                this.link = { id: r.id, text: `lynkomni.com/exchange#${r.code}`, kind: "xd_ask_link" };
                f["askamount"] = "";
                f["asknote"] = "";
            }
        }
        else if (k === "endask") {
            if (this.said(X.endAsk(v, this.who), "xd_l_ended") && this.link?.id === v)
                this.link = null;
        }
        else if (k === "payask") {
            const q = X.asks.find((x) => x.id === v);
            X.askPaid(this.askCodes[v], q.amount, `K-${v}`);
            this.note = null;
        }
        else if (k === "match") {
            const rows = this.matchGrid().filled().map((r) => ({ ref: (r["ref"] ?? "").trim(), amount: xcTyped(r["amount"] ?? "", this.dec(this.home)) ?? 0, arrived: this.arrivedOf(r) })), [from, until] = this.span();
            this.matched = X.matchList(f["partner"] ?? "", rows, from, until, this.who);
            this.note = null;
        }
        else if (k === "checkproof") {
            const r = X.checkProof((f["proof"] ?? "").replace(/\s/g, ""));
            this.proofSaid = r.result === "passed" ? `<strong>${xdEsc(this.t("xd_passed"))}</strong> ${this.money(r.amount, r.from)} → ${this.money(r.arrived, r.to)} · ${xdEsc(r.day)} · ${xdEsc(r.partner)}` : `<strong>${xdEsc(this.t("xd_not_passed"))}</strong>`;
        }
        else if (k === "rules") {
            const n = (key) => ((f[key] ?? "").trim() === "" ? null : this.typed(key) ?? undefined), x = { approve_over: n("over"), each: n("eachmax"), day: n("daymax") };
            if (Object.values(x).includes(undefined))
                this.said({ ok: false, why: "amount" }, "");
            else
                this.said(X.setRules(x, this.who), "xd_ok_saved");
        }
        else if (k === "prices") {
            if (X.may(this.who, "approve"))
                this.savePrices();
            else
                this.said({ ok: false, why: "not_allowed" }, "");
        }
        else if (k === "still") {
            const r = X.may(this.who, "approve") ? X.rates.stillRight("own", this.who) : { ok: false, why: "not_allowed" };
            this.note = r.ok ? null : { ok: false, text: this.t(r.why === "licence" ? "xs_ended" : "xd_why_role") };
        }
        else if (k === "pause")
            this.said(X.pause(Number(v), this.who), "xc_pause");
        else if (k === "in")
            this.said(X.letIn(v, this.who), "xd_ok_saved");
        else if (k === "out")
            this.said(X.letOut(v, this.who), "xd_ok_saved");
        else if (k === "grid") {
            const g = Object.values(this.grids).find((x) => v.startsWith(`${x.id}:`));
            if (g) {
                const n = g.act(v);
                if (n > 0)
                    this.note = { ok: true, text: this.t("of_grid_added", { n }) };
            }
        }
        else
            return false;
        return true;
    }
    /** What arrived is typed in the currency of our own payment with that reference, or with two decimals when we have none. */
    arrivedOf(r) { const o = this.X.orders.find((k) => k.ref === (r["ref"] ?? "").trim()); return xcTyped(r["arrived"] ?? "", o ? this.dec(o.to) : 2) ?? 0; }
    input(key, value) {
        if (!key.startsWith("of:xd:"))
            return false;
        const k = key.slice(6);
        if (k === "who") {
            this.who = value;
            this.note = null;
            this.less = null;
            return true;
        }
        if (k === "trusted") {
            this.said(this.X.setRules({ trusted_only: !this.X.rules.trusted_only }, this.who), "xd_ok_saved");
            return true;
        }
        if (k === "sure") {
            if (this.f["sure"])
                delete this.f["sure"];
            else
                this.f["sure"] = "1";
            return true;
        }
        if (k === "papers") {
            if (this.f["papers"])
                delete this.f["papers"];
            else
                this.f["papers"] = "1";
            return true;
        }
        if (k.startsWith("grid:")) {
            const g = Object.values(this.grids).find((x) => k.slice(5).startsWith(`${x.id}:`));
            return g ? (g.input(k.slice(5), value), false) : false;
        }
        if (k.startsWith("f:")) {
            const id = k.slice(2);
            this.f[id] = value;
            if (["payee", "side", "purpose", "rate"].includes(id)) {
                this.quote = "";
                this.ways = [];
            }
            return ["payee", "purpose", "rate", "kind", "side", "holdamount", "holddays", "holdto"].includes(id);
        }
        return false;
    }
}
