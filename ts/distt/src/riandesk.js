/** LynkOmni's own side of LynkRian's server, the port of core/rian_desk.py: the most it may cost in a month, which only the owner sets, and the
 *  quality desk's safety switches as ts/src/rianchoice.ts reads them. Whole cents. Staff only. */
import { RIAN_CHOICE } from "./rianchoice.generated.js";
/** Zap is never off. */
export const RY_MODELS = ["flex", "volt", "crux"];
export class RyCeiling {
    limit = null;
    spent = {};
    log = [];
    /** "" when done, otherwise "role" or "amount". 0 is a limit too: nothing for free chats. */
    set(who, role, cents, at) {
        if (role !== "owner")
            return "role";
        if (!Number.isInteger(cents) || cents < 0 || cents > 1e11)
            return "amount";
        this.log.push({ who, at, from: this.limit, to: cents });
        this.limit = cents;
        return "";
    }
    /** What the server cost, as its own meter tells it. */
    spend(month, cents) { if (!Number.isInteger(cents) || cents < 0)
        throw new Error("not whole cents"); this.spent[month] = (this.spent[month] ?? 0) + cents; }
    now(month) { return { limit: this.limit, used: this.spent[month] ?? 0 }; }
    state(month) { const used = this.spent[month] ?? 0; return this.limit === null ? "none" : used >= this.limit ? "reached" : used * 10_000 >= this.limit * RIAN_CHOICE.meter.notice_bp ? "near" : "fine"; }
}
/** The desk's switches as the choice between the models reads them. A LynkOmni service's own switch does not touch open chat. */
export function ryOff(targets) {
    return targets.flatMap((t) => { const at = t.indexOf(":"), kind = at < 0 ? t : t.slice(0, at), which = at < 0 ? "" : t.slice(at + 1); return t === "all" || kind === "country" || kind === "model" && RY_MODELS.includes(which) ? [t] : kind === "language" ? [`lang:${which}`] : []; }).sort();
}
