/** The staff review of display names and pictures (catalog/look-review.v1.json; build section 12, tables 103.9 and 106.9), the same as
 *  core/look_review.py on contract/vectors/look-review.v1.json: what is hidden until a person looks, who gets which case, the decision,
 *  and the one other look its owner may ask for. Whole minutes since 1970. */
import { LOOK_REVIEW } from "./lookreview.generated.js";
export const lkMay = (role, what) => LOOK_REVIEW.roles[what].includes(role);
export const lkReasons = (kind, outcome) => (outcome === "fine" || outcome === "not_fine" ? LOOK_REVIEW.outcomes[outcome][kind] : []);
const lkRule = (why) => LOOK_REVIEW.why[why];
const lkLess = (a, b) => a.due - b.due || (a.id < b.id ? -1 : 1);
export class LookDesk {
    people;
    cases = new Map();
    constructor(people) { this.people = new Map(Object.entries(people)); }
    /** A reason to look. by: a code for who reported it (never shown). "" when it counts, "settled" when a person has already answered it. */
    tell(id, kind, why, at, by = "", owner = "") {
        const w = lkRule(why);
        if ((kind !== "picture" && kind !== "name") || !w || !w.for.includes(kind))
            return "why";
        if (by && by === owner)
            return "own";
        let x = this.cases.get(id);
        if (x && x.kind !== kind)
            return "why";
        if (x?.state === "closed") {
            if (x.outcome !== "fine")
                return "settled";
            if (by && !x.later.includes(by))
                x.later.push(by);
            if (x.later.length < LOOK_REVIEW.reopen_after_people)
                return "settled";
            Object.assign(x, { state: "waiting", why: [], by: [...x.later], later: [], due: 0, outcome: "", reason: "", hidden: false });
        }
        if (!x) {
            x = { id, kind, owner, why: [], by: [], later: [], at, due: 0, state: "waiting", hidden: false, holder: "", held: 0, not_for: owner ? [owner] : [], looks: [], outcome: "", reason: "", closed: 0, again: "" };
            this.cases.set(id, x);
        }
        if (!x.why.includes(why))
            x.why.push(why);
        if (by && !x.by.includes(by))
            x.by.push(by);
        const due = at + w.hours * 60;
        x.due = x.due ? Math.min(x.due, due) : due;
        if (kind === "picture" && (w.hide || x.by.length >= LOOK_REVIEW.hide_after_people))
            x.hidden = true;
        return "";
    }
    giveBack(at) { for (const x of this.cases.values())
        if (x.state === "held" && at >= x.held + LOOK_REVIEW.hold_minutes) {
            x.state = "waiting";
            x.holder = "";
        } }
    doneToday(who, at) { let n = 0; for (const x of this.cases.values())
        for (const k of x.looks)
            if (k.who === who && Math.floor(k.at / 1440) === Math.floor(at / 1440))
                n++; return n; }
    /** The one case this person looks at now: [id, ""] or ["", why]. */
    next(who, at) {
        this.giveBack(at);
        const role = this.people.get(who) ?? "";
        if (!lkMay(role, "look") && !lkMay(role, "lead"))
            return ["", "role"];
        for (const x of this.cases.values())
            if (x.state === "held" && x.holder === who)
                return [x.id, ""];
        if (this.doneToday(who, at) >= LOOK_REVIEW.day_limit)
            return ["", "limit"];
        const x = [...this.cases.values()].filter((c) => c.state === "waiting" && !c.not_for.includes(who) && c.looks.every((k) => k.who !== who)).sort(lkLess)[0];
        if (!x)
            return ["", "none"];
        x.state = "held";
        x.holder = who;
        x.held = at;
        return [x.id, ""];
    }
    mine(who, id, at) { this.giveBack(at); const x = this.cases.get(id); return x?.state === "held" && x.holder === who ? x : undefined; }
    know(who, id, at) { const x = this.mine(who, id, at); if (!x)
        return "case"; x.not_for = [...new Set([...x.not_for, who])].sort(); x.state = "waiting"; x.holder = ""; return ""; }
    close(x, who, outcome, reason, words, at) {
        x.looks.push({ who, outcome, reason, words, at });
        if (x.again === "asked")
            x.again = outcome !== "fine" ? "kept" : "restored";
        Object.assign(x, { state: "closed", holder: "", outcome, reason, closed: at, hidden: outcome !== "fine" && x.kind === "picture" });
        return "";
    }
    decide(who, id, outcome, reason, words, at) {
        const x = this.mine(who, id, at);
        if (!x)
            return "case";
        if (outcome !== "fine" && outcome !== "not_fine")
            return "outcome";
        if (!lkReasons(x.kind, outcome).includes(reason))
            return "reason";
        if (!words.trim())
            return "words";
        return this.close(x, who, outcome, reason, words.trim(), at);
    }
    /** A child or a person may be in danger: it leaves this desk for LynkSafety, hidden and kept. */
    danger(who, id, sign, at) { const x = this.mine(who, id, at); if (!x)
        return "case"; if (!LOOK_REVIEW.danger.includes(sign))
        return "reason"; return this.close(x, who, "safety", sign, "", at); }
    /** The owner asks, once, for another look. */
    again(id, owner, at) {
        const x = this.cases.get(id);
        if (!x || !owner || x.owner !== owner || x.state !== "closed" || x.outcome !== "not_fine")
            return "case";
        if (x.again)
            return "once";
        if (at - x.closed > LOOK_REVIEW.again_days * 1440)
            return "late";
        x.again = "asked";
        x.state = "waiting";
        x.due = at + 72 * 60;
        return "";
    }
    over(at) { return [...this.cases.values()].filter((x) => x.kind === "picture" && x.state === "closed" && x.outcome === "not_fine" && (x.again === "kept" || at - x.closed > LOOK_REVIEW.again_days * 1440)).map((x) => x.id).sort(); }
    drop(id) { const x = this.cases.get(id); if (!x || x.outcome === "safety")
        return false; return this.cases.delete(id); }
    board(at) {
        const live = [...this.cases.values()].filter((x) => x.state !== "closed"), n = (f) => live.filter(f).length;
        return { picture: n((x) => x.kind === "picture"), name: n((x) => x.kind === "name"), late: n((x) => at > x.due), again: n((x) => x.again === "asked") };
    }
}
