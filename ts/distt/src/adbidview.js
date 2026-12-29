import { AD_LEARN, AD_MONEY, adCheaper, adHints, adLearning, adMisses, adMoneyAsk, adMoneyWrong, adSendAt } from "./adchoices.js";
import { noticeHtml } from "./errorbox.js";
import { adAim } from "./addetail.js";
import { adDigits } from "./adwhere.js";
export const adBidNone = () => ({ how: "most", n: "", days: "", times: "3" });
const ABD_HOW = { most: "adp_bd_most", each: "adp_bd_each", top: "adp_bd_top", back: "adp_bd_back", profit: "adp_dp_how" };
const ABD_SAY = { each: "adp_bd_aim_h", top: "adp_bd_top_h", back: "adp_bd_aim_h", profit: "adp_dp_h" };
export class AdBidPage {
    h;
    /** A change of the running ad on the screen, not saved yet. */
    edit = null;
    for = "";
    sure = false;
    constructor(h) {
        this.h = h;
    }
    /** What was typed, as the campaign asks it; a number that is not finished yet is 0 and so never sent. */
    ask(s, half = false) {
        const whole = (v) => { const x = adDigits(v).trim(); return /^\d{1,6}$/.test(x) ? Number(x) : 0; }, typed = s.how === "profit" ? whole(s.n) : s.how === "back" ? this.h.cents(s.n) : Math.max(0, this.h.cents(s.n)), n = half ? Math.max(1, typed) : typed;
        return { ...(s.how === "most" ? {} : { bid: { how: s.how, n } }), ...(s.days ? { often: { times: half ? Math.max(1, whole(s.times)) : whole(s.times), days: Number(s.days) } } : {}) };
    }
    /** The same the other way round, for a copy or a running ad. */
    static typed(a) { return { how: a.bid?.how ?? "most", n: a.bid?.n ? (a.bid.how === "profit" ? String(a.bid.n) : (a.bid.n / 100).toFixed(2)) : "", days: a.often ? String(a.often.days) : "", times: String(a.often?.times ?? 3) }; }
    back(L) { return [L.money(AD_MONEY.back[0]), L.money(AD_MONEY.back[1])]; }
    wrong(t, money, s, total, id = "adoBid") {
        const bad = adMoneyWrong(this.ask(s), Math.max(1, total)), [a, b] = s.how === "back" ? AD_MONEY.back : [1, Math.max(1, total)];
        return [...(bad.includes("bid") ? [{ field: `${id}N`, text: s.how === "profit" ? t("adp_bd_e_times", { a: 1, b: 100 }) : t("adp_bd_e_money", { a: money(a), b: money(b) }) }] : []), ...(bad.includes("often") ? [{ field: `${id}Times`, text: t("adp_bd_e_times", { a: AD_MONEY.times[0], b: AD_MONEY.times[1] }) }] : [])];
    }
    names(L, ps) { return new Intl.ListFormat(L.locale, { style: "long", type: "conjunction" }).format([...new Set(ps)].map((p) => (p === "lynkomni" ? "LynkOmni" : this.h.name(p)))); }
    /** The platforms that cannot keep to the goal, the bid or the number of times, and those that only aim at it. */
    note(L, s, goal = this.h.goal(), all = this.h.platforms(), who = { countries: this.h.lands() }) {
        const ask = adMoneyAsk({ goal, ...this.ask(s, true) }), w = { ...who, ...ask };
        if (!Object.keys(ask).length)
            return "";
        const no = all.filter((p) => adMisses(p, w, goal).some(([c]) => c in ask)), hint = all.filter((p) => !no.includes(p) && adHints(p, w, goal).some((c) => c in ask && !c.startsWith("bid_"))), line = (x) => `<p class="sv-note">${L.esc(x)}</p>`;
        return `${no.length ? line(L.t("adp_ch_no", { name: this.names(L, no) })) : ""}${hint.length ? line(L.t("adp_ch_hint", { name: this.names(L, hint) })) : ""}`;
    }
    /** What a sale may cost, beside the number while it is typed. */
    retell(L, s, id = "adoBid") { const n = typeof document === "undefined" ? null : document.getElementById(`${id}Left`); if (n)
        n.innerHTML = this.leftHtml(L, s); }
    redraw(L, s) { this.retell(L, s); const n = typeof document === "undefined" ? null : document.getElementById("adoCh_money"); if (n)
        n.innerHTML = this.note(L, s); }
    /** Which ways to bid any of these platforms has for this goal; what is chosen already always shows. */
    ways(goal, all, lands, s) { return AD_MONEY.bids.filter((b) => b === "most" || b === s.how || ((b !== "profit" || AD_MONEY.profit.goals.includes(goal)) && all.some((p) => !adMisses(p, { countries: lands, [b === "profit" ? "bid_each" : `bid_${b}`]: 1 }, goal).length))); }
    fields(L, s, goal, all, lands, k, id) {
        const { t, esc } = L, often = s.days || all.some((p) => !adMisses(p, { countries: lands, often: { times: 1, days: 1 } }, goal).length), opt = (v, on, word) => `<option value="${v}"${v === on ? " selected" : ""}>${esc(t(word))}</option>`;
        const box = (name, label, v, hint, mode) => `<label class="sv-field" for="${id}${name}"><span>${esc(label)}</span><input class="text" id="${id}${name}" data-in="adp:${k}_${name.toLowerCase()}" inputmode="${mode}" placeholder="${esc(hint)}" value="${esc(v)}" autocomplete="off"></label>`;
        return `<div class="ad-two"><label class="sv-field" for="${id}How"><span>${esc(t("adp_bd_title"))}</span><select id="${id}How" data-in="adp:${k}_how">${this.ways(goal, all, lands, s).map((b) => opt(b, s.how, ABD_HOW[b])).join("")}</select></label>${s.how === "most" ? "" : s.how === "profit" ? box("N", t("adp_dp_share"), s.n, "50", "numeric") : box("N", `${t(s.how === "each" ? "adp_r_each" : s.how === "top" ? "adp_bd_top" : "adp_bd_back_l", { n: L.money(100) })} ($)`, s.n, s.how === "back" ? "4.00" : "1.50", "decimal")}</div>${ABD_SAY[s.how] ? `<p class="sv-note">${esc(t(ABD_SAY[s.how]))}</p>` : ""}${s.how === "profit" ? `<div id="${id}Left" aria-live="polite">${this.leftHtml(L, s)}</div>` : ""}
      ${often ? `<div class="ad-two"><label class="sv-field" for="${id}Days"><span>${esc(t("adp_bd_often"))}</span><select id="${id}Days" data-in="adp:${k}_days">${opt("", s.days, "adp_bd_free")}${opt("1", s.days, "adp_bd_day")}${opt("7", s.days, "adp_bd_week")}</select></label>${s.days ? box("Times", t("adp_bd_times"), s.times, "3", "numeric") : ""}</div>` : ""}`;
    }
    /** What one sale leaves now, and so what one may cost; or how many sales are still needed. */
    leftHtml(L, s) {
        const m = this.h.left?.() ?? null, n = this.ask(s).bid?.n ?? 0, line = (x) => `<p class="sv-note">${L.esc(x)}</p>`;
        if (!m)
            return line(L.t("adp_dp_few", { n: new Intl.NumberFormat(L.locale).format(AD_MONEY.profit.least) }));
        const a = n >= 1 && n <= 100 ? adAim(m, n, 0, 0) : null;
        return m[0] <= 0 ? line(L.t("adp_w_no_profit")) : `${line(L.t("adp_dp_left", { n: L.money(Math.floor(m[0] / m[1])) }))}${a === null ? "" : line(L.t("adp_dp_may", { n: L.money(a) }))}`;
    }
    html(L, s) { return `${this.fields(L, s, this.h.goal(), this.h.platforms(), this.h.lands(), "o_bd", "adoBid")}<div id="adoCh_money" aria-live="polite">${this.note(L, s)}</div>`; }
    static input(s, w, v) { const k = w.slice(w.lastIndexOf("_") + 1); if (k === "how") {
        s.how = v;
        s.n = "";
        return "redraw";
    } if (k === "days") {
        s.days = v;
        return "redraw";
    } if (k === "n")
        s.n = v;
    else if (k === "times")
        s.times = v; return "typed"; }
    // ---- a running ad
    facts(L, a) {
        const { t } = L, num = (n) => new Intl.NumberFormat(L.locale).format(n);
        return [...(a.bid && a.bid.how !== "most" ? [["adp_bd_title", `${t(ABD_HOW[a.bid.how])}: ${a.bid.how === "profit" ? new Intl.NumberFormat(L.locale, { style: "percent" }).format(a.bid.n / 100) : L.money(a.bid.n)}`]] : []), ...(a.often ? [["adp_bd_often", `${t(a.often.days === 1 ? "adp_bd_day" : "adp_bd_week")}: ${num(a.often.times)}`]] : [])];
    }
    since(r, k) { const [at, base] = r.at[k] ?? [this.h.now(), 0]; return [Math.max(0, (r.results[k] ?? 0) - base), at]; }
    /** How far a platform is with its learning, in one line. */
    learning(L, r, k) {
        const [n, at] = this.since(r, k), [s, left] = adLearning(this.h.of(k), n, Math.floor((this.h.now() - at) / 86_400)), num = (x) => new Intl.NumberFormat(L.locale).format(x);
        return s === "learning" ? (left === null ? L.t("adp_bd_learn0") : L.t("adp_bd_learning", { n: num(left) })) : s === "few" ? L.t("adp_bd_few", { n: num(left) }) : "";
    }
    /** When a change that starts the learning again goes out here: with the last platform that has begun to learn. */
    when(r) { const now = this.h.now(); return Math.max(now, ...r.live.filter((k) => Object.hasOwn(AD_LEARN.platforms, this.h.of(k))).map((k) => { const [n, at] = this.since(r, k); return adSendAt(n, at, now); })); }
    warned(r) { return r.live.filter((k) => Object.hasOwn(AD_LEARN.platforms, this.h.of(k)) && this.since(r, k)[0] > 0).map(this.h.of); }
    /** The platforms that would stop with this change. */
    stops(r, a) { return r.live.filter((k) => adMisses(this.h.of(k), { ...r.who(k), ...adMoneyAsk({ goal: r.goal, ...a }) }, r.goal).length); }
    take(r) { if (this.for !== r.id || !this.edit) {
        this.for = r.id;
        this.edit = AdBidPage.typed(r.ask);
        this.sure = false;
    } return this.edit; }
    runHtml(L, r) {
        const { t, esc } = L, out = [...new Set(r.live.map(this.h.of))].filter((p) => p !== "lynkomni"), btn = (act, word, main = false) => `<button type="button" class="${main ? L.btn.primary : L.btn.secondary}" data-act="adp:${act}">${esc(t(word))}</button>`;
        if (!out.length)
            return "";
        const s = this.take(r), a = this.ask(s, true), warn = this.warned(r), w = r.wait, stops = this.sure ? this.stops(r, a) : [], lands = r.who(r.live[0])["countries"] ?? [], at = w ? new Intl.DateTimeFormat(L.locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(w.at * 1000)) : "";
        return `${w ? `${noticeHtml(t, { level: "info", text: `${t("adp_bd_wait", { n: at })}${w.budget ? ` ${t("adp_all")}: ${L.money(w.budget)}` : ""}` })}<p class="sv-btns">${btn("o_bd_now", "adp_bd_now")}</p>` : ""}${this.fields(L, s, r.goal, out, lands, "o_bdr", "adoRun")}
      ${warn.length ? `<p class="sv-note">${esc(t("adp_bd_warn", { name: this.names(L, warn), n: new Intl.NumberFormat(L.locale, { style: "percent" }).format(AD_LEARN.budget_pct / 100) }))}</p>` : ""}
      ${stops.length ? `${noticeHtml(t, { level: "warning", text: t("adp_bd_stops", { name: this.names(L, stops.map(this.h.of)) }) })}<p class="sv-btns">${btn("o_bd_yes", "adp_bd_yes", true)}${btn("o_bd_back", "adp_c_no")}</p>` : `<p class="sv-btns">${btn("o_bd_save", "adp_save")}</p>`}`;
    }
    /** Whether a change may wait for the others: what costs less never does. */
    waits(r, a) { const at = this.when(r); return adCheaper(r.ask, a) || at <= this.h.now() ? 0 : at; }
}
