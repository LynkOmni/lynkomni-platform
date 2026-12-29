/** LynkCheck's inspections on a device (CHECK UPDATE, blueprint 117.8; catalog/checks.v1.json inspections; services/check_papers.py is the
 *  cloud side): someone who does not run the item answers every line, adds a picture where one is asked for and signs. One line that is not
 *  right means not passed until it is looked at again. It works with no internet; what was done there waits to be sent. */
import { CHECKS_REG } from "./checks.generated.js";
const KI = CHECKS_REG.inspections;
export const KI_KINDS = KI.kinds;
export const KI_SOON = Math.max(...KI.remind_days);
export class LiveInspections {
    seats;
    today;
    online;
    items = [];
    n = 0;
    constructor(seats, today, online = () => true) {
        this.seats = seats;
        this.today = today;
        this.online = online;
    }
    role(who) { const s = this.seats.find((x) => x.id === who); if (!s)
        throw new Error("unknown person"); return s.role; }
    get(id) { const x = this.items.find((i) => i.id === id); if (!x)
        throw new Error("unknown item"); return x; }
    add(who, name, kind, lines, picture, every, runs) {
        if (!["owner", "manager"].includes(this.role(who)))
            return { ok: false, why: "ki_err_role" };
        const clean = lines.map((l) => l.trim()).filter(Boolean);
        if (!name.trim() || !clean.length || !Number.isInteger(every) || every < 1 || !KI_KINDS.includes(kind))
            return { ok: false, why: "ki_err_item" };
        const id = `i${++this.n}`;
        this.items.push({ id, name: name.trim(), kind, lines: clean.map((text, i) => ({ id: `l${i + 1}`, text, picture: picture && i === 0 })), every, runs, due: this.today() + 1, last: null, history: [] });
        return { ok: true, id, word: "ki_added" };
    }
    state(x, day = this.today()) { return x.last && !x.last.passed ? "not_passed" : day >= x.due && x.last?.day !== day ? "overdue" : x.last ? "passed" : "waiting"; }
    inspect(who, id, answers, pictures, signed) {
        const x = this.get(id);
        if (x.runs === who)
            return { ok: false, why: "ki_err_own" };
        if (!signed || x.lines.some((l) => answers[l.id] === undefined || (l.picture && !pictures.has(l.id))))
            return { ok: false, why: "ki_err_lines" };
        const wrong = x.lines.filter((l) => !answers[l.id]).map((l) => l.id);
        x.last = { day: this.today(), by: who, passed: !wrong.length, wrong, sent: this.online() };
        x.history.push(x.last);
        if (x.last.passed)
            x.due = x.last.day + x.every;
        return { ok: true, id, word: x.last.passed ? "ki_done" : "ki_done_bad" };
    }
    /** What waited on this device goes to the cloud once it is online; asked twice, nothing goes twice. */
    send() { let n = 0; if (this.online())
        for (const x of this.items)
            for (const d of x.history)
                if (!d.sent) {
                    d.sent = true;
                    n++;
                } return n; }
    /** What needs someone first: not passed and overdue, then the nearest day. */
    list() { const rank = { not_passed: 0, overdue: 0, waiting: 1, passed: 1 }; return [...this.items].sort((a, b) => rank[this.state(a)] - rank[this.state(b)] || a.due - b.due || a.name.localeCompare(b.name)); }
}
