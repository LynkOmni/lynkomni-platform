import { scDayOk } from "./schoollive.js";
import { SCHOOL } from "./school.generated.js";
const SA_ORDER = ["roll_open", "bus_waiting", "register_open", "cover", "look_at", "marks_waiting", "card_waiting", "loan_late"];
/** What needs somebody at school today, the most urgent first, for whoever asks: a teacher their own classes, those who lead the whole
 *  school, a driver only the bus and the roll call. A roll call or a bus with someone on board comes before everything. */
export function saToday(E, K, T, who, trip_s = 3_600) {
    const role = E.role(who), day = E.today(), out = [];
    if (!role)
        return out;
    const lead = role === "owner" || role === "head", office = lead || role === "office";
    for (const r of K.rolls)
        if (!r.ended && K.missing(r.id).length)
            out.push({ what: "roll_open", n: K.missing(r.id).length, about: r.id, source: r.id });
    if (office || role === "driver")
        for (const id of K.forgotten(trip_s))
            out.push({ what: "bus_waiting", n: K.onBoard(id).length, about: K.trips.find((x) => x.id === id).route, source: id });
    const mine = E.classes.filter((c) => office || c.teacher === who || c.subjects.some((s) => s.teacher === who));
    if (E.isSchoolDay(day))
        for (const c of mine)
            if (office || c.teacher === who) {
                const n = E.open(c.id, day).length;
                if (n)
                    out.push({ what: "register_open", n, about: c.id, source: `${c.id}/${day}` });
            }
    if (lead && T)
        for (const c of T.covers)
            if (c.date === day && !c.by)
                out.push({ what: "cover", n: 1, about: c.lesson.cls, source: c.id });
    const term = E.terms.find((t) => t.from <= day && day <= t.to);
    if (term) {
        for (const f of E.toCheck(term.id)) {
            const l = E.learner(f.learner);
            if (office || E.cls(l.cls ?? "")?.teacher === who)
                out.push({ what: "look_at", n: f.n, about: f.learner, source: `${f.learner}/${f.why}` });
        }
        for (const w of E.works)
            if (w.term === term.id && w.by === who) {
                const n = E.roll(w.cls).filter((l) => E.markOf(w.id, l.id)?.state === "proposed").length;
                if (n)
                    out.push({ what: "marks_waiting", n, about: w.id, source: w.id });
            }
        if (lead) {
            const wait = E.cards.filter((c) => c.term === term.id && c.state === "draft" && c.by !== who);
            if (wait.length)
                out.push({ what: "card_waiting", n: wait.length, about: term.id, source: wait[0].id });
        }
    }
    if (office)
        for (const x of K.late())
            out.push({ what: "loan_late", n: Math.round((Date.parse(day) - Date.parse(x.due)) / 86_400_000), about: x.item, source: x.id });
    return out.sort((a, b) => SA_ORDER.indexOf(a.what) - SA_ORDER.indexOf(b.what) || b.n - a.n || (a.source < b.source ? -1 : 1));
}
/** A report card in plain parts, for someone who may see it: the best subject, the one with most room, what moved since the card before by
 *  at least `least` basis points, and how often the learner came. Nothing about why, and never compared with another learner. Null when
 *  this person may not see the card or there is none; the look is written down by the engine. */
export function saCard(E, who, learner, term, least = 500) {
    const v = E.view(who, learner), order = E.terms.map((t) => t.id), c = v?.cards.find((x) => x.term === term);
    if (!v || !c)
        return null;
    const before = v.cards.filter((x) => order.indexOf(x.term) < order.indexOf(term)).sort((a, b) => order.indexOf(b.term) - order.indexOf(a.term))[0];
    const marked = c.subjects.flatMap((s) => (s.bp === null ? [] : [{ subject: s.subject, bp: s.bp }])).sort((a, b) => b.bp - a.bp || (a.subject < b.subject ? -1 : 1));
    const moved = marked.flatMap((s) => { const was = before?.subjects.find((x) => x.subject === s.subject)?.bp; return was === null || was === undefined || Math.abs(s.bp - was) < least ? [] : [{ subject: s.subject, bp: s.bp - was }]; });
    return { best: marked[0]?.subject ?? null, grow: marked.length > 1 ? marked.at(-1).subject : null, up: moved.filter((x) => x.bp > 0).sort((a, b) => b.bp - a.bp), down: moved.filter((x) => x.bp < 0).sort((a, b) => a.bp - b.bp), here_bp: c.here_bp, comment: c.comment, source: c.id };
}
const saNext = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
/** A revision plan: one subject a day from today to the day before the last exam. The day before an exam is that subject's; every other
 *  day goes to the subject still ahead with the most need for the days it already has (a mark under half counts three times, under three
 *  quarters twice, no mark twice, the rest once), the nearest exam first when they are even. The learner moves days as they like; it
 *  promises no mark. Null when an exam's day is not a real day. */
export function saRevision(exams, today, rest = []) {
    if (!scDayOk(today) || exams.some((x) => !scDayOk(x.day) || !x.subject.trim()))
        return null;
    const ahead = [...exams].filter((x) => x.day > today).sort((a, b) => (a.day === b.day ? (a.subject < b.subject ? -1 : 1) : a.day < b.day ? -1 : 1)), out = [];
    if (!ahead.length)
        return out;
    const need = (x) => (x.bp === null ? 2 : x.bp < 5_000 ? 3 : x.bp < 7_500 ? 2 : 1), has = (x) => out.filter((y) => y.subject === x.subject).length;
    for (let d = today; d < ahead.at(-1).day; d = saNext(d, 1)) {
        const eve = ahead.filter((x) => saNext(d, 1) === x.day);
        if (eve.length) {
            for (const x of eve)
                out.push({ day: d, subject: x.subject, last: true });
            continue;
        }
        if (rest.includes((new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7) || exams.some((x) => x.day === d))
            continue;
        const open = ahead.filter((x) => x.day > d);
        let best = open[0];
        for (const x of open)
            if ((has(x) + 1) * need(best) < (has(best) + 1) * need(x))
                best = x;
        out.push({ day: d, subject: best.subject, last: false });
    }
    return out;
}
/** The questions this person may ask, from catalog/school.v1.json asking. */
export const saMay = (E, who) => Object.keys(SCHOOL.asking.asks).filter((q) => E.can(who, SCHOOL.asking.asks[q].roles));
/** A plain question, answered only with figures counted from the records now, never guessed. A teacher gets their own classes; money only goes
 *  to those who may see money, and only as totals; an average or a share needs enough learners. Null when this person may not ask it. */
export function saAnswer(E, K, T, F, who, q) {
    if (!saMay(E, who).includes(q))
        return null;
    const R = SCHOOL.asking, day = E.today(), all = E.can(who, R.whole_school), role = E.role(who);
    const mine = E.classes.filter((c) => all || (role === "teacher" && (c.teacher === who || c.subjects.some((s) => s.teacher === who)))), term = E.terms.find((t) => t.from <= day && day <= t.to), last = (c, l) => E.session(c, day)?.ticks[l]?.at(-1)?.mark;
    const out = (unit, rows, source, n = null, of = null, open = 0) => ({ q, unit, n, of, open, rows, day, source }), avg = (l) => (l.length < R.least ? null : Math.floor((l.reduce((a, b) => a + b, 0) * 2 + l.length) / (2 * l.length)));
    if (q === "here_today" || q === "away_today") {
        if (!E.isSchoolDay(day))
            return out(q === "here_today" ? "people" : "none", [], "register", q === "here_today" ? 0 : null, q === "here_today" ? 0 : null);
        const kids = mine.flatMap((c) => E.roll(c.id).filter((l) => l.since <= day).map((l) => ({ c, l, m: last(c.id, l.id) }))), open = kids.filter((x) => !x.m).length;
        if (q === "here_today")
            return out("people", mine.map((c) => ({ about: c.id, more: "", n: kids.filter((x) => x.c === c && (x.m === "present" || x.m === "late")).length })), "register", kids.filter((x) => x.m === "present" || x.m === "late").length, kids.length, open);
        return out("none", kids.filter((x) => x.m === "absent" || x.m === "excused").map((x) => ({ about: x.l.id, more: x.c.id, n: null })), "register", null, null, open);
    }
    if (q === "often_away")
        return out("days", !term ? [] : E.toCheck(term.id).filter((x) => mine.some((c) => c.id === E.learner(x.learner)?.cls)).map((x) => ({ about: x.learner, more: E.learner(x.learner).cls ?? "", n: E.here(x.learner, term.from, day).absent })).sort((a, b) => b.n - a.n || (a.about < b.about ? -1 : 1)), "register");
    if (q === "class_here")
        return out("bp", mine.map((c) => ({ about: c.id, more: "", n: term ? avg(E.roll(c.id).flatMap((l) => E.here(l.id, term.from, day).bp ?? [])) : null })), "register");
    if (q === "class_marks")
        return out("bp", !term ? [] : mine.flatMap((c) => c.subjects.filter((s) => all || c.teacher === who || s.teacher === who).map((s) => ({ about: c.id, more: s.subject, n: avg(E.roll(c.id).flatMap((l) => E.subject(l.id, c.id, s.subject, term.id).bp ?? [])) }))), "marks");
    if (q === "fees_late")
        return out("money", [], "fees", F.forecast().late);
    if (q === "fees_soon") {
        const end = saNext(day, R.soon_days), d = F.forecast().days.filter((x) => x.due <= end);
        return out("money", d.map((x) => ({ about: x.due, more: "", n: x.amount })), "fees", d.reduce((a, x) => a + x.amount, 0));
    }
    if (q === "class_size")
        return out("people", mine.map((c) => ({ about: c.id, more: "", n: E.roll(c.id).length })), "classes", mine.reduce((a, c) => a + E.roll(c.id).length, 0));
    if (q === "no_teacher")
        return out("none", (T?.covers ?? []).filter((c) => c.date === day && !c.by).sort((a, b) => a.lesson.period - b.lesson.period).map((c) => ({ about: c.lesson.cls, more: c.lesson.subject, n: c.lesson.period + 1 })), "timetable");
    return out("days", K.late().map((x) => ({ about: x.item, more: x.learner, n: Math.round((Date.parse(day) - Date.parse(x.due)) / 86_400_000) })).sort((a, b) => b.n - a.n), "loans");
}
