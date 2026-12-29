/** The team's side of LynkChat (CHAT, locked 25 December 2026; improvements 21 to 23, 36, 37, 39, 41, 43, 46, 47, 56, 58 and 73; rules in
 *  catalog/chat-world.v1.json team). A side thread lives beside the customer's chat, never in it: each supplier sees only its own words.
 *  A call that breaks goes on where it stopped; nothing is recorded without a yes from everyone on it. Chat paths are built without code,
 *  tried on sample customers and switched on by someone else. The assistant's changed answers are practised one by one: a wrong one
 *  stays out, the others go on. Every chat reaches its own branch. Each day the owner sees whom nobody answered. The call and speech
 *  partners are doors on a test version. Times are whole minutes since 1970 (UTC). */
import { CHAT_WORLD } from "./chatworld.generated.js";
import { bizAdd } from "./bizcal.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";
import { caDecide } from "./chatassist.js";
const TE = CHAT_WORLD.team;
export class SideThreads {
    plan;
    all = new Map();
    n = 0;
    byConv = new Map();
    constructor(plan) {
        this.plan = plan;
    }
    /** Nothing of the customer's chat goes along by itself: the staff member writes what the other side needs to know. */
    open(conv, to) {
        const p = CHAT_WORLD.plans[this.plan];
        if (!p.side_threads || (to.kind !== "team" && !p.suppliers))
            return { ok: false, why: "plan" };
        const id = `sd-${++this.n}`, t = { id, conv, with: { ...to }, lines: [], open: true };
        this.all.set(id, t);
        (this.byConv.get(conv) ?? this.byConv.set(conv, []).get(conv)).push(t);
        return { ok: true, id };
    }
    /** as says who speaks: one of the business's own people, or the other side of this very thread. */
    write(id, as, by, text, at, file = null) {
        const t = this.all.get(id);
        if (!t || !t.open || (as !== "staff" && (as.kind !== t.with.kind || as.id !== t.with.id)))
            return { ok: false, why: "missing" };
        if (!text.trim() && !file)
            return { ok: false, why: "empty" };
        const m = `${id}.${t.lines.length + 1}`;
        t.lines.push({ id: m, by, text, file, at });
        return { ok: true, id: m };
    }
    forStaff(conv) { return this.byConv.get(conv) ?? []; }
    /** Everything a supplier can ever reach: its own threads, without the customer's chat number, and nobody else's. */
    forSupplier(id) { return [...this.all.values()].filter((t) => t.with.kind === "supplier" && t.with.id === id).map((t) => ({ id: t.id, lines: t.lines.map((l) => ({ ...l })) })); }
    /** The one gate for search, summaries, copies and outside tools: who asks decides what exists. A customer finds nothing, because side threads are not in their chat. */
    search(words, who) { const w = words.trim().toLowerCase(); if (!w || who === "customer")
        return []; return [...this.all.values()].filter((t) => who === "staff" || (t.with.kind === "supplier" && t.with.id === who.supplier)).flatMap((t) => t.lines.filter((l) => l.text.toLowerCase().includes(w) || (l.file ?? "").toLowerCase().includes(w)).map((l) => l.id)); }
}
export class CallDesk {
    plan;
    calls = new Map();
    voicemails = [];
    backs = [];
    n = 0;
    constructor(plan) {
        this.plan = plan;
    }
    call(conv, kind, people, at) { if (!CHAT_WORLD.plans[this.plan].calls.includes(kind))
        return { ok: false, why: "plan" }; if (people.length < 2)
        return { ok: false, why: "people" }; const id = `cl-${++this.n}`; this.calls.set(id, { id, conv, people: new Map(people.map((p) => [p.id, { device: p.device, lang: p.lang, here: true }])), parts: [{ from: at, to: null }], pictures: new Map(), yes: new Set(), recording: [], brokeAt: null, ended: null }); return { ok: true, id }; }
    live(id) { const c = this.calls.get(id); return c && c.ended === null ? c : null; }
    /** Someone drops off: the call waits, recording stops at once, and the pictures and drawings stay. */
    broke(id, who, at) { const c = this.live(id), p = c?.people.get(who); if (!c || !p)
        return; p.here = false; if (c.brokeAt === null) {
        c.brokeAt = at;
        c.parts.at(-1).to = at;
    } this.stopRecording(c, at); }
    /** Back on any device and in any language: the same call goes on. After a long break it is a new call. */
    back(id, who, at, device, lang) { const c = this.live(id), p = c?.people.get(who); if (!c || !p)
        return { ok: false, why: "missing" }; if (c.brokeAt !== null && at - c.brokeAt > TE.call_break_minutes) {
        c.ended = c.brokeAt;
        return { ok: false, why: "too_long" };
    } p.here = true; if (device)
        p.device = device; if (lang)
        p.lang = lang; if (c.brokeAt !== null && [...c.people.values()].every((x) => x.here)) {
        c.brokeAt = null;
        c.parts.push({ from: at, to: null });
    } return { ok: true }; }
    /** Drawings belong to a picture and are numbered on it, so they never land on another one, and one sent twice counts once. */
    draw(id, picture, by, n, line) { const c = this.live(id); if (!c || !c.people.has(by))
        return { ok: false, why: "missing" }; const l = c.pictures.get(picture) ?? c.pictures.set(picture, []).get(picture); if (!l.some((x) => x.by === by && x.n === n))
        l.push({ by, n, line }); return { ok: true }; }
    sayYes(id, who, yes, at) { const c = this.live(id); if (!c || !c.people.has(who))
        return; if (yes)
        c.yes.add(who);
    else {
        c.yes.delete(who);
        this.stopRecording(c, at);
    } }
    record(id, at) { const c = this.live(id); if (!c || c.brokeAt !== null)
        return { ok: false, why: "missing" }; if (![...c.people.keys()].every((p) => c.yes.has(p)))
        return { ok: false, why: "yes" }; if (c.recording.at(-1)?.to !== null || !c.recording.length)
        c.recording.push({ from: at, to: null }); return { ok: true }; }
    /** Someone joins: their own yes is needed too, so recording stops until they give it. */
    join(id, p, at) { const c = this.live(id); if (!c)
        return { ok: false, why: "missing" }; if (!c.people.has(p.id)) {
        c.people.set(p.id, { device: p.device, lang: p.lang, here: true });
        this.stopRecording(c, at);
    } return { ok: true }; }
    stopRecording(c, at) { const r = c.recording.at(-1); if (r && r.to === null)
        r.to = at; }
    end(id, at) { const c = this.live(id); if (!c)
        return; this.stopRecording(c, at); if (c.brokeAt === null)
        c.parts.at(-1).to = at; c.ended = c.brokeAt ?? at; }
    minutes(id, now) { return this.calls.get(id)?.parts.reduce((s, p) => s + (p.to ?? now) - p.from, 0) ?? 0; }
    /** Nobody could answer: the voice note waits in the same chat, with its words once the speech partner wrote them; until then it says so. */
    voicemail(conv, seconds, at) { if (seconds <= 0 || seconds > TE.voicemail_seconds)
        return { ok: false, why: "length" }; const id = `vm-${++this.n}`; this.voicemails.push({ id, conv, seconds, written: null, at }); return { ok: true, id }; }
    callBack(conv, when, at) { if (when <= at)
        return { ok: false, why: "time" }; this.backs.push({ conv, at: when, done: false }); return { ok: true }; }
}
export class ChatPaths {
    plan;
    all = [];
    n = 0;
    constructor(plan) {
        this.plan = plan;
    }
    save(o, by) { const old = this.all.find((p) => p.id === o.id); if (!old) {
        const max = CHAT_WORLD.plans[this.plan].paths;
        if (max !== null && this.all.length >= max)
            return { ok: false, why: "plan" };
    } if (!o.name.trim() || !o.steps.length || o.steps.length > TE.path_steps_max)
        return { ok: false, why: "steps" }; const id = old?.id ?? `pa-${++this.n}`, p = { id, name: o.name.trim(), start: o.start, steps: o.steps.map((s) => ({ ...s, ...(s.choices ? { choices: s.choices.map((c) => ({ ...c })) } : {}) })), by, tried: null, live: old?.live ?? null, approvedBy: old?.approvedBy ?? null, running: old?.running ?? null }; if (old)
        this.all[this.all.indexOf(old)] = p;
    else
        this.all.push(p); return { ok: true, id }; }
    static print(p) { return shaHex(sha256(shaUtf8(JSON.stringify([p.start, p.steps])))); }
    /** What is wrong with a path, step by step: a step that leads nowhere, one nobody reaches, a circle no choice leaves, and no way to a person. */
    static problems(p) {
        const out = [], by = new Map(p.steps.map((s) => [s.id, s]));
        if (by.size !== p.steps.length)
            out.push({ step: "", why: "double" });
        if (!by.has(p.start))
            return [...out, { step: p.start, why: "missing" }];
        const goes = (s) => (s.kind === "choose" ? (s.choices ?? []).map((c) => c.to) : s.kind === "say" || s.kind === "ask" ? [s.next ?? ""] : []);
        for (const s of p.steps) {
            if (s.kind !== "end" && s.kind !== "person" && !s.text.trim())
                out.push({ step: s.id, why: "empty" });
            if (s.kind === "choose" && (s.choices?.length ?? 0) < 2)
                out.push({ step: s.id, why: "empty" });
            for (const g of goes(s))
                if (!by.has(g))
                    out.push({ step: s.id, why: "missing" });
        }
        const seen = new Set(), walk = [p.start];
        while (walk.length) {
            const id = walk.pop();
            if (seen.has(id) || !by.has(id))
                continue;
            seen.add(id);
            walk.push(...goes(by.get(id)));
        }
        for (const s of p.steps)
            if (!seen.has(s.id))
                out.push({ step: s.id, why: "unreached" });
        const ends = new Set(p.steps.filter((s) => s.kind === "end" || s.kind === "person").map((s) => s.id));
        for (let grew = true; grew;) {
            grew = false;
            for (const s of p.steps)
                if (!ends.has(s.id) && goes(s).some((g) => ends.has(g))) {
                    ends.add(s.id);
                    grew = true;
                }
        }
        for (const id of seen)
            if (!ends.has(id))
                out.push({ step: id, why: "circle" });
        if (![...seen].some((id) => by.get(id).kind === "person"))
            out.push({ step: "", why: "no_person" });
        return out;
    }
    /** Tried with sample customers: each is a list of choices; nothing is sent. "person" typed anywhere always reaches a person. */
    static walk(p, answers) {
        const by = new Map(p.steps.map((s) => [s.id, s])), steps = [];
        let id = p.start, i = 0;
        for (let guard = 0; guard < 1000; guard++) {
            const s = by.get(id);
            if (!s)
                return { steps, ends: "person" };
            steps.push(id);
            if (s.kind === "end" || s.kind === "person")
                return { steps, ends: s.kind };
            if (s.kind === "say") {
                id = s.next ?? "";
                continue;
            }
            const a = answers[i++];
            if (a === undefined)
                return { steps, ends: "waiting" };
            if (a === "person")
                return { steps, ends: "person" };
            if (s.kind === "ask") {
                id = s.next ?? "";
                continue;
            }
            const c = s.choices.find((x) => x.label === a);
            if (c)
                id = c.to;
        }
        return { steps, ends: "person" };
    }
    try(id) { const p = this.all.find((x) => x.id === id); if (!p)
        return { ok: false, why: "missing" }; const bad = ChatPaths.problems(p); if (bad.length)
        return { ok: false, why: bad[0].why }; p.tried = ChatPaths.print(p); return { ok: true }; }
    switchOn(id, by) { const p = this.all.find((x) => x.id === id); if (!p)
        return { ok: false, why: "missing" }; if (by === p.by)
        return { ok: false, why: "own" }; if (p.tried !== ChatPaths.print(p))
        return { ok: false, why: "try_first" }; p.live = p.tried; p.approvedBy = by; p.running = { start: p.start, steps: p.steps.map((s) => ({ ...s, ...(s.choices ? { choices: s.choices.map((c) => ({ ...c })) } : {}) })) }; return { ok: true }; }
}
/** expect is the answer's text written by hand beside the question, or "person". Every changed answer is tried in each language; an answer
 *  that says something else than expected, or that takes a question meant for another, is stopped. The others may go on by themselves. */
export function practise(now, changed, tests, articles = null) {
    if (tests.length < TE.practice_min)
        return { ok: false, why: "too_few_tests" };
    const ids = new Set(changed.map((c) => c.id)), next = { ...now, cards: [...now.cards.filter((c) => !ids.has(c.id)), ...changed] };
    for (const c of changed)
        for (const l of Object.keys(c.texts))
            if (!tests.some((t) => t.expect === c.id && t.lang === l))
                return { ok: false, why: "untested" };
    const bad = new Map(), note = (card, lang, text) => { const k = `${card}|${lang}`, b = bad.get(k); if (b)
        b.wrong++;
    else
        bad.set(k, { card, lang, wrong: 1, example: text }); };
    for (const t of tests) {
        const d = caDecide(next, t.text, t.lang, articles), got = d.do === "answer" ? d.card : "person";
        if (got !== t.expect) {
            if (ids.has(got))
                note(got, t.lang, t.text);
            else if (ids.has(t.expect))
                note(t.expect, t.lang, t.text);
        }
        else if (ids.has(got) && t.says !== undefined && next.cards.find((c) => c.id === got).texts[t.lang]?.answer !== t.says)
            note(got, t.lang, t.text);
    }
    const stopped = [...bad.values()], out = new Set(stopped.map((s) => s.card));
    return { ok: true, result: { asked: tests.length, stopped, go: changed.map((c) => c.id).filter((id) => !out.has(id)) } };
}
export class Branches {
    all = new Map();
    count = new Map();
    add(b) { this.all.set(b.id, b); }
    /** The branch of the code, the order or the shop page a person came from. Only without one is it chosen: the same brand, with someone at work, their language, open first. Never another brand. */
    branchFor(o, at) {
        const b = o.branch ? this.all.get(o.branch) : undefined;
        if (b && b.brand === o.brand) {
            this.took(b.id);
            return { branch: b.id, why: "came_from" };
        }
        const same = [...this.all.values()].filter((x) => x.brand === o.brand), staffed = same.filter((x) => x.people > 0), pick = (staffed.length ? staffed : same).sort((x, y) => Number(y.langs.includes(o.lang)) - Number(x.langs.includes(o.lang)) || bizAdd(x.cal, at, 1) - bizAdd(y.cal, at, 1) || (this.count.get(x.id) ?? 0) - (this.count.get(y.id) ?? 0) || (x.id < y.id ? -1 : 1))[0];
        if (!pick)
            return null;
        this.took(pick.id);
        return { branch: pick.id, why: "chosen" };
    }
    took(id) { this.count.set(id, (this.count.get(id) ?? 0) + 1); }
    totals() { const t = { all: 0, brand: {}, branch: {} }; for (const [id, n] of this.count) {
        t.all += n;
        t.branch[id] = n;
        const b = this.all.get(id).brand;
        t.brand[b] = (t.brand[b] ?? 0) + n;
    } return t; }
}
/** The time a new customer is really answered: the people waiting before them, shared between those at work, each taking the usual minutes, counted only in opening hours. Said before they write. */
export function answerBy(o, at) { const places = o.people * o.atOnce; return places < 1 ? null : bizAdd(o.cal, at, Math.max(1, Math.floor(o.ahead / places) * o.minutes)); }
/** A day of any size: urgent chats first, then the longest wait; each newcomer hears the time above before they write. */
export class DayLine {
    people;
    atOnce;
    minutes;
    cal;
    lines = [{ ids: [], from: 0 }, { ids: [], from: 0 }];
    taken = 0;
    done = 0;
    busy = 0;
    constructor(people, atOnce, minutes, cal) {
        this.people = people;
        this.atOnce = atOnce;
        this.minutes = minutes;
        this.cal = cal;
    }
    get waiting() { return this.lines[0].ids.length - this.lines[0].from + this.lines[1].ids.length - this.lines[1].from; }
    /** An urgent chat waits only behind urgent ones. */
    come(id, urgent, at) { const l = this.lines, ahead = this.busy + l[0].ids.length - l[0].from + (urgent ? 0 : l[1].ids.length - l[1].from); l[urgent ? 0 : 1].ids.push(id); this.taken++; return answerBy({ ahead, people: this.people, atOnce: this.atOnce, minutes: this.minutes, cal: this.cal }, at); }
    next() { if (this.busy >= this.people * this.atOnce)
        return null; for (const [i, l] of this.lines.entries())
        if (l.from < l.ids.length) {
            this.busy++;
            return { id: l.ids[l.from++], urgent: i === 0 };
        } return null; }
    finish() { if (this.busy) {
        this.busy--;
        this.done++;
    } }
}
// ---- 39, 46, 56 and 73 ------------------------------------------------------------------------------------------------------------------
/** The customer at a glance: each part comes from its own service and shows only to a role that may see it. */
export function glance(role, parts) { return parts.filter((p) => p.roles.includes(role)).map((p) => ({ part: p.part, shows: p.read() })); }
/** Chats that nobody answered or closed today, oldest first: every chat ends well or is on this list. */
export function openAtClose(convs, from, to) { return convs.filter((c) => c.waiting && c.last >= from && c.last < to && c.state !== "solved" && c.state !== "closed").sort((a, b) => a.last - b.last).map((c) => c.id); }
/** What customers asked this week, in counts only: top questions, sales that were lost and things people asked for that are not sold; nothing below 5 people is shown. */
export function week(rows) {
    const by = (f) => { const m = new Map(); for (const r of rows) {
        const k = f(r);
        if (k)
            (m.get(k) ?? m.set(k, new Set()).get(k)).add(r.person);
    } return [...m].map(([k, s]) => [k, s.size]).filter(([, n]) => n >= 5).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, TE.week_top); };
    return { top: by((r) => r.topic).map(([topic, people]) => ({ topic, people })), lost: by((r) => (r.lost ? r.topic : null)).map(([topic, people]) => ({ topic, people })), missing: by((r) => r.missing).map(([what, people]) => ({ what, people })), late: rows.filter((r) => r.waited > r.promised).length };
}
