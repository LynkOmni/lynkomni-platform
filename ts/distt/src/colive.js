/** LynkAcc's controlling (enterprise step 9, Johnny's ERP-09, requirements CO-001, CO-002, CO-003 and CO-005; rules in
 *  catalog/controlling.v1.json, read through ts/src/controlling.generated.ts). Cost, profit and responsibility centres in a hierarchy,
 *  internal orders settled to cost centres, statistical key figures, cycles that share costs out (assessment, distribution, sharing
 *  by a key figure or by posted amounts, absorption at a rate), budgets with versions, availability control with commitments,
 *  exceptions and moves, and profitability by any dimension with three margins that always agree to the ledger. It reads LynkAcc's
 *  posted journals and writes only through LiveBooks.sendKeyed, as journals a second person approves. Money is coWhole minor units,
 *  quantities coWhole thousandths, shares basis points. LynkHR's head count and LynkStock's commitments come in through doors. */
import { CONTROLLING } from "./controlling.generated.js";
import { dayNumber, fromDayNumber, mulDiv, statements, trialBalance } from "./books.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";
const CO = CONTROLLING;
const coDayOk = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && fromDayNumber(dayNumber(d)) === d;
const coMonthOk = (m) => /^\d{4}-(0[1-9]|1[0-2])$/.test(m);
const coWhole = (n) => typeof n === "number" && Number.isSafeInteger(n);
/** The last day of a month (2027-02 → 2027-02-28). */
export const coMonthEnd = (m) => { const [y, mo] = m.split("-").map(Number); return fromDayNumber(dayNumber(`${m}-01`) + new Date(Date.UTC(y, mo, 0)).getUTCDate() - 1); };
const coCodeOk = (c) => /^[A-Z0-9][A-Z0-9-]*$/.test(c) && c.length <= CO.centres.code_max;
/** Shares an amount by weights: each part rounded half away from zero, the last part takes what is left, so they add up exactly. */
export function coShare(total, weights) {
    const sum = weights.reduce((a, w) => a + w, 0);
    if (!weights.length || sum <= 0 || weights.some((w) => !coWhole(w) || w < 0))
        return null;
    const out = [];
    let used = 0;
    weights.forEach((w, i) => { const n = i === weights.length - 1 ? total - used : mulDiv(total, w, sum); out.push(n); used += n; });
    return out;
}
const coGroupOf = (account) => {
    for (const [g, accs] of Object.entries(CO.budgets.groups))
        if (accs.includes(account))
            return g;
    return null;
};
const coBlank = (value) => ({ value, revenue: 0, cost_of_sales: 0, margin_1: 0, direct_costs: 0, margin_2: 0, allocated: 0, margin_3: 0 });
export class LiveControlling {
    books;
    today;
    users = [];
    centres = [];
    orders = [];
    figures = [];
    values = [];
    cycles = [];
    sims = [];
    runs = [];
    budget = [];
    versionStates = [];
    moves = [];
    exceptions = [];
    log = [];
    planRuns = [];
    activities = [];
    estimates = [];
    /** LynkStock's open purchases by cost centre and account (the commitments door); none when LynkStock is not joined. */
    commitments = () => [];
    seq = {};
    constructor(books, today) {
        this.books = books;
        this.today = today;
    }
    next(p) { this.seq[p] = (this.seq[p] ?? 0) + 1; return `${p}-${String(1000 + this.seq[p]).slice(-4)}`; }
    role(u) { return this.users.find((x) => x.id === u)?.role ?? ""; }
    can(u, right) { const r = this.role(u); return !!r && CO.roles[r].includes(right); }
    note(kind, by, ref) { this.log.push({ at: this.today(), kind, by, ref }); }
    centre(code) { return this.centres.find((c) => c.code === code); }
    order(code) { return this.orders.find((o) => o.code === code); }
    cycle(id) { return this.cycles.find((c) => c.id === id); }
    // ---- centres (CO-001) -------------------------------------------------------------------------------------------------------
    depth(code) { let n = 0, c = code; while (c) {
        n++;
        c = this.centre(c)?.parent ?? null;
        if (n > 50)
            break;
    } return n; }
    addCentre(o, by) {
        if (!this.can(by, "setup"))
            return { ok: false, why: "co_why_role" };
        const code = o.code.trim().toUpperCase();
        if (!coCodeOk(code))
            return { ok: false, why: "co_why_code" };
        if (this.centre(code) || this.order(code))
            return { ok: false, why: "co_why_code_taken" };
        if (!o.name.trim())
            return { ok: false, why: "co_why_name" };
        if (!CO.centres.kinds.includes(o.kind))
            return { ok: false, why: "co_why_kind" };
        if (!coDayOk(o.from))
            return { ok: false, why: "acl_why_date" };
        if (!o.owner.trim())
            return { ok: false, why: "co_why_owner" };
        const parent = o.parent ?? null;
        if (parent) {
            const p = this.centre(parent);
            if (!p || p.closed)
                return { ok: false, why: "co_why_parent" };
        }
        if (this.depth(parent) + 1 > CO.centres.max_depth)
            return { ok: false, why: "co_why_depth" };
        const profit = o.kind === "cost" ? (o.profit ?? null) : null;
        if (profit && this.centre(profit)?.kind !== "profit")
            return { ok: false, why: "co_why_profit" };
        const dim = o.kind === "responsibility" ? null : CO.centres.dimension[o.kind];
        if (dim) {
            const r = this.books.gl.addDimValue(dim, code, o.name.trim(), by);
            if (!r.ok)
                return { ok: false, why: r.why ?? "gl_why_dimension" };
        }
        this.centres.push({ code, name: o.name.trim(), kind: o.kind, parent, owner: o.owner.trim(), profit, from: o.from, closed: null });
        this.note("centre_added", by, code);
        return { ok: true, id: code };
    }
    closeCentre(code, from, by) {
        const c = this.centre(code);
        if (!this.can(by, "setup"))
            return { ok: false, why: "co_why_role" };
        if (!c || c.closed)
            return { ok: false, why: "acl_why_state" };
        if (!coDayOk(from) || from < c.from)
            return { ok: false, why: "acl_why_date" };
        if (this.centres.some((x) => x.parent === code && !x.closed))
            return { ok: false, why: "co_why_children" };
        if (this.cycles.some((cy) => cy.state !== "retired" && cy.segments.some((s) => s.sender === code || (s.dim === "cost_centre" && s.receivers.includes(code)))))
            return { ok: false, why: "co_why_in_cycle" };
        const dim = c.kind === "responsibility" ? null : CO.centres.dimension[c.kind];
        if (dim)
            this.books.gl.closeDimValue(dim, code, from, by);
        c.closed = from;
        this.note("centre_closed", by, code);
        return { ok: true, id: code };
    }
    /** The centre and every centre below it. */
    tree(code) { const out = [code]; for (let i = 0; i < out.length; i++)
        for (const c of this.centres)
            if (c.parent === out[i])
                out.push(c.code); return out; }
    /** The responsibility path from the top down to a centre. */
    path(code) { const out = []; let c = code; while (c && out.length < 50) {
        out.unshift(c);
        c = this.centre(c)?.parent ?? null;
    } return out; }
    // ---- reading the books ------------------------------------------------------------------------------------------------------
    /** Every P&L line of posted journals in a range, with the dimensions it carries (a reversal carries its original's). */
    plLines(from, to) {
        const ch = this.books.chart(), out = [];
        const byId = new Map(this.books.entries.map((e) => [e.id, e]));
        for (const e of this.books.entries) {
            if (e.date < from || e.date > to || e.kind === "adj_year_end" || e.kind === "opening" || !this.books.inLedger(e))
                continue;
            const orig = e.reverses ? byId.get(e.reverses) : undefined, dims = e.dims ?? orig?.dims, allocated = (orig ? orig.src : e.src) === "controlling";
            e.lines.forEach(([a, d, c], i) => { const t = ch[a]?.type; if (t === "income" || t === "expense")
                out.push({ e, account: a, d, c, dims: dims?.[i] ?? {}, allocated }); });
        }
        return out;
    }
    /** What a centre (and the centres below it) spent on some accounts in a range: debits less credits. */
    actual(centre, accounts, from, to) {
        const set = new Set(this.tree(centre).filter((c) => this.centre(c)?.kind !== "responsibility"));
        let n = 0;
        for (const l of this.plLines(from, to)) {
            const who = l.dims["cost_centre"] ?? l.dims["profit_centre"] ?? "";
            if (set.has(who) && (!accounts || accounts.includes(l.account)))
                n += l.d - l.c;
        }
        return n;
    }
    // ---- internal orders (CO-001) -----------------------------------------------------------------------------------------------
    addOrder(o, by) {
        if (!this.can(by, "setup"))
            return { ok: false, why: "co_why_role" };
        const code = o.code.trim().toUpperCase();
        if (!coCodeOk(code))
            return { ok: false, why: "co_why_code" };
        if (this.order(code) || this.centre(code))
            return { ok: false, why: "co_why_code_taken" };
        if (!o.text.trim())
            return { ok: false, why: "co_why_name" };
        if (!CO.orders.kinds.includes(o.kind))
            return { ok: false, why: "co_why_kind" };
        const c = this.centre(o.centre);
        if (!c || c.kind !== "cost" || c.closed)
            return { ok: false, why: "co_why_centre" };
        const r = this.books.gl.addDimValue(CO.orders.dimension, code, o.text.trim(), by);
        if (!r.ok)
            return { ok: false, why: r.why ?? "gl_why_dimension" };
        this.orders.push({ code, text: o.text.trim(), kind: o.kind, centre: o.centre, state: "created", rules: [], by, settled: [] });
        this.note("order_added", by, code);
        return { ok: true, id: code };
    }
    moveOrder(code, to, by) {
        const o = this.order(code);
        if (!this.can(by, "setup"))
            return { ok: false, why: "co_why_role" };
        if (!o || !CO.orders.moves[o.state].includes(to))
            return { ok: false, why: "acl_why_state" };
        if (to === "closed" && this.orderBalance(code, "9999-12") !== 0)
            return { ok: false, why: "co_why_balance_left" };
        o.state = to;
        this.note("order_moved", by, `${code} ${to}`);
        return { ok: true, id: code };
    }
    setOrderRules(code, rules, by) {
        const o = this.order(code);
        if (!this.can(by, "setup"))
            return { ok: false, why: "co_why_role" };
        if (!o || o.state === "closed")
            return { ok: false, why: "acl_why_state" };
        if (!rules.length || rules.some((r) => !coWhole(r.bp) || r.bp <= 0) || rules.reduce((a, r) => a + r.bp, 0) !== 10000)
            return { ok: false, why: "co_why_shares" };
        if (rules.some((r) => { const c = this.centre(r.centre); return !c || c.kind !== "cost" || !!c.closed; }))
            return { ok: false, why: "co_why_centre" };
        o.rules = rules.map((r) => ({ centre: r.centre, bp: r.bp }));
        return { ok: true, id: code };
    }
    /** What is on an order up to a month's end and not settled yet, by account. */
    orderAccounts(code, month) {
        const out = {}, to = month === "9999-12" ? "9999-12-31" : coMonthEnd(month);
        for (const l of this.plLines("0000-01-01", to))
            if (l.dims["internal_order"] === code)
                out[l.account] = (out[l.account] ?? 0) + l.d - l.c;
        for (const k of Object.keys(out))
            if (!out[k])
                delete out[k];
        return out;
    }
    orderBalance(code, month) { return Object.values(this.orderAccounts(code, month)).reduce((a, n) => a + n, 0); }
    /** Settles an order's balance at a month's end to its cost centres, keeping each account; one journal for a second person. */
    settleOrder(code, month, by) {
        const o = this.order(code);
        if (!this.can(by, "prepare"))
            return { ok: false, why: "co_why_role" };
        if (!o || o.state !== "released")
            return { ok: false, why: "acl_why_state" };
        if (!coMonthOk(month))
            return { ok: false, why: "acl_why_date" };
        if (!o.rules.length)
            return { ok: false, why: "co_why_shares" };
        if (o.settled.some((s) => s.month === month && this.books.gl.posted(s.key) === null && this.books.pending.some((p) => p.env?.key === s.key)))
            return { ok: false, why: "co_why_waiting" };
        const accs = this.orderAccounts(code, month), lines = [], dims = [];
        let total = 0;
        for (const [a, bal] of Object.entries(accs)) {
            if (bal <= 0)
                continue;
            const parts = coShare(bal, o.rules.map((r) => r.bp));
            o.rules.forEach((r, i) => { if (parts[i]) {
                lines.push([a, parts[i], 0]);
                dims.push({ cost_centre: r.centre });
            } });
            lines.push([a, 0, bal]);
            dims.push({ internal_order: code });
            total += bal;
        }
        if (!total)
            return { ok: false, why: "co_why_nothing" };
        const key = `co:ord:${code}:${month}:${o.settled.filter((s) => s.month === month).length + 1}`;
        const r = this.books.sendKeyed({ date: coMonthEnd(month), lines, dims, ref: `${code} ${month}`, by, key, src: "settlement" });
        if (!r.ok)
            return { ok: false, why: r.why ?? "acl_why_state" };
        o.settled.push({ month, key, amount: total });
        this.note("order_settled", by, `${code} ${month}`);
        return { ok: true, id: r.id ?? key, value: total };
    }
    // ---- statistical key figures (CO-001) -------------------------------------------------------------------------------------------
    addFigure(f, by) {
        if (!this.can(by, "setup"))
            return { ok: false, why: "co_why_role" };
        if (!/^[a-z][a-z0-9_]*$/.test(f.id) || this.figures.some((x) => x.id === f.id))
            return { ok: false, why: "co_why_code" };
        if (!f.name.trim() || !CO.key_figures.units.includes(f.unit) || !CO.key_figures.kinds.includes(f.kind))
            return { ok: false, why: "co_why_kind" };
        this.figures.push({ ...f, name: f.name.trim() });
        return { ok: true, id: f.id };
    }
    setFigure(figure, centre, month, qty, by, source = "typed") {
        if (!this.can(by, "prepare"))
            return { ok: false, why: "co_why_role" };
        if (!this.figures.some((f) => f.id === figure))
            return { ok: false, why: "co_why_figure" };
        if (!this.knownReceiver(centre))
            return { ok: false, why: "co_why_centre" };
        if (!coMonthOk(month))
            return { ok: false, why: "acl_why_date" };
        if (!coWhole(qty) || qty < 0)
            return { ok: false, why: "co_why_qty" };
        this.values = this.values.filter((v) => !(v.figure === figure && v.centre === centre && v.month === month));
        this.values.push({ figure, centre, month, qty, by, source });
        this.note("figure_set", by, `${figure} ${centre} ${month}`);
        return { ok: true, id: figure };
    }
    /** A key figure for a receiver in a month: a fixed figure carries forward from its last month, a total counts only its own. */
    figureOf(figure, receiver, month) {
        const f = this.figures.find((x) => x.id === figure);
        if (!f)
            return 0;
        const own = this.values.filter((v) => v.figure === figure && v.centre === receiver && (f.kind === "fixed" ? v.month <= month : v.month === month));
        if (!own.length)
            return 0;
        return own.reduce((a, v) => (v.month > a.month ? v : a)).qty;
    }
    knownReceiver(v) { return !!this.centre(v) || !!this.order(v) || Object.values(this.books.gl.dims).some((vals) => vals.some((x) => x.code === v)); }
    // ---- cycles (CO-002) --------------------------------------------------------------------------------------------------------
    segmentProblem(s, kind, earlier) {
        const sender = this.centre(s.sender);
        if (!sender || sender.kind === "responsibility" || sender.closed)
            return "co_why_sender";
        if (!CO.cycles.receiver_dimensions.includes(s.dim))
            return "co_why_dim";
        if (!s.receivers.length || s.receivers.length > CO.cycles.max_receivers || new Set(s.receivers).size !== s.receivers.length)
            return "co_why_receivers";
        if (s.receivers.includes(s.sender))
            return "co_why_circle";
        if (kind === "reciprocal") {
            if (s.dim !== CO.cycles.reciprocal.dim || !CO.cycles.reciprocal.bases.includes(s.basis))
                return "co_why_basis";
            if (earlier.some((e) => e.sender === s.sender))
                return "co_why_segments";
            if (earlier.length + 1 > CO.cycles.reciprocal.max_senders)
                return "co_why_segments";
        }
        for (const r of s.receivers) {
            const c = this.centre(r);
            if ((s.dim === "cost_centre" || s.dim === "profit_centre") && (!c || c.kind === "responsibility" || !!c.closed || CO.centres.dimension[c.kind] !== s.dim))
                return "co_why_receivers";
            if (s.dim === "internal_order" && this.order(r)?.state !== "released")
                return "co_why_receivers";
            if (!(s.dim === "cost_centre" || s.dim === "profit_centre" || s.dim === "internal_order") && !this.books.gl.dims[s.dim]?.some((x) => x.code === r && !x.closedFrom))
                return "co_why_receivers";
        }
        // nothing goes back to a centre that already sent in this cycle (step-down order, never a circle); a reciprocal cycle is
        // solved as a whole instead
        if (kind !== "reciprocal" && earlier.some((e) => s.receivers.includes(e.sender)))
            return "co_why_circle";
        if (kind === "absorption") {
            if (s.basis !== "key_figure" || !s.figure || !this.figures.some((f) => f.id === s.figure))
                return "co_why_basis";
            if (!coWhole(s.rate) || s.rate <= 0)
                return "co_why_rate";
            return null;
        }
        if (!s.accounts.length || s.accounts.some((a) => this.books.chart()[a]?.type !== "expense"))
            return "co_why_accounts";
        if (s.basis === "shares" && (!s.shares || s.shares.length !== s.receivers.length || s.shares.some((b) => !coWhole(b) || b <= 0) || s.shares.reduce((a, b) => a + b, 0) !== 10000))
            return "co_why_shares";
        if (s.basis === "key_figure" && (!s.figure || !this.figures.some((f) => f.id === s.figure)))
            return "co_why_basis";
        if (s.basis === "posted" && (!s.posted?.length || s.posted.some((a) => !this.books.isAccount(a))))
            return "co_why_basis";
        return null;
    }
    addCycle(o, by) {
        if (!this.can(by, "prepare"))
            return { ok: false, why: "co_why_role" };
        if (!o.text.trim())
            return { ok: false, why: "co_why_name" };
        if (!CO.cycles.kinds.includes(o.kind))
            return { ok: false, why: "co_why_kind" };
        if (!o.segments.length || o.segments.length > CO.cycles.max_segments)
            return { ok: false, why: "co_why_segments" };
        for (let i = 0; i < o.segments.length; i++) {
            const p = this.segmentProblem(o.segments[i], o.kind, o.segments.slice(0, i));
            if (p)
                return { ok: false, why: p };
        }
        const id = this.next("CYC");
        this.cycles.push({ id, text: o.text.trim(), kind: o.kind, segments: o.segments.map((s) => ({ ...s, accounts: [...s.accounts], receivers: [...s.receivers], ...(s.shares ? { shares: [...s.shares] } : {}), ...(s.posted ? { posted: [...s.posted] } : {}) })), state: "draft", version: 1, preparedBy: by, approvedBy: null });
        this.note("cycle_added", by, id);
        return { ok: true, id };
    }
    /** A cycle's change is a new draft version; it runs only once approved again. */
    editCycle(id, segments, by) {
        const c = this.cycle(id);
        if (!this.can(by, "prepare"))
            return { ok: false, why: "co_why_role" };
        if (!c || c.state === "retired")
            return { ok: false, why: "acl_why_state" };
        for (let i = 0; i < segments.length; i++) {
            const p = this.segmentProblem(segments[i], c.kind, segments.slice(0, i));
            if (p)
                return { ok: false, why: p };
        }
        if (!segments.length)
            return { ok: false, why: "co_why_segments" };
        c.segments = segments.map((s) => ({ ...s }));
        c.version++;
        c.state = "draft";
        c.preparedBy = by;
        c.approvedBy = null;
        this.note("cycle_added", by, `${id} v${c.version}`);
        return { ok: true, id };
    }
    approveCycle(id, who) {
        const c = this.cycle(id);
        if (!c || c.state !== "draft")
            return { ok: false, why: "acl_why_state" };
        if (who === c.preparedBy)
            return { ok: false, why: "acl_why_own" };
        if (!CO.cycles.approve.includes(this.role(who)))
            return { ok: false, why: "co_why_role" };
        c.state = "approved";
        c.approvedBy = who;
        this.note("cycle_approved", who, id);
        return { ok: true, id };
    }
    retireCycle(id, by) {
        const c = this.cycle(id);
        if (!this.can(by, "approve"))
            return { ok: false, why: "co_why_role" };
        if (!c || c.state === "retired")
            return { ok: false, why: "acl_why_state" };
        c.state = "retired";
        this.note("cycle_retired", by, id);
        return { ok: true, id };
    }
    /** Weights of a segment's receivers in a month. */
    weights(s, month) {
        if (s.basis === "shares")
            return [...(s.shares ?? [])];
        if (s.basis === "key_figure")
            return s.receivers.map((r) => this.figureOf(s.figure, r, month));
        const from = `${month}-01`, to = coMonthEnd(month);
        return s.receivers.map((r) => Math.max(0, this.plLines(from, to).filter((l) => l.dims[s.dim] === r && s.posted.includes(l.account)).reduce((a, l) => a + (this.books.chart()[l.account]?.type === "income" ? l.c - l.d : l.d - l.c), 0)));
    }
    /** What a month of a cycle would post, segment by segment, without writing anything. */
    simulate(id, month, by) {
        const c = this.cycle(id);
        if (!this.can(by, "prepare"))
            return { ok: false, why: "co_why_role" };
        if (!c || c.state === "retired")
            return { ok: false, why: "acl_why_state" };
        if (!coMonthOk(month))
            return { ok: false, why: "acl_why_date" };
        const from = `${month}-01`, to = coMonthEnd(month), moves = [], lines = [], dims = [], skipped = [];
        const got = {}; // what senders received earlier in this run, by account
        let total = 0, under = 0;
        const senderBal = (sender, accounts) => {
            const out = {};
            for (const l of this.plLines(from, to))
                if ((l.dims["cost_centre"] ?? l.dims["profit_centre"]) === sender && accounts.includes(l.account))
                    out[l.account] = (out[l.account] ?? 0) + l.d - l.c;
            for (const [a, n] of Object.entries(got[sender] ?? {}))
                if (accounts.includes(a))
                    out[a] = (out[a] ?? 0) + n;
            return out;
        };
        const take = (receiver, account, n) => { const g = (got[receiver] ??= {}); g[account] = (g[account] ?? 0) + n; };
        const senderDim = (code) => CO.centres.dimension[this.centre(code).kind];
        // a receiver outside the centres (a customer, product, channel...) keeps the sender's profit centre, so profit centre views hold
        const rdims = (s, r) => {
            const pc = s.dim === "cost_centre" || s.dim === "profit_centre" ? null : this.centre(s.sender)?.profit ?? null;
            return pc ? { [s.dim]: r, profit_centre: pc } : { [s.dim]: r };
        };
        if (c.kind === "reciprocal") {
            const own = c.segments.map((s) => Object.values(senderBal(s.sender, s.accounts)).reduce((a, n) => a + Math.max(0, n), 0));
            const m = own.some((n) => n > 0) ? this.reciprocalMoves(c, own, month) : null;
            if (own.some((n) => n > 0) && !m)
                return { ok: false, why: "co_why_circle" };
            const acc = CO.cycles.reciprocal.account, senders = c.segments.map((s) => s.sender);
            for (const mv of m?.moves ?? []) {
                lines.push([acc, mv.amount, 0]);
                dims.push({ cost_centre: mv.receiver });
                moves.push(mv);
            }
            (m?.cleared ?? []).forEach((n, i) => { if (n) {
                lines.push([acc, 0, n]);
                dims.push({ cost_centre: senders[i] });
            } });
            total = (m?.moves ?? []).filter((mv) => !senders.includes(mv.receiver)).reduce((a, mv) => a + mv.amount, 0);
            if (!m)
                c.segments.forEach((_, i) => skipped.push(i));
        }
        c.segments.forEach((s, si) => {
            if (c.kind === "reciprocal")
                return;
            if (c.kind === "absorption") {
                const charges = s.receivers.map((r) => mulDiv(s.rate, this.figureOf(s.figure, r, month), 1000)), sum = charges.reduce((a, n) => a + n, 0);
                if (!sum) {
                    skipped.push(si);
                    return;
                }
                const acc = CO.cycles.absorption_account;
                s.receivers.forEach((r, i) => { if (!charges[i])
                    return; lines.push([acc, charges[i], 0]); dims.push(rdims(s, r)); moves.push({ segment: si, sender: s.sender, receiver: r, dim: s.dim, account: acc, amount: charges[i] }); if (s.dim === "cost_centre")
                    take(r, acc, charges[i]); });
                lines.push([acc, 0, sum]);
                dims.push({ [senderDim(s.sender)]: s.sender });
                total += sum;
                const costs = this.actual(s.sender, null, from, to) + Object.values(got[s.sender] ?? {}).reduce((a, n) => a + n, 0);
                under += costs - sum;
                return;
            }
            const bal = senderBal(s.sender, s.accounts), w = this.weights(s, month);
            const accs = Object.keys(bal).filter((a) => bal[a] > 0).sort();
            if (!accs.length || w.reduce((a, n) => a + n, 0) <= 0) {
                skipped.push(si);
                return;
            }
            if (c.kind === "assessment") {
                const sum = accs.reduce((a, k) => a + bal[k], 0), parts = coShare(sum, w), acc = CO.cycles.assessment_account;
                s.receivers.forEach((r, i) => { if (!parts[i])
                    return; lines.push([acc, parts[i], 0]); dims.push(rdims(s, r)); moves.push({ segment: si, sender: s.sender, receiver: r, dim: s.dim, account: acc, amount: parts[i] }); if (s.dim === "cost_centre")
                    take(r, acc, parts[i]); });
                lines.push([acc, 0, sum]);
                dims.push({ [senderDim(s.sender)]: s.sender });
                total += sum;
                // what the sender had received earlier in this run on these accounts is now passed on
                if (got[s.sender])
                    for (const a of accs)
                        if (got[s.sender][a])
                            got[s.sender][a] = 0;
                return;
            }
            for (const a of accs) {
                const parts = coShare(bal[a], w);
                s.receivers.forEach((r, i) => { if (!parts[i])
                    return; lines.push([a, parts[i], 0]); dims.push(rdims(s, r)); moves.push({ segment: si, sender: s.sender, receiver: r, dim: s.dim, account: a, amount: parts[i] }); if (s.dim === "cost_centre")
                    take(r, a, parts[i]); });
                lines.push([a, 0, bal[a]]);
                dims.push({ [senderDim(s.sender)]: s.sender });
                total += bal[a];
                if (got[s.sender]?.[a])
                    got[s.sender][a] = 0;
            }
        });
        const fingerprint = shaHex(sha256(shaUtf8(JSON.stringify({ cycle: c.id, version: c.version, month, lines, dims }))));
        const sim = { cycle: c.id, version: c.version, month, moves, lines, dims, total, under, fingerprint, skipped };
        this.sims = this.sims.filter((x) => !(x.cycle === id && x.month === month));
        this.sims.push(sim);
        this.note("simulated", by, `${id} ${month}`);
        return sim;
    }
    /** The run of a month that still counts: sent or posted and not reversed. */
    liveRun(id, month) {
        for (const r of this.runs.filter((x) => x.cycle === id && x.month === month)) {
            const entry = this.books.gl.posted(r.key);
            if (!entry) {
                if (this.books.pending.some((p) => p.id === r.pending))
                    return r;
                continue;
            }
            if (!this.books.entries.find((e) => e.id === entry)?.reversedBy)
                return r;
        }
        return null;
    }
    /** Runs a month only on the simulation's fingerprint, as one journal for a second person to approve. */
    run(id, month, fingerprint, by) {
        const c = this.cycle(id);
        if (!this.can(by, "prepare"))
            return { ok: false, why: "co_why_role" };
        if (!c || c.state !== "approved")
            return { ok: false, why: "co_why_not_approved" };
        if (this.liveRun(id, month))
            return { ok: false, why: "co_why_ran" };
        const sim = this.sims.find((x) => x.cycle === id && x.month === month);
        if (!sim || sim.fingerprint !== fingerprint || sim.version !== c.version)
            return { ok: false, why: "co_why_simulate" };
        const again = this.simulate(id, month, by);
        if (again.fingerprint !== fingerprint)
            return { ok: false, why: "co_why_changed" };
        if (!again.lines.length)
            return { ok: false, why: "co_why_nothing" };
        const key = `co:${id}:${month}:${this.runs.filter((x) => x.cycle === id && x.month === month).length + 1}`;
        const r = this.books.sendKeyed({ date: coMonthEnd(month), lines: again.lines, dims: again.dims, ref: `${c.text} ${month}`, by, key, src: "controlling" });
        if (!r.ok)
            return { ok: false, why: r.why ?? "acl_why_state" };
        const runId = this.next("RUN");
        this.runs.push({ id: runId, cycle: id, version: c.version, month, key, pending: r.id, fingerprint, total: again.total, by, reversal: null });
        this.note("run", by, `${id} ${month}`);
        return { ok: true, id: runId, value: again.total };
    }
    /** A posted run is undone only as a coWhole, by its reversal (approved by a second person); the month can then run again. */
    reverse(runId, reason, by) {
        const r = this.runs.find((x) => x.id === runId);
        if (!this.can(by, "prepare"))
            return { ok: false, why: "co_why_role" };
        if (!r)
            return { ok: false, why: "acl_why_state" };
        const entry = this.books.gl.posted(r.key);
        if (!entry)
            return { ok: false, why: "co_why_not_posted" };
        if (r.reversal && this.books.pending.some((p) => p.id === r.reversal))
            return { ok: false, why: "co_why_waiting" };
        if (!reason.trim())
            return { ok: false, why: "so_why_reason" };
        const x = this.books.reverseJournal(entry, { date: coMonthEnd(r.month), reason: reason.trim(), authority: this.role(by) || by, by });
        if (!x.ok)
            return { ok: false, why: x.why ?? "acl_why_state" };
        r.reversal = x.id ?? null;
        this.note("reversed", by, runId);
        return { ok: true, id: x.id ?? runId };
    }
    runState(r) {
        const entry = this.books.gl.posted(r.key);
        if (!entry)
            return "waiting";
        if (this.books.entries.find((e) => e.id === entry)?.reversedBy)
            return "reversed";
        return r.reversal && this.books.pending.some((p) => p.id === r.reversal) ? "reversing" : "posted";
    }
    // ---- reciprocal cycles: support centres that send to each other, solved exactly -------------------------------------------
    /** Each support centre's total solved exactly from T_i = own_i + Σ_j share_ji × T_j (whole-number fractions), rounded once. */
    solveReciprocal(own, w, idx) {
        const n = own.length;
        const g = (a, b) => { a = a < 0n ? -a : a; b = b < 0n ? -b : b; while (b)
            [a, b] = [b, a % b]; return a || 1n; };
        const norm = ([p, q]) => { if (q < 0n) {
            p = -p;
            q = -q;
        } const d = g(p, q); return [p / d, q / d]; };
        const sub = (a, b) => norm([a[0] * b[1] - b[0] * a[1], a[1] * b[1]]);
        const mul = (a, b) => norm([a[0] * b[0], a[1] * b[1]]);
        const div = (a, b) => norm([a[0] * b[1], a[1] * b[0]]);
        // row i: T_i - Σ_j (w_j[k where receiver k is sender i] / Σw_j) T_j = own_i
        const m = Array.from({ length: n }, (_, i) => [...Array.from({ length: n }, (_, j) => [i === j ? 1n : 0n, 1n]), [BigInt(own[i]), 1n]]);
        for (let j = 0; j < n; j++) {
            const sum = BigInt(w[j].reduce((a, b) => a + b, 0));
            idx[j].forEach((i, k) => { if (i >= 0)
                m[i][j] = sub(m[i][j], [BigInt(w[j][k]), sum]); });
        }
        for (let c = 0; c < n; c++) {
            const p = m.findIndex((row, r) => r >= c && row[c][0] !== 0n);
            if (p < 0)
                return null;
            [m[c], m[p]] = [m[p], m[c]];
            for (let r = 0; r < n; r++)
                if (r !== c && m[r][c][0] !== 0n) {
                    const f = div(m[r][c], m[c][c]);
                    for (let k = c; k <= n; k++)
                        m[r][k] = sub(m[r][k], mul(f, m[c][k]));
                }
        }
        return m.map((row, i) => { const [p, q] = div(row[n], row[i]); const twice = (2n * p) / q, r = twice >= 0n ? (twice + 1n) / 2n : (twice - 1n) / 2n; return Number(r); });
    }
    /** The moves of a reciprocal cycle for given own amounts by sender (actuals or plan): every sender ends at nothing. */
    reciprocalMoves(c, own, month) {
        const senders = c.segments.map((s) => s.sender), w = c.segments.map((s) => this.weights(s, month));
        if (w.some((x) => x.reduce((a, b) => a + b, 0) <= 0))
            return null;
        const idx = c.segments.map((s) => s.receivers.map((r) => senders.indexOf(r)));
        const total = this.solveReciprocal(own, w, idx);
        if (!total)
            return null;
        const acc = CO.cycles.reciprocal.account, moves = [], got = own.map(() => 0);
        const parts = c.segments.map((s, i) => coShare(total[i], w[i]));
        parts.forEach((ps, i) => ps.forEach((n, k) => { const j = idx[i][k]; if (j >= 0)
            got[j] = got[j] + n; }));
        c.segments.forEach((s, i) => {
            const ps = parts[i], finals = s.receivers.map((_, k) => k).filter((k) => idx[i][k] < 0);
            // what rounding leaves goes to the largest final receiver, so the sender clears exactly
            const left = own[i] + got[i] - total[i];
            if (left) {
                const k = (finals.length ? finals : ps.map((_, x) => x)).reduce((a, b) => (ps[b] > ps[a] ? b : a));
                ps[k] += left;
            }
            ps.forEach((n, k) => { if (n)
                moves.push({ segment: i, sender: s.sender, receiver: s.receivers[k], dim: "cost_centre", account: acc, amount: n }); });
        });
        return { moves, cleared: own.map((o, i) => o + got[i]) };
    }
    // ---- plan allocation: a cycle on a budget version, never posted -------------------------------------------------------------
    /** A sender's planned amount in a month for the accounts a segment shares (its budget in the groups that hold them). */
    planned(version, s, month) {
        const groups = Object.entries(CO.budgets.groups).filter(([, accs]) => accs.some((a) => s.accounts.includes(a))).map(([g]) => g);
        return this.budget.filter((b) => b.version === version && b.centre === s.sender && b.month === month && groups.includes(b.group)).reduce((a, b) => a + b.amount, 0);
    }
    /** Runs an approved cycle on a budget version's figures: kept with its fingerprint, never posted. */
    planRun(id, version, month, by) {
        const c = this.cycle(id);
        if (!this.can(by, "prepare"))
            return { ok: false, why: "co_why_role" };
        if (!c || c.state !== "approved")
            return { ok: false, why: "co_why_not_approved" };
        if (!CO.budgets.versions.includes(version))
            return { ok: false, why: "co_why_version" };
        if (!coMonthOk(month))
            return { ok: false, why: "acl_why_date" };
        let moves = [];
        if (c.kind === "absorption") {
            c.segments.forEach((s, si) => s.receivers.forEach((r) => { const n = mulDiv(s.rate, this.figureOf(s.figure, r, month), 1000); if (n)
                moves.push({ segment: si, sender: s.sender, receiver: r, dim: s.dim, account: CO.cycles.absorption_account, amount: n }); }));
        }
        else if (c.kind === "reciprocal") {
            const m = this.reciprocalMoves(c, c.segments.map((s) => this.planned(version, s, month)), month);
            if (!m)
                return { ok: false, why: "co_why_circle" };
            moves = m.moves;
        }
        else {
            const got = {};
            c.segments.forEach((s, si) => {
                const amount = this.planned(version, s, month) + (got[s.sender] ?? 0), w = this.weights(s, month);
                if (amount <= 0 || w.reduce((a, b) => a + b, 0) <= 0)
                    return;
                coShare(amount, w).forEach((n, k) => { if (!n)
                    return; const r = s.receivers[k]; moves.push({ segment: si, sender: s.sender, receiver: r, dim: s.dim, account: CO.cycles.assessment_account, amount: n }); if (s.dim === "cost_centre")
                    got[r] = (got[r] ?? 0) + n; });
                got[s.sender] = 0;
            });
        }
        const finals = moves.filter((m) => !(c.kind === "reciprocal" && c.segments.some((s) => s.sender === m.receiver)));
        const total = finals.reduce((a, m) => a + m.amount, 0);
        const fingerprint = shaHex(sha256(shaUtf8(JSON.stringify({ cycle: c.id, cv: c.version, version, month, moves: moves.map((m) => [m.segment, m.receiver, m.amount]) }))));
        const run = { cycle: c.id, cycleVersion: c.version, version, month, moves, total, fingerprint, by, at: this.today() };
        this.planRuns = this.planRuns.filter((x) => !(x.cycle === id && x.version === version && x.month === month));
        this.planRuns.push(run);
        this.note("plan_run", by, `${id} ${version} ${month}`);
        return run;
    }
    /** Plan and actual allocation side by side by receiver: the plan run of a version and the month's live actual run. */
    planVsActual(id, version, month) {
        const p = this.planRuns.find((x) => x.cycle === id && x.version === version && x.month === month);
        const live = this.liveRun(id, month), sim = live ? this.sims.find((s) => s.cycle === id && s.month === month && s.fingerprint === live.fingerprint) : undefined;
        const c = this.cycle(id), support = new Set(c?.kind === "reciprocal" ? c.segments.map((s) => s.sender) : []);
        const add = (o, ms) => { for (const m of ms)
            if (!support.has(m.receiver))
                o.set(m.receiver, (o.get(m.receiver) ?? 0) + m.amount); };
        const plan = new Map(), actual = new Map();
        add(plan, p?.moves ?? []);
        add(actual, sim?.moves ?? []);
        return [...new Set([...plan.keys(), ...actual.keys()])].sort().map((r) => ({ receiver: r, plan: plan.get(r) ?? 0, actual: actual.get(r) ?? 0, difference: (actual.get(r) ?? 0) - (plan.get(r) ?? 0) }));
    }
    // ---- product costing: activity types, cost estimates and variances (CO-004 in part) -------------------------------------------
    activity(id) { return this.activities.find((a) => a.id === id); }
    /** An activity type of a cost centre with its planned quantity and cost for a year; its price is cost over quantity, exactly. */
    setActivity(o, by) {
        if (!this.can(by, "setup"))
            return { ok: false, why: "co_why_role" };
        const id = o.id.trim().toUpperCase(), c = this.centre(o.centre);
        if (!coCodeOk(id))
            return { ok: false, why: "co_why_code" };
        if (!c || c.kind !== "cost" || c.closed)
            return { ok: false, why: "co_why_sender" };
        if (!CO.costing.activity_units.includes(o.unit))
            return { ok: false, why: "co_why_unit" };
        if (!/^\d{4}$/.test(o.year))
            return { ok: false, why: "acl_why_date" };
        if (!coWhole(o.qty) || o.qty <= 0 || !coWhole(o.cost) || o.cost < 0)
            return { ok: false, why: "co_why_amount" };
        this.activities = this.activities.filter((a) => !(a.id === id && a.year === o.year));
        this.activities.push({ id, centre: c.code, unit: o.unit, year: o.year, qty: o.qty, cost: o.cost, by });
        this.note("activity_set", by, `${id} ${o.year}`);
        return { ok: true, id };
    }
    /** An activity's amount for a quantity (thousandths), rounded once: quantity × planned cost ÷ planned quantity. */
    activityAmount(id, year, qty) {
        const a = this.activities.find((x) => x.id === id && x.year === year);
        return a ? mulDiv(qty, a.cost, a.qty) : null;
    }
    /** A cost estimate for a product and lot: materials, activities and overhead, each line rounded once. */
    addEstimate(o, by) {
        if (!this.can(by, "prepare"))
            return { ok: false, why: "co_why_role" };
        if (!o.product.trim())
            return { ok: false, why: "co_why_name" };
        if (!coWhole(o.lot) || o.lot <= 0 || o.lot > CO.costing.lot_max)
            return { ok: false, why: "co_why_lot" };
        if (!coWhole(o.overheadBp) || o.overheadBp < 0 || o.overheadBp > CO.costing.overhead_max_bp)
            return { ok: false, why: "co_why_rate" };
        if (!o.materials.length && !o.activities.length)
            return { ok: false, why: "co_why_lines" };
        if (o.materials.some((m) => !m.item.trim() || !coWhole(m.qty) || m.qty <= 0 || !coWhole(m.price) || m.price < 0 || !m.source.trim()))
            return { ok: false, why: "co_why_lines" };
        if (o.activities.some((a) => !coWhole(a.qty) || a.qty <= 0 || this.activityAmount(a.activity, o.year, a.qty) === null))
            return { ok: false, why: "co_why_activity" };
        const materials = o.materials.map((m) => ({ ...m, item: m.item.trim(), amount: mulDiv(m.qty, m.price, 1000) }));
        const activities = o.activities.map((a) => ({ ...a, amount: this.activityAmount(a.activity, o.year, a.qty) }));
        const mat = materials.reduce((s, m) => s + m.amount, 0), act = activities.reduce((s, a) => s + a.amount, 0), overhead = mulDiv(mat, o.overheadBp, 10000);
        const total = mat + act + overhead, id = this.next("EST");
        this.estimates.push({ id, product: o.product.trim(), year: o.year, lot: o.lot, materials, activities, overheadBp: o.overheadBp, overhead, total, unit: mulDiv(total, 1000, o.lot), state: "draft", by, releasedBy: null, from: null });
        this.note("estimate_added", by, id);
        return { ok: true, id, value: total };
    }
    /** Released as the product's standard cost by someone other than its preparer; the previous standard is replaced from that day. */
    releaseEstimate(id, who, from) {
        const e = this.estimates.find((x) => x.id === id);
        if (!e || e.state !== "draft")
            return { ok: false, why: "acl_why_state" };
        if (who === e.by)
            return { ok: false, why: "acl_why_own" };
        if (!CO.costing.release.includes(this.role(who)))
            return { ok: false, why: "co_why_role" };
        if (!coDayOk(from))
            return { ok: false, why: "acl_why_date" };
        for (const x of this.estimates)
            if (x.product === e.product && x.state === "released")
                x.state = "replaced";
        e.state = "released";
        e.releasedBy = who;
        e.from = from;
        this.note("estimate_released", who, id);
        return { ok: true, id };
    }
    standard(product) { return this.estimates.find((x) => x.product === product && x.state === "released"); }
    /** The variances of a lot against the standard scaled to the lot actually made: each line rounded once, adding up exactly to
     *  actual cost less standard cost. Shown, never posted here. */
    variances(product, actual) {
        const s = this.standard(product);
        if (!s || !coWhole(actual.lot) || actual.lot <= 0)
            return null;
        const rows = [];
        let stdTotal = 0, actTotal = 0, stdMat = 0;
        const items = [...new Set([...s.materials.map((m) => m.item), ...actual.materials.map((m) => m.item)])];
        for (const it of items) {
            const sm = s.materials.find((m) => m.item === it), am = actual.materials.find((m) => m.item === it);
            const price = sm?.price ?? 0, stdQty = sm ? mulDiv(sm.qty, actual.lot, s.lot) : 0, std = mulDiv(stdQty, price, 1000);
            const aq = am?.qty ?? 0, amt = am?.amount ?? 0, atStd = mulDiv(aq, price, 1000);
            rows.push({ line: it, kind: "material", standard: std, actual: amt, price: amt - atStd, quantity: atStd - std });
            stdTotal += std;
            actTotal += amt;
            stdMat += std;
        }
        const acts = [...new Set([...s.activities.map((a) => a.activity), ...actual.activities.map((a) => a.activity)])];
        for (const id of acts) {
            const sa = s.activities.find((a) => a.activity === id), aa = actual.activities.find((a) => a.activity === id);
            const stdQty = sa ? mulDiv(sa.qty, actual.lot, s.lot) : 0, std = this.activityAmount(id, s.year, stdQty) ?? 0;
            const aq = aa?.qty ?? 0, amt = aa?.amount ?? 0, atStd = this.activityAmount(id, s.year, aq) ?? 0;
            rows.push({ line: id, kind: "activity", standard: std, actual: amt, price: amt - atStd, quantity: atStd - std });
            stdTotal += std;
            actTotal += amt;
        }
        const stdOh = mulDiv(stdMat, s.overheadBp, 10000);
        rows.push({ line: "overhead", kind: "overhead", standard: stdOh, actual: actual.overhead, price: actual.overhead - stdOh, quantity: 0 });
        stdTotal += stdOh;
        actTotal += actual.overhead;
        return { product, lot: actual.lot, standard: stdTotal, actual: actTotal, total: actTotal - stdTotal, rows };
    }
    // ---- budgets, availability, commitments and exceptions (CO-005) ------------------------------------------------------------------
    versionState(version, year) {
        let v = this.versionStates.find((x) => x.version === version && x.year === year);
        if (!v) {
            v = { version, year, state: "draft", approvedBy: null };
            this.versionStates.push(v);
        }
        return v;
    }
    setBudget(o, by) {
        if (!this.can(by, "prepare"))
            return { ok: false, why: "co_why_role" };
        if (!CO.budgets.versions.includes(o.version))
            return { ok: false, why: "co_why_version" };
        const c = this.centre(o.centre);
        if (!c || c.kind !== "cost" || c.closed)
            return { ok: false, why: "co_why_centre" };
        if (!(o.group in CO.budgets.groups))
            return { ok: false, why: "co_why_group" };
        if (!coMonthOk(o.month))
            return { ok: false, why: "acl_why_date" };
        if (!coWhole(o.amount) || o.amount < 0)
            return { ok: false, why: "acl_why_amount" };
        if (this.versionState(o.version, o.month.slice(0, 4)).state !== "draft")
            return { ok: false, why: "co_why_approved" };
        this.budget = this.budget.filter((b) => !(b.version === o.version && b.centre === o.centre && b.group === o.group && b.month === o.month));
        if (o.amount)
            this.budget.push({ ...o, by });
        this.note("budget_set", by, `${o.version} ${o.centre} ${o.group} ${o.month}`);
        return { ok: true, id: o.centre };
    }
    /** A year of a budget version is approved by someone who typed none of it. */
    approveBudget(version, year, who) {
        const v = this.versionState(version, year);
        if (v.state !== "draft")
            return { ok: false, why: "acl_why_state" };
        const lines = this.budget.filter((b) => b.version === version && b.month.startsWith(year));
        if (!lines.length)
            return { ok: false, why: "co_why_nothing" };
        if (lines.some((b) => b.by === who))
            return { ok: false, why: "acl_why_own" };
        if (!this.can(who, "approve"))
            return { ok: false, why: "co_why_role" };
        v.state = "approved";
        v.approvedBy = who;
        this.note("budget_approved", who, `${version} ${year}`);
        return { ok: true, id: `${version}:${year}` };
    }
    /** Moves budget from one centre to another (or adds to one when from is null); approved by someone who did not ask. */
    moveBudget(o, by) {
        if (!this.can(by, "prepare") && !this.can(by, "request"))
            return { ok: false, why: "co_why_role" };
        if (!coWhole(o.amount) || o.amount <= 0)
            return { ok: false, why: "acl_why_amount" };
        if (!o.reason.trim())
            return { ok: false, why: "so_why_reason" };
        if (!coMonthOk(o.month) || !(o.group in CO.budgets.groups))
            return { ok: false, why: "co_why_group" };
        for (const c of [o.from, o.to])
            if (c !== null && this.centre(c)?.kind !== "cost")
                return { ok: false, why: "co_why_centre" };
        if (o.from === o.to)
            return { ok: false, why: "co_why_centre" };
        if (this.versionState("plan", o.month.slice(0, 4)).state !== "approved")
            return { ok: false, why: "co_why_not_approved" };
        if (o.from && this.available(o.from, o.group, o.month, o.month).left < o.amount)
            return { ok: false, why: "co_why_short" };
        const id = this.next("BMV");
        this.moves.push({ id, from: o.from, to: o.to, group: o.group, month: o.month, amount: o.amount, reason: o.reason.trim(), by, approvedBy: null, state: "waiting" });
        this.note("budget_moved", by, id);
        return { ok: true, id };
    }
    decideMove(id, who, yes) {
        const m = this.moves.find((x) => x.id === id);
        if (!m || m.state !== "waiting")
            return { ok: false, why: "acl_why_state" };
        if (who === m.by)
            return { ok: false, why: "acl_why_own" };
        if (!CO.budgets.transfer_approve.includes(this.role(who)))
            return { ok: false, why: "co_why_role" };
        if (yes && m.from && this.available(m.from, m.group, m.month, m.month).left < m.amount)
            return { ok: false, why: "co_why_short" };
        m.state = yes ? "approved" : "refused";
        m.approvedBy = who;
        this.note("budget_moved", who, `${id} ${m.state}`);
        return { ok: true, id };
    }
    /** The approved plan for a centre (and the centres below it), a group and a range of months, with approved moves. */
    budgetFor(centre, group, fromMonth, toMonth) {
        const set = new Set(this.tree(centre));
        let n = 0;
        for (const b of this.budget)
            if (b.version === "plan" && b.group === group && set.has(b.centre) && b.month >= fromMonth && b.month <= toMonth && this.versionState("plan", b.month.slice(0, 4)).state === "approved")
                n += b.amount;
        for (const m of this.moves)
            if (m.state === "approved" && m.group === group && m.month >= fromMonth && m.month <= toMonth) {
                if (set.has(m.to))
                    n += m.amount;
                if (m.from && set.has(m.from))
                    n -= m.amount;
            }
        return n;
    }
    /** A version's figure without approval (to compare plan, forecast and stretch). */
    versionTotal(version, centre, group, fromMonth, toMonth) {
        const set = new Set(this.tree(centre));
        return this.budget.filter((b) => b.version === version && set.has(b.centre) && (!group || b.group === group) && b.month >= fromMonth && b.month <= toMonth).reduce((a, b) => a + b.amount, 0);
    }
    committedFor(centre, group, fromMonth, toMonth) {
        const set = new Set(this.tree(centre)), accs = CO.budgets.groups[group];
        return this.commitments().filter((c) => set.has(c.centre) && accs.includes(c.account) && c.month >= fromMonth && c.month <= toMonth).reduce((a, c) => a + c.amount, 0);
    }
    /** Budget, actual, commitments and what is left; the level against the tolerances (CO-005). */
    available(centre, group, fromMonth, toMonth, asked = 0) {
        const budget = this.budgetFor(centre, group, fromMonth, toMonth);
        const actual = this.actual(centre, CO.budgets.groups[group], `${fromMonth}-01`, coMonthEnd(toMonth));
        const committed = this.committedFor(centre, group, fromMonth, toMonth), used = actual + committed + asked, left = budget - used;
        const usedBp = budget > 0 ? mulDiv(used, 10000, budget) : used > 0 ? 10001 : 0;
        const t = CO.budgets.tolerance;
        const level = budget === 0 && used === 0 ? "none" : usedBp > t.hold_bp && -left > t.hold_over_minor ? "over" : usedBp >= t.warn_bp ? "warn" : "ok";
        return { budget, actual, committed, asked, left, usedBp, level };
    }
    /** The purchase gate: a purchase that takes a centre's year over its budget is held until an exception is allowed for it. */
    hold(ref, lines) {
        for (const l of lines) {
            const g = coGroupOf(l.account);
            if (!g || !this.centre(l.centre))
                continue;
            const y = l.month.slice(0, 4), a = this.available(l.centre, g, `${y}-01`, `${y}-12`, lines.filter((x) => x.centre === l.centre && coGroupOf(x.account) === g).reduce((s, x) => s + x.amount, 0));
            if (a.level === "over" && !this.exceptions.some((e) => e.ref === ref && e.centre === l.centre && e.group === g && e.state === "allowed")) {
                this.note("held", "", `${ref} ${l.centre} ${g}`);
                return "co_why_held";
            }
        }
        return null;
    }
    askException(o, by) {
        if (!this.role(by))
            return { ok: false, why: "co_why_role" };
        if (!o.ref.trim() || !this.centre(o.centre) || !(o.group in CO.budgets.groups) || !coMonthOk(o.month))
            return { ok: false, why: "co_why_centre" };
        if (!coWhole(o.amount) || o.amount <= 0)
            return { ok: false, why: "acl_why_amount" };
        if (!o.reason.trim())
            return { ok: false, why: "so_why_reason" };
        if (this.exceptions.some((e) => e.ref === o.ref && e.centre === o.centre && e.group === o.group && e.state === "waiting"))
            return { ok: false, why: "co_why_waiting" };
        const id = this.next("EXC");
        this.exceptions.push({ id, ref: o.ref.trim(), centre: o.centre, group: o.group, month: o.month, amount: o.amount, reason: o.reason.trim(), by, state: "waiting", decidedBy: null, answer: "" });
        this.note("exception_asked", by, id);
        return { ok: true, id };
    }
    decideException(id, who, yes, answer) {
        const e = this.exceptions.find((x) => x.id === id);
        if (!e || e.state !== "waiting")
            return { ok: false, why: "acl_why_state" };
        if (who === e.by)
            return { ok: false, why: "acl_why_own" };
        if (!CO.budgets.exception_approve.includes(this.role(who)))
            return { ok: false, why: "co_why_role" };
        if (!answer.trim())
            return { ok: false, why: "so_why_reason" };
        e.state = yes ? "allowed" : "refused";
        e.decidedBy = who;
        e.answer = answer.trim();
        this.note("exception_decided", who, `${id} ${e.state}`);
        return { ok: true, id };
    }
    // ---- profitability (CO-003) and agreement to the books -----------------------------------------------------------------------------
    profit(by, from, to) {
        const ch = this.books.chart(), rows = new Map(), un = coBlank("");
        const rev = CO.profit.groups.revenue, cos = CO.profit.groups.cost_of_sales;
        for (const l of this.plLines(from, to)) {
            let v = l.dims[by] ?? "";
            if (!v && by === "profit_centre" && l.dims["cost_centre"])
                v = this.centre(l.dims["cost_centre"])?.profit ?? "";
            const row = v ? (rows.get(v) ?? (rows.set(v, coBlank(v)), rows.get(v))) : un, g = ch[l.account]?.group ?? "";
            if (rev.includes(g))
                row.revenue += l.c - l.d;
            else if (cos.includes(g))
                row.cost_of_sales += l.d - l.c;
            else if (l.allocated)
                row.allocated += l.d - l.c;
            else
                row.direct_costs += l.d - l.c;
        }
        const fin = (r) => { r.margin_1 = r.revenue - r.cost_of_sales; r.margin_2 = r.margin_1 - r.direct_costs; r.margin_3 = r.margin_2 - r.allocated; return r; };
        const list = [...rows.values()].map(fin).sort((a, b) => b.margin_3 - a.margin_3 || a.value.localeCompare(b.value));
        fin(un);
        const total = coBlank("");
        for (const r of [...list, un])
            for (const k of ["revenue", "cost_of_sales", "direct_costs", "allocated"])
                total[k] += r[k];
        fin(total);
        // the ledger's own profit for the same days, worked out from the trial balance, not from the lines above
        const es = this.books.entries.filter((e) => e.date >= from && e.date <= to && e.kind !== "adj_year_end" && e.kind !== "opening" && this.books.inLedger(e));
        const ledger = statements(ch, trialBalance(ch, es)).profit;
        return { by, from, to, rows: list, unassigned: un, total, ledger, difference: ledger - total.margin_3 };
    }
    /** The cost to serve one value of a dimension: what cycles shared to it, by account. */
    costToServe(by, value, from, to) {
        const out = {};
        for (const l of this.plLines(from, to))
            if (l.allocated && l.dims[by] === value)
                out[l.account] = (out[l.account] ?? 0) + l.d - l.c;
        return out;
    }
    /** Budget against actual for every cost centre and group in a range (only the approved plan). */
    budgetReport(fromMonth, toMonth) {
        const out = [];
        for (const c of this.centres.filter((x) => x.kind === "cost"))
            for (const g of Object.keys(CO.budgets.groups)) {
                const a = this.available(c.code, g, fromMonth, toMonth);
                if (a.level !== "none")
                    out.push({ centre: c.code, group: g, budget: a.budget, actual: a.actual, committed: a.committed, left: a.left, usedBp: a.usedBp, level: a.level });
            }
        return out;
    }
}
/** LynkHR's door: head count by cost centre on a day (people placed in units that name a cost centre), as thousandths. */
export function coHeadcountFrom(wf, day) {
    const out = {};
    for (const p of wf.placedOn(day).values()) {
        if (p.ended)
            continue;
        const cc = wf.units.find((u) => u.id === p.unit)?.costCentre ?? "";
        if (cc)
            out[cc] = (out[cc] ?? 0) + 1000;
    }
    return out;
}
/** Writes LynkHR's head count into a fixed key figure for a month (source lynkhr). */
export function coTakeHeadcount(co, wf, figure, month, by) {
    const counts = coHeadcountFrom(wf, coMonthEnd(month));
    let n = 0;
    for (const [cc, qty] of Object.entries(counts))
        if (co.centre(cc) && co.setFigure(figure, cc, month, qty, by, "lynkhr").ok)
            n++;
    return n;
}
/** LynkStock's door: open purchases by cost centre (orders not yet received and approved requests not yet ordered). */
export function coCommitmentsFrom(procure) {
    return () => {
        const out = [];
        for (const o of procure.orders)
            if (o.state !== "cancelled" && o.state !== "closed")
                for (const l of o.lines) {
                    const n = mulDiv(Math.max(0, l.qty - (l.received - l.returned)), l.price, 1000);
                    if (n && l.centre)
                        out.push({ centre: l.centre, account: l.account, month: o.day.slice(0, 7), amount: n, ref: o.no });
                }
        for (const r of procure.reqs)
            if (r.state === "approved")
                for (const l of r.lines) {
                    const n = mulDiv(l.qty, l.price, 1000);
                    if (n && l.centre)
                        out.push({ centre: l.centre, account: l.account, month: r.day.slice(0, 7), amount: n, ref: r.no });
                }
        return out;
    };
}
/** LynkStock's purchase gate: a request whose cost centre would go over its budget waits for an allowed exception. */
export function coProcureGate(co) {
    return (r) => co.hold(r.no, r.lines.filter((l) => l.centre).map((l) => ({ centre: l.centre, account: l.account, amount: mulDiv(l.qty, l.price, 1000), month: r.day.slice(0, 7) })));
}
