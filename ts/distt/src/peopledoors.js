export const pdParcel = (l) => (ref) => { const v = l.receiverView(ref); return v ? { step: v.step === "waiting" ? "prepared" : v.step, state: v.step === "delivered" ? "confirmed" : v.step === "waiting" ? "sent" : "accepted" } : null; };
/** Books for everybody who said yes; null when there is no room any more, and then nobody is told that it is booked. */
export const pdBook = (b, service, ask, customer) => async (v) => { const h = b.hold(service, { ...ask, guests: v.yes.length }, { customer, source: "lynkbooking" }); if (!h.ok || !h.id || !b.book(h.id).ok)
    return null; return { ref: h.id, total: b.get(h.id).quote.total }; };
const PD_BOOK = { held: "sent", asked: "accepted", confirmed: "confirmed", checked_in: "confirmed", cancelled: "failed", no_show: "failed", released: "failed" };
export const pdBooking = (b) => (ref) => { const x = b.get(ref); return x ? { state: PD_BOOK[x.state] ?? "failed" } : null; };
