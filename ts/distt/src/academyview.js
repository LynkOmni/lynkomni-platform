/** LynkAcademy's desk in the browser and the Business app (build section 7, blueprint 78; catalog/academy.v1.json): the courses and who
 *  looks at them before they are published, the course builder with its question bank, training given to people with who is late and
 *  proof for any day, marking with a second look, live classes, the people and their certificates, the figures with small groups
 *  hidden, selling on the Storefront, and learning itself (ts/src/academylearn.ts). Drawn only here, from ts/src/academylive.ts and
 *  ts/src/academyshop.ts, which work on their own. Words live in web/academy (prefix ac_). The host binds data-act (of:ac:...) and
 *  data-in (of:ac:...). */
import { ACADEMY_RULES, ACADEMY_SHARE_BPS } from "./academy.generated.js";
import { acNumber, acTidy } from "./academy.js";
import { aaLessons, aaTip, aaTraining } from "./academyassist.js";
import { acSample, acaEsc, alList, alSay, alWhy, LearnView } from "./academylearn.js";
import { LiveAcademy } from "./academylive.js";
import { LiveCourseShop } from "./academyshop.js";
import { DataGrid } from "./datagrid.js";
import { noticeHtml } from "./errorbox.js";
export const AC_PAGES = ["ac_courses", "ac_build", "ac_give", "ac_mark", "ac_live", "ac_people", "ac_figures", "ac_sell", "ac_learn"];
const ACV = ACADEMY_RULES;
/** Questions LynkAssist drafts from a lesson's own words: a sentence with a number asks for that number. Only drafts, for a person to keep, change or drop. */
export function acDraftQuestions(text) {
    return (text.match(/[^.!?。！？।؟]+[.!?。！？।؟]*/gu) ?? []).flatMap((s) => { const m = /(?<![\p{L}\p{N}.,])\p{Nd}+(?![\p{L}\p{N}.,]*\p{Nd})/u.exec(s); if (!m)
        return []; const n = acNumber(m[0]); return n ? [{ text: s.slice(0, m.index).trim() + " … " + s.slice(m.index + m[0].length).trim(), right: String(n[0]) }] : []; });
}
export class AcView {
    c;
    who = "marie";
    course = "";
    sampleOn = false;
    note = null;
    f = {};
    E = null;
    shopE = null;
    L = null;
    lessons = new DataGrid("les", [], 0);
    lessonWhy = [];
    qs = new DataGrid("qs", [], 0);
    qsWhy = [];
    ppl = new DataGrid("ppl", [], 0);
    pplWhy = [];
    when = {};
    constructor(c) {
        this.c = c;
    }
    t = (k, v) => this.c.t(k, v);
    say = (s) => alSay(this.c.t, s);
    get day() { return this.f["day"] ?? this.c.today; }
    get X() {
        if (!this.E) {
            const p = this.c.tier?.() ?? "pro";
            this.E = new LiveAcademy("Mama's Kitchen", p === "free" || p === "plus" || p === "max" ? p : "pro");
            for (const [id, name, role] of [["marie", "Marie", "owner"], ["jean", "Jean", "lead"], ["rita", "Rita", "author"], ["tom", "Tom", "teacher"]])
                this.E.addPerson({ id, name, role });
        }
        return this.E;
    }
    get shop() { return (this.shopE ??= new LiveCourseShop({ open: (p, c, d) => this.X.start(p, c, d), seen: (p, c) => { const e = this.X.enrol(p, c), x = e && this.X.progress(e); return x?.all ? Math.floor((x.done * 10000) / x.all) : 0; }, close: () => undefined }, "plus")); }
    get learn() { if (this.L?.A !== this.X)
        this.L = new LearnView({ t: this.c.t, icon: this.c.icon, today: () => this.day, lang: this.c.lang, prefix: "of:ac:l:", online: this.c.online, now: () => Date.now() }, this.X, this.who); this.L.who = this.who; return this.L; }
    reset() { this.note = null; this.f = {}; this.L?.reset(); }
    loadSample() { this.E = acSample(this.c.today); this.shopE = null; this.L = null; this.sampleOn = true; this.course = ""; const a = this.E.courses[2], s = this.shop, r = s.list("marie", { course: a.id, title: a.title, about: "ac_s_d1", currency: this.c.currency(), price: 1500, previews: 1, words: true, rights: true }); s.submit("marie", r.id); s.review("staff", r.id, []); for (const p of ["b1", "b2", "b3"]) {
        const o = s.buy(p, r.id, 1500, this.c.today, { kind: "seats", places: 1 });
        if (p !== "b3")
            s.answer(o.id, true, p, this.c.today);
    } }
    // ---- parts ------------------------------------------------------------------------------------------------------------------------
    name(id) { return this.X.people.get(id ?? "")?.name ?? ""; }
    btn(act, word, cls = "secondary", v) { return `<button class="${cls}" data-act="of:ac:${acaEsc(act)}">${acaEsc(this.t(word, v))}</button>`; }
    field(id, key, label, eg) { return `<label class="of-field" for="${id}"><span>${acaEsc(this.t(label))}</span><input id="${id}" data-in="of:ac:f:${key}" autocomplete="off" data-draft value="${acaEsc(this.f[key] ?? "")}" placeholder="${acaEsc(this.t("ac_eg_is", { x: /^[\d.-]+$/.test(eg) ? eg : this.t(eg) }))}"></label>`; }
    select(id, key, label, opts) { const v = opts.some(([a]) => a === this.f[key]) ? this.f[key] : opts[0]?.[0] ?? ""; this.f[key] = v; return `<label class="of-field" for="${id}"><span>${acaEsc(this.t(label))}</span><select id="${id}" data-in="of:ac:f:${key}">${opts.map(([a, b]) => `<option value="${acaEsc(a)}"${a === v ? " selected" : ""}>${acaEsc(b)}</option>`).join("")}</select></label>`; }
    yesNo(id, key, label) { return this.select(id, key, label, [["no", this.t("ac_no")], ["yes", this.t("ac_yes")]]); }
    table(head, rows, num = []) { const h = head.map((x) => this.t(x)); return `<div class="dg-wrap${h.length >= 3 ? " acl-wrap acl-wide" : ""}"><table class="of-table${h.length >= 3 ? " of-stack" : ""}"><thead><tr>${h.map((x, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${acaEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${acaEsc(h[i] ?? "")}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`; }
    part(title, body, rule = "") { return `<section class="of-form"><h2>${acaEsc(this.t(title))}</h2>${rule ? `<p class="note">${acaEsc(this.t(rule))}</p>` : ""}${body}</section>`; }
    none = () => `<p class="note">${acaEsc(this.t("sd_none"))}</p>`;
    said(r, word, v) { this.note = r.ok ? { ok: true, text: this.t(word, v) } : { ok: false, text: this.t(alWhy(r.why)) }; return r.ok; }
    top(page) {
        const n = this.note, people = [...this.X.people.values()].filter((p) => !p.left && (page === "ac_learn" || p.role !== "learner"));
        return `<h1>${acaEsc(this.t(`of_page_${page}`))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${acaEsc(this.t("ac_sample_on"))}</span></p>` : ""}<div class="acl-form"><label class="of-field acl-who" for="acWho"><span>${acaEsc(this.t("acl_working_as"))}</span><select id="acWho" data-in="of:ac:who">${people.map((p) => `<option value="${acaEsc(p.id)}"${p.id === this.who ? " selected" : ""}>${acaEsc(`${p.name} · ${this.t(`ac_role_${p.role}`)}`)}</option>`).join("")}</select></label></div>${!n ? "" : n.ok ? noticeHtml(this.t, { level: "success", text: n.text }) : noticeHtml(this.t, { level: "error", text: n.text, how: this.t("wf_fix") })}<p class="note">${acaEsc(this.t(`ac_rule_${page}`))}</p>`;
    }
    empty(page) { return `${this.top(page)}<div class="of-empty"><p>${acaEsc(this.t("ac_empty"))}</p><div class="acl-acts">${this.btn("sample", "so_load_sample", "primary")}</div></div>`; }
    courseOpts(live = false) { return this.X.courses.filter((c) => (live ? c.versions.length > 0 : c.state !== "archived")).map((c) => [c.id, this.say(c.title)]); }
    personOpts() { return [...this.X.people.values()].filter((p) => !p.left && p.id !== this.who && this.X.sees(this.who, p.id)).map((p) => [p.id, p.name]); }
    draw(page) {
        if (page === "ac_learn") {
            if (!this.X.courses.length)
                return this.empty(page);
            return `${this.top(page)}${this.learn.html()}`;
        }
        if (!this.X.courses.length && !["ac_courses", "ac_people"].includes(page))
            return this.empty(page);
        switch (page) {
            case "ac_courses": return this.coursesPage();
            case "ac_build": return this.buildPage();
            case "ac_give": return this.givePage();
            case "ac_mark": return this.markPage();
            case "ac_live": return this.livePage();
            case "ac_people": return this.peoplePage();
            case "ac_figures": return this.figuresPage();
            case "ac_sell": return this.sellPage();
            default: return "";
        }
    }
    coursesPage() {
        const X = this.X, rows = X.courses.filter((c) => c.state !== "archived").map((c) => [`<strong>${acaEsc(this.say(c.title))}</strong>${c.note ? `<br><span class="note">${acaEsc(c.note)}</span>` : ""}`, acaEsc(this.t(`ac_c_${c.state}`)), String(c.lessons.length), String([...X.enrols.values()].flat().filter((e) => e.course === c.id).length),
            `<span class="acl-acts">${c.state === "draft" ? this.btn(`send:${c.id}`, "ac_send", "link") : c.state === "review" ? `${this.btn(`publish:${c.id}`, "ac_publish", "link")}${this.btn(`back:${c.id}`, "ac_send_back", "link")}` : this.btn(`revise:${c.id}`, "ac_revise", "link")}${this.btn(`archive:${c.id}`, "ac_archive", "link")}</span>`]);
        const review = X.courses.some((c) => c.state === "review") ? this.part("ac_decide", `<div class="acl-form">${this.field("acBack", "back", "acl_f_reason", "ac_eg_back")}${this.yesNo("acRetake", "retake", "ac_f_retake")}</div>`, "ac_decide_rule") : "";
        return `${this.top("ac_courses")}${rows.length ? this.table(["ac_col_course", "of_col_state", "ac_col_lessons", "ac_col_learners", "of_col_action"], rows, [2, 3]) : `<div class="of-empty"><p>${acaEsc(this.t("ac_empty"))}</p><div class="acl-acts">${this.btn("sample", "so_load_sample", "primary")}</div></div>`}${review}
      ${this.part("ac_new", `<div class="acl-form">${this.field("acTitle", "title", "ac_f_title", "ac_eg_title")}${this.field("acMonths", "months", "ac_f_months", "12")}${this.yesNo("acOpen", "open", "ac_f_open")}</div><div class="acl-acts">${this.btn("new", "ac_new_do", "primary")}</div>`)}`;
    }
    cur() { const X = this.X; return X.course(this.f["course"] ?? "") ?? X.courses.find((c) => c.state === "draft") ?? X.courses[0]; }
    lessonGrid() { const k = ["text", "video", "audio", "assignment", "live"], cols = [{ key: "title", label: "ac_f_title", kind: "text", hint: "ac_eg_lesson", long: true }, { key: "kind", label: "ac_f_kind", kind: "choice", options: k.map((x) => [x, this.t(`ac_k_${x}`)]) }, { key: "text", label: "ac_f_words", kind: "text", hint: "ac_eg_words", long: true }, { key: "minutes", label: "ac_f_minutes", kind: "amount", example: "5" }]; return (this.lessons = this.grid(this.lessons, "les", cols)); }
    qGrid() { const k = ["one", "many", "yes_no", "short", "number", "open"], cols = [{ key: "text", label: "ac_f_question", kind: "text", hint: "ac_eg_question", long: true }, { key: "kind", label: "ac_f_kind", kind: "choice", options: k.map((x) => [x, this.t(`ac_qk_${x}`)]) }, { key: "options", label: "ac_f_choices", kind: "text", hint: "ac_eg_choices", long: true }, { key: "right", label: "ac_f_right", kind: "text", hint: "ac_eg_right" }]; return (this.qs = this.grid(this.qs, "qs", cols)); }
    pGrid() { const cols = [{ key: "name", label: "crl_f_name", kind: "text", hint: "ac_eg_name" }, { key: "job", label: "ac_f_job", kind: "text", hint: "ac_eg_job" }, { key: "unit", label: "ac_f_place", kind: "text", hint: "ac_eg_place" }, { key: "role", label: "ac_f_role", kind: "choice", options: ["learner", "manager", "teacher", "author", "lead", "watcher"].map((r) => [r, this.t(`ac_role_${r}`)]) }]; return (this.ppl = this.grid(this.ppl, "ppl", cols)); }
    grid(was, id, cols) { const g = new DataGrid(id, cols, 0), blank = () => Object.fromEntries(cols.map((c) => [c.key, ""])); g.rows = was.rows.length ? was.rows : [blank(), blank()]; g.pasted = was.pasted ?? ""; return g; }
    /** Saves every good row and keeps each row with a problem, with its reason. */
    rows(g, save) {
        const keep = [], why = [], all = g.filled();
        let good = 0;
        if (!all.length) {
            this.said({ ok: false, why: "empty" }, "");
            return [];
        }
        for (const r of all) {
            const x = save(r);
            if (x.ok)
                good += 1;
            else {
                keep.push(r);
                why.push(this.t(alWhy(x.why)));
            }
        }
        g.rows = keep;
        if (!keep.length)
            g.reset(2);
        this.note = why.length ? { ok: false, text: `${good ? `${this.t("acl_rows_saved", { n: good })} ` : ""}${this.t("crl_rows_to_fix", { n: why.length })}` } : { ok: true, text: this.t("acl_rows_saved", { n: good }) };
        return why;
    }
    buildPage() {
        const X = this.X, c = this.cur(), probs = X.problems(c.id), title = (id) => this.say(c.lessons.find((l) => l.id === id)?.title) || this.say(c.bank.find((q) => q.id === id)?.text), open = c.state === "draft";
        const lessons = c.lessons.map((l, i) => [String(i + 1), `<strong>${acaEsc(this.say(l.title))}</strong>`, acaEsc(this.t(`ac_k_${l.kind}`)), acaEsc(this.t(`ac_r_${l.release.kind}`, { n: l.release.days ?? 0 })), open ? `<span class="acl-acts">${i ? this.btn(`up:${l.id}`, "ac_up", "link") : ""}${this.btn(`drop:${l.id}`, "of_grid_remove_short", "link")}</span>` : ""].slice(0, open ? 5 : 4));
        const bank = c.bank.map((q) => [acaEsc(this.say(q.text)), acaEsc(this.t(`ac_qk_${q.kind}`)), acaEsc(this.answer(q))]);
        const pickC = `<div class="acl-form">${this.select("acCourse", "course", "ac_col_course", this.courseOpts())}</div>`;
        const todo = !c.lessons.length && open ? "" : probs.length ? this.part("ac_missing", `<ul class="rows">${probs.map((p) => `<li>${title(p.lesson ?? p.question) ? `<strong>${acaEsc(title(p.lesson ?? p.question))}</strong>: ` : ""}${acaEsc(this.t(`ac_p_${p.why}`))}</li>`).join("")}</ul>`) : open ? `<div class="acl-acts">${this.btn(`send:${c.id}`, "ac_send", "primary")}</div>` : "";
        const edit = !open ? `<p>${acaEsc(this.t("ac_published_note"))}</p><div class="acl-acts">${c.state === "published" ? this.btn(`revise:${c.id}`, "ac_revise", "primary") : ""}</div>` : `${this.part("ac_add_lessons", `${this.lessonGrid().html(this.c.t, acaEsc, "of:ac:grid", this.lessonWhy)}<div class="acl-acts">${this.btn("lessons", "ac_save_lessons", "primary")}</div>`)}
      ${this.part("ac_nl_title", `<label class="of-field acl-wide" for="acNotes"><span>${acaEsc(this.t("ac_nl_label"))}</span><textarea id="acNotes" class="of-note" rows="5" data-in="of:ac:f:notes" data-draft placeholder="${acaEsc(this.t("ac_eg_is", { x: this.t("ac_eg_lesson") }))}">${acaEsc(this.f["notes"] ?? "")}</textarea></label><div class="acl-acts">${this.btn("notes", "ac_nl_make")}</div>`, "ac_nl_rule")}
      ${this.part("ac_add_questions", `${this.qGrid().html(this.c.t, acaEsc, "of:ac:grid", this.qsWhy)}<div class="acl-acts">${this.btn("questions", "ac_save_questions", "primary")}${this.btn("draft", "ac_draft")}</div>`, "ac_questions_rule")}
      ${this.part("ac_add_quiz", `<div class="acl-form">${this.select("acQk", "qkind", "ac_f_kind", [["quiz", this.t("ac_k_quiz")], ["exam", this.t("ac_k_exam")]])}${this.field("acQn", "qn", "ac_f_how_many", "10")}${this.field("acQp", "qpass", "ac_f_pass", "80")}${this.field("acQt", "qtries", "ac_f_tries", "3")}</div><div class="acl-acts">${this.btn("quiz", "ac_add_quiz", "primary")}</div>`)}
      ${this.part("ac_add_talk", `<div class="acl-form">${this.field("acTs", "tsay", "ac_f_tsay", "ac_eg_tsay")}${this.field("acTw", "twords", "ac_f_twords", "ac_eg_twords")}${this.field("acTt", "ttip", "ac_f_ttip", "ac_eg_ttip")}</div><div class="acl-acts">${this.btn("talk", "ac_add_talk", "primary")}</div>`, "ac_talk_make")}
      ${this.part("ac_add_code", `<div class="acl-form">${this.field("acCt", "ctask", "ac_f_ctask", "ac_eg_ctask")}${this.field("acCi", "cin", "ac_f_cin", "3")}${this.field("acCo", "cout", "ac_f_cout", "6")}</div><div class="acl-acts">${this.btn("code", "ac_add_code", "primary")}</div>`)}`;
        return `${this.top("ac_build")}${pickC}${lessons.length ? this.part("ac_lessons", this.table(["ac_col_n", "ac_f_title", "ac_f_kind", "ac_col_opens", ...(open ? ["of_col_action"] : [])], lessons, [0])) : `<p class="note">${acaEsc(this.t("ac_no_lessons"))}</p>`}${todo}${edit}${bank.length ? this.part("ac_bank", this.table(["ac_f_question", "ac_f_kind", "ac_f_right"], bank)) : ""}`;
    }
    answer(q) { return q.kind === "yes_no" ? this.t(q.right?.[0] ? "ac_no" : "ac_yes") : q.kind === "number" ? q.number.is : q.kind === "short" ? (q.words ?? []).join(", ") : q.kind === "open" ? this.t("ac_by_teacher") : (q.right ?? []).map((i) => this.say(q.options?.[i])).join(", "); }
    duties() { return [...this.X.people.values()].filter((p) => this.X.sees(this.who, p.id)).flatMap((p) => this.X.duties(p.id, this.day)); }
    givePage() {
        const X = this.X, all = this.duties(), only = this.f["only"] ?? "all", rows = all.filter((d) => only === "all" || d.state === only).sort((a, b) => (a.due < b.due ? -1 : 1)).map((d) => [`<bdi>${acaEsc(this.name(d.person))}</bdi>`, acaEsc(this.say(X.course(d.course).title)), acaEsc(d.due), `<strong>${acaEsc(this.t(`ac_d_${d.state}`))}</strong>`]);
        const kinds = [...X.units.keys()].map((u) => [`unit:${u}`, `${this.t("ac_f_place")}: ${this.say(u)}`]);
        for (const j of new Set([...X.people.values()].map((p) => p.job).filter(Boolean)))
            kinds.push([`role:${j}`, `${this.t("ac_f_job")}: ${this.say(j)}`]);
        for (const g of X.groups.keys())
            kinds.push([`group:${g}`, `${this.t("ac_f_group")}: ${g}`]);
        const free = X.exempts.filter((x) => !x.by).map((x) => [`<bdi>${acaEsc(this.name(x.person))}</bdi>`, acaEsc(this.say(X.course(x.course).title)), acaEsc(this.t(`ac_x_${x.reason}`)), acaEsc(x.until), `<span class="acl-acts">${this.btn(`free:yes:${x.id}`, "ac_agree", "link")}${this.btn(`free:no:${x.id}`, "ac_refuse", "link")}</span>`]);
        const sug = aaTraining(X, this.who, this.day).slice(0, 10), n = (s) => all.filter((d) => d.state === s).length;
        return `${this.top("ac_give")}<p>${acaEsc(this.t("ac_give_sum", { all: all.length, late: n("late"), todo: n("to_do"), renew: n("renew") }))}</p><div class="acl-form">${this.select("acOnly", "only", "ac_f_show", ["all", "late", "to_do", "renew", "done", "exempt"].map((x) => [x, this.t(`ac_d_${x}`)]))}</div>
      ${rows.length ? this.table(["of_col_who", "ac_col_course", "ac_col_due", "of_col_state"], rows) : this.none()}<div class="acl-acts">${this.btn("remind", "ac_remind")}</div>${free.length ? this.part("ac_exempts", this.table(["of_col_who", "ac_col_course", "acl_f_reason", "ac_col_until", "of_col_action"], free)) : ""}
      ${sug.length ? this.part("ac_sg_title", this.table(["of_col_who", "ac_col_course", "acl_f_reason", "of_col_action"], sug.map((s) => [`<bdi>${acaEsc(this.name(s.person))}</bdi>`, acaEsc(this.say(X.course(s.course).title)), acaEsc(this.t("ac_sg_why", { n: s.have, all: s.of })), this.btn(`suggest:${s.person}|${s.course}`, "ac_assign", "link")])), "ac_sg_rule") : ""}
      ${this.part("ac_assign", `<div class="acl-form">${this.select("acGc", "gcourse", "ac_col_course", this.courseOpts(true))}${this.select("acGt", "gto", "ac_f_to", [...kinds, ...this.personOpts().map(([i, m]) => [`person:${i}`, m])])}${this.field("acGd", "gdays", "ac_f_days", "30")}</div><div class="acl-acts">${this.btn("assign", "ac_assign", "primary")}</div>`, "ac_assign_rule")}
      ${this.part("ac_proof", `<div class="acl-form">${this.select("acPc", "pcourse", "ac_col_course", this.courseOpts(true))}${this.field("acPd", "pday", "ac_f_day", this.c.today)}</div><div class="acl-acts">${this.btn("proof", "ac_proof_make", "primary")}</div>${this.proofHtml()}`, "ac_proof_rule")}`;
    }
    proofHtml() { const [c, d] = (this.f["proof"] ?? "").split("|"); if (!c || !d)
        return ""; const p = this.X.proof(this.who, c, d); if (!p)
        return `<p>${acaEsc(this.t("ac_why_role"))}</p>`; return `<h3>${acaEsc(`${this.say(this.X.course(c).title)} · ${d}`)}</h3>${p.rows.length ? this.table(["of_col_who", "of_col_state", "ac_col_learned", "ac_col_until", "ac_cert_code"], p.rows.map((r) => [`<bdi>${acaEsc(this.name(r.person))}</bdi>`, acaEsc(this.t(`ac_d_${r.state}`)), acaEsc(r.done ?? "—"), acaEsc(r.until ?? "—"), `<bdi class="al-code">${acaEsc(r.code ?? "—")}</bdi>`])) : this.none()}<p class="note">${acaEsc(this.t("ac_print"))} <bdi class="al-code">${acaEsc(p.print.slice(0, 16))}</bdi></p>`; }
    markPage() {
        const X = this.X, es = [...X.enrols.values()].flat(), work = es.flatMap((e) => Object.values(e.work).filter((w) => w.points === null || (w.second && !w.second.by)).map((w) => ({ e, w }))), open = es.flatMap((e) => e.tries.filter((t) => t.mark?.open.length).map((t) => ({ e, t }))), flags = es.flatMap((e) => e.tries.filter((t) => t.flags.some((f) => !f.settled)).map((t) => ({ e, t }))), asks = X.asks.filter((a) => !a.answer);
        const works = work.map(({ e, w }) => { const l = X.lessonsOf(e).find((x) => x.id === w.lesson), all = l.points ?? ACV.questions.max_points, k = `${e.person}|${e.course}|${w.lesson}`, second = !!w.second; return `<section class="of-form"><h3><bdi>${acaEsc(this.name(e.person))}</bdi> · ${acaEsc(this.say(l.title))}</h3>${second ? `<p><strong>${acaEsc(this.t("ac_second_wait"))}</strong></p>` : ""}<p>${acaEsc(this.say(w.text))}</p>${w.suggested ? `<p class="note">${this.c.icon("product-assist")}<span>${acaEsc(this.t("ac_suggested", { n: w.suggested.points, all }))} ${acaEsc(this.say(w.suggested.note))}</span></p>` : ""}<div class="acl-form">${this.field(`acM-${e.id}`, `m:${k}`, "ac_f_points", String(all))}${this.field(`acN-${e.id}`, `n:${k}`, "ac_f_say", "ac_eg_say")}</div><div class="acl-acts">${this.btn(`${second ? "second" : "mark"}:${k}`, "ac_mark_do", "primary")}</div></section>`; }).join("");
        const opens = open.flatMap(({ e, t }) => t.mark.open.map((id) => { const q = t.bank.find((b) => b.id === id), k = `${t.id}|${id}`; return `<section class="of-form"><h3><bdi>${acaEsc(this.name(e.person))}</bdi></h3><p><strong>${acaEsc(this.say(q.text))}</strong></p><p>${acaEsc(this.say(String(t.answers[id] ?? "")))}</p><div class="acl-form">${this.field(`acO-${t.id}-${id}`, `o:${k}`, "ac_f_points", String(q.points))}</div><div class="acl-acts">${this.btn(`open:${k}`, "ac_mark_do", "primary")}</div></section>`; })).join("");
        const fl = flags.map(({ e, t }) => [`<bdi>${acaEsc(this.name(e.person))}</bdi>`, acaEsc(this.say(X.lessonsOf(e).find((l) => l.id === t.lesson).title)), acaEsc(t.flags.filter((f) => !f.settled).map((f) => this.t(`ac_fl_${f.why}`)).join(" · ")), `<span class="acl-acts">${this.btn(`stands:${t.id}`, "ac_stands", "link")}${this.btn(`again:${t.id}`, "ac_sit_again", "link")}</span>`]);
        const q = asks.map((a) => `<section class="of-form"><h3>${acaEsc(this.say(a.text))}</h3><p class="note">${acaEsc(this.say(X.course(a.course).title))}</p><div class="acl-form">${this.field(`acA-${a.id}`, `a:${a.id}`, "ac_f_answer", "ac_eg_answer")}</div><div class="acl-acts">${this.btn(`answer:${a.id}`, "ac_answer", "primary")}</div></section>`).join("");
        return `${this.top("ac_mark")}<h2>${acaEsc(this.t("ac_to_mark"))}</h2>${works || opens ? works + opens : this.none()}${fl.length ? this.part("ac_flags", `${this.table(["of_col_who", "ac_k_exam", "acl_f_reason", "of_col_action"], fl)}<div class="acl-form">${this.field("acWhy", "why", "acl_f_reason", "ac_eg_back")}</div>`, "ac_flags_rule") : ""}<h2>${acaEsc(this.t("ac_asks"))}</h2>${q || this.none()}`;
    }
    livePage() {
        const X = this.X, rows = X.lives.map((l) => [acaEsc(this.say(X.course(l.course).title)), `<bdi>${acaEsc(this.name(l.teacher))}</bdi>`, acaEsc(this.at(l.start)), `${l.going.length} / ${l.seats}`, acaEsc(this.t(l.over ? "ac_live_over" : l.approved ? "ac_live_ok" : "ac_live_wait")), l.approved ? "—" : this.btn(`liveok:${l.id}`, "ac_approve", "link")]);
        return `${this.top("ac_live")}${rows.length ? this.table(["ac_col_course", "ac_role_teacher", "of_col_date", "ac_col_places", "of_col_state", "of_col_action"], rows) : this.none()}<p class="note">${acaEsc(this.t("ac_live_partner"))}</p>
      ${this.part("ac_live_plan", `<div class="acl-form">${this.select("acLc", "lcourse", "ac_col_course", this.courseOpts(true))}${this.select("acLt", "lteacher", "ac_role_teacher", [...X.people.values()].filter((p) => ACV.roles[p.role].marks && !p.left).sort((a, b) => Number(b.role === "teacher") - Number(a.role === "teacher")).map((p) => [p.id, p.name]))}${this.field("acLd", "lday", "ac_f_when", "ac_eg_when")}${this.field("acLm", "lmin", "ac_f_minutes", "60")}${this.field("acLs", "lseats", "ac_col_places", "20")}</div><div class="acl-acts">${this.btn("live", "ac_live_plan", "primary")}</div>`)}`;
    }
    at(ms) { const l = this.c.lang(); return new Intl.DateTimeFormat(/^[a-z]{2,3}(-|$)/.test(l) && !l.startsWith("xx") ? l : "en", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(new Date(ms)); }
    peoplePage() {
        const X = this.X, rows = [...X.people.values()].filter((p) => !p.left && X.sees(this.who, p.id)).map((p) => [`<bdi>${acaEsc(p.name)}</bdi>`, acaEsc(this.t(`ac_role_${p.role}`)), acaEsc(this.say(p.job) || "—"), acaEsc(this.say(p.unit) || p.group || "—"), String(X.certsOf(p.id).filter((c) => { const s = X.check(c.code, this.day).state; return s === "valid" || s === "expiring"; }).length)]);
        const certs = X.certs.filter((x) => X.sees(this.who, x.person)).map((x) => { const s = X.check(x.code, this.day); return [`<bdi>${acaEsc(this.name(x.person))}</bdi>`, acaEsc(this.say(s.course)), acaEsc(this.t(`ac_cert_${s.state}`)), acaEsc(x.until ?? "—"), x.withdrawn ? "—" : x.asked ? `<span class="acl-acts">${this.btn(`wyes:${x.id}`, "ac_withdraw_yes", "link")}${this.btn(`wno:${x.id}`, "ac_withdraw_no", "link")}</span>` : this.btn(`withdraw:${x.id}`, "ac_withdraw", "link")]; });
        return `${this.top("ac_people")}${this.table(["crl_f_name", "ac_f_role", "ac_f_job", "ac_f_place", "ac_certs"], rows, [4])}${this.part("ac_add_people", `${this.pGrid().html(this.c.t, acaEsc, "of:ac:grid", this.pplWhy)}<div class="acl-acts">${this.btn("people", "ac_save_people", "primary")}</div>`)}
      ${this.part("ac_outside", `<p class="note">${acaEsc(this.t("ac_outside_rule"))}</p><div class="acl-form">${this.field("acGn", "gname", "ac_f_group", "ac_eg_group")}${this.select("acGk", "gkind", "ac_f_kind", ACV.groups.kinds.filter((k) => k !== "staff").map((k) => [k, this.t(`ac_g_${k}`)]))}</div><div class="acl-acts">${this.btn("group", "ac_add_group", "primary")}</div>`)}
      ${certs.length ? this.part("ac_certs", `${this.table(["of_col_who", "ac_col_course", "of_col_state", "ac_col_until", "of_col_action"], certs)}<div class="acl-form">${this.field("acWr", "wreason", "acl_f_reason", "ac_eg_withdraw")}</div>`, "ac_withdraw_rule") : ""}`;
    }
    pct = (bp) => (bp === null ? "—" : `${(bp / 100).toFixed(1)}%`);
    figuresPage() {
        const X = this.X, opts = this.courseOpts(true), pick = `<div class="acl-form">${this.select("acFc", "fcourse", "ac_col_course", opts)}${this.select("acFs", "fsplit", "ac_f_split", [["unit", this.t("ac_f_place")], ["job", this.t("ac_f_job")], ["group", this.t("ac_f_group")]])}</div>`, id = this.f["fcourse"], r = X.figures(this.who, id, this.f["fsplit"], this.day);
        if (!r)
            return `${this.top("ac_figures")}<p>${acaEsc(this.t("ac_why_role"))}</p>`;
        const cell = (x) => (x === null ? acaEsc(this.t("ac_hidden")) : String(x)), row = (x, name) => [`<strong>${acaEsc(name)}</strong>`, cell(x.n), cell(x.done), cell(x.late), x.hidden ? acaEsc(this.t("ac_hidden")) : this.pct(x.bp)];
        const stops = X.stops(id), tip = aaTip(X, id), odd = X.oddQuestions(id), ahead = X.ahead(this.who, ACV.figures.ahead_days, this.day), m = X.bill(this.day.slice(0, 7));
        return `${this.top("ac_figures")}${pick}${this.table(["ac_col_part", "ac_col_must", "ac_d_done", "ac_d_late", "ac_col_share"], [row(r.all, this.t("ac_everyone")), ...r.rows.map((x) => row(x, this.say(x.name) || "—"))], [1, 2, 3, 4])}
      ${this.part("ac_stops", stops ? this.table(["ac_col_lesson", "ac_col_reached"], stops.map((s) => [acaEsc(this.say(X.version(X.course(id)).lessons.find((l) => l.id === s.lesson).title)), String(s.reached)]), [1]) + (tip ? `<p class="note">${this.c.icon("product-assist")}<span>${acaEsc(this.t(`ac_tip_${tip.tip}`, { lesson: this.say(X.version(X.course(id)).lessons.find((l) => l.id === tip.lesson).title) }))}</span></p>` : "") : `<p class="note">${acaEsc(this.t("ac_hidden"))}</p>`)}
      ${odd.length ? this.part("ac_odd", this.table(["ac_f_question", "ac_col_share", "acl_f_reason"], odd.map((o) => [acaEsc(this.say(X.course(id).bank.find((q) => q.id === o.question).text)), this.pct(o.right_bp), acaEsc(this.t(`ac_odd_${o.why}`))]), [1])) : ""}
      ${this.part("ac_ahead", ahead.length ? this.table(["ac_col_course", "ac_col_runs_out", "ac_col_missing"], ahead.map((a) => [acaEsc(this.say(X.course(a.course).title)), String(a.runs_out), String(a.missing)]), [1, 2]) : this.none(), "ac_ahead_rule")}
      ${this.part("ac_use", `<p>${acaEsc(this.t("ac_use_line", { n: m.learners, all: m.included }))}${m.hundreds ? ` ${acaEsc(this.t("ac_use_extra", { n: m.hundreds * 100, money: this.c.money(m.cents, "USD") }))}` : ""}</p>`)}`;
    }
    sellPage() {
        const S = this.shop, mine = S.offers.filter((o) => o.seller === "marie"), rows = mine.map((o) => [`<strong>${acaEsc(this.say(o.title))}</strong>`, acaEsc(this.c.money(o.price, o.currency)), acaEsc(this.t(`ac_o_${o.state}`)), String(S.orders.filter((x) => x.offer === o.id && x.state === "paid").length), `<span class="acl-acts">${o.state === "draft" ? this.btn(`osend:${o.id}`, "ac_o_send", "link") : o.state === "on_sale" ? this.btn(`ostop:${o.id}`, "ac_o_stop", "link") : "—"}</span>`]), why = mine.flatMap((o) => (o.state === "draft" ? [...S.missing(o.id), ...o.refused].map((w) => `${this.say(o.title)}: ${this.t(`ac_rv_${w}`)}`) : []));
        const earned = S.earned("marie").map((e) => [acaEsc(this.c.money(e.sold, e.currency)), acaEsc(this.c.money(e.back, e.currency)), acaEsc(this.c.money(e.share, e.currency)), `<strong>${acaEsc(this.c.money(e.left, e.currency))}</strong>`]);
        return `${this.top("ac_sell")}${rows.length ? this.table(["ac_col_course", "ac_col_price", "of_col_state", "ac_col_sold", "of_col_action"], rows, [1, 3]) : this.none()}${why.length ? `<ul class="rows">${why.map((w) => `<li>${acaEsc(w)}</li>`).join("")}</ul>` : ""}<p class="note">${acaEsc(this.t("ac_pay_partner"))}</p>
      ${this.part("ac_o_new", `<div class="acl-form">${this.select("acOc", "ocourse", "ac_col_course", this.courseOpts(true))}${this.field("acOa", "oabout", "ac_f_about", "ac_eg_about")}${this.field("acOp", "oprice", "ac_col_price", "15")}${this.yesNo("acOr", "orights", "ac_f_rights")}${this.yesNo("acOw", "owords", "ac_f_captions")}</div><div class="acl-acts">${this.btn("offer", "ac_o_new", "primary")}</div>`, "ac_o_rule")}
      ${earned.length ? this.part("ac_earned", `${this.table(["ac_col_sold", "ac_col_back", "ac_col_lynk", "ac_col_left"], earned, [0, 1, 2, 3])}<p class="note">${acaEsc(this.t("ac_share_note", { p: ACADEMY_SHARE_BPS[S.plan] / 100 }))}</p>`) : ""}`;
    }
    // ---- presses and typing -----------------------------------------------------------------------------------------------------------
    whole(key) { const n = acNumber(this.f[key] ?? ""); return n && n[0] % n[1] === 0n ? Number(n[0] / n[1]) : NaN; }
    addLesson(l) { const c = this.cur(); return c ? this.X.addLesson(this.who, c.id, { release: { kind: c.lessons.length ? "in_order" : "all" }, ...l }) : { ok: false, why: "course" }; }
    act(a) {
        if (!a.startsWith("of:ac:"))
            return false;
        if (a.startsWith("of:ac:l:")) {
            this.note = null;
            return this.learn.act(a);
        }
        const [k = "", ...rest] = a.slice(6).split(":"), v = rest.join(":"), X = this.X, d = this.day;
        this.note = null;
        this.lessonWhy = [];
        this.qsWhy = [];
        this.pplWhy = [];
        if (k === "grid") {
            this.lessonGrid().act(v);
            this.qGrid().act(v);
            this.pGrid().act(v);
            return true;
        }
        switch (k) {
            case "sample":
                this.loadSample();
                break;
            case "new": {
                const m = (this.f["months"] ?? "").trim() ? this.whole("months") : null;
                if (!(this.f["title"] ?? "").trim()) {
                    this.said({ ok: false, why: "empty" }, "");
                    break;
                }
                if (m !== null && !(m > 0)) {
                    this.said({ ok: false, why: "due" }, "");
                    break;
                }
                const r = X.build(this.who, { title: this.f["title"].trim(), langs: ["x"], day: d, months: m, open: this.f["open"] === "yes" });
                if (this.said(r, "ac_made")) {
                    this.f["course"] = r.id;
                    delete this.f["title"];
                    delete this.f["months"];
                }
                break;
            }
            case "send":
                this.said(X.send(this.who, v, d), "ac_sent");
                break;
            case "publish":
                this.said(X.decide(this.who, v, true, d, { retake: this.f["retake"] === "yes" ? d : null }), "ac_published");
                break;
            case "back":
                if (this.said(X.decide(this.who, v, false, d, { note: this.f["back"] ?? "" }), "ac_sent_back"))
                    delete this.f["back"];
                break;
            case "revise":
                if (this.said(X.revise(this.who, v, d), "ac_revised"))
                    this.f["course"] = v;
                break;
            case "archive":
                this.said(X.archive(this.who, v, d), "ac_archived");
                break;
            case "up": {
                const c = this.cur();
                X.moveLesson(this.who, c.id, v, c.lessons.findIndex((l) => l.id === v) - 1);
                break;
            }
            case "drop":
                X.dropLesson(this.who, this.cur().id, v);
                break;
            case "lessons":
                this.lessonWhy = this.rows(this.lessonGrid(), (r) => { const n = acNumber(r["minutes"] ?? ""); return !(r["title"] ?? "").trim() ? { ok: false, why: "empty" } : this.addLesson({ title: r["title"].trim(), kind: (r["kind"] || "text"), text: (r["text"] ?? "").trim() ? { x: r["text"].trim() } : {}, minutes: n && n[0] > 0n ? Number(n[0] / n[1]) : 5 }); });
                break;
            case "questions":
                this.qsWhy = this.rows(this.qGrid(), (r) => this.addQ(r));
                break;
            case "draft": {
                const c = this.cur();
                if (!c)
                    break;
                const g = this.qGrid(), have = g.filled(), made = c.lessons.flatMap((l) => Object.values(l.text)).flatMap((x) => acDraftQuestions(this.say(x))).slice(0, 10);
                g.rows = [...have, ...made.map((q) => ({ text: q.text, kind: "number", options: "", right: q.right }))];
                if (!g.rows.length)
                    g.reset(2);
                this.note = made.length ? { ok: true, text: this.t("ac_drafted", { n: made.length }) } : { ok: false, text: this.t("ac_draft_none") };
                break;
            }
            case "quiz": {
                const n = this.whole("qn"), p = this.whole("qpass"), t = this.whole("qtries"), c = this.cur(), bank = c?.bank[0]?.bank ?? "main";
                if (!(n > 0) || !(p > 0 && p <= 100) || !(t > 0)) {
                    this.said({ ok: false, why: "points" }, "");
                    break;
                }
                this.said(this.addLesson({ title: this.t(`ac_k_${this.f["qkind"] === "exam" ? "exam" : "quiz"}`), kind: this.f["qkind"] === "exam" ? "exam" : "quiz", picks: [{ bank, level: null, n }], pass: p * 100, attempts: t }), "ac_added");
                break;
            }
            case "talk": {
                const s = (this.f["tsay"] ?? "").trim(), w = alList(this.c.t, this.f["twords"] ?? "");
                this.said(!s || !w.length ? { ok: false, why: "empty" } : this.addLesson({ title: this.t("ac_k_talk"), kind: "talk", talk: [{ say: s, goals: [{ id: "g1", words: w, tip: this.f["ttip"] ?? "" }] }] }), "ac_added");
                break;
            }
            case "code": {
                const s = (this.f["ctask"] ?? "").trim(), o = (this.f["cout"] ?? "").trim();
                this.said(!s || !o ? { ok: false, why: "empty" } : this.addLesson({ title: this.t("ac_k_code"), kind: "code", text: { x: s }, code: [{ typed: (this.f["cin"] ?? "").trim() ? this.f["cin"].split(",").map((x) => x.trim()) : [], prints: o }] }), "ac_added");
                break;
            }
            case "notes": {
                const g = this.lessonGrid(), have = g.filled(), made = aaLessons(this.f["notes"] ?? "");
                if (!made.length) {
                    this.said({ ok: false, why: "empty" }, "");
                    break;
                }
                g.rows = [...have, ...made.map((m) => ({ title: m.title, kind: "text", text: m.text, minutes: String(m.minutes) }))];
                delete this.f["notes"];
                this.note = { ok: true, text: this.t("ac_nl_made", { n: made.length }) };
                break;
            }
            case "suggest": {
                const [p = "", c = ""] = v.split("|");
                this.said(X.assign(this.who, { courses: [c], to: { kind: "person", id: p }, days: 30, day: d }), "ac_assigned");
                break;
            }
            case "assign": {
                const [kind, ...id] = (this.f["gto"] ?? "").split(":");
                this.said(X.assign(this.who, { courses: [this.f["gcourse"] ?? ""], to: { kind: kind, id: id.join(":") }, days: this.whole("gdays"), day: d }), "ac_assigned");
                break;
            }
            case "remind": {
                const n = X.tick(d).length;
                this.note = { ok: true, text: n ? this.t("ac_reminded", { n }) : this.t("ac_reminded_none") };
                break;
            }
            case "free": {
                const [y, id = ""] = v.split(":");
                this.said(X.exempt(this.who, id, y === "yes", d), y === "yes" ? "ac_agreed" : "ac_refused");
                break;
            }
            case "proof": {
                const day = (this.f["pday"] ?? "").trim() || d;
                if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(Date.parse(day))) {
                    this.said({ ok: false, why: "due" }, "");
                    break;
                }
                this.f["proof"] = `${this.f["pcourse"]}|${day}`;
                break;
            }
            case "mark":
            case "second": {
                const [p = "", c = "", l = ""] = v.split("|"), n = this.whole(`m:${v}`), say = this.f[`n:${v}`] ?? "";
                this.said(k === "mark" ? X.markWork(this.who, p, c, l, n, say, d) : X.second(this.who, p, c, l, n, say, d), "ac_marked");
                break;
            }
            case "open": {
                const [t = "", q = ""] = v.split("|");
                this.said(X.markOpen(this.who, t, q, this.whole(`o:${v}`)), "ac_marked");
                break;
            }
            case "stands":
            case "again":
                this.said(X.settle(this.who, v, k === "stands" ? "stands" : "sit_again", this.f["why"] ?? "", d), "ac_settled");
                break;
            case "answer":
                this.said(X.answerAsk(this.who, v, this.f[`a:${v}`] ?? ""), "ac_answered_ok");
                break;
            case "live": {
                const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{1,2}):(\d{2})$/.exec((this.f["lday"] ?? "").trim()), at = m ? Date.parse(`${m[1]}T${m[2].padStart(2, "0")}:${m[3]}:00Z`) : NaN, c = this.f["lcourse"] ?? "";
                if (Number.isNaN(at)) {
                    this.said({ ok: false, why: "due" }, "");
                    break;
                }
                const n = this.whole("lmin"), s = this.whole("lseats");
                if (!(n > 0) || !(s > 0)) {
                    this.said({ ok: false, why: "points" }, "");
                    break;
                }
                this.said(X.planLive(this.who, { course: c, lesson: X.course(c)?.lessons.find((l) => l.kind === "live")?.id ?? "", teacher: this.f["lteacher"] ?? "", start: at, minutes: n, seats: s }), "ac_live_planned");
                break;
            }
            case "liveok":
                this.said(X.approveLive(this.who, v), "ac_agreed");
                break;
            case "people":
                this.pplWhy = this.rows(this.pGrid(), (r) => { const n = (r["name"] ?? "").trim(), u = (r["unit"] ?? "").trim(); if (!n)
                    return { ok: false, why: "empty" }; if (!ACV.roles[X.people.get(this.who).role].approves)
                    return { ok: false, why: "role" }; if (u && !X.units.has(u))
                    X.addUnit(u); return X.addPerson({ id: `p${X.people.size + 1}-${n}`, name: n, job: (r["job"] ?? "").trim(), unit: u, role: (r["role"] || "learner"), from: d }); });
                break;
            case "group": {
                const n = (this.f["gname"] ?? "").trim();
                this.said(!n ? { ok: false, why: "empty" } : X.addGroup(n, this.f["gkind"]), "ac_added");
                break;
            }
            case "withdraw":
                this.said(X.askWithdraw(this.who, v, this.f["wreason"] ?? ""), "ac_withdraw_asked");
                break;
            case "wyes":
            case "wno":
                this.said(X.withdraw(this.who, v, k === "wyes", d), k === "wyes" ? "ac_withdrawn" : "ac_refused");
                break;
            case "offer": {
                const n = acNumber(this.f["oprice"] ?? ""), cur = this.c.currency(), dec = new Intl.NumberFormat("en", { style: "currency", currency: cur }).resolvedOptions().maximumFractionDigits ?? 2, minor = n && n[0] >= 0n && (n[0] * 10n ** BigInt(dec)) % n[1] === 0n ? Number((n[0] * 10n ** BigInt(dec)) / n[1]) : NaN, c = X.course(this.f["ocourse"] ?? "");
                this.said(!c ? { ok: false, why: "course" } : this.shop.list("marie", { course: c.id, title: c.title, about: this.f["oabout"] ?? "", currency: cur, price: minor, previews: 1, words: this.f["owords"] === "yes", rights: this.f["orights"] === "yes" }), "ac_o_made");
                break;
            }
            case "osend": {
                const r = this.shop.submit("marie", v);
                this.said(r, "ac_o_sent");
                break;
            }
            case "ostop":
                this.said(this.shop.stop("marie", v), "ac_o_stopped");
                break;
        }
        return true;
    }
    addQ(r) {
        const c = this.cur();
        if (!c)
            return { ok: false, why: "course" };
        const kind = (r["kind"] || "one"), o = (r["options"] ?? "").split(";").map((x) => x.trim()).filter(Boolean), right = (r["right"] ?? "").trim(), all = kind, find = (x) => { const n = Number(x); return Number.isInteger(n) && n >= 1 && n <= o.length ? n - 1 : o.findIndex((y) => y.toLowerCase() === x.trim().toLowerCase()); };
        const n = acNumber(right), yes = right === "1" || acTidy(right) === acTidy(this.t("ac_yes"));
        return this.X.addQuestion(this.who, c.id, { bank: "main", kind, level: "easy", points: all === "open" ? 10 : 1, text: (r["text"] ?? "").trim(), ...(all === "one" || all === "many" ? { options: o, right: (all === "one" ? [right] : right.split(/[;,]/)).map(find) } : all === "yes_no" ? { right: right ? [yes ? 0 : 1] : [] } : all === "short" ? { words: right.split(";").map((x) => x.trim()).filter(Boolean) } : all === "number" ? { number: { is: n && n[0] % n[1] === 0n ? String(n[0] / n[1]) : right.replace(",", "."), within: "0" } } : {}) });
    }
    input(key, value) {
        if (!key.startsWith("of:ac:"))
            return false;
        if (key.startsWith("of:ac:l:"))
            return this.learn.input(key, value);
        const k = key.slice(6);
        if (k === "who") {
            if (this.X.people.has(value)) {
                this.who = value;
                this.note = null;
                this.L?.reset();
            }
        }
        else if (k.startsWith("f:"))
            this.f[k.slice(2)] = value;
        else if (k.startsWith("grid:")) {
            const r = k.slice(5);
            void (this.lessonGrid().input(r, value) || this.qGrid().input(r, value) || this.pGrid().input(r, value));
        }
        return true;
    }
}
