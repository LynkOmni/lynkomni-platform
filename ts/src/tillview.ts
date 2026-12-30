/** LynkPOS's office pages (Business app and browser at /pos/office; section 14; Johnny's POS-01 to POS-20): the day at the tills, a till to
 *  practise and to try prices and offers on, items and prices, offers, the rules at the till with stopped items, and tables and tips. Drawn
 *  only here from ts/src/tilloffice.ts, tilllive.ts, tillprice.ts and tilltables.ts. Selling itself is only on a device of the shop: the till
 *  here is always practice and never reaches a figure. Words: web/office (prefix tl_); acts and typing: of:tl:… */
import { ACC_PEOPLE } from "./accview.js";
import { dayNumber, fromDayNumber } from "./books.js";
import { asciiDigits } from "./codefield.js";
import { DataGrid } from "./datagrid.js";
import type { GridCol } from "./datagrid.js";
import { parseAmount } from "./enterprise.js";
import { noticeHtml } from "./errorbox.js";
import { TILL_RULES } from "./till.generated.js";
import { LiveTill, type TlRes, type TlShop } from "./tilllive.js";
import { LiveTillOffice } from "./tilloffice.js";
import type { TpOffer } from "./tillprice.js";
import { tbTips } from "./tilltables.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
export interface TlCtx { t: Tf; icon: (id: string) => string; today: string; money: (minor: number, currency: string) => string; currency: () => string; day?: (iso: string) => string; lang?: () => string }
export const TL_PAGES = ["tl_day", "tl_try", "tl_items", "tl_offers", "tl_rules", "tl_tables"] as const;
const tillEsc = (s: unknown): string => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** Every reason of the till in words that already exist where they fit. */
const TL_WHY: Record<string, string> = { tl_why_state: "acl_why_state", tl_why_amount: "acl_why_amount", tl_why_reason: "ag_why_reason", tl_why_own: "ag_why_own", tl_why_person: "cm_why_person", tl_why_paying: "bo_why_pay_first", tl_why_owner: "acl_why_owner_only", tl_why_due: "cw_why_money", tl_why_twice: "co_why_code_taken", tl_why_price: "cw_why_number", tl_why_shop: "acl_why_state" };
const TL_WAY: Record<string, string> = { cash: "acl_way_cash", card: "acl_way_card", mobile_money: "acl_mobile", bank_transfer: "acl_way_bank", wallet: "tl_wallet", gift_card: "tl_gift_card", store_credit: "tl_store_credit" };
const TL_SIGN: Record<string, string> = { voids: "tl_sign_voids", refunds: "tl_came_back", drawer: "tl_sign_drawer", discounts: "tl_off" };

export class TillView {
  who = "u-owner"; sampleOn = false; note: { ok: boolean; text: string } | null = null; jump: string | null = null;
  private E: LiveTillOffice | null = null; private P: LiveTill | null = null; private sale = ""; private f: Record<string, string> = {}; private g: Record<string, DataGrid> = {}; private why: Record<string, (string | null)[]> = {}; private tips: Record<string, number> | null = null;
  constructor(private readonly c: TlCtx) {}
  private t: Tf = (k, v) => this.c.t(k, v);
  private at = (): number => dayNumber(this.c.today) * 86_400 + 10 * 3600;
  private get dec(): number { return new Intl.NumberFormat("en", { style: "currency", currency: this.c.currency() }).resolvedOptions().maximumFractionDigits ?? 2; }
  get O(): LiveTillOffice { return (this.E ??= new LiveTillOffice(this.shop(), this.at)); }
  /** The till to practise on: the shop's own prices, offers and rules, and nothing it does is ever counted. */
  get T(): LiveTill { if (!this.P) { this.P = new LiveTill(this.O.shop, "TRY", this.at); this.P.practice = true; this.P.stored = { GIFT: 50 * 10 ** this.dec }; } this.P.hear(this.O.stops); return this.P; }
  private shop(): TlShop { return { id: "S1", currency: this.c.currency(), cash_step: 1, offset_min: 0, taxes: { included: true, bp: {} }, items: [], prices: [], offers: [], people: ACC_PEOPLE.map((p) => ({ id: p.id, role: p.role === "owner" ? "owner" : p.role === "manager" ? "manager" : "cashier" })) }; }
  reset(): void { this.note = null; this.f = {}; this.g = {}; this.why = {}; this.tips = null; }
  takeJump(): string | null { const j = this.jump; this.jump = null; return j; }

  // ---- parts ------------------------------------------------------------------------------------------------------------------------
  private m = (n: number): string => `<bdi class="of-nowrap">${tillEsc(this.c.money(n, this.c.currency()))}</bdi>`;
  private plain = (n: number): string => (this.dec ? (n / 10 ** this.dec).toFixed(n % 10 ** this.dec ? this.dec : 0) : String(n));
  private amount = (s: string | undefined): number => parseAmount(asciiDigits((s ?? "").trim()), this.dec) ?? NaN;
  private int = (s: string | undefined): number => parseAmount(asciiDigits((s ?? "").trim()), 0) ?? NaN;
  private pc = (s: string | undefined): number => parseAmount(asciiDigits((s ?? "").replace("%", "").trim()), 2) ?? NaN;
  private pct = (bp: number): string => `${bp / 100}%`;
  private btn(act: string, word: string, cls = "secondary", name = ""): string { return `<button class="${cls}" data-act="of:tl:${tillEsc(act)}"${name ? ` aria-label="${tillEsc(`${this.t(word)}: ${name}`)}"` : ""}>${tillEsc(this.t(word))}</button>`; }
  private field(key: string, word: string, eg: string, mode = "text", tail = ""): string { return `<label class="of-field" for="tl-${key}"><span>${tillEsc(this.t(word) + tail)}</span><input id="tl-${key}" data-in="of:tl:f:${key}" inputmode="${mode}" autocomplete="off" value="${tillEsc(this.f[key] ?? "")}" placeholder="${tillEsc(this.t("of_grid_eg", { x: eg }))}"></label>`; }
  private select(key: string, word: string, opts: readonly (readonly [string, string])[]): string { const v = (this.f[key] = opts.some(([a]) => a === this.f[key]) ? this.f[key]! : opts[0]?.[0] ?? ""); return `<label class="of-field" for="tl-${key}"><span>${tillEsc(this.t(word))}</span><select id="tl-${key}" data-in="of:tl:f:${key}">${opts.map(([a, b]) => `<option value="${tillEsc(a)}"${a === v ? " selected" : ""}>${tillEsc(b)}</option>`).join("")}</select></label>`; }
  private table(head: readonly string[], rows: readonly (readonly string[])[], num: readonly number[] = []): string { const h = head.map((x) => this.t(x)), n = (i: number): string => (num.includes(i) ? ' class="of-num"' : ""); return `<div class="dg-wrap acl-wrap acl-wide"><table class="of-table${h.length > 2 ? " of-stack" : ""}"><thead><tr>${h.map((x, i) => `<th${n(i)}>${tillEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((x, i) => `<td${n(i)} data-label="${tillEsc(h[i])}">${x}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`; }
  private part(title: string, body: string, rule = ""): string { return `<section class="of-form"><h2>${tillEsc(this.t(title))}</h2>${rule ? `<p class="note">${tillEsc(this.t(rule))}</p>` : ""}${body}</section>`; }
  private acts(...b: string[]): string { return `<div class="acl-acts">${b.join("")}</div>`; }
  private none = (word = "so_none"): string => `<p class="note">${tillEsc(this.t(word))}</p>`;
  private said(r: TlRes, ok = "acl_ok_kept", v?: Record<string, string | number>): boolean { this.note = r.ok ? { ok: true, text: this.t(ok, v) } : { ok: false, text: this.t(TL_WHY[r.why ?? ""] ?? r.why ?? "acl_why_state") }; return r.ok; }
  private item = (sku: string): string => this.O.shop.items.find((x) => x.sku === sku)?.name ?? sku;
  private items(): [string, string][] { return this.O.shop.items.map((x): [string, string] => [x.sku, x.name]).sort((a, b) => a[1].localeCompare(b[1])); }
  private person = (id: string): string => { const p = ACC_PEOPLE.find((x) => x.id === id); return p ? this.t(p.name) : id; };
  private people(not = ""): [string, string][] { return ACC_PEOPLE.filter((p) => p.id !== not).map((p): [string, string] => [p.id, p.role === "owner" ? this.t(p.name) : `${this.t(p.name)} · ${this.t(`of_role_${p.role}`)}`]); }
  private date = (at: number): string => { const iso = fromDayNumber(Math.floor(at / 86_400)); return this.c.day ? this.c.day(iso) : iso; };
  /** A typed day; empty is now. */
  private when(s: string | undefined, end = false): number { const x = asciiDigits((s ?? "").trim()); if (!x) return end ? NaN : this.at(); if (!/^\d{4}-\d{2}-\d{2}$/.test(x) || fromDayNumber(dayNumber(x)) !== x) return NaN; const t = (dayNumber(x) + (end ? 1 : 0)) * 86_400; return !end && x === this.c.today ? this.at() : t; }

  draw(page: string): string {
    const n = this.note ? noticeHtml(this.t, this.note.ok ? { level: "success", text: this.note.text } : { level: "error", text: this.note.text, how: this.t("acl_fix_and_save") }) : "";
    const top = `<h1>${tillEsc(this.t(`of_page_${page}`))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${tillEsc(this.t("tl_sample_on"))}</span></p>` : ""}<label class="of-field acl-who" for="tlWho"><span>${tillEsc(this.t("acl_working_as"))}</span><select id="tlWho" data-in="of:tl:who">${this.people().map(([a, b]) => `<option value="${a}"${a === this.who ? " selected" : ""}>${tillEsc(b)}</option>`).join("")}</select></label>${n}`;
    if (!this.O.shop.items.length && page !== "tl_items" && page !== "tl_tables") return `${top}<div class="of-empty"><p>${tillEsc(this.t("tl_first"))}</p>${this.acts(this.btn("sample", "so_load_sample", "primary"), this.btn("go:tl_items", "wh_add_items"))}</div>`;
    return top + (page === "tl_day" ? this.dayPage() : page === "tl_try" ? this.tryPage() : page === "tl_items" ? this.itemsPage() : page === "tl_offers" ? this.offersPage() : page === "tl_rules" ? this.rulesPage() : this.tablesPage());
  }

  // ---- the day ----------------------------------------------------------------------------------------------------------------------
  private dayPage(): string {
    const O = this.O, d = O.day(), ways = Object.entries(d.ways).filter(([, n]) => n), signs = O.signs(), shifts = O.tills.flatMap((t) => t.shifts.map((h) => ({ t, h })));
    const cell = (word: string, x: string): string => `<div class="acl-card"><span>${tillEsc(this.t(word))}</span><strong>${x}</strong></div>`;
    return `${signs.length ? this.part("ln_please_check", `<ul class="rows">${signs.map((s) => `<li><span>${tillEsc(`${this.person(s.person)} · ${this.t(TL_SIGN[s.sign]!)}: ${this.t("tl_usual", { n: s.times, most: s.most })}`)}</span></li>`).join("")}</ul>`, "tl_signs_rule") : ""}
      <div class="acl-cards">${cell("of_fig_sales", String(d.sales))}${cell("of_total", this.m(d.total))}${cell("tl_given", this.m(d.off))}${cell("tl_came_back", this.m(d.back))}</div>
      ${d.waiting ? `<p class="note">${tillEsc(this.t("tl_waiting", { n: d.waiting }))}</p>` : ""}
      ${this.part("tl_by_way", ways.length ? this.table(["acl_f_way", "of_col_amount"], ways.map(([w, n]) => [tillEsc(this.t(TL_WAY[w]!)), this.m(n)]), [1]) : this.none())}
      ${this.part("tl_drawers", shifts.length ? this.table(["tl_till", "gl_col_person", "of_col_state", "wh_counted", "of_col_difference", "of_credit_reason"], shifts.map(({ t, h }) => [`<bdi>${tillEsc(t.till)}</bdi>`, tillEsc(this.person(h.by)), tillEsc(this.t(h.closed === undefined ? "acl_dispute_open" : "bu_o_closed")), h.counted === undefined ? "–" : this.m(h.counted), h.diff === undefined ? "–" : this.m(h.diff), tillEsc(h.reason || "–")]), [3, 4]) : this.none(), "tl_drawers_rule")}${this.linksPart()}`;
  }

  /** Which till was heard from, and which sells by itself; all it did joins once, in any order. */
  private linksPart(): string { const L = this.O.links().filter((x) => x.heard !== null); return L.length ? this.part("tl_links", this.table(["tl_till", "of_col_state", "tl_heard"], L.map((x) => [`<bdi>${tillEsc(x.till)}</bdi>`, tillEsc(this.t(x.quiet ? "tl_quiet" : "dr_st_live")), tillEsc(new Intl.DateTimeFormat(this.c.lang?.().replace(/^xx.*/, "en") ?? undefined, { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(x.heard! * 1000))])), "tl_links_rule") : ""; }

  // ---- the till to practise on ------------------------------------------------------------------------------------------------------
  private tryPage(): string {
    const T = this.T, s = this.sale ? T.sale(this.sale) : null, live = !!s && (s.state === "open" || s.state === "paying"), t = s && s.lines.length ? T.total(s.id) : null;
    const add = `<div class="acl-form">${this.select("sku", "of_item", this.items())}${this.field("qty", "of_quantity", "2", "decimal")}</div>${this.acts(this.btn("add", "ex_add_line", "primary"))}`;
    const lines = s && t ? this.table(["of_item", "of_quantity", "of_price", "tl_off", "of_total", "of_col_action"], s.lines.map((l, i) => { const x = t.lines[i]!; return [tillEsc(s.names[l.id]), String(l.qty / 1000), this.m(l.unit + l.extra), x.off + x.hand ? this.m(x.off + x.hand) : "–", this.m(x.net), s.state === "open" ? `<span class="acl-acts">${this.btn(`less:${l.id}`, "of_grid_remove_short", "link", s.names[l.id])}${this.btn(`cut:${l.id}`, "tl_give_off", "link", s.names[l.id])}</span>` : ""]; }), [1, 2, 3, 4]) : this.none("tl_empty_basket");
    const used = t ? Object.entries(t.offers).filter(([, n]) => n).map(([id, n]) => `<li><span>${tillEsc(id)}</span>${this.m(n)}</li>`).join("") : "", age = s && live ? T.ageNeeded(s.id) : 0, due = s && t ? T.due(s.id) : 0;
    const sums = t ? `${used ? `<ul class="rows">${used}</ul>` : ""}${t.deposits ? `<p>${tillEsc(this.t("of_page_prp_deposits"))}: ${this.m(t.deposits)}</p>` : ""}<p class="tl-total"><strong>${tillEsc(this.t("of_total"))}: ${this.m(t.total)}</strong>${s!.state === "paying" ? ` · ${tillEsc(this.t("tl_left"))}: ${this.m(due)}` : ""}</p>` : "";
    const ask = age && s!.lines.length ? `${noticeHtml(this.t, { level: "warning", text: this.t("tl_age", { n: age }), how: this.t("tl_age_how") })}${this.acts(this.btn("age:looked_older", "tl_age_looks"), this.btn("age:id_seen", "tl_age_id"), this.btn("age:refused", "tl_age_no"))}` : "";
    const waits = s?.pays.filter((p) => p.state === "waiting") ?? [];
    const pay = live && t && !age ? this.part("of_do_pay_all", `<div class="acl-form">${this.select("way", "acl_f_way", ["cash", "card", "mobile_money", "gift_card"].map((w) => [w, this.t(TL_WAY[w]!)] as const))}${this.field("pay", "of_col_amount", this.plain(Math.max(due, 1)), "decimal")}</div>${this.acts(this.btn("pay", "of_do_pay_all", "primary"), ...(s!.state === "open" ? [this.btn("hold", "tl_hold")] : []))}`, "tl_pay_rule") : "";
    const wait = waits.length ? this.part("sd_col_waiting", `<ul class="rows">${waits.map((p) => `<li><span>${tillEsc(this.t(TL_WAY[p.way]!))} · ${this.m(p.amount)}</span><span class="acl-acts">${this.btn(`yes:${p.id}`, "iv_sample_yes", "link")}${this.btn(`no:${p.id}`, "iv_sample_no", "link")}</span></li>`).join("")}</ul>`) : "";
    const done = s?.state === "done" ? this.part("so_k_return", `${this.table(["of_item", "of_quantity", "of_col_action"], s.lines.map((l) => [tillEsc(s.names[l.id]), String((l.qty - (s.back[l.id] ?? 0)) / 1000), l.qty > (s.back[l.id] ?? 0) ? this.btn(`back:${l.id}`, "tl_take_back", "link", s.names[l.id]) : ""]), [1])}<div class="acl-form">${this.field("why", "of_credit_reason", this.t("tl_eg_broken"))}</div>${this.acts(this.btn("new", "tl_new_sale", "primary"))}`, "tl_back_rule") : "";
    const held = T.held(), H = held.length ? this.part("tl_held", `<ul class="rows">${held.map((x) => `<li><span>${tillEsc(x.lines.map((l) => x.names[l.id]).join(", "))} · ${this.m(T.total(x.id).total)}</span>${this.btn(`fetch:${x.id}`, "gl_open_view", "link")}</li>`).join("")}</ul>`) : "";
    const more = s?.state === "open" && s.lines.length ? `<div class="acl-form">${this.field("off", "bo_percent_off", "10", "decimal")}${this.field("why", "of_credit_reason", this.t("tl_eg_broken"))}${this.select("yes", "ag_need_second", [["", "–"], ...this.people(this.who)])}${this.field("code", "tl_offer_code", "SAVE10")}</div>${this.acts(this.btn("code", "tl_use_code"))}` : "";
    return `<p class="note">${tillEsc(this.t("tl_try_rule"))}</p>${done || `${add}${this.part("tl_basket", lines + sums + ask + more)}`}${done ? this.part("of_doc_receipt", lines + sums) : ""}${pay}${wait}${H}`;
  }

  // ---- items and prices -------------------------------------------------------------------------------------------------------------
  private grid(id: string): DataGrid {
    const C: Record<string, GridCol[]> = {
      it: [{ key: "sku", label: "tl_item_code", kind: "text", eg: "MILK-1L" }, { key: "name", label: "crl_f_name", kind: "text", hint: "tl_s_milk" }, { key: "price", label: "of_price", kind: "amount", eg: "1250" }, { key: "group", label: "of_group", kind: "text", eg: "A" }, { key: "age", label: "tl_f_age", kind: "amount", eg: "18" }, { key: "deposit", label: "of_field_deposit", kind: "amount", eg: "25" }, { key: "scale", label: "tl_scale_no", kind: "amount", eg: "2345" }],
      ti: [{ key: "name", label: "gl_col_person", kind: "text", hint: "tl_eg_person" }, { key: "minutes", label: "sn_f_minutes", kind: "amount", eg: "480" }, { key: "weight", label: "cs_col_weight", kind: "amount", eg: "2" }] };
    return (this.g[id] ??= new DataGrid(id, C[id]!, 2));
  }
  private html(id: string): string { return this.grid(id).html(this.t, tillEsc, "of:tl:grid", (this.why[id] ?? []).map((w) => (w ? this.t(TL_WHY[w] ?? w) : null))); }
  private itemsPage(): string {
    const O = this.O, sold = O.shop.items.map((x) => { const p = O.shop.prices.filter((q) => q.sku === x.sku && q.from <= this.at() && !q.shop && !q.area && !q.customers).sort((a, b) => b.from - a.from)[0]; return [`<strong>${tillEsc(x.name)}</strong><br><bdi class="note">${tillEsc(x.sku)}</bdi>`, tillEsc(x.group ?? "–"), p ? this.m(p.price) : "–", x.age ? `${x.age}+` : "–"]; }), next = O.coming();
    return `${this.part("wh_add_items", `${this.html("it")}${this.acts(this.btn("items", "acl_save", "primary"), ...(O.shop.items.length ? [] : [this.btn("sample", "so_load_sample")]))}`, "tl_items_rule")}
      ${O.shop.items.length ? this.part("tl_new_price", `<div class="acl-form">${this.select("psku", "of_item", this.items())}${this.field("pprice", "of_price", this.plain(1250), "decimal", ` (${this.c.currency()})`)}${this.field("pfrom", "acl_f_from", fromDayNumber(dayNumber(this.c.today) + 7), "numeric")}${O.places.length ? this.select("pwhere", "tl_where", this.wheres()) : ""}${this.field("pgroup", "tl_group", this.t("tl_eg_group"))}</div>${this.acts(this.btn("price", "acl_save", "primary"))}${next.length ? this.table(["of_item", "of_price", "acl_f_from", "wh_col_where"], next.map((p) => [tillEsc(this.item(p.sku)), this.m(p.price), tillEsc(this.date(p.from)), tillEsc(this.whereIs(p))]), [1]) : ""}`, "tl_price_rule") : ""}
      ${this.placesPart()}${this.scalePart()}
      ${sold.length ? this.part("cpq_col_items", this.table(["of_item", "of_group", "of_price", "tl_f_age"], sold, [2, 3])) : ""}`;
  }

  // ---- the shops of a chain, and the shop's scale
  private areas = (): string[] => [...new Set(this.O.places.map((p) => p.area).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  private wheres(): [string, string][] { return [["", this.t("of_filter_all")], ...this.areas().map((a): [string, string] => [`a:${a}`, `${this.t("gv_col_area")}: ${a}`]), ...this.O.places.map((p): [string, string] => [`s:${p.id}`, p.name])]; }
  private whereIs(p: { shop?: string; area?: string; customers?: string }): string { return [p.shop ? this.O.places.find((x) => x.id === p.shop)?.name ?? p.shop : p.area ? `${this.t("gv_col_area")}: ${p.area}` : this.t("of_filter_all"), p.customers ?? ""].filter(Boolean).join(" · "); }
  private placesPart(): string {
    const O = this.O, G = [...new Set(O.shop.prices.map((p) => p.customers).filter((x): x is string => !!x))], first = O.shop.prices.find((p) => p.shop || p.area)?.sku; if (first) this.f["asku"] ??= first; const g = G.includes(this.f["agroup"] ?? "") ? this.f["agroup"]! : G[0] ?? "";
    const list = O.places.length && O.shop.items.length ? `<h3>${tillEsc(this.t("tl_across"))}</h3><div class="acl-form">${this.select("asku", "of_item", this.items())}${G.length > 1 ? this.select("agroup", "tl_group", G.map((x) => [x, x] as const)) : ""}</div>${this.table(["of_dept_shop", "gv_col_area", "of_price", ...(g ? ["tl_group"] : [])], O.across(this.f["asku"] ?? "", g).map((x) => [tillEsc(x.place.name), tillEsc(x.place.area || "–"), x.price === null ? "–" : this.m(x.price), ...(g ? [`${tillEsc(g)}: ${x.group === null ? "–" : this.m(x.group)}`] : [])]), [2])}` : "";
    return this.part("gvp_retail", `<div class="acl-form">${this.field("sname", "crl_f_name", `${this.t("of_dept_shop")} 2`)}${this.field("sarea", "gv_col_area", "A")}</div>${this.acts(this.btn("place", "acl_save", "primary"))}${list}`, "tl_shops_rule");
  }
  private scalePart(): string {
    const O = this.O, L = O.shop.labels?.[0], F = this.f; F["lp"] ??= L?.prefix ?? "21"; F["li"] ??= String(L?.item ?? 5); F["lh"] ??= L?.value ?? "weight"; const seen = (F["ltry"] ?? "").trim() ? O.read(asciiDigits(F["ltry"]!)) : null;
    const say = !L || !(F["ltry"] ?? "").trim() ? "" : seen ? `<p><strong>${tillEsc(seen.name)}</strong>${seen.grams === null ? "" : ` · ${tillEsc(new Intl.NumberFormat(this.c.lang?.().replace(/^xx.*/, "en") ?? undefined, { style: "unit", unit: "gram" }).format(seen.grams))}`}${seen.price === null ? "" : ` · ${this.m(seen.price)}`}</p>` : noticeHtml(this.t, { level: "error", text: this.t("tl_why_unread"), how: this.t("acl_fix_and_save") });
    return this.part("tl_scale", `<div class="acl-form">${this.field("lp", "tl_l_start", "21", "numeric")}${this.field("li", "tl_l_digits", "5", "numeric")}${this.select("lh", "tl_l_holds", [["weight", this.t("cs_col_weight")], ["price", this.t("of_price")]])}</div>${this.acts(this.btn("label", "acl_save", "primary"))}${L ? `<div class="acl-form">${this.field("ltry", "tl_l_try", "2102345006391", "numeric")}</div>${this.acts(this.btn("tryit", "fw_try"))}${say}` : ""}`, "tl_scale_rule");
  }

  // ---- offers -----------------------------------------------------------------------------------------------------------------------
  private kind = (k: string): string => this.t(k === "amount" ? "tl_f_off" : `tl_kind_${k}`);
  private says(o: TpOffer): string { const names = (L?: readonly string[]): string => (L?.length ? L.map((s) => this.item(s)).join(", ") : o.groups?.join(", ") ?? this.t("of_filter_all")), p = (n = 0): string => this.c.money(n, this.c.currency()), x = names(o.skus); return o.kind === "n_for" ? this.t("tl_says_n_for", { n: o.n!, x, price: p(o.price) }) : o.kind === "n_pay" ? this.t("tl_says_n_pay", { n: o.n!, pay: o.pay!, x }) : o.kind === "percent" ? this.t("tl_says_percent", { p: this.pct(o.bp!), x }) : o.kind === "amount" ? this.t("tl_says_amount", { price: p(o.off), x }) : o.kind === "together" ? this.t("tl_says_together", { x, y: names(o.with), price: p(o.price) }) : this.t("tl_says_spend", { least: p(o.least), price: o.bp ? this.pct(o.bp) : p(o.off) }); }
  private offersPage(): string {
    const O = this.O, k = (this.f["kind"] ??= "n_for"), now = this.at(), L = O.shop.offers;
    const own = k === "n_for" ? this.field("n", "tl_f_n", "3", "numeric") + this.field("oprice", "tl_f_together_price", this.plain(500), "decimal") : k === "n_pay" ? this.field("n", "tl_f_n", "3", "numeric") + this.field("opay", "tl_f_pay_only", "2", "numeric") : k === "percent" ? this.field("obp", "bo_percent_off", "10", "decimal") : k === "amount" ? this.field("ooff", "tl_f_off", this.plain(100), "decimal") : k === "together" ? this.select("owith", "tl_f_with", this.items()) + this.field("oprice", "tl_f_together_price", this.plain(500), "decimal") : this.field("oleast", "tl_f_least", this.plain(5000), "decimal") + this.field("ooff", "tl_f_off", this.plain(500), "decimal");
    return `${this.part("tl_new_offer", `<div class="acl-form">${this.field("oname", "crl_f_name", this.t("tl_eg_offer"))}${this.select("kind", "acl_col_journal_kind", TILL_RULES.offers.kinds.map((x) => [x, this.kind(x)] as const))}${k === "spend" ? "" : this.select("osku", "of_item", [...(k === "together" ? [] : [["", this.t("of_filter_all")] as const]), ...this.items()])}${own}${this.field("ofrom", "acl_f_from", this.c.today, "numeric")}${this.field("oto", "gl_f_until", fromDayNumber(dayNumber(this.c.today) + 14), "numeric")}${this.field("ohours", "tl_f_hours", "16-18", "numeric")}${this.field("ocode", "tl_offer_code", "SAVE10")}</div>${this.acts(this.btn("offer", "acl_save", "primary"))}`, "tl_offers_rule")}
      ${L.length ? this.table(["pt_col_offers", "acl_f_from", "gl_f_until", "of_col_state", "of_col_action"], L.map((o) => [`<strong>${tillEsc(o.id)}</strong><br><span class="note">${tillEsc(this.says(o))}${o.from_min !== undefined ? ` · <bdi>${o.from_min / 60}–${o.to_min! / 60}</bdi>` : ""}${o.code ? ` · <bdi>${tillEsc(o.code)}</bdi>` : ""}</span>`, tillEsc(this.date(o.from)), tillEsc(this.date(o.to - 1)), tillEsc(this.t(o.to <= now ? "bu_o_closed" : o.from > now ? "sd_visit_planned" : "acl_dispute_open")), o.to > now ? this.btn(`end:${o.id}`, "ag_stop", "link", o.id) : ""])) : this.none()}`;
  }

  // ---- the rules at the till --------------------------------------------------------------------------------------------------------
  private rulesPage(): string {
    const O = this.O, L = O.limitsNow(), F = this.f, set = (k: string, v: string): void => { F[k] ??= v; }; set("lc", String(L.cashier_bp / 100)); set("lm", String(L.manager_bp / 100)); set("ld", String(L.return_days)); set("lr", this.plain(L.refund_alone)); set("lx", this.plain(L.count_reason_over)); set("coin", this.plain(O.shop.cash_step));
    const stops = Object.entries(O.stops), who = this.f["seen"] ?? "", list = who && O.stops[who] ? O.bought(who, 30) : [];
    return `${this.part("ex_limits", `<div class="acl-form">${this.field("lc", "tl_f_cashier_off", "10", "decimal", " (%)")}${this.field("lm", "tl_f_manager_off", "50", "decimal", " (%)")}${this.field("ld", "tl_f_return_days", "30", "numeric")}${this.field("lr", "tl_f_refund_alone", this.plain(5000), "decimal", ` (${this.c.currency()})`)}${this.field("lx", "tl_f_count_reason", this.plain(500), "decimal", ` (${this.c.currency()})`)}</div>${this.acts(this.btn("limits", "acl_save", "primary"))}`, "tl_limits_rule")}
      ${this.part("tl_coin", `<div class="acl-form">${this.field("coin", "tl_coin", this.plain(5), "decimal", ` (${this.c.currency()})`)}</div>${this.acts(this.btn("coin", "acl_save", "primary"))}`, "tl_coin_rule")}
      ${this.part("tl_stopped", `<div class="acl-form">${this.select("ssku", "of_item", this.items())}${this.field("swhy", "of_credit_reason", this.t("tl_eg_recall"))}</div>${this.acts(this.btn("stop", "tl_stop_selling", "primary"))}${stops.length ? this.table(["of_item", "of_credit_reason", "of_col_who", "of_col_action"], stops.map(([k, s]) => [tillEsc(this.item(k)), tillEsc(s.why), tillEsc(this.person(s.by)), `<span class="acl-acts">${this.btn(`seen:${k}`, "tl_who_bought", "link", this.item(k))}${this.btn(`free:${k}`, "tl_sell_again", "link", this.item(k))}</span>`])) : ""}${who && O.stops[who] ? `<h3>${tillEsc(this.item(who))}</h3>${list.length ? this.table(["of_doc_receipt", "of_quantity", "sc_f_day"], list.map((x) => [`<bdi>${tillEsc(x.receipt)}</bdi>`, String(x.qty / 1000), tillEsc(this.date(x.day))]), [1]) : this.none()}` : ""}`, "tl_stop_rule")}`;
  }

  // ---- tables and tips --------------------------------------------------------------------------------------------------------------
  private tablesPage(): string {
    const O = this.O, F = this.f; F["sbp"] ??= String(O.service.bp / 100); F["sg"] ??= String(O.service.from_guests);
    return `${this.part("tl_service", `<div class="acl-form">${this.field("sbp", "tl_service", "10", "decimal", " (%)")}${this.field("sg", "tl_f_guests", "6", "numeric")}</div>${this.acts(this.btn("service", "acl_save", "primary"))}`, "tl_service_rule")}
      ${this.part("tl_share_tips", `<div class="acl-form">${this.field("tip", "of_col_amount", this.plain(70_100), "decimal", ` (${this.c.currency()})`)}${this.select("how", "tl_f_how", [["hours", this.t("tl_by_hours")], ["even", this.t("tl_by_even")]])}</div>${this.html("ti")}${this.acts(this.btn("tips", "gl_allocate", "primary"))}${this.tips ? this.table(["gl_col_person", "of_col_amount"], Object.entries(this.tips).map(([p, n]) => [tillEsc(p), this.m(n)]), [1]) : ""}`, "tl_tips_rule")}`;
  }

  // ---- a labelled sample ------------------------------------------------------------------------------------------------------------
  loadSample(): void {
    this.reset(); this.E = new LiveTillOffice(this.shop(), this.at); this.P = null; this.sale = ""; this.sampleOn = true; const O = this.E, u = 10 ** this.dec, k = this.dec ? 1 : 500, day = 86_400, now = this.at(), w = (x: string): string => this.t(x);
    for (const [sku, name, p, group, age] of [["BREAD", "tl_s_bread", 2.5, "A", 0], ["MILK", "tl_s_milk", 1.2, "A", 0], ["JUICE", "tl_s_juice", 3, "B", 0], ["WINE", "tl_s_wine", 9, "B", 18], ["OIL", "tl_s_oil", 6, "A", 0]] as const) O.item({ sku, name: w(name), price: Math.round(p * u * k), group, ...(age ? { age } : {}) }, "u-owner");
    O.shop.prices.forEach((p) => { p.from = now - 60 * day; }); const at = (d: number): number => (dayNumber(this.c.today) + d) * day;
    O.offer({ id: w("tl_eg_offer"), kind: "n_for", from: at(-3), to: at(11), skus: ["BREAD"], n: 3, price: Math.round(6 * u * k) }, "u-owner"); O.offer({ id: w("tl_s_happy"), kind: "percent", from: at(-3), to: at(28), skus: ["JUICE"], bp: 5000, from_min: 960, to_min: 1080 }, "u-owner"); O.price("MILK", Math.round(1.3 * u * k), at(7), "u-owner");
    const a = O.till("T1"), b = O.till("T2"), sell = (T: LiveTill, by: string, way: string, L: [string, number][]): string => { const s = T.open(by).id!; for (const [x, q] of L) T.add(s, x, q * 1000); if (T.ageNeeded(s)) T.age(s, "id_seen", by); const p = T.pay(s, way, T.due(s)); if (way !== "cash") T.answer(s, p.id!, "confirmed"); return s; };
    a.start("u-amina", 100 * u * k); b.start("u-jean", 100 * u * k); const first = sell(a, "u-amina", "cash", [["BREAD", 4], ["MILK", 2]]); sell(a, "u-amina", "card", [["OIL", 1]]); sell(b, "u-jean", "mobile_money", [["WINE", 2], ["BREAD", 1]]); sell(b, "u-jean", "cash", [["JUICE", 2]]);
    a.giveBack(first, { [a.sale(first)!.lines[1]!.id]: 1000 }, "u-jean", w("tl_eg_broken")); b.count(106 * u * k - 50, "u-jean");
    O.stop("MILK", w("tl_eg_recall"), "u-jean"); O.charge(1000, 6, "u-owner");
    for (const [n, area] of [[1, "A"], [2, "A"], [3, "B"]] as const) O.place({ name: `${w("of_dept_shop")} ${n}`, area }, "u-owner"); O.price("OIL", Math.round(5.8 * u * k), now, "u-owner", { area: "A" }); O.price("OIL", Math.round(5.5 * u * k), now, "u-owner", { shop: "S2" }); O.price("OIL", Math.round(5.6 * u * k), now, "u-owner", { customers: w("tl_eg_group") });
    O.item({ sku: "APPLES", name: w("tl_s_apples"), price: Math.round(3.99 * u * k), group: "A", scale: "2345" }, "u-owner"); O.label({ prefix: "21", item: 5, value: "weight" }, "u-owner"); O.heard["T1"] = now - 60; O.heard["T2"] = now - 5400;
  }

  // ---- acts -------------------------------------------------------------------------------------------------------------------------
  act(a: string): boolean {
    if (!a.startsWith("of:tl:")) return false; const [, , k = "", v = ""] = a.split(":"), O = this.O, F = this.f, by = this.who; this.note = null;
    if (k === "grid") { for (const id of ["it", "ti"]) this.grid(id).act(a.slice("of:tl:grid:".length)); return true; }
    if (k === "go") { this.jump = v; return true; }
    if (k === "sample") { this.loadSample(); return true; }
    const T = this.T, s = this.sale ? T.sale(this.sale) : null, wipe = (...x: string[]): void => { for (const q of x) F[q] = ""; };
    if (k === "add") { if (!s || s.state !== "open") this.sale = T.open(by).id ?? ""; const it = O.shop.items.find((x) => x.sku === F["sku"]), q = (F["qty"] ?? "").trim() ? parseAmount(asciiDigits(F["qty"]!), 3) ?? NaN : 1000; if (this.said(T.add(this.sale, it?.sku ?? "", q), "acl_ok_kept")) wipe("qty"); }
    else if (k === "less") { const l = s?.lines.find((x) => x.id === v); if (l) this.said(T.less(s!.id, v, l.qty, by)); }
    else if (k === "cut") { if (this.said(T.discount(s?.id ?? "", v, this.pc(F["off"]), by, F["why"] ?? "", F["yes"] || undefined))) wipe("off", "why"); }
    else if (k === "code") { if (this.said(T.code(s?.id ?? "", F["code"] ?? ""))) wipe("code"); }
    else if (k === "age") this.said(T.age(s?.id ?? "", v as "id_seen", by));
    else if (k === "hold") { if (this.said(T.hold(s?.id ?? ""))) this.sale = ""; }
    else if (k === "fetch") { if (this.said(T.takeBack(v, by))) this.sale = v; }
    else if (k === "pay") { const id = s?.id ?? "", due = s ? T.due(id) : 0, typed = (F["pay"] ?? "").trim() ? this.amount(F["pay"]) : due, cash = F["way"] === "cash"; if (this.said(T.pay(id, F["way"] ?? "", cash ? Math.min(typed, due) : typed, { ...(cash ? { given: typed } : {}), card: "GIFT" }), "acl_ok_kept")) { wipe("pay"); const c = s?.pays.at(-1)?.change; if (c) this.note = { ok: true, text: this.t("tl_change", { x: this.c.money(c, this.c.currency()) }) }; } }
    else if (k === "yes" || k === "no") { const r = T.answer(s?.id ?? "", v, k === "yes" ? "confirmed" : "failed"); if (r.ok && k === "no") this.note = { ok: false, text: this.t("iv_sample_no") }; else this.said(r); }
    else if (k === "back") { const r = T.giveBack(s?.id ?? "", { [v]: 1000 }, by, F["why"] ?? "", F["yes"] || (by === "u-owner" ? "u-jean" : "u-owner")); this.said(r, "tl_given_back", { x: this.c.money(r.amount ?? 0, this.c.currency()) }); }
    else if (k === "new") { this.sale = ""; wipe("why"); }
    else if (k === "items") {
      const G = this.grid("it"), left: typeof G.rows = [], bad: (string | null)[] = []; let n = 0;
      for (const r of G.filled()) { const x = O.item({ sku: r["sku"] ?? "", name: r["name"] ?? "", price: this.amount(r["price"]), group: r["group"] ?? "", ...((r["age"] ?? "").trim() ? { age: this.int(r["age"]) } : {}), ...((r["deposit"] ?? "").trim() ? { deposit: this.amount(r["deposit"]) } : {}), ...((r["scale"] ?? "").trim() ? { scale: asciiDigits(r["scale"]!) } : {}) }, by); if (x.ok) n++; else { left.push(r); bad.push(x.why!); } }
      if (!n && !left.length) this.note = { ok: false, text: this.t("acl_why_nothing") }; else { G.reset(2); G.rows = [...left, ...G.rows].slice(0, Math.max(2, left.length)); this.why["it"] = bad; this.note = left.length ? { ok: false, text: this.t("fw_some_left", { n }) } : { ok: true, text: this.t("cf_ok_manual", { n }) }; } }
    else if (k === "price") { const at = this.when(F["pfrom"]); if (Number.isNaN(at)) this.note = { ok: false, text: this.t("cf_why_day") }; else if (this.said(O.price(F["psku"] ?? "", this.amount(F["pprice"]), at, by, { ...((F["pwhere"] ?? "").startsWith("s:") ? { shop: F["pwhere"]!.slice(2) } : {}), ...((F["pwhere"] ?? "").startsWith("a:") ? { area: F["pwhere"]!.slice(2) } : {}), ...((F["pgroup"] ?? "").trim() ? { customers: F["pgroup"]! } : {}) }))) wipe("pprice", "pfrom", "pgroup"); }
    else if (k === "place") { if (this.said(O.place({ name: F["sname"] ?? "", area: F["sarea"] ?? "" }, by))) wipe("sname", "sarea"); }
    else if (k === "label") this.said(O.label({ prefix: asciiDigits(F["lp"] ?? "").trim(), item: this.int(F["li"]), value: F["lh"] === "price" ? "price" : "weight" }, by));
    else if (k === "tryit") { /* the page is drawn again with what the label says */ }
    else if (k === "offer") this.addOffer(by);
    else if (k === "end") this.said(O.endOffer(a.split(":").slice(3).join(":"), by));
    else if (k === "limits") { if (this.said(O.limits({ cashier_bp: this.pc(F["lc"]), manager_bp: this.pc(F["lm"]), return_days: this.int(F["ld"]), refund_alone: this.amount(F["lr"]), count_reason_over: this.amount(F["lx"]) }, by))) for (const x of ["lc", "lm", "ld", "lr", "lx"]) delete F[x]; }
    else if (k === "coin") { if (this.said(O.coin(this.amount(F["coin"]), by))) delete F["coin"]; }
    else if (k === "stop") { if (this.said(O.stop(F["ssku"] ?? "", F["swhy"] ?? "", by), "ag_ok_stopped")) { F["seen"] = F["ssku"]!; wipe("swhy"); } }
    else if (k === "free") this.said(O.free(v, by));
    else if (k === "seen") F["seen"] = F["seen"] === v ? "" : v;
    else if (k === "service") { if (this.said(O.charge(this.pc(F["sbp"]), this.int(F["sg"]), by))) { delete F["sbp"]; delete F["sg"]; } }
    else if (k === "tips") { const R = this.grid("ti").filled().map((r) => ({ person: (r["name"] ?? "").trim(), minutes: this.int(r["minutes"]), weight: (r["weight"] ?? "").trim() ? this.int(r["weight"]) : 1 })); this.why["ti"] = R.map((r) => (!r.person ? "crl_why_name" : !(r.minutes > 0) || !(r.weight > 0) ? "tl_why_amount" : null)); this.tips = this.why["ti"]!.some(Boolean) ? null : tbTips(this.amount(F["tip"]), R, F["how"] as "hours"); if (!this.tips) this.note = { ok: false, text: this.t(this.why["ti"]!.some(Boolean) ? "bi_why_check" : "acl_why_amount") }; }
    else return false; return true;
  }
  private addOffer(by: string): void {
    const F = this.f, kind = (F["kind"] ?? "n_for") as TpOffer["kind"], from = this.when(F["ofrom"]), to = this.when(F["oto"], true), h = asciiDigits((F["ohours"] ?? "").trim()), H = /^(\d{1,2})\s*[-–]\s*(\d{1,2})$/.exec(h);
    if (Number.isNaN(from) || Number.isNaN(to)) { this.note = { ok: false, text: this.t("cf_why_day") }; return; } if (h && !H) { this.note = { ok: false, text: this.t("tl_why_hours") }; return; }
    const one = F["osku"] ? { skus: [F["osku"]!] } : {}, o: TpOffer = { id: F["oname"] ?? "", kind, from, to, ...(kind === "spend" ? {} : one), ...(H ? { from_min: Number(H[1]) * 60, to_min: Number(H[2]) * 60 } : {}), ...((F["ocode"] ?? "").trim() ? { code: F["ocode"]! } : {}),
      ...(kind === "n_for" ? { n: this.int(F["n"]), price: this.amount(F["oprice"]) } : kind === "n_pay" ? { n: this.int(F["n"]), pay: this.int(F["opay"]) } : kind === "percent" ? { bp: this.pc(F["obp"]) } : kind === "amount" ? { off: this.amount(F["ooff"]) } : kind === "together" ? { with: [F["owith"] ?? ""], price: this.amount(F["oprice"]) } : { least: this.amount(F["oleast"]), off: this.amount(F["ooff"]) }) };
    if (this.said(this.O.offer(o, by))) for (const x of ["oname", "n", "oprice", "opay", "obp", "ooff", "oleast", "ofrom", "oto", "ohours", "ocode"]) F[x] = "";
  }
  input(key: string, value: string): boolean {
    if (!key.startsWith("of:tl:")) return false; const k = key.slice(6);
    if (k === "who") { this.who = value; this.note = null; return true; }
    if (k.startsWith("grid:")) { let again = false; for (const id of ["it", "ti"]) if (this.grid(id).input(k.slice(5), value)) again = true; return again; }
    if (k.startsWith("f:")) { this.f[k.slice(2)] = value; return k === "f:kind"; } return false;
  }
}
