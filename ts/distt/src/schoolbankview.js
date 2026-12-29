/** LynkSchool's question bank and quizzes on screen (build section 9B; catalog/school.v1.json bank), drawn with the parts of
 *  ts/src/schoolview.ts from ts/src/schoolbank.ts. Questions are typed in one table; somebody else checks them; a result is a proposed mark
 *  the teacher confirms under Marks. Words live in web/office (prefix sch_). */
import { LiveBank } from "./schoolbank.js";
import { sheetAnswer, sheetHtml, sheetPlace, sheetPress } from "./schoolsheet.js";
import { DataGrid } from "./datagrid.js";
import { shAdd, shEsc, shInt } from "./schoolview.js";
export const SB_PAGES = ["sch_bank"];
const SB_KIND = { one: "sch_q_one", many: "sch_q_many", yes_no: "gv_t_yes_no", short: "sch_q_short", number: "sch_q_number", order: "sch_q_order", match: "sch_q_match", open: "sch_q_open" };
const sbParts = (s) => (s ?? "").split(/[;；؛]/).map((x) => x.trim()).filter(Boolean);
const sbMin = (s) => { const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim()); return m && Number(m[1]) < 24 && Number(m[2]) < 60 ? Number(m[1]) * 60 + Number(m[2]) : NaN; };
export class SchoolBankView {
    v;
    B;
    g = null;
    bad = [];
    paper = "";
    taker = "";
    typed = {};
    constructor(v) {
        this.v = v;
        this.B = new LiveBank(v.E, (l) => v.more.T.extra.get(l)?.bp ?? 0);
    }
    t = (k, x) => this.v.t(k, x);
    why(w) {
        const W = { question: "sch_why_question", same_question: "sch_why_same_q", own: "sch_why_own_q", bank_small: "sch_why_bank_small", points_differ: "sch_why_points_differ", max_differs: "sch_why_max_differs", work_used: "sch_why_work_used", not_open: "sch_why_quiz_open", has_mark: "sd_why_state" };
        return W[w] ?? null;
    }
    none() { return `<p class="note">${shEsc(this.t("so_none"))}</p>`; }
    note(k, x) { return `<p class="note">${shEsc(this.t(k, x))}</p>`; }
    /** "7 / 10" reads the same way round in every language. */
    score(n, of) { return `<bdi dir="ltr">${n} / ${of}</bdi>`; }
    subjects() { return [...new Set(this.v.E.classes.flatMap((c) => c.subjects.map((s) => s.subject)))]; }
    // ---- questions typed in one table ----
    grid() {
        const kinds = Object.entries(SB_KIND).map(([k, w]) => [k, this.t(w)]);
        const cols = [{ key: "bank", label: "fb_col_topic", kind: "text", hint: "sch_q_topic_eg" }, { key: "kind", label: "acl_col_journal_kind", kind: "choice", options: kinds }, { key: "text", label: "pl_col_question", kind: "text", hint: "sch_q_text_eg" },
            { key: "options", label: "sch_q_choices", kind: "text", eg: "1/2; 1/3; 1/4" }, { key: "right", label: "ca_f_expect", kind: "text", eg: "1" }, { key: "points", label: "pl_col_points", kind: "text", eg: "2" }];
        const blank = () => ({ bank: "", kind: "one", text: "", options: "", right: "", points: "" }), g = new DataGrid("sb", cols, 0, { kind: "one" }), was = this.g;
        g.rows = was?.rows.length ? was.rows : [blank(), blank()];
        g.pasted = was?.pasted ?? "";
        this.g = g;
        return g;
    }
    /** A typed row as a question. The right answer is the number of the choice, counted from 1; in an order the choices are typed in their right order, and pairs as "left = right". */
    read(r, subject) {
        const kind = (r["kind"] || "one"), o = sbParts(r["options"]), right = (r["right"] ?? "").trim(), base = { subject, bank: r["bank"] ?? "", kind, level: "middle", points: shInt(r["points"] ?? ""), text: r["text"] ?? "" }, nums = right.split(/[,;،؛、，\s]+/).filter(Boolean).map((x) => shInt(x) - 1);
        if (kind === "yes_no") {
            const is = (x) => right.localeCompare(x, undefined, { sensitivity: "accent" }) === 0;
            return { ...base, right: is(this.t("acl_yes")) || right === "1" ? [0] : is(this.t("acl_no")) || right === "2" ? [1] : [] };
        }
        if (kind === "short")
            return { ...base, words: sbParts(right) };
        if (kind === "number")
            return { ...base, number: { is: right.replace(/\s/g, "").replace(",", "."), within: "0" } };
        if (kind === "order")
            return { ...base, options: o, right: o.map((_, i) => i) };
        if (kind === "match") {
            const p = o.map((x) => x.split("=").map((y) => y.trim()));
            return p.some((x) => x.length !== 2 || !x[0] || !x[1]) ? { ...base, options: [], right: [] } : { ...base, left: p.map((x) => x[0]), options: p.map((x) => x[1]), right: p.map((_, i) => i) };
        }
        return kind === "open" ? base : { ...base, options: o, right: nums };
    }
    save() {
        const g = this.grid(), rows = g.filled(), keep = [], why = [], subject = this.v.f["bsub"] ?? "";
        for (const r of rows) {
            const x = this.B.add(this.v.who, this.read(r, subject));
            if (!x.ok) {
                keep.push(r);
                why.push(x.why === "name" ? "crl_why_name" : x.why === "not_allowed" ? "sch_why_not_allowed" : this.why(x.why ?? "") ?? "sch_why_question");
            }
        }
        const good = rows.length - keep.length;
        g.rows = keep;
        if (!keep.length)
            g.reset(2);
        this.bad = why;
        this.v.note = !rows.length ? { ok: false, text: this.t("sch_why_question") } : keep.length ? { ok: false, text: `${good ? `${this.t("acl_rows_saved", { n: good })} ` : ""}${this.t("crl_rows_to_fix", { n: keep.length })}` } : { ok: true, text: this.t("acl_rows_saved", { n: good }) };
    }
    rightOf(q) { return q.kind === "short" ? (q.words ?? []).join(" / ") : q.kind === "number" ? q.number.is : q.kind === "yes_no" ? this.t(q.right[0] === 0 ? "acl_yes" : "acl_no") : q.kind === "match" ? q.left.map((l, i) => `${l} = ${q.options[q.right[i]]}`).join(", ") : q.kind === "open" ? "–" : q.right.map((i) => q.options[i]).join(", "); }
    draw(_page) {
        const v = this.v, B = this.B, subs = this.subjects(), pick = v.select("sbSub", "bsub", "sch_subject", subs.map((s) => [s, s])), subject = v.f["bsub"] ?? subs[0] ?? "", mine = B.questions.filter((q) => q.subject === subject && !q.retired);
        const rows = [...mine].sort((a, b) => Number(!!a.ok) - Number(!!b.ok) || (a.bank < b.bank ? -1 : a.bank > b.bank ? 1 : 0)).map((q) => [`<strong dir="auto">${shEsc(q.text)}</strong><br><span class="note" dir="auto">${shEsc(`${q.bank} · ${this.t(SB_KIND[q.kind])}`)}</span>`, `<span dir="auto">${shEsc(this.rightOf(q))}</span>`, String(q.points), shEsc(q.ok ? `${this.t("gr_dom_verified")} · ${v.name(q.ok)}` : this.t(q.from === "lynkassist" ? "sch_q_draft" : "bi_st_to_check")), `${q.ok ? "" : v.btn(`bank:check:${q.id}`, "sch_q_ok", "link")} ${v.btn(`bank:out:${q.id}`, "sch_q_out", "link")}`]);
        const p = B.paper(this.paper);
        return `${v.top("sch_bank")}${this.papersHtml()}${p ? this.paperHtml(p.id) : ""}${v.section(this.t("pl_col_questions"), `<div class="acl-form">${pick}</div>${rows.length ? v.table(["pl_col_question", "ca_f_expect", "pl_col_points", "of_col_state", "of_col_action"], rows, [2]) : this.none()}`)}
      ${v.section(this.t("sch_q_add"), `${this.note("sch_q_how")}${this.grid().html(v.c.t, shEsc, "of:sch:bank:g", this.bad)}<div class="acl-acts">${v.btn("bank:save:", "acl_save", "primary")}</div>`)}${this.makeHtml()}`;
    }
    // ---- quizzes ----
    title(work) { const w = this.v.E.works.find((x) => x.id === work); return w ? `${w.title} · ${w.subject} · ${this.v.E.cls(w.cls)?.name ?? ""}` : ""; }
    clock(t) { const d = new Date((t + this.v.c.offset()) * 1000).toISOString(); return `${d.slice(0, 10)} ${d.slice(11, 16)}`; }
    papersHtml() {
        const v = this.v, B = this.B;
        if (!B.papers.length)
            return "";
        return v.section(this.t("sch_quiz"), v.table(["sch_quiz", "sch_q_in", "bi_st_to_check", "of_col_action"], [...B.papers].reverse().map((p) => {
            const s = B.sits.filter((x) => x.paper === p.id && x.sent !== null).length;
            return [`<strong dir="auto">${shEsc(this.title(p.work))}</strong><br><span class="note">${shEsc(`${this.clock(p.from)} · ${this.t("sk_minutes", { n: p.minutes })}${p.closed ? ` · ${this.t("sd_state_closed")}` : ""}`)}</span>`, this.score(s, v.E.roll(p.cls).length), String(B.waiting(p.id).length), v.btn(`bank:open:${p.id}`, "sc_show")];
        }), [2]));
    }
    paperHtml(id) {
        const v = this.v, B = this.B, p = B.paper(id), wait = B.waiting(id), odd = B.odd(id), E = v.E, left = E.roll(p.cls).filter((l) => (B.sitting(id, l.id)?.sent ?? null) === null), s = this.taker ? B.sitting(id, this.taker) : undefined;
        const rows = E.roll(p.cls).map((l) => { const x = B.sitting(id, l.id), m = E.markOf(p.work, l.id); return [`<strong dir="auto">${shEsc(l.name)}</strong>`, x && x.points !== null ? this.score(x.points, E.works.find((w) => w.id === p.work).max) : shEsc(this.t(!x ? "cc_not_started" : x.sent === null ? "sch_q_started" : "sd_col_waiting")), shEsc(m?.state === "final" ? this.t("ag_log_confirmed") : m ? this.t("sch_proposed") : "–"), x?.late.length ? String(x.late.length) : "–"]; });
        const open = wait.length ? `<h3>${shEsc(this.t("bi_st_to_check"))}</h3>${wait.map((w, i) => `<div class="sch-wait"><p><strong dir="auto">${shEsc(v.name(w.learner))}</strong></p><p class="note" dir="auto">${shEsc(w.text)}</p><p dir="auto">${shEsc(w.answer)}</p><div class="acl-form"><label class="of-field" for="sbG${i}"><span>${shEsc(`${this.t("pl_col_points")} / ${w.of}`)}</span><input id="sbG${i}" data-in="of:sch:f:bg-${shEsc(`${w.learner}-${w.question}`)}" inputmode="numeric" autocomplete="off" value="${shEsc(v.f[`bg-${w.learner}-${w.question}`] ?? "")}" placeholder="${shEsc(this.t("of_grid_eg", { x: String(w.of) }))}"></label></div><div class="acl-acts">${v.btn(`bank:give:${w.learner}/${w.question}`, "acl_save")}</div></div>`).join("")}` : "";
        const look = odd.length ? `<h3>${shEsc(this.t("sch_q_look"))}</h3>${this.note("sch_q_look_how")}<ul class="rows">${odd.map((o) => `<li><span dir="auto">${shEsc(o.text)}<br><span class="note">${shEsc(`${this.t("ca_f_expect")}: ${v.c.share(o.right_bp)}`)}</span></span>${v.btn(`bank:drop:${o.question}`, "sch_q_all_points")}</li>`).join("")}</ul><div class="acl-form">${v.field("sbWhy", "bwhy", "of_credit_reason", this.t("sch_q_why_eg"))}</div>` : "";
        const sit = p.closed || !left.length ? "" : `<h3>${shEsc(this.t("sch_q_take"))}</h3>${s && s.sent === null ? `<p><strong dir="auto">${shEsc(v.name(this.taker))}</strong> · ${shEsc(this.t("tc_until", { time: this.clock(s.ends).slice(11) }))}</p>${sheetHtml({ t: v.c.t, esc: shEsc, act: "of:sch:bank:press:", input: "of:sch:bankq:" }, B.sheet(id, this.taker), this.typed)}<div class="acl-acts">${v.btn("bank:hand:", "sch_q_hand_in", "primary")}</div>` : `<div class="acl-form">${v.select("sbTaker", "btaker", "sch_learner", left.map((l) => [l.id, l.name]))}</div><div class="acl-acts">${v.btn("bank:start:", "sch_q_start")}</div>`}`;
        return v.section(this.title(p.work), `${v.table(["sch_learner", "pl_col_points", "sch_mark", "sch_q_after"], rows)}${this.note("sch_q_confirm")}${open}${look}${sit}${p.closed ? "" : `<div class="acl-acts">${v.btn("bank:close:", "sch_q_close")}</div>${this.note("sch_q_close_how")}`}`);
    }
    makeHtml() {
        const v = this.v, E = v.E, used = new Set(this.B.papers.map((p) => p.work)), works = E.works.filter((w) => !used.has(w.id) && w.term === v.termNow()?.id);
        if (!works.length)
            return v.section(this.t("sch_q_make"), this.note("sch_q_work_first"));
        const sel = v.select("sbWork", "bwork", "sch_work", works.map((w) => [w.id, `${this.title(w.id)} · ${`${this.t("pl_col_points")}: ${w.max}`}`])), w = works.find((x) => x.id === v.f["bwork"]) ?? works[0], topics = this.B.topics(w.subject).filter((x) => x.ready);
        const now = topics.reduce((n, x) => { const q = this.B.questions.find((y) => y.subject === w.subject && y.bank === x.topic && y.ok && !y.retired); return n + q.points * Math.max(0, shInt(v.f[`bn-${x.topic}`] ?? "") || 0); }, 0);
        return v.section(this.t("sch_q_make"), `<div class="acl-form">${sel}${topics.map((x, i) => `<label class="of-field" for="sbN${i}"><span dir="auto">${shEsc(`${x.topic} (${x.ready})`)}</span><input id="sbN${i}" data-in="of:sch:f:bn-${shEsc(x.topic)}" inputmode="numeric" autocomplete="off" value="${shEsc(v.f[`bn-${x.topic}`] ?? "")}" placeholder="${shEsc(this.t("of_grid_eg", { x: "2" }))}"></label>`).join("")}${v.field("sbM", "bmin", "sn_f_minutes", "30", "numeric")}${v.field("sbD", "bday", "of_col_date", shAdd(v.c.today, 1), "numeric")}${v.field("sbF", "bfrom", "ag_start", "09:00", "numeric")}${v.field("sbT", "bto", "sch_q_to", "12:00", "numeric")}</div>
      <p class="note">${shEsc(this.t("pl_col_points"))}: ${this.score(now, w.max)}</p>${topics.length ? `<div class="acl-acts">${v.btn("bank:make:", "sch_q_make", "primary")}</div>` : this.note("sch_why_bank_small")}`);
    }
    act(rest) {
        if (!rest.startsWith("bank:"))
            return false;
        const v = this.v, f = v.f, B = this.B, [k = "", a = "", b = ""] = rest.slice(5).split(":");
        v.note = null;
        if (k === "g") {
            const n = this.grid().act(rest.slice(7));
            if (n > 0)
                v.note = { ok: true, text: this.t("of_grid_added", { n }) };
        }
        else if (k === "save")
            this.save();
        else if (k === "check")
            v.said(B.check(v.who, a));
        else if (k === "out")
            v.said(B.retire(v.who, a));
        else if (k === "open") {
            this.paper = this.paper === a ? "" : a;
            this.taker = "";
            this.typed = {};
        }
        else if (k === "make")
            this.make();
        else if (k === "start") {
            const l = f["btaker"] ?? "";
            if (v.said(B.start(this.paper, l, v.E.now()), "acl_ok_kept")) {
                this.taker = l;
                this.typed = {};
            }
        }
        else if (k === "press") {
            const q = B.sheet(this.paper, this.taker).find((x) => x.id === a);
            if (q)
                sheetPress(this.typed, q, Number(b));
        }
        else if (k === "hand") {
            const at = v.E.now(), qs = B.sheet(this.paper, this.taker);
            if (v.said(B.handIn(this.paper, this.taker, Object.fromEntries(qs.flatMap((q) => { const x = sheetAnswer(q, this.typed[q.id]); return x === null ? [] : [[q.id, { a: x, at }]]; })), at), "acl_ok_kept")) {
                this.taker = "";
                this.typed = {};
            }
        }
        else if (k === "give") {
            const [l = "", q = ""] = a.split("/"), key = `bg-${l}-${q}`;
            if (v.said(B.give(v.who, this.paper, l, q, shInt(f[key] ?? ""))))
                delete f[key];
        }
        else if (k === "drop") {
            const r = B.drop(v.who, this.paper, a, f["bwhy"] ?? "");
            if (v.said(r, "acl_ok_kept")) {
                f["bwhy"] = "";
                if (r.confirmed?.length)
                    v.note = { ok: true, text: this.t("sch_q_dropped_final", { list: r.confirmed.map((x) => v.name(x)).join(", ") }) };
            }
        }
        else if (k === "close")
            v.said(B.close(v.who, this.paper), "acl_ok_kept");
        return true;
    }
    make() {
        const v = this.v, f = v.f, w = v.E.works.find((x) => x.id === f["bwork"]);
        if (!w)
            return;
        const picks = this.B.topics(w.subject).map((x) => ({ bank: x.topic, level: null, n: shInt(f[`bn-${x.topic}`] ?? "") || 0 })), day = Date.parse(`${(f["bday"] ?? "").trim()}T00:00:00Z`) / 1000 - v.c.offset(), r = this.B.make(v.who, { work: w.id, picks, minutes: shInt(f["bmin"] ?? ""), from: day + sbMin(f["bfrom"] ?? "") * 60, to: day + sbMin(f["bto"] ?? "") * 60 });
        if (v.said(r)) {
            for (const p of picks)
                delete f[`bn-${p.bank}`];
            f["bwork"] = "";
            this.paper = r.id;
        }
    }
    input(rest, value) {
        if (rest.startsWith("bank:g:")) {
            this.grid().input(rest.slice(7), value);
            return true;
        }
        if (!rest.startsWith("bankq:"))
            return false;
        const [id = "", at] = rest.slice(6).split(":"), q = this.B.sheet(this.paper, this.taker).find((x) => x.id === id);
        if (q) {
            if (at === undefined)
                this.typed[id] = value;
            else
                sheetPlace(this.typed, q, Number(at), value);
        }
        return true;
    }
    /** The labelled sample: a maths bank, a quiz under way with an answer waiting for the teacher, and a draft from LynkAssist. */
    sample(s) {
        const { B, v } = this, E = v.E, now = E.now(), t = this.t, one = (text, options, right) => B.add("tia", { subject: s.M, bank: t("sch_q_topic_eg"), kind: "one", level: "easy", points: 2, text, options, right: [right] }).id;
        const q = [one("1/2 + 1/4 = ?", ["3/4", "2/6", "1/6"], 0), one("1/3 + 1/3 = ?", ["2/6", "2/3", "1/9"], 1), one("3/4 − 1/2 = ?", ["2/4", "1/2", "1/4"], 2)], n = B.add("tia", { subject: s.M, bank: `${s.M} 2`, kind: "number", level: "middle", points: 3, text: "0.25 × 8 = ?", number: { is: "2", within: "0" } }).id, o = B.add("tia", { subject: s.M, bank: `${s.M} 3`, kind: "open", level: "hard", points: 5, text: t("sch_q_text_eg") }).id;
        for (const x of [...q, n, o])
            B.check("ama", x);
        B.add("tia", { subject: s.M, bank: t("sch_q_topic_eg"), kind: "yes_no", level: "easy", points: 2, text: "1/2 > 1/3 ?", right: [0] }, "lynkassist");
        const work = E.addWork("tia", { cls: s.b, subject: s.M, term: s.term, title: t("sch_quiz"), max: 12, weight: 4000 }).id;
        const tom = E.roll(s.b).find((l) => l.id !== s.ida).id, p = B.make("tia", { work, picks: [{ bank: t("sch_q_topic_eg"), level: null, n: 2 }, { bank: `${s.M} 2`, level: null, n: 1 }, { bank: `${s.M} 3`, level: null, n: 1 }], minutes: 30, from: now - 3600, to: now + 7200 }).id;
        if (!p)
            return;
        const hand = (l, wrong, words) => { B.start(p, l, now - 1800); let k = 0; B.handIn(p, l, Object.fromEntries(B.sheet(p, l).map((x) => [x.id, { a: x.kind === "one" ? (k++ < wrong ? (B.question(x.id).right[0] + 1) % 3 : B.question(x.id).right[0]) : x.kind === "number" ? "2" : words, at: now - 900 }])), now - 600); };
        hand(s.ida, 1, t("sch_q_answer_eg"));
        B.start(p, tom, now - 300);
        this.paper = p;
        this.taker = tom;
    }
}
