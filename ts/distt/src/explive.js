/** LynkAcc's expense engine (enterprise step 5c, Johnny's ERP-12; rules in catalog/expenses.v1.json, read through
 *  ts/src/expenses.generated.ts). Claims with receipts, company card lines, mileage and per diem; the organisation's own policy
 *  (never a statutory rate); a manager step and, where the rules say so, a finance step, never by the claimant or the person who
 *  prepared the claim; duplicate receipts refused or held; every line split exactly across projects and customers; one journal
 *  per claim to LynkAcc (key exp:<claim>), approved there by a second person; repayment only through the payment partner or with
 *  the next wages. LynkHR is the claimant's door (people come through ExpPeople), LynkProj and LynkCRM see allocated cost as
 *  frozen copies, LynkInv receives recharges as frozen copies. Money whole minor units, distance whole metres, splits basis points. */
import { EXPENSES } from "./expenses.generated.js";
import { dayNumber, fromDayNumber, mulDiv } from "./books.js";
const EXR = EXPENSES;
export class SandboxPayoutRail {
    n = 0;
    sent = [];
    submit(ref, items) { this.n++; const r = `PO-${ref}-${this.n}`; this.sent.push({ ref: r, items: items.map((i) => ({ ...i })) }); return { ok: true, ref: r }; }
}
/** LynkHR's people as the expense engine's door: the manager on the day, everyone above, the cost centre of the unit. */
export function peopleFromWorkforce(w, onPayroll) {
    const cc = (unit) => { let u = w.unit(unit); while (u && !u.costCentre)
        u = u.parent ? w.unit(u.parent) : undefined; return u?.costCentre ?? ""; };
    return {
        exists: (p) => !!w.person(p), name: (p) => w.person(p)?.name ?? p,
        manager: (p, day) => w.placed(p, day)?.manager ?? null,
        above: (a, p, day) => w.above(a, p, day),
        costCentre: (p, day) => { const x = w.placed(p, day); return x ? cc(x.unit) : ""; },
        onPayroll: (p) => onPayroll.includes(w.person(p)?.kind ?? ""),
    };
}
/** A plain list of people, for an organisation without LynkHR. */
export class ExpList {
    list = [];
    exists(p) { return this.list.some((x) => x.id === p); }
    name(p) { return this.list.find((x) => x.id === p)?.name ?? p; }
    manager(p) { return this.list.find((x) => x.id === p)?.manager ?? null; }
    above(a, p) { let m = this.manager(p); for (let i = 0; m && i < 50; i++) {
        if (m === a)
            return true;
        m = this.manager(m);
    } return false; }
    costCentre(p) { return this.list.find((x) => x.id === p)?.cc ?? ""; }
    onPayroll(p) { return !!this.list.find((x) => x.id === p)?.payroll; }
}
/** Splits an amount by basis points: each part rounded half away from zero, the last part takes what is left. */
export function expSplit(total, bps) {
    const out = [];
    let used = 0;
    bps.forEach((bp, i) => { const n = i === bps.length - 1 ? total - used : mulDiv(total, bp, 10000); out.push(n); used += n; });
    return out;
}
const expDayOk = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && fromDayNumber(dayNumber(d)) === d;
const expNorm = (s) => s.toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
export class LiveExpenses {
    people;
    today;
    users = [];
    policies = [];
    claims = [];
    cardLines = [];
    cards = [];
    projects = [];
    customers = [];
    rail = new SandboxPayoutRail();
    runs = [];
    seq = {};
    constructor(people, today) {
        this.people = people;
        this.today = today;
    }
    next(p) { this.seq[p] = (this.seq[p] ?? 0) + 1; return `${p}-${String(1000 + this.seq[p]).slice(-4)}`; }
    role(u) { return this.users.find((x) => x.id === u)?.role ?? "staff"; }
    finance(u) { return EXR.approvals.finance_roles.includes(this.role(u)); }
    claim(id) { return this.claims.find((c) => c.id === id); }
    // ---- policy, projects, customers and cards -----------------------------------------------------------------------------------
    setPolicy(p, by) {
        if (!this.finance(by))
            return { ok: false, why: "wf_why_role" };
        const money = [p.receiptOver, p.financeOver, ...Object.values(p.limits), ...Object.values(p.mileage), ...Object.values(p.perDiem)];
        if (!expDayOk(p.from) || !/^[A-Z]{3}$/.test(p.currency))
            return { ok: false, why: "wf_why_day" };
        if (money.some((n) => !Number.isSafeInteger(n) || n < 0) || ![p.travelDayBp, ...Object.values(p.mealBp)].every((b) => Number.isInteger(b) && b >= 0 && b <= 10000) || !Number.isInteger(p.lateDays) || p.lateDays < 1)
            return { ok: false, why: "wf_why_number" };
        if (Object.keys(p.mileage).some((v) => !EXR.vehicles.includes(v)) || Object.keys(p.limits).some((c) => !(c in EXR.categories)))
            return { ok: false, why: "wf_why_kind" };
        const id = this.next("POL");
        this.policies = this.policies.filter((x) => x.from !== p.from);
        this.policies.push({ ...p, id, by });
        this.policies.sort((a, b) => (a.from < b.from ? -1 : 1));
        return { ok: true, id };
    }
    policyOn(day) { let out; for (const p of this.policies)
        if (p.from <= day)
            out = p; return out; }
    addProject(code, name, by) { if (!this.finance(by) && this.role(by) !== "manager")
        return { ok: false, why: "wf_why_role" }; if (!code.trim() || this.projects.some((p) => p.code === code))
        return { ok: false, why: "wf_why_twice" }; this.projects.push({ code, name }); return { ok: true }; }
    addCustomer(code, name, by) { if (!this.finance(by) && this.role(by) !== "manager")
        return { ok: false, why: "wf_why_role" }; if (!code.trim() || this.customers.some((p) => p.code === code))
        return { ok: false, why: "wf_why_twice" }; this.customers.push({ code, name }); return { ok: true }; }
    addCard(holder, label, by) {
        if (!this.finance(by))
            return { ok: false, why: "wf_why_role" };
        if (!this.people.exists(holder))
            return { ok: false, why: "wf_why_person" };
        const id = this.next("CARD");
        this.cards.push({ id, holder, label: label.trim() || id });
        return { ok: true, id };
    }
    /** Card lines from the issuer (cloud) or a card statement file; each source line joins once. */
    cardIn(lines, source) {
        let added = 0, twice = 0, bad = 0;
        for (const l of lines) {
            const card = this.cards.find((c) => c.id === l.card);
            if (!card || !expDayOk(l.day) || !Number.isSafeInteger(l.amount) || l.amount <= 0 || !l.srcId.trim()) {
                bad++;
                continue;
            }
            if (this.cardLines.some((x) => x.srcId === l.srcId && x.holder === card.holder)) {
                twice++;
                continue;
            }
            this.cardLines.push({ id: this.next("CL"), source, srcId: l.srcId, holder: card.holder, day: l.day, merchant: l.merchant.trim(), amount: l.amount, matched: "", personal: false, personalJournal: null, repaid: false });
            added++;
        }
        return { added, twice, bad };
    }
    /** Card lines a claim line could match: the holder's own, unmatched, same amount, within the match days. */
    cardCandidates(person, amount, day) {
        const d = dayNumber(day);
        return this.cardLines.filter((c) => c.holder === person && !c.matched && !c.personal && c.amount === amount && Math.abs(dayNumber(c.day) - d) <= EXR.cards.match_days);
    }
    /** The cardholder says a card line was personal; it is owed back (finance confirms and sends it to LynkAcc). */
    markPersonal(cardLine, by) {
        const c = this.cardLines.find((x) => x.id === cardLine);
        if (!c || c.matched || c.personal)
            return { ok: false, why: "wf_why_state" };
        if (by !== c.holder && !this.finance(by))
            return { ok: false, why: "wf_why_own_only" };
        c.personal = true;
        return { ok: true };
    }
    sendPersonal(cardLine, books, by) {
        const c = this.cardLines.find((x) => x.id === cardLine);
        if (!c || !c.personal || c.personalJournal)
            return { ok: false, why: "wf_why_state" };
        if (!this.finance(by) || by === c.holder)
            return { ok: false, why: "wf_why_role" };
        const ac = EXR.accounts, r = books.sendKeyed({ date: c.day, lines: [[ac.owed_by_staff, c.amount, 0], [ac.cards, 0, c.amount]], ref: c.id, by, key: `exp:personal:${c.id}`, src: "expenses" });
        if (!r.ok)
            return { ok: false, why: r.why ?? "wf_why_state" };
        c.personalJournal = r.id ?? null;
        return { ok: true, id: r.id ?? "" };
    }
    /** Card lines nobody has explained after the policy's late days (flagged to the cardholder and their manager). */
    unexplained(day = this.today()) {
        const late = this.policyOn(day)?.lateDays ?? 30;
        return this.cardLines.filter((c) => !c.matched && !c.personal && dayNumber(day) - dayNumber(c.day) > late);
    }
    // ---- claims --------------------------------------------------------------------------------------------------------------------
    newClaim(person, title, by) {
        if (!this.people.exists(person))
            return { ok: false, why: "wf_why_person" };
        if (!title.trim())
            return { ok: false, why: "wf_why_name" };
        const id = this.next("EXP");
        this.claims.push({ id, person, preparedBy: by, title: title.trim(), lines: [], state: "draft", steps: [], returned: "", journal: null, repay: null, paidRef: "" });
        return { ok: true, id };
    }
    mine(c, by) { return by === c.person || by === c.preparedBy; }
    /** Adds one line, worked out and checked by the policy in force on its day. */
    addLine(claimId, x, by) {
        const c = this.claim(claimId);
        if (!c || (c.state !== "draft" && c.state !== "returned"))
            return { ok: false, why: "wf_why_state" };
        if (!this.mine(c, by))
            return { ok: false, why: "wf_why_own_only" };
        if (!EXR.kinds.includes(x.kind) || !expDayOk(x.day))
            return { ok: false, why: x.kind && expDayOk(x.day) ? "wf_why_kind" : "wf_why_day" };
        const pol = this.policyOn(x.day);
        if (!pol)
            return { ok: false, why: "ex_why_policy" };
        const cat = (x.kind === "mileage" ? "mileage" : x.kind === "per_diem" ? "per_diem" : x.category);
        if (!cat || !EXR.kind_categories[x.kind].includes(cat))
            return { ok: false, why: "wf_why_kind" };
        let amount = 0, tax = 0, card = "", original = null, days = null, metres = 0, vehicle = "";
        const flags = [];
        if (x.kind === "mileage") {
            if (!Number.isSafeInteger(x.metres) || (x.metres ?? 0) <= 0)
                return { ok: false, why: "ex_why_distance" };
            const rate = x.vehicle ? pol.mileage[x.vehicle] : undefined;
            if (rate === undefined)
                return { ok: false, why: "ex_why_vehicle" };
            metres = x.metres;
            vehicle = x.vehicle;
            amount = mulDiv(metres, rate, 1000);
        }
        else if (x.kind === "per_diem") {
            const d = x.days, rate = x.dest ? pol.perDiem[x.dest] : undefined;
            if (rate === undefined)
                return { ok: false, why: "ex_why_destination" };
            if (!d || !expDayOk(d.from) || !expDayOk(d.to) || d.to < d.from || d.from !== x.day)
                return { ok: false, why: "wf_why_day" };
            const meals = d.meals ?? {};
            if (Object.entries(meals).some(([k, v]) => k < d.from || k > d.to || v.some((m) => !EXR.meals.includes(m))))
                return { ok: false, why: "ex_why_meals" };
            const a = dayNumber(d.from), b = dayNumber(d.to);
            for (let n = a; n <= b; n++) {
                const day = fromDayNumber(n), share = a === b || n === a || n === b ? pol.travelDayBp : 10000;
                const off = (meals[day] ?? []).reduce((s, m) => s + pol.mealBp[m], 0);
                amount += mulDiv(rate, Math.max(0, share - off), 10000);
            }
            days = { from: d.from, to: d.to, meals: Object.fromEntries(Object.entries(meals).map(([k, v]) => [k, [...v]])) };
        }
        else {
            if (!x.merchant?.trim())
                return { ok: false, why: "ex_why_merchant" };
            if (x.original) {
                const o = x.original, [num, den] = o.rate;
                if (!Number.isSafeInteger(o.amount) || o.amount <= 0 || !/^[A-Z]{3}$/.test(o.currency) || !Number.isSafeInteger(num) || !Number.isSafeInteger(den) || num <= 0 || den <= 0)
                    return { ok: false, why: "ex_why_rate" };
                amount = mulDiv(o.amount, num, den);
                original = { amount: o.amount, currency: o.currency, rate: [num, den] };
                if (x.tax)
                    return { ok: false, why: "ex_why_foreign_tax" };
            }
            else {
                if (!Number.isSafeInteger(x.amount) || (x.amount ?? 0) <= 0)
                    return { ok: false, why: "pay_why_amount" };
                amount = x.amount;
                tax = x.tax ?? 0;
                if (!Number.isSafeInteger(tax) || tax < 0 || tax >= amount)
                    return { ok: false, why: "ex_why_tax" };
            }
            if (x.kind === "card") {
                const cl = this.cardLines.find((l) => l.id === x.card);
                if (!cl || cl.holder !== c.person || cl.matched || cl.personal)
                    return { ok: false, why: "ex_why_card" };
                if (cl.amount !== amount || Math.abs(dayNumber(cl.day) - dayNumber(x.day)) > EXR.cards.match_days)
                    return { ok: false, why: "ex_why_card_match" };
                card = cl.id;
            }
            if (amount > pol.receiptOver && !x.file && !x.receiptNo) {
                if (!x.lostReceipt?.trim())
                    return { ok: false, why: "ex_why_receipt" };
                flags.push("lost_receipt");
            }
            if (tax && !x.file && !x.receiptNo)
                return { ok: false, why: "ex_why_tax_receipt" };
        }
        const lim = pol.limits[cat];
        if (lim !== undefined && amount > lim)
            flags.push("over_limit");
        if (dayNumber(this.today()) - dayNumber(x.day) > pol.lateDays)
            flags.push("late");
        // the split: basis points of 10,000 to projects and customers; recharge only to a customer
        const split = x.split?.length ? x.split : [{ bp: 10000 }];
        if (split.some((s) => !Number.isInteger(s.bp) || s.bp <= 0) || split.reduce((a, s) => a + s.bp, 0) !== EXR.allocation.whole_bp)
            return { ok: false, why: "ex_why_split" };
        if (split.some((s) => (s.project && !this.projects.some((p) => p.code === s.project)) || (s.customer && !this.customers.some((p) => p.code === s.customer)) || (s.recharge && !s.customer)))
            return { ok: false, why: "ex_why_split_to" };
        // duplicates: the same file or receipt number anywhere is refused; the same merchant, amount and currency near the day is held
        const merchant = (x.merchant ?? "").trim(), all = this.claims.flatMap((k) => k.lines.map((l) => ({ k, l })));
        if ((x.file && all.some(({ l }) => l.file === x.file)) || (x.receiptNo?.trim() && all.some(({ l }) => l.receiptNo && l.receiptNo === x.receiptNo.trim() && expNorm(l.merchant) === expNorm(merchant))))
            return { ok: false, why: "ex_why_duplicate" };
        const cur = original?.currency ?? pol.currency, amt = original?.amount ?? amount;
        const near = merchant ? all.find(({ l }) => l.merchant && expNorm(l.merchant) === expNorm(merchant) && (l.original?.amount ?? l.amount) === amt && (l.original?.currency ?? (this.policyOn(l.day)?.currency ?? "")) === cur && Math.abs(dayNumber(l.day) - dayNumber(x.day)) <= EXR.duplicates.near_days) : undefined;
        const amounts = expSplit(amount, split.map((s) => s.bp)), taxes = expSplit(tax, split.map((s) => s.bp));
        const id = this.next("EL");
        c.lines.push({
            id, kind: x.kind, category: cat, day: x.day, amount, tax, merchant, receiptNo: x.receiptNo?.trim() ?? "", file: x.file ?? "", lostReceipt: x.lostReceipt?.trim() ?? "", original, card,
            metres, vehicle, dest: x.dest ?? "", days,
            parts: split.map((s, i) => ({ project: s.project ?? "", customer: s.customer ?? "", bp: s.bp, recharge: !!s.recharge, amount: amounts[i], tax: taxes[i], billed: "" })),
            flags, held: !!near, dupOf: near ? near.l.id : "", release: null, note: x.note?.trim() ?? "",
        });
        if (card)
            this.cardLines.find((l) => l.id === card).matched = id;
        return { ok: true, id, value: amount, ...(near ? { held: true } : {}) };
    }
    removeLine(claimId, lineId, by) {
        const c = this.claim(claimId);
        if (!c || (c.state !== "draft" && c.state !== "returned"))
            return { ok: false, why: "wf_why_state" };
        if (!this.mine(c, by))
            return { ok: false, why: "wf_why_own_only" };
        const l = c.lines.find((x) => x.id === lineId);
        if (!l)
            return { ok: false, why: "wf_why_state" };
        if (l.card) {
            const cl = this.cardLines.find((x) => x.id === l.card);
            if (cl)
                cl.matched = "";
        }
        c.lines = c.lines.filter((x) => x.id !== lineId);
        return { ok: true };
    }
    total(c) { return c.lines.reduce((a, l) => a + l.amount, 0); }
    /** What LynkAcc will owe the claimant: every line not paid with a company card. */
    owed(c) { return c.lines.filter((l) => !l.card).reduce((a, l) => a + l.amount, 0); }
    /** Why the claim needs finance (empty when the manager's step is enough). */
    financeWhy(c) {
        const out = new Set(c.lines.flatMap((l) => l.flags));
        const pol = this.policyOn(c.lines.reduce((a, l) => (l.day > a ? l.day : a), ""));
        if (pol && this.total(c) > pol.financeOver)
            out.add("over_amount");
        return EXR.approvals.finance_when.filter((f) => out.has(f));
    }
    submit(claimId, by) {
        const c = this.claim(claimId);
        if (!c || (c.state !== "draft" && c.state !== "returned"))
            return { ok: false, why: "wf_why_state" };
        if (!this.mine(c, by))
            return { ok: false, why: "wf_why_own_only" };
        if (!c.lines.length)
            return { ok: false, why: "ex_why_empty" };
        c.state = "submitted";
        c.steps = [];
        c.returned = "";
        return { ok: true };
    }
    lastDay(c) { return c.lines.reduce((a, l) => (l.day > a ? l.day : a), c.lines[0]?.day ?? this.today()); }
    /** The step this person may take now, or why not. */
    mayApprove(claimId, by) {
        const c = this.claim(claimId);
        if (!c || c.state !== "submitted")
            return { why: "wf_why_state" };
        if (this.mine(c, by))
            return { why: "wf_why_own" };
        const day = this.lastDay(c);
        if (!c.steps.length) {
            const m = this.people.manager(c.person, day);
            if (m ? by === m || this.people.above(by, c.person, day) : this.finance(by))
                return { step: "manager" };
            return { why: "wf_why_approver" };
        }
        if (!this.financeWhy(c).length)
            return { why: "wf_why_state" };
        if (c.steps.some((s) => s.by === by))
            return { why: "ex_why_same_person" };
        if (!this.finance(by))
            return { why: "wf_why_role" };
        if (c.lines.some((l) => l.held))
            return { why: "ex_why_held" };
        return { step: "finance" };
    }
    approve(claimId, by) {
        const may = this.mayApprove(claimId, by);
        if (!may.step)
            return { ok: false, why: may.why ?? "wf_why_state" };
        const c = this.claim(claimId);
        if (may.step === "manager" && !this.financeWhy(c).length && c.lines.some((l) => l.held))
            return { ok: false, why: "ex_why_held" };
        c.steps.push({ step: may.step, by, at: this.today() });
        if (may.step === "finance" || !this.financeWhy(c).length)
            c.state = "approved";
        return { ok: true, value: c.state === "approved" ? 1 : 0 };
    }
    returnClaim(claimId, reason, by) {
        const c = this.claim(claimId);
        if (!c || c.state !== "submitted")
            return { ok: false, why: "wf_why_state" };
        if (this.mine(c, by))
            return { ok: false, why: "wf_why_own" };
        if (!reason.trim())
            return { ok: false, why: "wf_why_reason" };
        if (!this.finance(by) && !(this.people.manager(c.person, this.lastDay(c)) === by || this.people.above(by, c.person, this.lastDay(c))))
            return { ok: false, why: "wf_why_approver" };
        c.state = "returned";
        c.returned = reason.trim();
        c.steps = [];
        return { ok: true };
    }
    /** Finance releases a line held as a possible duplicate, with a reason; it is never called fraud. */
    release(claimId, lineId, reason, by) {
        const c = this.claim(claimId), l = c?.lines.find((x) => x.id === lineId);
        if (!c || !l || !l.held)
            return { ok: false, why: "wf_why_state" };
        if (!this.finance(by) || this.mine(c, by))
            return { ok: false, why: "wf_why_role" };
        if (!reason.trim())
            return { ok: false, why: "wf_why_reason" };
        l.held = false;
        l.release = { by, reason: reason.trim() };
        return { ok: true };
    }
    // ---- posting to LynkAcc ----------------------------------------------------------------------------------------------------------
    /** The claim's journal: cost by category, cost centre, project and customer; tax to reclaim; then owed to the claimant or the card. */
    journalLines(c) {
        const ac = EXR.accounts, cost = new Map(), cc = this.people.costCentre(c.person, this.lastDay(c));
        let tax = 0, owed = 0, card = 0;
        for (const l of c.lines) {
            const account = EXR.categories[l.category];
            for (const p of l.parts) {
                const k = `${account}|${cc}|${p.project}|${p.customer}`;
                cost.set(k, (cost.get(k) ?? 0) + p.amount - p.tax);
            }
            tax += l.tax;
            if (l.card)
                card += l.amount;
            else
                owed += l.amount;
        }
        const lines = [], dims = [];
        for (const [k, n] of [...cost.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
            if (!n)
                continue;
            const [account, c2, project, customer] = k.split("|");
            lines.push([account, n, 0]);
            dims.push({ ...(c2 ? { cost_centre: c2 } : {}), ...(project ? { project } : {}), ...(customer ? { customer } : {}) });
        }
        for (const [account, d, cr] of [[ac.tax_reclaim, tax, 0], [ac.owed_to_staff, 0, owed], [ac.cards, 0, card]])
            if (d || cr) {
                lines.push([account, d, cr]);
                dims.push({});
            }
        return { lines, dims };
    }
    /** Sends the approved claim to LynkAcc as one journal (key exp:<claim>), which a second person approves there. */
    post(claimId, books, by) {
        const c = this.claim(claimId);
        if (!c || c.state !== "approved")
            return { ok: false, why: "wf_why_state" };
        if (!this.finance(by))
            return { ok: false, why: "wf_why_role" };
        const { lines, dims } = this.journalLines(c);
        for (const d of dims)
            for (const [kind, code] of Object.entries(d))
                if (!books.gl.dims[kind]?.some((v) => v.code === code))
                    books.gl.addDimValue(kind, code, (kind === "project" ? this.projects : kind === "customer" ? this.customers : []).find((p) => p.code === code)?.name ?? code, by);
        const r = books.sendKeyed({ date: this.lastDay(c), lines, ref: c.id, by, key: `exp:${c.id}`, src: "expenses", dims });
        if (!r.ok)
            return { ok: false, why: r.why ?? "wf_why_state" };
        c.journal = r.id ?? null;
        c.state = "posted";
        return { ok: true, id: r.id ?? "" };
    }
    // ---- repayment -------------------------------------------------------------------------------------------------------------------
    /** Personal card spending still owed back by a person (sent to LynkAcc, not yet taken off a repayment or paid back). */
    owedBack(person) { return this.cardLines.filter((c) => c.holder === person && c.personal && c.personalJournal && !c.repaid).reduce((a, c) => a + c.amount, 0); }
    /** Pays posted claims through the payment partner, one file; for each person what is owed less what they owe back. */
    sendPayout(claimIds, books, by) {
        if (!this.finance(by))
            return { ok: false, why: "wf_why_role" };
        const list = claimIds.map((id) => this.claim(id));
        if (!list.length || list.some((c) => !c || c.state !== "posted" || c.repay))
            return { ok: false, why: "wf_why_state" };
        if (list.some((c) => !books.gl.posted(`exp:${c.id}`)))
            return { ok: false, why: "pay_why_not_in_books" };
        const byPerson = new Map();
        for (const c of list)
            byPerson.set(c.person, (byPerson.get(c.person) ?? 0) + this.owed(c));
        const items = [...byPerson.entries()].filter(([, n]) => n > 0).map(([person, owed]) => ({ person, owed, netted: Math.min(owed, this.owedBack(person)) }));
        const ref = this.next("PAY"), s = this.rail.submit(ref, items.map((i) => ({ person: i.person, amount: i.owed - i.netted })).filter((i) => i.amount > 0));
        if (!s.ok)
            return { ok: false, why: s.why ?? "pay_why_rail" };
        for (const c of list)
            c.repay = "payout";
        this.runs.push({ ref, claims: claimIds.slice(), items, partnerRef: s.ref ?? "", state: "sent" });
        return { ok: true, id: ref };
    }
    /** The partner confirmed the payout (cloud only): LynkAcc clears what was owed; netted card lines count as paid back. */
    payoutConfirmed(ref, books, date) {
        const run = this.runs.find((r) => r.ref === ref);
        if (!run || run.state !== "sent")
            return { ok: false, why: "wf_why_state" };
        for (const i of run.items) {
            const r = books.staffRepaid({ date, ref: `${run.partnerRef}:${i.person}`, owed: i.owed, netted: i.netted, by: "partner" });
            if (!r.ok)
                return { ok: false, why: r.why ?? "wf_why_state" };
            let left = i.netted;
            for (const c of this.cardLines.filter((x) => x.holder === i.person && x.personal && x.personalJournal && !x.repaid).sort((a, b) => (a.day < b.day ? -1 : 1))) {
                if (left < c.amount)
                    break;
                c.repaid = true;
                left -= c.amount;
            }
        }
        run.state = "confirmed";
        for (const id of run.claims) {
            const c = this.claim(id);
            if (c) {
                c.state = "paid";
                c.paidRef = run.partnerRef;
            }
        }
        return { ok: true };
    }
    /** Claims to repay with a month's wages: frozen copies for LynkHR's payroll (people on payroll only). */
    forWages(claimIds, books, by) {
        if (!this.finance(by))
            return { ok: false, why: "wf_why_role" };
        const list = claimIds.map((id) => this.claim(id));
        if (list.some((c) => !c || c.state !== "posted" || c.repay || !books.gl.posted(`exp:${c.id}`)))
            return { ok: false, why: "wf_why_state" };
        if (list.some((c) => !this.people.onPayroll(c.person)))
            return { ok: false, why: "ex_why_not_payroll" };
        for (const c of list)
            c.repay = "wages";
        return { ok: true, items: list.filter((c) => this.owed(c) > 0).map((c) => ({ person: c.person, amount: this.owed(c), ref: c.id })) };
    }
    /** LynkHR's payroll run that carried the claims was paid. */
    wagesPaid(claimIds, runRef) {
        for (const id of claimIds) {
            const c = this.claim(id);
            if (!c || c.repay !== "wages" || c.state !== "posted")
                return { ok: false, why: "wf_why_state" };
        }
        for (const id of claimIds) {
            const c = this.claim(id);
            c.state = "paid";
            c.paidRef = runRef;
        }
        return { ok: true };
    }
    // ---- frozen copies for the doors, and reports --------------------------------------------------------------------------------
    /** Cost on a project from claims sent to LynkAcc (LynkProj's door). */
    forProject(code) {
        return this.claims.filter((c) => c.state === "posted" || c.state === "paid").flatMap((c) => c.lines.flatMap((l) => l.parts.filter((p) => p.project === code).map((p) => ({ claim: c.id, day: l.day, category: l.category, amount: p.amount - p.tax }))));
    }
    /** Cost for a customer, with what may be recharged (LynkCRM's door). */
    forCustomer(code) {
        return this.claims.filter((c) => c.state === "posted" || c.state === "paid").flatMap((c) => c.lines.flatMap((l) => l.parts.filter((p) => p.customer === code).map((p) => ({ claim: c.id, line: l.id, day: l.day, category: l.category, amount: p.amount - p.tax, recharge: p.recharge, billed: p.billed }))));
    }
    /** Recharges not yet billed, as frozen copies for LynkInv; each part is billed once. */
    recharges(customer) {
        return this.forCustomer(customer).filter((x) => x.recharge && !x.billed).map((x) => ({ key: `${x.line}:${customer}`, claim: x.claim, day: x.day, category: x.category, amount: x.amount }));
    }
    recharged(keys, invoice) {
        const parts = keys.map((k) => { const [line, cust] = k.split(":"); const l = this.claims.flatMap((c) => c.lines).find((x) => x.id === line); return l?.parts.find((p) => p.customer === cust && p.recharge); });
        if (parts.some((p) => !p || p.billed))
            return { ok: false, why: "wf_why_twice" };
        for (const p of parts)
            p.billed = invoice;
        return { ok: true };
    }
    /** Posted spend by category, project, customer or cost centre. */
    spendBy(by) {
        const out = {};
        for (const c of this.claims.filter((x) => x.state === "posted" || x.state === "paid")) {
            const cc = this.people.costCentre(c.person, this.lastDay(c));
            for (const l of c.lines)
                for (const p of l.parts) {
                    const k = by === "category" ? l.category : by === "project" ? p.project : by === "customer" ? p.customer : cc;
                    out[k] = (out[k] ?? 0) + p.amount - p.tax;
                }
        }
        return out;
    }
    /** Lines held as possible duplicates, for finance. */
    heldLines() { return this.claims.flatMap((c) => c.lines.filter((l) => l.held).map((line) => ({ claim: c, line }))); }
    /** Claims waiting for this person's step. */
    waitingFor(by) { return this.claims.filter((c) => !!this.mayApprove(c.id, by).step); }
}
