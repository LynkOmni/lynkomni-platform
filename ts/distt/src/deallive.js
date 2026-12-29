/** LynkCRM's working deals (enterprise step 3c; catalog/requirements.v1.json OPP-001, OPP-002, OPP-004; task CRM-03). Several
 *  pipelines share the register's five stages and differ in their names, win chances, exit questions and playbooks. A deal moves to
 *  a later stage only when every exit question of the stages it leaves is answered (the stage gate), and the playbook shows the next
 *  steps (guided selling). Only the deal's team, a manager of the owner's team and the business owner see or change a deal. The
 *  buying committee names each person's role, influence and stance and who they report to, never in a circle; the mutual action
 *  plan has dated steps for both sides; documents are LynkFiles references. A close date moved later is a slip, kept with its days
 *  and reason. A won or lost deal names its reason (and the competitor when it was lost to one) and keeps a review; competitors keep
 *  their record of wins and losses. The plan is shown in LynkProj only as frozen copies (plans()). Deals have no public id; people
 *  see each deal's sequential number and name. Amounts are whole minor units. */
import { crmPublicId } from "./crmlive.js";
import { forecast, normalise } from "./crm.js";
import { CRM } from "./crm.generated.js";
const DL = CRM;
export const STAGES = DL.pipelines.stages;
export const OPEN_STAGES = STAGES.filter((s) => s !== "won" && s !== "lost");
export const DEAL_RULES = DL.deals;
export const WIN_REASONS = DL.pipelines.reasons["won"] ?? [];
export const LOSS_REASONS = DL.pipelines.reasons["lost"] ?? [];
const dlDayOk = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;
const dlDaysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const idx = (s) => STAGES.indexOf(s);
export class LiveDeals {
    crm;
    people;
    deals = [];
    pipelines = [];
    /** The deal room's tasks (ts/src/dealroomlive.ts, handed in), shown in LynkProj beside the plan's own steps. */
    roomTasks = () => [];
    constructor(crm, people) {
        this.crm = crm;
        this.people = people;
    }
    today = () => this.crm.today();
    deal = (n) => this.deals.find((d) => d.n === n);
    /** A deal opened by its address (its LODEAL- public id). */
    byId = (id) => this.deals.find((d) => d.id === id);
    ids = new Set();
    person = (id) => this.people.find((p) => p.id === id);
    step(d, who, kind, extra = {}) { d.history.push({ at: this.today(), who, kind, ...extra }); this.crm.record(who, `deal_${kind}`, d.account, { ...extra }); }
    // ---- pipelines ---------------------------------------------------------------------------------------------------------------
    /** A pipeline uses the register's stages; chances are whole basis points from 0 to 10000; only an owner or manager saves one. */
    savePipeline(p, who) {
        const r = this.person(who)?.role;
        if (r !== "owner" && r !== "manager")
            return { ok: false, why: "dl_why_access" };
        if (!p.name.trim())
            return { ok: false, why: "dl_why_name" };
        for (const [s, v] of Object.entries(p.chances))
            if (!STAGES.includes(s) || !Number.isInteger(v) || v < 0 || v > 10000)
                return { ok: false, why: "dl_why_chance" };
        if ([...Object.keys(p.exit), ...Object.keys(p.playbook)].some((s) => !OPEN_STAGES.includes(s)))
            return { ok: false, why: "dl_why_stage" };
        const copy = { id: p.id, name: p.name.trim(), chances: { ...p.chances }, exit: Object.fromEntries(Object.entries(p.exit).map(([k, v]) => [k, v.map((q) => q.trim()).filter(Boolean)])),
            playbook: Object.fromEntries(Object.entries(p.playbook).map(([k, v]) => [k, v.map((q) => q.trim()).filter(Boolean)])) };
        const at = this.pipelines.findIndex((x) => x.id === p.id);
        if (at >= 0)
            this.pipelines[at] = copy;
        else
            this.pipelines.push(copy);
        return { ok: true, id: p.id };
    }
    pipeline = (id) => this.pipelines.find((p) => p.id === id);
    // ---- access ------------------------------------------------------------------------------------------------------------------
    /** The deal's team, a manager of the owner's team and the business owner. */
    maySee(who, d) {
        const p = this.person(who);
        if (!p)
            return false;
        if (p.role === "owner" || d.team.some((m) => m.who === who))
            return true;
        return p.role === "manager" && this.person(d.owner)?.team === p.team;
    }
    visible = (who) => this.deals.filter((d) => this.maySee(who, d));
    mine(n, who) {
        const d = this.deal(n);
        if (!d)
            return "crl_why_missing";
        return this.maySee(who, d) ? d : "dl_why_access";
    }
    // ---- a deal ------------------------------------------------------------------------------------------------------------------
    open(o, who) {
        if (!o.name.trim())
            return { ok: false, why: "dl_why_name" };
        if (!this.crm.account(o.account))
            return { ok: false, why: "crl_why_account" };
        if (!this.pipeline(o.pipeline))
            return { ok: false, why: "dl_why_pipeline" };
        if (!Number.isInteger(o.amount) || o.amount < 0)
            return { ok: false, why: "dl_why_amount" };
        if (!/^[A-Z]{3}$/.test(o.currency))
            return { ok: false, why: "dl_why_currency" };
        if (!dlDayOk(o.close))
            return { ok: false, why: "dl_why_date" };
        const owner = o.owner ?? who;
        if (!this.person(owner))
            return { ok: false, why: "dl_why_person" };
        const d = { id: crmPublicId("DEAL", this.ids), n: this.deals.length + 1, name: o.name.trim(), account: o.account, pipeline: o.pipeline, stage: "new", amount: o.amount, currency: o.currency, close: o.close, owner,
            team: [{ who: owner, role: "owner" }], committee: [], plan: [], docs: [], answers: {}, competitors: [], slips: [], reviews: [], history: [], source: o.source ?? "" };
        this.deals.push(d);
        this.step(d, who, "opened", { to: "new" });
        return { ok: true, id: String(d.n) };
    }
    /** A deal brought in from an earlier system at the stage it had there (enterprise step 11, MIG-002). */
    bringIn(o, who) {
        if (!["new", "qualified", "proposal", "won", "lost"].includes(o.stage))
            return { ok: false, why: "dl_why_pipeline" };
        const r = this.open({ ...o, source: "import" }, who);
        if (!r.ok)
            return r;
        const d = this.deals[this.deals.length - 1];
        if (o.stage !== "new") {
            d.stage = o.stage;
            this.step(d, who, "stage", { from: "new", to: o.stage });
        }
        return r;
    }
    /** Adds a person to the deal team with a role; only someone who sees the deal adds people. */
    addMember(n, member, role, who) {
        const d = this.mine(n, who);
        if (typeof d === "string")
            return { ok: false, why: d };
        if (!this.person(member))
            return { ok: false, why: "dl_why_person" };
        if (!DEAL_RULES.team_roles.includes(role) || role === "owner")
            return { ok: false, why: "dl_why_role" };
        if (!d.team.some((m) => m.who === member)) {
            d.team.push({ who: member, role });
            this.step(d, who, "team", { to: member });
        }
        return { ok: true, id: String(n) };
    }
    /** Takes a person off the deal team: the deal's owner, a manager or the business owner does it, never for the deal's owner. */
    removeMember(n, member, who) {
        const d = this.mine(n, who);
        if (typeof d === "string")
            return { ok: false, why: d };
        const r = this.person(who)?.role;
        if (who !== d.owner && r !== "owner" && r !== "manager")
            return { ok: false, why: "dl_why_access" };
        if (member === d.owner || !d.team.some((m) => m.who === member))
            return { ok: false, why: "dl_why_person" };
        d.team = d.team.filter((m) => m.who !== member);
        this.step(d, who, "team_out", { from: member });
        return { ok: true, id: String(n) };
    }
    // ---- the buying committee ----------------------------------------------------------------------------------------------------
    chainHits(d, from, target) {
        const seen = new Set();
        for (let at = from; at; at = d.committee.find((s) => s.contact === at)?.reports_to ?? null) {
            if (at === target)
                return true;
            if (seen.has(at))
                return true;
            seen.add(at);
        }
        return false;
    }
    /** One person of the buying committee (a LynkCRM contact); reports_to must be another member and never makes a circle. */
    setStakeholder(n, s, who) {
        const d = this.mine(n, who);
        if (typeof d === "string")
            return { ok: false, why: d };
        if (!this.crm.contact(s.contact))
            return { ok: false, why: "crl_why_missing" };
        if (!DEAL_RULES.stakeholder_roles.includes(s.role))
            return { ok: false, why: "dl_why_role" };
        if (!DEAL_RULES.sentiment.includes(s.stance))
            return { ok: false, why: "dl_why_stance" };
        if (![1, 2, 3].includes(s.influence))
            return { ok: false, why: "dl_why_influence" };
        if (s.reports_to) {
            if (s.reports_to === s.contact || !d.committee.some((x) => x.contact === s.reports_to))
                return { ok: false, why: "dl_why_reports" };
            if (this.chainHits(d, s.reports_to, s.contact))
                return { ok: false, why: "crl_why_circle" };
        }
        const at = d.committee.findIndex((x) => x.contact === s.contact), copy = { ...s, reports_to: s.reports_to || null };
        if (at >= 0)
            d.committee[at] = copy;
        else
            d.committee.push(copy);
        this.step(d, who, "committee", { to: s.contact });
        return { ok: true, id: String(n) };
    }
    /** The map: who reports to whom (top first), counts by stance and the key roles still missing. */
    committeeMap(n) {
        const d = this.deal(n);
        if (!d)
            return null;
        const tree = [];
        const walk = (id, depth) => { tree.push({ contact: id, depth }); for (const c of d.committee.filter((x) => x.reports_to === id))
            walk(c.contact, depth + 1); };
        for (const top of d.committee.filter((x) => !x.reports_to))
            walk(top.contact, 0);
        const stance = Object.fromEntries(DEAL_RULES.sentiment.map((s) => [s, d.committee.filter((x) => x.stance === s).length]));
        const missing = ["decision_maker", "economic_buyer", "champion"].filter((r) => !d.committee.some((x) => x.role === r));
        return { tree, stance, missing };
    }
    // ---- the mutual action plan and documents ------------------------------------------------------------------------------------
    addPlanStep(n, s, who) {
        const d = this.mine(n, who);
        if (typeof d === "string")
            return { ok: false, why: d };
        if (!DEAL_RULES.plan_sides.includes(s.side))
            return { ok: false, why: "dl_why_side" };
        if (!s.text.trim())
            return { ok: false, why: "dl_why_step" };
        if (!dlDayOk(s.due))
            return { ok: false, why: "dl_why_date" };
        d.plan.push({ n: d.plan.length + 1, side: s.side, text: s.text.trim(), due: s.due, owner: (s.owner ?? "").trim(), done: null });
        this.step(d, who, "plan", { to: s.text.trim() });
        return { ok: true, id: String(n) };
    }
    stepDone(n, step, who) {
        const d = this.mine(n, who);
        if (typeof d === "string")
            return { ok: false, why: d };
        const s = d.plan.find((x) => x.n === step);
        if (!s)
            return { ok: false, why: "dl_why_step" };
        if (!s.done) {
            s.done = this.today();
            this.step(d, who, "plan_done", { to: s.text });
        }
        return { ok: true, id: String(n) };
    }
    overdue = (d) => d.plan.filter((s) => !s.done && s.due < this.today());
    /** A LynkFiles document reference on the deal (the file stays in LynkFiles). */
    attach(n, doc, who) {
        const d = this.mine(n, who);
        if (typeof d === "string")
            return { ok: false, why: d };
        if (!doc.trim())
            return { ok: false, why: "dl_why_doc" };
        if (!d.docs.includes(doc.trim())) {
            d.docs.push(doc.trim());
            this.step(d, who, "document", { to: doc.trim() });
        }
        return { ok: true, id: String(n) };
    }
    // ---- stages, the gate and guided selling -------------------------------------------------------------------------------------
    answer(n, question, who) {
        const d = this.mine(n, who);
        if (typeof d === "string")
            return { ok: false, why: d };
        const p = this.pipeline(d.pipeline);
        if (!OPEN_STAGES.some((s) => (p.exit[s] ?? []).includes(question)))
            return { ok: false, why: "dl_why_question" };
        if (!d.answers[question]) {
            d.answers[question] = { by: who, at: this.today() };
            this.step(d, who, "answered", { to: question });
        }
        return { ok: true, id: String(n) };
    }
    /** Exit questions still open between the deal's stage and the target (every stage it would leave). */
    gate(d, to) {
        const p = this.pipeline(d.pipeline), from = idx(d.stage), end = to === "lost" ? from : Math.min(idx(to), idx("won"));
        const leaving = to === "lost" ? [] : OPEN_STAGES.filter((s) => idx(s) >= from && idx(s) < end);
        return leaving.flatMap((s) => (p.exit[s] ?? []).filter((q) => !d.answers[q]));
    }
    /** Moves a deal; later stages pass the gate; won and lost name a register reason and keep a review (and the competitor if lost to one). */
    move(n, to, who, close) {
        const d = this.mine(n, who);
        if (typeof d === "string")
            return { ok: false, why: d };
        if (!(DL.pipelines.moves[d.stage] ?? []).includes(to))
            return { ok: false, why: "dl_why_move" };
        const missing = this.gate(d, to);
        if (missing.length)
            return { ok: false, why: "dl_why_gate", missing };
        if (to === "won" || to === "lost") {
            const reasons = to === "won" ? WIN_REASONS : LOSS_REASONS;
            if (!close || !reasons.includes(close.reason))
                return { ok: false, why: "dl_why_reason" };
            const competitor = (close.competitor ?? "").trim();
            if (to === "lost" && close.reason === "competitor" && !competitor)
                return { ok: false, why: "dl_why_competitor" };
            if (competitor && !d.competitors.some((c) => normalise(c) === normalise(competitor)))
                d.competitors.push(competitor);
            d.reviews.push({ outcome: to, reason: close.reason, competitor, note: (close.note ?? "").trim(), by: who, at: this.today() });
        }
        const from = d.stage;
        d.stage = to;
        this.step(d, who, "stage", { from, to });
        return { ok: true, id: String(n) };
    }
    /** Guided selling: the playbook's steps for this stage and the exit questions still open. */
    guide(d) {
        const p = this.pipeline(d.pipeline);
        return { steps: p.playbook[d.stage] ?? [], open: (p.exit[d.stage] ?? []).filter((q) => !d.answers[q]) };
    }
    // ---- close dates, competitors and the forecast ---------------------------------------------------------------------------------
    /** A later close date is a slip and needs a reason from the register; an earlier one is just a change. */
    setClose(n, date, who, reason = "") {
        const d = this.mine(n, who);
        if (typeof d === "string")
            return { ok: false, why: d };
        if (!dlDayOk(date))
            return { ok: false, why: "dl_why_date" };
        if (date > d.close) {
            if (!DEAL_RULES.slip_reasons.includes(reason))
                return { ok: false, why: "dl_why_slip" };
            d.slips.push({ from: d.close, to: date, days: dlDaysBetween(d.close, date), reason, by: who, at: this.today() });
        }
        const from = d.close;
        d.close = date;
        this.step(d, who, date > from ? "slipped" : "close", { from, to: date });
        return { ok: true, id: String(n) };
    }
    addCompetitor(n, name, who) {
        const d = this.mine(n, who);
        if (typeof d === "string")
            return { ok: false, why: d };
        if (!name.trim())
            return { ok: false, why: "dl_why_name" };
        if (!d.competitors.some((c) => normalise(c) === normalise(name))) {
            d.competitors.push(name.trim());
            this.step(d, who, "competitor", { to: name.trim() });
        }
        return { ok: true, id: String(n) };
    }
    /** Each competitor met: open deals against them, deals won against them and deals lost to them. */
    competitors(who) {
        const by = new Map();
        for (const d of this.visible(who))
            for (const c of d.competitors) {
                const k = normalise(c), row = by.get(k) ?? { name: c, open: 0, won: 0, lost: 0 };
                const lostTo = d.stage === "lost" && d.reviews.some((r) => r.outcome === "lost" && normalise(r.competitor) === k);
                if (d.stage === "won")
                    row.won++;
                else if (lostTo)
                    row.lost++;
                else if (d.stage !== "lost")
                    row.open++;
                by.set(k, row);
            }
        return [...by.values()].sort((a, b) => a.name.localeCompare(b.name));
    }
    /** The weighted forecast of the open deals a person sees, by each deal's pipeline chances; an estimate. */
    forecast(who) {
        const rows = this.visible(who).flatMap((d) => forecast(DL, [{ id: String(d.n), amount: d.amount, stage: d.stage }], this.pipeline(d.pipeline)?.chances ?? {}).deals);
        return { total: rows.reduce((s, r) => s + r.weighted, 0), deals: rows };
    }
    // ---- the LynkProj door -------------------------------------------------------------------------------------------------------
    /** Mutual action plans as frozen copies for LynkProj (it shows them and never changes them). */
    plans(who) {
        return Object.freeze(this.visible(who).filter((d) => (d.plan.length || this.roomTasks(d).length) && d.stage !== "lost").map((d) => Object.freeze({ deal: d.name, account: this.crm.account(d.account)?.name ?? "", close: d.close,
            steps: Object.freeze([...d.plan, ...this.roomTasks(d)].map((s) => Object.freeze({ ...s }))) })));
    }
}
