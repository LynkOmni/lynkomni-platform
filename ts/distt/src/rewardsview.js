/** LynkRewards for the business (SERVICES UPDATE 67.4, build section 7; Business app and browser at /loyalty): the shop's own programme,
 *  points at the till, and the members. The rules are ts/src/rewardslive.ts; a member joins only with their own yes, so members are never
 *  brought in from a list. Words: web/rewards (prefix rw_); acts and typing: of:rw:… */
import { asciiDigits } from "./codefield.js";
import { DataGrid } from "./datagrid.js";
import { parseAmount } from "./enterprise.js";
import { noticeHtml } from "./errorbox.js";
import { rwDay, rwEsc, rwLang, rwSample, rwSay, rwWhy } from "./myrewards.js";
import { REWARDS_MOST } from "./rewards.generated.js";
import { LiveRewards, RW, rwBalance, rwExpiring } from "./rewardslive.js";
import { LiveOffers } from "./rewardoffers.js";
import { RewardsMore } from "./rewardsmore.js";
export const RW_PAGES = ["rw_programme", "rw_till", "rw_members", "rw_offers", "rw_results"];
const RV_STAFF = [["marie", "Marie", "owner"], ["jean", "Jean", "manager"], ["tom", "Tom", "cashier"]];
export class RewardsView {
    c;
    who = "marie";
    sampleOn = false;
    note = null;
    E = null;
    X = null;
    f = {};
    g = {};
    why = {};
    filled = false;
    no = 0;
    more;
    constructor(c) {
        this.c = c;
        this.more = new RewardsMore(this, () => this.O);
    }
    t = (k, v) => this.c.t(k, v);
    say = (s) => rwSay(this.c.t, s);
    staff = RV_STAFF;
    get today() { return this.c.today; }
    lang = () => rwLang(this.c.lang());
    get O() { return (this.X = this.X?.R === this.R ? this.X : new LiveOffers(this.R)); }
    get R() { return (this.E ??= new LiveRewards(REWARDS_MOST[this.c.tier?.() ?? "pro"] ?? null)); }
    get dec() { return new Intl.NumberFormat("en", { style: "currency", currency: this.c.currency() }).resolvedOptions().maximumFractionDigits ?? 2; }
    get unit() { return this.dec ? 10 ** this.dec : 100; }
    get role() { return RV_STAFF.find(([id]) => id === this.who)[2]; }
    get leads() { return this.role !== "cashier"; }
    day = (d) => rwDay(this.c.lang(), d);
    money = (n) => this.c.money(n, this.c.currency());
    amount(text) { return parseAmount(asciiDigits(text ?? ""), this.dec); }
    int(text) { return parseAmount(asciiDigits(text ?? ""), 0) ?? NaN; }
    plain(minor) { return this.dec ? (minor / 10 ** this.dec).toFixed(minor % 10 ** this.dec ? this.dec : 0) : String(minor); }
    reset() { this.note = null; this.f = {}; this.g = {}; this.why = {}; this.filled = false; }
    loadSample() { const s = rwSample(this.c.today, this.unit)[0]; this.E = s.R; this.X = s.O ?? null; this.reset(); this.sampleOn = true; }
    // ---- parts ------------------------------------------------------------------------------------------------------------------------
    btn(act, word, cls = "secondary", name = "") { return `<button class="${cls}" data-act="of:rw:${rwEsc(act)}"${name ? ` aria-label="${rwEsc(`${this.t(word)}: ${name}`)}"` : ""}>${rwEsc(this.t(word))}</button>`; }
    field(key, word, eg, mode = "decimal") { const cur = ["every", "total", "month", "year", "backpart"].includes(key) ? ` (${this.c.currency()})` : ""; return `<label class="of-field" for="rv-${key}"><span>${rwEsc(this.t(word) + cur)}</span><input id="rv-${key}" data-in="of:rw:f:${key}" inputmode="${mode}" autocomplete="off" data-draft value="${rwEsc(this.f[key] ?? "")}" placeholder="${rwEsc(this.t("rw_eg", { x: /^rw_/.test(eg) ? this.t(eg) : eg }))}"></label>`; }
    select(key, word, opts) { const v = (this.f[key] = opts.some(([a]) => a === this.f[key]) ? this.f[key] : opts[0]?.[0] ?? ""); return `<label class="of-field" for="rv-${key}"><span>${rwEsc(this.t(word))}</span><select id="rv-${key}" data-in="of:rw:f:${key}">${opts.map(([a, b]) => `<option value="${rwEsc(a)}"${a === v ? " selected" : ""}>${rwEsc(b)}</option>`).join("")}</select></label>`; }
    table(head, rows, num = []) { const h = head.map((x) => this.t(x)), n = (i) => (num.includes(i) ? ' class="of-num"' : ""); return `<div class="dg-wrap${h.length > 2 ? " acl-wrap acl-wide" : ""}"><table class="of-table${h.length > 2 ? " of-stack" : ""}"><thead><tr>${h.map((x, i) => `<th${n(i)}>${rwEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${n(i)} data-label="${rwEsc(h[i] ?? "")}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`; }
    part(title, body, rule = "") { return `<section class="of-form"><h2>${rwEsc(this.t(title))}</h2>${rule ? `<p class="note">${rwEsc(this.t(rule))}</p>` : ""}${body}</section>`; }
    said(r, word, v) { this.note = r.ok ? { ok: true, text: this.t(word, v) } : { ok: false, text: this.t(rwWhy(r.why)) }; return r.ok; }
    top(page) {
        const n = this.note;
        return `<h1>${rwEsc(this.t(`of_page_${page}`))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${rwEsc(this.t("rw_sample_on"))}</span></p>` : ""}<div class="acl-form"><label class="of-field acl-who" for="rvWho"><span>${rwEsc(this.t("acl_working_as"))}</span><select id="rvWho" data-in="of:rw:who">${RV_STAFF.map(([id, name, role]) => `<option value="${id}"${id === this.who ? " selected" : ""}>${rwEsc(`${name} · ${this.t(`rw_role_${role}`)}`)}</option>`).join("")}</select></label></div>${!n ? "" : noticeHtml(this.t, n.ok ? { level: "success", text: n.text } : { level: "error", text: n.text, how: this.t("rw_fix") })}${page === "rw_offers" || page === "rw_results" ? "" : `<p class="note">${rwEsc(this.t(`rw_rule_${page.slice(3)}`))}</p>`}`;
    }
    draw(page) { return page === "rw_programme" ? this.programmePage() : page === "rw_till" ? this.tillPage() : page === "rw_members" ? this.membersPage() : !this.started ? this.empty(page) : `${this.top(page)}${page === "rw_offers" ? this.more.offersPage() : this.more.resultsPage()}`; }
    get started() { return Object.keys(this.R.programme).length > 0; }
    empty(page) { return `${this.top(page)}<div class="of-empty"><p>${rwEsc(this.t("rw_empty"))}</p><div class="acl-acts">${this.btn("sample", "so_load_sample", "primary")}</div></div>`; }
    // ---- the programme ----------------------------------------------------------------------------------------------------------------
    grid(id) {
        const COLS = {
            lv: [{ key: "name", label: "rw_f_level", kind: "text", hint: "rw_s_silver" }, { key: "from", label: "rw_f_from", kind: "amount", eg: "100" }, { key: "bonus", label: "rw_f_bonus", kind: "amount", eg: "10" }],
            st: [{ key: "reward", label: "rw_f_reward", kind: "text", hint: "rw_s_coffee" }, { key: "need", label: "rw_f_need", kind: "amount", eg: "10" }, { key: "least", label: "rw_f_least", kind: "amount", eg: this.plain(3 * this.unit) }],
            re: [{ key: "name", label: "rw_f_reward", kind: "text", hint: "rw_s_cake" }, { key: "cost", label: "rw_f_cost", kind: "amount", eg: "200" }]
        };
        return (this.g[id] ??= new DataGrid(id, COLS[id], 1));
    }
    /** What is saved now, in the boxes, once. A sample's own words are shown in the reader's language and kept as they were unless changed. */
    fill() {
        if (this.filled)
            return;
        this.filled = true;
        const p = this.R.programme, pc = (bp) => String(bp / 100), put = (id, rows) => { const g = this.grid(id); if (rows.length)
            g.rows = rows;
        else
            g.reset(1); };
        this.f = { ...this.f, every: p.points ? this.plain(p.points.every) : "", give: p.points ? String(p.points.give) : "", months: String(p.points?.months ?? "none"), back: p.cashback_bp ? pc(p.cashback_bp) : "", gift: p.birthday_reward ? this.say(p.birthday_reward) : "", month: p.club?.month ? this.plain(p.club.month) : "", year: p.club?.year ? this.plain(p.club.year) : "" };
        put("lv", (p.levels ?? []).map((x) => ({ name: this.say(x.name), from: String(x.from), bonus: pc(x.bonus_bp) })));
        put("st", (p.stamps ?? []).map((x) => ({ reward: this.say(x.reward), need: String(x.need), least: this.plain(x.least), id: x.id })));
        put("re", (p.rewards ?? []).map((x) => ({ name: this.say(x.name), cost: String(x.cost), id: x.id })));
    }
    programmePage() {
        this.fill();
        const grid = (id) => this.grid(id).html(this.c.t, rwEsc, "of:rw:grid", this.why[id] ?? []);
        if (!this.leads)
            return `${this.top("rw_programme")}<p>${rwEsc(this.t("rw_why_role"))}</p>`;
        const now = this.started ? "" : `<div class="acl-acts">${this.btn("sample", "so_load_sample")}</div>`;
        return `${this.top("rw_programme")}${now}${this.part("rw_points", `<div class="acl-form">${this.field("every", "rw_f_every", this.plain(this.unit))}${this.field("give", "rw_f_give", "1", "numeric")}${this.select("months", "rw_f_months", [["none", this.t("rw_never")], ...RW.points.expire_months.map((n) => [String(n), this.t("rw_months_n", { n })])])}</div>`, "rw_points_rule")}
      ${this.part("rw_levels", grid("lv"), "rw_levels_rule")}${this.part("rw_stamps", grid("st"), "rw_stamps_rule")}${this.part("rw_rewards", grid("re"), "rw_rewards_rule")}
      ${this.part("rw_more", `<div class="acl-form">${this.field("back", "rw_f_back", "1")}${this.field("gift", "rw_f_gift", "rw_s_cake", "text")}${this.field("month", "rw_f_month_price", this.plain(5 * this.unit))}${this.field("year", "rw_f_year_price", this.plain(50 * this.unit))}</div>`, "rw_more_rule")}<div class="acl-acts">${this.btn("save", "rw_save_programme", "primary")}</div>`;
    }
    /** Every row that is wrong keeps its reason beside it; nothing is saved until the whole programme is right. */
    save() {
        if (!this.leads) {
            this.said({ ok: false, why: "role" }, "");
            return;
        }
        const old = this.R.programme, f = (k) => (this.f[k] ?? "").trim(), keep = (text, was) => was.find((x) => this.say(x) === text) ?? text, slug = (used, n) => { let i = 1; while (used.includes(`${n}${i}`))
            i += 1; used.push(`${n}${i}`); return `${n}${i}`; };
        const rows = (id, make) => { const out = [], why = [], g = this.grid(id); const all = g.filled(); for (const r of all) {
            const x = make(r);
            why.push(typeof x === "string" ? this.t(x) : null);
            if (typeof x !== "string")
                out.push(x);
        } if (all.length)
            g.rows = all;
        else
            g.reset(1); this.why[id] = why; return out; };
        const bad = (s) => `rw_why_${s}`, bp = (x) => { const t = (x ?? "").trim(); return t ? parseAmount(asciiDigits(t), 2) ?? NaN : 0; }, [lo, hi] = RW.stamps.need;
        const levels = rows("lv", (r) => { const from = this.int(r["from"]), b = bp(r["bonus"]), name = (r["name"] ?? "").trim(); return !name ? bad("empty") : !(from > 0) ? bad("number") : !(b >= 0 && b <= RW.levels.most_bonus_bp) ? bad("percent") : { name: keep(name, (old.levels ?? []).map((x) => x.name)), from, bonus_bp: b }; }).sort((a, b) => a.from - b.from);
        const ids = [...(old.stamps ?? []), ...(old.rewards ?? [])].map((x) => x.id), stamps = rows("st", (r) => { const need = this.int(r["need"]), least = (r["least"] ?? "").trim() ? this.amount(r["least"]) : 0, reward = (r["reward"] ?? "").trim(); return !reward ? bad("empty") : !(need >= lo && need <= hi) ? bad("need") : least === null || least < 0 ? bad("amount") : { id: r["id"] ?? slug(ids, "s"), need, least, reward: keep(reward, (old.stamps ?? []).map((x) => x.reward)) }; });
        const rewards = rows("re", (r) => { const cost = this.int(r["cost"]), name = (r["name"] ?? "").trim(); return !name ? bad("empty") : !(cost > 0) ? bad("number") : { id: r["id"] ?? slug(ids, "r"), name: keep(name, (old.rewards ?? []).map((x) => x.name)), cost }; });
        const wrong = Object.values(this.why).flat().filter(Boolean).length;
        if (wrong) {
            this.note = { ok: false, text: this.t("crl_rows_to_fix", { n: wrong }) };
            return;
        }
        const p = { ...(levels.length ? { levels } : {}), ...(stamps.length ? { stamps } : {}), ...(rewards.length ? { rewards } : {}) }, months = f("months"), back = bp(this.f["back"]), club = {};
        if (f("every") || f("give")) {
            const every = this.amount(f("every")), give = this.int(f("give"));
            if (!every || !(give > 0)) {
                this.said({ ok: false, why: "points" }, "");
                return;
            }
            p.points = { every, give, months: months === "none" ? null : Number(months) };
        }
        if (!(back >= 0)) {
            this.said({ ok: false, why: "cashback" }, "");
            return;
        }
        if (back)
            p.cashback_bp = back;
        if (f("gift"))
            p.birthday_reward = keep(f("gift"), old.birthday_reward ? [old.birthday_reward] : []);
        for (const k of ["month", "year"])
            if (f(k)) {
                const n = this.amount(f(k));
                if (!n || n < 0) {
                    this.said({ ok: false, why: "amount" }, "");
                    return;
                }
                club[k] = n;
            }
        if (club.month || club.year)
            p.club = club;
        if (!Object.keys(p).length) {
            this.said({ ok: false, why: "nothing" }, "");
            return;
        }
        if ((levels.length || rewards.length) && !p.points) {
            this.said({ ok: false, why: "points_first" }, "");
            return;
        }
        if (this.said(this.R.setProgramme(this.role, p), "rw_saved")) {
            this.why = {};
            this.filled = false;
        }
    }
    // ---- at the till ------------------------------------------------------------------------------------------------------------------
    people() { return [...this.R.members.values()].map((m) => [m.person, `${m.name} · ${m.id}`]).sort((a, b) => a[1].localeCompare(b[1], "en")); }
    tillPage() {
        const R = this.R;
        if (!this.started)
            return this.empty("rw_till");
        const ps = this.people(), join = this.joinPart();
        if (!ps.length)
            return `${this.top("rw_till")}<p class="note">${rwEsc(this.t("rw_no_members"))}</p>${join}`;
        const pick = this.select("who", "rw_f_who", ps), m = R.of(this.f["who"]), d = this.c.today, have = R.balance(m.person, d), lv = R.programme.levels ?? [], vs = R.mine(m.person, d), can = (R.programme.rewards ?? []).filter((r) => r.cost <= have), st = (R.programme.stamps ?? []).map((c) => this.t("rw_stamps_of", { n: m.stamps[c.id] ?? 0, all: c.need, reward: this.say(c.reward) }));
        const sales = [...R.sales].filter(([, v]) => v.member === m.id).slice(-8).reverse().map(([k, v]) => [`<bdi>${rwEsc(k)}</bdi>`, rwEsc(this.day(v.day)), rwEsc(this.money(v.total)), String(v.points), v.back >= v.total ? rwEsc(this.t("rw_refunded")) : this.btn(`refund:${k}`, "rw_refund", "link", k)]);
        return `${this.top("rw_till")}<div class="acl-form">${pick}</div><section class="of-form"><h2 data-names="off"><bdi>${rwEsc(m.name)}</bdi></h2><p><strong>${rwEsc(this.t("rw_points_n", { n: have }))}</strong>${m.level >= 0 ? ` · ${rwEsc(this.say(lv[m.level].name))}` : ""}</p>${st.map((x) => `<p class="note">${rwEsc(x)}</p>`).join("")}</section>
      ${this.part("rw_sale", `<div class="acl-form">${this.field("total", "rw_f_total", this.plain(25 * this.unit))}${this.field("ref", "rw_f_ref", "R-1204", "text")}</div><div class="acl-acts">${this.btn("sale", "rw_sale_do", "primary")}</div>`, "rw_sale_rule")}
      ${vs.length ? this.part("rw_vouchers", this.table(["rw_f_reward", "rw_until_col", "of_col_action"], vs.map((v) => [`<strong>${rwEsc(this.say(v.what))}</strong> <bdi class="rw-code">${rwEsc(v.id)}</bdi>`, rwEsc(this.day(v.until)), this.btn(`use:${v.id}`, "rw_use", "link", `${this.say(v.what)} ${v.id}`)])), "rw_use_rule") : ""}
      ${can.length ? this.part("rw_can", this.table(["rw_f_reward", "rw_f_cost", "of_col_action"], can.map((r) => [rwEsc(this.say(r.name)), String(r.cost), this.btn(`redeem:${r.id}`, "rw_get", "link", this.say(r.name))]), [1])) : ""}
      ${sales.length ? this.part("rw_sales", `${this.table(["rw_f_ref", "of_col_date", "of_col_amount", "rw_col_points", "of_col_action"], sales, [2, 3])}<div class="acl-form">${this.field("backpart", "rw_f_backpart", this.plain(5 * this.unit))}</div>`, "rw_refund_rule") : ""}${join}`;
    }
    joinPart() { return this.part("rw_join", `<div class="acl-form">${this.field("name", "crl_f_name", "Grace", "text")}${this.select("yes", "rw_f_yes", [["no", this.t("rw_not_yet")], ["yes", this.t("rw_said_yes")]])}</div><div class="acl-acts">${this.btn("join", "rw_join", "primary")}</div>`, "rw_join_rule"); }
    // ---- members ----------------------------------------------------------------------------------------------------------------------
    membersPage() {
        const R = this.R;
        if (!this.started)
            return this.empty("rw_members");
        const d = this.c.today, all = [...R.members.values()], lv = R.programme.levels ?? [], sum = (g) => all.reduce((n, m) => n + g(m), 0), soon = sum((m) => Object.values(rwExpiring(m.lots, d)).reduce((a, b) => a + b, 0)), checks = R.checks.filter((c) => !c.settled);
        const rows = all.map((m) => [`<strong data-names="off"><bdi>${rwEsc(m.name)}</bdi></strong> <bdi class="rw-code">${rwEsc(m.id)}</bdi>`, String(rwBalance(m.lots, d)), rwEsc(m.level >= 0 ? this.say(lv[m.level].name) : "—"), rwEsc(this.day(m.since)), rwEsc(this.t(R.inClub(m.person, d) ? "rw_in_club" : "rw_not_club"))]);
        return `${this.top("rw_members")}${all.length ? this.table(["crl_f_name", "rw_col_points", "rw_f_level", "rw_col_since", "rw_club"], rows, [1]) : `<p class="note">${rwEsc(this.t("rw_no_members"))}</p>`}
      ${this.leads && checks.length ? this.part("rw_checks", this.table(["crl_f_name", "acl_f_reason", "rw_f_ref", "of_col_action"], checks.map((c) => [`<bdi>${rwEsc(R.members.get(c.member)?.name ?? "—")}</bdi>`, rwEsc(this.t(`rw_check_${c.why}`, { n: c.why === "many_friends" ? RW.referral.most_a_month : RW.watch.sales_a_day })), `<bdi>${rwEsc(c.sale)}</bdi>`, this.btn(`fine:${R.checks.indexOf(c)}`, "rw_fine", "link", c.sale)])), "rw_checks_rule") : ""}
      ${this.leads ? this.part("rw_figures", all.length < 5 ? `<p class="note">${rwEsc(this.t("rw_few_members"))}</p>` : `<ul class="rows"><li>${rwEsc(this.t("rw_fig_members", { n: all.length }))}</li><li>${rwEsc(this.t("rw_fig_points", { n: sum((m) => rwBalance(m.lots, d)) }))}</li><li>${rwEsc(this.t("rw_fig_soon", { n: soon, days: RW.points.tell_days }))}</li><li>${rwEsc(this.t("rw_fig_vouchers", { n: [...R.vouchers.values()].filter((v) => !v.used && v.until >= d).length }))}</li></ul>`) : ""}${this.joinPart()}`;
    }
    // ---- presses and typing -----------------------------------------------------------------------------------------------------------
    act(a) {
        if (!a.startsWith("of:rw:"))
            return false;
        const [k = "", ...rest] = a.slice(6).split(":"), v = rest.join(":"), R = this.R, d = this.c.today, who = this.f["who"] ?? "";
        if (k === "grid") {
            for (const g of Object.values(this.g))
                g.act(v);
            return true;
        }
        this.note = null;
        if (k === "m") {
            this.more.act(v);
            return true;
        }
        switch (k) {
            case "sample":
                this.loadSample();
                break;
            case "save":
                this.save();
                break;
            case "join": {
                const n = (this.f["name"] ?? "").trim();
                if (!n) {
                    this.said({ ok: false, why: "empty" }, "");
                    break;
                }
                const r = R.join(`p${R.members.size + 1}-${n}`, n, this.f["yes"] === "yes", d);
                if (this.said(r, "rw_joined", { name: n, id: r.id ?? "" })) {
                    this.f["who"] = R.members.get(r.id).person;
                    delete this.f["name"];
                    delete this.f["yes"];
                }
                break;
            }
            case "sale": {
                const n = this.amount(this.f["total"]);
                let ref = (this.f["ref"] ?? "").trim();
                if (!n || n < 0) {
                    this.said({ ok: false, why: "amount" }, "");
                    break;
                }
                if (!ref)
                    do
                        ref = `T-${String(++this.no).padStart(4, "0")}`;
                    while (R.sales.has(ref));
                if (R.sales.has(ref)) {
                    this.said({ ok: false, why: "twice" }, "");
                    break;
                }
                const g = this.O.sale(ref, who, n, d);
                if (!g)
                    break;
                delete this.f["total"];
                delete this.f["ref"];
                this.note = { ok: true, text: [this.t("rw_sold", { n: g.points }), g.offer ? this.t("rw_offer_used", { name: this.say(g.offer) }) : "", ...g.vouchers.map((x) => this.t("rw_full", { reward: this.say(R.vouchers.get(x).what) })), g.store_credit ? this.t("rw_credit", { money: this.money(g.store_credit) }) : ""].filter(Boolean).join(" ") };
                break;
            }
            case "refund": {
                const s = R.sales.get(v), part = (this.f["backpart"] ?? "").trim(), n = !s ? null : part ? this.amount(part) : s.total - s.back;
                if (!s || !n || n < 0 || n > s.total - s.back) {
                    this.said({ ok: false, why: "back" }, "");
                    break;
                }
                this.note = { ok: true, text: this.t("rw_took_back", { n: this.O.refund(v, n, d), sale: v }) };
                delete this.f["backpart"];
                break;
            }
            case "redeem":
                this.said(this.O.redeem(who, v, d), "rw_got");
                break;
            case "use": {
                const r = R.use(v, `till-${++this.no}`, d);
                this.said(r === "used" ? { ok: true } : { ok: false, why: "voucher" }, "rw_used");
                break;
            }
            case "fine": {
                const c = R.checks[Number(v)];
                if (!this.leads)
                    this.said({ ok: false, why: "role" }, "");
                else if (c) {
                    c.settled = true;
                    this.note = { ok: true, text: this.t("rw_saved") };
                }
                break;
            }
        }
        return true;
    }
    input(key, value) {
        if (!key.startsWith("of:rw:"))
            return false;
        const k = key.slice(6);
        if (k === "who") {
            if (RV_STAFF.some(([id]) => id === value)) {
                this.who = value;
                this.note = null;
            }
        }
        else if (k.startsWith("f:"))
            this.f[k.slice(2)] = value;
        else if (k.startsWith("grid:"))
            for (const g of Object.values(this.g))
                if (g.input(k.slice(5), value))
                    break;
        return true;
    }
}
