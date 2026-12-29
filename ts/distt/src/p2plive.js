/** LynkStock's buying (enterprise step 4a; catalog/requirements.v1.json PRC-004; rules in catalog/p2p.v1.json requisition and order;
 *  Johnny's task ERP-02). A purchase request is checked against its account's budget for the year (spent, plus ordered and not yet
 *  received, plus this request) and approved by people other than the asker, of the roles its amount needs; over the budget, an owner
 *  who did not ask must allow it with a reason. An approved request becomes one purchase order, once, from an approved supplier. Goods
 *  come in, in parts, to LynkStock at the order's price and are owed until the bill (LynkAcc 2010); a service is accepted by a service
 *  entry on its own cost account. Nothing comes in beyond the order. Goods sent back leave stock at the order's price. Every money
 *  effect posts once through LynkAcc's LiveBooks. Money is whole minor units, quantities whole thousandths. */
import { P2P } from "./p2p.generated.js";
import { mulDiv } from "./books.js";
const prDayOk = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;
export class LiveProcure {
    people;
    books;
    stock;
    sups;
    today;
    reqs = [];
    orders = [];
    receipts = [];
    series = { PR: 1000, PO: 1000, GRN: 1000, SES: 1000, RTS: 1000 };
    /** LynkAcc's controlling gate (ts/src/colive.ts coProcureGate): a request over its cost centre's budget waits for an allowed exception. */
    gate = null;
    constructor(people, books, stock, sups, today) {
        this.people = people;
        this.books = books;
        this.stock = stock;
        this.sups = sups;
        this.today = today;
    }
    /** The same company's books opened again (after another company was open). */
    use(b) { this.books = b; }
    next(s) { this.series[s] = (this.series[s] ?? 1000) + 1; return `${s}-${this.series[s]}`; }
    role = (who) => this.people.find((p) => p.id === who)?.role ?? "";
    req = (no) => this.reqs.find((r) => r.no === no);
    po = (no) => this.orders.find((o) => o.no === no);
    lineValue = (l) => mulDiv(l.qty, l.price, 1000);
    total = (r) => r.lines.reduce((s, l) => s + this.lineValue(l), 0);
    // ---- requests -------------------------------------------------------------------------------------------------------------
    request(o, by) {
        if (!o.supplier.trim())
            return { ok: false, why: "pr_why_supplier" };
        if (!o.lines.length)
            return { ok: false, why: "so_why_lines" };
        const lines = [];
        for (const l of o.lines) {
            const kind = l.kind ?? (l.sku ? "goods" : "service"), sku = (l.sku ?? "").trim();
            if (!Number.isInteger(l.qty) || l.qty <= 0 || !Number.isInteger(l.price) || l.price < 0)
                return { ok: false, why: "so_why_qty" };
            if (!l.text.trim() || !this.books.isAccount(l.account))
                return { ok: false, why: "acl_why_account" };
            if (kind === "goods" && !this.stock.items.some((i) => i.sku === sku))
                return { ok: false, why: "st_why_sku" };
            lines.push({ sku, text: l.text.trim(), kind, account: l.account, qty: l.qty, price: l.price, wh: kind === "goods" ? (l.wh ?? "MAIN") : "", ...(l.centre?.trim() ? { centre: l.centre.trim() } : {}) });
        }
        const no = this.next("PR");
        this.reqs.push({ no, by, day: this.today(), supplier: o.supplier.trim(), lines, state: "draft", approvals: [], over: null, po: null, rejected: "" });
        return { ok: true, id: no };
    }
    submit(no) { const r = this.req(no); if (!r || r.state !== "draft")
        return { ok: false, why: "acl_why_state" }; r.state = "submitted"; return { ok: true, id: no }; }
    /** The budget check for each account the request uses, for its year. */
    budget(no) {
        const r = this.req(no);
        if (!r)
            return [];
        const year = r.day.slice(0, 4), accounts = [...new Set(r.lines.map((l) => l.account))];
        return accounts.map((account) => {
            const budget = this.books.reps.budgets[year]?.[account] ?? null;
            const spent = this.books.entries.filter((e) => !e.reversedBy && e.date.startsWith(year)).reduce((s, e) => s + e.lines.filter(([a]) => a === account).reduce((t, [, d, c]) => t + d - c, 0), 0);
            const committed = this.orders.filter((o) => o.state !== "cancelled" && o.state !== "closed" && o.day.startsWith(year)).reduce((s, o) => s + o.lines.filter((l) => l.account === account).reduce((t, l) => t + mulDiv(Math.max(0, l.qty - (l.received - l.returned)), l.price, 1000), 0), 0);
            const asked = r.state === "ordered" ? 0 : r.lines.filter((l) => l.account === account).reduce((s, l) => s + this.lineValue(l), 0);
            const left = budget === null ? null : budget - spent - committed - asked;
            return { account, budget, spent, committed, asked, left, over: budget === null || left < 0 };
        });
    }
    /** How many different approvers a request needs, and of which roles, by its total. */
    level(no) {
        const t = this.total(this.req(no) ?? { lines: [] });
        for (const l of P2P.requisition.levels)
            if (l.up_to_minor === null || t <= l.up_to_minor)
                return { approvals: l.approvals, roles: l.roles };
        return { approvals: 2, roles: ["owner"] };
    }
    /** Going over the budget (or a budget not set): only an owner who did not ask, with a reason that is kept. */
    allowOver(no, who, reason) {
        const r = this.req(no);
        if (!r || r.state !== "submitted")
            return { ok: false, why: "acl_why_state" };
        if (this.role(who) !== "owner")
            return { ok: false, why: "pr_why_role" };
        if (who === r.by)
            return { ok: false, why: "so_why_own" };
        if (!reason.trim())
            return { ok: false, why: "so_why_reason" };
        r.over = { who, reason: reason.trim() };
        return { ok: true, id: no };
    }
    approve(no, who) {
        const r = this.req(no);
        if (!r || r.state !== "submitted")
            return { ok: false, why: "acl_why_state" };
        if (who === r.by)
            return { ok: false, why: "so_why_own" };
        if (r.approvals.includes(who))
            return { ok: false, why: "acl_why_twice" };
        const lv = this.level(no);
        if (!lv.roles.includes(this.role(who)))
            return { ok: false, why: "pr_why_role" };
        if (this.budget(no).some((b) => b.over) && !r.over)
            return { ok: false, why: "pr_why_over_budget" };
        const held = this.gate?.(r) ?? null;
        if (held)
            return { ok: false, why: held };
        r.approvals.push(who);
        if (r.approvals.length >= lv.approvals)
            r.state = "approved";
        return { ok: true, id: no };
    }
    reject(no, who, reason) {
        const r = this.req(no);
        if (!r || r.state !== "submitted")
            return { ok: false, why: "acl_why_state" };
        if (who === r.by)
            return { ok: false, why: "so_why_own" };
        if (!reason.trim())
            return { ok: false, why: "so_why_reason" };
        r.state = "rejected";
        r.rejected = reason.trim();
        return { ok: true, id: no };
    }
    // ---- purchase orders ---------------------------------------------------------------------------------------------------------
    /** One approved request becomes one purchase order, once, to an approved supplier; never for more than was approved. */
    order(no, by) {
        const r = this.req(no);
        if (!r || r.state !== "approved")
            return { ok: false, why: r?.po ? "acl_why_twice" : "pr_why_not_approved" };
        const sup = this.sups.mayOrder(r.supplier);
        if (sup)
            return { ok: false, why: sup };
        const po = this.next("PO"), name = this.sups.find(r.supplier).name;
        const lines = r.lines.map((l, i) => ({ ...l, item: l.sku || `L${i + 1}`, received: 0, returned: 0 }));
        if (new Set(lines.map((l) => l.item)).size !== lines.length)
            lines.forEach((l, i) => { if (lines.findIndex((x) => x.item === l.item) < i || lines.filter((x) => x.item === l.item).length > 1)
                l.item = `${l.item}#${i + 1}`; }); // one item for two places keeps two lines
        for (const l of lines) {
            const a = this.books.addOrder({ number: po, supplier: name, item: l.item, qty: l.qty, price: l.price });
            if (!a.ok)
                return { ok: false, why: a.why ?? "acl_why_state" };
        }
        this.orders.push({ no: po, req: no, supplier: name, lines, state: "sent", by, day: this.today(), confirmed: null });
        r.state = "ordered";
        r.po = po;
        return { ok: true, id: po };
    }
    confirm(po) { const o = this.po(po); if (!o || o.state !== "sent")
        return { ok: false, why: "acl_why_state" }; o.state = "confirmed"; o.confirmed = this.today(); return { ok: true, id: po }; }
    /** Goods in (to stock at the order's price) or a service accepted (on its cost account), owed until the bill; never beyond the order. */
    receive(po, lines, by) {
        const o = this.po(po);
        if (!o || !["sent", "confirmed", "part_received"].includes(o.state))
            return { ok: false, why: "acl_why_state" };
        if (!lines.length)
            return { ok: false, why: "so_why_lines" };
        // the whole delivery is checked before any of it is taken: a line in two lots counts together, and nothing is half received
        const sum = new Map(), named = new Set();
        for (const x of lines) {
            const l = o.lines[x.line], n = (sum.get(x.line) ?? 0) + x.qty;
            sum.set(x.line, n);
            if (!l || !Number.isInteger(x.qty) || x.qty <= 0 || n > l.qty - (l.received - l.returned))
                return { ok: false, why: "pr_why_more_than_ordered" };
            if (l.kind !== "goods")
                continue;
            const bad = this.stock.receiveProblem({ sku: l.sku, wh: l.wh, unitCost: l.price, ...x });
            if (bad)
                return { ok: false, why: bad };
            for (const k of x.serials ?? []) {
                const id = `${l.sku}|${k.trim()}`;
                if (named.has(id))
                    return { ok: false, why: "wh_why_serial_twice" };
                named.add(id);
            }
        }
        const service = lines.every((x) => o.lines[x.line].kind === "service"), no = this.next(service ? "SES" : "GRN"), day = this.today(), done = [];
        for (const x of lines) {
            const l = o.lines[x.line];
            if (l.kind === "goods") {
                const s = this.stock.receive({ sku: l.sku, wh: l.wh, qty: x.qty, unitCost: l.price, ref: no, day, ...(x.lot ? { lot: x.lot } : {}), ...(x.expiry ? { expiry: x.expiry } : {}), ...(x.serials?.length ? { serials: x.serials } : {}), ...(x.bin ? { bin: x.bin } : {}) });
                if (!s.ok)
                    return { ok: false, why: s.why ?? "acl_why_state" };
            }
            l.received += x.qty;
            done.push({ line: x.line, qty: x.qty, value: mulDiv(x.qty, l.price, 1000) });
        }
        for (const [i, qty] of sum) { // the books take each line once, whatever lots it came in
            const l = o.lines[i], b = this.books.addReceipt({ number: no, order: po, item: l.item, qty, date: day, by, ...(l.kind === "service" ? { account: l.account } : {}) });
            if (!b.ok)
                return { ok: false, why: b.why ?? "acl_why_state" };
        }
        this.receipts.push({ no, po, day, by, lines: done, back: false, reason: "" });
        o.state = o.lines.every((l) => l.received - l.returned >= l.qty) ? "received" : "part_received";
        return { ok: true, id: no };
    }
    /** Goods sent back to the supplier before their bill: off stock and off what is owed, at the order's price. */
    sendBack(po, line, qty, reason, by, pick = {}) {
        const o = this.po(po), l = o?.lines[line];
        if (!o || !l)
            return { ok: false, why: "acl_why_state" };
        if (!reason.trim())
            return { ok: false, why: "so_why_reason" };
        if (!Number.isInteger(qty) || qty <= 0 || qty > l.received - l.returned)
            return { ok: false, why: "pr_why_more_than_received" };
        if (l.kind === "goods" && this.stock.item(l.sku)?.tracking === "serial" && !pick.serials?.length)
            return { ok: false, why: "wh_why_serials" }; // which units go back is never guessed
        const no = this.next("RTS"), day = this.today();
        if (l.kind === "goods") {
            const s = this.stock.sendBack({ sku: l.sku, wh: l.wh, qty, unitCost: l.price, ref: no, day, ...pick });
            if (!s.ok)
                return { ok: false, why: s.why ?? "acl_why_state" };
        }
        const b = this.books.returnReceipt({ number: no, order: po, item: l.item, qty, date: day, by, ...(l.kind === "service" ? { account: l.account } : {}) });
        if (!b.ok)
            return { ok: false, why: b.why ?? "acl_why_state" };
        l.returned += qty;
        this.receipts.push({ no, po, day, by, lines: [{ line, qty, value: mulDiv(qty, l.price, 1000) }], back: true, reason: reason.trim() });
        o.state = l.received - l.returned >= l.qty && o.lines.every((x) => x.received - x.returned >= x.qty) ? "received" : "part_received";
        return { ok: true, id: no };
    }
    cancel(po, who) {
        const o = this.po(po);
        if (!o || o.lines.some((l) => l.received > 0))
            return { ok: false, why: "acl_why_state" };
        if (!["owner", "manager"].includes(this.role(who)))
            return { ok: false, why: "pr_why_role" };
        o.state = "cancelled";
        return { ok: true, id: po };
    }
    /** The trail of one request: request, order, receipts and returns, each naming the one before. */
    trail(no) {
        const r = this.req(no);
        if (!r)
            return [];
        const out = [{ kind: "request", no: r.no, from: null, day: r.day }];
        const o = r.po ? this.po(r.po) : undefined;
        if (o) {
            out.push({ kind: "order", no: o.no, from: r.no, day: o.day });
            for (const x of this.receipts.filter((y) => y.po === o.no))
                out.push({ kind: x.back ? "sent_back" : "received", no: x.no, from: o.no, day: x.day });
        }
        return out;
    }
}
