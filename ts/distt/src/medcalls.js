/** People somebody of the clinic must call (MED-31): what the medicine calls could not settle by themselves. The cloud asks
 *  (services/plan_calls.py call_back); here it stays until a person says what was done. "I feel ill" calls the care team like a dangerous
 *  result does (LIVE ALERTS): at once, again after each wait, and one step up. The others wait in a list, the longest first. */
import { HEALTH_REG } from "./health.generated.js";
import { alertMay, alertState } from "./alerts.js";
const cbNo = (why) => ({ ok: false, why });
export class LiveCallBacks {
    M;
    constructor(M) {
        this.M = M;
    }
    may(id) { return this.M.can(id, "prescribe") || this.M.can(id, "question") || this.M.can(id, "signs"); }
    all(line = []) {
        const c = HEALTH_REG.chase, rule = { step: c.again_minutes, each: c.move_up_after_calls, round: false, quiet: c.quiet_minutes }, said = this.M.kinds("call_back_answered"), seen = new Set();
        return this.M.kinds("call_back").filter((o) => !seen.has(String(o.d.back)) && !!seen.add(String(o.d.back))).map((o) => {
            const steps = [{ t: o.at, by: "", what: "raised" }, ...said.filter((x) => x.d.back === o.d.back).map((x) => ({ t: x.at, by: x.by, what: x.d.what, ...(x.d.to ? { to: String(x.d.to) } : {}), ...(x.d.text ? { text: String(x.d.text) } : {}) }))];
            return { id: String(o.d.back), p: this.M.id(o.p), why: o.d.why, at: o.at, st: alertState(rule, steps, line, this.M.clock()) };
        });
    }
    /** Not finished: who feels ill first, then the longest waiting. */
    open(line = []) { return this.all(line).filter((x) => x.st.state !== "done").sort((a, b) => Number(b.why === "ill") - Number(a.why === "ill") || a.at - b.at || (a.id < b.id ? -1 : 1)); }
    ill(line) { return this.open(line).filter((x) => x.why === "ill"); }
    answer(by, id, what, o = {}) {
        if (!this.may(by))
            return cbNo("role");
        const x = this.open().find((y) => y.id === id);
        if (!x)
            return cbNo("unknown");
        if (what === "pass" && !this.may(o.to ?? ""))
            return cbNo("no_person");
        const why = alertMay(what, x.st, by, o);
        if (why)
            return cbNo(why);
        this.M.put(by, x.p, "call_back_answered", { back: id, what, ...(o.to ? { to: o.to } : {}), ...(o.text?.trim() ? { text: o.text.trim() } : {}) });
        return { ok: true };
    }
}
