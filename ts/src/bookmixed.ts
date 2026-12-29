/** One order of many services on LynkBooking's customer page (section 8; blueprint 64 and the tasks BKG-21 to BKG-23): a sentence such as "a room near the clinic on
 *  Friday and a taxi" becomes one order. Each part shows what was understood and one real, free choice that never overlaps another part; the person changes it or takes
 *  it out, pays once, and every part has its own ticket and rule. A part that cannot be kept goes back in full while the others stay, and the one free instead is only
 *  booked after a yes. On ts/src/bookmix.ts and ts/src/bookfind.ts; the bookings are LynkBooking's own, so each opens as an ordinary ticket. */
import { bcWords } from "./bookcust.js";
import type { BfListing, BfRow, BfSvc, LiveFind } from "./bookfind.js";
import { BOOKFIND } from "./bookfind.generated.js";
import { bfOrder, bfService } from "./bookfind.js";
import { bkAt, bkDate } from "./booklive.js";
import { MxOrder, mxRead } from "./bookmix.js";
import { MpPart } from "./bookmore.js";
import type { MpAsked, MpHost, MpOrder } from "./bookmore.js";
import { locDistanceM } from "./location.js";

interface XdRow { svc: BfSvc; date: string; guests: number; nights: number; near: BfSvc | ""; cheap: boolean; /** The person's own pick, as listing and time. */ pick: string }
interface XdPart { id: string; listing: string; row: XdRow }
interface XdOrder { x: MxOrder; parts: XdPart[]; instead: Map<string, BfRow>; owing: number; /** Kept from a suggested trip: leaving the page gives nothing up. */ kept: boolean }
const XD = BOOKFIND.mix, XD_GAP = BOOKFIND.trip.gap_min * 60;
const xdKey = (r: Pick<BfRow, "listing" | "from">): string => `${r.listing.id}~${r.from}`;

export class MixPart extends MpPart<{ at: string; id: string; why: string; did: string; open: string; rows: XdRow[] }> {
  S = { at: "list", id: "", why: "", did: "", open: "", rows: [] as XdRow[] };
  private of = new Map<string, XdOrder>();
  constructor(h: MpHost) { super(h, ["mix"]); }
  private get F(): LiveFind { return this.h.find!(); }
  private sold(svc: string): boolean { return this.F.listings.some((l) => l.svc === svc && this.may(l)); }
  /** Only what is checked, open here and in the currency that is paid in. */
  private may(l: BfListing): boolean { const s = this.F.book.service(l.service); return l.checked && !!s && s.currency === this.h.currency() && (l.source === "direct" || (this.h.open?.(l.svc) ?? false)); }
  /** True when the sentence holds two services or more: then it is one order, and this part shows it. */
  read(text: string): boolean {
    const k = this.k, l = mxRead(text, { ...bcWords(k, this.today(), this.h.currency(), 2), near: this.w("bc_w_near"), cheap: this.w("bc_w_cheap"), joins: this.w("bc_w_joins") });
    const rows = l.filter((x, i) => l.findIndex((y) => y.svc === x.svc) === i).slice(0, BOOKFIND.plan.parts_max); if (rows.length < 2) return false;
    Object.assign(this.S, { at: "list", id: "", why: "", did: "", open: "", rows: rows.map((x): XdRow => ({ svc: x.svc, date: x.date || this.today(), guests: x.guests ?? 1, nights: x.nights ?? 1, near: x.near, cheap: x.cheapest, pick: "" })) }); return true;
  }
  private w(key: string): string[] { return this.t(key).split(/[,،、，፣]/).map((x) => x.trim()).filter(Boolean); }
  start(): void { Object.assign(this.S, { at: "list", id: "", open: "", why: "", did: "" }); }
  private spot(svc: BfSvc | ""): BfListing | undefined { return svc ? this.F.listings.filter((l) => l.svc === svc && this.may(l) && l.at).sort((a, b) => (a.metres ?? Infinity) - (b.metres ?? Infinity))[0] : undefined; }
  private far(l: BfListing, near: BfSvc | ""): number | null { const p = this.spot(near); return p?.at && l.at ? Math.round(locDistanceM([p.at[0], p.at[1]], [l.at[0], l.at[1]])) : null; }
  /** Real, free choices for one part, the best first: one time of each business, by day, never at the same time as `beside`. */
  private choices(r: XdRow, beside: readonly BfRow[]): BfRow[] {
    const found = this.F.find({ svc: r.svc, date: r.date, nights: r.nights, guests: r.guests, max: null, needs: [], sort: r.cheap ? "price" : "best" }), nights = (l: BfListing): boolean => bfService(l.svc)!.way === "nights";
    const clash = (x: { from: number; to: number }, l: BfListing): boolean => !nights(l) && beside.some((p) => !nights(p.listing) && x.from < p.to + XD_GAP && p.from < x.to + XD_GAP);
    const day = (x: { from: number }, l: BfListing, date: string): boolean => { const z = this.F.book.zone(this.F.book.service(l.service)!); return nights(l) || (x.from >= bkAt(date, BOOKFIND.plan.day_from_min, z) && x.from <= bkAt(date, BOOKFIND.plan.day_to_min, z)); };
    const rows = [...found.rows, ...found.paid].filter((x) => this.may(x.listing)).sort((a, b) => bfOrder(a, b, r.cheap ? "price" : "best")), d = (x: BfRow): number => this.far(x.listing, r.near) ?? Infinity;
    const ring = (x: BfRow): number => { const i = BOOKFIND.find.near_m.findIndex((m) => d(x) <= m); return i < 0 ? BOOKFIND.find.near_m.length : i; };   // "near" comes first, then the price inside the same distance
    if (r.near) rows.sort((a, b) => Number(a.other_day) - Number(b.other_day) || ring(a) - ring(b) || (r.cheap ? a.quote.total - b.quote.total : 0) || d(a) - d(b));
    return rows.flatMap((x) => { const l = this.F.times(x.listing, x.date, r).filter((y) => !clash(y, x.listing)), y = l.find((z) => day(z, x.listing, x.date)) ?? l[0]; return y ? [{ ...x, ...y }] : []; });
  }
  /** The choice of every part, one after the other, so that none overlaps an earlier one. */
  private chosen(): (BfRow | null)[] {
    const out: (BfRow | null)[] = [];
    for (const r of this.S.rows) { const l = this.choices(r, out.filter((x): x is BfRow => !!x)), mine = l.find((x) => xdKey(x) === r.pick); out.push(mine ?? l[0] ?? null); } return out;
  }
  html(): string { const o = this.S.at === "order" ? this.orders.get(this.S.id) : undefined; return o ? this.orderHtml(o) : this.listHtml(); }
  private line(r: XdRow, x: BfRow, least = 0): string[] {
    const m = this.far(x.listing, r.near), p = this.spot(r.near), n = bfService(r.svc)!.way === "nights";
    return [n ? `${this.date(x.date)} · ${this.t("bc_nights")}: ${this.num(r.nights)}` : this.when(x.from), `${this.t("bc_people")}: ${this.num(r.guests)}`, ...(m !== null && p ? [this.t("bc_a_near", { place: p.name, n: this.num(m) })] : []), ...(least && x.quote.total === least ? [this.t("bc_o_price")] : []), ...(x.other_day ? [this.t("bc_other_day", { date: this.date(x.date) })] : [])];
  }
  private listHtml(): string {
    const S = this.S, got = this.chosen(), total = got.reduce((n, x) => n + (x?.quote.total ?? 0), 0), whole = got.length > 0 && got.every((x) => x);
    const add = BOOKFIND.services.filter((s) => !S.rows.some((r) => r.svc === s.id) && this.sold(s.id)).map((s): [string, string] => [s.id, this.t(`bc_s_${s.id}`)]);
    const cards = S.rows.map((r, i) => {
      const x = got[i] ?? null, open = S.open === `row:${i}`, name = this.t(`bc_s_${r.svc}`);
      const form = open ? this.form(this.days(`day${i}`, r.date, 21), this.count(`guests${i}`, this.t("bc_people"), r.guests, BOOKFIND.find.guests_max, 1), ...(bfService(r.svc)!.way === "nights" ? [this.count(`nights${i}`, this.t("bc_nights"), r.nights, BOOKFIND.find.nights_max, 1)] : [])) : "";
      const all = this.choices(r, got.filter((y, j): y is BfRow => !!y && j !== i)), others = open ? all.slice(0, XD.options) : [], least = r.cheap && all.length > 1 ? Math.min(...all.map((y) => y.quote.total)) : 0;
      return `<section class="bc-a-part">${this.h2(name)}${form}${open ? this.list(others.map((y) => this.row(`pick:${i}:${xdKey(y)}`, x && xdKey(x) === xdKey(y) ? "ui-check" : bfService(r.svc)!.icon, y.listing.name, this.line(r, y, least), this.price(y.quote.total)))) : x ? this.list([this.row(`open:row:${i}`, bfService(r.svc)!.icon, x.listing.name, this.line(r, x, least), this.price(x.quote.total))]) : this.info(this.t("bc_none"), "warning", { how: this.t("bc_a_none") })}${this.acts(open ? this.btn("open:", this.t("done"), "secondary", false) : this.btn(`open:row:${i}`, this.t("bc_a_change"), "secondary", false), this.btn(`out:${i}`, this.t("bc_a_out"), "secondary", false))}</section>`;
    }).join("");
    const more = add.length && S.rows.length < BOOKFIND.plan.parts_max ? this.form(this.pick("add", this.t("bc_a_add"), "", [["", "–"], ...add], "alpha")) : "";
    return `${this.head(this.t("bc_a_title"))}${this.say()}${this.sub(this.t("bc_a_how"))}${cards}${more}${whole ? `<section class="bc-ask">${this.sums(S.rows.map((r, i) => [this.t(`bc_s_${r.svc}`), this.price(got[i]!.quote.total)] as const), total)}${this.acts(this.btn("pay", this.t(total ? "bc_pay_now" : "bc_book"), "primary"))}</section>` : ""}${this.facts([this.t("bc_a_once"), this.t("bc_a_alone")])}`;
  }
  private price(n: number): string { return n ? this.money(n) : this.t("bc_free"); }
  private orderHtml(o: MpOrder): string {
    const X = this.of.get(o.id)!, B = this.F.book, name = (p: XdPart): string => this.F.listing(p.listing)!.name;
    const lost = X.x.parts.filter((p) => p.state === "failed").map((p) => { const mine = X.parts.find((y) => y.id === p.id)!, r = X.instead.get(p.id), plan = X.x.plan.find((y) => y.was === p.id), more = r ? r.quote.total - p.price : 0;
      return `${this.info(this.t("bc_a_lost", { name: name(mine), amount: this.money(p.price) }), "warning")}${r && plan?.said === null ? `<section class="bc-ask">${this.h2(this.t("bc_a_instead"))}${this.list([this.row(`yes:${p.id}`, bfService(mine.row.svc)!.icon, r.listing.name, this.line(mine.row, r), this.price(r.quote.total))])}${more > 0 ? this.sub(this.t("bc_a_more", { amount: this.money(more) })) : ""}${this.acts(this.btn(`yes:${p.id}`, this.t("bc_a_book"), "primary"), this.btn(`no:${p.id}`, this.t("bc_a_leave")))}</section>` : ""}`; }).join("");
    const rows = X.parts.map((p) => { const b = B.get(p.id)!, s = X.x.parts.find((y) => y.id === p.id)!.state, off = s === "failed" || ["cancelled", "released"].includes(b.state), svc = this.t(`bc_s_${p.row.svc}`), held = o.state === "held";
      return this.row(held || off ? `none:${p.id}` : `ticket:${p.id}`, bfService(p.row.svc)!.icon, name(p), [svc, this.when(b.from), this.t(held ? "bc_a_waits" : off ? "bc_a_not_booked" : "bo_s_confirmed")], this.price(b.quote.total), held ? this.t("bc_a_waits") : off ? this.t("bc_a_not_booked") : ""); });
    return `${this.head(this.t("bc_a_title"))}${this.say()}${o.state === "held" ? this.heldLine(o) : ""}${lost}${this.list(rows, "steps")}${this.paidLine(o)}${o.state === "held" ? this.acts(this.btn("payagain", this.t("bc_pay_now"), "primary")) : ""}${this.facts([this.t("bc_a_alone")])}`;
  }
  /** Every part is held or none is. */
  private hold(l: readonly { row: XdRow; x: BfRow }[]): MpAsked {
    const B = this.F.book, parts: XdPart[] = [];
    for (const { row, x } of l) { const h = B.hold(x.listing.service, x.ask, { customer: this.h.me, source: "lynkbooking" }); if (!h.ok) { for (const p of parts) B.cancel(p.id, "customer", this.h.me); this.S.why = "bo_why_full"; return null; } parts.push({ id: h.id!, listing: x.listing.id, row }); }
    const id = this.order(parts); return this.orders.get(id)!.total ? { do: "pay", order: id, amount: this.orders.get(id)!.total } : null;
  }
  /** One order over parts that are held. */
  private order(parts: XdPart[], kept = false): string {
    const l = parts.map((p) => this.F.listing(p.listing)!), b = parts.map((p) => this.F.book.get(p.id)!), total = b.reduce((n, y) => n + y.quote.total, 0);
    const o = this.make({ svc: "mix", by: { name: l.length > 1 ? "LynkBooking" : l[0]!.name, handle: l.length > 1 ? "lynkomni" : l[0]!.handle }, title: l.map((x) => x.name).join(", "), at: Math.min(...b.map((y) => y.from)), total, until: Math.min(...b.map((y) => y.until ?? Infinity)) });
    o.parts = parts.map((p, i) => ({ id: p.id, svc: p.row.svc, at: b[i]!.from, guests: b[i]!.guests, total: b[i]!.quote.total }));
    this.of.set(o.id, { x: new MxOrder(b.map((y) => ({ id: y.id, svc: y.service, currency: y.quote.currency, price: y.quote.total, rule: y.quote.free_until === null ? "none" : "free", back_bp: 0 }))), parts, instead: new Map(), owing: 0, kept });
    Object.assign(this.S, { at: "order", id: o.id, open: "", why: "", did: "" });
    if (!total) this.free(o); return o.id;
  }
  /** A suggested trip that was just kept: its parts are paid once, here. */
  adopt(ids: readonly string[]): boolean {
    const parts = ids.flatMap((id): XdPart[] => { const b = this.F.book.get(id), l = b && this.F.listings.find((x) => x.service === b.service); return b?.state === "held" && l && this.may(l) ? [{ id, listing: l.id, row: { svc: l.svc, date: bkDate(b.from, this.h.zone()), guests: b.guests, nights: b.ask.nights ?? 1, near: "", cheap: false, pick: "" } }] : []; });
    if (parts.length < 2 || parts.length < ids.length) return false; this.order(parts, true); return true;
  }
  protected booked(o: MpOrder, amount: number, ref: string): boolean {
    const X = this.of.get(o.id)!, B = this.F.book; if (amount !== o.total || !X.x.ask(ref || o.id)) return false; X.x.partner(ref || o.id, true);
    for (const p of X.parts) { const b = B.get(p.id)!, r = b.state !== "held" ? { ok: false } : b.quote.total ? B.paid(p.id, b.quote.total, `${ref}-${p.id}`) : B.book(p.id), code = "code" in r ? r.code : undefined; X.x.supplier(p.id, r.ok ? code ?? p.id : null); if (code) this.h.keep?.(p.id, code); }
    const lost = X.x.parts.filter((p) => p.state === "failed"); if (lost.length === X.parts.length) return false;
    o.parts = (o.parts ?? []).filter((p) => !lost.some((y) => y.id === p.id)); X.owing = [...X.x.owed().values()].reduce((n, y) => n + y, 0);
    const kept = X.parts.filter((p) => !lost.some((y) => y.id === p.id)).map((p): BfRow => { const b = B.get(p.id)!; return { listing: this.F.listing(p.listing)!, ask: b.ask, from: b.from, to: b.to, date: p.row.date, quote: b.quote, left: null, other_day: false }; });
    X.x.offer(lost.flatMap((p) => { const m = X.parts.find((y) => y.id === p.id)!, r = this.choices(m.row, kept).find((y) => y.listing.id !== m.listing); if (!r) return []; X.instead.set(p.id, r); return [{ id: p.id, was: p.id, to: xdKey(r), more: r.quote.total - p.price }]; }));
    return true;
  }
  /** What goes back at once after a payment, because a part could not be kept. */
  override owing(id: string): number { const X = this.of.get(id), o = this.orders.get(id); if (!X?.owing || !o) return 0; const n = X.owing; X.owing = 0; o.back = n; o.back_done = false; return n; }
  /** Its parts are ordinary bookings and already stand in the person's own list. */
  override coming(): MpOrder[] { return []; }
  act(a: string): MpAsked {
    const S = this.S, [k = "", ...r] = a.split(":"), v = r.join(":"), o = this.orders.get(S.id), X = this.of.get(S.id); S.why = ""; S.did = "";
    if (k === "back") { if (S.at === "order" && o?.state === "held" && !X?.kept) { this.drop(o); S.at = "list"; return null; } return S.at === "order" ? { do: "mine" } : { do: "home" }; }
    if (k === "open") { S.open = v; return null; }
    if (k === "out") { S.rows.splice(Number(v), 1); S.open = ""; return S.rows.length ? null : { do: "home" }; }
    if (k === "pick") { const [i = "0", ...x] = v.split(":"), row = S.rows[Number(i)]; if (row) row.pick = x.join(":"); S.open = ""; return null; }
    if (k === "ticket") return { do: "ticket", id: v };
    if (!this.h.online()) return null;
    if (k === "pay") { const got = this.chosen(); return got.length && got.every((x) => x) ? this.hold(S.rows.map((row, i) => ({ row: { ...row }, x: got[i]! }))) : null; }
    if (k === "payagain" && o?.state === "held") { if (o.until <= this.h.now() || X?.parts.some((p) => this.F.book.get(p.id)!.state !== "held")) { this.drop(o); S.at = "list"; S.why = "bo_why_over"; return S.rows.length ? null : { do: "mine" }; } return { do: "pay", order: o.id, amount: o.total }; }
    if (k === "yes" && X?.x.say(v, true)) return this.hold([{ row: X.parts.find((p) => p.id === v)!.row, x: X.instead.get(v)! }]);
    if (k === "no") X?.x.say(v, false); return null;
  }
  private drop(o: MpOrder): void { for (const p of this.of.get(o.id)!.parts) if (this.F.book.get(p.id)!.state === "held") this.F.book.cancel(p.id, "customer", this.h.me); o.state = "cancelled"; }
  input(f: string, v: string): void {
    const m = /^(day|guests|nights)(\d)$/.exec(f), r = m && this.S.rows[Number(m[2])]; this.S.why = this.S.did = "";
    if (r) { r.pick = ""; if (m[1] === "day") r.date = v; else r[m[1] as "guests" | "nights"] = Number(v); }
    if (f === "add" && this.sold(v)) { const p = this.S.rows[0]; this.S.rows.push({ svc: v as BfSvc, date: p?.date ?? this.today(), guests: p?.guests ?? 1, nights: p?.nights ?? 1, near: "", cheap: false, pick: "" }); }
  }
  sample(k: string): MpAsked {
    const row = (svc: BfSvc, x: Partial<XdRow> = {}): XdRow => ({ svc, date: bkDate(this.on(1, 720), this.h.zone()), guests: 2, nights: 2, near: "", cheap: false, pick: "", ...x });
    this.S.rows = [row("hotel", { near: "appointment", cheap: k !== "mix_lost" }), row("tour"), row("table")]; if (k === "mix_change") this.S.open = "row:0"; if (k === "mix_none") this.S.rows[1]!.guests = 30; if (["mix", "mix_change", "mix_none"].includes(k)) return null;
    const r = this.act("pay"); if (r?.do !== "pay" || k === "mix_pay") return r; const X = this.of.get(r.order)!;
    if (k === "mix_lost") this.F.book.cancel(X.parts[0]!.id, "business", this.h.by); this.paid(r.order, r.amount, `sample-${r.order}`); this.owing(r.order); return null;
  }
}
