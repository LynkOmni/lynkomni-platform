/** People, planet and honest business on screen (LynkStock; catalog/sourcing.v1.json fair; ts/src/fairlive.ts). The business's page st_fair
 *  is drawn only here; the part a supplier has on its own page is ts/src/fairpage.ts. Words live in web/portal (prefix fr_), shared by both sides.
 *  The host binds data-act and data-in: of:fr:... for the business, `${prefix}fr:...` for the supplier. */
import { ACC_PEOPLE } from "./accview.js";
import { noticeHtml } from "./errorbox.js";
import { FAIR, LiveFair } from "./fairlive.js";
import { frAnswerWord, frEsc, frPlanWord } from "./fairpage.js";
import { dayNumber, fromDayNumber } from "./books.js";
export const FR_PAGES = ["st_fair"];
/** Sample document references, one for each question. */
const FR_DOCS = ["LODOC-2001-0001-5003", "LODOC-2001-0001-5011", "LODOC-2001-0001-5029", "LODOC-2001-0001-5037", "LODOC-2001-0001-5045", "LODOC-2001-0001-5052", "LODOC-2001-0001-5060", "LODOC-2001-0001-5078", "LODOC-2001-0001-5086", "LODOC-2001-0001-5094", "LODOC-2001-0001-5102", "LODOC-2001-0001-5110", "LODOC-2001-0001-5128"];
const frPct = (bp) => (bp === null ? "–" : `${Math.trunc(bp / 100)}%`);
export class FrView {
    c;
    who = "u-owner";
    open = "";
    note = null;
    f = {};
    sf = {};
    E = null;
    sampled = false;
    constructor(c) {
        this.c = c;
    }
    /** The questions over LynkStock's sourcing engine as it is now. */
    get fair() { const S = this.c.src(); if (!this.E || this.E.src !== S)
        this.E = new LiveFair(S); return this.E; }
    reset() { this.note = null; this.open = ""; }
    t = (k, v) => this.c.t(k, v);
    btn(act, word, cls = "secondary") { return `<button class="${cls}" data-act="of:fr:${frEsc(act)}">${frEsc(this.t(word))}</button>`; }
    field(key, label, eg, mode = "text") { return `<label class="of-field" for="fr_${key}"><span>${frEsc(this.t(label))}</span><input id="fr_${key}" data-in="of:fr:f:${key}" inputmode="${mode}" autocomplete="off" value="${frEsc(this.f[key] ?? "")}" placeholder="${frEsc(this.t("su_eg", { x: eg }))}"></label>`; }
    table(head, rows, num = []) {
        const h = head.map((x) => this.t(x));
        return `<div class="dg-wrap acl-wrap acl-wide"><table class="of-table of-stack"><thead><tr>${h.map((x, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${frEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${frEsc(h[i] ?? "")}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    }
    say(r, word = "fr_ok_saved") { this.note = r.ok ? { ok: true, text: this.t(word) } : { ok: false, text: this.t(r.why ?? "acl_why_state") }; return r.ok; }
    top() {
        const n = this.note ? noticeHtml(this.t, this.note.ok ? { level: "success", text: this.note.text } : { level: "error", text: this.note.text, how: this.t("wf_fix") }) : "";
        return `<h1>${frEsc(this.t("of_page_st_fair"))}</h1>${this.c.sampleOn() ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${frEsc(this.t("sa_sample_on"))}</span></p>` : ""}<label class="of-field acl-who" for="frWho"><span>${frEsc(this.t("acl_working_as"))}</span><select id="frWho" data-in="of:fr:who">${ACC_PEOPLE.map((p) => `<option value="${p.id}"${p.id === this.who ? " selected" : ""}>${frEsc(p.role === "owner" ? this.t(p.name) : `${this.t(p.name)} · ${this.t(`of_role_${p.role}`)}`)}</option>`).join("")}</select></label>${n}<p class="note">${frEsc(this.t("fr_rule"))}</p>`;
    }
    draw() {
        const S = this.c.src(), E = this.fair;
        if (!S.regs.length || (this.c.sampleOn() && !this.sampled && !Object.keys(E.asked).length))
            return `${this.top()}<div class="of-empty"><p>${frEsc(this.t("sa_no_suppliers"))}</p><p class="note">${frEsc(this.t("sa_first"))}</p><div class="acl-acts">${this.btn("sample", "wf_load_sample", "primary")}</div></div>`;
        const todo = E.todo(), at = (id) => { const i = todo.findIndex((x) => x.reg === id); return i < 0 ? todo.length : i; };
        const rows = S.regs.filter((r) => r.state !== "rejected").sort((a, b) => at(a.id) - at(b.id) || a.name.localeCompare(b.name)).map((r) => {
            const w = todo[at(r.id)]?.what ?? E.state(r.id);
            return [`<strong>${frEsc(r.name)}</strong>`, `<strong>${frEsc(this.t(`fr_st_${w}`))}</strong>`, ...FAIR.parts.map((p) => frEsc(frPct(E.score(r.id, p)))), `<span class="acl-acts">${this.btn(`open:${r.id}`, "fr_open", "link")}${E.state(r.id) === "not_asked" || E.state(r.id) === "lapsed" ? this.btn(`ask:${r.id}`, "fr_ask", "primary") : ""}</span>`];
        });
        const spend = {};
        for (const x of S.spend("0000-01-01", "9999-12-31").bySupplier)
            spend[x.reg] = x.value;
        const cov = E.covered(spend).bp;
        return `${this.top()}${cov === null ? "" : `<p><strong>${frEsc(this.t("fr_covered", { p: frPct(cov) }))}</strong></p>`}${S.reg(this.open) ? this.one(this.open) : ""}${this.table(["sa_col_supplier", "su_col_state", ...FAIR.parts.map((p) => `fr_part_${p}`), "sa_col_action"], rows, FAIR.parts.map((_, i) => i + 2))}`;
    }
    one(reg) {
        const E = this.fair, r = this.c.src().reg(reg), held = E.stopped(reg), sent = !!E.sent[reg], late = E.late(reg);
        const lines = FAIR.questions.map(({ id }) => {
            const l = E.lines[reg]?.[id];
            const acts = l && sent ? [...(l.state === "unseen" ? [this.btn(`yes:${id}`, "sa_accept", "link"), this.btn(`no:${id}`, "sa_turn_down", "link")] : []), ...(l.answer === "no" || l.state === "turned_down" ? [this.btn(`planfor:${id}`, "fr_plan", "link")] : []), ...(held.includes(id) ? [this.btn(`go:${id}`, "fr_go_on", "link")] : [])] : [];
            return [frEsc(this.t(`fr_q_${id}`)), `<strong>${frEsc(frAnswerWord(this.t, l?.answer ?? null))}</strong>${l?.why || l?.ref ? `<br><span class="note" dir="auto">${frEsc(l.why || l.ref)}</span>` : ""}`, l ? frEsc(this.t(l.state === "accepted" ? "fr_seen" : l.state === "turned_down" ? "fr_turned_down" : "fr_unseen")) : "–", `<span class="acl-acts">${acts.join("")}</span>`];
        });
        const plans = E.plans.filter((p) => p.reg === reg).map((p) => [`<strong>${frEsc(p.todo)}</strong><br><span class="note">${frEsc(this.t(`fr_q_${p.q}`))}</span>`, frEsc(frPlanWord(this.t, p.accepted ? "accepted" : p.done ? "done" : late.includes(p) ? "late" : "open", p.due)), p.done && !p.accepted ? `<span dir="ltr">${frEsc(p.done.ref)}</span><span class="acl-acts">${this.btn(`settle:${p.id}:1`, "sa_accept", "link")}${this.btn(`settle:${p.id}:0`, "sa_turn_down", "link")}</span>` : ""]);
        const q = this.f["q"] ?? "";
        const planForm = q ? `<section class="of-form"><h3>${frEsc(this.t(`fr_q_${q}`))}</h3><div class="acl-form">${this.field("todo", "fr_todo", this.t("fr_todo_hint"))}${this.field("due", "fr_due", fromDayNumber(dayNumber(this.c.today) + 60), "numeric")}</div><div class="acl-acts">${this.btn("plan", "fr_save", "primary")}</div></section>` : "";
        const rate = E.rating(reg).map((x) => `<li><span><strong>${frEsc(x.org)}</strong> · ${frEsc(x.words)}<br><span class="note">${frEsc(this.t("fr_until", { day: x.until }))}</span></span></li>`).join("");
        return `<section class="of-form"><h2>${frEsc(r.name)}</h2>${held.length ? noticeHtml(this.t, { level: "warning", text: this.t("fr_held"), how: this.t("fr_held_how") }) : ""}${this.table(["fr_question", "fr_answer", "su_col_state", "sa_col_action"], lines)}<div class="acl-form">${this.field("why", "sa_f_why", this.t("sa_hint_why"))}</div></section>
      ${planForm}${plans.length ? `<section class="of-form"><h3>${frEsc(this.t("fr_plan"))}</h3>${this.table(["fr_todo", "su_col_state", "sa_col_action"], plans)}</section>` : ""}
      <section class="of-form"><h3>${frEsc(this.t("fr_rating"))}</h3><p class="note">${frEsc(this.t("fr_rating_how"))}</p>${rate ? `<ul class="rows">${rate}</ul>` : ""}<div class="acl-form">${this.field("org", "fr_org", "Fabrikam")}${this.field("words", "fr_words", this.t("fr_words_hint"))}${this.field("ref", "su_f_ref", "LODOC-1001-0001-3000")}${this.field("until", "gl_f_until", fromDayNumber(dayNumber(this.c.today) + 365), "numeric")}</div><div class="acl-acts">${this.btn("rate", "fr_save")}</div></section>`;
    }
    /** The labelled sample: one supplier looked at, one held by its own answer. */
    loadSample() {
        this.c.sample();
        this.sampled = true;
        const S = this.c.src(), E = this.fair, R = S.regs.filter((r) => r.state === "approved").slice(0, 2);
        R.forEach((r, i) => {
            E.ask(r.id, "u-owner");
            for (const { id } of FAIR.questions)
                E.answer(r.id, id, i && id === "forced_labour" ? { answer: "no" } : id === "chemicals" ? { answer: "not_us", why: this.t("fr_why_hint") } : { answer: "yes", ref: id === "own_suppliers" ? "" : FR_DOCS[FAIR.questions.findIndex((x) => x.id === id)] }, `portal:${r.id}`);
            E.send(r.id, `portal:${r.id}`);
            if (!i)
                for (const { id } of FAIR.questions)
                    if (id !== "own_suppliers")
                        E.look(r.id, id, true, "", "u-owner");
        });
        if (R[0])
            this.open = R[0].id;
        if (R[1])
            this.open = R[1].id;
    }
    act(a) {
        if (!a.startsWith("of:fr:"))
            return false;
        const [, , k = "", v = "", w = ""] = a.split(":"), E = this.fair, f = this.f, reg = this.open, q = v;
        this.note = null;
        if (k === "sample")
            this.loadSample();
        else if (k === "open") {
            this.open = this.open === v ? "" : v;
            delete f["q"];
        }
        else if (k === "ask")
            this.say(E.ask(v, this.who), "fr_st_waiting");
        else if (k === "yes" || k === "no") {
            if (this.say(E.look(reg, q, k === "yes", f["why"] ?? "", this.who)))
                f["why"] = "";
        }
        else if (k === "go") {
            if (this.say(E.goOn(reg, q, f["why"] ?? "", this.who)))
                f["why"] = "";
        }
        else if (k === "planfor")
            f["q"] = v;
        else if (k === "plan") {
            if (this.say(E.plan(reg, f["q"], f["todo"] ?? "", (f["due"] ?? "").trim(), this.who))) {
                delete f["q"];
                f["todo"] = "";
                f["due"] = "";
            }
        }
        else if (k === "settle")
            this.say(E.settle(v, w === "1", this.who));
        else if (k === "rate") {
            if (this.say(E.rate(reg, { org: f["org"] ?? "", words: f["words"] ?? "", ref: f["ref"] ?? "", until: (f["until"] ?? "").trim() }, this.who)))
                for (const x of ["org", "words", "ref", "until"])
                    f[x] = "";
        }
        else
            return false;
        return true;
    }
    input(key, value) {
        if (!key.startsWith("of:fr:"))
            return false;
        const k = key.slice(6);
        if (k === "who") {
            this.who = value;
            this.note = null;
            return true;
        }
        if (k.startsWith("f:"))
            this.f[k.slice(2)] = value;
        return false;
    }
}
