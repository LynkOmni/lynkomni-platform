/** LynkChat's CHAT pages for the team and its assistant (part 2; catalog/chat-world.v1.json 28 to 30, 42, 43 and 46): practice before an
 *  answer changes, coaching from real conversations, the business's own words with a check that a translation is exact, and work done
 *  inside the owner's limits. They add to ts/src/cwreach.ts and use only LynkChat's own engines (ts/src/chatteam.ts, chatassist.ts,
 *  chatexact.ts, chatdeal.ts). Words live in web/office (prefix cw_). */
import { checkMeaning, keepWords, moneyFor } from "./chatexact.js";
import { practise } from "./chatteam.js";
import { Plans } from "./chatdeal.js";
import { CHAT_WORLD } from "./chatworld.generated.js";
import { cwEsc } from "./cwview.js";
import { CwReach } from "./cwreach.js";
const CW_TEAM_ACTS = ["change", "unchange", "practise", "keep", "ownword", "dropword", "exact", "rate", "limits", "plan", "planyes", "planrun"], CW_PERSON = "Aline", CW_LANGS = CHAT_WORLD.languages;
/** One question written in the ways people really type it: with and without marks, in capitals, with spaces, the words turned round. */
export function cwWays(q) {
    const p = q.trim(), low = p.toLowerCase(), words = low.split(/\s+/);
    return [...new Set([p, `${p}?`, `${p} ?`, `${p}!`, `${p}...`, low, `${low}?`, p.toUpperCase(), `${p.toUpperCase()}?`, words.join("  "), [...words].reverse().join(" "), `${[...words].reverse().join(" ")}?`, `${p}. ${p}`, `- ${p}`, `"${p}"`])];
}
export class CwTeam extends CwReach {
    changed = new Map();
    outcome = null;
    own = [];
    exact = null;
    shownMoney = null;
    limit = { doors: ["order", "nudge"], most: null };
    plans_ = null;
    planId = "";
    more(page) { switch (page) {
        case "cht_practice": return this.practicePage();
        case "cht_coach": return this.coachPage();
        case "cht_words": return this.wordsPage();
        case "cht_doing": return this.doingPage();
        default: return super.more(page);
    } }
    lines_(rows) { return rows.map(([a, b]) => `<p>${cwEsc(a)}: <strong><bdi>${cwEsc(b)}</bdi></strong></p>`).join(""); }
    langName(l) { return CW_LANGS[l] ?? l; }
    langs() { return Object.keys(CW_LANGS).map((l) => [l, this.langName(l)]).sort((a, b) => Number(b[0] === this.c.lang()) - Number(a[0] === this.c.lang()) || a[1].localeCompare(b[1], this.c.lang())); }
    // ---- 43. practice before an answer changes ---------------------------------------------------------------------------------------
    cardsNow() { return (this.c.assistant?.().A.draft.cards ?? []).map((c) => this.changed.get(c.id) ?? c); }
    practicePage() {
        const cards = this.cardsNow();
        if (!cards.length)
            return `${this.top("cht_practice")}${this.section("ca_answers", `${this.none()}<div class="acl-acts"><button class="primary" data-act="of:go:cht_assistant">${cwEsc(this.t("of_page_cht_assistant"))}</button></div>`)}`;
        const c = cards.find((x) => x.id === this.f["pcard"]) ?? cards[0], langs = Object.keys(c.texts), l = langs.includes(this.f["plang"] ?? "") ? this.f["plang"] : langs[0], title = (id) => cards.find((x) => x.id === id)?.title ?? "", r = this.outcome;
        const form = `<div class="acl-form">${this.select("pcard", "ca_f_title", cards.map((x) => [x.id, x.title]))}${this.select("plang", "crl_f_lang", langs.map((x) => [x, this.langName(x)]))}</div>${this.lines_([[this.t("ca_f_ask"), c.texts[l].ask.join("; ")], [this.t("ca_f_answer"), c.texts[l].answer]])}<div class="acl-form">${this.field("pask", "ca_f_ask", this.t("ca_hint_ask"))}${this.field("panswer", "ca_f_answer", this.t("ca_hint_answer"))}</div><div class="acl-acts">${this.btn(`change:${c.id}:${l}`, "ex_add_line", "primary")}</div>`;
        const list = [...this.changed.values()].map((x) => [cwEsc(x.title), Object.entries(x.texts).map(([k, v]) => `<bdi lang="${cwEsc(k)}">${cwEsc(v.answer)}</bdi>`).join("<br>"), this.btn(`unchange:${x.id}`, "of_grid_remove_short", "link")]);
        const stopped = r ? [...r.stopped.map((s) => [cwEsc(title(s.card)), cwEsc(this.langName(s.lang)), `<bdi>${cwEsc(s.example)}</bdi>`]), ...r.differ.map((s) => [cwEsc(title(s.card)), cwEsc(this.langName(s.lang)), `${cwEsc(this.t("cw_differs"))}: <bdi>${cwEsc(s.value)}</bdi>`])] : [];
        const out = r ? this.section("of_page_cht_practice", `<p><strong>${cwEsc(this.t("cw_practised_n", { n: r.asked.toLocaleString(this.c.lang()), m: r.go.length, k: this.changed.size - r.go.length }))}</strong></p>${stopped.length ? this.table(["ca_f_title", "crl_f_lang", "pl_col_question"], stopped) : ""}${r.go.length ? `<div class="acl-acts">${this.btn("keep", "cw_keep", "primary")}</div>` : ""}`) : "";
        return `${this.top("cht_practice")}${this.section("cw_change_title", form)}${list.length ? this.section("cw_changed", `${this.table(["ca_f_title", "ca_f_answer", "of_col_action"], list)}<div class="acl-acts">${this.btn("practise", "cw_practise", "primary")}</div>`) : ""}${out}`;
    }
    /** The questions of a practice: every way each answer is asked, the team's own test questions, and what only a person may answer. */
    questions() {
        const A = this.c.assistant().A, seen = new Set(), out = [], put = (lang, text, expect) => { const k = `${lang}|${text}`; if (!seen.has(k)) {
            seen.add(k);
            out.push({ lang, text, expect });
        } };
        for (const t of A.draft.tests)
            put(t.lang, t.text, t.expect);
        for (const c of A.draft.cards)
            for (const [l, x] of Object.entries(c.texts))
                for (const q of x.ask)
                    for (const w of cwWays(q))
                        put(l, w, c.id);
        for (const c of this.changed.values())
            for (const [l, x] of Object.entries(c.texts))
                for (const q of x.ask)
                    for (const w of cwWays(q))
                        put(l, w, c.id);
        for (const [l, w] of Object.entries(A.draft.words))
            for (const q of [...w.person, ...w.topics])
                for (const x of cwWays(q))
                    put(l, x, "person");
        return out;
    }
    practiseNow() {
        const A = this.c.assistant?.().A;
        if (!A || !this.changed.size) {
            this.said({ ok: false, why: "missing" }, "");
            return true;
        }
        const all = [...this.changed.values()], r = practise(A.draft, all, this.questions());
        if (!r.ok) {
            this.said(r, "");
            return true;
        }
        const differ = [];
        for (const c of all) {
            const was = A.draft.cards.find((x) => x.id === c.id);
            for (const [l, x] of Object.entries(c.texts))
                if (x.answer !== was.texts[l]?.answer)
                    for (const [o, y] of Object.entries(c.texts))
                        if (o !== l) {
                            const e = checkMeaning(y.answer, o, x.answer, l);
                            if (!e.ok)
                                differ.push({ card: c.id, lang: l, value: e.ask.map((v) => `${v.value} ${v.unit}`.trim()).filter(Boolean).join(", ") });
                        }
        }
        const out = new Set(differ.map((d) => d.card));
        this.outcome = { ...r.result, go: r.result.go.filter((id) => !out.has(id)), differ };
        return true;
    }
    // ---- 46. coaching ------------------------------------------------------------------------------------------------------------------
    coachPage() {
        const I = this.c.inbox(), from = this.c.now() - 7 * 1440, waits = [], good = [];
        for (const c of I.convs) {
            const words = I.customerView(c.id), staff = words.filter((m) => !m.fromCustomer);
            for (const a of staff) {
                if (a.at < from)
                    continue;
                const first = words.find((m) => a.answers.includes(m.id));
                if (first && a.at > first.at)
                    waits.push([a.at - first.at, [...this.who(c).map(cwEsc), cwEsc(I.agent(a.author)?.name ?? "")]]);
            }
            if ((c.state === "solved" || c.state === "closed") && staff.length === 1 && staff[0].at >= from) {
                const q = words.find((m) => staff[0].answers.includes(m.id));
                if (q)
                    good.push([cwEsc(q.text), cwEsc(staff[0].text), cwEsc(I.agent(staff[0].author)?.name ?? "")]);
            }
        }
        const late = waits.sort((a, b) => b[0] - a[0]).slice(0, 5).map(([n, r]) => [...r, cwEsc(n.toLocaleString(this.c.lang()))]);
        return `${this.top("cht_coach")}${this.section("cw_good", good.length ? this.table(["pl_col_question", "dp_answer", "of_col_who"], good.slice(-5).reverse()) : this.none())}${this.section("cw_waited", late.length ? this.table(["of_customer", "ca_f_title", "of_col_who", "sn_f_minutes"], late, [3]) : this.none())}`;
    }
    // ---- 28 to 30. the business's own words, checked meaning, money -----------------------------------------------------------------------
    wordsPage() {
        const L = this.langs(), e = this.exact, m = this.shownMoney, KIND = { number: "of_ftype_number", date: "of_col_date", kept: "cw_own_words", unsure: "cw_unsure" };
        const rows = this.own.map((w, i) => [`<bdi>${cwEsc(w.word)}</bdi>`, Object.entries(w.to).map(([l, x]) => `${cwEsc(this.langName(l))}: <bdi lang="${cwEsc(l)}">${cwEsc(x)}</bdi>`).join("<br>") || cwEsc(this.t("cw_never_translated")), this.btn(`dropword:${i}`, "of_grid_remove_short", "link")]);
        const add = `<div class="acl-form">${this.field("oword", "cw_own_words", "Ubugari")}${this.select("olang", "crl_f_lang", L)}${this.field("oto", "cw_f_say", "Cassava paste")}</div><div class="acl-acts">${this.btn("ownword", "ex_add_line", "primary")}</div>`;
        const check = `<div class="acl-form">${this.field("eorig", "gw_fld_message", "500 mg, 2027-03-04")}${this.select("efrom", "acl_f_from", L)}${this.field("etrans", "cw_translation", "500 mg, 04/03/2027")}${this.select("eto", "acl_f_to", L)}</div><div class="acl-acts">${this.btn("exact", "fc_check", "primary")}</div>${e ? (e.ok ? `<p role="status"><strong>${cwEsc(this.t("cw_exact"))}</strong></p>` : `<p role="status"><strong>${cwEsc(this.t("cw_not_exact"))}</strong></p>${this.table(["of_col_type", "cw_differs"], e.ask.map((x) => [cwEsc(this.t(KIND[x.kind])), `<bdi>${cwEsc(`${x.value} ${x.unit}`.trim() || (this.f["etrans"] ?? ""))}</bdi>`]))}`) : ""}`;
        const money = `<div class="acl-form">${this.field("mamount", "of_col_amount", "45.00", "decimal")}${this.field("mcur", "gl_f_currency", "EUR")}${this.field("mrate", "iv_col_rate", "0.92", "decimal")}</div><div class="acl-acts">${this.btn("rate", "sc_show", "primary")}</div>${m ? this.lines_([[this.t("of_col_amount"), m.original], ...(m.about ? [[this.t("cw_about"), m.about]] : [])]) : ""}`;
        return `${this.top("cht_words")}${this.section("cw_own_words", (rows.length ? this.table(["cw_own_words", "cw_f_say", "of_col_action"], rows) : this.none()) + add)}${this.section("cw_check_translation", check)}${this.section("cw_money_title", money)}`;
    }
    /** A decimal typed by hand as a fraction of whole numbers, never a float. */
    static fraction(s) { const m = /^(\d{1,7})(?:[.,](\d{1,6}))?$/.exec(s.trim()); if (!m)
        return null; const d = m[2] ?? "", num = Number(m[1] + d); return num > 0 ? { num, den: 10 ** d.length } : null; }
    digits(c) { return new Intl.NumberFormat("en", { style: "currency", currency: c }).resolvedOptions().maximumFractionDigits ?? 2; }
    // ---- 42. the assistant finishes work ---------------------------------------------------------------------------------------------------
    /** Every step works on LynkChat's own shelf and reminders; a joined service hands in its own doors (ts/src/chatdoors.ts). */
    doors() {
        const order = {
            check: (a) => { const s = String(a["sku"]), n = Number(a["n"]), p = this.shelf.price(s); return p === null ? { ok: false, why: "missing", cents: 0, effect: "" } : this.shelf.free(s) < n ? { ok: false, why: "short", cents: 0, effect: "" } : { ok: true, cents: p * n, effect: `${n} × ${s}` }; },
            do: (key, a) => { const s = String(a["sku"]), n = Number(a["n"]), price = this.shelf.price(s); if (!this.shelf.take(key, [{ sku: s, quantity: n }]))
                return { ok: false, why: "short" }; const id = `or-${this.orders.length + 1}`; this.orders.push({ id, lines: [{ sku: s, quantity: n, price }], total: price * n }); return { ok: true, proof: id }; },
            undo: (key) => { this.shelf.give(key); this.orders.pop(); return true; },
        };
        const nudge = { check: () => ({ ok: true, cents: 0, effect: this.t("cw_remind") }), do: (key) => { const r = this.cards.remind(CW_PERSON, key, this.c.now() + 1440, this.c.now()); return { ok: r.ok, proof: r.id ?? "" }; } };
        return { order, nudge };
    }
    doingPage() {
        const yn = (on) => (on ? [["yes", this.t("acl_yes")], ["no", this.t("acl_no")]] : [["no", this.t("acl_no")], ["yes", this.t("acl_yes")]]), D = this.limit.doors, names = [...this.goods.keys()], p = this.plans_?.all.get(this.planId);
        const owner = `<div class="acl-form">${this.select("dorder", "cw_may_order", yn(D.includes("order")))}${this.select("dnudge", "cw_remind", yn(D.includes("nudge")))}${this.field("dmost", "cw_most", "100.00", "decimal")}</div><div class="acl-acts">${this.btn("limits", "acl_save")}</div>`;
        const form = names.length ? `<div class="acl-form">${this.select("dwhat", "of_item", names.map((n) => [n, n]))}${this.field("dcount", "of_quantity", "2", "numeric")}${this.select("dremind", "cw_remind", [["yes", this.t("acl_yes")], ["no", this.t("acl_no")]])}</div><div class="acl-acts">${this.btn("plan", "cw_show_plan", "primary")}</div>` : this.itemForm();
        const st = { waiting: "cw_st_open", yes: "acl_yes", done: "of_done", refused: "sc_f_refused", failed: "bu_p_failed", undone: "gl_ok_undone" }, rows = p?.steps.map((s, i) => [cwEsc(s.effect), cwEsc(this.c.money(s.cents)), cwEsc(this.t(st[s.state])), cwEsc(s.proof), s.state === "waiting" && p.state === "open" ? this.btn(`planyes:${i}`, "cw_yes", "link") : ""]) ?? [];
        return `${this.top("cht_doing")}${this.section("cw_owner_limits", owner)}${this.section("of_page_cht_doing", form)}${p ? this.section("cm_col_plan", `${this.table(["pl_f_step", "of_price", "of_col_state", "pt_col_proof", "of_col_action"], rows, [1])}<p><strong>${cwEsc(this.t("of_total"))}: ${cwEsc(this.c.money(p.total))}</strong></p>${p.state === "open" ? `<div class="acl-acts">${this.btn("planrun", "cw_do_it", "primary")}</div>` : ""}`) : ""}`;
    }
    /** Something to sell, for the pages that need it. */
    itemForm() { return `<div class="acl-form">${this.field("good", "of_item", this.t("cw_hint_what"))}${this.field("goodp", "of_price", "4.50", "decimal")}${this.field("goodn", "wh_col_in_stock", "10", "numeric")}</div><div class="acl-acts">${this.btn("item", "ex_add_line", "primary")}</div>`; }
    act(a) {
        if (!a.startsWith("of:cw:"))
            return false;
        const [, , k = "", v = "", w = ""] = a.split(":");
        if (!CW_TEAM_ACTS.includes(k))
            return super.act(a);
        const f = this.f, text = (n) => (f[n] ?? "").trim(), no = (why) => { this.said({ ok: false, why }, ""); return true; }, ok = (word) => { this.said({ ok: true }, word); return true; };
        this.note = null;
        if (k === "change") {
            const c = this.cardsNow().find((x) => x.id === v), x = c?.texts[w];
            if (!c || !x)
                return no("missing");
            const ask = text("pask").split(/[;；؛]/).map((q) => q.trim()).filter(Boolean), answer = text("panswer");
            if (!ask.length && !answer)
                return no("empty");
            this.changed.set(v, { ...c, texts: { ...c.texts, [w]: { ask: ask.length ? ask : x.ask, answer: answer || x.answer } } });
            f["pask"] = "";
            f["panswer"] = "";
            this.outcome = null;
            return ok("fw_ok_saved");
        }
        if (k === "unchange") {
            this.changed.delete(v);
            this.outcome = null;
            return true;
        }
        if (k === "practise")
            return this.practiseNow();
        if (k === "keep") {
            const as = this.c.assistant?.(), r = this.outcome;
            if (!as || !r)
                return no("missing");
            let n = 0;
            for (const id of r.go) {
                const c = this.changed.get(id);
                if (!c)
                    continue;
                const x = as.A.saveCard({ id, title: c.title, texts: c.texts, article: c.article?.id ?? null }, as.who, this.c.now());
                if (!x.ok)
                    return no(x.why ?? "");
                this.changed.delete(id);
                n++;
            }
            this.outcome = null;
            this.note = { ok: true, text: this.t("cw_ok_keep", { n }) };
            return true;
        }
        if (k === "ownword") {
            const word = text("oword"), to = text("oto"), l = f["olang"] ?? this.c.lang();
            if (!word)
                return no("empty");
            const had = this.own.find((x) => x.word === word) ?? (this.own.push({ word, to: {} }), this.own.at(-1));
            if (to)
                had.to[l] = to;
            f["oword"] = "";
            f["oto"] = "";
            return ok("fw_ok_saved");
        }
        if (k === "dropword") {
            this.own.splice(Number(v), 1);
            return true;
        }
        if (k === "exact") {
            const to = f["eto"] ?? this.c.lang(), t = text("etrans");
            let o = text("eorig");
            if (!o || !t) {
                this.exact = null;
                return no("empty");
            }
            const kept = keepWords(o, this.own, to);
            for (const x of [...kept].sort((p, q) => q.word.length - p.word.length))
                o = o.split(x.word).join(x.shown);
            this.exact = checkMeaning(o, f["efrom"] ?? this.c.lang(), t, to, kept.map((x) => x.shown));
            return true;
        }
        if (k === "rate") {
            const p = this.amount("mamount"), cur = text("mcur").toUpperCase(), r = CwTeam.fraction(text("mrate")), mine = this.c.currency();
            this.shownMoney = null;
            if (p < 0)
                return no("number");
            if (!/^[A-Z]{3}$/.test(cur))
                return no("currency");
            if (!r)
                return no("whole");
            const d = this.digits(mine), e = this.digits(cur), minor = Math.round(d < 2 ? p / 10 ** (2 - d) : p * 10 ** (d - 2));
            this.shownMoney = moneyFor(minor, mine, this.c.lang(), { currency: cur, num: r.num * 10 ** Math.max(0, e - d), den: r.den * 10 ** Math.max(0, d - e) });
            return true;
        }
        if (k === "limits") {
            const m = text("dmost") ? this.amount("dmost") : null;
            if (m !== null && m < 0)
                return no("number");
            this.limit = { doors: [["dorder", "order"], ["dnudge", "nudge"]].filter(([x, d]) => (f[x] ?? (this.limit.doors.includes(d) ? "yes" : "no")) === "yes").map(([, d]) => d), most: m };
            delete f["dorder"];
            delete f["dnudge"];
            this.plans_ = null;
            this.planId = "";
            return ok("fw_ok_saved");
        }
        if (k === "plan") {
            const n = this.count("dcount");
            if (n < 1)
                return no("whole");
            const what = f["dwhat"] ?? [...this.goods.keys()][0] ?? "", r = (this.plans_ ??= new Plans(this.doors(), this.limit)).make(CW_PERSON, what, [{ door: "order", args: { sku: what, n } }, ...((f["dremind"] ?? "yes") === "yes" ? [{ door: "nudge", args: {} }] : [])], null, this.c.now());
            if (r.ok) {
                this.planId = r.id;
                f["dcount"] = "";
            }
            else
                return no(r.why ?? "");
            return true;
        }
        if (k === "planyes") {
            this.said(this.plans_?.yes(this.planId, CW_PERSON, Number(v)) ?? { ok: false }, "fw_ok_saved");
            return true;
        }
        this.said(this.plans_?.run(this.planId, this.c.now()) ?? { ok: false }, "cw_ok_done");
        return true;
    }
}
