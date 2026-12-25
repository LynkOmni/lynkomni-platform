/** Outside warehouses on screen (SERVICES UPDATE 67.3, build section 7B; catalog/stock.v1.json outside): the warehouses other companies
 *  run for the business, what each says it holds beside what we have, goods asked to go out, what does not fit, and their bill.
 *  Drawn only here from ts/src/outstock.ts on LynkStock's own stock; words live in web/office (prefix ou_). What moves posts to
 *  LynkAcc's books once, by each record's own number. The partner's answers come from the cloud; this page only asks. */
import type { LiveBooks } from "./acclive.js";
import type { LiveStock } from "./stocklive.js";
import { LiveOutside } from "./outstock.js";
import type { OuBill, OuOdd } from "./outstock.js";
import { ACC_PEOPLE } from "./accview.js";
import { noticeHtml } from "./errorbox.js";
import { parseAmount } from "./enterprise.js";
import { dayNumber, fromDayNumber } from "./books.js";

export interface OutCtx { t: (k: string, v?: Record<string, string | number>) => string; money: (minor: number) => string; icon: (id: string) => string; today: string; currency: () => string; books: () => LiveBooks; stock: () => LiveStock }
export const OUT_PAGES = ["st_outside"] as const;
const ouEsc = (s: unknown): string => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const ouQty = (q: number): string => { const a = Math.abs(q), f = a % 1000; return `${q < 0 ? "-" : ""}${Math.trunc(a / 1000)}${f ? `.${String(f).padStart(3, "0").replace(/0+$/, "")}` : ""}`; };

export class OutsideView {
  who = "u-owner"; note: { ok: boolean; text: string } | null = null; open = ""; sampleOn = false; f: Record<string, string> = {}; bill: OuBill | null = null;
  private live: LiveOutside | null = null;
  constructor(private c: OutCtx) {}
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  get O(): LiveOutside { const S = this.c.stock(); if (!S.people.length) S.people = ACC_PEOPLE; if (this.live?.stock !== S) this.live = new LiveOutside(S, () => Math.floor(Date.now() / 1000)); return this.live; }
  private btn(act: string, word: string, cls = "secondary"): string { return `<button class="${cls}" data-act="of:ou:${ouEsc(act)}">${ouEsc(this.t(word))}</button>`; }
  private field(id: string, key: string, label: string, hint: string, mode = "text"): string { return `<label class="of-field" for="${id}"><span>${ouEsc(this.t(label))}</span><input id="${id}" data-in="of:ou:f:${key}" inputmode="${mode}" autocomplete="off" value="${ouEsc(this.f[key] ?? "")}" placeholder="${ouEsc(this.t("of_grid_eg", { x: this.t(hint) }))}"></label>`; }
  private table(head: string[], rows: string[][], num: number[] = []): string {
    return `<div class="dg-wrap"><table class="of-table of-stack"><thead><tr>${head.map((h, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${ouEsc(this.t(h))}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${ouEsc(this.t(head[i]!))}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  private said(r: { ok: boolean; why?: string | undefined }, word: string, v: Record<string, string | number> = {}): void { this.note = r.ok ? { ok: true, text: this.t(word, v) } : { ok: false, text: this.t(r.why ?? "acl_why_state") }; }
  private thing(sku: string, lot = ""): string { const i = this.O.stock.item(sku); return `<strong>${ouEsc(i?.name ?? sku)}</strong><br><span class="note">${ouEsc([sku, lot].filter(Boolean).join(" · "))}</span>`; }
  private day(t: number): string { return new Date(t * 1000).toISOString().slice(0, 10); }
  private oddWord(w: OuOdd["what"]): string { return this.t(w === "more_than_sent" ? "ou_odd_sent" : w === "more_than_ordered" ? "ou_odd_ordered" : "ou_odd_unknown"); }
  private state(s: string): string { return this.t(s === "live" ? "dr_st_live" : s === "refused" ? "ou_s_refused" : s === "ended" ? "ou_s_ended" : "ou_s_asked"); }

  draw(): string {
    const O = this.O, n = this.note, sites = O.sites;
    const who = `<label class="of-field acl-who" for="ouWho"><span>${ouEsc(this.t("acl_working_as"))}</span><select id="ouWho" data-in="of:ou:who">${ACC_PEOPLE.map((p) => `<option value="${p.id}"${p.id === this.who ? " selected" : ""}>${ouEsc(p.role === "owner" ? this.t(p.name) : `${this.t(p.name)} · ${this.t(`of_role_${p.role}`)}`)}</option>`).join("")}</select></label>`;
    const head = `<h1>${ouEsc(this.t("of_page_st_outside"))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${ouEsc(this.t("wh_sample_on"))}</span></p>` : ""}${who}${n ? noticeHtml(this.t, n.ok ? { level: "success", text: n.text } : { level: "error", text: n.text, how: this.t("acl_fix_and_save") }) : ""}<p class="note">${ouEsc(this.t("ou_rule"))}</p>`;
    const rows = sites.map((s) => { const r = O.newest(s.wh), g = O.gaps(s.wh); return [`<strong>${ouEsc(s.wh)}</strong>`, ouEsc(s.operator), ouEsc(this.state(s.state)), `${ouEsc(r ? this.day(r.t) : this.t("ou_no_report"))}${r && O.old(s.wh) ? `<br><span class="of-why">${ouEsc(this.t("ou_old"))}</span>` : ""}`, g ? ouEsc(String(g.length)) : "—", `<span class="acl-acts">${this.btn(`open:${s.wh}`, "wh_open_count", this.open === s.wh ? "primary" : "secondary")}</span>`]; });
    const ask = `<section class="of-form"><h2>${ouEsc(this.t("ou_ask"))}</h2><div class="acl-form">${this.field("ouCode", "code", "wh_f_code", "wh_hint_wh_code")}${this.field("ouName", "name", "crl_f_name", "wh_hint_wh_name")}${this.field("ouOp", "op", "ou_f_operator", "ou_hint_operator")}</div><div class="acl-acts">${this.btn("ask", "ou_do_ask", "primary")}</div></section>`;
    return `${head}${sites.length ? this.table(["wh_f_warehouse", "ou_f_operator", "of_col_state", "ou_col_report", "wh_col_difference", "of_col_action"], rows, [4]) : `<div class="of-empty"><p>${ouEsc(this.t("so_none"))}</p>${this.btn("sample", "bu_load_sample")}</div>`}${this.open ? this.siteHtml(this.open) : ""}${ask}`;
  }
  private siteHtml(wh: string): string {
    const O = this.O, s = O.site(wh); if (!s) return "";
    const gaps = O.gaps(wh), here = O.here(wh), odd = O.odd.map((x, i) => ({ x, i })).filter((y) => y.x.wh === wh), orders = O.orders.filter((x) => x.wh === wh), holds = O.stock.holds.filter((h) => h.wh === wh && h.held > 0);
    const same = gaps === null ? `<p class="note">${ouEsc(this.t("ou_why_no_report"))}</p>` : !gaps.length ? noticeHtml(this.t, { level: "success", text: this.t("ou_agree") })
      : `${this.table(["so_f_item", "ou_ours", "ou_theirs", "wh_col_difference"], gaps.map((g) => [this.thing(g.sku, g.lot), ouEsc(ouQty(g.ours)), ouEsc(ouQty(g.theirs)), ouEsc(ouQty(g.theirs - g.ours))]), [1, 2, 3])}<p class="note">${ouEsc(this.t("wh_count_rule"))}</p><div class="acl-acts">${this.btn(`count:${wh}`, "ou_count", "primary")}</div>`;
    const inside = here.length ? this.table(["so_f_item", "wh_col_on_hand"], here.map((h) => [this.thing(h.sku, h.lot), ouEsc(ouQty(h.qty))]), [1]) : `<p class="note">${ouEsc(this.t("so_none"))}</p>`;
    const oddly = odd.length ? `<h3>${ouEsc(this.t("ou_odd"))}</h3>${this.table(["wh_col_what", "so_f_item", "so_f_qty", "of_col_action"], odd.map(({ x, i }) => [ouEsc(this.oddWord(x.what)), this.thing(x.sku), ouEsc(ouQty(x.qty)), x.done ? ouEsc(x.done) : this.btn(`odd:${i}`, "ou_settle", "link")]), [2])}${this.f["odd"] !== undefined ? `<div class="acl-form">${this.field("ouOdd", "oddwhy", "acl_f_reason", "of_hint_reason")}</div><div class="acl-acts">${this.btn(`settle:${this.f["odd"]}`, "acl_save", "primary")}</div>` : ""}` : "";
    const out = `<h3>${ouEsc(this.t("ou_orders"))}</h3>${orders.length ? this.table(["so_col_no", "so_f_item", "ou_o_sent", "of_col_state"], orders.map((x) => [`<span class="of-nowrap">${ouEsc(x.no)}</span>`, this.thing(x.sku), ouEsc(`${ouQty(x.sent)} / ${ouQty(x.qty)}`), ouEsc(this.t(x.state === "sent" ? "ou_o_sent" : x.state === "part_sent" ? "ou_o_part" : x.state === "refused" ? "ou_o_refused" : "ou_s_asked"))])) : `<p class="note">${ouEsc(this.t("so_none"))}</p>`}
      ${s.state === "live" && holds.length ? `<div class="acl-form"><label class="of-field" for="ouHold"><span>${ouEsc(this.t("so_f_item"))}</span><select id="ouHold" data-in="of:ou:f:hold">${holds.map((h) => `<option value="${ouEsc(h.id)}"${this.f["hold"] === h.id ? " selected" : ""}>${ouEsc(`${h.ref} · ${h.sku} · ${ouQty(h.held)}`)}</option>`).join("")}</select></label>${this.field("ouQtyIn", "qty", "so_f_qty", "of_hint_qty", "decimal")}</div><div class="acl-acts">${this.btn(`send:${wh}`, "ou_send", "primary")}</div>` : ""}`;
    const b = this.bill?.wh === wh ? this.bill : null;
    const bill = s.rates ? `<h3>${ouEsc(this.t("ou_bill"))}</h3><div class="acl-form">${this.field("ouFrom", "from", "so_f_promo_from", "of_hint_date")}${this.field("ouTo", "to", "so_f_promo_to", "of_hint_date")}${this.field("ouBilled", "billed", "ou_f_billed", "of_hint_qty", "decimal")}</div><div class="acl-acts">${this.btn(`bill:${wh}`, "ou_do_bill")}</div>${b ? `<p>${ouEsc(this.t("ou_bill_should", { amount: this.c.money(b.should), in: ouQty(b.ins), out: ouQty(b.outs), kept: ouQty(b.kept) }))}</p>${noticeHtml(this.t, b.state === "agrees" ? { level: "success", text: this.t("ou_bill_ok") } : { level: "warning", text: this.t("ou_bill_ask", { amount: this.c.money(Math.abs(b.billed - b.should)) }) })}` : ""}` : "";
    const end = s.state === "live" ? `<h3>${ouEsc(this.t("ou_end"))}</h3><div class="acl-form">${this.field("ouEnd", "endwhy", "acl_f_reason", "of_hint_reason")}</div><div class="acl-acts">${this.btn(`end:${wh}`, "ou_end")}</div>` : "";
    return `<section class="of-form"><h2>${ouEsc(`${s.wh} · ${s.operator}`)}</h2>${s.state === "asked" ? `<p class="note">${ouEsc(this.t("coming_soon"))}</p>` : ""}<h3>${ouEsc(this.t("ou_compare"))}</h3>${same}<h3>${ouEsc(this.t("wh_what_where"))}</h3>${inside}${oddly}${out}${bill}${end}</section>`;
  }

  /** A labelled sample: one warehouse that answered, goods that went there and out again, a report that differs, one unit too many. */
  sample(): void {
    const O = this.O, S = O.stock, B = this.c.books(), d = this.c.today, back = (n: number): string => fromDayNumber(dayNumber(d) - n), by = "u-amina", sku = "OUT-1", other = "OUT-2";
    if (S.item(sku)) return;
    if (!S.warehouses.some((w) => w.code === "MAIN")) S.addWarehouse("MAIN", this.t("wh_hint_wh_name"));
    S.addItem(sku, this.t("bu_sample_item")); S.addItem(other, this.t("wh_sample_wipes"));
    for (const [k, qty, cost] of [[sku, 100_000, 1200], [other, 80_000, 150]] as const) { const r = S.receive({ sku: k, wh: "MAIN", qty, unitCost: cost, ref: `GRN-${k}`, day: back(20) }); if (r.ok) B.stockIn({ date: back(20), ref: `GRN-${k}`, amount: r.cost!, way: "bank", by }); }
    O.ask({ code: "PORT", name: this.t("ou_hint_operator"), operator: this.t("ou_hint_operator") }, "u-owner"); O.answered("PORT", { ok: true, ref: "AG-1", day: back(19), rates: { currency: this.c.currency(), in_each: 25, out_each: 40, keep_day: 1000 } });
    const t = O.sendIn({ from: "MAIN", to: "PORT", day: back(14), lines: [{ sku, qty: 60_000 }, { sku: other, qty: 40_000 }] }, by); if (!t.ok) return;
    B.stockTransfer({ date: back(14), ref: t.id!, amount: t.value!, dir: "out", by });
    const a = O.arrived("PORT", { ref: "IN-1", transfer: t.id!, day: back(14), lines: [{ sku, qty: 61_000 }, { sku: other, qty: 40_000 }] }); if (a.ok && a.value) B.stockTransfer({ date: back(14), ref: a.id!, amount: a.value, dir: "in", by });
    const h = S.hold({ ref: "SO-1", sku, wh: "PORT", qty: 30_000 }).id!; S.hold({ ref: "SO-2", sku: other, wh: "PORT", qty: 10_000 });
    const o = O.sendOut({ hold: h, qty: 20_000, day: back(8) }, by), x = O.sent(o.id!, { ref: "D1", qty: 20_000, day: back(8) }); if (x.ok && x.cost) B.stockCost({ date: back(8), ref: `${o.id}/D1`, amount: x.cost, by });
    O.report({ ref: "Q1", wh: "PORT", t: Math.floor(Date.now() / 1000) - 7200, lines: [{ sku, qty: 38_000 }, { sku: other, qty: 40_000 }] });
    O.ask({ code: "NORTH", name: this.t("wh_sample_wh2"), operator: this.t("wh_sample_wh2") }, "u-owner");
    this.sampleOn = true; this.open = "PORT"; this.f["from"] = back(14); this.f["to"] = d;
  }
  act(a: string): boolean {
    if (!a.startsWith("of:ou:")) return false;
    const [, , k = "", v = ""] = a.split(":"), O = this.O, day = this.c.today, who = this.who, f = this.f, q = (s: string | undefined): number => parseAmount((s ?? "").trim(), 3) ?? -1; this.note = null;
    if (k === "sample") this.sample();
    else if (k === "open") { this.open = this.open === v ? "" : v; delete f["odd"]; }
    else if (k === "ask") { const r = O.ask({ code: (f["code"] ?? "").trim().toUpperCase(), name: f["name"] ?? "", operator: f["op"] ?? "" }, who); this.said(r, "ou_ok_asked"); if (r.ok) { this.open = r.id!; f["code"] = f["name"] = f["op"] = ""; } }
    else if (k === "count") { const r = O.countIt(v, day, who); this.said(r, "wh_ok_submitted"); }
    else if (k === "odd") f["odd"] = v;
    else if (k === "settle") { const r = O.settleOdd(Number(v), f["oddwhy"] ?? "", who); this.said(r, "acl_ok_kept"); if (r.ok) { delete f["odd"]; f["oddwhy"] = ""; } }
    else if (k === "send") { const r = O.sendOut({ hold: f["hold"] ?? O.stock.holds.find((h) => h.wh === v && h.held > 0)?.id ?? "", qty: q(f["qty"]), day }, who); this.said(r, "ou_ok_asked"); if (r.ok) f["qty"] = ""; }
    else if (k === "bill") { const n = parseAmount((f["billed"] ?? "").trim(), 2); this.bill = n === null ? null : O.bill(v, f["from"] ?? "", f["to"] ?? "", n); if (!this.bill) this.note = { ok: false, text: this.t(n === null || n < 0 ? "so_why_amount" : "so_why_dates") }; }
    else if (k === "end") { const r = O.end(v, day, f["endwhy"] ?? "", who); this.said(r, "ou_ok_end", { n: ouQty(r.left ?? 0) }); if (r.ok) f["endwhy"] = ""; }
    return true;
  }
  input(key: string, value: string): boolean {
    if (!key.startsWith("of:ou:")) return false; const k = key.slice(6);
    if (k === "who") { if (ACC_PEOPLE.some((p) => p.id === value)) this.who = value; } else if (k.startsWith("f:")) this.f[k.slice(2)] = value;
    return true;
  }
}
