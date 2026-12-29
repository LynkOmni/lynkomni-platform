/** Who answers a camera's alarm (CCTV UPDATE 89; LIVE ALERTS). ts/src/camalarmlive.ts raises the alarms; who is called, who has one and
 *  what may be written next comes only from ts/src/alerts.ts, the same as every live alert in LynkOmni. Looking never closes an alarm; it
 *  closes only with what it was and a note, and a silent one only by a manager. LynkOmni never calls the police by itself. */
import { alertCalling, alertLevel, alertMay, alertState } from "./alerts.js";
/** Somebody is in danger now; somebody has to look; or a camera needs care. */
export const cnWord = (a) => (a.level === "urgent" ? "urgent" : a.level === "check" ? "please_check" : "take_care");
export class LiveCameraAnswers {
    a;
    steps = new Map();
    constructor(a) {
        this.a = a;
    }
    alarm(id) { return this.a.alarms.find((x) => x.id === id); }
    /** The people asked for this site, in their order. Whoever raised a silent alarm is never called about it. */
    line(a) { return (this.a.answers[a.site] ?? []).filter((p) => p !== a.from); }
    state(id) {
        const a = this.alarm(id);
        if (!a)
            return null;
        const done = a.done ? [{ t: a.done.t, by: a.done.by, what: "done", text: a.done.note }] : [];
        return alertState(alertCalling(alertLevel(cnWord(a)) === "urgent" ? "urgent" : "due"), [{ t: a.t, by: "", what: "raised" }, ...(this.steps.get(id) ?? []), ...done], this.line(a), this.a.c.now());
    }
    /** One step of a person, or why it may not be written. "going" also tells the alarm who looks at it and who is on the way. */
    step(id, what, by, o = {}) {
        const a = this.alarm(id), st = this.state(id), c = this.a.c;
        if (!a || !st)
            return "unknown";
        if (!c.may(by, "operate"))
            return "not_allowed";
        if (what === "pass" && !(o.to && c.may(o.to, "operate")))
            return "no_person";
        const why = alertMay(what, st, by, { ...o, manages: c.may(by, "manage") });
        if (why)
            return why;
        if (what === "done") {
            if (!o.outcome)
                return "outcome_missing";
            this.a.see(id, by);
            const r = this.a.close(id, o.outcome, o.text ?? "", by);
            return r.ok ? "" : r.why ?? "unknown";
        }
        if (what === "going" || what === "accept") {
            const r = this.a.send(id, by, by);
            if (!r.ok)
                return r.why ?? "unknown";
        }
        else if (what === "seen")
            this.a.see(id, by);
        this.steps.set(id, [...(this.steps.get(id) ?? []), { t: c.now(), by, what, ...(o.to ? { to: o.to } : {}), ...(o.text ? { text: o.text.trim() } : {}) }]);
        return "";
    }
    /** What needs somebody. `here`: a screen on the site itself, where a silent alarm never shows. */
    open(site, here = false) { return this.a.list(site, here); }
}
