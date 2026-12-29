/** Linked businesses on screen (CONNECT UPDATE 71.9; catalog/biz-links.v1.json): who the business is linked with, what came in to check,
 *  and what is ready to send to a linked partner. Rules only in ts/src/bizlink.ts; the records are made by LynkInv's sales, LynkStock's
 *  buying and LynkAcc's bills through the doors here. Words: web/office (prefix bl_); acts and inputs: of:bl:… */
import { BZ_KINDS, LiveBizLinks } from "./bizlink.js";
import type { BzDoc, BzDoor, BzFlag, BzKind, BzLink, BzPaper, BzPaperState, BzRes, BzState } from "./bizlink.js";
import { BIZ_LINKS } from "./bizlink.generated.js";
import type { BiEDoc } from "./billsinlive.js";
import type { LiveProcure } from "./p2plive.js";
import type { LiveSales } from "./saleslive.js";
import type { LiveStock } from "./stocklive.js";
import { mulDiv } from "./books.js";
import { noticeHtml } from "./errorbox.js";

type BvT = (k: string, v?: Record<string, string | number>) => string;
export interface BvCtx { t: BvT; icon: (id: string) => string; today: string; money: (minor: number, currency: string) => string; qty: (thousandths: number) => string; day: (d: string) => string; currency: () => string; sales: () => LiveSales; stock: () => LiveStock; buying: () => LiveProcure; suppliers: () => readonly { name: string; tax_id: string }[]; /** hands an invoice to LynkAcc's supplier bills to check; the draft's number, or why not */ bill: (d: BiEDoc) => { ok: boolean; why?: string; id?: string }; samples: () => void }
export const BV_PAGES = ["so_links"] as const;
const BV_ME = "me", BV_STAFF = [["u-owner", "Olga", "owner"], ["u-jean", "Jean", "manager"], ["u-amina", "Amina", "accountant"]] as const, BV_ROLE: Record<string, string> = { owner: "rc_role_owner", manager: "rc_role_manager", accountant: "of_role_accountant" };
const BV_KIND: Record<BzKind, string> = { order: "of_fig_orders", delivery: "sc_col_deliveries", invoice: "of_page_inv_list" }, BV_ONE: Record<BzKind, string> = { order: "bu_k_order", delivery: "of_doc_delivery_note", invoice: "of_doc_invoice" };
const BV_LINK: Record<BzState, string> = { asked: "pt_ls_offered", linked: "dr_st_live", declined: "wf_lv_declined", ended: "ct_st_terminated" }, BV_STATE: Record<BzPaperState, string> = { waiting: "sd_col_waiting", taken: "tc_taken", turned_down: "bu_r_rejected", replaced: "fw_log_superseded", returned: "acl_ws_sent_back" };
const BV_WHY: Record<string, string> = { role: "fa_why_role", form: "px_n_form", own: "px_n_form", again: "acl_why_state", state: "acl_why_state", not_taken: "bl_why_not_taken", no_order: "bl_why_no_order", already_taken: "bl_why_already", codes: "bl_why_codes", reason: "px_n_form", refused: "acl_why_state" };
const BV_SAMPLE = ["Halden Group", "Contoso Hardware"] as const;
const bvEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export class BizLinkView {
  sampleOn = false; private who = "u-owner"; private note: { ok: boolean; text: string } | null = null; private f: Record<string, string> = {};
  readonly live: LiveBizLinks;
  constructor(private readonly c: BvCtx) { this.live = new LiveBizLinks(() => c.today, (b) => (b === BV_ME ? this.door() : null)); }
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  private get role(): string { return BV_STAFF.find(([id]) => id === this.who)![2]; }
  private item = (code: string): string => this.c.stock().item(code)?.name ?? "";

  // ---- the business's own services --------------------------------------------------------------------------------------------------
  private door(): BzDoor {
    const c = this.c; return {
      knows: (code) => !!code && (!!c.stock().item(code) || !!c.sales().price(code) || c.buying().orders.some((o) => o.lines.some((l) => l.item === code))),
      take: (p, lines, by) => {
        if (p.kind === "order") { const S = c.sales(); if (!S.profile(p.from)) { const made = S.setProfile({ name: p.from }); if (!made.ok) return made; } return S.order({ customer: p.from, lines: lines.map((l) => ({ sku: l.code, qty: l.qty, price: l.price, discBp: 0 })), by }); }
        if (p.kind === "delivery") { const P = c.buying(), po = P.orders.find((o) => o.no === p.order), at = lines.map((l) => po?.lines.findIndex((x) => x.item === l.code) ?? -1); return !po || at.includes(-1) ? { ok: false, why: "bl_why_no_order" } : P.receive(p.order, lines.map((l, i) => ({ line: at[i]!, qty: l.qty })), by); }
        const sup = c.suppliers().find((s) => s.name === p.from), bp = p.net ? Math.round((p.tax * 10_000) / p.net) : 0;
        return c.bill({ id: `link:${p.id}`, supplier_tax_id: sup?.tax_id ?? "", number: p.number, date: p.day, currency: p.currency, net: p.net, tax_bp: bp, total: p.total, lines: lines.map((l) => ({ item: l.code, po: p.order, qty: l.qty, price: l.price })) });
      },
    };
  }
  /** What the business's own services already hold for this partner and has not gone out yet. */
  ready(l: BzLink): BzDoc[] {
    const c = this.c, S = c.sales(), cur = c.currency(), to = this.live.other(l, BV_ME), out = this.live.outbox(BV_ME).filter((p) => p.link === l.id && !["replaced", "turned_down", "returned"].includes(p.state)), gone = (k: BzKind, n: string): boolean => out.some((p) => p.kind === k && p.number === n), docs: BzDoc[] = [];
    const theirs = (so: string): string => this.live.inbox(BV_ME).find((p) => p.link === l.id && p.kind === "order" && p.became === so)?.number ?? "";
    for (const o of c.buying().orders) if (o.supplier === to && ["sent", "confirmed", "part_received"].includes(o.state) && !gone("order", o.no)) docs.push({ kind: "order", number: o.no, order: "", day: o.day, currency: cur, tax: 0, lines: o.lines.map((x) => ({ code: x.item, name: x.text, qty: x.qty, price: x.price })) });
    for (const d of S.deliveries) { const o = S.so(d.order); if (o?.customer === to && theirs(o.no) && !gone("delivery", d.no)) docs.push({ kind: "delivery", number: d.no, order: theirs(o.no), day: d.day, currency: cur, tax: 0, lines: d.lines.map((x) => ({ code: o.lines[x.line]!.sku, name: this.item(o.lines[x.line]!.sku), qty: x.qty, price: 0 })) }); }
    for (const i of S.invoices) if (i.customer === to && !gone("invoice", i.no)) {
      // a line's price is its net for one whole unit; where that does not come out whole, the line goes as one lot so the total stays exact
      docs.push({ kind: "invoice", number: i.no, order: theirs(i.order), day: i.day, currency: cur, tax: i.tax, lines: i.lines.map((x) => { const each = Math.round((x.net * 1000) / x.qty), even = mulDiv(each, x.qty, 1000) === x.net; return { code: x.sku, name: this.item(x.sku), qty: even ? x.qty : 1000, price: even ? each : x.net }; }) });
    }
    return docs;
  }
  loadSample(): void {
    this.c.samples(); this.sampleOn = true; const [buyer, seller] = BV_SAMPLE, X = this.live, cur = this.c.currency(), price = this.c.sales().prices[0]; if (X.linksOf(BV_ME).length) return;
    const a = X.ask(buyer, "owner", BV_ME, ["delivery", "invoice"]); if (a.ok) { X.reply(BV_ME, "owner", a.id, true, ["order"]); if (price) X.send(buyer, a.id, { kind: "order", number: "H-204", order: "", day: this.c.today, currency: cur, tax: 0, lines: [{ code: "HG-77", name: this.item(price.sku) || price.sku, qty: 2_000, price: price.price }] }); }
    const b = X.ask(BV_ME, "owner", seller, ["delivery", "invoice"]); if (!b.ok) return; X.reply(seller, "owner", b.id, true, ["order"]); const l = X.linksOf(BV_ME).find((x) => x.id === b.id)!, po = this.ready(l).find((d) => d.kind === "order"); if (!po) return; X.send(BV_ME, b.id, po);
    const o = this.c.buying().orders.find((x) => x.no === po.number)!, left = o.lines.map((x) => ({ code: x.item, name: x.text, qty: x.qty - x.received + x.returned, price: 0 })).filter((x) => x.qty > 0); if (left.length) X.send(seller, b.id, { kind: "delivery", number: "CH-881", order: po.number, day: this.c.today, currency: cur, tax: 0, lines: left });
    X.send(seller, b.id, { kind: "invoice", number: "CH-5120", order: po.number, day: this.c.today, currency: cur, tax: 0, lines: [{ ...po.lines[0]!, price: po.lines[0]!.price + 50 }] });
  }

  // ---- the page ------------------------------------------------------------------------------------------------------------------------
  private btn(a: string, w: string, cls = "secondary", name = ""): string { return `<button type="button" class="${cls}"${/^(ask|match|no):?/.test(a) ? " data-send" : ""} data-act="of:bl:${bvEsc(a)}"${name ? ` aria-label="${bvEsc(`${this.t(w)}: ${name}`)}"` : ""}>${bvEsc(this.t(w))}</button>`; }
  private acts(...x: string[]): string { const l = x.filter(Boolean); return l.length ? `<div class="acl-acts">${l.join("")}</div>` : ""; }
  private part(title: string, body: string): string { return `<section class="of-form"><h2>${bvEsc(this.t(title))}</h2>${body}</section>`; }
  private ticks(key: string, on: readonly BzKind[]): string { return `<div class="kd-pick" role="group" aria-label="${bvEsc(this.t("bl_takes"))}" data-order="fixed" data-why="steps">${BZ_KINDS.map((k) => { const yes = (this.f[`${key}:${k}`] ?? (on.includes(k) ? "1" : "0")) === "1"; return `<button type="button" class="secondary${yes ? " on" : ""}" aria-pressed="${yes}" data-act="of:bl:tick:${yes ? 0 : 1}:${bvEsc(`${key}:${k}`)}">${yes ? this.c.icon("ui-check") : ""}<span>${bvEsc(this.t(BV_KIND[k]))}</span></button>`; }).join("")}</div>`; }
  private picked(key: string, on: readonly BzKind[]): BzKind[] { return BZ_KINDS.filter((k) => (this.f[`${key}:${k}`] ?? (on.includes(k) ? "1" : "0")) === "1"); }
  private nm = (s: string): string => `<strong data-names="off"><bdi>${bvEsc(s)}</bdi></strong>`;
  private flag(p: BzPaper, x: BzFlag): string { const l = p.lines[x.line]!, item = l.name || l.code; return this.t(x.what === "price" ? "bl_f_price" : x.what === "more" ? "bl_f_more" : "bl_f_not_ordered", { item, was: x.what === "price" ? this.c.money(x.was, p.currency) : this.c.qty(x.was), is: x.what === "price" ? this.c.money(x.is, p.currency) : this.c.qty(x.is) }); }
  private lines(p: BzDoc): string { const own = (code: string): string => { const x = p.kind === "order" ? this.c.sales().price(code) : undefined; return x ? this.t("bl_your_price", { price: this.c.money(x.price, p.currency) }) : ""; }; return `<ul class="px-lines" data-names="off">${p.lines.map((l) => `<li><bdi>${bvEsc(l.name || l.code)}</bdi> · ${bvEsc(this.c.qty(l.qty))}${p.kind === "delivery" ? "" : ` × ${bvEsc(this.c.money(l.price, p.currency))}`}${own(l.code) ? ` <span class="note">${bvEsc(own(l.code))}</span>` : ""}</li>`).join("")}</ul>`; }
  /** The names it may ask: its own customers and suppliers without a link yet. */
  private others(): string[] { const on = new Set(this.live.linksOf(BV_ME).filter((l) => ["asked", "linked"].includes(l.state)).map((l) => this.live.other(l, BV_ME))); return [...new Set([...this.c.sales().profiles.map((p) => p.name), ...this.c.suppliers().map((s) => s.name)])].filter((n) => !on.has(n)).sort((a, b) => a.localeCompare(b)); }

  draw(_page: string): string {
    const e = bvEsc, t = this.t, n = this.note, X = this.live, links = X.linksOf(BV_ME), papers = X.inbox(BV_ME), sent = X.outbox(BV_ME), names = this.others();
    const staff = `<div class="acl-form"><label class="of-field acl-who" for="blWho"><span>${e(t("acl_working_as"))}</span><select id="blWho" data-in="of:bl:who">${BV_STAFF.map(([id, name, role]) => `<option value="${id}"${id === this.who ? " selected" : ""}>${e(`${name} · ${t(BV_ROLE[role]!)}`)}</option>`).join("")}</select></label></div>`;
    const top = `<h1>${e(t("of_page_so_links"))}</h1><p class="note">${e(t("bl_rule"))}</p>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${e(t("bl_sample"))}</span></p>` : ""}${staff}${n ? noticeHtml(t, n.ok ? { level: "success", text: n.text } : { level: "error", text: n.text, how: t("rc_fix") }) : ""}`;
    const one = (p: BzPaper): string => {
      const wait = p.state === "waiting", codes = wait ? X.unknown(BV_ME, p.id) : [], own = [...new Set([...this.c.sales().prices.map((x) => x.sku), ...this.c.buying().orders.flatMap((o) => o.lines.map((l) => l.item))])].sort(), flags = wait ? X.flags(BV_ME, p.id) : [];
      const match = codes.map((code) => { const k = `m:${p.id}:${code}`; return `<div data-form><div class="acl-form"><label class="of-field" for="bl-${e(k)}"><span>${e(t("bl_code_is", { code }))}</span><select id="bl-${e(k)}" data-in="of:bl:f:${e(k)}"><option value="">${e(t("rd_choose"))}</option>${own.map((x) => `<option value="${e(x)}"${this.f[k] === x ? " selected" : ""}>${e(this.item(x) || x)}</option>`).join("")}</select></label></div>${this.acts(this.btn(`match:${p.id}:${code}`, "acl_save", "secondary", code))}</div>`; }).join("");
      return `<article class="px-one"><h3>${e(t(BV_ONE[p.kind]))} <bdi dir="ltr" data-names="off">${e(p.number)}</bdi></h3><p>${this.nm(p.from)} · ${e(this.c.day(p.day))}${p.kind === "delivery" ? "" : ` · <strong>${e(this.c.money(p.total, p.currency))}</strong>`}</p>${this.lines(p)}<p role="status"><strong>${e(t(BV_STATE[p.state]))}</strong>${p.became ? ` · ${e(t("bl_became", { no: p.became }))}` : ""}${p.reason ? ` · <bdi>${e(p.reason)}</bdi>` : ""}</p>${flags.length ? noticeHtml(t, { level: "warning", text: `${t("ln_please_check")}: ${flags.map((x) => this.flag(p, x)).join(" ")}` }) : ""}${match}${wait ? `${this.acts(codes.length ? "" : this.btn(`take:${p.id}`, "bl_take", "primary", p.number))}<div class="px-send" data-form><div class="acl-form"><label class="of-field" for="bl-w-${e(p.id)}"><span>${e(t("acl_f_reason"))}</span><input id="bl-w-${e(p.id)}" data-must data-in="of:bl:f:w:${e(p.id)}" autocomplete="off" maxlength="${BIZ_LINKS.reason_most}" value="${e(this.f[`w:${p.id}`] ?? "")}" placeholder="${e(t("bl_eg_reason"))}"></label></div>${this.acts(this.btn(`no:${p.id}`, "wk_decline", "secondary", p.number))}</div>` : ""}</article>`;
    };
    const link = (l: BzLink): string => { const to = X.other(l, BV_ME), on = l.state === "linked", asked = l.state === "asked", mine = l.takes[BV_ME] ?? [], ready = on ? this.ready(l) : []; return `<article class="px-one"><h3>${this.nm(to)}</h3><p role="status"><strong>${e(t(BV_LINK[l.state]))}</strong></p>${on || asked ? `<p class="note">${e(t("bl_takes"))}</p>${this.ticks(l.id, mine)}${asked && l.other === BV_ME ? this.acts(this.btn(`yes:${l.id}`, "sa_accept", "primary", to), this.btn(`nolink:${l.id}`, "wk_decline", "secondary", to)) : this.acts(this.btn(`takes:${l.id}`, "acl_save", "secondary", to), this.btn(`end:${l.id}`, "pp_n_fam_stop", "link", to))}` : ""}${ready.length ? `<h4>${e(t("mq_ready"))}</h4>${ready.map((d) => `<div class="px-send"><p>${e(t(BV_ONE[d.kind]))} <bdi dir="ltr" data-names="off">${e(d.number)}</bdi></p>${this.lines(d)}${this.acts(this.btn(`send:${l.id}:${d.kind}:${d.number}`, "of_send_open", "secondary", d.number))}</div>`).join("")}` : ""}</article>`; };
    const ask = names.length ? `<div data-form><div class="acl-form"><label class="of-field" for="blOther"><span>${e(t("of_entity_business"))}</span><select id="blOther" data-in="of:bl:f:other">${names.map((x) => `<option value="${e(x)}"${x === this.f["other"] ? " selected" : ""}>${e(x)}</option>`).join("")}</select></label></div><p class="note">${e(t("bl_takes"))}</p>${this.ticks("new", BZ_KINDS)}${this.acts(this.btn("ask", "bl_ask", "primary"))}</div>` : `<p class="note">${e(t("bl_first"))}</p>`;
    return `${top}${papers.length ? this.part("sc_col_in", papers.map(one).join("")) : ""}${links.length ? this.part("bl_links", links.map(link).join("")) : ""}${sent.length ? this.part("of_state_issued", `<ul class="rows">${sent.map((p) => `<li><span>${e(t(BV_ONE[p.kind]))} <bdi dir="ltr" data-names="off">${e(p.number)}</bdi> · ${this.nm(p.to)}</span><span><strong>${e(t(BV_STATE[p.state]))}</strong>${p.reason ? ` · <bdi>${e(p.reason)}</bdi>` : ""}</span></li>`).join("")}</ul>`) : ""}${this.part("bl_ask", ask)}${links.length ? "" : `<div class="of-empty">${this.acts(this.btn("sample", "so_load_sample"))}</div>`}`;
  }

  private tell(r: BzRes, ok: string): boolean { this.note = r.ok ? { ok: true, text: this.t(ok) } : { ok: false, text: this.t(r.detail ?? BV_WHY[r.why]!) }; return r.ok; }
  act(a: string): boolean {
    if (!a.startsWith("of:bl:")) return false; const [k = "", x = "", ...rest] = a.slice(6).split(":"), y = rest.join(":"), X = this.live, by = BV_STAFF.find(([id]) => id === this.who)![0]; this.note = null;
    if (k === "sample") this.loadSample(); else if (k === "tick") this.f[y] = x;
    else if (k === "ask") { const other = this.f["other"] ?? this.others()[0] ?? ""; if (this.tell(X.ask(BV_ME, this.role, other, this.picked("new", BZ_KINDS)), "pa_ok_delivered")) this.f = {}; }
    else if (k === "yes" || k === "nolink") this.tell(X.reply(BV_ME, this.role, x, k === "yes", this.picked(x, [])), "rc_ok_saved");
    else if (k === "takes") this.tell(X.setTakes(BV_ME, this.role, x, this.picked(x, X.linksOf(BV_ME).find((l) => l.id === x)?.takes[BV_ME] ?? [])), "rc_ok_saved"); else if (k === "end") this.tell(X.end(BV_ME, this.role, x), "bl_ok_ended");
    else if (k === "match") { if (this.tell(X.match(BV_ME, this.role, x, y, this.f[`m:${x}:${y}`] ?? ""), "rc_ok_saved")) delete this.f[`m:${x}:${y}`]; }
    else if (k === "take") this.tell(X.take(BV_ME, this.role, by, x), "bl_ok_taken"); else if (k === "no") this.tell(X.turnDown(BV_ME, this.role, by, x, this.f[`w:${x}`] ?? ""), "rc_ok_saved");
    else if (k === "send") { const l = X.linksOf(BV_ME).find((q) => q.id === x), d = l && this.ready(l).find((q) => q.kind === rest[0] && q.number === rest.slice(1).join(":")); this.tell(d ? X.send(BV_ME, x, d) : { ok: false, why: "state" }, "pa_ok_delivered"); }
    return true;
  }
  input(key: string, value: string): boolean { if (!key.startsWith("of:bl:")) return false; const k = key.slice(6); if (k === "who") { if (BV_STAFF.some(([id]) => id === value)) { this.who = value; this.note = null; } } else if (k.startsWith("f:")) this.f[k.slice(2)] = value; return true; }
}
