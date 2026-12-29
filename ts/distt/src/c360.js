export const C360_AREAS = ["sales", "marketing", "service", "success", "billing", "usage"];
const freeze = (f) => Object.freeze({ ...f, lines: Object.freeze(f.lines.map((l) => Object.freeze({ ...l, ...(l.words ? { words: Object.freeze([...l.words]) } : {}) }))) });
/** LynkGrow: messages sent, opens, clicks, running journeys and channels left, across the customer's contacts. */
export const c360Marketing = (grow, stamp) => ({ emails }) => {
    const parts = emails.map((e) => grow.summaryFor(e)).filter((x) => !!x);
    if (!parts.length)
        return null;
    const sum = (k) => parts.reduce((a, p) => a + p[k], 0);
    const left = [...new Set(parts.flatMap((p) => p.unsubscribed))].sort();
    return freeze({ area: "marketing", from: "lynkgrow", at: stamp(parts[0].at), lines: [
            { label: "c3_sent", value: sum("sent") }, { label: "c3_opened", value: sum("opened") }, { label: "c3_clicked", value: sum("clicked") },
            { label: "c3_journeys", value: sum("active") }, { label: "c3_left", value: "", words: left.map((ch) => `gr_ch_${ch}`) }
        ] });
};
/** LynkCRM's service desk: open and solved cases for the customer's organisation. */
export const c360Service = (desk, stamp) => ({ name }) => {
    const mine = desk.cases.filter((c) => c.org === name);
    if (!mine.length)
        return null;
    const open = mine.filter((c) => c.state !== "solved" && c.state !== "closed").length;
    return freeze({ area: "service", from: "lynkcrm_service", at: stamp(), lines: [{ label: "c3_cases_open", value: open }, { label: "c3_cases_solved", value: mine.length - open }] });
};
/** Customer success: the health score of each subscription (with its colour word) and seats in use, as usage. */
export const c360Success = (cs, day) => ({ name }) => {
    const subs = cs.subs.filter((s) => s.account === name && s.state === "active");
    if (!subs.length)
        return null;
    const h = subs.map((s) => cs.health(s.id, day()));
    return freeze({ area: "success", from: "lynkcrm_success", at: day(), lines: h.map((x, i) => ({ label: `c3_health_${x.rag}`, value: `${subs[i].id}: ${x.score}` })) });
};
export const c360Usage = (cs, day) => ({ name }) => {
    const subs = cs.subs.filter((s) => s.account === name && s.state === "active");
    const lines = subs.flatMap((s) => { const i = cs.inputs.get(s.id); return i?.activeSeats === null || i?.activeSeats === undefined ? [] : [{ label: "c3_seats", value: `${s.id}: ${i.activeSeats}/${s.seats}` }]; });
    return lines.length ? freeze({ area: "usage", from: "lynkcrm_success", at: day(), lines }) : null;
};
/** LynkInv's quotes, orders and invoices (open amounts in minor units), read through LiveSales' frozen copies. */
export const c360Sales = (status, day) => ({ name }) => {
    const st = status(name);
    if (!st.quotes.length && !st.orders.length && !st.invoices.length)
        return null;
    return freeze({ area: "sales", from: "lynkinv", at: day(), lines: [{ label: "c3_quotes", value: st.quotes.length }, { label: "c3_orders", value: st.orders.length },
            { label: "c3_invoices_open", value: st.invoices.filter((i) => i.open > 0).length }] });
};
/** LynkAcc: what the customer owes in the books (minor units), as read now. */
export const c360Billing = (owed, money, day) => ({ name }) => {
    const v = owed(name);
    return v === null ? null : freeze({ area: "billing", from: "lynkacc", at: day(), lines: [{ label: "c3_owed", value: money(v) }] });
};
/** Every part that has something to show, in the fixed order; a missing door or an empty part is simply left out. */
export function c360(doors, customer) {
    return C360_AREAS.map((a) => doors[a]?.(customer) ?? null).filter((f) => !!f);
}
