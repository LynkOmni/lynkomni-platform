/** The doors from friends' cards to LynkOmni's own services (LynkChat for people, piece 4): a parcel is read only as its receiver sees it in
 *  LynkTrace, and a plan is booked in LynkBooking like any other booking. Each service keeps its own rules and records; the chat keeps a number. */
import type { TgrDoor, TgrState, TgrView } from "./peopletogether.js";

interface PdTrace { receiverView(shipment: string): { step: string; delivered: number; pieces: number } | null }
export const pdParcel = (l: PdTrace): TgrDoor["parcel"] => (ref) => { const v = l.receiverView(ref); return v ? { step: v.step === "waiting" ? "prepared" : v.step, state: v.step === "delivered" ? "confirmed" : v.step === "waiting" ? "sent" : "accepted" } : null; };

interface PdBook { hold(service: string, a: { guests: number } & Record<string, unknown>, x: { customer: string; source: "lynkbooking" }): { ok: boolean; id?: string; why?: string }; book(id: string): { ok: boolean; why?: string }; get(id: string): { state: string; quote: { total: number } } | undefined }
/** Books for everybody who said yes; null when there is no room any more, and then nobody is told that it is booked. */
export const pdBook = (b: PdBook, service: string, ask: Record<string, unknown>, customer: string) => async (v: TgrView): Promise<{ ref: string; total: number } | null> => { const h = b.hold(service, { ...ask, guests: v.yes.length }, { customer, source: "lynkbooking" }); if (!h.ok || !h.id || !b.book(h.id).ok) return null; return { ref: h.id, total: b.get(h.id)!.quote.total }; };
const PD_BOOK: Readonly<Record<string, TgrState>> = { held: "sent", asked: "accepted", confirmed: "confirmed", checked_in: "confirmed", cancelled: "failed", no_show: "failed", released: "failed" };
export const pdBooking = (b: PdBook): TgrDoor["booking"] => (ref) => { const x = b.get(ref); return x ? { state: PD_BOOK[x.state] ?? "failed" } : null; };
