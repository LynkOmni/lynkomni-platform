/** The shop's own offers, codes and prices for larger numbers (rules: ts/src/marketoffers.ts). Before an offer starts the shop sees what it
 *  would have taken off its last orders, and whether an earlier price may be shown beside it. The cloud (services/market_offers.py) keeps
 *  them. Words: web/market (prefix mkd_f_ and mko_). */
import { DataGrid } from "./datagrid.js";
import type { GridCol } from "./datagrid.js";
import { noticeHtml } from "./errorbox.js";
import { MARKET } from "./market.generated.js";
import { TILL_RULES } from "./till.generated.js";
import { moCodeOf, moEstimate, moProblem, moShown, moStepsProblem, moTakesPart } from "./marketoffers.js";
import type { MoBad, MoItem, MoLine, MoOffer, MoStep } from "./marketoffers.js";
import { maDayProblem } from "./marketahead.js";
import { mxGoesProblem } from "./markethelps.js";
import { mofPct, mofSays } from "./marketofferview.js";
import type { CwDeskLook } from "./marketchoicedesk.js";

export type OdItem = MoItem & { name: string; group?: string; /** What the shop says goes well with it. */ goes?: readonly string[]; /** Its first day of sale, and how many people ordered it ahead. */ day?: number | null; ahead?: number };
export interface OdOffer extends MoOffer { state: "later" | "on" | "over"; orders: number; given: number }
export interface OdDesk { currency: string; items: OdItem[]; offers: OdOffer[]; orders: readonly (readonly MoLine[])[] }
export type OdAsk = { what: "offer"; offer: MoOffer } | { what: "offer_end"; id: string } | { what: "steps"; id: string; steps: MoStep[] } | { what: "goes"; id: string; ids: string[] } | { what: "day"; id: string; day: number | null };
export type OdLook = CwDeskLook & { now: number };
type OdKind = MoOffer["kind"];
const OD_KIND: Record<OdKind, string> = { percent: "mkd_f_k_percent", amount: "mkd_f_off", n_pay: "mkd_f_k_n_pay", n_for: "mkd_f_k_n_for", together: "mkd_f_k_together", spend: "mkd_f_k_spend" };
const OD_WHY: Record<MoBad, string> = { kind: "mkd_choose", days: "mkd_choose", code: "mkd_f_e_code", most: "mkd_f_e_whole", amount: "mkd_f_e_amount", percent: "mkd_f_e_percent", items: "mkd_choose", price: "mkd_f_e_amount", no_saving: "mkd_f_e_saves", group: "mkd_f_e_group" };
const OD_AT: Record<MoBad, string> = { kind: "", days: "", code: "odCode", most: "odMost", amount: "odOff", percent: "odBp", items: "", price: "odPrice", no_saving: "odPrice", group: "odN" };
const odDay = (v: string): number => { const n = Date.parse(`${v}T00:00:00Z`); return Number.isNaN(n) ? -1 : n / 86_400_000; };
const OD_ORDER: readonly OdKind[] = ["percent", "amount", "n_pay", "n_for", "together", "spend"], OD_DAYS = [1, 3, 7, 14, 30, 90];

/** The offers of a shop: what runs, a new one with what it would cost, and prices for larger numbers. */
export class OfferDesk {
  open = ""; told: { level: "success" | "error"; text: string } | null = null; tried = false; taken = false;
  private kind: OdKind = "percent"; private typed: Record<string, string> = {}; private skus: string[] = []; private mate: string[] = []; private some = false; private days = 7; private once = false;
  private item = ""; private grid = new DataGrid("ods", [], 0); private bad: (string | null)[] = [];
  constructor(readonly d: OdDesk) {}
  get running(): number { return this.d.offers.filter((o) => o.state === "on").length; }
  private name(id: string): string { return this.d.items.find((x) => x.id === id)?.name ?? ""; }
  private says(o: MoOffer, l: OdLook): string { return mofSays(o, o.skus?.length ? o.skus.map((i) => this.name(i)).join(", ") : l.t("mkd_f_all"), (i) => this.name(i), this.d.currency, { ...l, btn: { primary: "", secondary: "" } }); }
  private whole(k: string): number | undefined { const v = (this.typed[k] ?? "").trim(); return /^\d{1,7}$/.test(v) ? Number(v) : v ? NaN : undefined; }
  /** The offer as it is typed now; what is missing or wrong stays wrong for moProblem to name. */
  private offer(l: OdLook): MoOffer {
    const money = (k: string): number => l.parse(this.typed[k] ?? "") ?? 0, m = /^\s*(\d{1,2})(?:[.,](\d))?\s*%?\s*$/.exec(this.typed["bp"] ?? ""), bp = m ? Number(m[1]) * 100 + Number(m[2] ?? 0) * 10 : 0, k = this.kind, most = this.whole("most"), code = moCodeOf(this.typed["code"] ?? "");
    return { id: "new", kind: k, from: l.now, to: l.now + this.days * 86_400, ...(this.some && k !== "spend" ? { skus: [...this.skus] } : k === "together" ? { skus: [...this.skus] } : {}), ...(k === "percent" ? { bp } : k === "amount" ? { off: money("off") } : k === "n_pay" ? { n: this.whole("n") ?? 0, pay: this.whole("pay") ?? 0 } : k === "n_for" ? { n: this.whole("n") ?? 0, price: money("price") } : k === "together" ? { with: [...this.mate], price: money("price") } : { least: money("least"), off: money("off") }), ...(code ? { code } : {}), ...(most === undefined ? {} : { most }), ...(this.once ? { once: true } : {}) };
  }
  private field(k: string, id: string, label: string, eg: string, l: OdLook, mode = "decimal"): string { return `<label class="ms-field" for="${id}"><span>${l.esc(l.t(label))}</span><input class="text" id="${id}" type="text" inputmode="${mode}" autocomplete="off" dir="ltr" data-in="ms:f:${k}" placeholder="${l.esc(eg)}" value="${l.esc(this.typed[k] ?? "")}"></label>`; }
  private pick(act: string, on: readonly string[], legend: string, l: OdLook): string { return `<fieldset class="ms-choose ms-many" data-order="alpha" data-label="span"><legend>${l.esc(l.t(legend))}</legend>${this.d.items.map((x) => `<label><input type="checkbox" data-act="toggle:ms:f:${act}:${l.esc(x.id)}"${on.includes(x.id) ? " checked" : ""}><span data-names="off">${l.esc(x.name)}</span></label>`).join("")}</fieldset>`; }
  private radios(act: string, legend: string, items: readonly { id: string; label: string }[], on: string, l: OdLook, why = "most_used"): string { return `<fieldset class="ms-choose" data-order="fixed" data-why="${why}"><legend>${l.esc(l.t(legend))}</legend>${items.map((x) => `<label><input type="radio" name="od_${act}" data-act="toggle:ms:f:${act}:${x.id}"${x.id === on ? " checked" : ""}><span>${l.esc(x.label)}</span></label>`).join("")}</fieldset>`; }

  html(l: OdLook): string {
    this.last = l;
    const { t, esc } = l, off = l.online ? "" : ` disabled data-why="${esc(t("fd_go_online"))}"`, said = this.told ? noticeHtml(t, { level: this.told.level, text: this.told.text } as Parameters<typeof noticeHtml>[1]) : "", back = `<button type="button" class="ghost inline" data-act="ms:f:close"><span>${esc(t("nv_back"))}</span></button>`;
    if (this.open === "new") return back + this.form(l, off);
    if (this.open === "steps") return back + this.steps(l, off);
    if (this.open === "day") return back + this.dayForm(l, off);
    if (this.open === "goes") return back + this.goes(l, off);
    const card = (o: OdOffer): string => `<section class="card"><h2>${esc(this.says(o, l))}</h2>${o.code ? `<p>${esc(t("mko_code"))}: <strong dir="ltr">${esc(o.code)}</strong></p>` : ""}<p>${esc(o.state === "over" ? t("mkd_f_over") : t("mko_until", { date: new Intl.DateTimeFormat(l.lang, { dateStyle: "medium" }).format(new Date(o.to * 1000)) }))}</p><p class="sub">${esc(t("mkd_f_done", { n: l.num(o.orders), off: l.money(o.given, this.d.currency) }))}</p>${o.state === "over" ? "" : `<div class="ms-acts"><button type="button" class="ghost inline" data-act="ms:f:end:${esc(o.id)}"${off}><span>${esc(t("mkd_f_end"))}</span></button></div>`}</section>`;
    return `${said}<section class="card"><h2>${esc(t("mkd_f_tab"))}</h2><p>${esc(t("mkd_f_note"))}</p><div class="ms-acts"><button type="button" class="primary inline" data-act="ms:f:open:new"><span>${esc(t("mkd_f_add"))}</span></button><button type="button" class="ghost inline" data-act="ms:f:open:steps"><span>${esc(t("mkd_f_more"))}</span></button><button type="button" class="ghost inline" data-act="ms:f:open:goes"><span>${esc(t("mko_x_goes"))}</span></button><button type="button" class="ghost inline" data-act="ms:f:open:day"><span>${esc(t("mkd_a_tab"))}</span></button></div></section>${[...this.d.offers].sort((a, b) => Number(a.state === "over") - Number(b.state === "over") || b.from - a.from).map(card).join("")}`;
  }
  private form(l: OdLook, off: string): string {
    const { t, esc } = l, o = this.offer(l), no = moProblem(o, this.d.items), k = this.kind, days = (n: number): string => new Intl.NumberFormat(l.lang, { style: "unit", unit: "day", unitDisplay: "long" }).format(n);
    const R = MARKET.offers, why = no && this.tried ? noticeHtml(t, { level: "error", text: t(no === "items" ? "mk_need" : OD_WHY[no], { a: no === "code" ? l.num(R.code.least) : mofPct(R.percent_least_bp, l.lang), b: no === "code" ? l.num(R.code.longest) : mofPct(R.percent_most_bp, l.lang) }), ...(OD_AT[no] ? { field: OD_AT[no] } : {}), how: t(no === "items" ? "mkd_choose" : "fd_type_again") }) : this.taken ? noticeHtml(t, { level: "error", text: t("mkd_f_e_taken"), field: "odCode", how: t("fd_type_again") }) : "";
    const eg = l.num(5), n = k === "n_pay" || k === "n_for" ? this.field("n", "odN", "mkd_f_n", l.num(k === "n_pay" ? 2 : 3), l, "numeric") : "", part = k === "percent" ? this.field("bp", "odBp", "mkd_f_k_percent", l.num(20), l) : k === "n_pay" ? this.field("pay", "odPay", "mkd_f_pay", l.num(1), l, "numeric") : k === "n_for" || k === "together" ? this.field("price", "odPrice", "mkd_f_price", eg, l) : `${k === "spend" ? this.field("least", "odLeast", "mkd_f_least", l.num(50), l) : ""}${this.field("off", "odOff", "mkd_f_off", eg, l)}`;
    const which = k === "spend" ? "" : k === "together" ? this.pick("sku", this.skus, "mkd_f_which", l) + this.pick("mate", this.mate, "mkd_f_with", l) : this.radios("some", "mkd_f_which", [{ id: "no", label: t("mkd_f_all") }, { id: "yes", label: t("mkd_f_some") }], this.some ? "yes" : "no", l) + (this.some ? this.pick("sku", this.skus, "mkd_f_some", l) : "");
    return `<section class="card" data-form><h2>${esc(t("mkd_f_add"))}</h2>${why}${this.radios("kind", "mkd_f_what", OD_ORDER.filter((x) => (TILL_RULES.offers.kinds as readonly string[]).includes(x)).map((x) => ({ id: x, label: t(OD_KIND[x]) })), k, l)}${n}${part}${which}
      ${this.radios("days", "mkd_f_long", OD_DAYS.map((d) => ({ id: String(d), label: days(d) })), String(this.days), l, "time_size")}<label class="ms-field" for="odCode"><span>${esc(t("mkd_f_code"))}</span><input class="text" id="odCode" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" dir="ltr" data-in="ms:f:code" placeholder="SPRING-10" value="${esc(this.typed["code"] ?? "")}"></label>
      ${this.field("most", "odMost", "mkd_f_most", l.num(100), l, "numeric")}<label class="ms-tick"><input type="checkbox" data-act="toggle:ms:f:once"${this.once ? " checked" : ""}><span>${esc(t("mkd_f_once"))}</span></label>
      <div class="ms-acts"><button type="button" class="ghost inline" data-act="ms:f:see"><span>${esc(t("mkd_f_see"))}</span></button><button type="button" class="primary inline" data-send data-act="ms:f:save"${off}><span>${esc(t("mkd_f_start"))}</span></button></div>${no ? "" : this.cost(o, l)}</section>`;
  }
  /** What the offer would have cost, and whether an earlier price may stand beside it. */
  private cost(o: MoOffer, l: OdLook): string {
    if (!this.seen) return ""; const { t } = l, e = moEstimate(o, this.d.orders), cur = this.d.currency;
    const single = (o.kind === "percent" || o.kind === "amount") && !o.code ? this.d.items.filter((x) => !o.skus || o.skus.includes(x.id)).filter((x) => moShown(x, [...this.d.offers.map((y) => ({ ...y, to: Math.min(y.to, l.now) })), o], l.now).before === null) : [];
    return `${noticeHtml(t, { level: "info", text: t("mkd_f_est", { n: l.num(e.orders), off: l.money(e.off, cur), sales: l.money(e.sales, cur) }) })}${single.length ? noticeHtml(t, { level: "info", text: `${single.slice(0, 3).map((x) => x.name).join(", ")}: ${t("mkd_f_fake", { n: l.num(MARKET.offers.before_days) })}` }) : ""}`;
  }
  private seen = false; private last: OdLook | null = null;
  private steps(l: OdLook, off: string): string {
    const { t, esc } = l; return `<section class="card" data-form><h2>${esc(t("mkd_f_more"))}</h2><label class="ms-field" for="odItem"><span>${esc(t("mk_which"))}</span><select class="text" id="odItem" data-in="ms:f:item" data-order="alpha">${this.d.items.map((x) => `<option value="${esc(x.id)}"${x.id === this.item ? " selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label><p>${esc(`${t("mk_price")}: ${l.money(this.d.items.find((x) => x.id === this.item)?.price ?? 0, this.d.currency)}`)}</p><div class="of-phone">${this.grid.html(t, esc, "ms:f", this.tried ? this.bad : [])}</div><div class="ms-acts"><button type="button" class="primary inline" data-send data-act="ms:f:savesteps"${off}><span>${esc(t("mkd_o_save"))}</span></button></div></section>`;
  }
  /** What goes well with one item: the shop chooses, up to the register's number. */
  private goes(l: OdLook, off: string): string {
    const { t, esc } = l, can = this.d.items.filter(moTakesPart), most = MARKET.helps.goes_most, full = this.mate.length >= most;
    return `<section class="card" data-form><h2>${esc(t("mko_x_goes"))}</h2><p>${esc(t("mkd_x_how", { n: l.num(most) }))}</p><label class="ms-field" for="odItem"><span>${esc(t("mk_which"))}</span><select class="text" id="odItem" data-in="ms:f:item" data-order="alpha">${can.map((x) => `<option value="${esc(x.id)}"${x.id === this.item ? " selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label>
      <fieldset class="ms-choose ms-many" data-order="alpha" data-label="span"><legend>${esc(t("mko_x_goes"))}</legend>${can.filter((x) => !mxGoesProblem(this.d.items, this.item, [x.id])).map((x) => `<label><input type="checkbox" data-act="toggle:ms:f:mate:${esc(x.id)}"${this.mate.includes(x.id) ? " checked" : full ? ' disabled data-why="shown"' : ""}><span data-names="off">${esc(x.name)}</span></label>`).join("")}</fieldset>
      <div class="ms-acts"><button type="button" class="primary inline" data-send data-act="ms:f:savegoes"${off}><span>${esc(t("mkd_o_save"))}</span></button></div></section>`;
  }
  /** An item that comes on sale later: its first day, and how many wait for it (never who). */
  private dayForm(l: OdLook, off: string): string {
    const { t, esc } = l, x = this.d.items.find((y) => y.id === this.item), today = Math.floor(l.now / 86_400), iso = (d: number): string => new Date(d * 86_400_000).toISOString().slice(0, 10), bad = this.tried && maDayProblem(odDay(this.typed["day"] ?? ""), today, !!x?.ahead);
    return `<section class="card" data-form><h2>${esc(t("mkd_a_tab"))}</h2><p>${esc(t("mkd_a_how"))}</p><label class="ms-field" for="odItem"><span>${esc(t("mk_which"))}</span><select class="text" id="odItem" data-in="ms:f:item" data-order="alpha">${this.d.items.map((y) => `<option value="${esc(y.id)}"${y.id === this.item ? " selected" : ""}>${esc(y.name)}</option>`).join("")}</select></label>
      <label class="ms-field" for="odDay"><span>${esc(t("mkd_a_day"))}</span><input class="text" id="odDay" type="date" min="${iso(today + 1)}" max="${iso(today + MARKET.ahead.latest_days)}" data-in="ms:f:day" placeholder="2027-01-31" value="${esc(this.typed["day"] ?? "")}"></label>${bad ? noticeHtml(t, { level: "error", text: t("mkd_a_e", { n: l.num(MARKET.ahead.latest_days) }), field: "odDay", how: t("fd_type_again") }) : ""}${x?.ahead ? `<p><strong>${esc(t("mkd_a_n", { n: l.num(x.ahead) }))}</strong></p>` : ""}
      <div class="ms-acts"><button type="button" class="primary inline" data-send data-act="ms:f:saveday"${off}><span>${esc(t("mkd_o_save"))}</span></button>${typeof x?.day === "number" ? `<button type="button" class="ghost inline" data-act="ms:f:onsale"${off}><span>${esc(t("mkd_a_now"))}</span></button>` : ""}</div></section>`;
  }
  private pickDay(id: string): void { this.item = id; const d = this.d.items.find((x) => x.id === id)?.day; this.typed = { ...this.typed, day: typeof d === "number" ? new Date(d * 86_400_000).toISOString().slice(0, 10) : "" }; this.tried = false; }
  private pickGoes(id: string): void { this.item = id; this.mate = [...(this.d.items.find((x) => x.id === id)?.goes ?? [])]; }
  private show(id: string, l: OdLook): void {
    this.item = id; const x = this.d.items.find((y) => y.id === id), c: GridCol[] = [{ key: "from", label: "mkd_f_from", kind: "amount", eg: l.num(10) }, { key: "price", label: "mk_price", kind: "amount", eg: l.num(5) }]; this.grid = new DataGrid("ods", c, 0); this.bad = []; this.tried = false;
    this.grid.rows = [...(x?.steps ?? []).map((s) => ({ from: String(s.from), price: (s.price / 10 ** l.decimals).toFixed(l.decimals) })), { from: "", price: "" }];
  }
  /** Typing keeps what is typed; true for a choice in a list, which draws the page again. */
  input(k: string, v: string): boolean { if (k === "item") { if (this.open === "goes") this.pickGoes(v); else if (this.open === "day") this.pickDay(v); else if (this.last) this.show(v, this.last); return true; } if (!this.grid.input(k, v)) this.typed[k] = v; this.taken = false; return false; }
  act(rest: string, l: OdLook): OdAsk | null {
    const [what = "", id = ""] = rest.split(":"), flip = (list: string[]): string[] => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]); if (this.grid.act(rest) >= 0) return null; if (what !== "see") this.seen = false;
    switch (what) {
      case "open": this.open = id; this.told = null; this.tried = false; this.taken = false; if (id === "steps") this.show(this.item || this.d.items[0]!.id, l); else if (id === "day") this.pickDay(this.item || this.d.items[0]!.id); else if (id === "goes") { const can = this.d.items.filter(moTakesPart); this.pickGoes(can.some((x) => x.id === this.item) ? this.item : can[0]?.id ?? ""); } else { this.typed = {}; this.skus = []; this.mate = []; this.some = false; this.days = 7; this.once = false; this.kind = "percent"; } return null;
      case "close": this.open = ""; this.told = null; return null;
      case "kind": this.kind = id as OdKind; this.tried = false; return null;
      case "some": this.some = id === "yes"; return null;
      case "sku": this.skus = flip(this.skus); return null;
      case "mate": this.mate = flip(this.mate); return null;
      case "days": this.days = Number(id); return null;
      case "once": this.once = !this.once; return null;
      case "see": this.tried = true; this.seen = true; return null;
      case "end": return l.online ? { what: "offer_end", id } : null;
      case "save": { this.tried = true; const offer = this.offer(l); return l.online && !moProblem(offer, this.d.items) ? { what: "offer", offer } : null; }
      case "saveday": { this.tried = true; const day = odDay(this.typed["day"] ?? ""); return l.online && !maDayProblem(day, Math.floor(l.now / 86_400), !!this.d.items.find((x) => x.id === this.item)?.ahead) ? { what: "day", id: this.item, day } : null; }
      case "onsale": return l.online ? { what: "day", id: this.item, day: null } : null;
      case "savegoes": return l.online && !mxGoesProblem(this.d.items, this.item, this.mate) ? { what: "goes", id: this.item, ids: [...this.mate] } : null;
      case "savesteps": {
        this.tried = true; const x = this.d.items.find((y) => y.id === this.item), rows = this.grid.filled(); if (!x) return null; if (rows.length) this.grid.rows = rows;
        const steps = rows.map((r) => ({ from: /^\d{1,6}$/.test((r["from"] ?? "").trim()) ? Number(r["from"]) : 0, price: l.parse(r["price"] ?? "") ?? 0 })); this.bad = steps.map((_, i) => (moStepsProblem(x.price, steps.slice(0, i + 1)) && !(i && moStepsProblem(x.price, steps.slice(0, i))) ? "mkd_f_e_step" : null));
        return l.online && !this.bad.some(Boolean) ? { what: "steps", id: x.id, steps } : null;
      }
      default: return null;
    }
  }
  /** The cloud's answer: kept, or the code is taken. */
  done(l: OdLook, ok: boolean): void { if (!ok) { this.taken = true; return; } this.open = ""; this.tried = false; this.told = { level: "success", text: l.t("mkd_o_saved") }; }
}
