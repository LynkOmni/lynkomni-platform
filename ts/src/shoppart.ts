/** What every full service page of LynkBooking has in common (section 8; blueprint 64.12.12), so that a car, a tour, a table and a visit are paid, shared, changed and
 *  cancelled in one way: what may be added, the cover, a code or a gift card, paying now, there or later, paying in parts, sharing the cost, the bill as a file, saving
 *  and comparing, a followed price, questions before booking and reviews. The money is ts/src/shoporder.ts; a service adds only what is its own. Words bc_st_ and bc_f_
 *  (web/bookcust). Nothing is chosen for the customer, Yes and No are equal and no countdown is shown. */
import { bpGallery, bpThumb } from "./bookphoto.js";
import { bkDay } from "./booklive.js";
import { mpCounted, MpPart } from "./bookmore.js";
import type { MpAsked, MpOrder } from "./bookmore.js";
import { mnGiftOwed } from "./moneycloud.js";
import type { MoneyCloud } from "./moneycloud.js";
import { fsCode, fsLoans } from "./flightsample.js";
import { calFile, calKeep } from "./calfile.js";
import { deliverOutput } from "./outputs.js";
import { qrSvg } from "./qr.js";
import type { FcWant, FollowCloud } from "./followcloud.js";
import type { LiveShopOrders, SoHow, SoLine, SoOrder, SoRes } from "./shoporder.js";

export interface SpState {
  at: string; id: string; why: string; did: string; open: string; svc: string; filt: boolean; cmp: string[]; map: boolean; extras: Record<string, number>; cover: boolean | null; how: SoHow; code: string; noCode: boolean; off: { ref: string; amount: number } | null; gift: { card: string; left: number } | null; people: number; links: Record<string, string>; tx: Record<string, number>; q: string; bad: boolean; said: { sort: string; text: string }; /** Everybody may read what I say. */ pub: boolean; noPub: boolean; /** Only what was saved is shown. */ mine: boolean;
}
/** Somebody's words as the cloud gives them, for the list of a page. */
export const spSaidOf = (shop: string, y: { key: string; stars: number; words: string; reply: string | null; t: number }): SpSaid => ({ t: y.t, score: y.stars * 2, good: y.words, bad: "", lang: "", reply: y.reply ?? "", at: `${shop}~${y.key}` });
export const spState = (svc: string): SpState => ({ at: "list", id: "", why: "", did: "", open: "", svc, filt: false, cmp: [], map: false, extras: {}, cover: null, how: "now", code: "", noCode: false, off: null, gift: null, people: 2, links: {}, tx: {}, q: "", bad: false, said: { sort: "new", text: "" }, pub: false, noPub: false, mine: false });
export interface SpSaid { t: number; score: number; good: string; bad: string; lang: string; reply: string; /** On a real page: whose words, so that anybody can say that they are not right. */ at?: string }
export interface SpFollow { id: string; name: string; sub: string; under: number; told: number | null; until: string; /** Its name in the cloud. */ at?: string; low: () => number | null; back: () => void }
/** A question before booking: no address and no number, so that nobody is led to pay elsewhere. */
export const spAskOk = (q: string): boolean => q.length >= 3 && !/@|www\.|https?:|(?:\d[\s().-]?){7,}/i.test(q);
export const SP_INSURER = "Safe Travel Cover", SP_COVER_BP = 600;

/** What a followed search is on this page: how it is called, its price now and how it opens again. */
export interface SpWanted { name: string; sub: string; until: string; low: () => number | null; back: () => void }

export abstract class ShopPart<S extends SpState> extends MpPart<S> {
  protected saved = new Set<string>(); protected questions: { id: string; of: string; q: string; a: string }[] = []; protected follows: SpFollow[] = []; private fn = 0;
  protected abstract get O(): LiveShopOrders;
  /** What the payment step, My bookings and the bill say of an order. */ protected abstract about(o: SoOrder): Pick<MpOrder, "svc" | "by" | "title" | "what">;
  /** The word of a line of the price that is this service's own. */ protected abstract lineWord(l: SoLine): string;
  protected whyWord(w: string): string { return SHP_WHY[w] ?? "bo_why_full"; }

  /** The same thing at today's price, looked at like any other change; null: this service has none. */
  protected relook(_o: SoOrder): SoRes | null { return null; }
  /** When it ends and where it is, for the customer's own calendar. */
  protected when2(_o: SoOrder): { to: number; where: string } | null { return null; }

 // ---- a price that is followed
  /** The search as it stands, in the page's own words; "": it cannot be followed. */ protected viewNow(): string { return ""; }
  protected wanted(_view: string): SpWanted | null { return null; }
  /** What the cloud should look at for this search; null: nothing to follow. */ protected wantNow(): Omit<FcWant, "view" | "currency"> | null { return null; }
  /** On a real page the prices are followed by the cloud. */ protected get followed(): FollowCloud | null { return null; }
  protected followRead(): void { const F = this.followed; if (F) void F.read().then(() => { this.followFill(); this.h.did?.(null); }); }
  private followFill(): void { const F = this.followed; if (F) this.follows = F.rows.flatMap((r) => { const w = this.wanted(r.view); return w ? [{ ...w, id: r.view, under: r.under + 1, told: r.told, until: r.until, low: () => null, at: r.id }] : []; }); }
  private followDo(k: string, v: string): void {
    const F = this.followed, view = this.viewNow(), w = this.wanted(view), done = (): void => { this.followFill(); this.h.did?.(null); }; if (k === "unfollow") { const at = this.follows.find((f) => f.id === v)?.at; this.follows = this.follows.filter((f) => f.id !== v); if (F && at) void F.stop(at).then(done); return; }
    if (!w) return; if (!F) { this.follow({ ...w, id: view, under: Number(v) }); return; } const x = this.wantNow(); if (x?.list.length) void F.add({ ...x, view, currency: this.h.currency() }, Number(v) - 1).then(done);
  }

  // ---- small parts
  protected dec(n: number): string { return new Intl.NumberFormat(this.k.locale, { maximumFractionDigits: 1 }).format(n); }
  protected span(a: string, b: string): string { return a === b ? this.date(a) : `${this.date(a)} – ${this.date(b)}`; }
  protected thumb(name: string, cls = "sl-pic"): string { return bpThumb(name, cls, this.h.pic?.(name) ?? this.k.icon("ui-home")); }
  // ---- the business's own photos
  private pho = { open: "", told: "" }; protected get reports(): { reportPhoto(id: string, reason: string): Promise<boolean>; reportWords?(at: string): Promise<boolean> } | null { return null; }
  protected gallery(...groups: { title: string; pics: readonly string[] }[]): string { return bpGallery(groups, { t: (k, v) => this.t(k, v), e: this.e, num: (n) => this.num(n), act: "mp", info: (x) => this.info(x, "success"), ...this.pho }); }
  protected score(x: { n: number; tenths: number } | null): string { return x && x.n >= 5 ? this.t("bc_st_of10", { n: this.dec(x.tenths / 10), total: this.num(x.n) }) : this.t("bc_reviews_new"); }
  protected meters(l: readonly (readonly [string, number])[]): string { return `<dl class="bc-sums sl-score">${l.map(([w, n]) => `<div><dt>${this.e(w)}</dt><dd><span class="sl-bar" aria-hidden="true"><i style="inline-size:${Math.max(4, Math.min(100, n))}%"></i></span> ${this.e(this.dec(n / 10))}</dd></div>`).join("")}</dl>`; }
  protected heart(id: string): string { const on = this.saved.has(id); return `<button type="button" class="secondary" aria-pressed="${on}" data-act="mp:save:${this.e(id)}">${this.k.icon(on ? "ui-check" : "ui-plus")}<span>${this.e(this.t(on ? "bc_st_saved_one" : "bc_st_save"))}</span></button>`; }
  protected cmpBtn(id: string, most = 3): string { const l = this.S.cmp, on = l.includes(id); return `<button type="button" class="secondary" aria-pressed="${on}" data-act="mp:cmp:${this.e(id)}"${!on && l.length >= most ? ` disabled data-why="${this.e(this.t("bc_st_cmp_most", { n: this.num(most) }))}"` : ""}>${this.e(this.t(on ? "bc_st_cmp_off" : "bc_st_cmp"))}</button>`; }
  /** Things side by side: the first line of each column is its name. */
  protected table(names: readonly (readonly [string, string])[], lines: readonly (readonly [string, readonly string[]])[]): string { const e = this.e; return `<section class="bc-ask">${this.h2(this.t("bc_sm_cmp"))}<div class="sl-cmp" tabindex="0" role="region" aria-label="${e(this.t("bc_sm_cmp"))}"><table><thead><tr><td></td>${names.map(([, n]) => `<th scope="col" data-names="off">${e(n)}</th>`).join("")}</tr></thead><tbody>${lines.map(([w, l]) => `<tr><th scope="row">${e(w)}</th>${l.map((x) => `<td>${e(x)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>${this.acts(...names.map(([id, n]) => this.btn(`one:${id}`, n, "secondary", false)), this.btn("cmpoff", this.t("close"), "secondary", false))}</section>`; }
  /** How many the list holds as it is filtered now; null: a page that does not count. */
  protected countNow(): number | null { return null; }
  /** The engine keeps what it works out while the choices are tried. */
  protected keeping(_on: boolean): void { /* a page whose list is quick keeps nothing */ }
  /** Every choice is tried on the list itself and taken back at once, so a number is never another rule than the list's own. */
  private counted(html: string): string {
    this.keeping(true); try { return this.tried(html); } finally { this.keeping(false); }
  }
  private tried(html: string): string {
    if (this.countNow() === null) return html; const S = this.S as S & { f?: object }, keep = { ...S }, f = structuredClone(S.f);
    return mpCounted(html, (id, v) => { this.input(id, v, true); const n = this.countNow() ?? 0; Object.assign(S, keep, { f: structuredClone(f) }); return n; }, (n) => this.num(n));
  }
  protected filterBox(set0: number, body0: () => string): string { const set = set0 + Number(this.S.mine), body = (): string => `${body0()}${this.saved.size || this.S.mine ? this.ticks(this.tick("mine", this.S.mine, this.t("bc_sm_mine"))) : ""}`, wide = this.h.wide?.() ?? false, open = wide || this.S.filt; return `<section class="sl-filt">${wide ? this.h2(this.t("bc_f_filters")) : `<button type="button" class="secondary" aria-expanded="${open}" data-act="mp:filt">${this.e(this.t("bc_f_filters"))}${set ? ` (${this.e(this.num(set))})` : ""}</button>`}${open ? this.counted(body()) : ""}${open && set ? this.acts(this.btn("clear", this.t("bc_st_clear"), "secondary", false)) : ""}</section>`; }
  protected foundBar(n: number): string { return `<div class="bc-acts sl-acts"><span class="bc-sub">${this.e(this.t("bc_found_n", { n: this.num(n) }))}</span><button type="button" class="secondary" aria-pressed="${this.S.map}" data-act="mp:map">${this.k.icon("ui-locate")}<span>${this.e(this.t("bc_map"))}</span></button></div>${this.S.map ? '<div class="bc-map" data-staymap></div>' : ""}`; }
  protected radios(name: string, label: string, on: string | null, l: readonly (readonly [string, string])[]): string { return `<div class="fv-yes" role="radiogroup" aria-label="${this.e(label)}">${l.map(([v, w]) => `<label class="fv-opt"><input type="radio" name="sp${name}" data-in="mp:${name}" value="${this.e(v)}"${v === on ? " checked" : ""}> <span>${this.e(w)}</span></label>`).join("")}</div>`; }

  // ---- before paying
  /** Each thing that may be added, with its price; the numbers say what they cost together. */
  protected addBox(l: readonly { kind: string; word: string; price: string; most: number; of: (n: number) => number }[], had: Record<string, number>, id = "x"): string { return l.length ? `<div class="bc-form"><div class="bc-grid">${l.map((x) => `<div class="sl-x">${x.most === 1 ? this.pick(`${id}.${x.kind}`, `${x.word} (${x.price})`, String(had[x.kind] ?? 0), [["0", this.t("bc_f_v_no")], ["1", `${this.t("bc_st_yes")} (${this.money(x.of(1))})`]]) : this.pick(`${id}.${x.kind}`, `${x.word} (${x.price})`, String(had[x.kind] ?? 0), Array.from({ length: x.most + 1 }, (_, n): [string, string] => [String(n), n ? `${this.num(n)} (${this.money(x.of(n))})` : this.t("bc_f_v_no")]))}</div>`).join("")}</div></div>` : ""; }
  protected coverOf(total: number): { amount: number; insurer: string } | null { return this.S.cover ? { amount: Math.round((total * SP_COVER_BP) / 10_000), insurer: SP_INSURER } : null; }
  /** Money back whatever the reason. Its price is the insurer's own; this is the sample's. */
  /** What only a signed partner can give, or what only the samples have, is left out where the cloud decides. */ protected get real(): boolean { return false; }
  protected coverBox(total: number): string { return this.real ? "" : `${this.h2(this.t("bc_f_v_cancel"))}${this.sub(this.t("bc_st_cover_how", { most: this.money(total) }))}${this.radios("cover", this.t("bc_f_v_cancel"), this.S.cover === null ? null : this.S.cover ? "yes" : "no", [["yes", `${this.t("bc_f_v_yes")} (${this.money(Math.round((total * SP_COVER_BP) / 10_000))})`], ["no", this.t("bc_f_v_no")]])}`; }
  protected waysBox(there: boolean, due: number | null): string { const l: SoHow[] = ["now", ...(there ? ["there" as const] : []), ...(due ? ["later" as const] : [])]; if (!l.includes(this.S.how)) this.S.how = "now"; return l.length > 1 ? `${this.h2(this.t("bc_st_when_pay"))}${this.radios("how", this.t("bc_st_when_pay"), this.S.how, l.map((p) => [p, p === "now" ? this.t("bc_st_p_now") : p === "there" ? this.t("bc_st_p_there") : this.t("bc_st_p_later", { time: this.when(due!) })]))}${this.S.how === "later" ? this.sub(this.t("bc_st_later_how")) : ""}` : ""; }
  protected codeBox(): string { return this.codeField(this.S.code, this.S.noCode); }
  protected words(l: readonly SoLine[]): (readonly [string, string])[] { return l.map((x) => [x.what === "tax" ? this.t("of_page_acc_tax") : x.what === "cover" ? this.t("bc_f_v_cancel") : x.what === "code" ? this.t(x.tag === "regular" ? "bc_st_l_regular" : "bc_st_code") : x.tag === "thanks" ? this.t("bc_of_thanks") : `${this.lineWord(x)}${x.what === "extra" && x.n > 1 ? ` (${this.num(x.n)})` : ""}`, x.amount ? this.money(x.amount) : this.t("bc_free")] as const); }
  protected buyBox(lines: readonly SoLine[], total: number, act = "pay"): string { const S = this.S; return `<div class="bc-buy">${this.sums(this.words(lines), total)}${S.gift && S.how === "now" ? this.sub(this.t("bc_f_cr_gift", { amount: this.money(Math.min(S.gift.left, total)) })) : ""}${S.how === "there" ? this.sub(this.t("bc_pay_there", { amount: this.money(total) })) : ""}${this.btn(act, this.t(S.how === "now" && total ? "bc_pay_now" : "bc_book"), "primary")}</div>`; }
  /** The order was made: pays with the gift first, books at once what is not paid now, or asks for the money. */
  protected go(id: string): MpAsked {
    const S = this.S, O = this.O, o = O.get(id)!; S.id = id; S.at = "order"; S.open = ""; this.sync(o); if (S.how === "now" && S.gift && O.total(o)) { O.paid(id, Math.min(S.gift.left, O.total(o)), `gift-${S.gift.card}-${id}`, { how: "gift" }); this.sync(o); if (this.now(o) === "booked") { this.made.push(id); return null; } }
    if (S.how === "now" && O.total(o)) return { do: "pay", order: id, amount: O.pay(id).ask ?? O.open(o) }; const b = O.book(id); if (!b.ok) S.why = this.whyWord(b.why!); else this.made.push(id); this.sync(o); return null;
  }
  private now(o: SoOrder): SoOrder["state"] { return o.state; }

  // ---- an order
  protected sync(o: SoOrder): MpOrder { const x: MpOrder = this.orders.get(o.id) ?? { id: o.id, ...this.about(o), at: 0, total: 0, paid: 0, back: 0, back_done: false, until: 0, codes: [], state: "held" }, O = this.O; Object.assign(x, this.about(o), { at: o.at, total: O.total(o), paid: O.paidIn(o), back: o.back.reduce((n, b) => n + b.amount, 0) + o.owed, back_done: !o.owed, until: o.until, codes: o.codes, state: o.state === "booked" ? "booked" : o.state === "held" || o.state === "paying" ? "held" : "cancelled" }); this.orders.set(o.id, x); return x; }
  /** Held and not paid yet: alone, each their part, or through a licensed lender. */
  /** On a real page: the cover, the lender and the gifts of the cloud (ts/src/moneycloud.ts). */
  protected get beside(): MoneyCloud | null { return null; }
  protected besideTicket(o: SoOrder): string { return this.beside?.ticket(o.id, mnGiftOwed(o) > 0, this.mnLook()) ?? ""; }
  protected heldPage(o: SoOrder, m: MpOrder): string { return `${this.head(m.title)}${this.say()}${this.heldLine(m)}${this.big(m.what)}${this.sums(this.words(this.O.lines(o)), m.total)}${this.beside?.held(o.id, m.total, !o.paid.length && !o.parts.length, this.mnLook()) ?? ""}${this.beside?.waits(o.id) ? "" : this.shareBox(o)}${this.beside?.lend(o.id, m.total, !o.paid.length && !o.parts.length, this.mnLook()) ?? ""}`; }
  private shareBox(o: SoOrder): string {
    const S = this.S, mine = o.parts[0]; if (!o.parts.length) return `${S.open === "share" ? "" : this.acts(this.btn("again", this.t("bc_pay_now"), "primary"), o.paid.length ? "" : this.btn("open:share", this.t("bc_share"), "secondary", false))}${S.open === "share" ? this.box(this.t("bc_share"), this.form(this.count("people", this.t("bc_share_n"), S.people, 9, 2)), this.btn("share", this.t("bc_share_go"), "primary")) : ""}${this.loans(o)}`;
    const link = `https://pay.lynkomni.com/link#${S.links[o.id] ?? ""}`, paid = o.parts.filter((p) => p.ref).length; return `<section class="bc-ask">${this.h2(this.t("bc_share"))}<dl class="bc-sums">${o.parts.map((p, i) => `<div><dt>${this.e(i ? this.t("bc_person", { n: this.num(i + 1) }) : this.t("bc_you"))}</dt><dd>${this.e(this.money(p.amount))} ${p.ref ? this.k.icon("ui-check") : ""}</dd></div>`).join("")}</dl>${this.sub(this.t("bc_share_paid", { paid: this.num(paid), all: this.num(o.parts.length) }))}${mine && !mine.ref ? this.acts(this.btn("part", this.t("bc_pay_part", { amount: this.money(mine.amount) }), "primary")) : ""}<div class="bc-qr">${qrSvg(link, this.t("bc_share_link"), this.e)}</div><p>${this.e(this.t("bc_share_how"))}</p><p class="bc-link" dir="ltr">${this.e(link.slice(8))}</p></section>`;
  }
  private loans(o: SoOrder): string {
    if (this.real) return ""; if (o.lender) return this.info(this.t("bc_f_parts_wait", { name: o.lender })); if (o.paid.length) return ""; const total = this.O.total(o), l = fsLoans(total, this.h.unit()); if (!l.length) return "";
    return `<section class="bc-card">${this.h2(this.t("bc_f_parts"))}${this.sub(this.t("bc_f_parts_who", { name: l[0]!.lender }))}<div data-order="fixed" data-why="time_size">${l.map((x) => `<div class="bc-card"><strong>${this.e(this.t("bc_f_parts_each", { n: this.num(x.n), each: this.money(x.each) }))}</strong><p>${this.e(x.total > total ? this.t("bc_f_parts_cost", { total: this.money(x.total), more: this.money(x.total - total) }) : this.t("bc_f_parts_same", { total: this.money(x.total) }))}</p>${this.btn(`lend:${x.id}`, this.t("bc_f_parts_ask", { name: x.lender }))}</div>`).join("")}</div></section>`;
  }
  /** Not paid yet, and said when: there, or on the day the money is due. */
  protected dueBox(o: SoOrder): string { const n = o.state === "booked" ? this.O.open(o) : 0; return !n || o.next ? "" : `${this.info(o.how === "later" && o.due ? this.t("bc_st_due", { amount: this.money(n), time: this.when(o.due) }) : this.t("bc_pay_there", { amount: this.money(n) }), "info", o.how === "later" ? { how: this.t("bc_st_later_how") } : {})}${this.acts(this.btn("again", this.t("bc_pay_now")))}`; }
  /** The change beside what was booked, before the yes. */
  protected nextBox(o: SoOrder, what: string): string {
    const x = o.next; if (!x) return o.asked === "no" ? this.info(this.t("bc_st_n_no")) : ""; const back = Math.max(0, x.was - x.now); if (x.paying) return `<section class="bc-ask">${this.info(this.t("bc_st_n_pay", { amount: this.money(x.ask) }))}${this.acts(this.btn("again", this.t("bc_pay_now"), "primary"), this.btn("drop", this.t("bc_not_now"), "secondary", false))}</section>`; if (o.asked === "sent") return this.info(this.t("bc_st_n_asked"));
    return `<section class="bc-ask">${this.h2(this.t("bc_st_n_title"))}${what ? this.big(what) : ""}<dl class="bc-sums"><div><dt>${this.e(this.t("bc_st_n_was"))}</dt><dd>${this.e(this.money(x.was))}</dd></div><div class="bc-total"><dt>${this.e(this.t("bc_st_n_now"))}</dt><dd>${this.e(this.money(x.now))}</dd></div></dl>${this.info(x.ask ? this.t("bc_st_n_pay", { amount: this.money(x.ask) }) : back && this.O.paidIn(o) ? this.t("bc_cancel_free", { amount: this.money(back) }) : this.t("bc_st_n_nothing"), "info", x.free ? {} : { how: this.t("bc_st_n_house") })}${this.acts(this.btn(`yes:${x.now}`, this.t(x.free ? "bc_st_n_yes" : "bc_st_n_ask"), "primary"), this.btn("drop", this.t("bc_not_now"), "secondary", false))}</section>`;
  }
  /** It costs less today, and cancelling is still free: the ticket says so by itself, and the lower price is one yes away. */
  protected lowerBox(o: SoOrder): string {
    if (o.state !== "booked" || o.next || o.asked || this.S.open || o.at <= this.h.now() || this.O.cancelling(o.id)?.fee !== 0) return ""; const r = this.relook(o), x = o.next as SoOrder["next"]; o.next = null; return r?.ok && x && x.free && x.now < x.was ? `${this.info(this.t("bc_cheaper", { amount: this.money(x.was - x.now) }))}${this.acts(this.btn("lower", this.t("bc_cheaper_yes")))}` : "";
  }
  protected calBtn(o: SoOrder): string { return o.state === "booked" && o.at > this.h.now() && this.when2(o) ? this.btn("cal", this.t("bc_sm_cal"), "secondary", false) : ""; }
  protected cancelBox(o: SoOrder): string { const c = this.O.cancelling(o.id); return c ? this.cancelAsk(c.fee, c.back, this.O.paidIn(o) > 0) : ""; }
  protected cancelAsk(fee: number, back: number, paid: boolean, helps = 0): string { return this.box(this.t("bc_cancel"), (helps ? this.info(this.t("bc_bm_helps", { amount: this.money(helps) }), "success") : "") + (fee ? this.info(this.t("bc_cancel_fee", { fee: this.money(fee) }), "warning", paid ? { how: this.t("bc_cancel_free", { amount: this.money(back) }) } : {}) : this.info(this.t("bc_cancel_nothing"), "info", back ? { how: this.t("bc_cancel_free", { amount: this.money(back) }) } : {})), this.btn(`cancel:${back}`, this.t("bo_cancel_booking"), "primary")); }
  /** Afterwards: something extra for the people who did it. Nothing is chosen, and leaving it out costs nobody anything. */
  protected thankBox(o: SoOrder): string {
    if (o.state !== "booked" || o.at > this.h.now() || o.next || this.h.now() > o.at + 14 * 86_400 || o.extras.some((e) => e.kind === "thanks")) return ""; const u = this.h.unit(), all = this.O.total(o), l = all >= 10 * u ? [500, 1000, 1500].map((bp) => Math.round((all * bp) / 10_000)) : [1, 2, 5].map((n) => n * u);
    return `<section class="bc-ask">${this.h2(this.t("bc_of_thanks"))}${this.sub(this.t("bc_of_thanks_how"))}${this.acts(...l.map((n) => this.btn(`thanks:${n}`, this.money(n))))}</section>`;
  }
  protected billBox(o: SoOrder): string { return `${this.h2(this.t("bu_f_bill"))}<div class="bc-buy">${this.sums(this.words(this.O.lines(o)), this.O.total(o))}</div>${this.acts(this.btn("paper", this.t("of_out_pdf"), "secondary", false))}`; }
  /** The bill on paper or as a PDF, from the figures on this page. */
  private paper(o: SoOrder): void { const m = this.sync(o); deliverOutput({ title: `${this.t("bu_f_bill")}: ${m.title}`, about: [m.what, ...o.codes.map((c) => `${this.t("bo_ticket_code")}: ${c.code}`)], lang: this.k.lang, dir: document.documentElement.dir === "rtl" ? "rtl" : "ltr", file: `${o.svc} ${o.id}`, sections: [{ heading: this.t("bo_total"), table: { head: ["", this.h.currency()], rows: [...this.words(this.O.lines(o)).map(([w, n]): [string, string] => [w, n]), [this.t("bc_full_price"), this.money(m.total)]], num: [1] } }] }, "pdf"); }

  // ---- reviews, questions and a price that is followed
  protected saidBox(l: readonly SpSaid[]): string {
    const R = this.S.said, w = R.text.trim().toLocaleLowerCase(this.k.lang), rows = l.filter((x) => !w || `${x.good} ${x.bad} ${x.reply}`.toLocaleLowerCase(this.k.lang).includes(w)).sort((a, b) => R.sort === "best" ? b.score - a.score || b.t - a.t : R.sort === "low" ? a.score - b.score || b.t - a.t : b.t - a.t), e = this.e, own = (s: string): string => `<span data-names="off">${e(s)}</span>`; if (!l.length) return "";
    return `${l.length > 1 ? `${this.form(this.pick("said.sort", this.t("bc_order"), R.sort, (["new", "best", "low"] as const).map((k): [string, string] => [k, this.t(`bc_st_said_${k}`)]), "most_used"), `<label class="bc-f" for="mpsaid"><span>${e(this.t("bc_st_said_find"))}</span><input id="mpsaid" type="search" autocomplete="off" maxlength="60" data-recents="off" placeholder="${e(this.t("bc_st_said_eg"))}" data-in="mp:said.text" value="${e(R.text)}"></label>`)}${this.acts(this.btn("saidgo", this.t("bc_find"), "secondary", false))}` : ""}${rows.map((x) => `<article class="bc-card" lang="${e(x.lang)}"><p><strong lang="${e(this.k.lang)}">${e(this.t("bc_st_ten", { n: this.num(x.score) }))}</strong> <span class="bc-sub" lang="${e(this.k.lang)}">${e(this.date(new Date(x.t * 1000).toISOString().slice(0, 10)))}</span></p><p>${own(x.good)}</p>${x.bad ? `<p>${own(x.bad)}</p>` : ""}${x.reply ? `<p class="bc-sub"><span lang="${e(this.k.lang)}">${e(this.t("bc_st_reply"))}</span> ${own(x.reply)}</p>` : ""}${x.at ? `<div class="bc-acts" lang="${e(this.k.lang)}">${this.btn(`saidbad:${x.at}`, this.t("bc_said_bad"), "secondary")}</div>` : ""}</article>`).join("") || this.sub(this.t("bc_st_said_none"))}`;
  }
  /** Stars, words, and whether everybody may read them: never chosen for the person, and never with a way to reach anybody in them. */
  protected rateForm(stars: number, words: string, eg: string, draft: string, top = ""): string { const e = this.e, S = this.S; return `<section class="bc-ask">${this.h2(this.t("bc_rate"))}${top}${this.form(this.pick("stars", this.t("bo_stars"), String(stars), [5, 4, 3, 2, 1].map((n): [string, string] => [String(n), this.t("bo_stars_n", { n: this.num(n) })])))}<label class="bc-f" for="mpwords"><span>${e(this.t("bc_rate_more"))}</span><textarea id="mpwords" rows="3" maxlength="1000" data-in="mp:words" data-draft="${draft}" placeholder="${e(this.t(eg))}">${e(words)}</textarea></label>${this.ticks(this.tick("pub", S.pub, this.t("bc_rate_open")))}${S.noPub ? this.info(this.t("bc_rate_private"), "warning", { field: "mpwords", how: this.t("fd_type_again") }) : ""}${this.acts(this.btn("rate", this.t("bc_rate_send"), "primary"))}</section>`; }
  /** False: the words hold a way to reach somebody and cannot be shown to everybody. */
  protected rateOk(words: string): boolean { this.S.noPub = this.S.pub && !!words.trim() && !spAskOk(`${words.trim()}   `); return !this.S.noPub; }
  protected askedList(asks: readonly { q: string; a: string }[]): string { return asks.length ? `${this.h2(this.t("bc_st_asks"))}${asks.map((q) => `<details class="bc-card"><summary lang="en" data-names="off">${this.e(q.q)}</summary><p lang="en" data-names="off">${this.e(q.a)}</p></details>`).join("")}` : ""; }
  /** A question before booking. Its answer comes to this page; an address or a number in it is refused, so that nobody is led to pay elsewhere. */
  /** `all`: the names of several businesses that get the same question in one go; each answers for itself. */
  protected askBox(of: string, all: Readonly<Record<string, string>> = {}): string {
    const S = this.S, ids = of.split(","), l = this.questions.filter((q) => ids.includes(q.of)); return `<section class="bc-ask">${this.h2(this.t(ids.length > 1 ? "bc_sm_ask_all" : "bc_sp_ask"))}${l.map((q) => `${all[q.of] ? `<p><strong data-names="off">${this.e(all[q.of]!)}</strong></p>` : ""}<p data-names="off">${this.e(q.q)}</p>${q.a ? `<p class="bc-sub">${this.e(this.t("bc_st_reply"))} <span data-names="off" lang="en">${this.e(q.a)}</span></p>` : this.info(this.t("bc_st_ask_wait"))}`).join("")}<label class="bc-f" for="mpq"><span>${this.e(this.t("bc_st_ask_q"))}</span><textarea id="mpq" rows="3" maxlength="300" data-in="mp:q" data-draft="ask-${this.e(of)}" placeholder="${this.e(this.t("bc_sp_ask_eg"))}"${S.bad ? ' aria-invalid="true"' : ""}>${this.e(S.q)}</textarea></label>${S.bad ? this.info(this.t("bc_st_ask_no"), "warning", { how: this.t("fd_type_again"), field: "mpq" }) : ""}${this.acts(this.btn(`askq:${of}`, this.t("bc_sm_ask")))}</section>`;
  }
  protected followBtn(low: number | null, key: string): string { return low && !this.follows.some((f) => f.id === key) ? this.acts(this.btn(`follow:${low}`, this.t("bc_f_follow", { amount: this.money(low) }))) : ""; }
  protected follow(x: Omit<SpFollow, "told">): void { if (this.follows.length < 10 && !this.follows.some((f) => f.id === x.id)) this.follows.push({ ...x, told: null }); }
  protected followList(): string {
    this.follows = this.follows.filter((f) => f.until >= this.today()); for (const f of this.follows) if (f.told === null) { const n = f.low(); if (n !== null && n < f.under) f.told = n; } const l = this.follows; return l.length ? `${this.h2(this.t("bc_alerts"))}<ul class="bc-list" data-order="fixed" data-why="time_size">${l.map((f) => `<li class="bc-card"><strong data-names="off">${this.e(f.name)}</strong><span class="bc-sub">${this.e(f.sub)}</span><p>${this.e(f.told !== null ? this.t("bc_alert_told", { price: this.money(f.told) }) : this.t("bc_f_followed", { amount: this.money(f.under) }))}</p>${this.acts(this.btn(`followed:${f.id}`, this.t("bc_open"), f.told !== null ? "primary" : "secondary", false), this.btn(`unfollow:${f.id}`, this.t("bc_alert_stop"), "secondary", false))}</li>`).join("")}</ul>` : "";
  }

  // ---- steps every service has. True: done here.
  protected spInput(f: string, v: string, on: boolean): boolean {
    const S = this.S, n = Number(v) || 0, [a = "", b = ""] = f.split("."); if (f !== "code" && f !== "q") { S.why = ""; S.did = ""; }
    if (a === "x") S.extras[b] = n; else if (a === "tx") S.tx[b] = n; else if (a === "said") { if (b === "sort") S.said.sort = v; else S.said.text = v; } else if (f === "mine") S.mine = on; else if (f === "pub") { S.pub = on; S.noPub = false; } else if (f === "cover") S.cover = v === "yes"; else if (f === "how") S.how = v as SoHow; else if (f === "code") { S.code = v; S.noCode = false; } else if (f === "people") S.people = n; else if (f === "q") { S.q = v; S.bad = false; } else { void on; return false; } return true;
  }
  protected clean(): void { Object.assign(this.S, { extras: {}, tx: {}, cover: null, how: "now", code: "", noCode: false, off: null, gift: null, q: "", bad: false, open: "" }); }
  /** undefined: this step is the service's own. */
  protected spAct(a: string): MpAsked | undefined {
    const S = this.S, O = this.O, i = a.indexOf(":"), k = i < 0 ? a : a.slice(0, i), v = i < 0 ? "" : a.slice(i + 1), did = S.did; S.why = ""; S.did = ""; const o = S.at === "order" ? O.get(S.id) : undefined;
    if (k === "clear") S.mine = false; if (k === "filt") { S.filt = !S.filt; return null; } if (k === "map") { S.map = !S.map; return null; } if (k === "save") { if (!this.saved.delete(v)) this.saved.add(v); return null; } if (k === "cmp") { S.cmp = S.cmp.includes(v) ? S.cmp.filter((x) => x !== v) : [...S.cmp, v].slice(0, 3); return null; } if (k === "cmpoff") { S.cmp = []; return null; } if (k === "saidgo") return null;
    if (k === "saidbad") { if (this.h.online()) void this.reports?.reportWords?.(v).then((ok) => { if (ok) { S.did = this.t("bc_said_told"); this.h.did?.(null); } }); return null; }
    if (k === "phr") { this.pho = { open: v, told: "" }; return null; } if (k === "phs") { const [id = "", why = ""] = v.split(":"); if (this.h.online()) void this.reports?.reportPhoto(id, why).then((ok) => { if (ok) this.pho = { open: "", told: id }; }); return null; }
    if (k === "unfollow" || k === "follow") { if (this.h.online()) this.followDo(k, v); return null; } if (k === "followed") { this.follows.find((f) => f.id === v)?.back(); return null; }
    if (k === "open") { S.open = v; if (!v) S.did = did; if (o?.asked === "no") o.asked = ""; return undefined; } if (k === "paper" && o) { this.paper(o); return null; } if (k === "cal" && o) { const w = this.when2(o), m = this.sync(o); if (w) calKeep(`${o.svc} ${o.id}`, calFile({ ref: `booking-${o.id}`, title: m.title, from: o.at, to: w.to, where: w.where, note: [m.by.name, m.what, ...o.codes.map((c) => c.code)].filter(Boolean).join("\n") }, this.h.now())); return null; } if (k === "drop" && o) { O.notPaid(o.id); O.drop(o.id); S.open = ""; return null; }
    if (!this.h.online()) return ["code", "askq", "again", "share", "lend", "part", "yes", "cancel", "pay", "thanks", "lower"].includes(k) ? null : undefined;
    if (k === "code") { const c = S.code.trim() ? fsCode(S.code, this.h.unit(), this.h.now()) : null; S.noCode = !c; if (c && "off" in c) S.off = { ref: c.ref, amount: c.off }; else if (c) S.gift = { card: c.card, left: c.left }; return null; }
    if (k === "askq") { const q = S.q.trim().replace(/\s+/g, " "); S.bad = !spAskOk(q); if (!S.bad) { for (const of of v.split(",").slice(0, 3)) this.questions.push({ id: `q${++this.fn}`, of, q, a: "" }); S.q = ""; } return null; }
    if (!o) return undefined; const no = (w: string | undefined): null => { S.why = this.whyWord(w ?? ""); this.sync(o); return null; };
    if (k === "lower") { const r = this.relook(o); return r && !r.ok ? no(r.why) : null; }
    if (k === "again") { if (o.state === "paying" && !o.lender) return { do: "pay", order: o.id, amount: O.open(o) }; const r = O.pay(o.id); return r.ok ? { do: "pay", order: o.id, amount: r.ask! } : no(r.why); }
    if (k === "thanks") { const r = O.thanks(o.id, Number(v)); return r.ok ? { do: "pay", order: o.id, amount: r.ask! } : no(r.why); } if (k === "share") { O.notPaid(o.id); const r = O.share(o.id, ["me", ...Array.from({ length: S.people - 1 }, (_, n) => `friend${n + 2}`)]); if (!r.ok) return no(r.why); S.links[o.id] = `${this.h.code()}${this.h.code()}`; S.open = ""; return null; } if (k === "part") { const p = o.parts[0]; return p && !p.ref ? { do: "pay", order: o.id, amount: p.amount } : null; }
    if (k === "lend") { const x = fsLoans(O.total(o), this.h.unit()).find((y) => y.id === v); if (!x) return null; O.notPaid(o.id); const r = O.lend(o.id, x.lender); return r.ok ? null : no(r.why); }
    if (k === "yes") { const r = O.yes(o.id, Number(v)); if (!r.ok) return no(r.why); if (r.ask) return { do: "pay", order: o.id, amount: r.ask }; if (!r.wait) { S.did = this.t("bc_st_n_done"); this.sync(o); if (o.owed) return { do: "back", order: o.id, amount: o.owed }; } return null; }
    if (k === "cancel") { const r = O.cancel(o.id, Number(v)); S.open = ""; if (!r.ok) return no(r.why); this.sync(o); return o.owed ? { do: "back", order: o.id, amount: o.owed } : null; }
    return undefined;
  }
  protected booked(): boolean { return true; }
  override paid(id: string, n: number, ref: string): boolean { const O = this.O, o = O.get(id); if (!o) return false; const next = o.next?.paying ? (o.next.tag === "thanks" ? "bc_of_thanked" : "bc_st_n_done") : "", r = O.paid(id, n, ref, o.parts.length && !next ? { who: "me" } : {}); if (!r.ok && o.owed) O.refunded(id, o.owed, `back-${ref}`); if (r.ok) { this.S.open = ""; if (next) this.S.did = this.t(next); } else this.S.why = this.whyWord(r.why!); this.sync(o); return r.ok; }
  override refunded(id: string): void { const o = this.O.get(id); if (o?.owed) { this.O.refunded(id, o.owed, `back-${id}-${o.back.length}`); this.sync(o); } }
  override owing(id: string): number { return this.O.get(id)?.owed ?? 0; }
  /** The others who pay, a lender, the business's answers: the sandbox plays them. */
  override waits: readonly string[] = ["yes", "share", "lend", "askq"];
  override later(a: string, id: string): MpAsked {
    if (a.startsWith("askq")) { for (const q of this.questions) q.a ||= "Yes. We are happy to help."; return null; } const O = this.O, o = O.get(id); if (!o) return null;
    if (a === "share") { for (const p of o.parts.slice(1)) O.paid(id, p.amount, `other-${id}-${p.who}`, { who: p.who }); this.sync(o); if (o.state === "booked") this.made.push(id); return null; } if (a.startsWith("lend")) { const r = O.lent(id, true, `loan-${id}`); this.sync(o); if (r.ok) this.made.push(id); return null; }
    if (o.asked !== "sent") return null; const r = O.says(id, true); if (r.ok && !r.ask) this.S.did = this.t("bc_st_n_done"); this.sync(o); return o.owed ? { do: "back", order: id, amount: o.owed } : null;
  }
  protected ahead(n: number, from = 1): [string, string][] { return Array.from({ length: n }, (_, i): [string, string] => { const d = bkDay(this.today(), i + from); return [d, this.date(d)]; }); }
}
const SHP_WHY: Record<string, string> = { lender_asked: "bc_bm_asks", no_gift: "bc_gift_no", no_cover: "bc_bm_no_cover", no_plan: "bc_bm_no_plan", plan: "bc_alert_pass", cheaper: "bc_alert_cheap", over: "bo_why_over", not_now: "bo_why_over", changed: "bc_st_w_changed", same: "bc_st_w_same", too_near: "bc_st_w_near", pay_first: "bo_why_pay_first", past: "bo_why_past", time: "bo_why_time", closed: "bo_why_time" };
