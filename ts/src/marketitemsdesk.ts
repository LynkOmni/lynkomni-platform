/** The shop's own items on LynkMarket (rules: ts/src/marketitems.ts; the cloud: services/market_items.py): the list, one item with
 *  everything about it, many from the shared editable table or a CSV file, and changes to many, always shown first and undone in one
 *  step. Words: web/market (mkd_i_). */
import { DataGrid, type GridCol, type GridRow } from "./datagrid.js";
import { parseAmount } from "./enterprise.js";
import { noticeHtml } from "./errorbox.js";
import { MARKET } from "./market.generated.js";
import { mkOpenCategories, mkProductCode, mkWords } from "./market.js";
import { mpdEmpty, PageDesk, type MpdAsk, type MpdPage, type MpdPic } from "./marketpagedesk.js";
import { mitChanged, mitChangeProblem, mitProblems, mitRows, type MitChange, type MitItem } from "./marketitems.js";
import { menuOrder } from "./navigation.js";
import { uploadHtml } from "./placeholder.js";

export interface MidItem { id: string; name: string; text: string; category: string; price: number; live: boolean; on_hand_milli: number | null; unit: { qty_milli: number; per: string } | null; ways: string[] | null; code: string | null; /** Its details, pictures and longer page (ts/src/marketpagedesk.ts). */ page?: MpdPage }
/** `stock`: what the shop already keeps, to fill an item in from its barcode. */
export interface MidDesk { currency: string; items: MidItem[]; stock: readonly { code: string; name: string; price: number }[] }
export interface MidRow { id: string; was: Partial<MidItem>; now: Partial<MidItem> }
export type MidAsk = { what: "items"; rows: (MitItem & { listing?: string })[]; one: boolean } | { what: "items_change"; ids: string[]; change: MitChange } | { what: "items_undo" } | MpdAsk;
export interface MidLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; num: (n: number, digits?: number) => string; lang: string; money: (minor: number, currency: string) => string; parse: (text: string) => number | null; decimals: number; online: boolean; /** LynkOmni's share of a sale on the shop's plan, in basis points (services/billing.py). */ shareBps?: number }

const MID = MARKET.items, MID_WAY: Record<string, string> = { pickup: "mk_w_pickup", delivery: "mk_w_delivery", at_business: "mk_w_at_business", at_customer: "mkd_at_buyer", online: "mk_w_online" };
const MID_WHY: Record<string, string> = { name: "mkd_i_e_name", name_long: "mkd_i_e_name", category: "mkd_i_e_kind", price: "mkd_o_e_price", stock: "mkd_o_e_stock", unit: "mkd_i_e_unit", ways: "mkd_i_e_ways", code: "mkd_o_e_code", text_long: "mkd_i_e_text", double: "mkd_i_e_double", not_here: "mkd_i_e_here" };
const MID_BOX: Record<string, string> = { name: "midName", name_long: "midName", category: "midKind", price: "midPrice", stock: "midStock", unit: "midAmount", code: "midCode", text_long: "midWords" };
const MID_DO: Record<string, string> = { percent: "mkd_i_percent", amount: "mkd_i_by", stock: "mkd_i_stock", on: "mkd_i_go_on", off: "mkd_i_go_off" };
interface MidForm { listing: string; name: string; text: string; category: string; price: string; stock: string; amount: string; per: string; ways: string[] | null; code: string }
const midForm = (): MidForm => ({ listing: "", name: "", text: "", category: "", price: "", stock: "", amount: "", per: "piece", ways: null, code: "" });

export class ItemsDesk {
  open: "" | "one" | "many" | "change" | "page" = ""; private P: PageDesk | null = null; /** The host sends pictures and draws again. */ pics: (id: string, pictures: MpdPic[]) => void = () => {}; draw: () => void = () => {}; told: { level: "success" | "error"; text: string; how?: string; undo?: boolean } | null = null;
  private f = midForm(); private tried = false; private query = ""; private only = ""; private readonly on = new Set<string>(); private grid = new DataGrid("mid", [], 0); private bad: (string | null)[] = [];
  private change = "percent"; private way: "up" | "down" = "up"; private by = ""; private seen = false; /** The name of the file the rows came from. */ private from = "";
  constructor(readonly d: MidDesk) {}
  private kinds(o: MidLook): [string, string][] { return menuOrder(mkOpenCategories().map((c) => ({ id: c, label: o.t(`mk_c_${c}`) })), o.lang).map((x) => [x.id, x.label]); }
  private ways(category: string): string[] { const c = (MARKET.categories as Record<string, { kind: string }>)[category]; return c ? [...(MARKET.kinds as unknown as Record<string, readonly string[]>)[c.kind]!] : []; }
  private unitWord(u: string, o: MidLook): string { const real = ({ kg: "kilogram", l: "liter", m: "meter" } as Record<string, string>)[u]; return real ? new Intl.NumberFormat(o.lang, { style: "unit", unit: real, unitDisplay: "long" }).formatToParts(2).filter((p) => p.type === "unit").map((p) => p.value).join("") : o.t("mkd_i_piece"); }
  private plain(n: number, decimals: number): string { return (n / 10 ** decimals).toFixed(decimals).replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, ""); }
  /** What was typed as an item; a number that cannot be read is said on its own box, never guessed. */
  private item(f: MidForm, o: MidLook): MitItem & { listing?: string } {
    const n = (v: string, d: number): number | null => (v.trim() ? parseAmount(v, d) ?? -1 : null), stock = n(f.stock, 0), amount = n(f.amount, 3);
    return { ...(f.listing ? { listing: f.listing } : {}), name: f.name.trim(), text: f.text.trim(), category: f.category, price: o.parse(f.price), on_hand_milli: stock === null ? null : stock < 0 ? -1 : stock * 1000, unit: amount === null ? null : { qty_milli: amount, per: f.per }, ways: f.ways, code: f.code.trim() || null };
  }
  private cols(o: MidLook): GridCol[] { return [{ key: "name", label: "mkd_o_name", kind: "text" }, { key: "category", label: "mkd_i_kind", kind: "choice", options: [["", "–"], ...this.kinds(o)] }, { key: "price", label: "mk_price", kind: "amount", eg: o.num(25) }, { key: "stock", label: "mkd_i_stock", kind: "amount", eg: "10" }, { key: "code", label: "barcode", kind: "text", eg: "4006381333931" }]; }
  private fresh(o: MidLook): void { const c = this.cols(o); this.grid = new DataGrid("mid", c, 3); this.bad = []; }
  private rowItem(r: GridRow, o: MidLook): MitItem { return this.item({ ...midForm(), name: r["name"] ?? "", category: r["category"] ?? "", price: r["price"] ?? "", stock: r["stock"] ?? "", code: r["code"] ?? "" }, o); }
  private why(p: string, o: MidLook): string { return o.t(MID_WHY[p] ?? "mkd_choose", { n: o.num(p === "text_long" ? MID.longest_text : MID.longest_name) }); }
  private shown(): MidItem[] { const q = mkWords(this.query); return this.d.items.filter((x) => (!this.only || (this.only === "on" ? x.live : this.only === "off" ? !x.live : x.on_hand_milli === 0)) && q.every((w) => mkWords(`${x.name} ${x.code ?? ""}`).some((y) => y.includes(w)))); }
  private wanted(o: MidLook): MitChange {
    if (this.change === "stock") { const n = this.by.trim() ? parseAmount(this.by, 0) : null; return { what: "stock", by: this.by.trim() ? (n === null || n < 0 ? -1 : n * 1000) : null }; }
    if (this.change !== "percent" && this.change !== "amount") return { what: this.change };
    const n = this.change === "percent" ? parseAmount(this.by, 0) : o.parse(this.by); return { what: this.change, by: n === null || n < 0 ? 0 : this.way === "up" ? n : -n };
  }
  /** Before and after for every chosen item, without changing anything. */
  private preview(c: MitChange): { rows: { x: MidItem; now: Partial<MidItem> }[]; same: number } {
    const all = this.d.items.filter((x) => this.on.has(x.id)), rows = all.flatMap((x) => { const now = mitChanged(x, c); return now ? [{ x, now: now as Partial<MidItem> }] : []; }); return { rows, same: all.length - rows.length };
  }
  private say(x: Partial<MidItem>, o: MidLook): string { return x.price !== undefined ? o.money(x.price, this.d.currency) : x.live !== undefined ? o.t(x.live ? "mkd_i_on" : "mkd_i_off") : x.on_hand_milli === null || x.on_hand_milli === undefined ? "–" : o.num(x.on_hand_milli / 1000); }

  html(o: MidLook): string {
    const { t, esc } = o, T = this.told, said = T ? noticeHtml(t, (T.undo ? { level: "success", text: T.text, fix: { label: t("undo"), act: "ms:i:undo" } } : { level: T.level, text: T.text, ...(T.how ? { how: T.how } : {}) }) as Parameters<typeof noticeHtml>[1]) : "", off = o.online ? "" : ` disabled data-why="${esc(t("fd_go_online"))}"`;
    const btn = (act: string, word: string, main = false, more = ""): string => `<button type="button" class="${main ? "primary" : "ghost"} inline" data-act="ms:i:${act}"${more}><span>${esc(t(word))}</span></button>`, back = btn("close", "nv_back");
    if (this.open === "page" && this.P) return this.P.html(o);
    if (this.open === "one") return `${said}${this.one(o, off, btn)}`;
    if (this.open === "many") return `${said}<section class="card" data-form><h2>${esc(t("mkd_i_many"))}</h2><p>${esc(t("mkd_i_many_how"))}</p><div class="ms-acts"><label class="ghost inline ms-file"><input type="file" id="midFile" accept=".csv,text/csv" data-file="ms:items"><span>${esc(t("mkd_i_file"))}</span></label></div>${this.from ? uploadHtml(this.from, 100, "accepted", t) : ""}${this.grid.html(t, esc, "ms:i", this.bad)}<div class="ms-acts">${btn("rows", "mkd_o_save", true, ` data-send${off}`)}${back}</div></section>`;
    if (this.open === "change") return `${said}${this.many(o, off, btn, back)}`;
    const list = this.shown(), n = this.on.size, opt = (v: string, w: string): string => `<option value="${v}"${v === this.only ? " selected" : ""}>${esc(t(w))}</option>`;
    const rows = menuOrder(list.map((x) => ({ id: x.id, label: x.name })), o.lang).map(({ id }) => { const x = list.find((y) => y.id === id)!; return `<li class="mid-row"><label class="ms-tick"><input type="checkbox" data-act="toggle:ms:i:pick:${esc(id)}"${this.on.has(id) ? " checked" : ""} aria-label="${esc(x.name)}"></label><button type="button" class="rowbtn" data-act="ms:i:open:${esc(id)}"><span class="main"><span class="nm" data-names="off">${esc(x.name)}</span><span class="sub">${esc([o.money(x.price, this.d.currency), ...(x.on_hand_milli === null ? [] : [x.on_hand_milli ? `${t("in_stock")}: ${o.num(x.on_hand_milli / 1000)}` : t("mk_out")]), ...(x.live ? [] : [t("mkd_i_off")])].join(" · "))}</span></span></button></li>`; }).join("");
    return `${said}<section class="card"><h2>${esc(t("mkd_i_tab"))}</h2><p>${esc(t("mkd_i_note"))}</p><div class="ms-acts">${btn("open:new", "mkd_o_add", true)}${btn("many", "mkd_i_many")}</div></section>
      <section class="card" data-form><label class="ms-field" for="midFind"><span>${esc(t("mkd_i_find"))}</span><input class="text" id="midFind" type="search" autocomplete="off" data-in="ms:i:find" data-recents="items" placeholder="${esc(t("p_rice"))}" value="${esc(this.query)}"></label><label class="ms-field" for="midOnly"><span>${esc(t("mk_filters"))}</span><select class="text" id="midOnly" data-in="ms:i:only" data-order="fixed" data-why="most_used">${opt("", "ntf_all")}${opt("on", "mkd_i_on")}${opt("off", "mkd_i_off")}${opt("out", "mk_out")}</select></label><div class="ms-acts">${btn("look", "mk_search")}</div></section>
      ${rows ? `<div class="ms-acts">${btn("all", "mkd_i_all")}${n ? `${btn("change", "mkd_i_change", true)}<span class="mid-n" role="status">${esc(t("mkd_i_chosen", { n: o.num(n) }))}</span>` : ""}</div><ul class="list card" data-order="alpha" data-label=".nm">${rows}</ul>` : `<div class="card ms-empty"><p><strong>${esc(t("mk_none"))}</strong></p></div>`}`;
  }
  /** What stays with the shop from one sale at this price, said while the price is being set (the host puts it in place as the price is typed). */
  left(o: MidLook): string {
    const n = o.parse(this.f.price); if (!n || n < 1 || o.shareBps === undefined) return ""; const left = n - Number((BigInt(n) * BigInt(o.shareBps) + 5000n) / 10000n);
    return `<strong>${o.esc(`${o.t("mkd_s_left")}: ${o.money(left, this.d.currency)}`)}</strong><span class="sub">${o.esc(o.t("mkd_s_left_note"))}</span>`;
  }
  /** No way ticked at all is a problem of its own; the rules read an empty list as every way. */
  private wrong(x: MitItem): string[] { const p = mitProblems(x); return x.ways && !x.ways.length && !p.includes("ways") ? [...p, "ways"] : p; }
  private one(o: MidLook, off: string, btn: (a: string, w: string, m?: boolean, x?: string) => string): string {
    const { t, esc } = o, f = this.f, bad = this.tried ? this.wrong(this.item(f, o)) : [], hit = this.fromStock(), ways = this.ways(f.category);
    const box = (id: string, key: string, word: string, value: string, eg: string, more: string): string => `<label class="ms-field" for="${id}"><span>${esc(t(word))}</span><input class="text" id="${id}" type="text" autocomplete="off" data-in="ms:i:${key}" value="${esc(value)}" placeholder="${esc(eg)}"${more}></label>${bad.filter((p) => MID_BOX[p] === id).map((p) => noticeHtml(t, { level: "error", text: this.why(p, o), field: id, how: t("fd_type_again") })).join("")}`;
    return `<section class="card" data-form><h2${f.listing ? ` data-names="off"` : ""}>${esc(f.listing ? this.d.items.find((x) => x.id === f.listing)?.name ?? f.name : t("mkd_o_add"))}</h2>${box("midCode", "code", "barcode", f.code, "4006381333931", ' inputmode="numeric" dir="ltr"')}${hit ? `<p role="status">${esc(t("mkd_i_found", { name: hit.name }))}</p><div class="ms-acts">${btn("fill", "mkd_i_use")}</div>` : ""}
      ${box("midName", "name", "mkd_o_name", f.name, t("p_rice"), ` data-must maxlength="${MID.longest_name}"`)}
      <label class="ms-field" for="midKind"><span>${esc(t("mkd_i_kind"))}</span><select class="text" id="midKind" data-in="ms:i:category" data-must data-order="alpha"><option value="" data-place="first">–</option>${this.kinds(o).map(([v, w]) => `<option value="${v}"${v === f.category ? " selected" : ""}>${esc(w)}</option>`).join("")}</select></label>${bad.includes("category") ? noticeHtml(t, { level: "error", text: this.why("category", o), field: "midKind", how: t("mkd_choose") }) : ""}
      ${box("midPrice", "price", "mk_price", f.price, o.num(25), ' data-must inputmode="decimal" dir="ltr"')}<div class="mid-left" role="status" data-mid-left>${this.left(o)}</div>
      <div class="mid-two">${box("midAmount", "amount", "mkd_i_amount", f.amount, o.num(1), ' inputmode="decimal" dir="ltr"')}<label class="ms-field" for="midPer"><span>${esc(t("mkd_i_unit"))}</span><select class="text" id="midPer" data-in="ms:i:per" data-order="fixed" data-why="most_used">${MARKET.compare.units.map((u) => `<option value="${u}"${u === f.per ? " selected" : ""}>${esc(this.unitWord(u, o))}</option>`).join("")}</select></label></div>
      ${box("midStock", "stock", "mkd_i_stock", f.stock, "10", ' inputmode="numeric" dir="ltr"')}
      <label class="ms-field" for="midWords"><span>${esc(t("mkd_i_words"))}</span><textarea class="text" id="midWords" rows="4" dir="auto" maxlength="${MID.longest_text}" data-draft data-in="ms:i:text" placeholder="${esc(t("mk_tell_hint"))}">${esc(f.text)}</textarea></label>
      ${ways.length > 1 ? `<fieldset class="ms-choose" data-order="fixed" data-why="most_used"><legend>${esc(t("mk_way"))}</legend>${ways.map((w) => `<label><input type="checkbox" data-act="toggle:ms:i:way:${w}"${(f.ways ?? ways).includes(w) ? " checked" : ""}><span>${esc(t(MID_WAY[w]!))}</span></label>`).join("")}</fieldset>${bad.includes("ways") ? noticeHtml(t, { level: "error", text: this.why("ways", o), how: t("mkd_choose") }) : ""}` : ""}
      <div class="ms-acts">${btn("save", "mkd_o_save", true, ` data-send${off}`)}${f.listing ? btn("page", "mkp_page") : ""}${btn("close", "nv_back")}</div></section>`;
  }
  /** The item's own page: opened from the item, or again after the cloud answered. */
  page(id: string, told: string | null = null): void { const x = this.d.items.find((y) => y.id === id); if (!x) return; x.page ??= mpdEmpty(); const was = this.P; if (told && was && this.open === "page") { was.told = told; return; } this.P = new PageDesk(x, x.page); this.P.told = told; this.P.onPics = (p) => this.pics(id, p); this.open = "page"; }
  picture(f: File): void { this.P?.file(f, this.draw); }
  private many(o: MidLook, off: string, btn: (a: string, w: string, m?: boolean, x?: string) => string, back: string): string {
    const { t, esc } = o, c = this.wanted(o), typed = ["percent", "amount", "stock"].includes(this.change), why = this.seen ? mitChangeProblem(c) : null, p = this.seen && !why ? this.preview(c) : null;
    const radio = (name: string, v: string, word: string, on: boolean): string => `<label><input type="radio" name="mid-${name}" data-act="toggle:ms:i:${name}:${v}"${on ? " checked" : ""}><span>${esc(t(word))}</span></label>`;
    return `<section class="card" data-form><h2>${esc(t("mkd_i_change"))}</h2><p>${esc(t("mkd_i_chosen", { n: o.num(this.on.size) }))}</p><fieldset class="ms-choose" data-order="fixed" data-why="most_used"><legend>${esc(t("change_choice"))}</legend>${MID.changes.map((x) => radio("what", x, MID_DO[x]!, x === this.change)).join("")}</fieldset>
      ${this.change === "percent" || this.change === "amount" ? `<fieldset class="ms-choose" data-order="fixed" data-why="most_used"><legend>${esc(t("mk_price"))}</legend>${radio("dir", "up", "mkd_i_up", this.way === "up")}${radio("dir", "down", "mkd_i_down", this.way === "down")}</fieldset>` : ""}
      ${typed ? `<label class="ms-field" for="midBy"><span>${esc(t(this.change === "stock" ? "mkd_i_stock" : "mkd_i_howmuch"))}</span><input class="text" id="midBy" type="text" inputmode="decimal" autocomplete="off" dir="ltr" data-in="ms:i:by" placeholder="${esc(o.num(10))}" value="${esc(this.by)}"></label>` : ""}${why ? noticeHtml(t, { level: "error", text: t(this.change === "stock" ? "mkd_o_e_stock" : "mkd_i_e_by", { n: o.num(MID.percent_most) }), field: "midBy", how: t("fd_type_again") }) : ""}
      ${p ? `<div role="status"><ul class="ms-lines" data-order="fixed" data-why="time_size">${p.rows.map(({ x, now }) => `<li class="kv"><span data-names="off">${esc(x.name)}</span><strong><s>${esc(this.say(Object.fromEntries(Object.keys(now).map((k) => [k, x[k as keyof MidItem]])) as Partial<MidItem>, o))}</s> ${esc(this.say(now, o))}</strong></li>`).join("")}</ul>${p.same ? `<p class="sub">${esc(t("mkd_i_same", { n: o.num(p.same) }))}</p>` : ""}</div>` : ""}
      <div class="ms-acts">${p?.rows.length ? btn("do", "mkd_i_do", true, ` data-send${off}`) : btn("show", "mkd_i_show", true)}${back}</div></section>`;
  }
  /** An item of the shop's own stock with this barcode, offered before anything is typed twice. */
  private fromStock(): { name: string; price: number } | null { const c = mkProductCode(this.f.code); return c && !this.f.listing && !this.f.name.trim() ? this.d.stock.find((x) => mkProductCode(x.code) === c) ?? null : null; }
  /** True when the page must be drawn again. */
  input(k: string, v: string): boolean {
    if (k.startsWith("p:")) return this.P?.input(k.slice(2), v) ?? false;
    this.told = null; const g = /^mid:(\d+):(\w+)$/.exec(k); if (k === "mid:paste" || g) { this.grid.input(k, v); return false; }
    if (k === "find") { this.query = v; return false; } if (k === "only") { this.only = v; return true; } if (k === "by") { this.by = v; this.seen = false; return false; }
    if (k === "category") { this.f.category = v; this.f.ways = null; return true; } if (k === "per") { this.f.per = v; return false; }
    if (k === "code") { this.f.code = v; return this.fromStock() !== null; }
    if (k === "name" || k === "text" || k === "price" || k === "stock" || k === "amount") this.f[k] = v; return false;
  }
  /** The rows of a chosen file; the line of column names, when there is one, is left out. */
  file(text: string, name: string, o: MidLook): void { const first = text.split(/\r?\n/, 1)[0] ?? "", price = first.split(/[,;\t]/)[2]?.trim() ?? "", body = o.parse(price) === null ? text.slice(first.length) : text; this.fresh(o); this.grid.paste(!first.includes(",") && first.includes(";") ? body.replace(/;/g, "\t") : body); this.bad = this.check(o); this.from = name; this.open = "many"; }
  private check(o: MidLook): (string | null)[] { const full = this.grid.filled(), p = mitRows(full.map((r) => this.rowItem(r, o))); return this.grid.rows.map((r) => { const i = full.indexOf(r), w = i < 0 ? undefined : p[i]![0]; return w ? MID_WHY[w]! : null; }); }
  act(rest: string, o: MidLook): MidAsk | null {
    if (rest.startsWith("p:")) return this.P?.act(rest.slice(2), o, this.draw) ?? null;
    const [what = "", id = ""] = rest.split(":"); if (what !== "undo") this.told = null;
    if (what === "mid") { this.grid.act(rest); return null; }
    switch (what) {
      case "close": this.open = ""; this.tried = this.seen = false; return null;
      case "look": return null;
      case "page": this.page(this.f.listing); return null;
      case "open": { const x = this.d.items.find((y) => y.id === id); this.open = "one"; this.tried = false; this.f = x ? { listing: x.id, name: x.name, text: x.text, category: x.category, price: this.plain(x.price, o.decimals), stock: x.on_hand_milli === null ? "" : this.plain(x.on_hand_milli, 3), amount: x.unit ? this.plain(x.unit.qty_milli, 3) : "", per: x.unit?.per ?? "piece", ways: x.ways, code: x.code ?? "" } : midForm(); return null; }
      case "many": this.fresh(o); this.from = ""; this.open = "many"; return null;
      case "pick": if (!this.on.delete(id)) this.on.add(id); return null;
      case "all": { const s = this.shown(), every = s.every((x) => this.on.has(x.id)); for (const x of s) if (every) this.on.delete(x.id); else this.on.add(x.id); return null; }
      case "change": this.open = "change"; this.seen = false; this.by = ""; return null;
      case "what": this.change = id; this.by = ""; this.seen = false; return null;
      case "dir": this.way = id === "down" ? "down" : "up"; this.seen = false; return null;
      case "way": { const all = this.ways(this.f.category), now = this.f.ways ?? all; this.f.ways = now.includes(id) ? now.filter((w) => w !== id) : all.filter((w) => w === id || now.includes(w)); return null; }
      case "fill": { const x = this.fromStock(); if (x) { this.f.name = x.name; this.f.price = this.plain(x.price, o.decimals); } return null; }
      case "show": this.seen = true; return null;
      case "do": { const c = this.wanted(o); return !o.online || !this.seen || mitChangeProblem(c) || !this.preview(c).rows.length ? null : { what: "items_change", ids: [...this.on], change: c }; }
      case "undo": return o.online ? { what: "items_undo" } : null;
      case "save": { this.tried = true; const x = this.item(this.f, o); return !o.online || this.wrong(x).length ? null : { what: "items", rows: [x], one: true }; }
      case "rows": { this.bad = this.check(o); const good = this.grid.rows.filter((r, i) => !this.bad[i] && this.grid.filled().includes(r)).map((r) => this.rowItem(r, o)); return o.online && good.length ? { what: "items", rows: good, one: false } : null; }
      default: return null;
    }
  }
  /** The cloud's answer to added or changed items: `not` holds the row and why, for those it did not take. */
  kept(o: MidLook, one: boolean, not: readonly number[] = []): void {
    if (one) { if (not.length) { this.told = { level: "error", text: o.t("mkd_i_e_here"), how: o.t("mkd_choose") }; return; } this.open = ""; this.tried = false; this.told = { level: "success", text: o.t("mkd_o_saved") }; return; }
    const sent = this.grid.rows.filter((r, i) => !this.bad[i] && this.grid.filled().includes(r)), left = this.grid.rows.filter((r, i) => this.bad[i] || not.includes(sent.indexOf(r))), why = left.map((r) => this.bad[this.grid.rows.indexOf(r)] ?? "mkd_i_e_here");
    this.told = { level: "success", text: [o.t("mkd_i_kept", { n: o.num(sent.length - not.length) }), ...(left.length ? [o.t("mkd_i_left", { n: o.num(left.length) })] : [])].join(" ") }; if (left.length) { this.grid.rows = left; this.bad = why; } else this.open = "";
  }
  changed(o: MidLook, n: number): void { this.open = ""; this.seen = false; this.on.clear(); this.told = { level: "success", text: o.t("mkd_i_done", { n: o.num(n) }), undo: true }; }
  undone(o: MidLook, n: number): void { this.told = { level: "success", text: o.t("mkd_i_undone", { n: o.num(n) }) }; }
}
