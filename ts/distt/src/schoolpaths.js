/** LynkSchool's other ways to learn (build section 9B; blueprint 80.1; rules in catalog/school.v1.json paths), on LiveSchool: practical
 *  skills signed by an assessor and hours in a logbook, trade tests, courses a student chooses with places, clashes and credits, a paper
 *  looked at for copying, a mark asked about again, the list of who finishes, reciting by heart, therapy sessions, and lesson packs of a
 *  learning centre. Nothing here grades, passes or fails anybody by itself, and it brings in no other service. */
import { SCHOOL } from "./school.generated.js";
import { scDayOk, scRound } from "./schoollive.js";
const SPT = SCHOOL.paths;
const sptNo = (why) => ({ ok: false, why });
const sptIn = (n, r) => Number.isSafeInteger(n) && n >= r[0] && n <= r[1];
/** Two times on one day that share a minute. */
export const sptClash = (a, b) => a.some((x) => b.some((y) => x.day === y.day && x.from < y.to && y.from < x.to));
const sptRuns = (text) => { const w = text.normalize("NFKC").toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [], out = new Set(), n = SPT.papers.run; for (let i = 0; i + n <= w.length; i++)
    out.add(w.slice(i, i + n).join(" ")); return out; };
/** How much of `a` stands word for word in `b`, in basis points of a's runs of words; null when `a` is too short to say. */
export function sptSame(a, b) { const x = sptRuns(a), y = sptRuns(b); if (!x.size)
    return null; let n = 0; for (const r of x)
    if (y.has(r))
        n++; return scRound(BigInt(n) * 10000n, BigInt(x.size)); }
export class LiveSchoolPaths {
    school;
    skills = [];
    signs = [];
    hours = [];
    tests = [];
    courses = [];
    done = [];
    papers = [];
    appeals = [];
    aims = [];
    finishes = [];
    books = [];
    heard = [];
    therapy = [];
    packs = [];
    levels = {};
    texts = new Map();
    n = 0;
    constructor(school) {
        this.school = school;
    }
    can(who, list) { return this.school.can(who, list); }
    teaches(who, cls, subject) { return !!this.school.cls(cls)?.subjects.some((s) => s.subject === subject && s.teacher === who); }
    ofClass(who, learner) { const c = this.school.cls(this.school.learner(learner)?.cls ?? ""); return !!c && (c.teacher === who || c.subjects.some((s) => s.teacher === who)); }
    speaks(who, learner) { const l = this.school.learner(learner); return !!l && ((l.adult && who === learner) || (!l.adult && this.school.guardians.some((g) => g.learner === learner && g.person === who && g.limit === "none"))); }
    inSchool(learner) { return this.school.learner(learner)?.state === "enrolled"; }
    // ---- practical skills, hours and the trade test ----
    addSkill(by, d) { if (!this.teaches(by, d.cls, d.subject) && !this.can(by, SCHOOL.record.lead))
        return sptNo("not_allowed"); if (!d.name.trim() || !d.must.trim())
        return sptNo("text_missing"); if (this.skills.some((s) => !s.ended && s.cls === d.cls && s.subject === d.subject && s.name.toLowerCase() === d.name.trim().toLowerCase()))
        return sptNo("name"); const id = `k${++this.n}`; this.skills.push({ id, cls: d.cls, subject: d.subject, name: d.name.trim(), must: d.must.trim(), ended: false }); return { ok: true, id }; }
    endSkill(by, id) { const s = this.skills.find((x) => x.id === id && !x.ended); if (!s)
        return sptNo("state"); if (!this.teaches(by, s.cls, s.subject) && !this.can(by, SCHOOL.record.lead))
        return sptNo("not_allowed"); s.ended = true; return { ok: true }; }
    /** The assessor saw it done, or not yet; both stay in the record and the last one counts. */
    sign(by, skill, learner, ok, note = "") { const s = this.skills.find((x) => x.id === skill && !x.ended); if (!s || !this.school.roll(s.cls).some((l) => l.id === learner))
        return sptNo("no_learner"); if (!this.teaches(by, s.cls, s.subject))
        return sptNo("not_allowed"); if (!ok && !note.trim())
        return sptNo("reason_missing"); this.signs.push({ skill, learner, by, day: this.school.today(), ok, note: note.trim() }); return { ok: true }; }
    /** Which skills of a class and subject a learner has shown. */
    shown(learner, cls, subject) { const all = this.skills.filter((s) => !s.ended && s.cls === cls && s.subject === subject).map((s) => s.id), last = new Map(this.signs.filter((x) => x.learner === learner).map((x) => [x.skill, x.ok])); return { done: all.filter((s) => last.get(s)), left: all.filter((s) => !last.get(s)) }; }
    /** Hours of practice, written by the learner's teacher, or by the learner or a guardian; those count once a teacher said yes. */
    log(by, d) { const t = this.ofClass(by, d.learner); if (!this.inSchool(d.learner))
        return sptNo("no_learner"); if (!t && !this.speaks(by, d.learner))
        return sptNo("not_allowed"); if (!scDayOk(d.day) || d.day > this.school.today())
        return sptNo("days"); if (!sptIn(d.minutes, SPT.skills.minutes))
        return sptNo("minutes"); if (!d.what.trim())
        return sptNo("text_missing"); if (this.hours.filter((h) => h.learner === d.learner && h.day === d.day).reduce((n, h) => n + h.minutes, 0) + d.minutes > SPT.skills.day_minutes)
        return sptNo("minutes"); const id = `h${++this.n}`; this.hours.push({ id, learner: d.learner, day: d.day, minutes: d.minutes, what: d.what.trim(), where: d.where.trim(), by, yes: t ? by : null }); return { ok: true, id }; }
    confirmHours(by, id) { const h = this.hours.find((x) => x.id === id && !x.yes); if (!h)
        return sptNo("state"); if (!this.ofClass(by, h.learner))
        return sptNo("not_allowed"); h.yes = by; return { ok: true }; }
    logged(learner) { const l = this.hours.filter((h) => h.learner === learner); return { minutes: l.filter((h) => h.yes).reduce((n, h) => n + h.minutes, 0), waiting: l.filter((h) => !h.yes).reduce((n, h) => n + h.minutes, 0) }; }
    /** The trade test: only when every skill was shown, and judged by somebody who does not teach the subject to this class. */
    test(by, learner, cls, subject, passed, note) { if (!this.can(by, SPT.skills.test))
        return sptNo("not_allowed"); if (this.teaches(by, cls, subject))
        return sptNo("own_work"); if (!this.school.roll(cls).some((l) => l.id === learner))
        return sptNo("no_learner"); const s = this.shown(learner, cls, subject); if (!s.done.length || s.left.length)
        return sptNo("skills_left"); if (!note.trim())
        return sptNo("text_missing"); if (this.tests.some((x) => x.learner === learner && x.cls === cls && x.subject === subject && x.passed))
        return sptNo("state"); const id = `t${++this.n}`; this.tests.push({ id, learner, cls, subject, by, day: this.school.today(), passed, note: note.trim() }); return { ok: true, id }; }
    // ---- courses a student chooses ----
    addCourse(by, d) {
        if (!this.can(by, SPT.courses.write))
            return sptNo("not_allowed");
        if (!this.school.term(d.term))
            return sptNo("term");
        const code = d.code.trim().toUpperCase();
        if (!code || !d.name.trim() || this.courses.some((c) => c.term === d.term && c.code === code))
            return sptNo("name");
        if (!sptIn(d.credits, SPT.courses.credits) || !sptIn(d.places, SPT.courses.places))
            return sptNo("figure");
        if (this.school.role(d.teacher) !== "teacher")
            return sptNo("teacher");
        if (!d.times.length || d.times.some((t) => !sptIn(t.day, [0, 6]) || !sptIn(t.from, [0, 1439]) || !sptIn(t.to, [1, 1440]) || t.to <= t.from))
            return sptNo("time");
        if (this.courses.some((c) => c.term === d.term && c.teacher === d.teacher && sptClash(c.times, d.times)))
            return sptNo("teacher_busy");
        const id = `c${++this.n}`;
        this.courses.push({ id, term: d.term, code, name: d.name.trim(), credits: d.credits, places: d.places, teacher: d.teacher, times: d.times.map((t) => ({ ...t })), needs: d.needs.map((x) => x.trim().toUpperCase()).filter(Boolean), in: [], wait: [] });
        return { ok: true, id };
    }
    credits(learner, term) { return this.courses.filter((c) => c.term === term && c.in.includes(learner)).reduce((n, c) => n + c.credits, 0); }
    /** The student, a guardian or the office chooses. With no place left it is a waiting list in the order people asked. */
    choose(by, course, learner) {
        const c = this.courses.find((x) => x.id === course);
        if (!c)
            return sptNo("no_course");
        if (!this.inSchool(learner))
            return sptNo("no_learner");
        if (!this.speaks(by, learner) && !this.can(by, SPT.courses.write))
            return sptNo("not_allowed");
        if (c.in.includes(learner) || c.wait.includes(learner))
            return { ok: true, waiting: c.wait.includes(learner) };
        const missing = c.needs.filter((n) => !this.done.some((d) => d.learner === learner && d.code === n));
        if (missing.length)
            return { ...sptNo("needs"), missing };
        if (this.done.some((d) => d.learner === learner && d.code === c.code))
            return sptNo("have_it");
        if (this.courses.some((x) => x.term === c.term && x.in.includes(learner) && sptClash(x.times, c.times)))
            return sptNo("clash");
        if (this.credits(learner, c.term) + c.credits > SPT.courses.term_credits)
            return sptNo("too_many");
        if (c.in.length < c.places) {
            c.in.push(learner);
            return { ok: true, waiting: false };
        }
        c.wait.push(learner);
        return { ok: true, waiting: true };
    }
    /** Leaves a course; the first person waiting who still can takes the place. Gives back who that was. */
    drop(by, course, learner) {
        const c = this.courses.find((x) => x.id === course);
        if (!c)
            return sptNo("no_course");
        if (!this.speaks(by, learner) && !this.can(by, SPT.courses.write))
            return sptNo("not_allowed");
        if (c.wait.includes(learner)) {
            c.wait = c.wait.filter((x) => x !== learner);
            return { ok: true };
        }
        if (!c.in.includes(learner))
            return sptNo("state");
        if (this.done.some((d) => d.learner === learner && d.code === c.code))
            return sptNo("have_it");
        c.in = c.in.filter((x) => x !== learner);
        const next = c.wait.find((l) => this.inSchool(l) && !this.courses.some((x) => x.term === c.term && x.in.includes(l) && sptClash(x.times, c.times)) && this.credits(l, c.term) + c.credits <= SPT.courses.term_credits);
        if (!next)
            return { ok: true };
        c.wait = c.wait.filter((x) => x !== next);
        c.in.push(next);
        return { ok: true, next };
    }
    /** The course's own teacher says who finished it; the credits count from then. */
    finish(by, course, learner) { const c = this.courses.find((x) => x.id === course); if (!c || c.teacher !== by)
        return sptNo("not_allowed"); if (!c.in.includes(learner))
        return sptNo("no_learner"); if (!this.done.some((d) => d.learner === learner && d.code === c.code))
        this.done.push({ learner, code: c.code, credits: c.credits, by }); return { ok: true }; }
    /** Teaching minutes a week, for the head: hours as they are planned, with no judgement. */
    load(term) { const m = new Map(); for (const c of this.courses.filter((x) => x.term === term)) {
        const y = m.get(c.teacher) ?? { minutes: 0, learners: 0 };
        y.minutes += c.times.reduce((n, t) => n + t.to - t.from, 0);
        y.learners += c.in.length;
        m.set(c.teacher, y);
    } return [...m].map(([teacher, y]) => ({ teacher, ...y })).sort((a, b) => b.minutes - a.minutes || (a.teacher < b.teacher ? -1 : 1)); }
    // ---- papers and marks asked about again ----
    /** A paper handed in. What stands word for word in another paper of this school is shown to a teacher, who looks and decides. */
    handIn(by, d) { const c = this.courses.find((x) => x.id === d.course); if (!c || !c.in.includes(d.learner))
        return sptNo("no_course"); if (!this.speaks(by, d.learner))
        return sptNo("not_allowed"); if (!d.title.trim() || !d.text.trim())
        return sptNo("text_missing"); let same = null; for (const p of this.papers)
        if (p.learner !== d.learner) {
            const bp = sptSame(d.text, this.texts.get(p.id));
            if (bp && bp > (same?.bp ?? 0))
                same = { with: p.id, bp };
        } const id = `p${++this.n}`; this.texts.set(id, d.text); this.papers.push({ id, learner: d.learner, course: d.course, title: d.title.trim(), day: this.school.today(), words: (d.text.match(/[\p{L}\p{M}\p{N}]+/gu) ?? []).length, same, seen: null }); return { ok: true, id }; }
    toLookAt(by) { return this.papers.filter((p) => !p.seen && p.same && p.same.bp >= SPT.papers.look_bp && this.courses.find((c) => c.id === p.course)?.teacher === by); }
    looked(by, id, fine, note) { const p = this.papers.find((x) => x.id === id && !x.seen); if (!p)
        return sptNo("state"); if (this.courses.find((c) => c.id === p.course)?.teacher !== by)
        return sptNo("not_allowed"); if (!fine && !note.trim())
        return sptNo("reason_missing"); p.seen = { by, fine, note: note.trim() }; return { ok: true }; }
    /** Asks to look at a mark again, once for each mark, within the days of the rule. */
    appeal(by, learner, work, why) { if (!this.speaks(by, learner))
        return sptNo("not_allowed"); const m = this.school.markOf(work, learner); if (!m)
        return sptNo("no_mark"); if (!why.trim())
        return sptNo("reason_missing"); const n = Math.floor((this.school.now() - (m.t ?? 0)) / 86_400); if (n < 0 || n > SPT.appeals.days)
        return sptNo("days"); if (this.appeals.some((a) => a.learner === learner && a.work === work))
        return sptNo("state"); const id = `a${++this.n}`; this.appeals.push({ id, learner, work, why: why.trim(), day: this.school.today(), answer: null }); return { ok: true, id }; }
    /** Answered by somebody who does not teach that work. A change is made by its teacher in the marks, with this as the reason. */
    answerAppeal(by, id, change, note) { const a = this.appeals.find((x) => x.id === id && !x.answer); if (!a)
        return sptNo("state"); const w = this.school.works.find((x) => x.id === a.work); if (!this.can(by, SPT.appeals.answer))
        return sptNo("not_allowed"); if (this.teaches(by, w.cls, w.subject))
        return sptNo("own_work"); if (!note.trim())
        return sptNo("reason_missing"); a.answer = { by, change, note: note.trim() }; return { ok: true }; }
    // ---- who finishes ----
    addAim(by, name, credits, must) { if (!this.can(by, SCHOOL.record.lead))
        return sptNo("not_allowed"); if (!name.trim() || this.aims.some((a) => a.name.toLowerCase() === name.trim().toLowerCase()))
        return sptNo("name"); if (!sptIn(credits, SPT.finish.credits))
        return sptNo("figure"); const id = `m${++this.n}`; this.aims.push({ id, name: name.trim(), credits, must: [...new Set(must.map((x) => x.trim().toUpperCase()).filter(Boolean))] }); return { ok: true, id }; }
    /** What a student still needs, never whether they are good enough. */
    toGo(learner, aim) { const a = this.aims.find((x) => x.id === aim); if (!a)
        return null; const mine = this.done.filter((d) => d.learner === learner), have = mine.reduce((n, d) => n + d.credits, 0); return { have, credits: Math.max(0, a.credits - have), must: a.must.filter((c) => !mine.some((d) => d.code === c)) }; }
    /** The list of who finishes, made from the records and approved by a head who did not make it. */
    finishList(by, aim) { if (!this.can(by, SPT.courses.write))
        return sptNo("not_allowed"); const old = new Set(this.finishes.filter((f) => f.aim === aim && f.approved).flatMap((f) => f.who)), who = this.school.learners.filter((l) => l.state === "enrolled" && !old.has(l.id)).filter((l) => { const g = this.toGo(l.id, aim); return !!g && g.credits === 0 && !g.must.length; }).map((l) => l.id); if (!this.aims.some((a) => a.id === aim))
        return sptNo("state"); if (!who.length)
        return sptNo("nobody"); this.finishes = this.finishes.filter((f) => f.approved || f.aim !== aim); const id = `g${++this.n}`; this.finishes.push({ id, aim, by, day: this.school.today(), who, approved: null }); return { ok: true, id }; }
    approveFinish(by, id) { const f = this.finishes.find((x) => x.id === id && !x.approved); if (!this.can(by, SCHOOL.record.lead))
        return sptNo("not_allowed"); if (!f)
        return sptNo("state"); if (f.by === by)
        return sptNo("own_work"); if (f.who.some((l) => { const g = this.toGo(l, f.aim); return g.credits > 0 || g.must.length > 0; }))
        return sptNo("changed"); f.approved = by; return { ok: true }; }
    // ---- reciting by heart ----
    addBook(by, name, parts) { if (!this.can(by, SPT.recite.write))
        return sptNo("not_allowed"); if (!name.trim() || this.books.some((b) => b.name.toLowerCase() === name.trim().toLowerCase()))
        return sptNo("name"); if (!sptIn(parts, SPT.recite.parts))
        return sptNo("figure"); const id = `b${++this.n}`; this.books.push({ id, name: name.trim(), parts }); return { ok: true, id }; }
    hear(by, learner, book, part, ok) { const b = this.books.find((x) => x.id === book); if (!this.ofClass(by, learner))
        return sptNo("not_allowed"); if (!b || !sptIn(part, [1, b.parts]))
        return sptNo("figure"); this.heard.push({ learner, book, part, day: this.school.today(), by, ok }); return { ok: true }; }
    /** Known parts, how far that is, and the three not heard for the longest time, to say again. */
    recited(learner, book) { const b = this.books.find((x) => x.id === book), last = new Map(); for (const h of this.heard)
        if (h.learner === learner && h.book === book)
            last.set(h.part, h); const known = [...last.values()].filter((h) => h.ok); return { known: known.map((h) => h.part).sort((x, y) => x - y), bp: b ? scRound(BigInt(known.length) * 10000n, BigInt(b.parts)) : 0, again: [...last.values()].sort((x, y) => Number(x.ok) - Number(y.ok) || (x.day < y.day ? -1 : x.day > y.day ? 1 : x.part - y.part)).slice(0, 3).map((h) => h.part) }; }
    // ---- therapy sessions ----
    session(by, d) { if (!this.can(by, SPT.therapy.write))
        return sptNo("not_allowed"); if (!this.inSchool(d.learner))
        return sptNo("no_learner"); if (!sptIn(d.minutes, SPT.therapy.minutes))
        return sptNo("minutes"); if (!d.kind.trim() || !d.goal.trim())
        return sptNo("text_missing"); const id = `s${++this.n}`; this.therapy.push({ id, learner: d.learner, day: this.school.today(), minutes: d.minutes, kind: d.kind.trim(), goal: d.goal.trim(), notes: d.notes.trim(), by }); return { ok: true, id }; }
    /** The notes are for whoever gives therapy and a head; a guardian or a grown learner sees the day, the kind and the goal; nobody else anything. */
    sessions(who, learner) { const all = this.can(who, SPT.therapy.write), ok = all || this.speaks(who, learner); this.school.looks.push({ t: this.school.now(), who, learner, what: "therapy", ok }); return ok ? this.therapy.filter((s) => s.learner === learner).map(({ notes, ...s }) => (all ? { ...s, notes } : s)) : null; }
    // ---- a learning centre's lesson packs and levels ----
    setLevel(by, learner, level) { if (!this.ofClass(by, learner) && !this.can(by, SCHOOL.record.lead))
        return sptNo("not_allowed"); if (!this.inSchool(learner))
        return sptNo("no_learner"); if (!level.trim())
        return sptNo("name"); (this.levels[learner] ??= []).push({ level: level.trim(), by, day: this.school.today() }); return { ok: true }; }
    addPack(by, d) { if (!this.can(by, SCHOOL.record.enrol))
        return sptNo("not_allowed"); if (!this.inSchool(d.learner))
        return sptNo("no_learner"); if (!d.name.trim())
        return sptNo("name"); if (!sptIn(d.lessons, SPT.packs.lessons))
        return sptNo("figure"); if (!scDayOk(d.until) || d.until < this.school.today())
        return sptNo("days"); const id = `l${++this.n}`; this.packs.push({ id, learner: d.learner, name: d.name.trim(), lessons: d.lessons, until: d.until, by, used: [], ended: null }); return { ok: true, id }; }
    packLeft(id) { const p = this.packs.find((x) => x.id === id); return p && !p.ended && p.until >= this.school.today() ? p.lessons - p.used.length : 0; }
    /** One lesson taken today, from the pack that ends first. Two lessons on one day are two calls, each by the person who gave it. */
    useLesson(by, learner, name) { const p = this.packs.filter((x) => x.learner === learner && x.name.toLowerCase() === name.trim().toLowerCase() && this.packLeft(x.id) > 0).sort((a, b) => (a.until < b.until ? -1 : a.until > b.until ? 1 : 0))[0]; if (!this.ofClass(by, learner) && !this.can(by, SCHOOL.record.enrol))
        return sptNo("not_allowed"); if (!p)
        return sptNo("no_lessons"); p.used.push({ day: this.school.today(), by }); return { ok: true, id: p.id }; }
    giveLessonBack(by, id, why) { const p = this.packs.find((x) => x.id === id && !x.ended); if (!this.can(by, SCHOOL.record.enrol))
        return sptNo("not_allowed"); if (!p?.used.length)
        return sptNo("state"); if (!why.trim())
        return sptNo("reason_missing"); p.used.pop(); return { ok: true }; }
    /** Packs with lessons left that end within the days of the rule, the first one first, so nobody loses lessons unsaid. */
    ending() { const d = new Date(Date.parse(this.school.today()) + SPT.packs.warn_days * 86_400_000).toISOString().slice(0, 10); return this.packs.filter((p) => this.packLeft(p.id) > 0 && p.until <= d).map((p) => ({ id: p.id, learner: p.learner, left: this.packLeft(p.id), until: p.until })).sort((a, b) => (a.until < b.until ? -1 : a.until > b.until ? 1 : 0)); }
}
