/** LynkCheck's cases on the review desk (CHECK UPDATE, blueprint 117.4 and 117.5; catalog/checks.v1.json cases): the TypeScript side of
 *  core/checkcases.py and services/check_cases.py for what staff do. A person agrees before anything starts; a doubtful case is decided by
 *  someone who did not ask for it, is not its subject and has not decided it; a sensitive one by two different people who say the same;
 *  a dispute by people who did not decide it before. Every look is written down, refused ones too. It works on LynkCheck alone. */
import { CHECKS_REG } from "./checks.generated.js";
const KD = CHECKS_REG.cases;
const KD_STEP = new Map(KD.steps.map((s) => [s.id, s]));
export const KD_REASONS = KD.review.reasons;
export const KD_FLOWS = Object.keys(KD.templates);
/** low, medium or high from the signs seen: it says what to look at and never decides. */
export const kdLevel = (signs) => KD.levels[Math.min(new Set(signs).size, 2)];
const kdMay = (role, what) => KD.roles[what].includes(role);
export class LiveChecks {
    seats;
    now;
    cases = [];
    looks = [];
    n = 0;
    constructor(seats, now) {
        this.seats = seats;
        this.now = now;
    }
    role(who) { const s = this.seats.find((x) => x.id === who); if (!s)
        throw new Error("unknown person"); return s.role; }
    get(id) { const c = this.cases.find((x) => x.id === id); if (!c)
        throw new Error("unknown check"); return c; }
    move(c, to, hours = KD.review.answer_hours) {
        if (!KD.states[c.state].includes(to))
            throw new Error("not now");
        c.state = to;
        c.moved = this.now();
        if (to === "review") {
            c.reviewBy = this.now() + hours * 3600;
            c.up = 0;
        }
    }
    ask(who, person, subject, why, flow, signs = [], own = null, marks = {}) {
        if (!kdMay(this.role(who), "ask"))
            return { ok: false, why: "kd_err_role" };
        if (!person.trim() || !why.trim() || (!own && !(flow in KD.templates)))
            return { ok: false, why: "kd_err_missing" };
        const steps = (own?.steps ?? KD.templates[flow]).map((step) => ({ step, result: "waiting" }));
        const id = `k${++this.n}`;
        this.cases.push({ id, person: person.trim(), subject, why: why.trim(), flow, ...(own ? { flowName: own.name } : {}), asker: who, level: kdLevel(signs), signs: [...new Set(signs)], steps, state: "asked", at: this.now(), moved: this.now(), agreed: false, fee: 0, marks: { ...marks }, reviewBy: 0, up: 0, decisions: [], disputes: [] });
        return { ok: true, id, word: "kd_asked" };
    }
    /** The person's own yes, as the cloud reports it. */
    agreed(id) { const c = this.get(id); this.move(c, "running"); c.agreed = true; }
    /** The person said no, stopped or withdrew, or a quiet check was closed, as the cloud reports it. */
    left(id, how) { this.move(this.get(id), how); }
    /** One step's answer and what it cost in whole cents, as the cloud reports it: a sensitive step never fails a person by itself. */
    answered(id, step, native, fee = 0) {
        const c = this.get(id), s = c.steps.find((x) => x.step === step);
        if (c.state !== "running" || !s || s.result !== "waiting")
            return;
        c.fee += fee;
        s.result = native === "passed" ? "passed" : native === "unclear" || KD_STEP.get(step)?.sensitive ? "please_check" : "not_passed";
        const r = c.steps.map((x) => x.result);
        if (r.includes("waiting"))
            return;
        this.move(c, r.includes("not_passed") ? "not_passed" : r.includes("please_check") ? "review" : "passed");
    }
    dispute(id, words) { const c = this.get(id); this.move(c, "review", KD.review.dispute_hours); c.disputes.push({ words, at: this.now(), answer: null }); }
    /** How many different people must say the same, and how many have decided in this round. */
    people(c) { return c.steps.some((s) => KD_STEP.get(s.step)?.sensitive && (s.result === "please_check" || c.disputes.length > 0)) ? KD.review.sensitive_people : 1; }
    round(c) { return c.decisions.filter((d) => d.round === c.disputes.length); }
    /** What waits for a person, the nearest promise first. */
    desk() { return this.cases.filter((c) => c.state === "review").sort((a, b) => a.reviewBy - b.reviewBy || a.id.localeCompare(b.id)); }
    /** Past its promised time a case goes up one level; waiting never decides it. */
    overdue() { const t = this.now(); return this.desk().filter((c) => c.reviewBy <= t).map((c) => { c.up = Math.min(c.up + 1, KD.review.up.length - 1); c.reviewBy = t + KD.review.answer_hours * 3600; return c; }); }
    with(c) { return KD.review.up[c.up]; }
    /** Opens a case, and writes the look down, a refused one too. */
    see(who, id) { const ok = kdMay(this.role(who), "see"); this.looks.push({ id: this.get(id).id, by: who, at: this.now(), seen: ok }); return ok; }
    /** Why this person cannot decide it, or null. */
    cannot(who, c) {
        if (!kdMay(this.role(who), "decide"))
            return "kd_err_role";
        return c.state !== "review" || c.asker === who || c.subject === who || c.decisions.some((d) => d.by === who) ? "kd_err_own" : null;
    }
    decide(who, id, yes, reason) {
        const c = this.get(id), no = this.cannot(who, c);
        if (no)
            return { ok: false, why: no };
        if (!KD_REASONS.includes(reason))
            return { ok: false, why: "kd_err_missing" };
        c.decisions.push({ by: who, yes, reason, at: this.now(), round: c.disputes.length });
        if (this.round(c).filter((d) => d.yes === yes).length < this.people(c))
            return { ok: true, id, word: "kd_one_more" };
        for (const s of c.steps)
            if (yes)
                s.result = "passed";
            else if (s.result === "please_check" || (c.disputes.length && s.result !== "passed"))
                s.result = "not_passed";
        const last = c.disputes[c.disputes.length - 1];
        if (last)
            last.answer = reason;
        this.move(c, yes ? "passed" : "not_passed");
        return { ok: true, id, word: "kd_decided" };
    }
}
