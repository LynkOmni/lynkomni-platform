/** LynkChat joined with LynkOmni's other services (CHAT, locked 25 December 2026). LynkChat works alone; these small doors connect its
 *  engines to the real ones when a business has them, and each service keeps its own records and rules. Only types are brought in, so
 *  LynkChat never carries another product: LynkStock's holds take the pieces of a shared basket, LynkInv's refund is the one the chat
 *  mirrors, and LynkCRM's yes to offers and its own way to erase a person are the ones LynkChat follows. */
import type { Agreements, DeStock, RefundMirror } from "./chatdeal.js";
import type { LiveShared } from "./chatgroup.js";
import type { Senders, TrPlace } from "./chattrust.js";
import type { CwRes } from "./chatreach.js";
import type { LiveStock } from "./stocklive.js";
import type { LiveInvoices, IvWay, Rate } from "./invlive.js";
import type { LiveCRM } from "./crmlive.js";
import type { LiveReach } from "./chatreach.js";
import type { LiveInbox } from "./inboxlive.js";
import type { LiveService } from "./servicelive.js";
import type { LiveSuppliers } from "./suplive.js";
import type { LiveWorkforce } from "./workforcelive.js";
import type { SideThreads, Branch } from "./chatteam.js";
import type { SharedBaskets } from "./chatdeal.js";
import type { Devices } from "./chattrust.js";
import type { CaArticles, CaCard } from "./chatassist.js";
import type { ExactAnswer } from "./chatexact.js";
import type { LiveDev } from "./devlive.js";
import type { DeDoor } from "./chatdeal.js";
import type { LiveHotel } from "./hotellive.js";
import type { BkAsk, LiveBooking } from "./booklive.js";
import type { AvTimes } from "./chatadvice.js";
import type { ApListed, ApServer } from "./chatapps.js";
import type { LiveHub } from "./hublive.js";
import type { DsJob, LiveDispatch } from "./dispatchlive.js";
import type { LiveMed } from "./medcare.js";
import type { LiveSchool } from "./schoollive.js";
import type { LookDesk } from "./lookreview.js";
import type { TrStrict } from "./chattrust.js";
import type { LiveLeads } from "./leadlive.js";
import type { LiveSales } from "./saleslive.js";
import type { SaRoad, SaQuote } from "./chatsale.js";

/** LynkStock counts whole thousandths of a unit; a basket counts whole pieces. A hold is taken for every line or for none. */
export function cdStock(st: LiveStock, wh: string, prices: (sku: string) => number | null, today: () => string): DeStock {
  const holds = new Map<string, string[]>(), free = (sku: string): number => Math.floor(Math.max(0, st.usable(sku, wh, today())) / 1000);
  return { price: prices, free,
    take(key, lines) { if (holds.has(key)) return true; if (lines.some((l) => free(l.sku) < l.quantity)) return false; const ids = lines.map((l) => st.hold({ ref: key, sku: l.sku, wh, qty: l.quantity * 1000, day: today() }).id!); holds.set(key, ids); return true; },
    give(key) { for (const id of holds.get(key) ?? []) st.release(id, today()); holds.delete(key); } };
}
/** A refund asked for in the chat is LynkInv's own refund; its confirmation, and nothing else, moves the step the customer sees. */
export function cdRefund(inv: LiveInvoices, m: RefundMirror): { ask(customer: string, currency: string, amount: number, way: IvWay, at: number): CwRes; confirm(id: string, yes: boolean, by: string, at: number): CwRes } {
  return {
    ask(customer, currency, amount, way, at) { const r = inv.refund(customer, currency, amount, way); if (!r.ok) return { ok: false, why: r.why! }; m.ask(r.id!, amount, currency, at); return m.partner(r.id!, { ref: `${r.id}:sent`, step: "sent_to_partner", amount: 0, at }).ok ? { ok: true, id: r.id! } : { ok: false, why: "mirror" }; },
    confirm(id, yes, by, at) { const r = inv.confirmRefund(id, yes, by); if (!r.ok) return { ok: false, why: r.why! }; return m.partner(id, { ref: `${id}:end`, step: yes ? "returned" : "refused", amount: m.all.get(id)!.asked, at }); },
  };
}
/** People in LynkCRM with a yes to marketing on chat may get offers here; a no there is a no here. Returns how many said yes. */
export function cdYes(crm: LiveCRM, s: Senders, business: string, zone: (tz: string) => string, at: number): number {
  let n = 0; for (const c of crm.liveContacts()) { if (!s.people.has(c.id)) s.person({ person: c.id, zone: zone(c.tz) }, at); const yes = c.consents.length > 0 && crm.mayContact(c.id, "chat", true);   // nobody asked is nobody who said yes
    s.follow(c.id, business, "offers", yes); if (yes) n++; } return n;
}
/** LynkCRM's record of a person as one of the places "What does this business know about me?" reads and deletes from, by LynkCRM's own rule. */
export const cdCrmPlace = (crm: LiveCRM, business: string, who: string, keep: (id: string) => "law" | "open_order" | null = () => null): TrPlace => ({
  name: "lynkcrm", list: (p) => { const c = crm.contact(p); return c && !c.gone ? [{ id: c.id, business, kind: "contact", at: Date.parse(c.created) / 60_000, keep: keep(c.id) }] : []; },
  remove: (p, ids) => (ids.includes(p) && crm.eraseContact(p, who).ok ? 1 : 0),
});
/** The price both sides said yes to becomes LynkInv's own invoice, once, in the card's currency. The card's price is for everything on the
 *  card, so it is one line; no yes, or a yes that came too late, means no invoice. rate is needed only for a currency other than the books'. */
export function cdAgreed(inv: LiveInvoices, A: Agreements): (id: string, customer: string, by: string, at: number, o?: { tax_bp?: number; rate?: Rate }) => CwRes {
  const done = new Map<string, string>();
  return (id, customer, by, at, o = {}) => {
    const had = done.get(id); if (had) return { ok: true, id: had }; const price = A.price(id, at), a = A.all.get(id); if (price === null || !a) return { ok: false, why: "not_agreed" };
    const t = a.versions.at(-1)!.terms, d = inv.draft({ customer, currency: t.currency, ref: id, lines: [{ text: `${t.quantity} × ${t.what}`, qty: 1000, unit: price, tax_bp: o.tax_bp ?? 0 }], ...(o.rate ? { rate: o.rate } : {}) }, by); if (!d.ok) return { ok: false, why: d.why! };
    const r = inv.issue(d.id!, by); if (!r.ok) { inv.dropDraft(d.id!); return { ok: false, why: r.why! }; } done.set(id, d.id!); return { ok: true, id: d.id! };
  };
}
/** A shared order is one invoice in LynkInv; each person's part is its own payment, and only the provider's yes makes it paid in the chat. */
export function cdShared(inv: LiveInvoices, S: LiveShared, delivery = "Delivery"): { bill(chat: string, customer: string, by: string): CwRes; pay(chat: string, person: string, way: IvWay, by: string): CwRes; answer(receipt: string, yes: boolean, by: string): CwRes } {
  const bills = new Map<string, { no: string; customer: string; currency: string }>(), waits = new Map<string, { chat: string; person: string; amount: number }>();
  return {
    bill(chat, customer, by) {
      const c = S.chats.get(chat), had = bills.get(chat); if (had) return { ok: true, id: had.no }; if (!c?.frozen) return { ok: false, why: "not_agreed" };
      const items = S.basket(chat), rest = c.frozen.reduce((s, x) => s + x.owes, 0) - items.reduce((s, x) => s + x.total, 0), lines = [...items.map((x) => ({ text: `${x.quantity} × ${x.sku}`, qty: 1000, unit: x.total, tax_bp: 0 })), ...(rest ? [{ text: delivery, qty: 1000, unit: rest, tax_bp: 0 }] : [])];
      const d = inv.draft({ customer, currency: c.currency, ref: c.record, lines }, by); if (!d.ok) return { ok: false, why: d.why! }; const r = inv.issue(d.id!, by); if (!r.ok) { inv.dropDraft(d.id!); return { ok: false, why: r.why! }; } if (r.id === "awaiting_approval") return { ok: false, why: "approval" };
      bills.set(chat, { no: r.id!, customer, currency: c.currency }); return { ok: true, id: r.id! };
    },
    pay(chat, person, way, by) {
      const b = bills.get(chat), owes = S.stillOwed(chat).find((x) => x.person === person)?.owes ?? 0; if (!b || owes <= 0) return { ok: false, why: "nothing_owed" }; for (const w of waits.values()) if (w.chat === chat && w.person === person) return { ok: false, why: "waiting" };
      const r = inv.receive({ customer: b.customer, currency: b.currency, amount: owes, way, ref: `${chat}:${person}`, invoices: [b.no] }, by); if (!r.ok) return { ok: false, why: r.why! }; if (way === "cash") return S.paid(chat, person, owes, r.id!); waits.set(r.id!, { chat, person, amount: owes }); return { ok: true, id: r.id! };
    },
    answer(receipt, yes, by) { const w = waits.get(receipt); if (!w) return { ok: false, why: "missing" }; const r = inv.confirmReceipt(receipt, yes, by); if (!r.ok) return { ok: false, why: r.why! }; waits.delete(receipt); return yes ? S.paid(w.chat, w.person, w.amount, receipt) : { ok: true }; },
  };
}
/** What a shop can truly offer on a request: only what it sells and has on its shelf today, at its own price. */
export const cdOffer = (stock: DeStock, items: readonly { sku: string; quantity: number }[]): { sku: string; price: number; quantity: number }[] => items.flatMap((i) => { const price = stock.price(i.sku), quantity = Math.min(i.quantity, stock.free(i.sku)); return price === null || quantity < 1 ? [] : [{ sku: i.sku, price, quantity }]; });

/** Orders from basic phones: each takes its pieces from LynkStock and becomes one LynkInv invoice at the price that was read aloud. What
 *  the shelf no longer has is not billed; it is named, so a person calls back. Asked twice, done once. */
export function cdPhone(R: LiveReach, stock: DeStock, inv: LiveInvoices, customer: (phone: string) => string, by: string): { bill(order: string): CwRes; cash(order: string, given: number): CwRes & { change?: number } } {
  const bills = new Map<string, string>();
  return {
    bill(order) {
      const had = bills.get(order), o = R.orders.find((x) => x.id === order); if (had) return { ok: true, id: had }; if (!o) return { ok: false, why: "order" };
      if (!stock.take(order, [{ sku: o.item, quantity: o.quantity }])) return { ok: false, why: "short" };
      const d = inv.draft({ customer: customer(o.phone), currency: o.currency, ref: order, lines: [{ text: o.item, qty: o.quantity * 1000, unit: o.total / o.quantity, tax_bp: 0 }] }, by); if (!d.ok) { stock.give(order); return { ok: false, why: d.why! }; }
      const r = inv.issue(d.id!, by); if (!r.ok) { inv.dropDraft(d.id!); stock.give(order); return { ok: false, why: r.why! }; } bills.set(order, d.id!); return { ok: true, id: d.id! };
    },
    /** Cash handed over: LynkInv books exactly what the order costs, never the note that was given; the change is told. */
    cash(order, given) { const o = R.orders.find((x) => x.id === order), i = inv.invoices.find((x) => x.id === bills.get(order)); if (!o || !i?.no) return { ok: false, why: "order" }; const c = R.cash(order, given); if (!c.ok) return c; const r = inv.receive({ customer: i.customer, currency: o.currency, amount: o.total, way: "cash" as IvWay, ref: order, invoices: [i.no] }, by); return r.ok ? { ok: true, change: c.change! } : { ok: false, why: r.why! }; },
  };
}
/** A problem told by picture becomes one LynkCRM case, sent to someone with the skill for that picture. */
export function cdCare(R: LiveReach, desk: LiveService): (phone: string, order: string, picture: "wrong_item" | "broken" | "not_arrived", at: number, ref: string) => CwRes {
  const done = new Map<string, string>();
  return (phone, order, picture, at, ref) => {
    const p = R.problem(phone, order, picture, "care", at, ref); if (!p.ok) return p; const had = done.get(p.conv!); if (had) return { ok: true, id: had };
    if (!desk.customers.some((c) => c.id === phone)) desk.addCustomer({ id: phone, org: phone, entitlement: "standard", calendar: desk.calendars[0]!.id }); if (!desk.categories.some((c) => c.id === picture)) desk.addCategory({ id: picture, skills: [picture], rootCause: false });
    const c = desk.open({ conv: p.conv!, category: picture, priority: "high", severity: "sev3", at }); if (!c.ok) return { ok: false, why: c.why! }; done.set(p.conv!, c.id!); return { ok: true, id: c.id! };
  };
}
/** What LynkInv knows about a payment someone says they made: true once the provider confirmed it and nothing is open, false while it did
 *  not, null when there is no bill at all. The scam shield reads this, never the words. */
export function cdPaid(inv: LiveInvoices, customer: string, currency: string): boolean | null { const bills = inv.statusFor(customer).filter((i) => i.currency === currency); return bills.length ? inv.owed(customer, currency) === 0 && inv.receipts.some((r) => r.customer === customer && r.currency === currency && r.state === "confirmed") : null; }
/** Does a message about a bill say exactly what LynkInv says: its number, its total and its day? Money and dates in any language's way of writing. check is ts/src/chatexact.ts checkMeaning, handed in. */
export function cdBillSays(inv: LiveInvoices, no: string, text: string, lang: string, check: (original: string, from: string, said: string, to: string, kept: readonly string[]) => ExactAnswer, decimals = 2): ExactAnswer | null {
  const i = inv.invoices.find((x) => x.no === no); if (!i?.due) return null; const s = String(i.total).padStart(decimals + 1, "0"), total = decimals ? `${s.slice(0, -decimals)}.${s.slice(-decimals)}` : s; return check(`${no}: ${total}, ${i.due}`, "en", text, lang, [no]);
}
/** Side threads only with suppliers LynkStock has approved; one that is blocked later reads and writes nothing more. */
export function cdSuppliers(sup: LiveSuppliers, S: SideThreads): { open(conv: string, supplier: string): CwRes; reply(thread: string, supplier: string, by: string, text: string, at: number, file?: string | null): CwRes; view(supplier: string): ReturnType<SideThreads["forSupplier"]> } {
  const id = (key: string): string | null => (sup.mayOrder(key) === null ? sup.find(key)!.id : null);
  return { open(conv, key) { const x = id(key); return x ? S.open(conv, { kind: "supplier", id: x }) : { ok: false, why: "not_approved" }; }, reply(thread, key, by, text, at, file = null) { const x = id(key); return x ? S.write(thread, { kind: "supplier", id: x }, by, text, at, file) : { ok: false, why: "not_approved" }; }, view(key) { const x = id(key); return x ? S.forSupplier(x) : []; } };
}
/** The assistant's answers as LynkCRM's approved public articles say them today; a language whose translation is older than the article is left out. */
export function cdArticles(art: CaArticles, cards: readonly CaCard[]): { cards: CaCard[]; behind: { card: string; lang: string }[] } {
  const behind: { card: string; lang: string }[] = [], out: CaCard[] = [];
  for (const c of cards) { if (!c.article) { out.push(c); continue; } const texts: CaCard["texts"] = {}; let n = c.article.n; for (const [l, x] of Object.entries(c.texts)) { const a = art.current(c.article.id, l); if (a) { texts[l] = { ask: [...x.ask], answer: a.text }; n = a.n; } else behind.push({ card: c.id, lang: l }); } if (Object.keys(texts).length) out.push({ ...c, texts, article: { id: c.article.id, n } }); }
  return { cards: out, behind };
}
/** A branch of the chat as LynkHR sees it on a day: how many of its people work there and are not away. */
export function cdBranch(W: LiveWorkforce, unit: string, o: Omit<Branch, "id" | "people">, day: string): Branch { return { ...o, id: unit, people: [...W.placedOn(day).values()].filter((p) => p.unit === unit && !p.away && !p.ended).length }; }
/** "Is this person really from the shop?" answered by LynkHR: yes only while they work there. */
export const cdWorksHere = (W: LiveWorkforce, person: string, unit: string, day: string): boolean => { const p = W.placed(person, day); return !!p && p.unit === unit && !p.ended; };
/** LynkInv's invoices as one of the places a person's data is kept: bills must be kept by law, so they stay and say why. */
export const cdInvPlace = (inv: LiveInvoices, business: string): TrPlace => ({ name: "lynkinv", list: (p) => inv.invoices.filter((i) => i.customer === p && i.no).map((i) => ({ id: i.no!, business, kind: "invoice", at: Date.parse(i.issued!) / 60_000, keep: "law" as const })), remove: () => 0 });
/** The open chats of a business that closes, each customer's unpaid LynkInv bills on their first chat, so no money is left without a place. */
export function cdClosing(I: LiveInbox, inv: LiveInvoices): { id: string; person: string; lang: string; open: boolean; money: number }[] {
  const seen = new Set<string>(); return I.convs.map((c) => { const open = c.state !== "closed" && c.state !== "solved", first = open && !seen.has(c.customer); if (first) seen.add(c.customer); return { id: c.id, person: c.customer, lang: c.lang, open, money: first ? inv.statusFor(c.customer).reduce((s, i) => s + i.open, 0) : 0 }; });
}
/** A sale that began on one device ends on another: only a device that is still the person's may finish it, the pieces leave LynkStock once and LynkInv bills once. */
export function cdSale(V: Devices, B: SharedBaskets, inv: LiveInvoices): (device: string, conv: string, basket: string, customer: string, currency: string, by: string) => CwRes {
  const done = new Map<string, string>();
  return (device, conv, basket, customer, currency, by) => {
    if (V.goOn(device, conv) === null) return { ok: false, why: "lost" }; const had = done.get(basket); if (had) return { ok: true, id: had }; const s = B.see(basket), a = B.agree(basket, s.rev); if (!a.ok) return { ok: false, why: a.why! };
    const d = inv.draft({ customer, currency, ref: basket, lines: s.lines.map((l) => ({ text: l.sku, qty: l.quantity * 1000, unit: l.price, tax_bp: 0 })) }, by), r = d.ok ? inv.issue(d.id!, by) : d; if (!r.ok) { if (d.id) inv.dropDraft(d.id); B.cancel(basket); return { ok: false, why: r.why! }; } done.set(basket, r.id!); return { ok: true, id: r.id! };
  };
}
/** An outside tool writes through LynkDev's own front door: its key, the business's consent, the pace and the repeat number are LynkDev's
 *  to judge, and only a new, accepted request puts one message into the chat. */
export function cdTool(dev: LiveDev, deliver: (business: string, to: string, text: string) => string | null): (key: string, business: string, m: { id: string; to: string; text: string }) => CwRes & { again?: boolean } {
  return (key, business, m) => { const r = dev.call(key, "chat:messages.write", business, "POST", { conversation: m.to, text: m.text }, m.id); if (r.status >= 400) return { ok: false, why: (r.body as { error: { code: string } }).error.code }; if (r.again) return { ok: true, again: true }; const id = deliver(business, m.to, m.text); return id ? { ok: true, id } : { ok: false, why: "person" }; };
}
/** Answers written without internet that promised a piece: only an answer that was really sent takes it from LynkStock; a held one takes nothing. */
export function cdPromises(desks: readonly { waiting: readonly { ref: string }[]; held: readonly { ref: string }[] }[], stock: DeStock, promised: readonly { answer: string; sku: string; quantity: number }[]): { kept: string[]; none: string[]; short: string[] } {
  const not = new Set(desks.flatMap((d) => [...d.waiting, ...d.held]).map((a) => a.ref)), out = { kept: [] as string[], none: [] as string[], short: [] as string[] }; for (const p of promised) if (not.has(p.answer)) out.none.push(p.answer); else (stock.take(p.answer, [{ sku: p.sku, quantity: p.quantity }]) ? out.kept : out.short).push(p.answer); return out;
}

/** "Move the hotel": every room of a booking or a group goes to the new day in LynkBooking, or none does. The money shown is LynkBooking's
 *  own new price less the old one. who is the guest or company that booked; back is the manager whose rights put a price back when a later step fails. */
export function cdHotelMove(H: LiveHotel, who: string, back: string): DeDoor {
  const B = H.book, done = new Map<string, { id: string; ask: BkAsk; quote: NonNullable<ReturnType<typeof B.get>>["quote"] }[]>(), rooms = (a: Record<string, unknown>): string[] => H.groups.find((g) => g.id === a["group"])?.bookings ?? [String(a["group"])];
  const look = (a: Record<string, unknown>): { ok: boolean; why?: string; cents: number; effect: string } => {
    const no = (why: string): { ok: boolean; why: string; cents: number; effect: string } => ({ ok: false, why, cents: 0, effect: "" }), date = String(a["date"]), want = new Map<string, number>(); let cents = 0, from = "";
    for (const id of rooms(a)) {
      const b = B.get(id); if (!b || b.customer !== who) return no("missing"); if (b.state !== "confirmed") return no("state"); if (B.feeNow(b) > 0) return no("too_late"); if (b.ask.date === date) return no("same"); from = b.ask.date!;
      const q = B.quote(b.service, { ...b.ask, date }); if (typeof q === "string") return no(q); cents += q.total - b.quote.total; const old = new Set(Array.from({ length: b.ask.nights ?? 1 }, (_, i) => day(b.ask.date!, i)));
      for (let i = 0; i < (b.ask.nights ?? 1); i++) { const n = day(date, i); if (!old.has(n)) want.set(`${b.service}|${n}`, (want.get(`${b.service}|${n}`) ?? 0) + 1); }
    }
    for (const [k, n] of want) { const [s = "", d = ""] = k.split("|"); if (H.freeOn(s, d) < n) return no("hotel_full"); } return { ok: true, cents, effect: `${rooms(a).length} × ${from} → ${date}` };
  }, day = (d: string, plus: number): string => new Date(Date.parse(`${d}T00:00:00Z`) + plus * 86_400_000).toISOString().slice(0, 10);
  const putBack = (l: { id: string; ask: BkAsk; quote: NonNullable<ReturnType<typeof B.get>>["quote"] }[]): boolean => l.every((x) => B.change(x.id, x.ask, who).ok && (B.get(x.id)!.quote.total === x.quote.total || B.priceKept(x.id, x.quote, back).ok));
  return { check: look,
    do(key, a) {
      if (done.has(key)) return { ok: true, proof: key }; const l: { id: string; ask: BkAsk; quote: NonNullable<ReturnType<typeof B.get>>["quote"] }[] = [];
      for (const id of rooms(a)) { const b = B.get(id)!, was = { id, ask: { ...b.ask }, quote: b.quote }, r = B.change(id, { date: String(a["date"]) }, who); if (!r.ok) { putBack(l); return { ok: false, why: r.why! }; } l.push(was); } done.set(key, l); return { ok: true, proof: rooms(a).join(",") };
    },
    undo(key) { const l = done.get(key); if (!l) return false; done.delete(key); return putBack(l); } };
}
/** "Tell the driver": the job in LynkMotion ends with its reason and the same trip is asked again for the new time. The driver answers for
 *  themself; the chat says "asked", never "coming". */
export function cdTripMove(J: LiveDispatch, by: string): DeDoor {
  const done = new Map<string, { was: DsJob; now: string }>(), job = (ref: unknown): DsJob | undefined => J.jobs.filter((x) => x.ref === ref).at(-1), again = (j: DsJob, shift: number): { ok: boolean; why?: string; id?: string } => J.add({ ref: j.ref, place: j.place, stay_s: j.stay_s, load: j.load, skills: j.skills, by, ...(j.from !== null ? { from: j.from + shift } : {}), ...(j.to !== null ? { to: j.to + shift } : {}), ...(j.proof ? { proof: j.proof } : {}), ...(j.limit ? { limit: j.limit } : {}) });
  return { check(a) { const j = job(a["ref"]); return j && ["waiting", "offered", "accepted"].includes(j.state) ? { ok: true, cents: 0, effect: `${j.ref} +${String(a["days"])}` } : { ok: false, why: j ? "state" : "missing", cents: 0, effect: "" }; },
    do(key, a) {
      if (done.has(key)) return { ok: true, proof: done.get(key)!.now }; const j = job(a["ref"])!, was = { ...j }, c = J.change(j.id, "cancelled", by, "moved to another day"); if (!c.ok) return { ok: false, why: c.why! };
      const r = again(was, Number(a["days"]) * 86_400); if (!r.ok) return { ok: false, why: r.why! }; if (was.driver) J.offer(r.id!, was.driver, by); done.set(key, { was, now: r.id! }); return { ok: true, proof: r.id! };
    },
    undo(key) { const x = done.get(key); if (!x) return false; done.delete(key); if (!J.change(x.now, "cancelled", by, "put back").ok) return false; const r = again(x.was, 0); if (r.ok && x.was.driver) J.offer(r.id!, x.was.driver, by); return r.ok; } };
}
/** "Put the bill right": an issued bill never changes, so a lower price is one credit note in LynkInv and a higher one a second bill. It runs last, because it cannot be taken back. */
export function cdBillMove(inv: LiveInvoices, by: string): DeDoor {
  const done = new Map<string, string>(); return { check(a) { const i = inv.invoices.find((x) => x.no === a["bill"]), c = Number(a["change"]); return !i ? { ok: false, why: "missing", cents: 0, effect: "" } : c < 0 && -c > inv.open(i) ? { ok: false, why: "paid_bill", cents: 0, effect: "" } : { ok: true, cents: 0, effect: `${i.no} ${c}` }; },
    do(key, a) {
      const had = done.get(key); if (had) return { ok: true, proof: had }; const i = inv.invoices.find((x) => x.no === a["bill"])!, c = Number(a["change"]); if (!c) { done.set(key, i.no!); return { ok: true, proof: i.no! }; }
      const r = c < 0 ? inv.creditNote(i.no!, -c, "The stay was moved", by) : inv.issue(inv.draft({ customer: i.customer, currency: i.currency, lines: [{ text: "The stay was moved", qty: 1000, unit: c, tax_bp: 0 }] }, by).id ?? "", by); if (!r.ok || !r.id) return { ok: false, why: r.why ?? "missing" }; done.set(key, r.id); return { ok: true, proof: r.id };
    } };
}
type CdStrict = (kind: TrStrict, who: string, what?: string) => CwRes;
/** Who reads a clinic's chat: only people LynkMedix lets write in a record; the front desk, the till and everyone else do not. */
export const cdClinic = (med: Pick<LiveMed, "can">, strict: CdStrict) => (who: string, what?: string): CwRes => strict("clinic", med.can(who, "note") ? "care_team" : "other", what);
/** Who reads a school's chat about a learner: the teachers of that learner's own class and the head. A guardian reads only what LynkSchool lets that guardian see of their own child. */
export const cdSchool = (S: LiveSchool, strict: CdStrict) => (who: string, learner: string, what?: string): CwRes => {
  const c = S.cls(S.learner(learner)?.cls ?? ""), mine = !!c && (c.teacher === who || c.subjects.some((x) => x.teacher === who)); if (!mine && S.role(who) === null) return S.view(who, learner) ? { ok: true } : { ok: false, why: "reader" };
  return strict("school", mine ? "class_team" : S.role(who) === "head" ? "lead" : "other", what);
};
/** A name the rules refuse stays refused until a person at LynkOmni has looked (LynkCheck's name desk): "it is really mine" is a question for
 *  them, never a way round. One of LynkOmni's own names is never asked about. */
export function cdNames(desk: LookDesk, known: { name: string; business: string }[]): { ask(business: string, name: string, why: string, at: number): CwRes; after(business: string, name: string): "waiting" | "yours" | "no" } {
  const id = (b: string, n: string): string => `chat:${b}:${n}`; return {
    ask(business, name, why, at) { if (why !== "copies") return { ok: false, why }; const r = desk.tell(id(business, name), "name", "copies", at, "", business); return r ? { ok: false, why: r } : { ok: true, id: id(business, name) }; },
    after(business, name) { const c = desk.cases.get(id(business, name)); if (!c || c.state !== "closed") return "waiting"; if (c.outcome !== "fine") return "no"; if (!known.some((k) => k.business === business && k.name === name)) known.push({ name, business }); return "yours"; } };
}

/** From chat to sale with LynkCRM and LynkInv: the lead is LynkCRM's own (joined to an open one, never doubled), its account and contact are
 *  made once, and the quote and the order are LynkInv's with its prices, approvals and stock. A chat never ticks a consent for anyone. */
export function cdRoad(L: LiveLeads, S: LiveSales): SaRoad {
  const print = (no: string): string => { const q = S.q(no); return q ? S.quoteHash(q) : ""; };
  const STATE: Record<string, SaQuote["state"]> = { issued: "ready", viewed: "ready", accepted: "accepted", converted: "accepted", rejected: "refused", expired: "ended", revised: "ended" };
  return {
    lead: (a, by) => L.capture({ source: "chat", name: a.name, email: a.email, phone: a.phone, country: a.country, language: a.lang, consents: [], note: a.items.map((i) => `${i.quantity} × ${i.what}`).join(", ") }, by),
    quote(lead, a, by) {
      const l = L.leads.find((x) => String(x.n) === lead); if (!l) return { ok: false, why: "missing" };
      if (!l.converted) { const c = L.convert(l.n, by); if (!c.ok) return { ok: false, why: c.why ?? "missing" }; }
      const name = L.crm.account(l.converted!.account)!.name; if (!S.profile(name)) S.setProfile({ name, country: a.country, business: !!l.company });
      const q = S.quote({ customer: name, lines: a.items.map((i) => ({ sku: i.sku, qty: i.quantity * 1000 })), by }); if (!q.ok) return { ok: false, why: q.why ?? "missing" }; S.submit(q.id!); return { ok: true, id: q.id! };
    },
    see: (no) => { const q = S.q(no); return q ? { total: S.quoteNet(q), print: print(no), state: STATE[q.state] ?? "in_review" } : null; },
    yes: (no, seen) => { if (seen !== print(no)) return { ok: false, why: "changed" }; const r = S.respond(no, "accepted"); return r.ok ? { ok: true } : { ok: false, why: r.why === "so_why_expired" ? "ended" : "missing" }; },
    refuse: (no) => ({ ok: S.respond(no, "rejected").ok }),
    order: (no, by) => { const made = S.q(no)?.order, r = made ? { ok: true, id: made } : S.convert(no, by); return r.ok ? { ok: true, id: r.id! } : { ok: false, why: r.why ?? "missing" }; },
  };
}
/** Paid advice in LynkBooking's own calendar (CHAT 61): the adviser is one of its units, and the time is a service with no price of its
 *  own, because the money lives once, in the chat's sale. A time that was lost before the payment came is said so, and all of it is owed back. */
export const cdAdvice = (B: LiveBooking, service: (minutes: number) => string | null, unit: (adviser: string) => string): AvTimes => ({
  hold(adviser, start, minutes, customer) { const id = service(minutes), s = id ? B.service(id) : undefined; if (!s || s.price !== 0) return null; const r = B.hold(s.id, { start: start * 60, minutes, guests: 1, prefer: unit(adviser) }, { customer, source: "own_link" }); return r.ok ? r.id! : null; },
  keep: (place) => B.book(place).ok, free(place) { const b = B.get(place); if (b) B.cancel(place, "customer", b.customer); },
});
/** LynkHub decides which small apps open (CHAT 10): listed, looked at as it stands now, and joined by this business. Anything else is no app. */
export const cdHub = (H: LiveHub, server: (app: string) => ApServer | null): ApListed => (business, app) => { const r = H.row(app), s = server(app); return s && r?.state === "listed" && r.live && H.current(app) && H.inside(app, business) ? { name: r.live.name, server: s } : null; };
