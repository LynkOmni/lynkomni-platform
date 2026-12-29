/** The desk for legal requests, and a legal name seen with the person's own yes (catalog/legal-desk.v1.json; build section 12, table
 *  103.9), the same as core/legal_desk.py on contract/vectors/legal-desk.v1.json. Whole minutes since 1970. */
import { LEGAL_DESK } from "./legaldesk.generated.js";
export const ldMay = (role, what) => LEGAL_DESK.roles[what].includes(role);
export const LD_FIELDS = Object.keys(LEGAL_DESK.fields);
const ldHas = (xs, x) => xs.includes(x);
export class LegalRequests {
    all = {};
    open(role, _who, id, body, country, paper, basis, about, fields, at) {
        if (!ldMay(role, "work"))
            return "role";
        if (this.all[id])
            return "request";
        if (!body.trim() || !country)
            return "body";
        if (!paper.trim())
            return "paper";
        if (!Object.hasOwn(LEGAL_DESK.bases, basis))
            return "basis";
        if (!about.trim())
            return "about";
        if (fields.some((f) => ldHas(LEGAL_DESK.never, f)))
            return "never";
        if (!fields.length || fields.some((f) => !ldHas(LD_FIELDS, f)))
            return "fields";
        this.all[id] = { id, body: body.trim(), country, paper: paper.trim(), basis, about: about.trim(), asked: LD_FIELDS.filter((f) => fields.includes(f)), at, due: at + LEGAL_DESK.bases[basis].hours * 60, state: "new", confirmed: "", answer: "", given: [], reason: "", words: "", quiet: 0, by: "", yes: "", closed: 0, told: 0, looks: [] };
        return "";
    }
    /** The authority was reached through its own official contact, never the one in the letter. */
    confirm(role, id, how) { const x = this.all[id]; if (!ldMay(role, "work"))
        return "role"; if (x?.state !== "new")
        return "request"; if (!ldHas(LEGAL_DESK.confirmed_by, how))
        return "how"; x.confirmed = how; x.state = "confirmed"; return ""; }
    /** What would be given; nothing means refuse, with a reason. */
    propose(role, who, id, given, reason, words, quiet) {
        const x = this.all[id];
        if (!ldMay(role, "work"))
            return "role";
        if (!x || (x.state !== "new" && x.state !== "confirmed"))
            return "request";
        if (given.length) {
            if (x.state === "new")
                return "confirm";
            if (given.some((f) => !x.asked.includes(f)))
                return "fields";
        }
        else {
            if (!ldHas(LEGAL_DESK.refuse, reason))
                return "reason";
            if (x.state === "new" && reason !== "not_real")
                return "confirm";
        }
        if (!words.trim())
            return "words";
        if (!Number.isInteger(quiet) || quiet < 0 || quiet > LEGAL_DESK.quiet_max_days)
            return "days";
        const g = x.asked.filter((f) => given.includes(f));
        Object.assign(x, { state: "proposed", given: g, reason: given.length ? "" : reason, words: words.trim(), quiet, by: who, answer: !g.length ? "refused" : g.length === x.asked.length ? "all" : "part" });
        return "";
    }
    back(role, _who, id) { const x = this.all[id]; if (!ldMay(role, "work"))
        return "role"; if (x?.state !== "proposed")
        return "request"; Object.assign(x, { state: x.confirmed ? "confirmed" : "new", answer: "", given: [], reason: "", words: "", quiet: 0, by: "" }); return ""; }
    approve(role, who, id, at) { const x = this.all[id]; if (!ldMay(role, "work"))
        return "role"; if (x?.state !== "proposed")
        return "request"; if (x.by === who)
        return "same_person"; Object.assign(x, { state: "closed", yes: who, closed: at }); return ""; }
    /** Opened to hand it over: only by the two who decided, for a few days, every look kept. */
    look(role, who, id, at) {
        const x = this.all[id];
        if (!ldMay(role, "work"))
            return "role";
        if (x?.state !== "closed" || !x.given.length)
            return "request";
        if (who !== x.by && who !== x.yes)
            return "person";
        if (at >= x.closed + LEGAL_DESK.open_days * 1440)
            return "ended";
        x.looks.push({ who, at });
        return "";
    }
    to_tell(at) { return Object.values(this.all).filter((x) => x.state === "closed" && !x.told && x.reason !== "no_account" && at >= x.closed + x.quiet * 1440).map((x) => x.id).sort(); }
    told(id, at) { if (!this.to_tell(at).includes(id))
        return false; this.all[id].told = at; return true; }
    board(at) {
        const xs = Object.values(this.all), live = xs.filter((x) => x.state !== "closed");
        return { open: live.length, late: live.filter((x) => at > x.due).length, second: live.filter((x) => x.state === "proposed").length, quiet: xs.filter((x) => x.state === "closed" && !x.told && x.reason !== "no_account").length };
    }
}
/** A legal name for one support case, only when the person says yes. */
export class LegalNames {
    all = {};
    ask(role, who, id, kase, about, why, at) {
        if (!ldMay(role, "name"))
            return "role";
        if (this.all[id])
            return "request";
        if (!kase.trim())
            return "case";
        if (!about.trim())
            return "about";
        if (!ldHas(LEGAL_DESK.name.why, why))
            return "reason";
        this.all[id] = { id, case: kase.trim(), about: about.trim(), why, by: who, at, said: "", until: 0, looks: [] };
        return "";
    }
    state(id, at) { const x = this.all[id]; if (x.said === "yes")
        return at < x.until ? "open" : "ended"; return x.said === "no" ? "no" : at >= x.at + LEGAL_DESK.name.answer_days * 1440 ? "ended" : "waiting"; }
    /** The person answers. A yes may be taken back at any time. */
    says(id, about, yes, at) {
        const x = this.all[id];
        if (!x || x.about !== about)
            return "request";
        const st = this.state(id, at);
        if (!yes && (st === "waiting" || st === "open")) {
            x.said = "no";
            x.until = 0;
            return "";
        }
        if (st !== "waiting")
            return "request";
        x.said = "yes";
        x.until = at + LEGAL_DESK.name.hours * 60;
        return "";
    }
    look(role, who, id, at) { const x = this.all[id]; if (!ldMay(role, "name"))
        return "role"; if (!x || x.by !== who)
        return "person"; if (this.state(id, at) !== "open")
        return "yes"; x.looks.push(at); return ""; }
}
