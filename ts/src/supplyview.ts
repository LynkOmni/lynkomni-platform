/** LynkStock's supply planning, import costs, warehouse work, engineering changes and maintenance on screen (enterprise step 11;
 *  catalog/supply.v1.json; Johnny's STK-02). Drawn only here from ts/src/planlive.ts, floorlive.ts and carelive.ts. The sample has its
 *  own stock and books, so it never touches the business's records. Words live in web/office (prefix sn_). The host binds data-act
 *  (of:sn:...) and data-in (of:sn:...). */
import { SUPPLY } from "./supply.generated.js";
import { LiveLanded, LivePlanning, plAdd, plDoors } from "./planlive.js";
import type { LnCharge, LnShipment, PlLine, PlNeed, PlNote, PlRun } from "./planlive.js";
import { LiveFloor } from "./floorlive.js";
import type { FlTask, FlUnit } from "./floorlive.js";
import { LiveCare, LiveChanges } from "./carelive.js";
import type { EngChange, WorkOrder } from "./carelive.js";
import { LiveMaking } from "./makinglive.js";
import { LiveProcure } from "./p2plive.js";
import { LiveSuppliers } from "./suplive.js";
import { LiveFixed } from "./fixlive.js";
import { LiveStock } from "./stocklive.js";
import { LiveBooks } from "./acclive.js";
import type { LiveSales } from "./saleslive.js";
import { ACC_PEOPLE } from "./accview.js";
import { noticeHtml } from "./errorbox.js";
import { DataGrid } from "./datagrid.js";
import type { GridCol } from "./datagrid.js";
import { parseAmount } from "./enterprise.js";
import { qrSvg } from "./qr.js";

export interface SnCtx { t: (k: string, v?: Record<string, string | number>) => string; money: (minor: number) => string; icon: (id: string) => string; today: string; books: () => LiveBooks; stock: () => LiveStock; sales: () => LiveSales; proc: () => LiveProcure; making: () => LiveMaking; fixed: () => LiveFixed }
export const SN_PAGES = ["st_plan", "st_landed", "st_floor", "mk_changes", "st_care"] as const;
/** One set of records and the engines on it: the business's own, or the sample's. */
interface SnWorld { stock: LiveStock; books: () => LiveBooks; making: LiveMaking; plan: LivePlanning; land: LiveLanded; floor: LiveFloor; eng: LiveChanges; care: LiveCare; fixed: () => LiveFixed }
type SnRes = { ok: boolean; why?: string | null | undefined };
const snEsc = (s: unknown): string => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const snNum = (q: number): string => { const a = Math.abs(q), w = Math.trunc(a / 1000), f = a % 1000; return `${q < 0 ? "-" : ""}${w}${f ? `.${String(f).padStart(3, "0").replace(/0+$/, "")}` : ""}`; };
const SN_WORD: Record<string, string> = {
  buy: "sn_src_buy", make: "sn_src_make", exact: "sn_lot_exact", fixed: "sn_lot_fixed", multiple: "sn_lot_multiple", period: "sn_lot_period", history: "sn_from_history", typed: "gl_src_typed",
  freight: "sn_ck_freight", duty: "sn_ck_duty", insurance: "fa_insurance", handling: "sn_ck_handling", value: "sn_basis_value", quantity: "sn_basis_quantity", weight: "sn_basis_weight", agreed: "of_agreed", held: "sn_cs_held", billed: "acl_to_approve", shared: "sn_cs_shared",
  receiving: "sn_bk_receiving", pick: "sn_bk_pick", bulk: "sn_bk_bulk", dispatch: "sn_bk_dispatch", carton: "sn_uk_carton", pallet: "sn_uk_pallet", not_there: "sn_sr_not_there", damaged: "so_cond_damaged", wrong_item: "so_ret_wrong_item", planned: "sd_visit_planned", released: "so_o_released", picked: "sn_ws_picked",
  quality: "dl_r_quality", cost: "acl_col_cost", safety: "sc_cert_safety", supplier: "acl_f_supplier", customer: "of_customer", draft: "of_state_draft", in_review: "acl_to_approve", approved: "of_state_approved", in_force: "ct_st_active", rejected: "so_q_rejected",
  service: "fa_mk_service", repair: "fa_mk_repair", inspection: "fa_mk_inspection", high: "of_prio_high", normal: "of_prio_normal", low: "of_prio_low", asked: "acl_to_approve", done: "ag_log_done", closed: "bu_o_closed", open: "acl_dispute_open", sent: "wh_mv_deliver",
};

export class SnView {
  who = "u-owner"; note: { ok: boolean; text: string } | null = null; f: Record<string, string> = {}; jump: string | null = null; sampleOn = false;
  private picked = new Set<string>(); private own: SnWorld | null = null; private bound: LiveStock | null = null; private sample: SnWorld | null = null; private g: Record<string, DataGrid> = {}; private label = "";
  constructor(private c: SnCtx) {}
  takeJump(): string | null { const j = this.jump; this.jump = null; return j; }
  /** The engines on LynkStock's own stock, orders and books, or on the sample's. */
  get W(): SnWorld {
    if (this.sampleOn && this.sample) return this.sample;
    const stock = this.c.stock(); if (!stock.people.length) stock.people = ACC_PEOPLE;
    if (!this.own || this.bound !== stock) { this.bound = stock; this.own = this.world(stock, this.c.books, this.c.making(), this.c.fixed, { needs: () => plDoors({ stock, sales: this.c.sales(), making: this.c.making(), today: () => this.c.today }).needs(), proc: this.c.proc, deliver: true }); }
    return this.own;
  }
  private world(stock: LiveStock, books: () => LiveBooks, making: LiveMaking, fixed: () => LiveFixed, o: { needs: () => PlNeed[]; proc: () => LiveProcure; deliver?: boolean }): SnWorld {
    const day = (): string => this.c.today, eng = new LiveChanges(making, day), doors = (): ReturnType<typeof plDoors> => plDoors({ stock, procure: o.proc(), making, parts: eng.parts, today: day });
    return {
      stock, books, making, fixed, eng,
      plan: new LivePlanning(ACC_PEOPLE, stock, { needs: o.needs, supplies: () => doors().supplies(), parts: eng.parts, buy: (l, s, by) => doors().buy!(l, s, by), make: (l, by) => doors().make!(l, by) }, day),
      land: new LiveLanded(ACC_PEOPLE, stock, books, day),
      floor: new LiveFloor(ACC_PEOPLE, stock, day, o.deliver ? (x) => {                          // an order of LynkInv leaves through its own delivery, so its state and cost follow
        const S = this.c.sales(), so = S.orders.find((s) => s.no === x.order), line = so ? so.lines.findIndex((l) => l.holdId === x.hold) : -1;
        if (so && line >= 0) return S.deliver(x.order, x.by, [{ line, qty: x.qty, ...(x.lot ? { lot: x.lot } : {}), ...(x.serials.length ? { serials: x.serials } : {}), bin: x.bin }]) as { ok: boolean; why?: string; id?: string };
        return stock.deliver({ holdId: x.hold, qty: x.qty, ref: x.order, day: this.c.today, ...(x.lot ? { lot: x.lot } : {}), ...(x.serials.length ? { serials: x.serials } : {}), bin: x.bin });
      } : null),
      care: new LiveCare(ACC_PEOPLE, stock, { post: (x) => books().maintenance(x), asset: (code) => books().assets.some((a) => a.code === code), link: (x, by) => fixed().linkMaintenance(books().assets.find((a) => a.code === x.asset)?.id ?? "", x, by) as { ok: boolean; why?: string } }, day),
    };
  }
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  private w = (k: string): string => this.t(SN_WORD[k] ?? k);
  private m = (n: number): string => `<bdi class="of-nowrap">${snEsc(this.c.money(n))}</bdi>`;
  private code = (s: string): string => `<bdi class="of-nowrap">${snEsc(s)}</bdi>`;
  private btn(act: string, word: string, cls = "secondary"): string { return `<button class="${cls}" data-act="of:sn:${snEsc(act)}">${snEsc(this.t(word))}</button>`; }
  private field(id: string, key: string, label: string, hint: string, mode = "text", raw = false): string {
    return `<label class="of-field" for="${snEsc(id)}"><span>${snEsc(this.t(label))}</span><input id="${snEsc(id)}" data-in="of:sn:f:${snEsc(key)}" inputmode="${mode}" autocomplete="off" value="${snEsc(this.f[key] ?? "")}" placeholder="${snEsc(this.t("of_grid_eg", { x: raw ? hint : this.t(hint) }))}"></label>`;
  }
  private select(id: string, key: string, label: string, opts: readonly [string, string][]): string {
    const v = this.f[key] ?? opts[0]?.[0] ?? "";
    return `<label class="of-field" for="${snEsc(id)}"><span>${snEsc(this.t(label))}</span><select id="${snEsc(id)}" data-in="of:sn:f:${snEsc(key)}">${opts.map(([a, b]) => `<option value="${snEsc(a)}"${a === v ? " selected" : ""}>${snEsc(b)}</option>`).join("")}</select></label>`;
  }
  private opts = (list: readonly string[]): [string, string][] => list.map((k) => [k, this.w(k)]);
  private ticks(kind: string, list: readonly string[]): string { return `<ul class="rows">${list.map((x) => `<li><label class="of-check"><input type="checkbox" data-act="of:sn:tick:${kind}:${snEsc(x)}"${this.picked.has(`${kind}:${x}`) ? " checked" : ""}><span>${this.code(x)}</span></label></li>`).join("")}</ul>`; }
  private table(head: string[], rows: string[][], num: number[] = []): string {
    return `<div class="dg-wrap${head.length >= 3 ? " acl-wrap acl-wide" : ""}"><table class="of-table of-stack"><thead><tr>${head.map((h, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${snEsc(this.t(h))}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((x, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${snEsc(this.t(head[i]!))}">${x}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  private acts(list: string[]): string { return list.length ? `<div class="acl-acts">${list.join("")}</div>` : ""; }
  private form(title: string, body: string): string { return `<section class="of-form"><h2>${snEsc(this.t(title))}</h2>${body}</section>`; }
  private why = (w: string): string => `<span class="of-why">${snEsc(this.t(w))}</span>`;
  private none = (): string => `<p class="note">${snEsc(this.t("so_none"))}</p>`;
  private person = (id: string): string => { const p = ACC_PEOPLE.find((x) => x.id === id); return p ? this.t(p.name) : id; };
  private item = (sku: string): string => this.W.stock.item(sku)?.name ?? sku;
  private role = (): string => ACC_PEOPLE.find((p) => p.id === this.who)?.role ?? "";
  /** The button when this person may, else the reason they may not. */
  private can(roles: readonly string[], b: string, own = false): string { return !roles.includes(this.role()) ? this.why("so_why_role") : own ? this.why("acl_why_own") : b; }
  private said(r: SnRes, ok = "acl_ok_kept", v?: Record<string, string | number>): boolean { this.note = r.ok ? { ok: true, text: this.t(ok, v) } : { ok: false, text: this.t(r.why ?? "acl_why_state") }; return r.ok; }
  private qty = (s: string | undefined): number => { const x = (s ?? "").trim(); return x ? parseAmount(x, 3) ?? -1 : 0; };
  private cash = (s: string | undefined): number => { const x = (s ?? "").trim(); return x ? parseAmount(x, 2) ?? -1 : 0; };
  private int = (s: string | undefined): number => { const x = (s ?? "").trim(); return x ? parseAmount(x, 0) ?? -1 : 0; };
  private items(): [string, string][] { const S = this.W.stock; return S.items.filter((i) => !S.variants(i.sku).length).map((i) => [i.sku, `${i.sku} ${i.name}`]); }
  private whs = (): [string, string][] => this.W.stock.warehouses.map((w) => [w.code, `${w.code} ${w.name}`]);
  private wh = (): string => this.f["wh"] ?? this.W.stock.warehouses[0]?.code ?? "";
  private yn = (): [string, string][] => [["no", this.t("wh_no")], ["yes", this.t("wh_yes")]];
  private grid(id: string): DataGrid {
    const S = SUPPLY, item: GridCol = { key: "sku", label: "so_f_item", kind: "choice", options: this.items() }, wh: GridCol = { key: "wh", label: "wh_f_warehouse", kind: "choice", options: this.whs() }, none: [string, string] = ["", "—"];
    const n = (key: string, label: string, hint = "of_hint_qty"): GridCol => ({ key, label, kind: "amount", hint }), x = (key: string, label: string, hint: string): GridCol => ({ key, label, kind: "text", hint }), pick = (key: string, label: string, options: [string, string][]): GridCol => ({ key, label, kind: "choice", options });
    const cols: Record<string, () => GridCol[]> = {
      set: () => [item, wh, pick("source", "sn_f_source", this.opts(S.planning.sources)), n("lead", "sn_f_lead"), n("safety", "sn_f_safety"), pick("rule", "sn_f_rule", this.opts(S.planning.lot_rules)), n("size", "sn_f_size"), x("supplier", "acl_f_supplier", "of_sample_supplier_1"), n("price", "wh_col_unit_cost", "of_hint_price")],
      chg: () => [pick("kind", "wh_f_kind", this.opts(S.landed.kinds)), x("carrier", "sn_f_carrier", "sn_hint_carrier"), n("agreed", "of_agreed", "of_hint_price")],
      bin: () => [pick("bin", "wh_f_bin", this.W.stock.warehouses.flatMap((w) => w.bins.map((b) => [`${w.code}|${b.bin}`, `${w.code} · ${b.bin}`] as [string, string]))), pick("kind", "sn_f_use", this.opts(S.floor.bin_kinds)), n("seq", "sn_f_seq"), n("room", "sn_f_room"), pick("mixed", "sn_f_mixed", this.yn())],
      cmp: () => [pick("ref", "mk_f_line", [...this.items().map(([a, b]) => [`i:${a}`, b] as [string, string]), ...this.W.making.centres.map((c) => [`t:${c.code}`, `${c.code} ${c.name}`] as [string, string])]), n("qty", "mk_f_qty_hours"), n("setup", "mk_f_setup"), n("loss", "mk_f_loss", "of_hint_percent")],
      eqp: () => [x("code", "wh_f_code", "wh_hint_code"), x("name", "crl_f_name", "sn_hint_eq"), pick("asset", "acl_f_asset", [none, ...this.W.books().assets.map((a) => [a.code, `${a.code} ${a.name}`] as [string, string])]), x("place", "sc_col_place", "wh_hint_wh_name"), x("meter", "sn_f_meter", "co_unit_hours"), n("reading", "sn_f_reading")],
      pln: () => [pick("eq", "sn_f_equipment", this.W.care.equipment.map((e) => [e.code, `${e.code} ${e.name}`])), x("name", "of_col_what", "sn_hint_plan"), pick("kind", "wh_f_kind", this.opts(S.care.kinds)), n("days", "sn_f_days"), n("units", "sn_f_units"), { key: "last", label: "sn_f_last", kind: "date", hint: "of_hint_date" }],
    };
    const c = cols[id]!(), old = this.g[id], g = new DataGrid(`sn${id}`, c, 0); g.rows = old?.rows.length ? old.rows : [Object.fromEntries(c.map((y) => [y.key, ""]))]; this.g[id] = g; return g;
  }
  private gridHtml = (id: string): string => this.grid(id).html(this.c.t, snEsc, "of:sn:grid");
  private first = (id: string, key: string): string => this.grid(id).cols.find((c) => c.key === key)?.options?.[0]?.[0] ?? "";

  draw(page: string): string {
    const n = this.note ? (this.note.ok ? noticeHtml(this.t, { level: "success", text: this.note.text }) : noticeHtml(this.t, { level: "error", text: this.note.text, how: this.t("acl_fix_and_save") })) : "";
    const top = `<h1>${snEsc(this.t(`of_page_${page}`))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${snEsc(this.t("wh_sample_on"))}</span></p>${this.acts([this.btn("own", "sn_own")])}` : ""}
      <label class="of-field acl-who" for="snWho"><span>${snEsc(this.t("acl_working_as"))}</span><select id="snWho" data-in="of:sn:who">${ACC_PEOPLE.map((p) => `<option value="${p.id}"${p.id === this.who ? " selected" : ""}>${snEsc(p.role === "owner" ? this.t(p.name) : `${this.t(p.name)} · ${this.t(`of_role_${p.role}`)}`)}</option>`).join("")}</select></label>${n}`;
    this.W.eng.tick(); const S = this.W.stock, boms = page === "mk_changes" && !this.W.making.boms.some((b) => b.state === "released");
    if (!S.items.length || !S.warehouses.length || boms) return `${top}<div class="of-empty"><p>${snEsc(this.t(boms && S.items.length ? "mk_first" : "wh_first"))}</p><div class="acl-acts">${this.btn("sample", "bu_load_sample", "primary")}${boms && S.items.length ? this.btn("go:mk_boms", "mk_new_bom") : this.btn("go:st_items", "wh_add_items")}</div></div>`;
    const body = page === "st_plan" ? this.planPage() : page === "st_landed" ? this.landedPage() : page === "st_floor" ? this.floorPage() : page === "mk_changes" ? this.changesPage() : this.carePage();
    return `${top}<p class="note">${snEsc(this.t(`sn_rule_${page.slice(3)}`))}</p>${body}${this.sampleOn ? "" : this.acts([this.btn("sample", "bu_load_sample", "link")])}`;
  }

  // ---- the supply plan (PLN-001) --------------------------------------------------------------------------------------------------------
  private peg = (r: string, run: PlRun): string => { const up = run.lines.find((x) => x.id === r); return up ? this.item(up.sku) : r.startsWith("F:") ? `${this.t("co_ver_forecast")} ${r.slice(2)}` : r; };
  private noteText(x: PlNote, run: PlRun): string {
    const item = this.item(x.sku), l = run.lines.find((y) => y.id === x.ref);
    return this.t(`sn_msg_${x.kind}`, { item, ref: x.ref, day: l?.need ?? x.day, to: x.to });
  }
  private planPage(): string {
    const P = this.W.plan, run = P.latest(), days = SUPPLY.planning.horizon_days;
    const line = (l: PlLine): string[] => [`${snEsc(this.item(l.sku))} · ${snEsc(this.w(l.source))}`, snNum(l.qty), this.code(l.need), `${this.code(l.start)}${l.late ? ` <strong>${snEsc(this.t("of_case_late"))}</strong>` : ""}`, snEsc(l.pegs.map((r) => this.peg(r, run!)).join(", ")), l.order ? this.code(l.order) : `<span class="sn-do">${this.can(SUPPLY.planning.release, this.btn(`release:${l.id}`, "acl_release"))}</span>`];
    const plan = run ? `<p class="note">${snEsc(this.t("sn_plan_day", { day: run.day, days }))}</p>${run.notes.length ? `<h3>${snEsc(this.t("sn_messages"))}</h3><ul class="rows">${run.notes.map((x) => `<li><span>${snEsc(this.noteText(x, run))}</span></li>`).join("")}</ul>` : ""}${run.lines.length ? this.table(["so_f_item", "of_quantity", "mk_col_needed", "sn_col_start", "sn_col_for", "of_col_action"], run.lines.map(line), [1]) : `<p>${snEsc(this.t("sn_nothing"))}</p>`}` : "";
    const sets = P.settings.length ? this.table(["so_f_item", "wh_f_warehouse", "sn_f_lead", "sn_f_safety", "sn_f_rule"], P.settings.map((s) => [`${snEsc(this.item(s.sku))} · ${snEsc(this.w(s.source))}`, this.code(s.wh), String(s.lead), snNum(s.safety), `${snEsc(this.w(s.rule))}${s.rule === "period" ? ` ${s.days}` : s.size ? ` ${snNum(s.size)}` : ""}`]), [2, 3]) : "";
    const fcs = P.forecasts.length ? this.table(["so_f_item", "gl_col_month", "of_quantity", "fa_col_source", "acl_f_reason"], P.forecasts.map((f) => [snEsc(this.item(f.sku)), this.code(f.month), snNum(f.qty), snEsc(this.w(f.from)), snEsc(f.reason || "—")]), [2]) : "";
    return `<section class="of-form"><h2>${snEsc(this.t("of_page_st_plan"))}</h2>${plan}${this.acts([this.can(SUPPLY.planning.plan, this.btn("run", "sn_run", "primary"))])}</section>
      ${this.form("sn_forecast", `<p class="note">${snEsc(this.t("sn_fc_note", { n: SUPPLY.planning.forecast_months }))}</p>${fcs}<div class="acl-form">${this.select("snFi", "fi", "so_f_item", this.items())}${this.field("snFm", "fm", "gl_col_month", plAdd(this.c.today, 40).slice(0, 7), "numeric", true)}${this.field("snFq", "fq", "of_quantity", "of_hint_qty", "decimal")}${this.field("snFr", "fr", "acl_f_reason", "sn_hint_fc")}</div>${this.acts([this.btn("forecast", "crl_check_add")])}`)}
      ${this.form("sn_settings", `${sets}${this.gridHtml("set")}${this.acts([this.btn("settings", "crl_check_add")])}`)}`;
  }

  // ---- import costs (PLN-002) --------------------------------------------------------------------------------------------------------------
  private landedPage(): string {
    const L = this.W.land, S = this.W.stock, refs = [...new Set(S.moves.filter((m) => m.kind === "receive").map((m) => m.ref))].slice(-12), basis = this.f["basis"] ?? "value";
    const skus = [...new Set(S.moves.filter((m) => m.kind === "receive" && this.picked.has(`rc:${m.ref}`)).map((m) => m.sku))];
    return `${L.shipments.slice().reverse().map((s) => this.shipHtml(s)).join("") || this.none()}
      ${this.form("sn_new_ship", refs.length ? `<div class="acl-form">${this.field("snSn", "sname", "crl_f_name", "sn_hint_ship")}${this.select("snSb", "basis", "sn_f_basis", this.opts(SUPPLY.landed.bases))}</div><h3>${snEsc(this.t("acl_e_received"))}</h3>${this.ticks("rc", refs)}${basis === "weight" && skus.length ? `<h3>${snEsc(this.t("sn_f_grams_each"))}</h3><div class="acl-form">${skus.map((k) => `<label class="of-field" for="snG${snEsc(k)}"><span>${snEsc(this.item(k))}</span><input id="snG${snEsc(k)}" data-in="of:sn:f:g:${snEsc(k)}" inputmode="numeric" autocomplete="off" value="${snEsc(this.f[`g:${k}`] ?? "")}" placeholder="${snEsc(this.t("of_grid_eg", { x: 250 }))}"></label>`).join("")}</div>` : ""}<h3>${snEsc(this.t("of_agreed"))}</h3>${this.gridHtml("chg")}${this.acts([this.can(SUPPLY.landed.prepare, this.btn("ship", "crl_check_add", "primary"))])}` : this.why("sn_why_receipts"))}`;
  }
  private shipHtml(s: LnShipment): string {
    const B = this.W.books(), rows = s.charges.map((c, i) => { const k = `${s.no}:${i}`, bill = B.bills.find((b) => b.id === c.bill), ok = !!bill?.approvedBy, not = bill ? B.mayApproveBill(bill, this.who) : null, st = c.state === "billed" && ok ? this.t("of_state_approved") : this.w(c.state); return [snEsc(this.w(c.kind)), snEsc(c.carrier), this.m(c.agreed), c.billed ? this.m(c.billed) : "—", snEsc(st), c.state === "billed" ? (ok ? this.can(SUPPLY.landed.prepare, this.btn(`share:${k}`, "sn_share", "primary")) : not ? this.why(not) : this.btn(`okbill:${k}`, "of_do_approve")) : "—"]; });
    const todo = s.charges.map((c, i) => this.chargeForm(s, c, i)).join(""), done = s.charges.filter((c) => c.state === "shared"), kept = done.reduce((n, c) => n + c.kept, 0), gone = done.reduce((n, c) => n + c.gone, 0);
    const lines = done.length ? `${this.table(["so_f_item", "of_quantity", "sn_col_bought", "of_page_st_landed", "of_total"], s.lines.map((l, k) => { const add = done.reduce((n, c) => n + c.shares[k]!, 0); return [snEsc(this.item(l.sku)), snNum(l.qty), this.m(l.value), this.m(add), this.m(l.value + add)]; }), [1, 2, 3, 4])}<p class="note">${snEsc(this.t("sn_kept", { kept: this.c.money(kept), gone: this.c.money(gone) }))}</p>` : "";
    return `<section class="of-form"><h2>${this.code(s.no)} · ${snEsc(s.name)}</h2><p class="note">${snEsc(this.w(s.basis))} · ${[...new Set(s.lines.map((l) => l.receipt))].map(this.code).join(", ")}</p>${this.table(["wh_f_kind", "sn_f_carrier", "of_agreed", "acl_col_billed", "of_col_state", "of_col_action"], rows, [2, 3])}${todo}${lines}</section>`;
  }
  private chargeForm(s: LnShipment, c: LnCharge, i: number): string {
    const k = `${s.no}:${i}`, id = `${s.no}${i}`, name = `${this.w(c.kind)} · ${c.carrier}`;
    if (c.state === "agreed") return `<h3>${snEsc(name)}</h3><div class="acl-form">${this.field(`snBn${id}`, `bn:${k}`, "bi_f_number", "2041", "text", true)}${this.field(`snBa${id}`, `ba:${k}`, "of_col_amount", "of_hint_price", "decimal")}</div>${this.acts([this.can(SUPPLY.landed.prepare, this.btn(`bill:${k}`, "sn_enter_bill"))])}`;
    if (c.state !== "held") return "";
    return `<h3>${snEsc(name)}</h3><p>${snEsc(this.t("sn_over", { over: this.c.money(c.over), agreed: this.c.money(c.agreed) }))}</p><div class="acl-form">${this.field(`snBr${id}`, `br:${k}`, "acl_f_reason", "of_hint_reason")}</div>${this.acts([this.can(SUPPLY.landed.accept, this.btn(`accept:${k}`, "of_do_approve", "primary"), c.by === this.who), this.can(SUPPLY.landed.prepare, this.btn(`back:${k}`, "acl_w_send_back"))])}`;
  }

  // ---- warehouse work (WH-003) ----------------------------------------------------------------------------------------------------------
  private floorPage(): string {
    const F = this.W.floor, S = this.W.stock, wh = this.wh(), whs = this.whs(), tasks = F.tasks.filter((t) => t.wh === wh && t.state === "open"), puts = tasks.filter((t) => t.kind === "put"), picks = tasks.filter((t) => t.kind === "pick");
    const bins = F.bins.filter((b) => b.wh === wh).sort((a, b) => a.seq - b.seq), held = [...new Set(S.holds.filter((h) => h.wh === wh && h.held > 0).map((h) => h.ref))].filter((r) => !F.waves.some((w) => w.state !== "picked" && w.orders.includes(r)) && !F.units.some((u) => u.order === r && u.state !== "sent"));
    const waves = F.waves.filter((w) => w.wh === wh).slice().reverse(), units = F.units.filter((u) => u.wh === wh).slice().reverse(), ready = [...new Set(units.filter((u) => u.state !== "sent").map((u) => u.order))];
    const setup = this.form("sn_bins", `${bins.length ? this.table(["wh_f_bin", "sn_f_use", "sn_f_seq", "sn_f_room"], bins.map((b) => [this.code(b.bin), snEsc(this.w(b.kind)), String(b.seq), b.room ? snNum(b.room) : "—"]), [2, 3]) : ""}${S.warehouses.some((w) => w.bins.length) ? `${this.gridHtml("bin")}${this.acts([this.btn("bins", "crl_check_add")])}` : this.acts([this.btn("go:st_warehouses", "of_page_st_warehouses")])}`);
    if (!bins.length) return `${whs.length > 1 ? `<div class="acl-form">${this.select("snFw", "wh", "wh_f_warehouse", whs)}</div>` : ""}${setup}`;
    return `${whs.length > 1 ? `<div class="acl-form">${this.select("snFw", "wh", "wh_f_warehouse", whs)}</div>` : ""}
      ${this.form("sn_putaway", `${puts[0] ? this.taskHtml(puts[0], puts.length) : ""}${this.acts([this.btn("putaway", "sn_plan_putaway")])}`)}
      ${this.form("sn_bk_pick", `${picks[0] ? this.taskHtml(picks[0], picks.length) : ""}${waves.map((w) => `<h3>${this.code(w.no)} ${snEsc(w.name)} · ${snEsc(this.w(w.state))}</h3><p class="note">${w.orders.map(this.code).join(", ")}</p>${w.short.map((x) => `<p>${snEsc(this.t("sn_short", { n: snNum(x.qty), item: this.item(x.sku), order: x.order }))}</p>`).join("")}${w.state === "planned" ? this.acts([this.can(SUPPLY.floor.plan, this.btn(`wave:${w.no}`, "acl_release", "primary"))]) : ""}`).join("")}
        ${held.length ? `<h3>${snEsc(this.t("sn_new_wave"))}</h3>${this.ticks("so", held)}<div class="acl-form">${this.field("snWn", "wname", "crl_f_name", "sn_hint_wave")}</div>${this.acts([this.can(SUPPLY.floor.plan, this.btn("newwave", "sn_new_wave"))])}` : waves.length ? "" : this.none()}`)}
      ${units.length ? this.form("sn_units", `${units.map((u) => this.unitHtml(u)).join("")}${this.acts(ready.map((o) => `<button class="secondary" data-act="of:sn:send:${snEsc(o)}">${snEsc(`${this.t("sn_bk_dispatch")}: ${o}`)}</button>`))}`) : ""}${setup}`;
  }
  private taskHtml(t: FlTask, n: number): string {
    const lot = [t.lot, t.serial].filter(Boolean).map((x) => ` · ${this.code(x)}`).join(""), open = this.W.floor.units.filter((u) => u.state === "open" && u.order === t.order);
    const units: [string, string][] = [...open.map((u) => [u.no, `${u.no} ${this.w(u.kind)}`] as [string, string]), ...SUPPLY.floor.unit_kinds.map((k) => [`new:${k}`, this.t("sn_new_unit", { kind: this.w(k) })] as [string, string])];
    const pick = t.kind === "pick" ? `${this.field("snPq", "pq", "of_quantity", snNum(t.qty), "decimal", true)}${this.select("snPu", "pu", "sn_f_unit", units)}${(this.f["pq"] ?? "").trim() && this.qty(this.f["pq"]) !== t.qty ? this.select("snPw", "pw", "acl_f_reason", this.opts(SUPPLY.floor.short_reasons)) : ""}` : "";
    return `<h3>${snEsc(this.t("sn_next", { n }))}</h3><p><strong>${snNum(t.qty)} × ${snEsc(this.item(t.sku))}</strong>${lot}${t.order ? ` · ${this.code(t.order)}` : ""}</p><p>${snEsc(this.t("sn_from_to", { from: t.from, to: t.to }))}</p>
      <div class="acl-form">${this.field(`snTb${t.kind}`, `tb:${t.kind}`, "sn_f_scan_bin", t.kind === "put" ? t.to : t.from, "text", true)}${this.field(`snTi${t.kind}`, `ti:${t.kind}`, "sn_f_scan_item", t.serial || t.sku, "text", true)}${pick}</div>${this.acts([this.btn(`task:${t.id}`, "of_done", "primary")])}`;
  }
  private unitHtml(u: FlUnit): string {
    const l = this.W.floor.label(u.no), show = l && this.label === u.no;
    return `<h3>${this.code(u.no)} · ${snEsc(this.w(u.kind))} · ${this.code(u.order)} · ${snEsc(this.w(u.state))}</h3>${u.lines.length ? this.table(["so_f_item", "wh_f_lot", "of_quantity"], u.lines.map((x) => [snEsc(this.item(x.sku)), this.code(x.lot || x.serial || "—"), snNum(x.qty)]), [2]) : ""}
      ${show ? `<div class="sn-label">${qrSvg(u.no, u.no, snEsc)}<div><strong>${this.code(u.no)}</strong><p>${this.code(l.order)}</p><p>${snEsc(`${l.n} / ${l.of}`)}</p><p>${snEsc(`${this.t("sn_f_grams")}: ${l.grams}`)}</p></div></div>` : ""}
      ${u.state === "open" ? `<div class="acl-form">${this.field(`snUg${u.no}`, `ug:${u.no}`, "sn_f_grams", "26000", "numeric", true)}</div>${this.acts([this.btn(`shut:${u.no}`, "gr_close")])}` : this.acts([this.btn(`label:${u.no}`, "sn_label", "link")])}`;
  }

  // ---- engineering changes (MFG-003) -----------------------------------------------------------------------------------------------------
  private made = (): [string, string][] => [...new Set(this.W.making.boms.filter((b) => b.state === "released").map((b) => b.product))].map((p) => [p, `${p} ${this.item(p)}`]);
  private fillChange(product: string): void { const b = this.W.making.bomOf(product); if (!b) return; const s = (n: number): string => (n ? snNum(n) : ""); this.grid("cmp").rows = [...b.comps.map((c) => ({ ref: `i:${c.sku}`, qty: snNum(c.qty), setup: "", loss: c.lossBp ? String(c.lossBp / 100) : "" })), ...b.steps.map((x) => ({ ref: `t:${x.centre}`, qty: snNum(x.run), setup: s(x.setup), loss: "" }))]; }
  private changesPage(): string {
    const E = this.W.eng, made = this.made(); if (!this.g["cmp"]?.rows.some((r) => (r["qty"] ?? "").trim())) this.fillChange(this.f["cp"] ?? made[0]![0]);
    return `${E.changes.slice().reverse().map((c) => this.changeHtml(c)).join("") || this.none()}
      ${this.form("sn_new_change", `<div class="acl-form">${this.select("snCp", "cp", "gl_dim_product", made)}${this.select("snCr", "cr", "acl_f_reason", this.opts(SUPPLY.changes.reasons))}${this.field("snCn", "cn", "acl_f_note", "sn_hint_change")}${this.field("snCd", "cd", "cs_f_start", "of_hint_date", "numeric")}</div>${this.gridHtml("cmp")}${this.acts([this.btn("change", "crl_check_add", "primary")])}`)}`;
  }
  private changeHtml(c: EngChange): string {
    const M = this.W.making, a = M.bom(c.from)!, b = M.bom(c.bom)!, i = c.impact ?? this.W.eng.look(c), keys = [...new Set([...a.comps, ...b.comps].map((x) => x.sku))], q = (l: typeof a.comps, k: string): string => { const x = l.find((y) => y.sku === k); return x ? snNum(x.qty) : "—"; };
    const acts = c.state === "draft" ? [this.btn(`submit:${c.no}`, "of_send_for_approval", "primary")] : c.state === "in_review" ? (c.by === this.who ? [this.why("acl_why_own")] : [this.can(SUPPLY.changes.approve, `${this.btn(`yes:${c.no}`, "of_do_approve", "primary")}${this.btn(`no:${c.no}`, "cm_reject")}`)]) : [];
    return `<section class="of-form"><h2>${this.code(c.no)} · ${snEsc(this.item(c.product))} · ${snEsc(this.w(c.state))}</h2><p>${snEsc(this.w(c.reason))}: ${snEsc(c.note)}</p><p class="note">${snEsc(this.t("cs_f_start"))} ${this.code(c.day)} · ${snEsc(this.t("bu_col_asked_by"))} ${snEsc(this.person(c.by))}${c.why ? ` · ${snEsc(c.why)}` : ""}</p>
      ${this.table(["so_f_item", "cs_col_before", "cs_col_after"], [...keys.map((k) => [snEsc(this.item(k)), q(a.comps, k), q(b.comps, k)]), [`<strong>${snEsc(this.t("wh_col_unit_cost"))}</strong>`, i.before === null ? "—" : this.m(i.before), i.after === null ? "—" : this.m(i.after)]], [1, 2])}
      ${i.orders.length ? `<p>${snEsc(this.t("sn_impact_orders", { list: i.orders.join(", ") }))}</p>` : ""}${i.dropped.filter((d) => d.qty).map((d) => `<p>${snEsc(this.t("sn_impact_stock", { n: snNum(d.qty), item: this.item(d.sku), value: this.c.money(d.value) }))}</p>`).join("")}
      ${c.state === "in_review" && c.by !== this.who ? `<div class="acl-form">${this.field(`snEw${c.no}`, `ew:${c.no}`, "acl_f_reason", "sn_hint_change")}</div>` : ""}${this.acts(acts)}</section>`;
  }

  // ---- maintenance (EAM-001) -----------------------------------------------------------------------------------------------------------------
  private carePage(): string {
    const C = this.W.care, due = C.due(), eqs: [string, string][] = C.equipment.map((e) => [e.code, `${e.code} ${e.name}`]), from = plAdd(this.c.today, -364);
    const machines = C.equipment.map((e) => { const r = C.record(e.code, from, this.c.today); return [`${this.code(e.code)} ${snEsc(e.name)} · ${snEsc(this.t(e.downSince ? "ag_state_stopped" : "sn_running"))}${e.meter ? ` · ${e.reading} ${snEsc(e.meter)}` : ""}`, String(r.stops), snNum(Math.round((r.down * 1000) / 60)), this.m(r.cost), r.between === null ? "—" : String(r.between)]; });
    const orders = [...C.orders].reverse().sort((a, b) => Number(["closed", "rejected"].includes(a.state)) - Number(["closed", "rejected"].includes(b.state)));
    return `${due.length ? this.form("sn_due", `<ul class="rows">${due.map((d) => `<li><span>${snEsc(d.plan.name)} · ${this.code(d.plan.equipment)}</span><span>${snEsc(d.by === "meter" ? this.t("sn_due_meter", { n: d.over }) : this.t("of_due_on", { date: d.day }))}</span></li>`).join("")}</ul>${this.acts([this.btn("askdue", "sn_new_work", "primary")])}`) : ""}
      ${orders.map((o) => this.workHtml(o)).join("")}
      ${eqs.length ? this.form("sn_new_work", `<div class="acl-form">${this.select("snWe", "we", "sn_f_equipment", eqs)}${this.field("snWw", "ww", "of_col_what", "sn_hint_work")}${this.select("snWk", "wk", "wh_f_kind", this.opts(SUPPLY.care.kinds))}${this.select("snWp", "wp", "of_col_priority", this.opts(SUPPLY.care.priorities.slice().sort((a) => (a === "normal" ? -1 : 0))))}</div>${this.acts([this.btn("ask", "of_send_for_approval")])}`) : ""}
      ${eqs.length ? this.form("sn_machines", `${this.table(["sn_f_equipment", "sn_col_stops", "sn_col_down", "acl_col_cost", "sn_col_between"], machines, [1, 2, 3, 4])}<div class="acl-form">${this.select("snRe", "re", "sn_f_equipment", eqs)}${this.field("snRv", "rv", "sn_f_reading", "1200", "numeric", true)}${this.field("snRt", "rt", "sn_f_when", `${this.c.today} 08:15`, "text", true)}</div>${this.acts([this.btn("read", "iv_add_reading"), this.btn("stop", "sn_it_stopped"), this.btn("runs", "sn_it_runs")])}`) : ""}
      ${this.form("sn_add_eq", `${this.gridHtml("eqp")}${this.acts([this.can(SUPPLY.care.approve, this.btn("equip", "crl_check_add"))])}`)}
      ${eqs.length ? this.form("sn_plans", `${C.plans.length ? this.table(["sn_f_equipment", "of_col_what", "sn_f_days", "sn_f_units", "sn_f_last"], C.plans.map((p) => [this.code(p.equipment), snEsc(p.name), p.days ? String(p.days) : "—", p.units ? String(p.units) : "—", this.code(p.lastDay)]), [2, 3]) : ""}${this.gridHtml("pln")}${this.acts([this.can(SUPPLY.care.approve, this.btn("plans", "crl_check_add"))])}`) : ""}`;
  }
  private workHtml(o: WorkOrder): string {
    const e = this.W.care.eq(o.equipment)!, no = o.no, mine = o.doneBy === this.who || o.labour.some((l) => l.who === this.who), rows = [...o.spares.map((s) => [snEsc(this.item(s.sku)), snNum(s.qty), this.m(s.cost)]), ...o.labour.map((l) => [snEsc(this.person(l.who)), snEsc(`${this.t("sn_f_minutes")}: ${l.minutes}`), this.m(l.amount)])];
    let form = "", acts: string[] = [];
    if (o.state === "asked") { if (o.by !== this.who) form = `<div class="acl-form">${this.field(`snOw${no}`, `ow:${no}`, "acl_f_reason", "of_hint_reason")}</div>`; acts = [o.by === this.who ? this.why("acl_why_own") : this.can(SUPPLY.care.approve, `${this.btn(`wyes:${no}`, "of_do_approve", "primary")}${this.btn(`wno:${no}`, "cm_reject")}`)]; }
    if (o.state === "approved") {
      form = `<h3>${snEsc(this.t("sn_spares"))}</h3><div class="acl-form">${this.select(`snSi${no}`, `si:${no}`, "so_f_item", this.items())}${this.field(`snSq${no}`, `sq:${no}`, "of_quantity", "of_hint_qty", "decimal")}${this.whs().length > 1 ? this.select(`snSw${no}`, `sw:${no}`, "wh_f_warehouse", this.whs()) : ""}</div>${this.acts([this.btn(`spare:${no}`, "sn_use_spare")])}
        <h3>${snEsc(this.t("sn_labour"))}</h3><div class="acl-form">${this.select(`snLw${no}`, `lw:${no}`, "co_col_owner", ACC_PEOPLE.map((p) => [p.id, this.t(p.name)]))}${this.field(`snLm${no}`, `lm:${no}`, "sn_f_minutes", "90", "numeric", true)}${this.field(`snLr${no}`, `lr:${no}`, "mk_f_rate_hour", "of_hint_price", "decimal")}</div>${this.acts([this.btn(`labour:${no}`, "acl_save")])}
        <div class="acl-form">${this.field(`snOf${no}`, `of:${no}`, "sn_f_found", "sn_hint_found")}</div>`;
      acts = [e.downSince ? this.why("sn_why_down") : this.btn(`finish:${no}`, "ag_finish", "primary")];
    }
    if (o.state === "done") acts = [mine ? this.why("acl_why_own") : this.can(SUPPLY.care.approve, this.btn(`close:${no}`, "gr_close", "primary"))];
    return `<section class="of-form"><h2>${this.code(no)} · ${snEsc(o.what)} · ${snEsc(this.w(o.state))}</h2><p class="note">${this.code(e.code)} ${snEsc(e.name)} · ${snEsc(this.w(o.kind))} · ${snEsc(this.w(o.priority))} · ${snEsc(this.t("bu_col_asked_by"))} ${snEsc(this.person(o.by))}${o.down ? ` · ${snEsc(`${this.t("sn_col_down")}: ${snNum(Math.round((o.down * 1000) / 60))}`)}` : ""}</p>${o.found ? `<p>${snEsc(o.found)}</p>` : ""}
      ${rows.length ? this.table(["of_col_what", "of_quantity", "of_col_amount"], [...rows, [`<strong>${snEsc(this.t("of_total"))}</strong>`, "", `<strong>${this.m(o.cost)}</strong>`]], [1, 2]) : ""}${form}${this.acts(acts)}</section>`;
  }

  // ---- the sample: its own stock and books -----------------------------------------------------------------------------------------------
  private loadSample(): void {
    const S = new LiveStock(), B = new LiveBooks(ACC_PEOPLE), day = this.c.today, T = this.t, K = 1000, seat = (r: string, id: string): { id: string; role: string } => ({ id, role: r }); S.people = ACC_PEOPLE;
    B.gl.entity.currency = this.c.books().gl.entity.currency;
    const making = new LiveMaking(ACC_PEOPLE, S, { post: (o) => B.production(o), writeOff: (o) => B.stockDifference(o), late: (o) => B.stockCost(o) }, () => day), sups = new LiveSuppliers(ACC_PEOPLE, B, () => day), proc = new LiveProcure(ACC_PEOPLE, B, S, sups, () => day), fixed = new LiveFixed(B, () => day);
    fixed.users = [seat("owner", "u-owner"), seat("finance", "u-jean"), seat("accountant", "u-amina")] as never;
    const asked: PlNeed[] = [{ sku: "LAMP", wh: "MAIN", day: plAdd(day, 9), qty: 60 * K, ref: "SO-1003" }, { sku: "LAMP", wh: "MAIN", day: plAdd(day, 24), qty: 80 * K, ref: "SO-1004" }];
    const w = this.world(S, () => B, making, () => fixed, { needs: () => [...asked, ...plDoors({ stock: S, making, today: () => day }).needs()], proc: () => proc }), F = w.floor;
    S.addWarehouse("MAIN", T("wh_hint_wh_name")); for (const [z, b] of [["R", "IN"], ["A", "A1"], ["A", "A2"], ["A", "A3"], ["A", "A4"], ["B", "B1"], ["B", "B2"], ["D", "OUT"]] as const) S.addBin("MAIN", z, b);
    for (const [bin, kind, seq, room] of [["IN", "receiving", 0, 0], ["A1", "pick", 10, 100], ["A2", "pick", 20, 100], ["A3", "pick", 30, 100], ["A4", "pick", 35, 100], ["B1", "bulk", 40, 500], ["B2", "bulk", 50, 500], ["OUT", "dispatch", 99, 0]] as const) F.setBin({ wh: "MAIN", bin, kind, seq, room: room * K }, "u-owner");
    for (const [sku, name, lot] of [["LAMP", "sn_s_lamp", false], ["BASE", "sn_s_base", false], ["BULB", "sn_s_bulb", false], ["LED", "sn_s_led", true], ["BELT", "sn_s_belt", false]] as const) S.addItem(sku, T(name), lot ? { tracking: "lot" } : {});
    const put = (sku: string, qty: number, unitCost: number, ref: string, bin: string, lot = ""): void => { const r = S.receive({ sku, wh: "MAIN", qty: qty * K, unitCost, ref, day, bin, ...(lot ? { lot } : {}) }); if (r.ok) B.stockIn({ date: day, ref: `${ref}/${sku}${lot}`, amount: r.cost!, way: "bank", by: "u-amina" }); };
    put("LED", 60, 250, "GRN-1", "IN", "L-24"); put("LED", 40, 260, "GRN-2", "IN", "L-25"); put("BASE", 90, 900, "GRN-1", "A3"); put("BULB", 70, 300, "GRN-0", "B1"); put("BELT", 5, 4_000, "GRN-0", "A2"); put("LAMP", 30, 2_400, "GRN-0", "A1");
    // the lamp, its open order and the change that waits for the owner
    making.setCentre({ code: "ASM", name: T("mk_hint_centre"), rate: 6_000 }, "u-jean"); for (const [sku, price] of [["BASE", 900], ["BULB", 300], ["LED", 250]] as const) making.setPrice({ sku, price, source: T("co_s_mat_source") }, "u-amina");
    const steps = [{ centre: "ASM", setup: 0, run: 100 }], b = making.addBom({ product: "LAMP", lot: K, comps: [{ sku: "BASE", qty: K, lossBp: 0 }, { sku: "BULB", qty: 2 * K, lossBp: 0 }], steps }, "u-amina"); making.releaseBom(b.id!, "u-jean"); making.releaseCost(making.rollUp("LAMP", "u-amina").id!, "u-jean");
    making.plan({ product: "LAMP", qty: 20 * K, wh: "MAIN", due: plAdd(day, 5) }, "u-amina");
    const ch = w.eng.prepare({ product: "LAMP", comps: [{ sku: "BASE", qty: K, lossBp: 0 }, { sku: "LED", qty: 2 * K, lossBp: 0 }], steps, reason: "quality", note: T("sn_hint_change"), day: plAdd(day, 14) }, "u-amina"); if (ch.ok) w.eng.submit(ch.id!, "u-amina");
    // how each item is supplied, a forecast and the first plan
    const sup = T("of_sample_supplier_1"); w.plan.set({ sku: "LAMP", wh: "MAIN", source: "make", lead: 5, safety: 10 * K }, "u-owner"); w.plan.set({ sku: "BASE", wh: "MAIN", lead: 10, safety: 20 * K, rule: "multiple", size: 50 * K, supplier: sup, price: 900 }, "u-owner"); w.plan.set({ sku: "BULB", wh: "MAIN", lead: 7, supplier: sup, price: 300 }, "u-owner"); w.plan.set({ sku: "LED", wh: "MAIN", lead: 21, rule: "period", days: 30, supplier: sup, price: 250 }, "u-owner");
    w.plan.forecast({ sku: "LAMP", wh: "MAIN", month: plAdd(day, 62).slice(0, 7), qty: 90 * K, reason: T("sn_hint_fc") }, "u-owner"); w.plan.run("u-owner");
    // an import: the duty is shared, the freight bill is above what was agreed
    const sh = w.land.open({ name: T("sn_hint_ship"), basis: "quantity", receipts: ["GRN-1", "GRN-2"], charges: [{ kind: "duty", carrier: T("sn_hint_carrier"), agreed: 9_500 }, { kind: "freight", carrier: "Fabrikam Freight", agreed: 58_000 }, { kind: "insurance", carrier: T("fa_hint_insurer"), agreed: 4_000 }] }, "u-jean");
    if (sh.ok) { const d = w.land.bill(sh.id!, 0, { number: "D-2041", amount: 9_500 }, "u-owner"); if (d.id) { B.approveBill(d.id, "u-jean"); w.land.share(sh.id!, 0, "u-jean"); } w.land.bill(sh.id!, 1, { number: "FF-7718", amount: 62_500 }, "u-jean"); }
    // two orders in one wave, the first pick done
    F.putAway("MAIN", "u-amina"); const first = F.tasks[0]; if (first) F.put(first.id, { bin: first.to, item: first.sku }, "u-amina");
    S.hold({ ref: "SO-1001", sku: "LAMP", wh: "MAIN", qty: 12 * K }); S.hold({ ref: "SO-1001", sku: "LED", wh: "MAIN", qty: 20 * K }); S.hold({ ref: "SO-1002", sku: "LAMP", wh: "MAIN", qty: 8 * K }); S.hold({ ref: "SO-1005", sku: "BASE", wh: "MAIN", qty: 6 * K });
    const wv = F.plan({ wh: "MAIN", name: T("sn_hint_wave"), orders: ["SO-1001", "SO-1002"] }, "u-owner"); if (wv.ok) { F.release(wv.id!, "u-owner"); const p = F.picks(wv.id!)[0], u = F.openUnit({ wh: "MAIN", order: p?.order ?? "", kind: "carton" }, "u-amina"); if (p && u.id) F.pick(p.id, { bin: p.from, item: p.sku, qty: p.qty, unit: u.id }, "u-amina"); }
    // a press of the asset register, due by its meter, and one stopped for a repair
    B.buyAsset({ date: `${day.slice(0, 4)}-01-01`, code: "PRESS-1", name: T("sn_hint_eq"), cost: 5_000_000, residual: 0, years: 10, method: "straight_line", rateBp: 0, way: "bank", by: "u-amina" });
    const C = w.care; C.add({ code: "PR1", name: T("sn_hint_eq"), asset: B.assets.some((a) => a.code === "PRESS-1") ? "PRESS-1" : "", place: T("wh_hint_wh_name"), meter: T("co_unit_hours"), reading: 900 }, "u-owner"); C.add({ code: "CV1", name: T("mk_hint_centre"), place: T("wh_hint_wh_name") }, "u-owner");
    C.addPlan({ equipment: "PR1", name: T("sn_hint_plan"), kind: "service", days: 90, units: 500, lastDay: plAdd(day, -52), lastRead: 600, spares: [{ sku: "BELT", qty: K }] }, "u-owner"); C.read("PR1", 1_120, "u-amina");
    const wo = C.ask({ equipment: "CV1", what: T("sn_hint_work"), kind: "repair", priority: "high" }, "u-amina"); if (wo.ok) { C.decide(wo.id!, true, "u-jean"); C.stopped("CV1", `${day}T08:00`, "u-amina"); C.spare(wo.id!, { sku: "BELT", qty: K, wh: "MAIN" }, "u-amina"); C.labour(wo.id!, { who: "u-amina", minutes: 95, rate: 3_600 }, "u-amina"); }
    this.sample = w;
  }

  // ---- acting -----------------------------------------------------------------------------------------------------------------------------------
  private clear(): void { this.f = {}; this.g = {}; this.picked.clear(); this.label = ""; }
  private rows(id: string, save: (r: Record<string, string>) => SnRes): void {
    const g = this.grid(id), keep: typeof g.rows = []; let n = 0, why = "";
    for (const r of g.filled()) { const x = save(r); if (x.ok) n++; else { keep.push(r); why ||= x.why ?? "acl_why_state"; } }
    g.rows = keep; if (!keep.length) g.reset(1); this.note = why ? { ok: false, text: this.t(why) } : n ? { ok: true, text: this.t("crl_added", { n }) } : { ok: false, text: this.t("fa_why_nothing") };
  }
  private forget(...keys: string[]): void { for (const k of keys) delete this.f[k]; }
  act(a: string): boolean {
    if (!a.startsWith("of:sn:")) return false;
    const p = a.split(":"), k = p[2] ?? "", v = p[3] ?? "", i = Number(p[4] ?? 0), who = this.who, f = this.f, W = this.W, day = this.c.today; if (k !== "grid" && k !== "tick") this.note = null;
    if (k === "sample") { if (!this.sample) this.loadSample(); this.sampleOn = true; this.clear(); }
    else if (k === "own") { this.sampleOn = false; this.clear(); }
    else if (k === "go") this.jump = v;
    else if (k === "tick") { const x = p.slice(3).join(":"); if (this.picked.has(x)) this.picked.delete(x); else this.picked.add(x); }
    else if (k === "grid") { const n = this.grid(v.slice(2)).act(p.slice(3).join(":")); if (n > 0) this.note = { ok: true, text: this.t("of_grid_added", { n }) }; }
    // planning
    else if (k === "run") { const r = W.plan.run(who); this.said(r, "sn_ok_plan", { n: r.value ?? 0 }); }
    else if (k === "release") this.said(W.plan.release(v, who), "acl_ok_released");
    else if (k === "forecast") { const q = (f["fq"] ?? "").trim(); if (this.said(W.plan.forecast({ sku: f["fi"] ?? this.items()[0]?.[0] ?? "", wh: this.wh(), month: (f["fm"] ?? "").trim(), ...(q ? { qty: this.qty(q) } : {}), reason: f["fr"] ?? "" }, who))) this.forget("fm", "fq", "fr"); }
    else if (k === "settings") this.rows("set", (r) => { const rule = (r["rule"] || "exact") as "exact"; return W.plan.set({ sku: r["sku"] || this.first("set", "sku"), wh: r["wh"] || this.first("set", "wh"), source: (r["source"] || "buy") as "buy", lead: this.int(r["lead"]), safety: this.qty(r["safety"]), rule, size: (rule as string) === "period" ? 0 : this.qty(r["size"]), days: (rule as string) === "period" ? this.int(r["size"]) : 0, supplier: r["supplier"] ?? "", price: this.cash(r["price"]) }, who); });
    // import costs
    else if (k === "ship") {
      const receipts = [...this.picked].filter((x) => x.startsWith("rc:")).map((x) => x.slice(3)), g = this.grid("chg"), grams = Object.fromEntries(Object.entries(f).filter(([x]) => x.startsWith("g:")).map(([x, y]) => [x.slice(2), this.int(y)]));
      if (this.said(W.land.open({ name: f["sname"] ?? "", basis: (f["basis"] ?? "value") as "value", receipts, grams, charges: g.filled().map((r) => ({ kind: (r["kind"] || "freight") as "freight", carrier: r["carrier"] ?? "", agreed: this.cash(r["agreed"]) })) }, who))) { g.reset(1); this.picked.clear(); this.forget("sname"); }
    }
    else if (k === "bill") { const x = `${v}:${i}`, r = W.land.bill(v, i, { number: f[`bn:${x}`] ?? "", amount: this.cash(f[`ba:${x}`]) }, who); this.said(r); if (r.ok) this.forget(`bn:${x}`, `ba:${x}`); }
    else if (k === "accept") this.said(W.land.accept(v, i, who, f[`br:${v}:${i}`] ?? ""), "of_state_approved");
    else if (k === "back") { if (this.said(W.land.sendBack(v, i, who, f[`br:${v}:${i}`] ?? ""), "acl_ws_sent_back")) this.forget(`br:${v}:${i}`); }
    else if (k === "okbill") this.said(W.books().approveBill(W.land.shipment(v)?.charges[i]?.bill ?? "", who), "of_state_approved");
    else if (k === "share") this.said(W.land.share(v, i, who), "sn_cs_shared");
    // warehouse work
    else if (k === "bins") this.rows("bin", (r) => { const [wh = "", bin = ""] = (r["bin"] || this.first("bin", "bin")).split("|"); return W.floor.setBin({ wh, bin, kind: (r["kind"] || "receiving") as "pick", seq: this.int(r["seq"]), room: this.qty(r["room"]), mixed: r["mixed"] === "yes" }, who); });
    else if (k === "putaway") { const r = W.floor.putAway(this.wh(), who); this.said(r, "sn_ok_putaway", { n: r.value ?? 0 }); if (r.ok && r.left.length) this.note = { ok: false, text: this.t("sn_left", { list: r.left.map((x) => `${snNum(x.qty)} × ${this.item(x.sku)}`).join(", ") }) }; }
    else if (k === "newwave") { const orders = [...this.picked].filter((x) => x.startsWith("so:")).map((x) => x.slice(3)); if (this.said(W.floor.plan({ wh: this.wh(), name: f["wname"] ?? "", orders }, who))) { this.picked.clear(); this.forget("wname"); } }
    else if (k === "wave") this.said(W.floor.release(v, who), "acl_ok_released");
    else if (k === "task") this.task(v);
    else if (k === "shut") { if (this.said(W.floor.closeUnit(v, this.int(f[`ug:${v}`]), who))) { this.label = v; this.forget(`ug:${v}`); } }
    else if (k === "label") this.label = this.label === v ? "" : v;
    else if (k === "send") this.said(W.floor.dispatch(v, who), "wh_mv_deliver");
    // engineering changes
    else if (k === "change") {
      const g = this.grid("cmp"), ls = g.filled().map((r) => ({ ref: r["ref"] || this.first("cmp", "ref"), qty: this.qty(r["qty"]), setup: this.qty(r["setup"]), loss: this.cash(r["loss"]) }));
      const r = W.eng.prepare({ product: f["cp"] ?? this.made()[0]?.[0] ?? "", comps: ls.filter((x) => x.ref.startsWith("i:")).map((x) => ({ sku: x.ref.slice(2), qty: x.qty, lossBp: x.loss })), steps: ls.filter((x) => x.ref.startsWith("t:")).map((x) => ({ centre: x.ref.slice(2), setup: x.setup, run: x.qty })), reason: (f["cr"] ?? SUPPLY.changes.reasons[0]!) as "quality", note: f["cn"] ?? "", day: (f["cd"] ?? "").trim() }, who);
      if (this.said(r)) { this.forget("cn", "cd"); delete this.g["cmp"]; }
    }
    else if (k === "submit") this.said(W.eng.submit(v, who), "gl_ok_sent");
    else if (k === "yes" || k === "no") this.said(W.eng.decide(v, k === "yes", who, f[`ew:${v}`] ?? ""), k === "yes" ? "of_state_approved" : "so_q_rejected");
    // maintenance
    else if (k === "askdue") { const r = W.care.askDue(who); this.said(r, "crl_added", { n: r.value ?? 0 }); }
    else if (k === "ask") { if (this.said(W.care.ask({ equipment: f["we"] ?? W.care.equipment[0]?.code ?? "", what: f["ww"] ?? "", kind: (f["wk"] ?? "service") as "service", priority: (f["wp"] ?? "normal") as "normal" }, who), "gl_ok_sent")) this.forget("ww"); }
    else if (k === "wyes" || k === "wno") this.said(W.care.decide(v, k === "wyes", who, f[`ow:${v}`] ?? ""), k === "wyes" ? "of_state_approved" : "so_q_rejected");
    else if (k === "spare") { if (this.said(W.care.spare(v, { sku: f[`si:${v}`] ?? this.items()[0]?.[0] ?? "", qty: this.qty(f[`sq:${v}`]), wh: f[`sw:${v}`] ?? W.stock.warehouses[0]?.code ?? "" }, who))) this.forget(`sq:${v}`); }
    else if (k === "labour") { if (this.said(W.care.labour(v, { who: f[`lw:${v}`] ?? ACC_PEOPLE[0]!.id, minutes: this.int(f[`lm:${v}`]), rate: this.cash(f[`lr:${v}`]) }, who))) this.forget(`lm:${v}`, `lr:${v}`); }
    else if (k === "finish") this.said(W.care.finish(v, f[`of:${v}`] ?? "", who));
    else if (k === "close") this.said(W.care.close(v, who));
    else if (k === "read") { if (this.said(W.care.read(this.machine(), this.int(f["rv"]), who), "iv_reading_added")) this.forget("rv"); }
    else if (k === "stop") { if (this.said(W.care.stopped(this.machine(), this.when(), who))) this.forget("rt"); }
    else if (k === "runs") { const e = this.machine(), o = W.care.orders.find((x) => x.equipment === e && x.state === "approved"); if (this.said(W.care.runs(e, this.when(), o?.no ?? "", who))) this.forget("rt"); }
    else if (k === "equip") this.rows("eqp", (r) => W.care.add({ code: (r["code"] ?? "").trim().toUpperCase(), name: r["name"] ?? "", asset: r["asset"] ?? "", place: r["place"] ?? "", meter: r["meter"] ?? "", reading: this.int(r["reading"]) }, who));
    else if (k === "plans") this.rows("pln", (r) => W.care.addPlan({ equipment: r["eq"] || this.first("pln", "eq"), name: r["name"] ?? "", kind: (r["kind"] || "service") as "service", days: this.int(r["days"]), units: this.int(r["units"]), lastDay: (r["last"] ?? "").trim() || day, lastRead: W.care.eq(r["eq"] || this.first("pln", "eq"))?.reading ?? 0 }, who));
    return true;
  }
  private machine = (): string => this.f["re"] ?? this.W.care.equipment[0]?.code ?? "";
  private when = (): string => (this.f["rt"] ?? "").trim().replace(/\s+/, "T");
  private task(id: string): void {
    const F = this.W.floor, f = this.f, t = F.tasks.find((x) => x.id === id), who = this.who; if (!t) return; const o = { bin: f[`tb:${t.kind}`] ?? "", item: f[`ti:${t.kind}`] ?? "" }; let r: SnRes;
    if (t.kind === "put") r = F.put(id, o, who);
    else {
      const q = (f["pq"] ?? "").trim() ? this.qty(f["pq"]) : t.qty, open = F.units.find((u) => u.state === "open" && u.order === t.order); let unit = f["pu"] ?? open?.no ?? `new:${SUPPLY.floor.unit_kinds[0]!}`;
      // the bin and item are checked before a new carton is started, so a wrong scan leaves nothing behind
      if (unit.startsWith("new:") && o.bin.trim() === t.from && [t.sku, t.serial].filter(Boolean).includes(o.item.trim()) && q > 0 && q <= t.qty) { const u = F.openUnit({ wh: t.wh, order: t.order, kind: unit.slice(4) as "carton" }, who); if (u.ok) unit = f["pu"] = u.id!; }
      r = F.pick(id, { ...o, qty: q, unit, ...(q < t.qty ? { why: (f["pw"] ?? "not_there") as "damaged" } : {}) }, who);
    }
    if (this.said(r, "of_done")) this.forget(`tb:${t.kind}`, `ti:${t.kind}`, ...(t.kind === "pick" ? ["pq", "pw", "pu"] : []));
  }
  input(key: string, value: string): boolean {
    if (!key.startsWith("of:sn:")) return false;
    const rest = key.slice(6);
    if (rest === "who") { if (ACC_PEOPLE.some((p) => p.id === value)) this.who = value; }
    else if (rest.startsWith("f:")) { this.f[rest.slice(2)] = value; if (rest === "f:cp") this.fillChange(value); }
    else if (rest.startsWith("grid:")) this.grid(rest.slice(7).split(":")[0]!).input(rest.slice(5), value);
    return true;
  }
}
