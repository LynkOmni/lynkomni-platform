/** LynkMedix with the other services (MED; rules in catalog/health.v1.json journeys, listening and assist): the twelve journeys, drafting by
 *  listening, a plan read aloud, and what LynkAssist may answer for each role. The other services come in only as doors handed in; a door that
 *  is off or fails becomes a named person's task, and nothing is done twice. */
import { HEALTH_REG } from "./health.generated.js";
import { medDraft, medPrivate } from "./medreach.js";
const mjNo = (why) => ({ ok: false, why });
export class LiveJourneys {
    own;
    doors;
    role;
    runs = new Map();
    /** `own` does LynkMedix's own steps; a service with no door is off. */
    constructor(own, doors, role) {
        this.own = own;
        this.doors = doors;
        this.role = role;
    }
    static rules(j) { return HEALTH_REG.journeys[j]; }
    /** Only the listed facts cross to another service, so a name, an illness, a medicine or a result has no way out. */
    static mayCross(pack) { return [...new Set([...Object.entries(pack).filter(([k, v]) => !HEALTH_REG.journey_may_carry.includes(k) || (typeof v !== "string" && !Number.isSafeInteger(v))).map(([k]) => k), ...medPrivate(pack)])]; }
    start(journey, id, pack) {
        if (LiveJourneys.mayCross(pack).length)
            return mjNo("private");
        const old = this.runs.get(id);
        if (old)
            return old.journey === journey ? { ok: true, again: true } : mjNo("id_taken");
        this.runs.set(id, { id, journey, pack: { ...pack }, steps: [] });
        this.go(id);
        return { ok: true, again: false };
    }
    /** Goes on as far as it can. Called again after a break it repeats nothing. */
    go(id) {
        const r = this.runs.get(id);
        if (!r)
            return;
        const rules = LiveJourneys.rules(r.journey);
        while (r.steps.length < rules.length) {
            const last = r.steps.at(-1);
            if (last && last.state !== "done" && last.state !== "by_hand")
                return;
            const s = rules[r.steps.length], key = `${id}/${s.step}`;
            r.steps.push({ key, step: s.step, state: s.yes ? "waits_yes" : "task", by: null, note: null });
            if (s.yes)
                return;
            this.run(r);
        }
    }
    run(r) {
        const x = r.steps.at(-1), s = LiveJourneys.rules(r.journey)[r.steps.length - 1], door = s.with === null ? this.own : this.doors.get(s.with);
        let a = "failed";
        try {
            if (door)
                a = door(x.key, s.step, { ...r.pack });
        }
        catch {
            a = "failed";
        }
        // Where money or a partner is involved, "done" comes only from the partner's own answer.
        x.state = a === "failed" ? "task" : a === "wait" || s.partner ? "waits_answer" : "done";
    }
    at(id, step, state) { const r = this.runs.get(id), x = r?.steps.at(-1); if (!r || !x || x.step !== step || x.state !== state)
        return null; return { r, x, s: LiveJourneys.rules(r.journey)[r.steps.length - 1] }; }
    /** The named person says yes, then the step is done. */
    yes(by, id, step) { const f = this.at(id, step, "waits_yes"); if (!f)
        return mjNo("not_waiting"); if (this.role(by) !== f.s.person)
        return mjNo("role"); f.x.by = by; this.run(f.r); this.go(id); return { ok: true }; }
    /** The other side's answer. A second one changes nothing. */
    answer(id, step, ok) { const f = this.at(id, step, "waits_answer"); if (!f)
        return mjNo("not_waiting"); f.x.state = ok ? "done" : "task"; this.go(id); return { ok: true }; }
    /** A person did by hand what a service could not. A payment by hand needs the paper it stands on. */
    byHand(by, id, step, note) { const f = this.at(id, step, "task"); if (!f)
        return mjNo("not_waiting"); if (this.role(by) !== f.s.person)
        return mjNo("role"); if (!note.trim())
        return mjNo("note"); f.x.state = "by_hand"; f.x.by = by; f.x.note = note; this.go(id); return { ok: true }; }
    tasks(role) { return [...this.runs.values()].flatMap((r) => { const x = r.steps.at(-1); if (x?.state !== "task")
        return []; const person = LiveJourneys.rules(r.journey)[r.steps.length - 1].person; return !role || role === person ? [{ run: r.id, step: x.step, person }] : []; }); }
    finished(id) { const r = this.runs.get(id); return !!r && r.steps.length === LiveJourneys.rules(r.journey).length && ["done", "by_hand"].includes(r.steps.at(-1).state); }
}
/** Whether two sentences say the same, whatever their capitals, accents on quotes and full stops. */
export function medSame(a, b) { const k = (s) => s.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim(); return k(a) === k(b); }
/** The words in a sentence a mistake would hurt most (a number, a no, a side): the screen marks them. The lists are per language (catalog/speech.v1.json). */
export function medWatch(text, words) { const w = new Set(words.map((x) => x.toLowerCase())); return text.split(/([\p{L}\p{N}]+)/u).filter(Boolean).map((x) => ({ word: x, watch: /\p{N}/u.test(x) || w.has(x.toLowerCase()) })); }
/** The speech engine turns sound into sentences; this keeps them only until the note is signed. Nothing goes into the note by itself: the
 *  clinician keeps whole sentences, one by one, and a sentence the two listeners heard differently only after saying which one is right. */
export class LiveListening {
    med;
    now;
    runs = new Map();
    constructor(med, now) {
        this.med = med;
        this.now = now;
    }
    start(id, by, p, said_yes) { if (!this.med.can(by, "note"))
        return mjNo("role"); if (!this.med.allows("listening"))
        return mjNo("not_here_yet"); if (!said_yes)
        return mjNo("needs_a_yes"); if (this.runs.has(id))
        return mjNo("id_taken"); this.runs.set(id, { p, by, from: this.now(), lines: [], state: "on", signed: null }); return { ok: true }; }
    hear(id, l) { const r = this.runs.get(id); if (!r || r.state !== "on")
        return mjNo("not_listening"); if (l.other !== undefined && l.text !== undefined && medSame(l.text, l.other))
        delete l.other; r.lines.push(l); return { ok: true }; }
    /** When the person says stop, what was heard goes at once; when the visit ends it waits for the signature. */
    stop(id, person_asked = false) { const r = this.runs.get(id); if (!r || r.state !== "on")
        return mjNo("not_listening"); if (person_asked)
        this.drop(r);
    else
        r.state = "stopped"; return { ok: true }; }
    /** The clinician throws away everything that was heard. */
    forget(id, by) { const r = this.runs.get(id); if (!r || r.state === "gone")
        return mjNo("not_listening"); if (by !== r.by)
        return mjNo("role"); this.drop(r); return { ok: true }; }
    /** The clinician says which of the two is right, or writes it themselves. */
    settle(id, by, line, right) { const r = this.runs.get(id), l = r?.lines.find((x) => x.id === line); if (!r || !l || l.text === undefined)
        return mjNo("unknown"); if (by !== r.by)
        return mjNo("role"); if (typeof right === "object") {
        if (!right.text.trim())
            return mjNo("empty");
        l.text = right.text.trim();
        l.fixed = true;
    }
    else if (right === "second") {
        if (l.other === undefined)
            return mjNo("unknown");
        l.text = l.other;
    } delete l.other; return { ok: true }; }
    keep(id, by, line, on = true) { const r = this.runs.get(id), l = r?.lines.find((x) => x.id === line); if (!r || !l || l.text === undefined)
        return mjNo("unknown"); if (by !== r.by)
        return mjNo("role"); if (on && l.other !== undefined)
        return mjNo("which_one"); l.kept = on; return { ok: true }; }
    /** The note from the sentences that were kept, word for word, in the order they were said. */
    signKept(id, by, own = "") { const r = this.runs.get(id); if (!r)
        return mjNo("not_ready"); return this.sign(id, by, r.lines.filter((l) => l.kept).map((l) => ({ say: l.who, value: l.text, source: l.id })), own); }
    draft(id, facts) { const r = this.runs.get(id); if (!r || r.state === "gone")
        return mjNo("not_listening"); if (!this.med.allows("assistant_draft"))
        return mjNo("not_here_yet"); return { ok: true, ...medDraft(facts, this.heard(r)) }; }
    /** Only the clinician of the visit signs, only facts that match what was heard; what they add themselves is their own words. */
    sign(id, by, facts, own = "") {
        const r = this.runs.get(id);
        if (!r || r.state !== "stopped")
            return mjNo("not_ready");
        if (by !== r.by)
            return mjNo("role");
        if (medDraft(facts, this.heard(r)).out.length)
            return mjNo("source");
        const text = [...facts.map((f) => `${f.say}: ${f.value} [${f.source}]`), own.trim()].filter(Boolean).join("\n");
        if (!text)
            return mjNo("empty");
        const n = this.med.note(by, r.p, text);
        if (!n.ok)
            return n;
        r.signed = { facts: facts.map((f) => ({ ...f })), by };
        this.drop(r);
        return { ok: true, note: n.id };
    }
    /** What nobody signed is deleted too. */
    tick() { let n = 0; for (const r of this.runs.values())
        if (r.state !== "gone" && this.now() - r.from >= HEALTH_REG.listening.hours * 60) {
            this.drop(r);
            n++;
        } return n; }
    heard(r) { return Object.fromEntries(r.lines.filter((l) => l.fact || (l.text !== undefined && l.other === undefined)).map((l) => [l.id, l.fact?.value ?? l.text])); }
    drop(r) { r.lines = []; r.state = "gone"; }
}
/** The spoken plan goes on only when the person has pressed back the right number of times a day for each medicine; two wrong tries call a person. */
export class LiveVoicePlan {
    plan;
    i = 0;
    wrong = 0;
    taken = new Map();
    state = "asking";
    constructor(plan) {
        this.plan = plan;
        if (!plan.length)
            this.state = "understood";
    }
    asks() { return this.state === "asking" ? this.plan[this.i] : null; }
    press(times_a_day) { const l = this.asks(); if (!l)
        return false; if (times_a_day === l.times.length) {
        this.wrong = 0;
        if (++this.i === this.plan.length)
            this.state = "understood";
        return true;
    } if (++this.wrong === 2)
        this.state = "call_a_person"; return false; }
    /** What is due in these minutes of the day, never before the plan is understood. */
    due(day, from, to) { return this.state !== "understood" ? [] : this.plan.flatMap((l) => l.times.filter((t) => t >= from && t < to).map((t) => `${l.id}/${day}/${t}`)).filter((k) => !this.taken.has(k)); }
    said(key, yes) { const [id, day, t] = key.split("/"), l = this.plan.find((x) => x.id === id); if (this.state !== "understood" || !day || !l?.times.includes(Number(t)) || this.taken.get(key) === "taken")
        return false; this.taken.set(key, yes ? "taken" : "missed"); return true; }
    /** A dose is never doubled to catch up; the missed ones are told to the care team. */
    missed() { return [...this.taken].filter(([, v]) => v === "missed").map(([k]) => k); }
}
/** It answers as the person asking and no further. What a document says is only ever read out, never obeyed. */
export function medAsk(med, by, q, o = {}) {
    const ignored = (o.documents ?? []).reduce((n, d) => n + (d.asks?.length ?? 0), 0), out = (why) => ({ answer: null, from: null, left_out: true, why, ignored });
    if ("do" in q)
        return out(HEALTH_REG.assist.never.includes(q.do) ? "never" : "role");
    const role = med.roleOf(by);
    if (!role)
        return out("role");
    if ("p" in q) {
        if (!HEALTH_REG.roles[role].includes(q.part))
            return out("role");
        const v = med.view(by, q.p);
        return v.ok ? { answer: v.parts[q.part], from: `record/${q.part}`, left_out: v.hidden > 0 && q.part === "notes", why: null, ignored } : out("role");
    }
    if (!HEALTH_REG.assist.may_read[q.part].includes(role))
        return out("role");
    const s = o.services?.[q.part];
    return s ? { answer: s(), from: q.part, left_out: false, why: null, ignored } : out("off");
}
