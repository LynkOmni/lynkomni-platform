/** Learning on screen (build section 7, blueprint 78.4 to 78.6; catalog/academy.v1.json): a person's courses, lessons, quizzes with their
 *  answers explained, cards to remember, notes, the study helper that answers only from the course, practice talks, coding practice
 *  and certificates. One view for the account site (My learning) and for staff in the Business app, drawn only here from
 *  ts/src/academylive.ts. Words live in web/academy (prefix ac_); a sample course holds word names, so it reads in every language.
 *  The host binds data-act and data-in with the prefix it gives. */
import { ACADEMY_RULES } from "./academy.generated.js";
import { acCard, acHelp, acTalkSay, acTalkStart } from "./academy.js";
import { aaRevision } from "./academyassist.js";
import { acTry } from "./academycode.js";
import { LiveAcademy } from "./academylive.js";
import { noticeHtml } from "./errorbox.js";
import { eyeWordHtml } from "./eye.js";
import { dayNumber, fromDayNumber } from "./books.js";
export const acaEsc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** A sample's text is a word name and reads in the reader's language; what people typed shows exactly as they typed it. */
export const alSay = (t, s) => (s ? (/^ac_s_\w+$/.test(s) ? t(s) : s) : "");
export const alList = (t, w) => alSay(t, w).split(/[,،、，፣]/).map((x) => x.trim()).filter(Boolean);
/** What a refusal says: several reasons share one plain sentence with its fix. */
const AL_WHY = { role: "role", teacher: "role", own: "own", watcher: "own", watcher_teaches: "own", plan: "plan", problems: "problems", question: "question", reason: "reason", points: "points", team: "team", to: "to", course: "to", due: "due", tries: "tries", wait: "wait", online: "online", not_open: "not_open", children: "children", clash: "clash", video: "video", consent: "consent", path_circle: "path", empty: "empty", title: "empty", language: "empty", price: "price", refund: "price", waits_mark: "waits", place: "place", same: "same", skill: "skill", not_done: "skill" };
export const alWhy = (why) => `ac_why_${AL_WHY[why ?? ""] ?? "state"}`;
const en = (s) => ({ x: s });
/** The sample academy: three courses in the reader's own language, five people of a team, one late, one renewal. */
export function acSample(day) {
    const A = new LiveAcademy("Mama's Kitchen", "pro", { join: () => ({ ok: true }) }), d = (n) => fromDayNumber(dayNumber(day) + n), must = (r) => { if (!r.ok)
        throw new Error(`sample: ${r.why}`); return r.id ?? ""; };
    for (const u of ["ac_s_u1", "ac_s_u2"])
        A.addUnit(u);
    for (const [id, name, role, job, unit] of [["marie", "Marie", "owner", "", ""], ["jean", "Jean", "lead", "", ""], ["rita", "Rita", "author", "", ""], ["tom", "Tom", "teacher", "", ""], ["sara", "Sara", "teacher", "", ""], ["paul", "Paul", "manager", "", "ac_s_u1"]])
        must(A.addPerson({ id, name, role, job, unit }));
    for (const [id, name, unit] of [["amina", "Amina", "ac_s_u1"], ["ben", "Ben", "ac_s_u1"], ["chloe", "Chloé", "ac_s_u1"], ["dana", "Dana", "ac_s_u1"], ["eli", "Eli", "ac_s_u1"], ["femi", "Femi", "ac_s_u1"], ["grace", "Grace", "ac_s_u2"], ["hugo", "Hugo", "ac_s_u2"]])
        must(A.addPerson({ id, name, job: "ac_s_j1", unit, boss: "paul" }));
    A.places.push({ id: "office", name: "ac_s_office" });
    const q = (c, x, n) => void must(A.addQuestion("rita", c, { bank: "main", level: "easy", points: 1, id: `${c}.q${n}`, ...x }));
    const fire = must(A.build("rita", { title: "ac_s_fire", langs: ["x"], day: d(-90), months: 12, skill: "ac_s_fire", open: true }));
    q(fire, { kind: "one", text: "ac_s_q1", options: ["ac_s_q1a", "ac_s_q1b", "ac_s_q1c"], right: [1], explain: "ac_s_q1e" }, 1);
    q(fire, { kind: "yes_no", text: "ac_s_q2", right: [1], explain: "ac_s_q2e" }, 2);
    q(fire, { kind: "number", text: "ac_s_q3", number: { is: "3", within: "0" }, explain: "ac_s_q3e" }, 3);
    must(A.addLesson("rita", fire, { title: "ac_s_f1t", kind: "text", minutes: 5, text: en("ac_s_f1"), simple: en("ac_s_f1s"), preview: true }));
    must(A.addLesson("rita", fire, { title: "ac_s_f2t", kind: "text", minutes: 5, text: en("ac_s_f2"), release: { kind: "in_order" } }));
    must(A.addLesson("rita", fire, { title: "ac_s_f3t", kind: "quiz", minutes: 5, picks: [{ bank: "main", level: null, n: 3 }], pass: 6000, attempts: 3, release: { kind: "in_order" } }));
    const care = must(A.build("rita", { title: "ac_s_care", langs: ["x"], day: d(-60), open: true }));
    must(A.addLesson("rita", care, { title: "ac_s_c1t", kind: "talk", minutes: 5, talk: [{ say: "ac_s_c1a", goals: [{ id: "sorry", words: ["ac_s_w1"], tip: "ac_s_c1x" }, { id: "ask", words: ["ac_s_w2"], tip: "ac_s_c1y" }] }, { say: "ac_s_c1b", goals: [{ id: "fix", words: ["ac_s_w3"], tip: "ac_s_c1z" }] }] }));
    must(A.addLesson("rita", care, { title: "ac_s_c2t", kind: "assignment", minutes: 15, text: en("ac_s_c2"), points: 20, pass: 6000 }));
    const code = must(A.build("rita", { title: "ac_s_code", langs: ["x"], day: d(-40), open: true }));
    must(A.addLesson("rita", code, { title: "ac_s_d1t", kind: "text", minutes: 5, text: en("ac_s_d1") }));
    must(A.addLesson("rita", code, { title: "ac_s_d2t", kind: "code", minutes: 10, text: en("ac_s_d2"), code: [{ typed: ["3"], prints: "6" }, { typed: ["10"], prints: "20" }] }));
    for (const c of [fire, care, code]) {
        must(A.send("rita", c, d(-40)));
        must(A.decide("jean", c, true, d(-40)));
        must(A.setTeachers("jean", c, ["tom"]));
    }
    must(A.assign("jean", { courses: [fire], to: { kind: "unit", id: "ac_s_u1" }, days: 30, day: d(-35) }));
    must(A.assign("jean", { courses: [care], to: { kind: "unit", id: "ac_s_u2" }, days: 40, day: d(-35) }));
    const pass = (p, on) => { must(A.start(p, fire, d(on))); for (const n of [1, 2])
        must(A.finish(p, fire, `${fire}.l${n}`, d(on))); const t = must(A.sit(p, fire, `${fire}.l3`, 0, d(on))); must(A.handIn(t, { [`${fire}.q1`]: { a: 1, at: 0 }, [`${fire}.q2`]: { a: 1, at: 0 }, [`${fire}.q3`]: { a: p === "ben" ? "2" : "3", at: 0 } }, 1, d(on))); };
    for (const [p, on] of [["ben", -30], ["chloe", -20], ["dana", -8], ["eli", -6], ["paul", -30]])
        pass(p, on);
    must(A.start("amina", fire, d(-3)));
    must(A.finish("amina", fire, `${fire}.l1`, d(-3)));
    must(A.start("femi", fire, d(-32)));
    must(A.finish("femi", fire, `${fire}.l1`, d(-32)));
    must(A.start("grace", care, d(-10)));
    must(A.finish("grace", care, `${care}.l1`, d(-10)));
    must(A.giveWork("grace", care, `${care}.l2`, "ac_s_work", d(-2)));
    must(A.suggest("grace", care, `${care}.l2`, 14, "ac_s_idea"));
    must(A.ask("dana", fire, `${fire}.l1`, "ac_s_ask1", d(-1)));
    must(A.ask("ben", fire, `${fire}.l2`, "ac_s_ask2", d(-9)));
    must(A.answerAsk("tom", A.asks[1].id, "ac_s_ans2"));
    must(A.askExempt("femi", "femi", fire, "long_absence", d(60), d(-1)));
    must(A.planLive("jean", { course: fire, lesson: `${fire}.l1`, teacher: "tom", start: Date.parse(`${d(3)}T09:00:00Z`), minutes: 60, seats: 12 }));
    return A;
}
export class LearnView {
    c;
    A;
    who;
    course = "";
    lesson = "";
    note = null;
    sampleOn = false;
    f = {};
    help = null;
    talk = null;
    said = [];
    runs = null;
    simple = false;
    plan = false;
    card = 0;
    shown = false;
    constructor(c, A, who) {
        this.c = c;
        this.A = A;
        this.who = who;
    }
    t = (k, v) => this.c.t(k, v);
    say = (s) => alSay(this.c.t, s);
    text(l, simple = false) { const m = simple && l.simple ? l.simple : l.text; return this.say(m[this.c.lang()] ?? m[this.c.lang().split("-")[0]] ?? m["x"] ?? Object.values(m)[0]); }
    btn(act, word, cls = "secondary", more = "") { return `<button class="${cls}" data-act="${this.c.prefix}${acaEsc(act)}"${more}>${acaEsc(this.t(word))}</button>`; }
    ok(r, word) { this.note = r.ok ? { ok: true, text: this.t(word) } : { ok: false, text: this.t(alWhy(r.why)) }; return r.ok; }
    noteHtml() { const n = this.note; return !n ? "" : n.ok ? noticeHtml(this.t, { level: "success", text: n.text }) : noticeHtml(this.t, { level: "error", text: n.text, how: this.t("ac_ask_teacher") }); }
    day = (d) => { const l = this.c.lang(); return new Intl.DateTimeFormat(/^[a-z]{2,3}(-|$)/.test(l) && !l.startsWith("xx") ? l : "en", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`)); };
    /** The place this page is at, for Back and Forward. */
    place() { return this.lesson || this.course; }
    goto(place) { this.clear(); this.course = ""; this.lesson = ""; for (const c of this.A.courses)
        if (c.id === place)
            this.course = c.id;
        else if (place.startsWith(`${c.id}.`)) {
            this.course = c.id;
            this.lesson = place;
        } }
    clear() { this.note = null; this.f = {}; this.help = null; this.plan = false; this.talk = null; this.said = []; this.runs = null; this.simple = false; this.card = 0; this.shown = false; }
    reset() { this.clear(); this.course = ""; this.lesson = ""; }
    /** The page's inside, without its heading: the list of courses, one course, or one lesson. */
    html() {
        const e = this.course ? this.A.enrol(this.who, this.course) : undefined;
        if (this.course && !e)
            this.course = "";
        if (!e)
            return `<div class="al">${this.noteHtml()}${this.home()}</div>`;
        const l = this.lesson ? this.A.lessonsOf(e).find((x) => x.id === this.lesson) : undefined;
        return `<div class="al">${l ? this.lessonPage(e, l) : this.coursePage(e)}</div>`;
    }
    bar(e) { const p = this.A.progress(e); return `<div class="al-bar" role="img" aria-label="${acaEsc(this.t("ac_done_of", { n: p.done, all: p.all }))}"><i style="inline-size:${p.all ? Math.floor((p.done * 100) / p.all) : 0}%"></i></div><p class="note">${acaEsc(this.t("ac_done_of", { n: p.done, all: p.all }))}${p.done < p.all ? ` · ${acaEsc(this.t("ac_minutes_left", { n: p.minutes }))}` : ""}</p>`; }
    home() {
        const A = this.A, day = this.c.today(), duty = new Map(A.duties(this.who, day).map((d) => [d.course, d])), mine = A.enrols.get(this.who) ?? [], ids = [...new Set([...duty.keys(), ...mine.map((e) => e.course), ...A.courses.filter((c) => A.mayLearn(this.who, c.id, day)).map((c) => c.id)])];
        const cards = ids.map((id) => {
            const c = A.course(id), e = A.enrol(this.who, id), d = duty.get(id), going = !!e && !e.done, state = d && d.state !== "done" ? this.t(d.state === "exempt" ? "ac_st_exempt" : `ac_due_${d.state}`, { day: this.day(d.due) }) : e?.done ? this.t("ac_st_done") : "";
            const again = !!e?.done && (!d || d.state === "done" || d.state === "exempt");
            return `<section class="of-form al-card" data-item="course"><h2>${acaEsc(this.say(c.title))}</h2>${state ? `<p class="al-state">${this.c.icon(d?.state === "late" ? "ui-info" : e?.done && !going ? "ui-check" : "ui-doc")}<strong>${acaEsc(state)}</strong></p>` : ""}${going || again ? this.bar(e) : ""}<div class="acl-acts">${this.btn(`${again ? "look" : "open"}:${id}`, going ? "ac_go_on" : again ? "ac_look" : "ac_start", again ? "secondary" : "primary")}</div></section>`;
        });
        const certs = A.certsOf(this.who).map((x) => ({ x, s: A.check(x.code, day) })).map(({ x, s }) => `<li><span><strong>${acaEsc(this.say(s.course))}</strong><br><span class="note">${acaEsc(this.t(`ac_cert_${s.state}`))} · ${acaEsc(s.until ? this.t("ac_cert_until", { day: this.day(s.until) }) : this.day(x.day))}</span><br><span class="note">${acaEsc(this.t("ac_cert_code"))} <bdi class="al-code">${acaEsc(x.code)}</bdi></span>${A.course(x.course).skill && s.state !== "withdrawn" && s.state !== "expired" ? (A.skills.some((k) => k.person === this.who && k.course === x.course) ? `<br><span class="note">${acaEsc(this.t("ac_skill_shared"))}</span>` : `</span><span>${this.btn(`skill:${x.course}`, "ac_skill_share", "secondary")}`) : ""}</span></li>`).join("");
        const due = Object.values(A.cards.get(this.who) ?? {}).filter((x) => x.due <= day).length;
        return `${cards.length ? `<div class="al-cards">${cards.join("")}</div>` : `<div class="of-empty"><p>${acaEsc(this.t("ac_none_yet"))}</p></div>`}${due ? `<p class="note">${acaEsc(this.t("ac_cards_due", { n: due }))}</p>` : ""}${certs ? `<section class="of-form"><h2>${acaEsc(this.t("ac_certs"))}</h2><p class="note">${acaEsc(this.t("ac_cert_rule"))}</p><ul class="rows">${certs}</ul></section>` : ""}`;
    }
    coursePage(e) {
        const A = this.A, c = A.course(e.course), day = this.c.today(), rows = A.lessonsOf(e).map((l, i) => {
            const done = !!e.lessons[l.id], o = A.opens(e, l.id, day), w = e.work[l.id], state = done ? this.t("ac_l_done") : w && w.points === null ? this.t("ac_l_marking") : !o.open ? (o.day ? this.t("ac_l_opens", { day: this.day(o.day) }) : this.t("ac_l_after")) : this.t("ac_minutes", { n: l.minutes });
            return `<li class="al-row"><span class="al-n">${done ? this.c.icon("ui-check") : i + 1}</span><span class="al-t"><strong>${acaEsc(this.say(l.title))}</strong><br><span class="note">${acaEsc(this.t(`ac_k_${l.kind}`))} · ${acaEsc(state)}</span></span>${o.open || done ? this.btn(`lesson:${l.id}`, done ? "ac_look" : "ac_open", done || A.next(e, day)?.lesson !== l.id ? "secondary" : "primary", ` aria-label="${acaEsc(`${this.t(done ? "ac_look" : "ac_open")}: ${this.say(l.title)}`)}"`) : ""}</li>`;
        }).join("");
        const asked = A.answered(e.course).map((q) => `<li><span><strong>${acaEsc(this.say(q.text))}</strong><br>${acaEsc(this.say(q.answer))}</span></li>`).join("");
        return `<div class="acl-acts">${this.btn("home", "ac_all_courses", "link")}</div>${this.noteHtml()}<section class="of-form"><h2>${acaEsc(this.say(c.title))}</h2>${this.bar(e)}<ol class="al-list">${rows}</ol><div class="acl-acts">${this.btn(`pack:${e.course}`, "ac_take")}</div></section>${this.planHtml(e)}${this.helper(e)}${asked ? `<section class="of-form"><h2>${acaEsc(this.t("ac_answered"))}</h2><p class="note">${acaEsc(this.t("ac_answered_note"))}</p><ul class="rows">${asked}</ul></section>` : ""}`;
    }
    /** LynkAssist's revision plan: which lesson on which day, and why. Never an answer. */
    planHtml(e) {
        if (e.done && !this.plan)
            return "";
        const L = this.A.lessonsOf(e), day = this.c.today(), rows = this.plan ? aaRevision(e, L, day, (x) => this.say(x), (l) => this.text(l)) : [];
        return `<section class="of-form"><h2>${acaEsc(this.t("ac_rp_title"))}</h2><p class="note">${acaEsc(this.t("ac_rp_rule"))}</p>${this.plan ? (rows.length ? `<ul class="rows">${rows.map((r) => `<li><span><strong>${acaEsc(this.say(L.find((l) => l.id === r.lesson).title))}</strong><br><span class="note">${acaEsc(this.day(r.day))} · ${acaEsc(this.t(`ac_rp_${r.why}`))}</span></span></li>`).join("")}</ul>` : `<p>${acaEsc(this.t("ac_rp_none"))}</p>`) : `<div class="acl-acts">${this.btn("plan", "ac_rp_make")}</div>`}</section>`;
    }
    helper(e) {
        const h = this.help, L = this.A.lessonsOf(e), where = (id) => (id ? this.t("ac_h_from", { lesson: this.say(L.find((l) => l.id === id)?.title) }) : "");
        if (!L.some((l) => this.text(l) && l.kind === "text"))
            return "";
        const out = !h ? "" : h.kind === "found" ? `<blockquote class="al-quote"><p>${acaEsc(h.text)}</p><p class="note">${acaEsc(where(h.lesson))}</p></blockquote>` : `<p><strong>${acaEsc(this.t(`ac_h_${h.kind}`))}</strong>${h.kind === "quiz_open" && h.lesson ? ` ${acaEsc(where(h.lesson))}` : ""}</p>${h.kind === "not_covered" ? `<div class="acl-acts">${this.btn("ask", "ac_h_teacher")}</div>` : ""}`;
        return `<section class="of-form"><h2>${acaEsc(this.t("ac_h_title"))}</h2><p class="note">${acaEsc(this.t("ac_h_rule"))}</p>${this.box("alAsk", "ask", "ac_h_label", "ac_h_eg", true)}<div class="acl-acts">${this.btn("help", "ac_h_find", "primary")}</div><div aria-live="polite">${out}</div></section>`;
    }
    box(id, key, label, eg, big = false, code = false) {
        const p = this.c.prefix, v = acaEsc(this.f[key] ?? ""), ph = acaEsc(this.t("ac_eg_is", { x: this.t(eg) }));
        const inside = !big ? `<input id="${id}" autocomplete="off" data-in="${p}f:${key}" data-draft placeholder="${ph}" value="${v}">` : code ? `<textarea id="${id}" class="of-note al-code-box" rows="7" dir="ltr" spellcheck="false" autocapitalize="off" autocomplete="off" data-names="off" data-in="${p}f:${key}" data-draft placeholder="${ph}">${v}</textarea>` : `<textarea id="${id}" class="of-note" rows="4" data-in="${p}f:${key}" data-draft placeholder="${ph}">${v}</textarea>`;
        return `<label class="of-field al-wide" for="${id}"><span>${acaEsc(this.t(label))}</span>${inside}</label>`;
    }
    // ---- one lesson -------------------------------------------------------------------------------------------------------------------
    lessonPage(e, l) {
        const done = !!e.lessons[l.id], ls = this.A.lessonsOf(e), next = ls[ls.findIndex((x) => x.id === l.id) + 1], body = l.kind === "quiz" || l.kind === "exam" ? this.quiz(e, l) : l.kind === "talk" ? this.talkHtml(l) : l.kind === "code" ? this.codeHtml(l) : l.kind === "assignment" ? this.workHtml(e, l) : this.read(l);
        const finish = done ? `<p class="al-state">${this.c.icon("ui-check")}<strong>${acaEsc(this.t("ac_l_done"))}</strong></p>${next && this.A.opens(e, next.id, this.c.today()).open ? `<div class="acl-acts">${this.btn(`lesson:${next.id}`, "ac_next", "primary")}</div>` : ""}` : ["quiz", "exam", "assignment", "live"].includes(l.kind) ? "" : `<div class="acl-acts">${this.btn("finish", "ac_finish", l.kind === "talk" || l.kind === "code" ? "secondary" : "primary")}</div>`;
        return `<div class="acl-acts">${this.btn("course", "ac_back_course", "link")}</div>${this.noteHtml()}<section class="of-form"><h2>${acaEsc(this.say(l.title))}</h2>${body}${finish}</section>${this.extras(l)}`;
    }
    read(l) { const s = this.simple; return `<div class="al-read">${this.text(l, s).split(/\n+/).map((p) => `<p>${acaEsc(p)}</p>`).join("")}</div>${l.simple ? `<div class="acl-acts">${this.btn("simple", s ? "ac_full" : "ac_simple")}</div>` : ""}`; }
    /** Notes and cards beside a lesson that is read. */
    extras(l) {
        if (l.kind !== "text")
            return "";
        const notes = (this.A.notes.get(this.who) ?? []).filter((n) => n.lesson === l.id), marked = (this.A.marks.get(this.who) ?? []).includes(l.id), bank = this.A.course(this.course).bank.filter((q) => q.explain), q = bank[this.card % Math.max(1, bank.length)], done = !!this.A.enrol(this.who, this.course).done;
        return `<section class="of-form"><h2>${acaEsc(this.t("ac_notes"))}</h2>${notes.length ? `<ul class="rows">${notes.map((n) => `<li>${acaEsc(n.text)}</li>`).join("")}</ul>` : ""}${this.box("alNote", "note", "ac_note_label", "ac_note_eg", true)}<div class="acl-acts">${this.btn("note", "ac_note_keep")}${this.btn("mark", marked ? "ac_unmark" : "ac_mark_page")}</div></section>
      ${done && q ? `<section class="of-form"><h2>${acaEsc(this.t("ac_cards"))}</h2><p>${acaEsc(this.say(q.text))}</p>${this.shown ? `<p><strong>${acaEsc(this.say(q.explain))}</strong></p><div class="acl-acts">${this.btn(`card:yes:${q.id}`, "ac_card_knew", "primary")}${this.btn(`card:no:${q.id}`, "ac_card_not")}</div>` : `<div class="acl-acts">${eyeWordHtml("primary", `${this.c.prefix}show`, this.t("ac_card_show"))}</div>`}<p class="note">${acaEsc(this.t("ac_cards_rule"))}</p></section>` : ""}`;
    }
    answerOf(q) { const v = this.f[`q:${q.id}`]; if (v === undefined || v === "")
        return null; return q.kind === "one" || q.kind === "yes_no" ? Number(v) : q.kind === "many" ? v.split(",").filter(Boolean).map(Number) : q.kind === "order" || q.kind === "match" ? v.split(",").map(Number) : v; }
    question(q, t, i) {
        const key = `q:${q.id}`, v = this.f[key] ?? "", order = t.paper.options[q.id] ?? (q.options ?? []).map((_, k) => k), name = `al-${q.id}`, act = (x) => ` data-act="${this.c.prefix}pick:${acaEsc(q.id)}:${x}"`;
        const pick = (k, label, on, kind) => `<button type="button" class="al-pick${on ? " on" : ""}" role="${kind}" aria-checked="${on}"${act(String(k))}><i class="alq-tick ${kind}"></i><span>${acaEsc(label)}</span></button>`;
        const choose = (id, k, label) => { const cur = v ? v.split(",").map(Number) : []; return `<label class="of-field" for="${id}"><span>${acaEsc(label)}</span><select id="${id}" data-in="${this.c.prefix}place:${acaEsc(q.id)}:${k}">${["", ...order].map((o) => `<option value="${o}"${String(cur[k] ?? "") === String(o) || (o === "" && (cur[k] ?? -1) < 0) ? " selected" : ""}>${o === "" ? "—" : acaEsc(this.say(q.options[o]))}</option>`).join("")}</select></label>`; };
        const body = q.kind === "one" ? order.map((k) => pick(k, this.say(q.options[k]), v === String(k), "radio")).join("") : q.kind === "yes_no" ? [0, 1].map((k) => pick(k, this.t(k ? "ac_no" : "ac_yes"), v === String(k), "radio")).join("") : q.kind === "many" ? order.map((k) => pick(k, this.say(q.options[k]), v.split(",").includes(String(k)), "checkbox")).join("")
            : q.kind === "order" ? q.options.map((_, k) => choose(`${name}-${k}`, k, this.t("ac_step_n", { n: k + 1 }))).join("") : q.kind === "match" ? q.left.map((x, k) => choose(`${name}-${k}`, k, this.say(x))).join("") : this.box(name, key, "ac_your_answer", q.kind === "number" ? "ac_eg_number" : "ac_eg_answer", q.kind === "open");
        return `<fieldset class="al-q"><legend>${acaEsc(`${i + 1}. ${this.say(q.text)}`)}</legend>${q.kind === "many" ? `<p class="note">${acaEsc(this.t("ac_pick_all"))}</p>` : ""}${body}</fieldset>`;
    }
    quiz(e, l) {
        const ts = e.tries.filter((t) => t.lesson === l.id), t = ts[ts.length - 1], most = l.attempts ?? ACADEMY_RULES.marks.attempts_default, left = most - ts.filter((x) => !x.void).length;
        if (t && !t.sent)
            return `<p class="note">${acaEsc(this.t("ac_quiz_rule", { p: Math.ceil((l.pass ?? ACADEMY_RULES.marks.pass_default) / 100), n: left + 1 }))}</p>${t.bank.map((q, i) => this.question(q, t, i)).join("")}<div class="acl-acts">${this.btn("hand", "ac_hand_in", "primary")}</div>`;
        const m = t?.mark, seen = t ? this.A.explained(t.id, false) : null;
        const result = !t || !m ? "" : `<p class="al-state">${this.c.icon(m.passed ? "ui-check" : "ui-info")}<strong>${acaEsc(this.t(m.open.length ? "ac_l_marking" : m.passed ? "ac_passed" : "ac_not_yet", { p: (m.bp / 100).toFixed(m.bp % 100 ? 2 : 0) }))}</strong></p>${seen ? seen.map((q, i) => `<div class="al-q"><p><strong>${acaEsc(`${i + 1}. ${this.say(q.text)}`)}</strong></p>${q.explain ? `<p>${acaEsc(this.say(q.explain))}</p>` : ""}</div>`).join("") : `<p class="note">${acaEsc(this.t("ac_explained_later"))}</p>`}`;
        return `${result}${e.lessons[l.id] || m?.open.length ? "" : left > 0 ? `<p class="note">${acaEsc(this.t("ac_tries_left", { n: left }))}</p><div class="acl-acts">${this.btn("sit", ts.length ? "ac_again" : "ac_begin", "primary")}</div>` : `<p>${acaEsc(this.t("ac_why_tries"))}</p>`}`;
    }
    turns(l) { return (l.talk ?? []).map((x) => ({ say: this.say(x.say), goals: x.goals.map((g) => ({ id: g.id, words: g.words.flatMap((w) => alList(this.c.t, w)), tip: this.say(g.tip) })) })); }
    talkHtml(l) {
        const T = this.turns(l), s = (this.talk ??= acTalkStart()), lines = [...this.said.map((x) => `<li class="${x.me ? "me" : ""}"><span class="sr-only">${acaEsc(this.t(x.me ? "ac_you" : "ac_them"))}: </span>${acaEsc(x.text)}</li>`), ...(s.over ? [] : [`<li><span class="sr-only">${acaEsc(this.t("ac_them"))}: </span>${acaEsc(T[s.turn].say)}</li>`])].join("");
        const met = s.met.length, end = s.over ? `<div class="al-q"><p><strong>${acaEsc(this.t("ac_talk_met", { n: met, all: met + s.missed.length }))}</strong></p>${s.missed.length ? `<ul class="rows">${s.missed.map((m) => `<li>${acaEsc(m.tip)}</li>`).join("")}</ul>` : ""}<p class="note">${acaEsc(this.t("ac_talk_rule"))}</p><div class="acl-acts">${this.btn("talk:new", "ac_again")}</div></div>` : `${this.box("alSay", "say", "ac_your_answer", "ac_talk_eg", true)}<div class="acl-acts">${this.btn("talk:say", "ac_talk_send", "primary")}</div>`;
        return `<p class="note">${acaEsc(this.t("ac_talk_how"))}</p><ul class="al-talk" aria-live="polite">${lines}</ul>${end}`;
    }
    codeHtml(l) {
        const r = this.runs, rows = r?.map((x, i) => `<li>${this.c.icon(x.right ? "ui-check" : "ui-info")}<span><strong>${acaEsc(this.t(x.right ? "ac_code_right" : "ac_code_not", { n: i + 1 }))}</strong><br>${acaEsc(this.t("ac_code_wanted"))} <bdi class="al-code">${acaEsc(l.code[i].prints)}</bdi><br>${x.run.ok || x.run.out ? `${acaEsc(this.t("ac_code_got"))} <bdi class="al-code">${acaEsc(x.run.out.trimEnd() || "—")}</bdi>` : ""}${x.run.ok ? "" : `<br>${acaEsc(this.t(`ac_run_${x.run.why}`))} ${acaEsc(this.t("ac_code_line", { n: x.run.line ?? 1 }))}`}</span></li>`).join("") ?? "";
        return `${this.read(l)}${this.box("alCode", "code", "ac_code_label", "ac_code_eg", true, true)}<div class="acl-acts">${this.btn("run", "ac_code_run", "primary")}</div>${rows ? `<ul class="al-runs" aria-live="polite">${rows}</ul>` : ""}<p class="note">${acaEsc(this.t("ac_code_rule"))}</p>`;
    }
    workHtml(e, l) {
        const w = e.work[l.id];
        if (!w)
            return `${this.read(l)}${this.box("alWork", "work", "ac_your_answer", "ac_work_eg", true)}<div class="acl-acts">${this.btn("work", "ac_hand_in", "primary")}</div>`;
        return `${this.read(l)}<div class="al-q"><p>${acaEsc(this.say(w.text))}</p>${w.points === null ? `<p class="note">${acaEsc(this.t("ac_l_marking"))}</p>` : `<p><strong>${acaEsc(this.t("ac_points_of", { n: w.points, all: l.points ?? ACADEMY_RULES.questions.max_points }))}</strong></p>${w.note ? `<p>${acaEsc(this.say(w.note))}</p>` : ""}${w.second ? `<p class="note">${acaEsc(this.t(w.second.by ? "ac_second_done" : "ac_second_asked"))}</p>` : `<div class="acl-acts">${this.btn("second", "ac_second_ask")}</div>`}`}</div>`;
    }
    act(a) {
        if (!a.startsWith(this.c.prefix))
            return false;
        const [k = "", ...rest] = a.slice(this.c.prefix.length).split(":"), v = rest.join(":"), A = this.A, day = this.c.today(), e = this.course ? A.enrol(this.who, this.course) : undefined, l = e && A.lessonsOf(e).find((x) => x.id === this.lesson);
        this.note = null;
        if (k === "home")
            this.reset();
        else if (k === "course") {
            this.clear();
            this.lesson = "";
        }
        else if (k === "open") {
            const r = A.start(this.who, v, day);
            if (r.ok) {
                this.clear();
                this.course = v;
                this.lesson = "";
            }
            else
                this.ok(r, "ac_why_state");
        }
        else if (k === "look") {
            this.clear();
            this.course = v;
            this.lesson = "";
        }
        else if (k === "lesson") {
            this.clear();
            this.lesson = v;
        }
        else if (k === "skill")
            this.ok(A.shareSkill(this.who, v, true, day), "ac_skill_shared");
        else if (k === "pack") {
            const p = A.pack(this.who, v, day);
            this.note = p ? { ok: true, text: this.t("ac_taken", { n: p.lessons.length, day: this.day(p.until) }) } : { ok: false, text: this.t("ac_why_state") };
        }
        else if (k === "help" && e)
            this.help = (this.f["ask"] ?? "").trim() ? acHelp(this.f["ask"], A.lessonsOf(e).filter((x) => ["text", "video", "audio", "slides"].includes(x.kind)).map((x) => ({ lesson: x.id, text: this.text(x) })), { exam: e.tries.some((t) => !t.sent && A.lessonsOf(e).find((x) => x.id === t.lesson)?.kind === "exam"), quiz: A.lessonsOf(e).some((x) => x.kind === "quiz" && !e.lessons[x.id]) ? A.course(e.course).bank.map((q) => this.say(q.text)) : [] }) : null;
        else if (k === "plan" && e)
            this.plan = true;
        else if (k === "ask" && e) {
            if (this.ok(A.ask(this.who, e.course, this.lesson, this.f["ask"] ?? "", day), "ac_asked")) {
                this.help = null;
                delete this.f["ask"];
            }
        }
        else if (e && l)
            this.lessonAct(k, v, e, l, day);
        return true;
    }
    lessonAct(k, v, e, l, day) {
        const A = this.A, rec = (x) => void A.join(this.who, [{ device: "page", n: ++A.seq, course: e.course, lesson: l.id, day, ...x }], day);
        if (k === "finish")
            this.ok(A.finish(this.who, e.course, l.id, day), e.done ? "ac_st_done" : "ac_finished");
        else if (k === "simple")
            this.simple = !this.simple;
        else if (k === "note") {
            const x = (this.f["note"] ?? "").trim();
            if (!x) {
                this.ok({ ok: false, why: "empty" }, "");
                return;
            }
            const had = (A.notes.get(this.who) ?? []).find((y) => y.lesson === l.id && y.device === "page");
            rec({ kind: "note", text: had ? `${had.text}\n${x}` : x });
            delete this.f["note"];
            this.note = { ok: true, text: this.t("ac_note_kept") };
        }
        else if (k === "mark")
            rec({ kind: "bookmark", text: (A.marks.get(this.who) ?? []).includes(l.id) ? "off" : "on" });
        else if (k === "show")
            this.shown = true;
        else if (k === "card") {
            const [how, id = ""] = v.split(":"), key = `${l.id}|${id}`, was = A.cards.get(this.who)?.[key];
            rec({ kind: "card", text: id, card: acCard(was?.box ?? 0, how === "yes", day) });
            this.card += 1;
            this.shown = false;
        }
        else if (k === "sit") {
            const r = A.sit(this.who, e.course, l.id, this.c.now?.() ?? 0, day, { online: this.c.online() });
            if (!r.ok)
                this.ok(r, "");
            else
                for (const x of Object.keys(this.f))
                    if (x.startsWith("q:"))
                        delete this.f[x];
        }
        else if (k === "pick") {
            const i = v.lastIndexOf(":"), id = v.slice(0, i), x = v.slice(i + 1), q = A.course(e.course).bank.find((b) => b.id === id);
            if (q?.kind === "many") {
                const s = new Set((this.f[`q:${id}`] ?? "").split(",").filter(Boolean));
                if (s.has(x))
                    s.delete(x);
                else
                    s.add(x);
                this.f[`q:${id}`] = [...s].join(",");
            }
            else
                this.f[`q:${id}`] = x;
        }
        else if (k === "hand") {
            const t = e.tries.find((x) => x.lesson === l.id && !x.sent);
            if (!t)
                return;
            const at = this.c.now?.() ?? 0;
            A.handIn(t.id, Object.fromEntries(t.bank.map((q) => [q.id, { a: this.answerOf(q), at }])), at || 1, day, at || 1, this.decimal());
        }
        else if (k === "talk") {
            if (v === "new") {
                this.talk = null;
                this.said = [];
            }
            else {
                const s = this.talk ?? acTalkStart(), T = this.turns(l), x = (this.f["say"] ?? "").trim();
                if (!x || s.over)
                    return;
                if (!this.said.length || !this.said[this.said.length - 1].me || s.tries === 0)
                    this.said.push({ me: false, text: T[s.turn].say });
                this.said.push({ me: true, text: x });
                this.talk = acTalkSay(T, s, x);
                delete this.f["say"];
            }
        }
        else if (k === "run")
            this.runs = acTry(this.f["code"] ?? "", l.code ?? []);
        else if (k === "work") {
            if (this.ok(A.giveWork(this.who, e.course, l.id, this.f["work"] ?? "", day), "ac_handed"))
                delete this.f["work"];
        }
        else if (k === "second")
            this.ok(A.askSecond(this.who, e.course, l.id, day), "ac_second_asked");
    }
    /** The reader's own decimal sign. */
    decimal() { try {
        return new Intl.NumberFormat(this.c.lang()).formatToParts(1.5).find((p) => p.type === "decimal")?.value === "," ? "," : ".";
    }
    catch {
        return ".";
    } }
    input(key, value) {
        if (!key.startsWith(this.c.prefix))
            return false;
        const k = key.slice(this.c.prefix.length);
        if (k.startsWith("f:"))
            this.f[k.slice(2)] = value;
        else if (k.startsWith("place:")) {
            const i = k.lastIndexOf(":"), id = k.slice(6, i), n = Number(k.slice(i + 1)), q = this.A.courses.flatMap((c) => c.bank).find((b) => b.id === id), cur = (this.f[`q:${id}`] ?? "").split(",").filter((x) => x !== "").map(Number);
            for (let j = 0; j < (q?.right?.length ?? 0); j++)
                cur[j] ??= -1;
            cur[n] = value === "" ? -1 : Number(value);
            this.f[`q:${id}`] = cur.join(",");
        }
        return true;
    }
    /** Whether typing here changes what is drawn: a choice in a drop-down does, typed words do not. */
    redraws(key) { return key.startsWith(`${this.c.prefix}place:`); }
}
