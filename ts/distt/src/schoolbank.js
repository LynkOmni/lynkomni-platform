/** LynkSchool's question bank (build section 9B; blueprint 69.5 and 80.13; rules in catalog/school.v1.json bank). Marking, the paper drawn
 *  for one learner and the check of a question are LynkAcademy's own engine (ts/src/academy.ts, academylive.ts acQuestionOk): one engine,
 *  nothing built twice, and LynkSchool works without a LynkAcademy plan. A result comes back as a proposed mark and counts only once the
 *  subject's teacher confirms it in LiveSchool. */
import { SCHOOL } from "./school.generated.js";
import { acMark, acPaper, acPickProblem } from "./academy.js";
import { acQuestionOk } from "./academylive.js";
const SB = SCHOOL.bank;
const sbNo = (why) => ({ ok: false, why });
export class LiveBank {
    school;
    extra;
    questions = [];
    papers = [];
    sits = [];
    n = 0;
    /** extra: a learner's extra time in basis points, as the school agreed it (ts/src/schooltime.ts). */
    constructor(school, extra = () => 0) {
        this.school = school;
        this.extra = extra;
    }
    teaches(who, subject) { return this.school.classes.some((c) => c.subjects.some((s) => s.subject === subject && s.teacher === who)); }
    marks(who, p) { return !!this.school.cls(p.cls)?.subjects.some((s) => s.subject === p.subject && s.teacher === who); }
    question(id) { return this.questions.find((q) => q.id === id); }
    paper(id) { return this.papers.find((p) => p.id === id); }
    sitting(paper, learner) { return this.sits.find((s) => s.paper === paper && s.learner === learner); }
    // ---- the bank ----
    /** A teacher of the subject writes a question; one LynkAssist drafted is marked so and waits for a person like any other. */
    add(by, q, from = "typed") {
        if (!this.teaches(by, q.subject))
            return sbNo("not_allowed");
        if (!q.bank.trim())
            return sbNo("name");
        const x = { ...q, bank: q.bank.trim(), text: q.text.trim(), id: `sbq${this.n + 1}`, by, ok: null, from };
        if (!acQuestionOk(x))
            return sbNo("question");
        if (this.questions.some((o) => !o.retired && o.subject === x.subject && o.text.toLowerCase() === x.text.toLowerCase()))
            return sbNo("same_question");
        this.n++;
        this.questions.push(x);
        return { ok: true, id: x.id };
    }
    /** Someone else checks it: another teacher of the subject, a head or the owner. Only a checked question is ever drawn. */
    check(by, id) {
        const q = this.question(id);
        if (!q || q.ok || q.retired)
            return sbNo("state");
        if (q.from === "typed" && q.by === by)
            return sbNo("own");
        if (!this.teaches(by, q.subject) && !this.school.can(by, SB.check))
            return sbNo("not_allowed");
        q.ok = by;
        return { ok: true };
    }
    /** A checked question never changes; it is taken out and a new one written. Papers already made keep their own copy. */
    retire(by, id) {
        const q = this.question(id);
        if (!q || q.retired)
            return sbNo("state");
        if (!this.teaches(by, q.subject) && !this.school.can(by, SB.check))
            return sbNo("not_allowed");
        q.retired = true;
        return { ok: true };
    }
    topics(subject) {
        const all = this.questions.filter((q) => q.subject === subject && !q.retired);
        return [...new Set(all.map((q) => q.bank))].sort().map((topic) => ({ topic, ready: all.filter((q) => q.bank === topic && q.ok).length, waiting: all.filter((q) => q.bank === topic && !q.ok).length }));
    }
    // ---- a paper for a class ----
    /** Joined to a piece of work of the marks: its highest mark is the paper's points, so nothing is scaled. */
    make(by, d) {
        const w = this.school.works.find((x) => x.id === d.work), picks = d.picks.filter((p) => p.n > 0).map((p) => ({ ...p }));
        if (!w || !this.school.cls(w.cls)?.subjects.some((s) => s.subject === w.subject && s.teacher === by))
            return sbNo("not_allowed");
        if (this.papers.some((p) => p.work === w.id))
            return sbNo("work_used");
        if (!Number.isSafeInteger(d.minutes) || d.minutes < SB.minutes[0] || d.minutes > SB.minutes[1] || !Number.isFinite(d.from) || !(d.to > d.from))
            return sbNo("time");
        const bank = this.questions.filter((q) => q.subject === w.subject && q.ok && !q.retired).map((q) => structuredClone(q)), bad = picks.length ? acPickProblem(bank, picks) : "bank_small";
        if (bad)
            return sbNo(bad);
        if (this.total(bank, picks) !== w.max)
            return sbNo("max_differs");
        const id = `sbp${++this.n}`;
        this.papers.push({ id, work: w.id, cls: w.cls, subject: w.subject, by, picks, minutes: d.minutes, from: d.from, to: d.to, bank, closed: false, dropped: {} });
        return { ok: true, id };
    }
    /** The points of any paper these picks can give; every question of one pick is worth the same, so it is one figure for everybody. */
    total(bank, picks) { const m = acPaper(bank, picks, "total"); return m.ids.reduce((a, id) => a + bank.find((q) => q.id === id).points, 0); }
    // ---- one learner ----
    minutesFor(p, learner) { return p.minutes + Math.ceil((p.minutes * this.extra(learner)) / 10_000); }
    /** Opening it twice gives the same paper and never more time. */
    start(paper, learner, now) {
        const p = this.paper(paper);
        if (!p || !this.school.roll(p.cls).some((l) => l.id === learner))
            return sbNo("no_learner");
        if (this.sitting(paper, learner))
            return { ok: true, id: paper };
        if (p.closed || now < p.from || now >= p.to)
            return sbNo("not_open");
        if (this.school.markOf(p.work, learner)?.state === "final")
            return sbNo("has_mark");
        const drawn = acPaper(p.bank, p.picks, `${p.id}:${learner}`), start = now;
        this.sits.push({ paper, learner, ...drawn, start, ends: start + this.minutesFor(p, learner) * 60, sent: null, late: [], answers: {}, by: {}, mark: null, points: null, told: false });
        return { ok: true, id: paper };
    }
    /** What the learner sees: the questions in their own order, never the right answer, the topic's level or who wrote it. */
    sheet(paper, learner) {
        const p = this.paper(paper), s = this.sitting(paper, learner);
        if (!p || !s)
            return [];
        return s.ids.map((id) => { const q = p.bank.find((x) => x.id === id); return { id, kind: q.kind, text: q.text, points: q.points, ...(q.options && q.kind !== "yes_no" ? { options: s.options[id].map((i) => ({ i, text: q.options[i] })) } : {}), ...(q.left ? { left: q.left } : {}) }; });
    }
    /** Handed in once, by the learner or by the teacher from paper. Each answer carries when it was given: one given in time counts even when
     *  the device sent it later, because it had no internet; one given after the end does not, and is said. */
    handIn(paper, learner, answers, now, decimal = ".") {
        const p = this.paper(paper), s = this.sitting(paper, learner);
        if (!p || !s)
            return sbNo("no_learner");
        if (s.sent !== null)
            return { ok: true, id: "again" };
        s.sent = now;
        for (const id of s.ids) {
            const x = answers[id];
            if (!x)
                continue;
            if (x.at > s.ends || x.at < s.start)
                s.late.push(id);
            else
                s.answers[id] = x.a;
        }
        this.work(p, s, decimal);
        return { ok: true };
    }
    /** The teacher's points for an open question, never more than it is worth. */
    give(by, paper, learner, question, points) {
        const p = this.paper(paper), s = this.sitting(paper, learner), q = p?.bank.find((x) => x.id === question);
        if (!p || !s?.mark || !q || !s.ids.includes(question))
            return sbNo("state");
        if (!this.marks(by, p))
            return sbNo("not_allowed");
        if (q.kind !== "open")
            return sbNo("state");
        if (!Number.isSafeInteger(points) || points < 0 || points > q.points)
            return sbNo("points");
        s.by[question] = points;
        this.work(p, s);
        return { ok: true };
    }
    /** A question that was wrong: everyone who had it gets its points. Nobody loses a mark, and a mark already confirmed is changed only by the teacher. */
    drop(by, paper, question, reason) {
        const p = this.paper(paper), q = p?.bank.find((x) => x.id === question);
        if (!p || !q || p.dropped[question] !== undefined)
            return sbNo("state");
        if (!this.marks(by, p))
            return sbNo("not_allowed");
        if (!reason.trim())
            return sbNo("reason_missing");
        p.dropped[question] = reason.trim();
        let again = 0;
        const confirmed = [];
        for (const s of this.sits)
            if (s.paper === paper && s.mark && s.ids.includes(question)) {
                const was = s.points;
                this.work(p, s);
                again++;
                if (s.points !== was && this.school.markOf(p.work, s.learner)?.state === "final")
                    confirmed.push(s.learner);
            }
        return { ok: true, again, confirmed };
    }
    work(p, s, decimal = ".") {
        const qs = s.ids.map((id) => p.bank.find((q) => q.id === id)), free = qs.filter((q) => p.dropped[q.id] !== undefined), rest = qs.filter((q) => p.dropped[q.id] === undefined);
        s.mark = acMark(rest, s.answers, 0, s.by, decimal);
        s.points = s.mark.open.length ? null : s.mark.earned[0] + free.reduce((a, q) => a + q.points, 0);
        if (s.points !== null && this.school.markOf(p.work, s.learner)?.state !== "final")
            this.school.propose("question_bank", p.work, s.learner, s.points);
    }
    // ---- after ----
    close(by, paper) { const p = this.paper(paper); if (!p || p.closed)
        return sbNo("state"); if (!this.marks(by, p))
        return sbNo("not_allowed"); p.closed = true; return { ok: true }; }
    /** Which answers were right, for the learner's own account: only once the teacher closed the paper, so nobody passes them on. */
    back(paper, learner) {
        const p = this.paper(paper), s = this.sitting(paper, learner);
        if (!p?.closed || !s?.mark)
            return null;
        return s.ids.map((id) => { const q = p.bank.find((x) => x.id === id), free = p.dropped[id] !== undefined, m = acMark([q], s.answers, 0, s.by), pts = free ? q.points : m.earned[0]; return { text: q.text, right: m.open.length ? null : pts === q.points, points: pts, of: q.points, explain: q.explain ?? "" }; });
    }
    waiting(paper) {
        const p = this.paper(paper);
        return p ? this.sits.filter((s) => s.paper === paper && s.mark).flatMap((s) => s.mark.open.map((id) => { const q = p.bank.find((x) => x.id === id); return { learner: s.learner, question: id, text: q.text, answer: String(s.answers[id] ?? ""), of: q.points }; })) : [];
    }
    /** Questions to look at again: enough learners answered and few were right. It says "look", never that a class is weak. */
    odd(paper) {
        const p = this.paper(paper);
        if (!p)
            return [];
        return p.bank.flatMap((q) => {
            const had = this.sits.filter((s) => s.paper === paper && s.mark && s.ids.includes(q.id));
            if (q.kind === "open" || had.length < SB.look_least || p.dropped[q.id] !== undefined)
                return [];
            const right = had.filter((s) => acMark([q], s.answers, 0).bp === 10_000).length, bp = Math.floor((right * 10_000) / had.length);
            return bp <= SB.look_bp ? [{ question: q.id, text: q.text, n: had.length, right_bp: bp }] : [];
        });
    }
}
