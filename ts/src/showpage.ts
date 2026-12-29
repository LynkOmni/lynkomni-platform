/** Events and cinema for a customer on the live bookings (section 8; blueprint 64.12.12; services/shows.py): every organiser's events, places on the organiser's own picture, tickets with
 *  codes for this phone, a ticket passed on by a link for no more than was paid, and a choice when an event moves. The page asks through ts/src/showcloud.ts and shows only what the cloud
 *  answered. The sample town has its own page (ts/src/bookshow.ts). Words bc_ (web/bookcust), pp_ and bo_ (web/office). */
import { bkDate } from "./booklive.js";
import { MpPart } from "./bookmore.js";
import type { MpAsked, MpHost, MpOrder } from "./bookmore.js";
import type { EvSection } from "./eventlive.js";
import { noticeHtml } from "./errorbox.js";
import { skeletonHtml } from "./placeholder.js";
import { PlacePlan } from "./placeplan.js";
import { PlanPick } from "./planpick.js";
import type { ScLink, ScOrder, ScShop, ShowRide } from "./showcloud.js";
import type { ShEvent } from "./showlive.js";

export interface SpHost extends MpHost { live: { C: ShowRide; paying: (order: string, amount: number, code: string) => void; draw: () => void } }
interface SpState { at: "list" | "one" | "order" | "link"; id: string; why: string; did: string; open: "" | "pass" | "cancel"; svc: "event" | "cinema"; shop: string; sec: string; n: number; /** How many of n are children and seniors, where they pay less. */ kids: number; seniors: number; adult: boolean; seats: string[]; price: "all" | "half" | "free"; give: number }
const SP_WHY: Record<string, string> = { limit: "bc_e_w_limit", full: "bo_why_full", apart: "bc_e_w_apart", adult: "bc_e_w_adult", taken: "pp_k_taken", not_open: "bc_e_w_not_open", no_event: "bo_why_past", line: "bc_e_w_line", hold_over: "bc_e_w_over", time_over: "bc_e_w_over", too_late: "bo_why_past", offline: "bc_offline", state: "bo_why_already", none: "bo_why_already" };
const spBegin = (svc: SpState["svc"]): SpState => ({ at: "list", id: "", why: "", did: "", open: "", svc, shop: "", sec: "", n: 2, kids: 0, seniors: 0, adult: false, seats: [], price: "all", give: 1 });

export class HousePart extends MpPart<SpState> {
  S: SpState = spBegin("event"); private seating: PlanPick | null = null; /** Orders whose codes this phone has asked for since it was opened. */ private shown = new Set<string>(); /** A link somebody opened: the organiser's handle and the code after the #. */ got: { shop: string; code: string; x: ScLink } | null = null;
  constructor(private host: SpHost) { super(host, ["event", "cinema"]); }
  private get C(): ShowRide { return this.host.live.C; }
  private shop(id = this.S.shop): ScShop | undefined { return this.C.shops.get(id); }
  protected override money(n: number): string { return this.k.money(n, this.S.at === "link" && this.got ? this.got.x.currency : this.shop()?.currency ?? this.h.currency()); }
  private zone(): string { return this.S.at === "link" && this.got ? this.got.x.zone : this.shop()?.zone ?? this.h.zone(); }
  protected override clock(s: number): string { return new Intl.DateTimeFormat(this.k.locale, { hour: "2-digit", minute: "2-digit", timeZone: this.zone() }).format(s * 1000); }
  protected override when(s: number): string { return `${this.date(bkDate(s, this.zone()))}, ${this.clock(s)}`; }
  start(svc: string): void { this.S = spBegin(svc as SpState["svc"]); if (this.h.online()) void this.C.seek(); }
  /** Why the cloud did not do it, in this page's words. */
  refused(why: string): void { this.S.why = SP_WHY[why] ?? "bo_why_full"; }
  private ev(): ShEvent | undefined { return this.shop()?.E.events.get(this.S.id); }
  private o(): ScOrder | undefined { return this.C.orders.get(this.S.id); }
  private word(o: ScOrder): string { return o.tickets.map((t) => t.seat || t.section).join(", "); }
  /** The orders as the other pages list them. */
  private sync(): void { this.orders.clear(); for (const o of this.C.orders.values()) this.orders.set(o.id, { id: o.id, svc: o.event.kind, by: { name: this.shop(o.shop)?.name ?? "", handle: this.shop(o.shop)?.handle ?? "" }, title: o.event.name, what: this.word(o), at: o.event.at, total: o.total, paid: o.paid, back: o.owed, back_done: false, until: o.until, codes: o.tickets.flatMap((t) => { const c = this.C.codes.get(t.id); return c && !this.given(o, t.id) ? [{ name: t.seat || t.section, code: c }] : []; }), state: o.state === "off" ? "cancelled" : o.state }); }
  private given(o: ScOrder, t: string): boolean { return o.gives.some((g) => g.tickets.includes(t)); }
  override coming(): MpOrder[] { this.sync(); return super.coming().filter((o) => o.at > this.h.now() - 86400); }

  // ---- what is on
  private events(): string {
    const S = this.S, C = this.C, top = this.head(this.t(`bc_s_${S.svc}`)), l = [...C.shops.values()].flatMap((x) => [...x.E.events.values()].filter((e) => e.kind === S.svc).map((e) => ({ x, e }))).sort((a, b) => a.e.at - b.e.at || (a.e.name < b.e.name ? -1 : 1));
    if (!C.shops.size && (C.state === "asking" || (C.state === "" && this.h.online()))) return `${top}<div data-wait-area data-shape="list">${skeletonHtml("list", this.t("loading"))}</div>`; if (!C.shops.size && C.state === "lost" && this.h.online()) return top + noticeHtml(this.t, { level: "error", text: this.t("fd_our_side"), fix: { label: this.t("fd_try_again"), act: "mp:seek" } });
    return `${top}${this.say()}${this.list(l.map(({ x, e }) => { this.S.shop = x.business; const n = x.E.left(e.id), low = Math.min(...e.sections.map((s) => x.E.price(e.id, s.id, 1))), r = this.row(`one:${x.business}:${e.id}`, e.kind === "cinema" ? "ui-grid" : "ui-bolt", e.name, [x.name, this.when(e.at), e.opens > this.h.now() ? this.t("bc_e_open", { when: this.when(e.opens) }) : this.t("bc_e_left", { n: this.num(n.places) })], this.money(low), n.places + n.chairs ? "" : this.t("bo_why_full")); this.S.shop = S.shop; return r; }))}`;
  }
  private sec(e: ShEvent): EvSection { const s = e.sections.find((x) => x.id === this.S.sec) ?? e.sections[0]!; this.S.sec = s.id; return s; }
  private picture(e: ShEvent): PlanPick | null {
    if (!e.plan) return null; const P = PlacePlan.from(JSON.stringify(e.plan)), took = new Set(this.shop()!.E.seats(e.id)), old = this.seating, k = new PlanPick({ t: this.t, esc: (x) => this.e(x), num: (n) => this.num(n), money: (n) => this.money(n), act: "mp:pk", people: () => this.S.n, own_alone: true }, P, new Set([...P.names()].filter(([, w]) => took.has(w)).map(([i]) => i))); k.seats = this.S.seats; if (old) { k.zoom = old.zoom; k.note = old.note; } return (this.seating = k);
  }
  private one(): string {
    const S = this.S, x = this.shop(), e = this.ev(); if (!x || !e) { S.at = "list"; return this.events(); } const top = `${this.head(e.name)}${this.sub(x.name)}${this.big(this.when(e.at))}`, rules = [this.t("bc_e_limit", { n: this.num(e.limit) }), e.back_h === null ? this.t("bc_e_ends") : this.t("bo_free_until", { time: this.when(e.at - e.back_h * 3600) }), this.t("bc_e_pass_rule")]; const w = e.line ? this.C.lines.get(`${x.business}|${e.id}`) : undefined, soon = e.opens > this.h.now(), out = this.acts(this.btn("leave", this.t("bc_e_leave")));
    if (soon) return `${top}${this.info(this.t("bc_e_open", { when: this.when(e.opens) }))}${e.line ? (w ? `<h2 class="bc-g">${this.e(this.t("bc_e_line"))}</h2>${this.sub(this.t("bc_e_line_how"))}${out}` : `${this.say()}${this.acts(this.btn("join", this.t("bc_e_join"), "primary"))}`) : ""}${this.facts([...(e.line ? [this.t("bc_e_fair")] : []), ...rules])}`;
    if (e.line && !w?.until) { if (w) this.C.watch(x.business); return `${top}${w ? `<h2 class="bc-g">${this.e(this.t("bc_e_line"))}</h2>${this.big(this.t("bc_e_place", { n: this.num(w.place) }))}${this.sub(this.t("bc_e_line_how"))}${out}` : `${this.say()}${this.acts(this.btn("join", this.t("bc_e_join"), "primary"))}`}${this.facts(rules)}`; } const turn = w?.until ? this.info(this.t("bc_e_turn", { time: this.clock(w.until) }), "success") : "";
    const s = this.sec(e), most = Math.min(e.limit, 20); S.n = Math.min(S.n, most); S.seats = S.seats.slice(-S.n); const pic = this.picture(e), free = x.E.free(e.id, s.id), best = s.kind === "stand" || pic ? null : x.E.together(e.id, s.id, S.n), L = e.less ?? {}; if (L.kids === undefined) S.kids = 0; if (L.seniors === undefined) S.seniors = 0; if (S.kids + S.seniors > S.n) S.kids = S.seniors = 0; const total = x.E.cost(e.id, s.id, S.n, S)!, up = (k: "kids" | "seniors"): number => most - S.n + S[k];
    const rows = e.sections.map((y) => this.row(`sec:${y.id}`, y.id === s.id ? "ui-check" : "ui-bolt", y.kind === "stand" && y.id !== this.t("bc_e_stand") ? `${y.id} · ${this.t("bc_e_stand")}` : y.kind === "chair" ? `${y.id} · ${this.t("bc_e_chair")}` : y.id, [this.t(y.kind === "chair" ? "bc_e_chairs" : "bc_e_left", { n: this.num(x.E.free(e.id, y.id)) })], this.money(x.E.price(e.id, y.id, 1)), x.E.free(e.id, y.id) ? "" : this.t("bo_why_full")));
    return `${top}${turn}${this.list(rows, "most_used")}${e.less ? this.form(this.count("adults", this.t("bc_f_adults"), S.n - S.kids - S.seniors, most - S.kids - S.seniors), ...(L.kids === undefined ? [] : [this.count("kids", this.t("bc_m_kids"), S.kids, up("kids"))]), ...(L.seniors === undefined ? [] : [this.count("seniors", this.t("bc_m_seniors"), S.seniors, up("seniors"))])) : this.form(this.count("n", this.t("co_unit_tickets"), S.n, most, 1))}${pic ? pic.html() : ""}${best ? this.big(best.join(", ")) : s.kind !== "stand" && !pic && free >= S.n ? this.info(this.t("bc_e_w_apart")) : ""}${e.adult ? this.ticks(this.tick("adult", S.adult, this.t("bc_e_adult"))) : ""}${this.say()}<div class="bc-buy">${this.sums([], total)}${free < S.n ? this.info(this.t("bo_why_full")) : this.acts(this.btn("pay", this.t(total ? "bc_pay_now" : "bc_book"), "primary"))}</div>${this.facts(rules)}`;
  }

  // ---- a ticket
  private order(): string {
    const S = this.S, o = this.o(); if (!o) { S.at = "list"; return this.events(); } S.shop = this.C.orders.get(o.id)!.shop; this.sync(); const m = this.orders.get(o.id)!, now = this.h.now(); if (o.state === "booked" && this.h.online() && !this.shown.has(o.id)) this.fresh(o.id); if (o.state === "held") return `${this.head(o.event.name)}${this.heldLine(m)}${this.big(m.what)}${this.say()}${this.acts(this.btn("again", this.t("bc_pay_now"), "primary"), this.btn("letgo", this.t("bo_cancel_booking")))}`;
    const live = o.state === "booked" && o.tickets.length > 0, free = o.tickets.filter((t) => t.state === "sold" && !this.given(o, t.id)), ask = o.ask && live && now < o.ask.until ? `<section class="bc-ask">${this.info(this.t("bc_e_moved", { when: this.when(o.event.at) }), "warning")}${this.acts(this.btn("choose:day", this.t("bc_e_new_day"), "primary"), this.btn("choose:money", this.t("bc_l_back")))}</section>` : "";
    const links = o.gives.map((g) => { const c = this.C.links.get(g.id); return `<section class="bc-ask">${this.info(this.t("bc_e_link"))}${this.sub(`${g.tickets.map((i) => { const t = o.tickets.find((y) => y.id === i); return t ? t.seat || t.section : ""; }).join(", ")} · ${g.price ? this.money(g.price) : this.t("bc_free")}`)}${c ? `<p class="bc-link" dir="ltr">${this.e(this.link(c))}</p>` : ""}${this.acts(this.btn(`unlink:${g.id}`, this.t("bc_e_unlink")))}</section>`; }).join("");
    S.give = Math.min(Math.max(1, S.give), Math.max(1, free.length)); const paid = free.slice(0, S.give).reduce((n, t) => n + t.price, 0), pass = S.open === "pass" ? this.box(this.t("bc_e_pass"), `${this.info(this.t("bc_e_pass_how"))}${this.form(...(free.length > 1 ? [this.count("give", this.t("co_unit_tickets"), S.give, free.length, 1)] : []), this.pick("price", this.t("bc_e_price"), S.price, [["all", this.money(paid)], ["half", this.money(Math.floor(paid / 2))], ["free", this.t("bc_free")]]))}`, this.btn("pass", this.t("bc_share_go"), "primary")) : "";
    const can = live && o.back_until !== null && now <= o.back_until && !o.tickets.some((t) => t.state === "in" || t.state === "out"), b = ask || S.open || !live ? [] : [...(free.length && now < o.event.at ? [this.btn("open:pass", this.t("bc_e_pass"), "secondary", false)] : []), ...(can ? [this.btn("open:cancel", this.t("bo_cancel_booking"), "secondary", false)] : [])];
    return `${this.head(this.t("bc_ticket"))}${this.say()}${o.event.stopped ? this.info(this.t("bc_e_off"), "warning") : ""}${ask}${o.state === "booked" && !live ? `${this.big(`${o.event.name}, ${this.when(o.event.at)}`)}${this.info(this.t("bc_e_passed"))}` : this.card(m)}${o.owed ? this.info(this.t("bc_back_waits", { amount: this.money(o.owed) })) : o.paid && o.state === "booked" ? this.sub(this.t("bc_paid", { amount: this.money(o.paid) })) : ""}${links}${pass}${S.open === "cancel" ? this.askCancel(m, o.paid) : ""}${this.acts(...b)}${this.h.under?.({ id: o.id, state: o.state === "booked" ? "confirmed" : "cancelled" }) ?? ""}`;
  }
  private link(code: string): string { return `lynkomni.com/booking/ticket#${this.shop()?.handle || this.S.shop}~${code}`; }
  private linkPage(): string { const G = this.got!, x = G.x, e = x.event; return `${this.head(e.name)}${this.sub(x.name)}${this.big(this.when(e.at))}${this.big(x.tickets.map((t) => t.seat || t.section).join(", "))}${e.adult ? this.ticks(this.tick("adult", this.S.adult, this.t("bc_e_adult"))) : ""}${this.say()}<div class="bc-buy">${this.sums([], x.price)}${x.own ? this.info(this.t("bc_e_link")) : this.acts(this.btn("take", this.t(x.price ? "bc_pay_now" : "bc_book"), "primary"))}</div>${this.facts([this.t("bc_e_pass_how"), this.t("bc_e_ends")])}`; }
  html(): string { const S = this.S; return S.at === "link" && this.got ? this.linkPage() : S.at === "order" ? this.order() : S.at === "one" ? this.one() : this.events(); }

  // ---- steps
  input(f: string, v: string, on: boolean): void { const S = this.S; S.why = ""; if (f === "n") { S.n = Number(v) || 1; S.seats = S.seats.slice(0, S.n); } else if (f === "adults" || f === "kids" || f === "seniors") { const x = Number(v) || 0, a = f === "adults" ? x : S.n - S.kids - S.seniors; if (f !== "adults") S[f] = x; S.n = a + S.kids + S.seniors; if (!S.n) { S.n = 1; } S.seats = S.seats.slice(0, S.n); } else if (f === "adult") S.adult = on; else if (f === "price") S.price = v as SpState["price"]; else if (f === "give") S.give = Number(v) || 1; }
  act(a: string): MpAsked {
    const S = this.S, [k = "", ...r] = a.split(":"), v = r.join(":"), was = S.did; S.why = ""; S.did = ""; if (k === "back") { S.open = ""; if (S.at === "order") return { do: "mine" }; if (S.at === "list") return { do: "home" }; S.at = "list"; S.seats = []; return null; }
    if (k === "one") { const [m = "", id = ""] = v.split(":"); Object.assign(S, spBegin(S.svc), { at: "one", shop: m, id }); this.seating = null; return null; } if (k === "sec") { S.sec = v; S.seats = []; return null; } if (k === "open") { S.open = v as SpState["open"]; S.price = "all"; S.did = v ? "" : was; return null; } if (k === "order") { this.show(v); return null; }
    if (k === "pk") { const p = this.seating, e = this.ev(); if (!p || !e) return null; p.act(v); S.seats = p.seats; const of = (q: string): string => e.sections.find((c) => c.rows.some((y) => { const n = q.slice(y.id.length); return q.startsWith(y.id) && /^\d+$/.test(n) && Number(n) >= 1 && Number(n) <= y.seats && !y.not?.includes(Number(n)); }))?.id ?? ""; if (p.areas.size) { const to = p.P.title(p.P.part([...p.areas.keys()][0]!)!); p.areas.clear(); S.seats = []; if (e.sections.some((c) => c.id === to)) S.sec = to; } else if (S.seats.length) { S.sec = of(S.seats.at(-1)!); S.seats = S.seats.filter((q) => of(q) === S.sec); } return null; }
    if (this.h.online()) void this.ask(k, v); return null;
  }
  /** Opens one order; its codes are made new for this phone. */
  show(id: string): void { const S = this.S; S.at = "order"; S.id = id; S.open = ""; const o = this.C.orders.get(id); if (o) S.shop = o.shop; this.shown.delete(id); }
  private fresh(id: string): void { this.shown.add(id); void this.C.show(id); }
  /** A link that was opened: handle and code after the #. */
  async opened(hash: string): Promise<boolean> { const [handle = "", code = ""] = hash.replace(/^#/, "").split("~"); if (!this.C.shops.size) await this.C.seek(); const x = [...this.C.shops.values()].find((y) => y.handle === handle || y.business === handle), l = x && code ? await this.C.link(x.business, code) : null; if (!x || !l) { this.S.at = "list"; if (!this.S.why) this.refused("none"); this.host.live.draw(); return false; } this.got = { shop: x.business, code, x: l }; this.S = { ...spBegin(l.event.kind), at: "link", shop: x.business }; this.host.live.draw(); return true; }
  private async ask(k: string, v: string): Promise<void> {
    const S = this.S, L = this.host.live, C = L.C; if (k === "seek") { await C.seek(); return; } if (C.busy) return; const pay = async (id: string): Promise<void> => { const r = await C.pay(id); if (r?.code) L.paying(id, r.amount, r.code); }, got = async (x: { order: string; amount: number } | null): Promise<void> => { if (!x) return; if (x.amount > 0) { S.at = "order"; S.id = x.order; S.open = ""; await pay(x.order); } else this.show(x.order); };
    if ((k === "join" || k === "leave") && S.at === "one") { await C.line(S.shop, k, S.id); return; }
    if (k === "pay" && S.at === "one") { const e = this.ev(); if (e) await got(await C.hold(S.shop, { event: e.id, section: S.sec, ...(S.seats.length === S.n ? { seats: S.seats } : { n: S.n }), ...(S.kids ? { kids: S.kids } : {}), ...(S.seniors ? { seniors: S.seniors } : {}), adult: S.adult, needs_chair: this.sec(e).kind === "chair" })); }
    else if (k === "take" && this.got) { const G = this.got, x = await C.take(G.shop, G.code, S.adult); if (x) this.got = null; await got(x); }
    else { const o = this.o(), id = S.id; if (o && k === "again") await pay(id); else if (o && k === "letgo") { if (await C.act(id, "let_go")) S.at = "list"; } else if (o && k === "cancel") { if (await C.act(id, "cancel")) S.open = ""; } else if (o && k === "choose") await C.act(id, "choose", { what: v }); else if (o && k === "unlink") { if (await C.act(id, "ungive", { give: v })) await C.show(id); } else if (o && k === "pass") { const l = o.tickets.filter((t) => t.state === "sold" && !this.given(o, t.id)).slice(0, S.give), sum = l.reduce((n, t) => n + t.price, 0); if (await C.give(id, l.map((t) => t.id), S.price === "all" ? sum : S.price === "half" ? Math.floor(sum / 2) : 0)) S.open = ""; } }
    L.draw();
  }
  protected booked(): boolean { return false; }                          // only the cloud books here
  sample(): MpAsked { return null; }
}
/** Opened once the later part has arrived. */
export const spHouse = (h: SpHost): HousePart => new HousePart(h);
