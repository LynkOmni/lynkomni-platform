/** Tables on a selling device (LynkPOS in a restaurant, a bar or a canteen), the one part every device shares, on ts/src/tilltables.ts:
 *  open a table, order by guest and course, allergies that travel with the dish, sending to the kitchen, bringing dishes out, moving and
 *  joining tables, and the bill, split between the guests to the last coin and paid through the till's own payment step (tillpart.ts).
 *  Words: web/pos (prefix tb_); acts tb:…; styles web/shell/till.css. The room itself is drawn by LynkLayout, never here. */
import { noticeHtml } from "./errorbox.js";
import type { TillCart } from "./tillcart.js";
import type { TlRes } from "./tilllive.js";
import type { TpItem } from "./tillprice.js";
import { LiveTables, type TbDish, type TbTable } from "./tilltables.js";

type TbT = (k: string, v?: Record<string, string | number>) => string;
export interface TbHost {
  t: TbT; icon: (id: string) => string; money: (n: number) => string; name: (sku: string) => string; clock: (at: number) => string; now: () => number; who: () => string; id: () => string;
  /** What the plan holds: open tables at once (null for no limit) and splitting a bill. */ limits: () => { tables: number | null; split: boolean };
  emit: (type: string, payload: Record<string, unknown>) => void;
  /** A manager or the owner says yes with their own PIN (tillpart second). */ second: (run: (yes?: string) => TlRes, done: string) => void; manager: (person: string) => boolean;
  /** The bill's sale is in the basket; the device opens its payment step for this amount. */ pay: (amount: number) => void;
  /** The basket of a bill goes on: the sale already recorded for it, if any. */ resumed: (cart: string) => void;
  /** The room as LynkLayout drew it, with where each table stands; without it the tables are a list. */ room?: () => TbRoom | null;
  /** What a dish is, in the business's own words. */ about?: (sku: string) => string;
  /** The small picture of a dish. */ pic?: (sku: string) => string;
  /** Who can take over a table. */ team?: () => readonly { id: string; name: string }[];
  /** A card for the bill: the licensed partner is asked to keep an amount on the guest's card, and answers. soon: no partner is signed here yet. */
  card?: { soon: () => boolean; ask: (amount: number, answer: (ok: boolean) => void) => void; pay: (amount: number) => void }; decimals?: () => number; digits?: (s: string) => string;
  buttons?: () => { primary: string; ghost: string; link: string }; /** The till's own line for the service charge. */ service: string }
export interface TbRoom { svg: string; w: number; h: number; tables: readonly { name: string; chairs: number; x: number; y: number }[] }
/** Why a dish is on the house, and why a paid table is opened again. */
export const TB_FREE = ["waited", "wrong", "gift", "other"] as const, TB_AGAIN = ["more", "mistake", "other"] as const;
export const TB_ALLERGENS = ["gluten", "milk", "eggs", "nuts", "fish", "soya"] as const;
const TB_ROOM = 24, TB_GUESTS = 12;
export type TbView = "" | "new" | "table" | "allergy" | "move" | "bill" | "house" | "waiter" | "hold" | "paid" | "again" | "dish" | "guests" | "about" | "cut";
const tbEsc = (s: unknown): string => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export class TablePart {
  view: TbView = ""; tables: LiveTables; private at = ""; private seat = 0; private course = 1; private label = ""; private guests = 2; private pick: { sku: string; got: Record<string, string[]> } | null = null;
  /** The dish whose note is being typed, and the words so far. */
  private noting = ""; private said_ = "";
  /** The dish or the paid table asked about, why, the amount typed, and whether the room is a list. */
  private about = ""; private why = ""; private sum = ""; private list = false; private last = ""; private find = ""; private sort: "time" | "sum" | "name" = "time"; private mineOnly = false; private asking = false; private name = ""; private code = ""; private bp = 1000;
  private how: "" | "even" | "seats" | "lines" = ""; private mine: Record<string, number> = {}; private paying = ""; private waits: Record<string, string> = {}; private note: { ok: boolean; text: string; warn?: boolean } | null = null; private uuid: Record<string, string> = {}; private ticket: Record<string, { order: string; line: number }> = {}; private carts: Record<string, string> = {}; private only = "";
  constructor(readonly cart: TillCart, menu: readonly TpItem[], price: (sku: string) => number | null, private readonly h: TbHost, service: { bp: number; from_guests: number } = { bp: 0, from_guests: 1 }) { this.tables = new LiveTables(menu, price, h.now, service); }
  private t: TbT = (k, v) => this.h.t(k, v);
  private btn(act: string, word: string, kind: "primary" | "ghost" | "link" = "ghost", off = "", name = ""): string { const c = (this.h.buttons?.() ?? { primary: "primary", ghost: "", link: "link" })[kind]; return `<button type="button"${c ? ` class="${c}"` : ""} data-act="tb:${tbEsc(act)}"${off ? ` disabled data-why="${tbEsc(this.t(off))}"` : ""}${name ? ` aria-label="${tbEsc(`${word}: ${name}`)}"` : ""}>${tbEsc(word)}</button>`; }
  private chips(act: string, list: readonly (readonly [string, string])[], on: readonly string[], label = "", line = false): string { return `<div class="tp-chips${line ? " tb-line acl-scroll" : ""}" role="group"${label ? ` aria-label="${tbEsc(label)}"` : ""}>${list.map(([k, w]) => `<button type="button" class="tp-chip" data-act="tb:${act}:${tbEsc(k)}" aria-pressed="${on.includes(k)}">${tbEsc(w)}</button>`).join("")}</div>`; }
  private say(): string { return this.note ? noticeHtml(this.t, this.note.ok ? { level: "success", text: this.note.text } : this.note.warn ? { level: "warning", text: this.note.text, how: this.t("tb_ask_guest") } : { level: "error", text: this.note.text, how: this.t("fd_choose_other") }) : ""; }
  private no(why: string | undefined): void { const w = (why ?? "tl_why_state").replace("tl_why_", ""); this.note = { ok: false, text: this.t(["table", "out", "split", "waiting"].includes(w) ? `tb_why_${w}` : `tp_why_${w}`) }; }
  private now_(): TbTable | null { return this.at ? this.tables.get(this.at) : null; }
  private title(t: TbTable): string { return t.bar ? t.names.join(" + ") : this.t("table", { label: t.names.join(" + ") }); }
  private guest(n: number): string { return n ? this.t("tb_guest", { n }) : this.t("tb_all"); }
  private taken(): string[] { return this.tables.tables.filter((t) => !t.closed).flatMap((t) => t.names); }
  private free(): string[] { const X = this.taken(), R = this.h.room?.(); return (R ? R.tables.map((x) => x.name) : Array.from({ length: TB_ROOM }, (_, i) => String(i + 1))).filter((n) => !X.includes(n)); }
  /** Open tables now, for the plan's limit and the device's own bar. */
  open(): number { return this.tables.tables.filter((t) => !t.closed).length; }
  mayOpen(): boolean { const m = this.h.limits().tables; return m === null || this.open() < m; }
  /** The table on screen, "" for none. */
  now(): string { return this.now_()?.id ?? ""; }
  /** Leaves every step (Lock, another person); the tables stay as they are. */
  shut(): void { this.about = ""; this.why = ""; this.sum = ""; this.noting = ""; this.said_ = ""; this.view = ""; this.note = null; this.pick = null; this.how = ""; this.mine = {}; this.drop(); }
  /** The payment step was left without paying. */
  drop(): void { this.paying = ""; if (this.cart.id && Object.values(this.carts).includes(this.cart.id)) { this.cart.id = ""; this.h.resumed(""); } }
  said(): string { if (this.view || !this.note) return ""; const x = this.note.text; this.note = null; return x; }

  private head(word: string, back = "close", go = ""): string { return `<div class="tp-head">${this.btn(back, this.t("tp_back"), "link")}<h2>${tbEsc(word)}</h2>${go ? `<span class="tb-acts tb-end">${go}</span>` : ""}</div>`; }
  html(): string {
    const t = this.now_(); if (this.view === "new") return this.newHtml(); if (this.view === "paid") return this.paidHtml(); if (this.view === "again") return this.againHtml(); if (!t) return this.roomHtml();
    return this.view === "table" ? this.tableHtml(t) : this.view === "allergy" ? this.allergyHtml(t) : this.view === "move" ? this.moveHtml(t) : this.view === "bill" ? this.billHtml(t) : this.view === "house" ? this.houseHtml(t) : this.view === "waiter" ? this.waiterHtml(t) : this.view === "hold" ? this.holdHtml(t) : this.view === "dish" ? this.dishMore(t) : this.view === "guests" ? this.guestsHtml(t) : this.view === "about" ? this.aboutHtml() : this.view === "cut" ? this.cutHtml(t) : this.roomHtml();
  }
  private roomHtml(): string {
    const L = this.tables.tables.filter((t) => !t.closed), lim = this.h.limits().tables, R = this.h.room?.() ?? null, plan = !!R && !this.list, done = this.tables.done().length;
    return `<div class="tp-step tb-wide">${this.say()}<div class="tp-row">${this.btn("new", this.t("open_table"), "primary", this.mayOpen() && this.free().length ? "" : "tb_full")}${lim === null ? "" : `<span class="tp-note">${this.open()}/${lim}</span>`}${done ? this.btn("paidlist", `${this.t("tb_paid_list")}: ${done}`) : ""}${R ? `<span class="tb-end">${this.chips("as", [["plan", this.t("tb_plan")], ["list", this.t("tb_list")]], [plan ? "plan" : "list"], this.t("tables"))}</span>` : ""}</div>${this.asksHtml()}
      ${plan ? this.planHtml(R!) + (L.some((t) => t.bar) ? this.cards(L.filter((t) => t.bar)) : "") : L.length ? `${this.finder()}<div id="tbFound">${this.cards(this.found(L))}</div>` : `<p class="tp-note">${tbEsc(this.t("tb_none"))}</p>`}</div>`;
  }
  /** What guests sent from the code on their table: nothing goes to the kitchen before somebody takes it. */
  private asksHtml(): string { const A = this.tables.asks; return A.length ? `<ul class="tp-list tb-asks">${A.map((a) => `<li><span><strong>${tbEsc(this.t("table", { label: a.table }))}</strong> · ${tbEsc(this.t("tb_asks"))}<br><small>${tbEsc(a.dishes.map((d) => `${this.h.name(d.sku)} × ${d.qty}${d.note ? ` (${d.note})` : ""}`).join(", "))}</small></span><span class="tb-acts">${this.btn(`takeask:${a.id}`, this.t("tp_ord_take"), "primary", "", this.t("table", { label: a.table }))}${this.btn(`noask:${a.id}`, this.t("tp_ord_refuse"), "ghost", "", this.t("table", { label: a.table }))}</span></li>`).join("")}</ul>` : ""; }
  private finder(): string { const w = tbEsc(this.t("tb_find")); return `<label class="tp-field"><span>${w}</span><input id="tbFind" type="search" data-tb="find" data-recents autocomplete="off" value="${tbEsc(this.find)}" aria-label="${w}" placeholder="${tbEsc(this.t("tb_find_eg"))}"></label>${this.chips("sort", [["time", this.t("tb_sort_time")], ["sum", this.t("tb_sort_sum")], ["name", this.t("tb_sort_name")]], [this.sort], this.t("tb_find"))}${this.chips("minetoo", [["1", this.t("tb_mine")]], [this.mineOnly ? "1" : ""])}`; }
  private sumOf(t: TbTable): number { return t.closed ? t.bills.reduce((a, b) => a + b.amount, 0) : this.tables.owed(t.id).total; }
  private found(L: readonly TbTable[]): TbTable[] {
    const p = (x: string): string => x.normalize("NFD").replace(/\p{Mn}/gu, "").toLowerCase(), q = p(this.h.digits?.(this.find) ?? this.find).trim(), me = this.h.who();
    return L.filter((t) => (!this.mineOnly || t.by === me) && (!q || p(`${this.title(t)} ${this.whoIs(t.by)} ${this.h.money(this.sumOf(t))}`).includes(q))).sort((a, b) => (this.sort === "sum" ? this.sumOf(b) - this.sumOf(a) : this.sort === "name" ? this.title(a).localeCompare(this.title(b), undefined, { numeric: true }) : (b.closed ?? b.opened) - (a.closed ?? a.opened)));
  }
  private cards(L: readonly TbTable[]): string {
    return `${L.length ? `<div class="tb-room">${L.map((t) => { const n = t.dishes.filter((d) => d.state === "ready").length, k = t.dishes.filter((d) => d.state === "sent").length; return `<button type="button" class="tb-table${n ? " tb-now" : ""}" data-act="tb:go:${t.id}"><strong>${tbEsc(this.title(t))}</strong><span>${tbEsc(this.t("covers"))}: ${t.guests} · ${tbEsc(this.mins(t.opened))}</span><span>${n ? `${tbEsc(this.t("ready"))}: ${n}` : k ? `${tbEsc(this.t("kitchen"))}: ${k}` : tbEsc(this.h.money(this.tables.owed(t.id).total))}</span></button>`; }).join("")}</div>` : `<p class="tp-note">${tbEsc(this.t("tb_none"))}</p>`}`;
  }
  /** Everything else about one dish: who shares it, home or here, its note, on the house, or off the table. */
  private dishMore(t: TbTable): string {
    const d = t.dishes.find((x) => x.id === this.about); if (!d) return ""; const n = this.h.name(d.sku), w = tbEsc(this.t("tp_note")), on = d.share ?? (d.seat ? [d.seat] : Array.from({ length: t.guests }, (_, i) => i + 1));
    return `<div class="tp-step">${this.head(n, "totable")}${this.say()}${t.guests > 1 && !d.paid ? `<p class="tp-label">${tbEsc(this.t("tb_share"))}</p>${this.chips(`share:${d.id}`, Array.from({ length: t.guests }, (_, i) => [String(i + 1), this.guest(i + 1)] as const), on.map(String), this.t("tb_share"))}` : ""}<p class="tp-label">${tbEsc(this.t("tp_how"))}</p>${this.chips(`away:${d.id}`, [["", this.t("tp_h_in")], ["1", this.t("tp_h_away")]], [d.away ? "1" : ""], this.t("tp_how"))}${d.state === "waiting" ? `<label class="tp-field"><span>${w}</span><input id="tbNote" data-tb="note" maxlength="140" autocomplete="off" value="${tbEsc(this.said_)}" aria-label="${w}: ${tbEsc(n)}" placeholder="${tbEsc(this.t("tp_note_eg"))}"></label><div class="tp-row">${this.btn(`noted:${d.id}`, this.t("tp_d_do"), "primary")}</div>` : ""}<div class="tp-row">${d.free ? "" : this.btn(`house:${d.id}`, this.t("tb_house"), "ghost", "", n)}${this.btn(`off:${d.id}`, this.t("tp_take_out"), "ghost", "", n)}</div></div>`;
  }
  private guestsHtml(t: TbTable): string { return `<div class="tp-step">${this.head(this.t("tb_how_many"), "totable")}${this.say()}${this.chips("seats", Array.from({ length: Math.max(TB_GUESTS, t.guests) }, (_, i) => [String(i + 1), String(i + 1)] as const), [String(t.guests)], this.t("tb_how_many"))}</div>`; }
  private aboutHtml(): string {
    const m = this.menu().find((x) => x.sku === this.about); if (!m) return ""; const a = m.allergens, d = this.h.about?.(m.sku) ?? "";
    const big = this.h.pic?.(m.sku); return `<div class="tp-step">${this.head(this.h.name(m.sku), "totable")}${big ? `<div class="tb-pic">${big}</div>` : ""}<p><strong>${tbEsc(this.h.money(this.price(m.sku)))}</strong></p>${d ? `<p>${tbEsc(d)}</p>` : ""}<p class="tp-note">${tbEsc(a?.length ? this.t("tb_has", { x: a.map((k) => this.t(`tb_a_${k}`)).join(", ") }) : this.t(a ? "tb_has_none" : "tb_ask"))}</p><div class="tp-row">${this.btn(`dish:${m.sku}`, this.t("tp_add"), "primary", this.gone(m.sku) ? "tb_why_out" : "", this.h.name(m.sku))}</div></div>`;
  }
  /** A discount on the whole bill, or the code of an offer. */
  private cutHtml(t: TbTable): string { const w = tbEsc(this.t("tp_code")); return `<div class="tp-step">${this.head(this.t("tp_discount"), "bill")}${this.say()}${this.chips("bp", [500, 1000, 1500, 2000, 3000, 5000].map((n) => [String(n), `${n / 100}%`] as const), [String(this.bp)], this.t("tp_discount"))}${this.chips("why", (["damaged", "wrong_price", "other"] as const).map((k) => [k, this.t(`tp_r_${k}`)] as const), [this.why], this.t("tp_reason"))}<div class="tp-row">${this.btn("cutok", this.t("tp_d_do"), "primary", this.why ? "" : "tp_why_reason")}${t.cut || t.code ? this.btn("cutoff", this.t("tp_take_out")) : ""}</div><label class="tp-field"><span>${w}</span><input id="tbCode" data-tb="code" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${tbEsc(this.code)}" aria-label="${w}" placeholder="SAVE10"></label><div class="tp-row">${this.btn("codeok", this.t("tp_use_code"))}</div></div>`; }
  /** LynkLayout's picture, with a button on every table: its number, and in words how it is. */
  private planHtml(R: TbRoom): string {
    return `<div class="tb-plan" style="aspect-ratio:${R.w}/${R.h}" dir="ltr">${R.svg}${R.tables.map((x) => {
      const t = this.tables.tables.find((y) => !y.closed && y.names.includes(x.name)), ready = !!t?.dishes.some((d) => d.state === "ready"), word = !t ? "" : ready ? this.t("ready") : this.mins(t.opened);
      return `<button type="button" class="tb-spot${t ? (ready ? " tb-now" : " tb-in") : ""}" style="left:${x.x.toFixed(2)}%;top:${x.y.toFixed(2)}%" data-act="tb:${t ? `go:${t.id}` : `sit:${tbEsc(x.name)}`}" aria-label="${tbEsc(`${this.t("table", { label: x.name })}: ${t ? `${this.t("covers")}: ${t.guests}, ${word}` : this.t("tb_empty")}`)}"><strong>${tbEsc(x.name)}</strong>${word ? `<small dir="auto">${tbEsc(word)}</small>` : ""}</button>`; }).join("")}</div>`;
  }
  private whoIs(id: string): string { return this.h.team?.().find((x) => x.id === id)?.name ?? ""; }
  private houseHtml(t: TbTable): string { const d = t.dishes.find((x) => x.id === this.about); return !d ? "" : `<div class="tp-step">${this.head(this.t("tb_house"), "totable")}${this.say()}<p><strong>${tbEsc(this.h.name(d.sku))}</strong> · ${tbEsc(this.h.money(d.qty * d.price))}</p><p class="tp-note">${tbEsc(this.t("tb_house_rule"))}</p>${this.chips("why", TB_FREE.map((w) => [w, this.t(`tb_f_${w}`)] as const), [this.why], this.t("tp_reason"))}<div class="tp-row">${this.btn("houseok", this.t("tb_house"), "primary", this.why ? "" : "tp_why_reason")}</div></div>`; }
  private waiterHtml(t: TbTable): string { return `<div class="tp-step">${this.head(this.t("tb_waiter"), "totable")}${this.say()}<p class="tp-note">${tbEsc(this.t("tb_waiter_rule"))}</p><div class="tp-chips">${(this.h.team?.() ?? []).filter((x) => x.id !== t.by).map((x) => this.btn(`handto:${x.id}`, x.name)).join("")}</div></div>`; }
  private sumField(word: string, eg: number): string { const d = this.h.decimals?.() ?? 0, w = tbEsc(this.t(word)); return `<label class="tp-field"><span>${w}</span><input id="tbSum" data-tb="sum" inputmode="decimal" autocomplete="off" value="${tbEsc(this.sum)}" aria-label="${w}" placeholder="${tbEsc(d ? (eg / 10 ** d).toFixed(d) : String(eg))}"></label>`; }
  private typed(): number { const d = this.h.decimals?.() ?? 0, m = /^(\d{1,12})(?:\.(\d+))?$/.exec((this.h.digits?.(this.sum) ?? this.sum).trim().replace(",", ".")); return !m || (m[2]?.length ?? 0) > d ? 0 : Number(m[1]) * 10 ** d + Number((m[2] ?? "").padEnd(d, "0") || "0"); }
  private holdHtml(t: TbTable): string {
    const H = t.hold, body = this.h.card!.soon() ? `<p>${tbEsc(this.t("coming_soon"))}</p>` : H?.state === "sent" ? `<p>${tbEsc(this.t("tb_hold_sent", { x: this.h.money(H.amount) }))}</p>` : H?.state === "held" ? `<p><strong>${tbEsc(this.t("tb_hold_on", { x: this.h.money(H.amount) }))}</strong></p><div class="tp-row">${this.btn("unhold", this.t("tb_hold_off"))}</div>` : `${H?.state === "failed" ? `<p role="status">${tbEsc(this.t("tb_hold_no"))}</p>` : ""}${this.sumField("tp_part", Math.max(5000, this.tables.owed(t.id).total))}<div class="tp-row">${this.btn("holdok", this.t("tb_hold_ask"), "primary")}</div>`;
    return `<div class="tp-step">${this.head(this.t("tb_hold"), "totable")}${this.say()}<p class="tp-note">${tbEsc(this.t("tb_hold_rule"))}</p>${body}</div>`;
  }
  private paidHtml(): string {
    return `<div class="tp-step tb-wide">${this.head(this.t("tb_paid_list"))}${this.say()}${this.finder()}<div id="tbFound">${this.paidList()}</div></div>`;
  }
  private paidList(): string {
    const tips = (t: TbTable): string => Object.entries(t.tips ?? {}).filter(([, n]) => n > 0).map(([p, n]) => `${this.whoIs(p)} ${this.h.money(n)}`).join(", ");
    return `<ul class="tp-list">${this.found(this.tables.done()).map((t) => `<li><span><strong>${tbEsc(this.title(t))}</strong> · ${tbEsc(this.h.money(t.bills.reduce((a, b) => a + b.amount, 0)))} · ${tbEsc(this.h.clock(t.closed! * 1000))}<br><small>${tbEsc(t.dishes.filter((d) => d.state !== "off").map((d) => this.h.name(d.sku)).join(", "))}</small>${tips(t) ? `<br><small>${tbEsc(this.t("tip"))}: ${tbEsc(tips(t))}</small>` : ""}</span>${this.btn(`reopen:${t.id}`, this.t("tb_again"), "ghost", "", this.title(t))}</li>`).join("")}</ul>`;
  }
  private againHtml(): string { const t = this.tables.tables.find((x) => x.id === this.about); return !t ? "" : `<div class="tp-step">${this.head(`${this.t("tb_again")}: ${this.title(t)}`, "paidlist")}${this.say()}<p class="tp-note">${tbEsc(this.t("tb_again_rule"))}</p>${this.chips("why", TB_AGAIN.map((w) => [w, this.t(`tb_o_${w}`)] as const), [this.why], this.t("tp_reason"))}<div class="tp-row">${this.btn("againok", this.t("tb_again"), "primary", this.why ? "" : "tp_why_reason")}</div></div>`; }
  private mins(at: number): string { return this.t("tb_min", { n: Math.max(0, Math.floor((this.h.now() - at) / 60)) }); }
  private newHtml(): string {
    const F = this.free(); if (!F.includes(this.label)) this.label = F[0] ?? "";
    return `<div class="tp-step">${this.head(this.t("tb_choose"), "close", this.btn("open", this.t("open_table"), "primary"))}${this.say()}${this.chips("label", F.map((n) => [n, n] as const), [this.label], this.t("tb_choose"))}<p class="tp-label">${tbEsc(this.t("tb_how_many"))}</p>${this.chips("guests", Array.from({ length: TB_GUESTS }, (_, i) => [String(i + 1), String(i + 1)] as const), [String(this.guests)], this.t("tb_how_many"))}<label class="tp-field"><span>${tbEsc(this.t("tb_name"))}</span><input id="tbName" data-tb="name" maxlength="40" autocomplete="off" value="${tbEsc(this.name)}" aria-label="${tbEsc(this.t("tb_name"))}" placeholder="${tbEsc(this.t("tp_hold_eg"))}"></label><div class="tp-row">${this.btn("bar", this.t("tp_d_do"))}</div></div>`;
  }
  /** Sold out in the kitchen, or marked so at the till. */
  private gone(sku: string): boolean { return !!this.tables.out[sku] || !!this.cart.till.outs[sku]; }
  private menu(): readonly TpItem[] { return this.tables.menu; }
  private tableHtml(t: TbTable): string {
    const live = t.dishes.filter((d) => d.state !== "off"), who = this.whoIs(t.by), H = t.hold?.state, owing = live.some((d) => !d.paid), waits = live.filter((d) => d.state === "waiting"), next = waits.length ? Math.min(...waits.map((d) => d.course)) : 0, seats = Array.from({ length: t.guests + 1 }, (_, i) => [String(i), this.guest(i)] as const), empty = !live.length;
    return `<div class="tp-step tb-wide">${this.head(`${this.title(t)} · ${this.t("covers")}: ${t.guests}${who ? ` · ${who}` : ""}`)}${this.say()}${H === "held" || H === "sent" ? `<p class="tp-said">${tbEsc(this.t(H === "held" ? "tb_hold_on" : "tb_hold_sent", { x: this.h.money(t.hold!.amount) }))}</p>` : ""}${this.pick ? this.pickHtml() : `${this.chips("seat", seats, [String(this.seat)], this.t("covers"), true)}${this.chips("course", [1, 2, 3].map((n) => [String(n), this.t("tb_course", { n })] as const), [String(this.course)], "", true)}
      <div class="tb-menu">${this.menu().map((m) => `<button type="button" class="tb-dish" data-act="tb:${this.asking ? "tell" : "dish"}:${tbEsc(m.sku)}"${this.gone(m.sku) ? ` disabled data-why="${tbEsc(this.t("tb_why_out"))}"` : ""}>${this.h.pic?.(m.sku) ?? ""}<span>${tbEsc(this.h.name(m.sku))}</span><small>${this.gone(m.sku) ? tbEsc(this.t("tb_sold_out")) : tbEsc(this.h.money(this.price(m.sku)))}</small></button>`).join("")}</div>`}
      <div class="tp-row">${next ? this.btn(`send:${next}`, `${this.t("send_to_kitchen")}: ${this.t("tb_course", { n: next })}`, "primary") : ""}${this.btn("ask", this.t("tb_about"), this.asking ? "primary" : "ghost")}${this.btn("guests2", `${this.t("covers")}: ${t.guests}`)}${this.btn("allergy", this.t("tb_allergies"))}${this.btn("move", this.t("tb_move"))}${this.h.team ? this.btn("waiter", this.t("tb_waiter")) : ""}${this.h.card ? this.btn("hold", this.t("tb_hold")) : ""}${empty || !owing ? this.btn("closetable", this.t("close_table")) : this.btn("bill", this.t("tb_bill"), next ? "ghost" : "primary")}</div>
      ${live.length ? `<ul class="tp-list">${[...live].sort((a, b) => (a.state === "ready" ? 0 : 1) - (b.state === "ready" ? 0 : 1) || a.course - b.course).map((d) => this.dishHtml(d)).join("")}</ul>` : ""}</div>`;
  }
  private price(sku: string): number { return this.cart.till.shop.prices.find((p) => p.sku === sku)?.price ?? 0; }
  private picked(d: TbDish): string { return Object.values(d.choices ?? {}).flat().map((x) => this.h.name(x)).join(", "); }
  private warnText(w: readonly string[]): string { return w.includes("ask_kitchen") ? this.t("tb_ask") : this.t("tb_warn", { x: w.map((a) => this.t(`tb_a_${a}`)).join(", ") }); }
  private dishHtml(d: TbDish): string {
    const n = this.h.name(d.sku), p = this.picked(d); return `<li><span><strong>${tbEsc(n)}${d.qty > 1 ? ` × ${d.qty}` : ""}</strong>${p ? ` · ${tbEsc(p)}` : ""}${d.free ? ` · ${tbEsc(this.t("tb_house"))}` : d.paid ? ` · ${tbEsc(this.t("tb_paid"))}` : ""}<br><small>${tbEsc(this.seatsOf(d))} · ${tbEsc(this.t("tb_course", { n: d.course }))}${d.away ? ` · ${tbEsc(this.t("tp_h_away"))}` : ""} · ${tbEsc(this.t(d.state === "ready" ? "ready" : `tb_st_${d.state}`))}</small>${d.note ? `<br><small class="tp-said">${tbEsc(d.note)}</small>` : ""}${d.warn.length ? `<small class="tb-warn">${this.h.icon("status-failed")}${tbEsc(this.warnText(d.warn))}</small>` : ""}</span><span class="tb-acts">${d.state === "ready" ? this.btn(`serve:${d.id}`, this.t("tb_bring"), "primary", "", n) : ""}${d.paid ? "" : this.btn(`note:${d.id}`, this.t("tb_change"), "ghost", "", n)}</span></li>`;
  }
  private seatsOf(d: TbDish): string { return d.share ? d.share.map((n) => this.guest(n)).join(" + ") : this.guest(d.seat); }
  private pickHtml(): string {
    const m = this.menu().find((x) => x.sku === this.pick!.sku)!, c = (m.choices ?? []).find((x) => !(x.id in this.pick!.got)); if (!c) return "";
    return `<p class="tp-label">${tbEsc(this.h.name(m.sku))}: ${tbEsc(this.h.name(c.id))}</p><div class="tp-menu">${c.options.map((o) => this.btn(`opt:${c.id}:${o.id}`, `${this.h.name(o.id)}${o.price ? ` + ${this.h.money(o.price)}` : ""}`)).join("")}${c.least === 0 ? this.btn(`opt:${c.id}:`, this.t("tb_without")) : ""}${this.btn("nopick", this.t("tp_back"), "link")}</div>`;
  }
  private allergyHtml(t: TbTable): string {
    const seat = Math.min(Math.max(1, this.seat), t.guests), on = t.allergies[seat] ?? [];
    return `<div class="tp-step">${this.head(this.t("tb_allergies"), "totable")}${this.chips("seat", Array.from({ length: t.guests }, (_, i) => [String(i + 1), this.guest(i + 1)] as const), [String(seat)], this.t("covers"), true)}<p class="tp-label">${tbEsc(this.t("tb_must_not"))}</p>${this.chips("allergen", TB_ALLERGENS.map((a) => [a, this.t(`tb_a_${a}`)] as const), on, this.t("tb_must_not"))}<p class="tp-note">${tbEsc(this.t("tb_allergy_rule"))}</p></div>`;
  }
  private moveHtml(t: TbTable): string {
    const others = this.tables.tables.filter((x) => x !== t && !x.closed && !x.bills.length);
    return `<div class="tp-step">${this.head(`${this.t("tb_move")}: ${this.title(t)}`, "totable")}${this.say()}<div class="tp-chips">${this.free().map((n) => this.btn(`moveto:${n}`, this.t("table", { label: n }))).join("")}</div>${others.length ? `<p class="tp-label">${tbEsc(this.t("tb_join"))}</p><div class="tp-chips">${others.map((x) => this.btn(`joinwith:${x.id}`, this.title(x))).join("")}</div>` : ""}</div>`;
  }
  private billHtml(t: TbTable): string {
    const w = this.tables.owed(t.id), B = t.bills, held = t.hold?.state === "held" ? t.hold.amount : 0, live = t.dishes.filter((d) => d.state !== "off" && !d.paid), some = B.some((b) => b.paid || Object.values(this.waits).includes(b.id)), groups = Math.max(2, Math.min(t.guests, 9)), of_ = (n: number): number => live.filter((d) => (this.mine[d.id] ?? 1) === n).length;
    const lines = `<ul class="tp-list">${live.map((d) => `<li><span>${tbEsc(this.h.name(d.sku))}${this.picked(d) ? ` · ${tbEsc(this.picked(d))}` : ""}<br><small>${tbEsc(this.seatsOf(d))}</small></span><span class="tb-acts"><span>${tbEsc(d.free ? this.t("tb_house") : this.h.money(d.qty * d.price))}</span>${this.how === "lines" && !B.length ? this.btn(`mine:${d.id}`, this.t("tb_bill_n", { n: this.mine[d.id] ?? 1 }), "ghost", "", this.h.name(d.sku)) : ""}</span></li>`).join("")}${t.off ? `<li><span>${tbEsc(this.t("tp_offers"))}</span><span>${tbEsc(this.h.money(-t.off))}</span></li>` : ""}${w.service ? `<li><span>${tbEsc(this.t("tb_service"))}</span><span>${tbEsc(this.h.money(w.service))}</span></li>` : ""}</ul>`;
    const ways: (readonly [string, string])[] = [["", this.t("tb_one")], ["even", this.t("tb_even")], ["seats", this.t("tb_seats")], ["lines", this.t("tb_lines")]], split = this.h.limits().split && t.guests > 1;
    return `<div class="tp-step">${this.head(`${this.t("tb_bill")}: ${this.title(t)}`, some ? "close" : "totable")}${this.say()}<p class="tp-label">${tbEsc(this.t("total"))}: ${tbEsc(this.h.money(w.total))}</p>${some ? "" : `<p class="tp-label">${tbEsc(this.t("tb_service"))}</p>${this.chips("service", [0, 500, 1000, 1500].map((n) => [String(n), `${n / 100}%`] as const), [String(this.tables.serviceBp(t))], this.t("tb_service"))}<div class="tp-row">${this.btn("cut", this.t("tp_discount"))}</div>`}${split && !some ? `<p class="tp-label">${tbEsc(this.t("split_bill"))}</p>${this.chips("how", ways, [this.how], this.t("split_bill"))}` : ""}
      ${this.how === "lines" && !B.length ? `<div class="tp-row">${this.btn("splitlines", this.t("tb_make"), "primary", Array.from({ length: groups }, (_, i) => of_(i + 1)).filter((n) => n > 0).length > 1 ? "" : "tb_why_two")}</div>` : `<ul class="tp-list">${B.map((b, i) => `<li><span>${B.length > 1 ? `${tbEsc(this.t("tb_bill_n", { n: i + 1 }))} · ` : ""}<strong>${tbEsc(this.h.money(b.amount))}</strong></span>${b.paid ? `<span class="tb-paid">${this.h.icon("ui-check")}${tbEsc(this.t("tb_paid"))}</span>` : Object.values(this.waits).includes(b.id) ? `<span class="tp-note">${tbEsc(this.t("st_sent"))}</span>` : `<span class="tb-acts">${held ? this.btn(`payheld:${b.id}`, this.t("tb_hold_pay"), "primary", b.amount > held ? "tb_hold_more" : "", this.h.money(b.amount)) : ""}${this.btn(`pay:${b.id}`, this.t("charge"), held ? "ghost" : "primary", "", this.h.money(b.amount))}</span>`}</li>`).join("")}</ul>`}${lines}</div>`;
  }
  /** The kitchen's list on this device: oldest first, with the guest, the choice and what a guest must not have. */
  kitchenHtml(): string {
    const S = [...new Set(this.menu().map((m) => m.station ?? ""))], L = S.filter((s) => !this.only || s === this.only).flatMap((s) => this.tables.station(s)).sort((a, b) => a.dish.sent_at! - b.dish.sent_at!), named = S.filter(Boolean);
    return `${named.length > 1 ? this.chips("only", [["", this.t("tb_every")], ...named.map((s) => [s, this.t(`tb_s_${s}`)] as const)], [this.only], this.t("kitchen")) : ""}${L.length ? `<ul class="tp-list">${L.map(({ table, dish: d, minutes }) => `<li><span><strong>${tbEsc(this.t("table", { label: table }))} · ${tbEsc(this.h.name(d.sku))}${d.qty > 1 ? ` × ${d.qty}` : ""}</strong>${this.picked(d) ? ` · ${tbEsc(this.picked(d))}` : ""}<br><small>${tbEsc(this.seatsOf(d))} · ${tbEsc(this.t("tb_min", { n: minutes }))}${d.away ? ` · ${tbEsc(this.t("tp_h_away"))}` : ""}</small>${d.note ? `<br><small class="tp-said">${tbEsc(d.note)}</small>` : ""}${d.warn.length ? `<small class="tb-warn">${this.h.icon("status-failed")}${tbEsc(this.warnText(d.warn))}</small>` : ""}</span>${this.btn(`ready:${d.id}`, this.t("ready"), "primary", "", this.h.name(d.sku))}</li>`).join("")}</ul>` : `<p class="tp-note">${tbEsc(this.t("all_ready"))}</p>`}`;
  }

  /** The till's basket carries the bill: every dish at the price it was ordered for, the offers, the service charge. */
  private bill(t: TbTable): boolean {
    if (t.bills.some((b) => b.paid || Object.values(this.waits).includes(b.id))) return this.go(t);
    const C = this.cart; if (C.id && C.id !== this.carts[t.id] && C.sale()?.lines.length) { if (Object.values(this.carts).includes(C.id)) C.id = ""; else C.hold(); }   // a sale at the counter waits in the held baskets
    this.tables.unsplit(t.id); const live = t.dishes.filter((d) => d.state !== "off" && !d.paid), dishes = live.map((d) => ({ sku: d.sku, qty: d.qty, price: d.price - (d.extra ?? 0), ...(d.choices ? { choices: d.choices } : {}) }));
    if (live.some((d) => d.state === "waiting")) { this.no("tl_why_waiting"); return false; } if (!this.put(t, live, dishes)) { this.no(this.cart.why); return false; }
    const w = this.cart.worked(), S = this.cart.sale(), off = Object.values(w?.offers ?? {}).reduce((a, n) => a + n, 0) + (w?.lines ?? []).reduce((a, x) => a + (S?.lines.find((l) => l.id === x.id)?.hand_bp === 10_000 ? 0 : x.hand), 0); this.tables.offers(t.id, off); const s = this.tables.owed(t.id).service;
    if (s) this.put(t, live, [...dishes, { sku: this.h.service, qty: 1, price: s }]); this.carts[t.id] = this.cart.id; this.h.resumed(this.cart.id); return true;
  }
  /** The dishes go into the basket; those on the house stay in it at nothing, with who said yes. */
  private put(t: TbTable, live: readonly TbDish[], dishes: Parameters<TillCart["fill"]>[0]): boolean { const C = this.cart; if (!C.fill(dishes)) return false; const L = C.sale()!.lines; live.forEach((d, i) => { if (d.free) C.till.onHouse(C.id, L[i]!.id, d.free.by, d.free.why, d.free.yes); else if (t.cut) C.till.discount(C.id, L[i]!.id, t.cut.bp, t.cut.by, t.cut.why, t.cut.yes); if (d.away) C.till.lineOut(C.id, L[i]!.id, "away"); }); if (t.code) C.till.code(C.id, t.code); return true; }
  /** The bill is worked out again after something on it changed. */
  private anew(t: TbTable): void { if (this.bill(t)) this.split(t); }
  private go(t: TbTable): boolean { const c = this.carts[t.id] ?? ""; if (!this.cart.resume(c)) return false; this.h.resumed(c); return true; }
  private split(t: TbTable): void {
    this.tables.unsplit(t.id); if (this.how === "lines") return; const r = this.how === "seats" ? this.tables.split(t.id, "seats") : this.tables.split(t.id, "even", { parts: this.how === "even" ? t.guests : 1 }); if (!r.ok) this.no(r.why);
  }
  /** The device recorded a payment for the bill being paid; it counts only with answered (cash at once, the rest when its provider confirms). */
  began(payment: string): void { if (this.paying) this.waits[payment] = this.paying; this.paying = ""; }
  /** True when this was a bill of a table; the table closes with its last bill. */
  answered(payment: string, ok: boolean): boolean {
    const b = this.waits[payment], t = this.tables.tables.find((x) => x.bills.some((y) => y.id === b)); delete this.waits[payment]; if (!b || !t) return false; if (!ok) return true;
    this.last = t.id; this.tables.paid(t.id, b); if (t.closed) { this.h.emit("TableClosed", { table_id: this.uuid[t.id] }); if (this.at === t.id) { this.at = ""; this.view = ""; this.how = ""; this.mine = {}; } } return true;
  }
  /** A tip that came with a bill of a table belongs to those who served it. */
  tipped(payment: string, amount: number): void { const b = this.waits[payment], t = this.tables.tables.find((x) => (b ? x.bills.some((y) => y.id === b) : x.id === this.last)); if (t) this.tables.tipFor(t.id, amount); }
  /** A bill of a table is being paid at this moment, or waits for its provider. */
  busy(): boolean { return !!this.paying; }
  /** After a part of the bill was paid: the bill again, with what is left. */
  again(): void { if (this.now_()) this.view = "bill"; }
  back(): boolean { if (!this.view) return false; if (this.pick) { this.pick = null; return true; } return this.act(["allergy", "move", "bill", "house", "waiter", "hold", "dish", "guests", "about"].includes(this.view) ? "tb:totable" : this.view === "cut" ? "tb:bill" : this.view === "again" ? "tb:paidlist" : "tb:close"); }

  act(a: string): boolean {
    if (!a.startsWith("tb:")) return false; const [, k = "", v = "", x = ""] = a.split(":"), t = this.now_(), T = this.tables, by = this.h.who(); this.note = null;
    const take = (r: TlRes): boolean => { if (!r.ok) this.no(r.why); return r.ok; };
    if (k === "new") this.view = "new"; else if (k === "label") this.label = v; else if (k === "guests") this.guests = Number(v) || 1; else if (k === "only") this.only = v; else if (k === "as") this.list = v === "list"; else if (k === "sort") this.sort = v as "time"; else if (k === "minetoo") this.mineOnly = !this.mineOnly;
    else if (k === "bar") { const r = this.mayOpen() ? T.bar(this.name, by) : { ok: false, why: "tl_why_table" }; if (take(r)) { this.name = ""; this.came(r.id!); } }
    else if (k === "takeask") { const r = T.take(v, by); if (take(r)) { if (r.opened) this.came(r.id!); else { this.at = r.id!; this.view = "table"; } if (r.why) this.no(r.why); } } else if (k === "noask") T.refuse(v); else if (k === "why") this.why = v;
    else if (k === "sit") { this.label = v; this.guests = Math.min(TB_GUESTS, this.h.room?.()?.tables.find((y) => y.name === v)?.chairs ?? 2); this.view = "new"; }
    else if (k === "paidlist") { this.view = "paid"; this.why = ""; } else if (k === "reopen") { this.about = v; this.why = ""; this.view = "again"; }
    else if (k === "againok") { const id = this.about, w = this.why; if (!w) { this.no("tl_why_reason"); return true; } this.sure((yes) => T.again(id, by, this.t(`tb_o_${w}`), yes), () => { const y = T.get(id)!; delete this.carts[id]; this.uuid[id] = this.h.id(); this.h.emit("TableOpened", { table_id: this.uuid[id], table_label: y.names.join("+"), covers: y.guests }); this.at = id; this.seat = 0; this.view = "table"; this.why = ""; }); }
    else if (k === "open") { const r = this.mayOpen() ? T.open(this.label, this.guests, by) : { ok: false, why: "tl_why_table" }; if (take(r)) this.came(r.id!); }
    else if (k === "go") { this.at = v; this.seat = 0; this.pick = null; const y = T.get(v); this.view = y?.bills.length ? "bill" : "table"; if (y && this.view === "bill") this.go(y); }
    else if (k === "ready") { if (take(T.ready(v))) { const o = this.ticket[v]; if (o) this.h.emit("KitchenItemReady", { order_id: o.order, line_no: o.line }); } }
    else if (k === "close") { this.view = ""; this.pick = null; this.cart.leave(); }
    else if (!t) return true;
    else if (k === "seat") this.seat = Number(v) || 0; else if (k === "course") this.course = Number(v) || 1; else if (k === "allergy" || k === "move") { this.view = k; if (k === "allergy" && !this.seat) this.seat = 1; } else if (k === "nopick") this.pick = null;
    else if (k === "ask") this.asking = !this.asking; else if (k === "tell") { this.about = v; this.view = "about"; } else if (k === "guests2") this.view = "guests"; else if (k === "seats") { if (take(T.seats(t.id, Number(v)))) { this.view = "table"; this.seat = Math.min(this.seat, t.guests); } }
    else if (k === "share") { const d = t.dishes.find((y) => y.id === v), n = Number(x), all = Array.from({ length: t.guests }, (_, i) => i + 1), on = d?.share ?? (d?.seat ? [d.seat] : all); if (d) take(T.shared(t.id, v, on.length === all.length ? [n] : on.includes(n) ? on.filter((y) => y !== n) : [...on, n])); }
    else if (k === "away") take(T.away(t.id, v, x === "1"));
    else if (k === "service") { if (take(T.serviceIs(t.id, Number(v)))) this.anew(t); } else if (k === "cut") { this.view = "cut"; this.why = ""; this.code = t.code ?? ""; } else if (k === "bp") this.bp = Number(v) || 1000;
    else if (k === "cutok") { const w = this.why, bp = this.bp; if (!w) { this.no("tl_why_reason"); return true; } this.sureCut(t, bp, by, this.t(`tp_r_${w}`)); }
    else if (k === "cutoff") { delete t.cut; delete t.code; this.anew(t); this.view = "bill"; }
    else if (k === "codeok") { const c = this.code.replace(/[\s-]/g, "").toUpperCase(); if (!this.cart.till.shop.offers.some((o) => o.code === c && !o.own)) this.no("tl_why_code"); else { t.code = c; this.anew(t); this.view = "bill"; } }
    else if (k === "totable") { if (this.view === "bill") { T.unsplit(t.id); this.cart.leave(); this.how = ""; } this.view = "table"; }
    else if (k === "dish") { const m = this.menu().find((y) => y.sku === v); if (m?.choices?.length) this.pick = { sku: v, got: {} }; else { this.order(t, v); this.view = "table"; } if (this.pick) this.view = "table"; }
    else if (k === "opt" && this.pick) { this.pick.got[v] = x ? [x] : []; const m = this.menu().find((y) => y.sku === this.pick!.sku)!; if (m.choices!.every((c) => c.id in this.pick!.got)) { const p = this.pick; this.pick = null; this.order(t, p.sku, p.got); } }
    else if (k === "send") this.send(t, Number(v)); else if (k === "serve") take(T.serve(v));
    else if (k === "off") { const run = (yes?: string): TlRes => T.off(t.id, v, by, yes ? { id: yes, manager: this.h.manager(yes) } : null), r = run(); if (!r.ok && r.why === "tl_why_manager") this.h.second(run, "tp_ok_held"); else take(r); }
    else if (k === "house") { this.about = v; this.why = ""; this.view = "house"; }
    else if (k === "houseok") { const d = this.about, w = this.why; if (!w) { this.no("tl_why_reason"); return true; } this.sure((yes) => T.house(t.id, d, by, this.t(`tb_f_${w}`), yes), () => { this.view = "table"; this.why = ""; }); }
    else if (k === "waiter" || k === "hold") { this.view = k; this.sum = ""; } else if (k === "handto") { if (take(T.handTo(t.id, v))) this.view = "table"; }
    else if (k === "holdok") { const n = this.typed(), id = t.id; if (!n || this.h.card?.soon()) { this.no("tl_why_amount"); return true; } if (take(T.hold(id, n))) { this.sum = ""; this.h.card!.ask(n, (ok) => { T.heldSay(id, ok); }); } }
    else if (k === "unhold") { if (take(T.unhold(t.id))) this.view = "table"; }
    else if (k === "payheld") { const b = t.bills.find((y) => y.id === v); if (b && !b.paid && t.hold?.state === "held" && b.amount <= t.hold.amount && this.go(t)) { this.paying = v; this.h.card!.pay(b.amount); } }
    else if (k === "allergen") { const seat = Math.min(Math.max(1, this.seat), t.guests), L = t.allergies[seat] ?? []; T.allergy(t.id, seat, L.includes(v) ? L.filter((y) => y !== v) : [...L, v]); }
    else if (k === "moveto") { if (take(T.move(t.id, v))) this.view = "table"; } else if (k === "joinwith") { if (take(T.join(t.id, v))) { this.h.emit("TableClosed", { table_id: this.uuid[v] }); this.view = "table"; } }
    else if (k === "closetable") { if (take(T.close(t.id))) { this.h.emit("TableClosed", { table_id: this.uuid[t.id] }); this.view = ""; this.at = ""; } }
    else if (k === "bill") { this.how = ""; this.mine = {}; if (this.bill(t)) { if (!T.owed(t.id).total) { this.h.pay(0); if (take(T.close(t.id))) { this.h.emit("TableClosed", { table_id: this.uuid[t.id] }); this.at = ""; this.view = ""; } } else { this.split(t); this.view = "bill"; } } }
    else if (k === "how") { this.how = v as "even"; this.split(t); } else if (k === "mine") this.mine[v] = ((this.mine[v] ?? 1) % Math.max(2, Math.min(t.guests, 9))) + 1;
    else if (k === "note") { const d = t.dishes.find((x) => x.id === v); this.noting = v; this.about = v; this.said_ = d?.note ?? ""; this.view = "dish"; }
    else if (k === "noted") { const r = T.noted(t.id, v, this.said_); this.noting = ""; if (!r.ok) this.no(r.why); else this.view = "table"; }
    else if (k === "splitlines") { const G: Record<number, string[]> = {}; for (const d of t.dishes) if (d.state !== "off" && !d.paid) (G[this.mine[d.id] ?? 1] ??= []).push(d.id); take(T.split(t.id, "lines", { lines: Object.values(G) })); }
    else if (k === "pay") { const b = t.bills.find((y) => y.id === v); if (b && !b.paid && this.go(t)) { this.paying = v; this.h.pay(b.amount); } }
    return true;
  }
  /** Typing in this part (data-tb); true when it was its own. */
  input(key: string, value: string): boolean { if (key === "name") { this.name = value.slice(0, 40); return true; } if (key === "code") { this.code = value.slice(0, 24); return true; } if (key === "find") { this.find = value.slice(0, 60); const box = typeof document === "undefined" ? null : document.getElementById("tbFound"); if (box) box.innerHTML = this.view === "paid" ? this.paidList() : this.cards(this.found(this.tables.tables.filter((t) => !t.closed))); return true; } if (key === "sum") { this.sum = value.slice(0, 20); return true; } if (key !== "note") return false; this.said_ = value.slice(0, 140); return true; }
  /** A table or a bill is open: the device writes it down, and its page shows. */
  private came(id: string): void { const t = this.tables.get(id)!; this.at = id; this.uuid[id] = this.h.id(); this.h.emit("TableOpened", { table_id: this.uuid[id], table_label: t.names.join("+"), covers: t.guests }); this.view = "table"; this.seat = 0; this.course = 1; }
  /** The till's own limits for a discount, for the whole bill at once. */
  private sureCut(t: TbTable, bp: number, by: string, why: string): void {
    const go = (yes?: string): TlRes => { const C = this.cart, l = C.sale()?.lines.find((x) => x.hand_bp !== 10_000 && x.sku !== this.h.service), r = l ? C.till.discount(C.id, l.id, bp, by, why, yes) : { ok: false, why: "tl_why_state" }; if (r.ok) { t.cut = { bp, by, why, ...(yes ? { yes } : {}) }; this.anew(t); this.view = "bill"; this.why = ""; } return r; }, r = go(); if (r.ok) return; if (r.why === "tl_why_manager") this.h.second(go, "tp_ok_discount"); else this.no(r.why);
  }
  /** Something only a manager may allow: asked for on this device with their own PIN, then done. */
  private sure(run: (yes: { id: string; manager: boolean } | null) => TlRes, then: () => void): void {
    const go = (yes?: string): TlRes => { const r = run(yes ? { id: yes, manager: this.h.manager(yes) } : null); if (r.ok) then(); return r; }, me = this.h.who(), r = go(this.h.manager(me) ? me : undefined); if (r.ok) return; if (r.why === "tl_why_manager") this.h.second(go, "tp_ok_held"); else this.no(r.why);
  }
  private order(t: TbTable, sku: string, choices?: Record<string, readonly string[]>): void {
    const r = this.tables.order(t.id, sku, this.seat, { course: this.course, by: this.h.who(), ...(choices ? { choices } : {}) }); if (!r.ok) this.no(r.why); else if (r.warn?.length) this.note = { ok: false, warn: true, text: `${this.h.name(sku)}: ${this.warnText(r.warn)}` };
  }
  /** One ticket for each station; the note says the course, the guest, the choice and what the guest must not have. */
  private send(t: TbTable, course: number): void {
    for (const list of Object.values(this.tables.send(t.id, course))) { const order = this.h.id(); this.h.emit("OrderSentToKitchen", { order_id: order, table_id: this.uuid[t.id], lines: list.map((d, i) => { this.ticket[d.id] = { order, line: i + 1 }; return { line_no: i + 1, product_id: d.sku, quantity_milli: d.qty * 1000, modifiers: [this.t("tb_course", { n: d.course }), this.seatsOf(d), this.picked(d), d.away ? this.t("tp_h_away") : "", d.note, d.warn.length ? this.warnText(d.warn) : ""].filter(Boolean).join(" · ").slice(0, 300) }; }) }); }
  }
}
