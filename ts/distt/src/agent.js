/** Agent point mode rules (TypeScript port of merchant/agent.py, build section 3). The device only asks; the cloud alone writes the
 *  partner's answer. A request is "sent" until the partner confirms or fails it; cash changes hands only on "confirmed". Agent,
 *  collection and partner-finance services are online only and never queued. No browser or Node APIs. */
export const AGENT_SERVICES = ["cash_withdrawal", "cash_deposit", "money_transfer", "airtime_data", "bills", "tickets", "government_payment", "remittance"];
export const COLLECTION_KINDS = ["loan_repayment", "insurance_premium", "voucher", "pickup"];
export const FINANCE_PRODUCTS = ["savings", "loan", "pay_later", "insurance"];
export const AGENT_STATES = ["sent", "confirmed", "failed"]; // never "queued": offline, an agent service never starts
export const FAIL_REASONS = ["partner_declined", "limit_exceeded", "identity_check_failed", "timeout", "insufficient_float", "cancelled_by_customer", "provider_error", "other"];
export const LOW_FLOAT_RATIO = 0.2;
export const AGENT_TABS = ["home", "services", "float", "chats", "business"];
/** The service flow on the device (blueprint 42 I). */
export const SERVICE_FLOW = ["number", "amount", "fee_and_commission", "limit_check", "partner_identity_check", "send", "answer", "cash_or_receipt"];
export const mayHandOverCash = (state) => state === "confirmed";
export const mayStart = (online) => online;
/** The partner's and the country pack's limits combine to the stricter one, shown before each request. */
export function combinedLimits(partner, pack) {
    return { per_transaction: Math.min(partner.per_transaction, pack?.per_transaction ?? Infinity), per_day: Math.min(partner.per_day, pack?.per_day ?? Infinity) };
}
/** Before sending: is the amount within what the partner and the pack allow today? */
export function limitCheck(amount, usedToday, limits) {
    return amount > limits.per_transaction || usedToday + amount > limits.per_day ? "limit_exceeded" : "ok";
}
/** Commission the partner pays, in basis points of the amount (the partner's figure wins when it answers). */
export const commission = (amount, bps) => Math.floor((amount * bps) / 10_000);
/** S2: the float at a partner is low when under a fifth of a usual day's need. */
export const lowFloat = (balance, usualDailyNeed) => usualDailyNeed > 0 && balance < usualDailyNeed * LOW_FLOAT_RATIO;
/** Days of float left at the usual pace: an estimate, labelled so on screen. */
export const floatForecastDays = (balance, usualDailyNeed) => (usualDailyNeed === 0 ? null : balance / usualDailyNeed);
/** Cash checks at day start, day end and handover never block: the difference is a fact for the owner. */
export const cashDifference = (counted, expected) => counted - expected;
/** S12: match what the partner reports against what the cloud recorded; every difference is its own flag. */
export function matchStatement(ours, rows) {
    let matched = 0, total = 0;
    const mismatches = [];
    const seen = new Set();
    for (const r of rows) {
        seen.add(r.request_id);
        if (ours[r.request_id] === r.commission) {
            matched += 1;
            total += r.commission;
        }
        else
            mismatches.push(r.request_id);
    }
    for (const id of Object.keys(ours))
        if (!seen.has(id))
            mismatches.push(id);
    return { matched, total, mismatches };
}
/** How many partners an agent point may hold and how many outlets it may run (null = unlimited), from the plan. */
export const mayAddPartner = (limit, have) => limit === null || limit === undefined || have < limit;
