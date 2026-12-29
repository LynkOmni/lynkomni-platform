/** LynkVCard's pages for a business (LynkOmni pages at /cards, and inside the Business app): the company's cards, asking for one and the
 *  budgets behind them, payments with their receipts and disputes, spending rules tried on the past, regular payments, and the card
 *  company's file beside the journal. Engine: ts/src/cardlive.ts; rules: catalog/card-program.v1.json. The licensed card company makes
 *  the cards, holds the money and gives every answer. Words: web/office (prefix kp_). */
import { ACC_PEOPLE } from "./accview.js";
import { dayNumber, fromDayNumber } from "./books.js";
import { CARD_PROGRAM } from "./cardprogram.generated.js";
import { LiveCards } from "./cardlive.js";
import { asciiDigits } from "./codefield.js";
import { parseAmount } from "./enterprise.js";
import { noticeHtml } from "./errorbox.js";
export const KP_PAGES = ["kp_cards", "kp_asks", "kp_pays", "kp_rules", "kp_plans", "kp_file"];
const kpEsc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const KP_DAY = 86_400, KP_KIND = { general: "kp_k_general", team: "of_field_team", supplier: "of_kind_supplier", subscription: "iv_src_subscription", bill: "bu_f_bill", task: "kp_k_task" }, KP_WAY = { online: "kp_w_online", shop: "kp_w_shop", wallet: "tl_wallet", cash: "kp_w_cash" };
/** Every reason in words that already exist where they fit. */
const KP_WHY = { state: "acl_why_state", amount: "acl_why_amount", reason: "ag_why_reason", own: "ag_why_own", person: "cm_why_person", role: "iv_why_role", budget: "kp_y_budget", late: "tl_why_late", bill: "kp_why_bill", task_end: "kp_why_task", task_uses: "kp_why_task", task_where: "kp_why_task", number: "acl_why_state", issuer: "kp_y_issuer", looser: "kp_why_looser", twice: "acl_why_state", proof: "ag_why_reason", replace: "kp_why_replace" };
const KP_ACCOUNTS = ["6000", "6330", "6340", "6350"], KP_CLEARING = "2440", KP_FEES = "6110";
/** A rule that said no is named by its own field; a sum over a limit is one sentence. */
const KP_RULE = { merchant: "kp_shop", category: "ex_f_category", country: "gl_f_jurisdiction", way: "kp_f_ways", hours: "tl_f_hours" }, KP_LIMITS = ["each", "day", "week", "month", "year", "life", "times"], KP_OFF = ["card_state", "ended", "used_up"];
export class CardView {
    c;
    who = "u-owner";
    sampleOn = false;
    note = null;
    jump = null;
    E = null;
    f = {};
    tried = null;
    seen = null;
    n = 0;
    constructor(c) {
        this.c = c;
    }
    t = (k, v) => this.c.t(k, v);
    at = () => dayNumber(this.c.today) * KP_DAY + 10 * 3600;
    get cur() { return this.c.currency(); }
    get dec() { return new Intl.NumberFormat("en", { style: "currency", currency: this.cur }).resolvedOptions().maximumFractionDigits ?? 2; }
    get C() { return (this.E ??= new LiveCards({ offset_min: 0, dispute_days: 120, people: ACC_PEOPLE.map((p) => ({ id: p.id, name: this.t(p.name), role: p.role === "owner" ? "owner" : p.role === "manager" ? "manager" : p.role === "accountant" ? "finance" : "holder" })) }, this.at)); }
    reset() { this.note = null; this.f = {}; this.tried = null; this.seen = null; }
    takeJump() { const j = this.jump; this.jump = null; return j; }
    // ---- parts ------------------------------------------------------------------------------------------------------------------------
    m = (n) => `<bdi class="of-nowrap">${kpEsc(this.c.money(n, this.cur))}</bdi>`;
    plain = (n) => (this.dec ? (n / 10 ** this.dec).toFixed(n % 10 ** this.dec ? this.dec : 0) : String(n));
    amount = (s) => parseAmount(asciiDigits((s ?? "").trim()), this.dec) ?? NaN;
    maybe(key) { const s = (this.f[key] ?? "").trim(); return s ? this.amount(s) : undefined; }
    btn(act, word, cls = "secondary", name = "") { return `<button class="${cls}" data-act="of:kp:${kpEsc(act)}"${name ? ` aria-label="${kpEsc(`${this.t(word)}: ${name}`)}"` : ""}>${kpEsc(this.t(word))}</button>`; }
    field(key, word, eg, mode = "text", tail = "") { return `<label class="of-field" for="kp-${key}"><span>${kpEsc(this.t(word) + tail)}</span><input id="kp-${key}" data-in="of:kp:f:${key}" inputmode="${mode}" autocomplete="off" value="${kpEsc(this.f[key] ?? "")}" placeholder="${kpEsc(this.t("of_grid_eg", { x: eg }))}"></label>`; }
    money(key, word, eg) { return this.field(key, word, this.plain(eg), "decimal", ` (${this.cur})`); }
    select(key, word, opts) { const v = (this.f[key] = opts.some(([a]) => a === this.f[key]) ? this.f[key] : opts[0]?.[0] ?? ""); return `<label class="of-field" for="kp-${key}"><span>${kpEsc(this.t(word))}</span><select id="kp-${key}" data-in="of:kp:f:${key}">${opts.map(([a, b]) => `<option value="${kpEsc(a)}"${a === v ? " selected" : ""}>${kpEsc(b)}</option>`).join("")}</select></label>`; }
    table(head, rows, num = []) { const h = head.map((x) => this.t(x)), n = (i) => (num.includes(i) ? ' class="of-num"' : ""); return `<div class="dg-wrap acl-wrap acl-wide"><table class="of-table${h.length > 2 ? " of-stack" : ""}"><thead><tr>${h.map((x, i) => `<th${n(i)}>${kpEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((x, i) => `<td${n(i)} data-label="${kpEsc(h[i])}">${x}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`; }
    part(title, body, rule = "") { return `<section class="of-form"><h2>${kpEsc(this.t(title))}</h2>${rule ? `<p class="note">${kpEsc(this.t(rule))}</p>` : ""}${body}</section>`; }
    acts(...b) { return `<div class="acl-acts">${b.filter(Boolean).join("")}</div>`; }
    none = () => `<p class="note">${kpEsc(this.t("so_none"))}</p>`;
    said(r, ok = "acl_ok_kept") { this.note = r.ok ? { ok: true, text: this.t(ok) } : { ok: false, text: this.t(KP_WHY[r.why ?? ""] ?? "acl_why_state") }; return r.ok; }
    person = (id) => { const p = ACC_PEOPLE.find((x) => x.id === id); return p ? this.t(p.name) : id; };
    people() { return ACC_PEOPLE.map((p) => [p.id, p.role === "owner" ? this.t(p.name) : `${this.t(p.name)} · ${this.t(`of_role_${p.role}`)}`]); }
    date = (at) => { const iso = fromDayNumber(Math.floor(at / KP_DAY)); return this.c.day ? this.c.day(iso) : iso; };
    label = (c) => `${c.name} ···· ${c.last4}`;
    shown = (id) => { const c = this.C.card(id); return c ? `<strong>${kpEsc(c.name)}</strong> <bdi dir="ltr">···· ${kpEsc(c.last4)}</bdi>` : ""; };
    why = (w) => [...new Set(w.map((x) => (KP_RULE[x] ? this.t("kp_y_rule", { x: this.t(KP_RULE[x]) }) : KP_LIMITS.includes(x) ? this.t("kp_y_limit") : KP_OFF.includes(x) ? this.t("kp_y_off") : x === "budget" ? this.t("kp_y_budget") : x === "money" ? this.t("kp_y_money") : x === "receipts" ? this.t("kp_y_receipts") : x === "stopped" ? this.t("ag_state_stopped") : this.t("kp_y_risk"))))].join(" ");
    mine() { return this.C.see(this.who); }
    draw(page) {
        const n = this.note ? noticeHtml(this.t, this.note.ok ? { level: "success", text: this.note.text } : { level: "error", text: this.note.text, how: this.t("acl_fix_and_save") }) : "", C = this.C;
        const top = `<h1>${kpEsc(this.t(`of_page_${page}`))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${kpEsc(this.t("tl_sample_on"))}</span></p>` : ""}<label class="of-field acl-who" for="kpWho"><span>${kpEsc(this.t("acl_working_as"))}</span><select id="kpWho" data-in="of:kp:who">${this.people().map(([a, b]) => `<option value="${a}"${a === this.who ? " selected" : ""}>${kpEsc(b)}</option>`).join("")}</select></label>${n}`;
        if (!C.budgets.length && page !== "kp_asks")
            return `${top}<div class="of-empty"><p>${kpEsc(this.t("kp_first"))}</p>${this.acts(this.btn("sample", "so_load_sample", "primary"), this.btn("go:kp_asks", "kp_new_budget"))}</div>`;
        return top + (page === "kp_cards" ? this.cardsPage() : page === "kp_asks" ? this.asksPage() : page === "kp_pays" ? this.paysPage() : page === "kp_rules" ? this.rulesPage() : page === "kp_plans" ? this.plansPage() : this.filePage());
    }
    // ---- the cards --------------------------------------------------------------------------------------------------------------------
    cardsPage() {
        const C = this.C, L = this.mine(), check = C.look_at(), all = C.holds.filter((h) => h.state === "held").reduce((a, h) => a + h.held, 0), used = C.budgets.reduce((a, b) => a + C.budget(b.id).used, 0), waits = C.holds.filter((h) => h.state === "asked" && L.some((c) => c.id === h.ask.card));
        const cell = (word, x) => `<div class="acl-card"><span>${kpEsc(this.t(word))}</span><strong>${x}</strong></div>`;
        return `<p class="note">${kpEsc(this.t("kp_issuer_rule"))}</p><div class="acl-cards">${cell("kp_ready", this.m(C.free(this.cur)))}${cell("so_hold_manual_hold", this.m(all))}${cell("kp_spent", this.m(used))}</div>
      ${waits.map((h) => `${noticeHtml(this.t, { level: "warning", text: `${this.t("kp_was_it_you")} ${h.ask.name} · ${this.c.money(h.ask.amount, this.cur)}`, how: this.t("kp_answer_rule") })}${C.card(h.ask.card).holder === this.who ? this.acts(this.btn(`mine:${h.ask.id}`, "kp_was_me", "primary"), this.btn(`notme:${h.ask.id}`, "kp_not_me")) : ""}`).join("")}
      ${check.length ? this.part("ln_please_check", `<ul class="rows">${check.map((x) => { const p = C.took.find((y) => y.id === x.id); const a = p ? { name: p.name, amount: p.amount } : C.holds.find((h) => h.ask.id === x.id).ask; return `<li><span>${kpEsc(`${a.name} · ${this.c.money(a.amount, this.cur)}: ${this.t(`kp_m_${x.what}`)}`)}</span></li>`; }).join("")}</ul>`) : ""}
      ${L.length ? this.table(["of_page_kp_cards", "kp_holder", "sc_col_used", "of_col_state", "of_col_action"], L.map((c) => { const own = [...C.took.filter((x) => x.card === c.id).map((x) => x.amount), ...C.holds.filter((h) => h.ask.card === c.id && h.state === "held").map((h) => h.held)].reduce((a, b) => a + b, 0); return [`${this.shown(c.id)}<br><span class="note">${kpEsc(this.t(KP_KIND[c.kind]))}</span>`, kpEsc(this.person(c.holder)), `${this.m(own)}${c.rules.life === undefined ? "" : ` / ${this.m(c.rules.life)}`}`, kpEsc(this.t(c.state === "active" ? "iv_sub_active" : c.state === "frozen" ? "kp_frozen" : "bu_o_closed")), c.state === "closed" ? "" : `<span class="acl-acts">${c.state === "active" ? this.btn(`freeze:${c.id}`, "kp_freeze", "link", this.label(c)) : this.btn(`thaw:${c.id}`, "kp_thaw", "link", this.label(c))}${this.btn(`new:${c.id}`, "kp_replace", "link", this.label(c))}</span>`]; }), [2]) : this.none()}${this.acts(this.btn("go:kp_asks", "kp_ask", "primary"))}${this.phones(L)}`;
    }
    /** The copies of a card in phone wallets: one lost phone stops one copy, the card itself goes on. */
    phones(L) { const on = L.flatMap((c) => c.tokens.filter((x) => x.on && c.state !== "closed").map((x) => [c, x])); return on.length ? this.part("tl_wallet", this.table(["acl_way_card", "of_field_phone", "of_col_action"], on.map(([c, x]) => [this.shown(c.id), kpEsc(x.device), this.btn(`walletoff:${c.id}:${x.id}`, "ag_stop", "link", x.device)]))) : ""; }
    // ---- asking for a card, and the budgets -------------------------------------------------------------------------------------------
    asksPage() {
        const C = this.C, k = (this.f["kind"] ??= "team"), B = C.budgets.map((b) => [b.id, b.name]), eg = this.dec ? 20_000 : 50_000, open = C.requests.filter((r) => r.state === "asked" || r.state === "approved"), more = C.more.filter((x) => x.state === "asked"), done = C.requests.filter((r) => !open.includes(r)).slice(-6).reverse();
        const ask = B.length ? this.part("kp_ask", `<div class="acl-form">${this.field("name", "crl_f_name", this.t("ex_sample_card"))}${this.select("kind", "acl_col_journal_kind", CARD_PROGRAM.kinds.map((x) => [x, this.t(KP_KIND[x])]))}${this.select("holder", "kp_holder", this.people())}${this.select("budget", "of_col_budget", B)}${this.money("life", "kp_in_all", eg)}${k === "task" ? `${this.field("until", "gl_f_until", fromDayNumber(dayNumber(this.c.today) + 3), "numeric")}${this.field("uses", "kp_uses", "1", "numeric")}${this.field("shop", "kp_shop", "SHOP-1")}` : k === "bill" ? this.field("bill", "bi_f_number", "B-1042") : ""}${this.field("why", "of_credit_reason", this.t("ex_hint_title"))}</div>${this.acts(this.btn("ask", "kp_ask", "primary"))}`, k === "task" ? "kp_task_rule" : "kp_ask_rule") : "";
        return `${ask}
      ${this.part("cd_requests", open.length ? this.table(["crl_f_name", "kp_holder", "kp_in_all", "of_credit_reason", "of_col_state", "of_col_action"], open.map((r) => [`<strong>${kpEsc(r.name)}</strong><br><span class="note">${kpEsc(this.t(KP_KIND[r.kind]))}</span>`, kpEsc(this.person(r.holder)), this.m(r.life), kpEsc(r.why), kpEsc(r.state === "approved" ? this.t("kp_waits_issuer") : r.yes.length ? this.t("kp_one_more") : this.t("of_filter_to_approve")), r.state === "asked" ? `<span class="acl-acts">${this.btn(`yes:${r.id}`, "of_do_approve", "link", r.name)}${this.btn(`no:${r.id}`, "wh_n_refuse", "link", r.name)}</span>` : this.sampleOn ? this.btn(`made:${r.id}`, "iv_sample_yes", "link", r.name) : ""]), [2]) : this.none())}
      ${done.length ? this.table(["crl_f_name", "of_col_state"], done.map((r) => [kpEsc(r.name), kpEsc(this.t(r.state === "made" ? "iv_sub_active" : r.state === "refused" ? "sc_f_refused" : "bu_p_failed"))])) : ""}
      ${this.part("of_tool_budgets", `${B.length ? this.table(["of_col_budget", "ex_f_limit", "sc_col_used", "kp_left"], C.budgets.map((b) => { const x = C.budget(b.id); return [kpEsc(b.name), this.m(x.limit), this.m(x.used), this.m(x.left)]; }), [1, 2, 3]) : ""}<div class="acl-form">${this.field("bname", "crl_f_name", this.t("c3_area_marketing"))}${this.money("bmonth", "gl_ev_month", eg * 5)}</div>${this.acts(this.btn("budget", "kp_new_budget", B.length ? "secondary" : "primary"), ...(B.length ? [] : [this.btn("sample", "so_load_sample")]))}`)}
      ${B.length ? this.part("dp_ask_more", `<div class="acl-form">${this.select("mb", "of_col_budget", B)}${this.money("mamount", "of_col_amount", eg)}${this.field("mwhy", "of_credit_reason", this.t("ex_hint_title"))}</div>${this.acts(this.btn("more", "dp_ask_more", "primary"))}${more.length ? this.table(["of_col_budget", "of_col_amount", "of_credit_reason", "of_col_action"], more.map((x) => { const b = C.budgets.find((y) => y.id === x.budget).name; return [kpEsc(b), this.m(x.amount), kpEsc(x.why), `<span class="acl-acts">${this.btn(`myes:${x.id}`, "of_do_approve", "link", b)}${this.btn(`mno:${x.id}`, "wh_n_refuse", "link", b)}</span>`]; }), [1]) : ""}`, "kp_more_rule") : ""}`;
    }
    // ---- payments, receipts, disputes -------------------------------------------------------------------------------------------------
    paysPage() {
        const C = this.C, S = new Set(this.mine().map((c) => c.id)), L = C.took.filter((x) => S.has(x.card)).sort((a, b) => b.at - a.at), no = C.holds.filter((h) => h.state === "refused" && S.has(h.ask.card)).slice(-6).reverse(), fin = C.see(this.who).length && this.role() !== "holder", loose = C.receipts.filter((r) => !r.took && (r.by === this.who || fin)), D = C.disputes.filter((d) => S.has(C.took.find((x) => x.id === d.took).card)), on = this.f["dis"] ? C.took.find((x) => x.id === this.f["dis"]) : undefined;
        const row = (x) => { const d = C.disputes.some((y) => y.took === x.id && y.state !== "lost"); return [`<strong>${kpEsc(x.name)}</strong><br><span class="note">${kpEsc(this.date(x.at))}</span>`, this.shown(x.card), this.m(x.amount), x.amount < 0 ? "–" : x.receipt ? kpEsc(this.t("acl_yes")) : kpEsc(this.t("acl_no")), fin ? this.accounts(x) : kpEsc(x.code ?? "–"), x.amount > 0 && !d ? this.btn(`dis:${x.id}`, "acl_dispute", "link", x.name) : d ? kpEsc(this.t("acl_dispute")) : ""]; };
        return `${this.part("kp_add_receipt", `<div class="acl-form">${this.field("rname", "kp_shop", this.t("kp_eg_shop"))}${this.money("ramount", "of_col_amount", 1_250)}${this.field("rday", "sc_f_day", this.c.today, "numeric")}</div>${this.acts(this.btn("receipt", "acl_save", "primary"))}${loose.length ? this.table(["of_doc_receipt", "of_col_amount", "kp_which"], loose.map((r) => [kpEsc(r.name), this.m(r.amount), r.maybe.length ? `<span class="acl-acts">${r.maybe.map((id) => { const x = C.took.find((y) => y.id === id); return x.receipt ? "" : this.btn2(`join:${r.id}:${id}`, `${x.name} · ${this.date(x.at)}`); }).join("")}</span>` : kpEsc(this.t("so_none"))]), [1]) : ""}`, "kp_receipt_rule")}
      ${on ? this.part("acl_dispute", `<p><strong>${kpEsc(on.name)}</strong> · ${this.m(on.amount)}</p><div class="acl-form">${this.select("dreason", "of_credit_reason", Object.keys(CARD_PROGRAM.dispute.reasons).map((r) => [r, this.t(`kp_d_${r}`)]))}${this.money("damount", "of_col_amount", on.amount)}${this.proofs().length ? this.field("words", "kp_words", this.t("kp_eg_words")) : ""}</div>${this.acts(this.btn("disputeit", "of_send_open", "primary"), this.btn("dis:", "crl_cancel"))}`, "kp_dispute_rule") : ""}
      ${D.length ? this.part("cm_disputes", this.table(["kp_shop", "of_col_amount", "of_credit_reason", "of_col_state", "so_f_promo_to"], D.map((d) => [kpEsc(C.took.find((x) => x.id === d.took).name), this.m(d.amount), kpEsc(this.t(`kp_d_${d.reason}`)), kpEsc(this.t(d.state === "sent" ? "of_state_issued" : d.state === "won" ? "of_stage_won" : d.state === "lost" ? "of_stage_lost" : "of_state_draft")), kpEsc(this.date(d.last_day))]), [1])) : ""}
      ${this.part("iv_receipts", L.length ? this.table(["kp_shop", "acl_way_card", "of_col_amount", "of_doc_receipt", "acl_f_account", "of_col_action"], L.map(row), [2]) : this.none())}
      ${no.length ? this.part("kp_said_no", this.table(["kp_shop", "acl_way_card", "of_col_amount", "cs_col_reasons"], no.map((h) => [kpEsc(h.ask.name), this.shown(h.ask.card), this.m(h.ask.amount), kpEsc(this.why(h.why))]), [2])) : ""}`;
    }
    btn2(act, text) { return `<button class="link" data-act="of:kp:${kpEsc(act)}">${kpEsc(text)}</button>`; }
    proofs() { return CARD_PROGRAM.dispute.reasons[(this.f["dreason"] ?? "not_mine")] ?? []; }
    role() { return this.C.shop.people.find((p) => p.id === this.who)?.role ?? "holder"; }
    accounts(x) { return `<select data-in="of:kp:code:${kpEsc(x.id)}" aria-label="${kpEsc(`${this.t("acl_f_account")}: ${x.name}`)}"><option value="">–</option>${KP_ACCOUNTS.map((a) => `<option value="${a}"${x.code === a ? " selected" : ""}>${a} · ${kpEsc(this.t(`of_acct_${a}`))}</option>`).join("")}</select>`; }
    // ---- rules ------------------------------------------------------------------------------------------------------------------------
    rulesOf() {
        const F = this.f, was = F["rc"] ? this.C.card(F["rc"])?.rules ?? {} : this.C.rules, r = { ...was };
        for (const k of ["each", "day", "week", "month", "ways", "countries", "from_min", "to_min", "mccs"])
            delete r[k]; // what this page does not show stays as it was
        for (const [k, f] of [["each", "each"], ["day", "day"], ["week", "week"], ["month", "month"]]) {
            const n = this.maybe(f);
            if (n === undefined)
                continue;
            if (!(n > 0))
                return null;
            r[k] = n;
        }
        const ways = CARD_PROGRAM.ways.filter((w) => F[`w_${w}`] === "1");
        if (ways.length < 3 || ways.includes("cash"))
            r.ways = ways;
        const land = asciiDigits(F["lands"] ?? "").toUpperCase().split(/[\s,;]+/).filter(Boolean);
        if (land.some((x) => !/^[A-Z]{2}$/.test(x)))
            return null;
        if (land.length)
            r.countries = land;
        const kinds = asciiDigits(F["mccs"] ?? "").split(/[\s,;]+/).filter(Boolean);
        if (kinds.some((x) => !/^\d{4}$/.test(x)))
            return null;
        if (kinds.length)
            r.mccs = kinds;
        const h = asciiDigits((F["hours"] ?? "").trim());
        if (h) {
            const H = /^(\d{1,2})\s*[-–]\s*(\d{1,2})$/.exec(h);
            if (!H || Number(H[1]) > 23 || Number(H[2]) > 24 || H[1] === H[2])
                return null;
            r.from_min = Number(H[1]) * 60;
            r.to_min = Number(H[2]) * 60;
        }
        return r;
    }
    fill() { const c = this.C.card(this.f["rc"] ?? ""), F = this.f, r = c ? c.rules : this.C.rules, p = (n) => (n === undefined ? "" : this.plain(n)); F["each"] = p(r.each); F["day"] = p(r.day); F["week"] = p(r.week); F["month"] = p(r.month); for (const w of CARD_PROGRAM.ways)
        F[`w_${w}`] = (r.ways ? r.ways.includes(w) : w !== "cash") ? "1" : ""; F["lands"] = (r.countries ?? []).join(", "); F["mccs"] = (r.mccs ?? []).join(", "); F["hours"] = r.from_min === undefined ? "" : `${r.from_min / 60}-${(r.to_min ?? 1440) / 60}`; F["filled"] = F["rc"] || "all"; this.tried = null; }
    rulesPage() {
        const L = this.mine().filter((c) => c.state !== "closed"), opts = [["", this.t("kp_all_cards")], ...L.map((c) => [c.id, this.label(c)])], pick = this.select("rc", "acl_way_card", opts);
        if (this.f["filled"] !== (this.f["rc"] || "all"))
            this.fill();
        const F = this.f, T = this.tried, eg = this.dec ? 10_000 : 25_000;
        return this.part("of_page_kp_rules", `<div class="acl-form">${pick}</div><div class="acl-form">${this.money("each", "kp_f_each", eg)}${this.money("day", "kp_f_day", eg * 2)}${this.money("week", "kp_f_week", eg * 5)}${this.money("month", "kp_f_month", eg * 10)}${this.field("lands", "crl_f_country", "FR, KE")}${this.field("hours", "tl_f_hours", "8-20", "numeric")}${this.field("mccs", "ex_f_category", "5812, 4511", "numeric")}</div><fieldset class="of-field kp-ways"><legend>${kpEsc(this.t("kp_f_ways"))}</legend><div class="acl-acts">${CARD_PROGRAM.ways.map((w) => `<label><input type="checkbox" data-act="of:kp:way:${w}"${F[`w_${w}`] === "1" ? " checked" : ""}> ${kpEsc(this.t(KP_WAY[w]))}</label>`).join("")}</div></fieldset>${this.acts(this.btn("rules", "acl_save", "primary"), F["rc"] ? this.btn("try", "kp_try") : "")}
      ${T ? `<p>${kpEsc(this.t("kp_tried", { n: T.refused.length, of: T.seen }))}</p>${T.refused.length ? this.table(["kp_shop", "of_col_amount", "cs_col_reasons"], T.refused.map((x) => { const a = this.C.holds.find((h) => h.ask.id === x.ask).ask; return [kpEsc(a.name), this.m(a.amount), kpEsc(this.why(x.why))]; }), [1]) : ""}` : ""}`, "kp_rules_rule");
    }
    // ---- regular payments, and the file -----------------------------------------------------------------------------------------------
    plansPage() {
        const C = this.C, S = new Set(this.mine().map((c) => c.id)), L = C.regular().filter((x) => S.has(x.card)), year = L.reduce((a, x) => a + (C.card(x.card).stopped.includes(x.merchant) ? 0 : x.a_year), 0);
        return `<p class="note">${kpEsc(this.t("kp_plans_rule"))}</p>${L.length ? `<div class="acl-cards"><div class="acl-card"><span>${kpEsc(this.t("kp_a_year"))}</span><strong>${this.m(year)}</strong></div></div>${this.table(["kp_shop", "acl_way_card", "of_col_amount", "bu_col_next", "kp_a_year", "of_col_action"], L.map((x) => { const off = C.card(x.card).stopped.includes(x.merchant); return [`<strong>${kpEsc(x.name)}</strong>${x.rose ? `<br><span class="note">${kpEsc(`${this.t("kp_rose")} + ${this.c.money(x.rose, this.cur)}`)}</span>` : ""}`, this.shown(x.card), this.m(x.amount), off ? "–" : kpEsc(this.date(x.next)), off ? "–" : this.m(x.a_year), off ? kpEsc(this.t("ag_state_stopped")) : this.btn(`stop:${x.card}:${x.merchant}`, "ag_stop", "link", x.name)]; }), [2, 4])}` : this.none()}`;
    }
    filePage() {
        const C = this.C, days = [...new Set(C.took.map((x) => Math.floor(x.at / KP_DAY)))].sort((a, b) => b - a), D = days.map((d) => [String(d), this.date(d * KP_DAY)]), d = Number(this.f["jday"] ?? days[0] ?? 0) * KP_DAY, J = C.journal(d, KP_CLEARING, KP_FEES), s = this.seen;
        return `${this.part("acl_f_jno", days.length ? `<div class="acl-form">${this.select("jday", "sc_f_day", D)}</div>${J.lines.length ? this.table(["acl_f_account", "acl_col_debit", "acl_col_credit"], J.lines.map((l) => [`${l.account} · ${kpEsc(this.t(`of_acct_${l.account}`))}`, l.debit ? this.m(l.debit) : "", l.credit ? this.m(l.credit) : ""]), [1, 2]) : ""}${J.without.length ? `<p class="note">${kpEsc(this.t("kp_without", { n: J.without.length }))}</p>${this.acts(this.btn("go:kp_pays", "of_page_kp_pays"))}` : ""}` : this.none(), "kp_journal_rule")}
      ${this.part("kp_file", `<label class="of-field" for="kp-file"><span>${kpEsc(this.t("kp_file_rows"))}</span><textarea id="kp-file" rows="5" data-in="of:kp:f:file" placeholder="${kpEsc(this.t("of_grid_eg", { x: `t1;${this.plain(1_250)};0` }))}">${kpEsc(this.f["file"] ?? "")}</textarea></label>${this.acts(this.btn("check", "kp_compare", "primary"), this.sampleOn ? this.btn("samplefile", "so_load_sample") : "")}
        ${s ? `${noticeHtml(this.t, s.agrees ? { level: "success", text: this.t("kp_agrees", { x: this.c.money(s.file, this.cur) }) } : { level: "warning", text: this.t("kp_differs"), how: this.t("kp_differs_how") })}${s.agrees ? "" : this.table(["acl_f_ref", "ln_please_check"], [...s.not_here.map((x) => [x, "kp_only_file"]), ...s.not_in_file.map((x) => [x, "kp_only_here"]), ...s.differ.map((x) => [x.id, "acl_icr_wrong_amount"]), ...s.twice.map((x) => [x, "kp_m_twice"])].map(([x, w]) => [`<bdi>${kpEsc(x)}</bdi>`, kpEsc(this.t(w))]))}` : ""}`, "kp_file_rule")}`;
    }
    // ---- a labelled sample ------------------------------------------------------------------------------------------------------------
    loadSample() {
        this.reset();
        this.E = null;
        const C = this.C, u = 10 ** this.dec * (this.dec ? 1 : 500), now = this.at(), T = (k) => this.t(k), day = (d) => now + d * KP_DAY;
        this.sampleOn = true;
        C.money[this.cur] = 8_000 * u;
        C.budgets.push({ id: "b1", name: T("c3_area_marketing"), owner: "u-jean", month: 3_000 * u, rules: {}, extra: {} }, { id: "b2", name: T("of_dept_shop"), owner: "u-owner", month: 1_500 * u, rules: {}, extra: {} });
        const card = (id, last4, name, holder, kind, budget, life, rules = {}) => { C.cards.push({ id, last4, name, holder, kind, budget, currency: this.cur, rules: { life, ...rules }, state: "active", tokens: [], made: day(-90), stopped: [], ...(kind === "subscription" ? { first_only: true } : {}) }); };
        card("k1", "4821", T("ex_sample_card"), "u-amina", "team", "b1", 2_000 * u, { each: 400 * u });
        card("k2", "7730", T("rv_sample_subscription"), "u-owner", "subscription", "b2", 1_200 * u);
        card("k3", "1067", T("c3_area_marketing"), "u-jean", "general", "b1", 2_500 * u);
        const pay = (c, d, n, name, mcc, way = "online", took = n) => { const id = `t${++this.n}`; C.decide({ id: `a${id}`, card: c, amount: n, merchant: name, name: T(name), mcc, country: "FR", way, at: day(d) }); C.clear({ id, ask: `a${id}`, card: c, amount: took, at: day(d), merchant: name, name: T(name), mcc }); return id; };
        for (const [d, n] of [[-61, 39], [-31, 39], [0, 45]])
            pay("k2", d, n * u, "rv_sample_subscription", "5734");
        const a = pay("k1", -1, 86 * u, "kp_eg_shop", "5812", "shop", 95 * u);
        pay("k1", 0, 24 * u, "kp_s_paper", "5943", "shop");
        pay("k1", 0, 24 * u, "kp_s_paper", "5943", "shop");
        pay("k3", 0, 310 * u, "kp_s_hotel", "7011");
        C.receipt({ id: "r1", amount: 24 * u, at: now, name: T("kp_s_paper"), by: "u-amina" });
        C.code(a, "6330", "u-owner");
        C.decide({ id: "no1", card: "k1", amount: 520 * u, merchant: "x", name: T("kp_s_phone"), mcc: "5732", country: "FR", way: "online", at: now });
        C.decide({ id: "q1", card: "k3", amount: 75 * u, merchant: "y", name: T("kp_s_phone"), mcc: "5732", country: "FR", way: "online", at: now, score: 700 });
        C.wallet("k1", "w1", `${T("of_field_phone")} 1`);
        C.wallet("k1", "w2", `${T("of_field_phone")} 2`);
        C.ask({ by: "u-amina", holder: "u-amina", kind: "task", name: T("ex_sample_trip"), budget: "b1", life: 350 * u, why: T("ex_hint_title"), until: day(3), uses: 1, rules: { mccs: ["4511"] } });
        C.askMore("b2", 400 * u, "u-amina", T("ex_hint_title"));
    }
    // ---- acts -------------------------------------------------------------------------------------------------------------------------
    act(a) {
        if (!a.startsWith("of:kp:"))
            return false;
        const [, , k = "", v = "", x = ""] = a.split(":"), C = this.C, F = this.f, by = this.who, wipe = (...q) => { for (const y of q)
            F[y] = ""; };
        this.note = null;
        if (k === "go") {
            this.jump = v;
            return true;
        }
        if (k === "sample") {
            this.loadSample();
            return true;
        }
        if (k === "freeze")
            this.said(C.freeze(v, by));
        else if (k === "thaw")
            this.said(C.thaw(v, by));
        else if (k === "mine" || k === "notme")
            this.said(C.mine(v, by, k === "mine"));
        else if (k === "new") {
            if (!this.sampleOn)
                this.note = { ok: false, text: this.t("kp_y_issuer") };
            else
                this.said(C.replace(v, by, { card: `n${++this.n}`, last4: String(2_000 + this.n) }), "acl_ok_kept");
        }
        else if (k === "budget") {
            const n = this.amount(F["bmonth"]), name = (F["bname"] ?? "").trim();
            if (!name || C.budgets.some((b) => b.name === name))
                this.note = { ok: false, text: this.t("crl_why_name") };
            else if (!(n > 0))
                this.note = { ok: false, text: this.t("acl_why_amount") };
            else if (this.role() === "holder")
                this.note = { ok: false, text: this.t("iv_why_role") };
            else {
                C.budgets.push({ id: `b${C.budgets.length + 1}`, name, owner: by, month: n, rules: {}, extra: {} });
                wipe("bname", "bmonth");
                this.note = { ok: true, text: this.t("acl_ok_kept") };
            }
        }
        else if (k === "ask") {
            const kind = (F["kind"] ?? "general"), u = asciiDigits((F["until"] ?? "").trim()), until = /^\d{4}-\d{2}-\d{2}$/.test(u) ? (dayNumber(u) + 1) * KP_DAY : undefined;
            if (this.said(C.ask({ by, holder: F["holder"] ?? by, kind, name: F["name"] ?? "", budget: F["budget"] ?? "", life: this.amount(F["life"]), why: F["why"] ?? "", ...(kind === "task" ? { ...(until ? { until } : {}), uses: parseAmount(asciiDigits(F["uses"] ?? ""), 0) ?? NaN, rules: (F["shop"] ?? "").trim() ? { merchants: [F["shop"].trim()] } : {} } : {}), ...(kind === "bill" && (F["bill"] ?? "").trim() ? { bill: F["bill"].trim() } : {}) }), "acl_ok_waits"))
                wipe("name", "life", "why", "until", "uses", "shop", "bill");
        }
        else if (k === "yes")
            this.said(C.approve(v, by));
        else if (k === "no")
            this.said(C.refuse(v, by, this.t("wh_n_refuse")));
        else if (k === "made")
            this.said(C.made(v, { ok: true, card: `m${++this.n}`, last4: String(3_000 + this.n), currency: this.cur }));
        else if (k === "more") {
            if (this.said(C.askMore(F["mb"] ?? "", this.amount(F["mamount"]), by, F["mwhy"] ?? ""), "acl_ok_waits"))
                wipe("mamount", "mwhy");
        }
        else if (k === "myes" || k === "mno")
            this.said(C.answerMore(v, by, k === "myes"));
        else if (k === "receipt") {
            const d = asciiDigits((F["rday"] ?? "").trim() || this.c.today);
            if (!/^\d{4}-\d{2}-\d{2}$/.test(d))
                this.note = { ok: false, text: this.t("cf_why_day") };
            else {
                const r = C.receipt({ id: `r${C.receipts.length + 10}`, amount: this.amount(F["ramount"]), at: dayNumber(d) * KP_DAY + 43_200, name: F["rname"] ?? "", by });
                if (this.said(r, r.took ? "kp_ok_joined" : "kp_ok_choose"))
                    wipe("rname", "ramount", "rday");
            }
        }
        else if (k === "join")
            this.said(C.join(v, x, by), "kp_ok_joined");
        else if (k === "dis") {
            F["dis"] = v;
            wipe("damount");
        }
        else if (k === "disputeit") {
            const on = C.took.find((y) => y.id === F["dis"]);
            if (on) {
                const need = this.proofs();
                if (need.length && !(F["words"] ?? "").trim())
                    this.note = { ok: false, text: this.t("ag_why_reason") };
                else {
                    const r = C.dispute(on.id, this.maybe("damount") ?? on.amount, (F["dreason"] ?? "not_mine"), by);
                    if (this.said(r, "kp_ok_dispute")) {
                        for (const p of need)
                            C.proof(r.id, p, F["words"]);
                        C.send(r.id);
                        F["dis"] = "";
                        F["words"] = "";
                    }
                }
            }
        }
        else if (k === "way")
            F[`w_${v}`] = F[`w_${v}`] === "1" ? "" : "1";
        else if (k === "rules" || k === "try") {
            const r = this.rulesOf();
            if (!r)
                this.note = { ok: false, text: this.t("kp_why_rules") };
            else if (k === "try")
                this.tried = C.tryRules(F["rc"] ?? "", r, 30);
            else if (F["rc"])
                this.said(C.change(F["rc"], r, by));
            else if (this.role() === "manager" || this.role() === "owner") {
                C.rules = r;
                this.note = { ok: true, text: this.t("acl_ok_kept") };
            }
            else
                this.note = { ok: false, text: this.t("iv_why_role") };
        }
        else if (k === "walletoff")
            this.said(C.walletOff(v, x, by), "ag_ok_stopped");
        else if (k === "stop")
            this.said(C.stop(v, a.split(":").slice(4).join(":"), by), "ag_ok_stopped");
        else if (k === "samplefile") {
            F["file"] = C.took.map((y, i) => `${y.id};${this.plain(i ? y.amount : y.amount + 1)};${this.plain(y.fee)}`).join("\n");
            this.seen = null;
        }
        else if (k === "check") {
            const L = (F["file"] ?? "").split("\n").map((l) => l.trim()).filter(Boolean).map((l) => l.split(/[;\t]/)), R = L.map((p) => ({ id: (p[0] ?? "").trim(), amount: this.amount(p[1]), fee: (p[2] ?? "").trim() ? this.amount(p[2]) : 0 }));
            if (!R.length || R.some((r) => !r.id || !Number.isSafeInteger(r.amount) || !Number.isSafeInteger(r.fee))) {
                this.note = { ok: false, text: this.t("kp_why_file") };
                this.seen = null;
            }
            else
                this.seen = C.check(R, -Infinity, Infinity);
        }
        else
            return false;
        return true;
    }
    input(key, value) {
        if (!key.startsWith("of:kp:"))
            return false;
        const k = key.slice(6);
        if (k === "who") {
            this.who = value;
            this.note = null;
            return true;
        }
        if (k.startsWith("code:")) {
            this.said(this.C.code(k.slice(5), value, this.who));
            return true;
        }
        if (k.startsWith("f:")) {
            const f = k.slice(2);
            this.f[f] = value;
            return ["kind", "rc", "jday", "dreason"].includes(f);
        }
        return false;
    }
}
