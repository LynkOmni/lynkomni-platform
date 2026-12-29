export const RESTAURANT_TABS = ["home", "tables", "kitchen", "chats", "business"];
export const KITCHEN_WITHOUT_SCREEN = "printed_tickets";
export function restaurantLimits(e) {
    return { tables: e.tables ?? null, kitchenScreens: e.kitchen_screens === undefined ? 0 : e.kitchen_screens, splitBills: !!e.split_bills, tips: !!e.tips, tableQrOrdering: !!e.table_qr_ordering, centralMenu: !!e.central_menu };
}
export const mayOpenTable = (l, openNow) => l.tables === null || openNow < l.tables;
export const kitchenOutput = (l) => (l.kitchenScreens === 0 ? KITCHEN_WITHOUT_SCREEN : "screen");
export const tipShareForLynkOmni = (_amount) => 0; // always zero
export const splitNeedsAtLeast = 2; // one bill is an ordinary sale
export const tableQrPath = (username, table) => `shop.lynkomni.com/${username}/tables/${table}`;
/** Open kitchen lines in the order they were sent. */
export const kitchenQueue = (lines) => lines.filter((l) => !l.ready);
/** A table closes only when every kitchen line of its orders is ready. */
export const mayCloseTable = (lines, orderIds) => lines.every((l) => !orderIds.has(l.orderId) || l.ready);
// ---- N8 delivery and pickup
export const DELIVERY_STATES = ["sent", "accepted", "picked_up", "delivered", "failed"];
export const PROOFS = ["code", "photo"]; // never a photo of a person
/** The higher of LynkPOS or LynkCart decides (null = unlimited). */
export function deliveryEntitlement(pos, checkout) {
    const higher = (a, b) => (a === null || a === undefined || b === null || b === undefined ? null : Math.max(a, b));
    return { partnerDeliveriesPerMonth: higher(pos.partner_deliveries_per_month, checkout.partner_deliveries_per_month), ownRiders: higher(pos.own_riders, checkout.own_riders), routing: !!(pos.delivery_routing || checkout.delivery_routing) };
}
/** Several partners, cheapest or fastest, only where the plan routes; otherwise the first partner's quote. */
export function pickQuotes(quotes, routing, prefer = "cheapest") {
    if (!routing)
        return quotes.slice(0, 1);
    return [...quotes].sort((a, b) => (prefer === "cheapest" ? a.price - b.price : a.etaS - b.etaS));
}
export const mayRequestPartnerDelivery = (usedThisMonth, e) => e.partnerDeliveriesPerMonth === null || usedThisMonth < e.partnerDeliveriesPerMonth;
export const mayAddRider = (haveRiders, e) => e.ownRiders === null || haveRiders < e.ownRiders;
/** What the device may do to a delivery: own riders record steps offline; a partner reports its own. */
export const nextDeliveryStep = (state) => (state === "accepted" ? "picked_up" : state === "picked_up" ? "delivered" : null);
export const DELIVERY_SHARE_BPS = 1000; // of the delivery fee, only on deliveries LynkOmni matched; an assumption until contracts (billing SERVICE_FEES delivery_share_bps)
/** LynkOmni's share of one delivery fee in whole minor units, rounded down; 0 on the seller's own or outside delivery. */
export const lynkomniShareCents = (feeCents, matched = true) => (matched ? Math.floor((feeCents * DELIVERY_SHARE_BPS) / 10_000) : 0);
// ---- N11 buy together: no pooled money
export const mayOpenGroup = (tier) => tier === "pro" || tier === "max";
export const groupOutcome = (total, target) => (total >= target ? "reached" : "failed");
export const chargedWhen = (outcome) => outcome === "reached"; // each shop pays the supplier for its own part; short means nobody pays
