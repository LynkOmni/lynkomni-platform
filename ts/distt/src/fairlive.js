/** People, planet and honest business: what LynkStock's suppliers answer, prove and put right (catalog/leaders.v1.json lynkstock,
 *  sustainability; rules in catalog/sourcing.v1.json fair). One set of questions for every supplier; a yes counts in full only with evidence a
 *  person at the business accepted; a no to a stop question holds the supplier until an owner decides with a plan. It holds the supplier
 *  through LiveSourcing's own door (hold), never writes another record, and gives nobody a certificate. */
import { SOURCING } from "./sourcing.generated.js";
import { srcAddMonths, srcDayOk } from "./sourcelive.js";
export const FAIR = SOURCING.fair;
const weight = (q) => FAIR.questions.find((x) => x.id === q).weight, stops = (q) => FAIR.questions.find((x) => x.id === q).stop;
export class LiveFair {
    src;
    asked = {};
    lines = {};
    sent = {};
    plans = [];
    ratings = [];
    decided = [];
    log = [];
    n = 0;
    constructor(src) {
        this.src = src;
        src.hold = (id) => this.stopped(id).length > 0;
    }
    day = () => this.src.today();
    role = (who) => (this.src.people.length ? this.src.people.find((p) => p.id === who)?.role ?? "" : "owner");
    boss = (who) => ["owner", "manager"].includes(this.role(who));
    note(by, reg, what, ref, ok) { this.log.push({ day: this.day(), by, reg, what, ref, ok }); return ok; }
    // ---- asking and answering
    /** Asks a supplier, or asks again. What it answered before stays until it sends new answers. */
    ask(reg, by) { const r = this.src.reg(reg); if (!r || r.state === "rejected")
        return { ok: false, why: "acl_why_state" }; if (!this.note(by, r.id, "ask", "", this.boss(by)))
        return { ok: false, why: "so_why_role" }; this.asked[r.id] = this.day(); return { ok: true }; }
    /** One answer, by the supplier's own person (the portal checks who) or typed for it by the business from paper. An answer that changed is unseen again. */
    answer(reg, q, x, by) {
        const r = this.src.reg(reg);
        if (!r || !this.asked[r.id])
            return { ok: false, why: "acl_why_state" };
        if (!FAIR.questions.some((k) => k.id === q) || !FAIR.answers.includes(x.answer))
            return { ok: false, why: "fr_why_question" };
        const why = (x.why ?? "").trim(), ref = (x.ref ?? "").trim();
        if (x.answer === "not_us" && !why)
            return { ok: false, why: "so_why_reason" };
        const was = this.lines[r.id]?.[q];
        if (was && was.answer === x.answer && was.why === why && was.ref === ref)
            return { ok: true };
        (this.lines[r.id] ??= {})[q] = { answer: x.answer, why, ref, by, at: this.day(), state: "unseen", seen: null, note: "" };
        delete this.sent[r.id];
        this.note(by, r.id, "answer", q, true);
        return { ok: true };
    }
    open = (reg) => FAIR.questions.map((q) => q.id).filter((q) => !this.lines[reg]?.[q]);
    /** Sends the answers: all of them, never a part. */
    send(reg, by) { const r = this.src.reg(reg); if (!r || !this.asked[r.id])
        return { ok: false, why: "acl_why_state" }; if (this.open(r.id).length)
        return { ok: false, why: "fr_why_open" }; this.sent[r.id] = this.day(); this.note(by, r.id, "send", "", true); return { ok: true }; }
    /** Somebody at the business looked at one answer and its evidence. Turning down needs a reason, which the supplier reads. */
    look(reg, q, yes, reason, by) {
        const r = this.src.reg(reg), l = r && this.lines[r.id]?.[q];
        if (!r || !l || !this.sent[r.id])
            return { ok: false, why: "acl_why_state" };
        if (!this.note(by, r.id, "look", q, this.boss(by) && l.by !== by))
            return { ok: false, why: l.by === by ? "so_why_own" : "so_why_role" };
        if (yes && l.answer === "yes" && !l.ref)
            return { ok: false, why: "sr_why_evidence" };
        if (!yes && !reason.trim())
            return { ok: false, why: "so_why_reason" };
        l.state = yes ? "accepted" : "turned_down";
        l.seen = by;
        l.note = yes ? "" : reason.trim();
        return { ok: true };
    }
    // ---- the figure and the stop
    until = (reg) => (this.sent[reg] ? srcAddMonths(this.sent[reg], FAIR.valid_months) : null);
    /** Basis points of what applies: accepted counts in full, unseen for claimed_bp, no and turned down for nothing. null before every answer was sent, or when nothing applies. */
    score(reg, part) {
        if (!this.sent[reg])
            return null;
        let have = 0, all = 0;
        for (const q of FAIR.questions) {
            if (part && q.part !== part)
                continue;
            const l = this.lines[reg][q.id];
            if (l.answer === "not_us" && l.state !== "turned_down")
                continue;
            all += q.weight;
            have += q.weight * (l.answer !== "yes" || l.state === "turned_down" ? 0 : l.state === "accepted" ? 10_000 : FAIR.claimed_bp);
        }
        return all ? Math.floor(have / all) : null;
    }
    state(reg) { const u = this.until(reg); if (!u)
        return this.asked[reg] ? "waiting" : "not_asked"; if (u < this.day())
        return "lapsed"; return FAIR.questions.some((q) => this.lines[reg][q.id].state === "unseen") ? "to_look" : "looked"; }
    /** The stop questions that hold this supplier now: answered no, and no owner decided about it since, or the plan the owner agreed to is late. */
    stopped(reg) {
        return FAIR.questions.filter((q) => stops(q.id) && this.lines[reg]?.[q.id]?.answer === "no").map((q) => q.id).filter((q) => { const d = this.decided.filter((x) => x.reg === reg && x.q === q && x.at >= this.lines[reg][q].at).at(-1), P = this.plans.filter((p) => p.reg === reg && p.q === q); return !d || !P.length || P.some((p) => !p.accepted && p.due < this.day()); });
    }
    /** Only the owner goes on with a supplier that a stop question holds: with a reason, and with a plan already agreed. */
    goOn(reg, q, reason, by) {
        const r = this.src.reg(reg);
        if (!r || !this.stopped(r.id).includes(q))
            return { ok: false, why: "acl_why_state" };
        if (!this.note(by, r.id, "go_on", q, this.role(by) === "owner"))
            return { ok: false, why: "sr_why_owner" };
        if (!reason.trim())
            return { ok: false, why: "so_why_reason" };
        const P = this.plans.filter((p) => p.reg === r.id && p.q === q && (p.accepted || p.due >= this.day()));
        if (!P.length)
            return { ok: false, why: "fr_held_how" };
        this.decided.push({ reg: r.id, q, by, reason: reason.trim(), at: this.day() });
        return { ok: true };
    }
    // ---- putting it right
    plan(reg, q, todo, due, by) {
        const r = this.src.reg(reg);
        if (!r || !this.lines[r.id]?.[q])
            return { ok: false, why: "acl_why_state" };
        if (!this.note(by, r.id, "plan", q, this.boss(by)))
            return { ok: false, why: "so_why_role" };
        if (!todo.trim())
            return { ok: false, why: "su_why_fill" };
        if (!srcDayOk(due) || due < this.day() || Date.parse(due) - Date.parse(this.day()) > FAIR.plan_days_max * 86_400_000)
            return { ok: false, why: "acl_why_date" };
        const id = `FP-${++this.n}`;
        this.plans.push({ id, reg: r.id, q, todo: todo.trim(), due, by, done: null, accepted: null });
        return { ok: true, id };
    }
    /** The supplier says it is done, with its evidence. */
    done(id, reg, ref, by) { const p = this.plans.find((x) => x.id === id && x.reg === reg); if (!p || p.accepted)
        return { ok: false, why: "acl_why_state" }; if (!ref.trim())
        return { ok: false, why: "sr_why_evidence" }; p.done = { ref: ref.trim(), at: this.day() }; this.note(by, reg, "done", id, true); return { ok: true }; }
    /** Somebody other than who set the plan looked at the evidence. The answer itself changes only when the supplier answers again. */
    settle(id, yes, by) { const p = this.plans.find((x) => x.id === id); if (!p?.done || p.accepted)
        return { ok: false, why: "acl_why_state" }; if (!this.note(by, p.reg, "settle", id, this.boss(by) && by !== p.by))
        return { ok: false, why: by === p.by ? "so_why_own" : "so_why_role" }; if (yes)
        p.accepted = { by, at: this.day() };
    else
        p.done = null; return { ok: true }; }
    late = (reg) => this.plans.filter((p) => !p.accepted && p.due < this.day() && (!reg || p.reg === reg));
    /** What a supplier sees: its own answers, plans and what holds it. Frozen copies. */
    forSupplier(reg) {
        return Object.freeze({ asked: this.asked[reg] ?? null, sent: this.sent[reg] ?? null, until: this.until(reg), open: this.open(reg).length, held: this.stopped(reg).length > 0,
            lines: Object.freeze(FAIR.questions.map((q) => { const l = this.lines[reg]?.[q.id]; return Object.freeze({ q: q.id, part: q.part, answer: l?.answer ?? null, why: l?.why ?? "", ref: l?.ref ?? "", state: l?.state ?? null, note: l?.note ?? "" }); })),
            plans: Object.freeze(this.plans.filter((p) => p.reg === reg).map((p) => Object.freeze({ id: p.id, q: p.q, todo: p.todo, due: p.due, state: p.accepted ? "accepted" : p.done ? "done" : p.due < this.day() ? "late" : "open" }))) });
    }
    // ---- a rating from outside
    rate(reg, x, by) {
        const r = this.src.reg(reg);
        if (!r)
            return { ok: false, why: "acl_why_state" };
        if (!this.boss(by))
            return { ok: false, why: "so_why_role" };
        if (!x.org.trim() || !x.words.trim())
            return { ok: false, why: "su_why_fill" };
        if (!x.ref.trim())
            return { ok: false, why: "sr_why_evidence" };
        if (!srcDayOk(x.until) || x.until < this.day())
            return { ok: false, why: "acl_why_date" };
        this.ratings = this.ratings.filter((k) => !(k.reg === r.id && k.org.toLowerCase() === x.org.trim().toLowerCase()));
        this.ratings.push({ reg: r.id, org: x.org.trim(), words: x.words.trim(), ref: x.ref.trim(), until: x.until });
        return { ok: true };
    }
    rating = (reg) => this.ratings.filter((k) => k.reg === reg && k.until >= this.day());
    /** The suppliers a person should look at, the most pressing first: held, a late plan, answers to look at, lapsed or soon to lapse, never asked. */
    todo() {
        const order = ["held", "late", "to_look", "lapsed", "soon", "not_asked"];
        return this.src.regs.filter((r) => r.state !== "rejected").flatMap((r) => { const s = this.state(r.id), u = this.until(r.id); const what = this.stopped(r.id).length ? "held" : this.late(r.id).length ? "late" : s === "to_look" || s === "lapsed" || s === "not_asked" ? s : u && Date.parse(u) - Date.parse(this.day()) <= FAIR.warn_days * 86_400_000 ? "soon" : null; return what ? [{ reg: r.id, what }] : []; }).sort((a, b) => order.indexOf(a.what) - order.indexOf(b.what) || (a.reg < b.reg ? -1 : 1));
    }
    /** Of all that was spent, how much went to suppliers whose answers were looked at. spend: by registration, in one currency. */
    covered(spend) { let looked = 0, all = 0; for (const [k, v] of Object.entries(spend)) {
        all += v;
        if (this.state(k) === "looked")
            looked += v;
    } return { bp: all ? Number((BigInt(looked) * 10000n) / BigInt(all)) : null, looked, all }; }
}
