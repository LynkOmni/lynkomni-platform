/** LynkStock's side of the supplier account (enterprise step 11, Johnny's STK-03; catalog/sourcing.v1.json supplier_account): suppliers'
 *  catalogues to accept with what they change, finding agreed items and visiting a supplier's own shop, the ship notices and invoices
 *  suppliers sent, and live reverse auctions from setting one up to its result. Drawn only here, on the engine ts/src/supacclive.ts that
 *  the supplier's own page (ts/src/supacctpage.ts) uses. Words live in web/office (prefix sk_). The host binds data-act and data-in (of:sk:...). */
import { SOURCING } from "./sourcing.generated.js";
import type { LiveSourcing } from "./sourcelive.js";
import { acAddMinutes } from "./supacclive.js";
import type { AcAuction, LiveSupplierAccount } from "./supacclive.js";
import { skQty } from "./supacctpage.js";
import { ACC_PEOPLE } from "./accview.js";
import { DataGrid } from "./datagrid.js";
import type { GridCol } from "./datagrid.js";
import { noticeHtml } from "./errorbox.js";
import { parseAmount } from "./enterprise.js";
import { glDecimals } from "./glcore.js";

export interface SkCtx { t: (k: string, v?: Record<string, string | number>) => string; money: (minor: number) => string; icon: (id: string) => string; today: string; src: () => LiveSourcing; acct: () => LiveSupplierAccount; now: () => string;
  /** Loads the suppliers' labelled sample; moves only the sample's own clock on. */ sample: () => void; sampleOn: () => boolean; later: (minutes: number) => void }
export const SK_PAGES = ["st_catalogues", "st_supplier_bills", "st_auctions"] as const;
const skEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const SK_LINES: GridCol[] = [{ key: "sku", label: "so_f_item", kind: "text", hint: "sc_hint_sku" }, { key: "qty", label: "so_f_qty", kind: "amount", hint: "of_hint_qty" }, { key: "unit", label: "su_f_unit", kind: "text", hint: "su_hint_unit" }];

export class SkView {
  who = "u-owner"; note: { ok: boolean; text: string } | null = null; f: Record<string, string> = {}; open = ""; jump: string | null = null; private lines = new DataGrid("skl", SK_LINES, 1); private sampled = false;
  constructor(private c: SkCtx) {}
  takeJump(): string | null { const j = this.jump; this.jump = null; return j; }
  reset(): void { this.note = null; this.open = ""; }
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  private btn(act: string, word: string, cls = "secondary"): string { return `<button class="${cls}" data-act="of:sk:${skEsc(act)}">${skEsc(this.t(word))}</button>`; }
  private field(key: string, label: string, eg: string, mode = "text"): string { const id = `sk_${key}`; return `<label class="of-field" for="${id}"><span>${skEsc(this.t(label))}</span><input id="${id}" data-in="of:sk:f:${key}" inputmode="${mode}" autocomplete="off" value="${skEsc(this.f[key] ?? "")}" placeholder="${skEsc(this.t("of_grid_eg", { x: eg }))}"></label>`; }
  private table(head: string[], rows: string[][], num: number[] = []): string {
    const h = head.map((x) => this.t(x));
    return `<div class="dg-wrap acl-wrap acl-wide"><table class="of-table of-stack"><thead><tr>${h.map((x, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${skEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${skEsc(h[i])}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  private section(title: string, rule: string, body: string): string { return `<section class="of-form"><h2>${skEsc(this.t(title))}</h2>${rule ? `<p class="note">${skEsc(this.t(rule))}</p>` : ""}${body}</section>`; }
  private none(): string { return `<p class="note">${skEsc(this.t("su_none"))}</p>`; }
  private no(s: string): string { return `<span dir="ltr">${skEsc(s)}</span>`; }
  private name(reg: string): string { return this.c.src().reg(reg)?.name ?? reg; }
  private who_(id: string): string { const p = ACC_PEOPLE.find((x) => x.id === id); return p ? this.t(p.name) : id; }
  private acts(a: string[]): string { return a.length ? `<span class="acl-acts">${a.join("")}</span>` : ""; }
  private say(r: { ok: boolean; why?: string }, word: string, vars: Record<string, string | number> = {}): boolean { this.note = r.ok ? { ok: true, text: this.t(word, vars) } : { ok: false, text: this.t(r.why ?? "acl_why_state") }; return r.ok; }
  private top(page: string): string {
    const n = this.note ? noticeHtml(this.t, this.note.ok ? { level: "success", text: this.note.text } : { level: "error", text: this.note.text, how: this.t("wf_fix") }) : "";
    return `<h1>${skEsc(this.t(`of_page_${page}`))}</h1>${this.c.sampleOn() ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${skEsc(this.t("sa_sample_on"))}</span></p>` : ""}
      <label class="of-field acl-who" for="skWho"><span>${skEsc(this.t("acl_working_as"))}</span><select id="skWho" data-in="of:sk:who">${ACC_PEOPLE.map((p) => `<option value="${p.id}"${p.id === this.who ? " selected" : ""}>${skEsc(p.role === "owner" ? this.t(p.name) : `${this.t(p.name)} · ${this.t(p.title ?? `of_role_${p.role}`)}`)}</option>`).join("")}</select></label>${n}<p class="note">${skEsc(this.t(`sk_rule_${page}`))}</p>`;
  }
  draw(page: string): string {
    if (!this.c.src().regs.length || (this.c.sampleOn() && !this.sampled && !this.c.acct().catalogues.length)) return `${this.top(page)}<div class="of-empty"><p>${skEsc(this.t("sa_no_suppliers"))}</p><p class="note">${skEsc(this.t("sa_first"))}</p><div class="acl-acts">${this.btn("sample", "wf_load_sample", "primary")}${this.btn("go:st_registration", "sc_register")}</div></div>`;
    return page === "st_catalogues" ? this.catalogues() : page === "st_supplier_bills" ? this.bills() : this.auctions();
  }

  // ---- catalogues, finding items and a visit to the supplier's shop ----------------------------------------------------------------
  private catalogues(): string {
    const A = this.c.acct(), S = this.c.src(), wait = A.catalogues.filter((c) => c.state === "waiting");
    const items = (a: string[]): string => (a.length ? this.no(a.slice(0, 8).join(", ") + (a.length > 8 ? " …" : "")) : "–");
    const waiting = wait.map((c) => {
      const d = A.diff(c.id)!, ch = d.changed.map((x) => [this.no(x.item), skEsc(this.c.money(x.from)), skEsc(this.c.money(x.to)), `<strong>${skEsc(`${x.change > 0 ? "+" : "−"}${Math.trunc(Math.abs(x.change) / 100)}.${String(Math.abs(x.change) % 100).padStart(2, "0")}%`)}</strong>${x.flagged ? `<br><span class="note">${skEsc(this.t("sk_big_change"))}</span>` : ""}`]);
      return `<div class="of-form"><h3>${skEsc(this.name(c.reg))} ${this.no(c.id)}</h3><p class="note">${skEsc(this.t("sk_sent_rows", { n: c.rows.length, day: c.day }))}</p>
        <ul class="rows">${([["sk_added", d.added], ["sk_removed", d.removed], ["sk_outside", d.outside]] as [string, string[]][]).filter(([, x]) => x.length).map(([k, x]) => `<li><span>${skEsc(this.t(k))}: ${items(x)}</span></li>`).join("")}</ul>
        ${ch.length ? this.table(["so_f_item", "sk_col_before", "sk_col_after", "sk_col_change"], ch, [1, 2, 3]) : ""}<div class="acl-acts">${this.btn(`accept:${c.id}`, "sa_accept", "primary")}${this.btn(`turndown:${c.id}`, "sa_turn_down")}</div></div>`;
    }).join("");
    const why = wait.length ? `<div class="acl-form">${this.field("why", "sa_f_why", this.t("sa_hint_why"))}</div>` : "";
    const lower = S.changes.filter((x) => x.state === "waiting" && x.field === "price").map((x) => [this.no(x.id), skEsc(this.name(S.agreement(x.agreement)?.reg ?? "")), this.no(x.sku), skEsc(this.c.money(x.value as number)), skEsc(this.who_(x.by)), x.by === this.who ? `<span class="of-why">${skEsc(this.t("so_why_own"))}</span>` : this.acts([this.btn(`price:${x.id}`, "sc_approve", "primary")])]);
    const found = A.search(this.f["q"] ?? "").slice(0, 30).map((x) => [this.no(x.item), skEsc(x.name), skEsc(this.name(x.reg)), skEsc(`${this.c.money(x.price)} / ${x.unit}`), skEsc(this.t("sk_days", { n: x.lead_days })), skEsc(this.t(x.orderable ? "sk_agreed" : "sk_not_agreed"))]);
    const inForce = S.agreements.filter((a) => S.inForce(a) && S.eligible(a.reg));
    const visits = A.visits.slice().reverse().slice(0, 5).map((v) => {
      const back = v.state === "back" && v.lines.some((l) => !l.why);
      return `<div class="of-form"><h3>${skEsc(this.name(S.agreement(v.agreement)!.reg))} ${this.no(v.id)}</h3><p class="note">${skEsc(this.t(`sk_v_${v.state}`))}${v.release ? ` ${this.no(v.release)}` : ""}</p>${v.lines.length ? this.table(["so_f_item", "so_f_qty", "su_unit_price", "su_col_state"], v.lines.map((l) => [this.no(l.item), skEsc(skQty(l.qty)), skEsc(this.c.money(l.price)), skEsc(l.why ? this.t(l.why) : this.t("sk_can_order"))]), [1, 2]) : ""}
        ${v.state === "open" && this.c.sampleOn() ? `<div class="acl-acts">${this.btn(`basket:${v.id}`, "sk_sample_basket")}</div>` : ""}${back ? `<div class="acl-form">${this.field("due", "sk_f_needed", acAddMinutes(this.c.now(), 10080).slice(0, 10), "numeric")}</div><div class="acl-acts">${this.btn(`order:${v.id}`, "sk_order", "primary")}</div>` : ""}</div>`;
    }).join("");
    const shop = `<p class="note">${skEsc(this.t("sk_shop_soon"))}</p>${this.c.sampleOn() && inForce.length ? `<div class="acl-acts">${inForce.map((a) => `<button class="secondary" data-act="of:sk:visit:${skEsc(a.id)}">${skEsc(this.t("sk_visit", { name: this.name(a.reg), id: a.id }))}</button>`).join("")}</div>` : ""}${visits}`;
    return `${this.top("st_catalogues")}${this.section("sk_waiting", "sk_waiting_rule", (waiting || this.none()) + why)}${lower.length ? this.section("sk_lower", "sk_lower_rule", this.table(["su_col_no", "sa_col_supplier", "so_f_item", "sk_col_after", "sa_col_who", "of_col_action"], lower, [3])) : ""}
      ${this.section("sk_find", "", `<div class="acl-form">${this.field("q", "sk_f_find", this.t("su_hint_item_name"), "search")}</div><div class="acl-acts">${this.btn("find", "sk_find_go", "primary")}</div>${found.length ? this.table(["so_f_item", "su_f_item_name", "sa_col_supplier", "su_unit_price", "su_f_lead", "su_col_state"], found, [3]) : this.none()}`)}
      ${this.section("sk_shop", "sk_shop_rule", shop)}`;
  }

  // ---- ship notices and invoices --------------------------------------------------------------------------------------------------
  private bills(): string {
    const A = this.c.acct(); A.recheck();
    const inv = A.invoices.slice().reverse().map((i) => [this.no(i.number), skEsc(this.name(i.reg)), this.no(i.release), skEsc(i.date), skEsc(this.c.money(i.total)), `<strong>${skEsc(this.t(`su_is_${i.state}`))}</strong>${i.answer ? `<br><span class="note">${skEsc(i.answer)}</span>` : ""}`, ["held", "sent"].includes(i.state) ? this.acts([this.btn(`refuse:${i.id}`, "sa_turn_down")]) : ""]);
    const ships = A.ships.slice().reverse().map((x) => [this.no(x.id), skEsc(this.name(x.reg)), this.no(x.release), skEsc(x.day), skEsc(x.arrives), skEsc(x.lines.map((l) => `${l.sku} × ${skQty(l.qty)}`).join(", ")), this.no(x.ref || "–")]);
    const open = A.invoices.some((i) => ["held", "sent"].includes(i.state));
    return `${this.top("st_supplier_bills")}${this.section("su_invoices", "sk_invoices_rule", (inv.length ? this.table(["su_f_invoice_no", "sa_col_supplier", "su_col_order", "su_f_invoice_day", "su_col_total", "su_col_state", "of_col_action"], inv, [4]) : this.none()) + (open ? `<div class="acl-form">${this.field("why", "sa_f_why", this.t("sa_hint_why"))}</div>` : "") + `<div class="acl-acts">${this.btn("go:ap_bills_in", "of_page_ap_bills_in")}</div>`)}
      ${this.section("su_ships", "sk_ships_rule", ships.length ? this.table(["su_col_no", "sa_col_supplier", "su_col_order", "su_f_ship_day", "su_f_arrives", "sk_col_items", "su_f_tracking"], ships) : this.none())}`;
  }

  // ---- auctions -------------------------------------------------------------------------------------------------------------------
  private auctions(): string {
    const A = this.c.acct(), S = this.c.src();
    const one = (a: AcAuction): string => {
      const st = A.auctionState(a), rk = A.ranking(a), left = st === "live" ? Math.max(0, Math.round((Date.parse(`${a.ends}:00Z`) - Date.parse(`${this.c.now()}:00Z`)) / 60000)) : 0, met = !!rk.length && rk[0]!.total <= a.target;
      const tiles = [["su_au_best", rk.length ? this.c.money(rk[0]!.total) : "–"], ["sk_f_target", this.c.money(a.target)], ["sk_saved", rk.length ? this.c.money(a.ceiling - rk[0]!.total) : "–"]] as [string, string][];
      const act: string[] = [];
      if (st === "ended") act.push(this.btn(`close:${a.id}`, "sk_close", "primary")); if (["planned", "live", "ended"].includes(st)) act.push(this.btn(`cancel:${a.id}`, "sk_cancel"));
      if (st === "closed") act.push(this.btn("go:st_sourcing", "sk_to_award", "primary")); if (this.c.sampleOn() && st === "live") act.push(this.btn(`end:${a.id}`, "sk_sample_end"));
      return `<div class="of-form"><h3>${skEsc(a.title)} ${this.no(a.id)}</h3><p class="note"><strong>${skEsc(this.t(`su_as_${st}`))}</strong> · ${skEsc(this.t("su_au_times", { from: a.starts.replace("T", " "), to: a.ends.replace("T", " ") }))}${st === "live" ? ` · ${skEsc(this.t("sk_left"))}: ${skEsc(this.t("sk_minutes", { n: left }))}` : ""}${a.extensions ? ` · ${skEsc(this.t("sk_extended", { n: a.extensions }))}` : ""}${a.cancelled ? ` · ${skEsc(a.cancelled)}` : ""}</p><div class="gl-tiles">${tiles.map(([k, x]) => `<div class="gl-tile"><span class="note">${skEsc(this.t(k))}</span><strong>${skEsc(x)}</strong></div>`).join("")}</div>
        ${this.table(["su_au_rank", "sa_col_supplier", "su_col_total", "sk_col_bids", "sk_col_at"], rk.map((b, i) => [String(i + 1), skEsc(this.name(b.reg)), skEsc(this.c.money(b.total)), String(a.bids.filter((x) => x.reg === b.reg).length), this.no(b.at.replace("T", " "))]), [2, 3])}
        ${st === "ended" && !met ? `<p class="note">${skEsc(this.t("sk_target_missed"))}</p>` : ""}${["planned", "live", "ended"].includes(st) ? `<div class="acl-form">${this.field(`because-${a.id}`, "so_f_reason", this.t("sk_hint_why"))}</div>` : ""}<div class="acl-acts">${act.join("")}</div></div>`;
    };
    const ok = S.regs.filter((r) => S.eligible(r.id)), soon = acAddMinutes(this.c.now(), 60).replace("T", " "), end = acAddMinutes(this.c.now(), 120).replace("T", " ");
    const pick = `<fieldset class="of-form"><legend>${skEsc(this.t("sk_invite"))}</legend><div class="acl-form">${ok.map((r) => `<label class="gw-tick" for="skI${skEsc(r.id)}"><input type="checkbox" id="skI${skEsc(r.id)}" data-act="of:sk:inv:${skEsc(r.id)}"${this.f[`inv:${r.id}`] === "1" ? " checked" : ""}> <span>${skEsc(r.name)} · ${skEsc(r.currency)}</span></label>`).join("")}</div></fieldset>`;
    const shows = `<label class="of-field" for="skShows"><span>${skEsc(this.t("sk_f_shows"))}</span><select id="skShows" data-in="of:sk:f:shows">${SOURCING.supplier_account.auction.shows.map((k) => `<option value="${k}"${k === (this.f["shows"] ?? "rank") ? " selected" : ""}>${skEsc(this.t(`sk_shows_${k}`))}</option>`).join("")}</select></label>`;
    const form = `<div class="acl-form">${this.field("title", "sc_f_title", this.t("sc_hint_title"))}${this.field("starts", "sk_f_starts", soon)}${this.field("ends", "sk_f_ends", end)}${this.field("ceiling", "sk_f_ceiling", "12000", "decimal")}${this.field("step", "sk_f_step", "100", "decimal")}${this.field("target", "sk_f_target", "10500", "decimal")}${this.field("near", "sk_f_near", "5", "numeric")}${this.field("extend", "sk_f_extend", "5", "numeric")}${this.field("times", "sk_f_times", "3", "numeric")}${shows}</div>${this.lines.html(this.t, skEsc, "of:sk")}${pick}<div class="acl-acts">${this.btn("create", "sk_create", "primary")}</div>`;
    return `${this.top("st_auctions")}${A.auctions.slice().reverse().map(one).join("") || this.none()}${this.section("sk_new", "sk_new_rule", form)}`;
  }

  // ---- the sample: a catalogue waiting, a shipped and invoiced order, and an auction under way, all through the real engine ------------
  private loadSample(): void {
    this.c.sample(); const A = this.c.acct(), S = this.c.src(), X = A.portal, day = this.c.today; this.sampled = true;
    if (A.catalogues.length || A.auctions.length) return;
    const p = X.people.find((x) => x.state === "active" && S.agreements.some((a) => a.reg === x.reg && S.inForce(a))); if (!p) return;
    const a = S.agreements.find((x) => x.reg === p.reg && S.inForce(x))!, rel = S.releases.filter((r) => r.agreement === a.id).pop();
    const row = (item: string, name: string, unit: string, price: number) => ({ item, name, unit, price, lead_days: 5, min_qty: 1000 }), base = a.lines.map((l) => row(l.sku, l.sku, l.unit, l.price));
    const first = A.upload(p.id, p.reg, a.id, base); if (first.ok) A.decideCatalogue("u-owner", first.id!, true);
    A.upload(p.id, p.reg, a.id, [...base.map((r, i) => (i ? r : { ...r, price: Math.round(r.price * 9 / 10) })), row("STAND-2", this.t("sk_sample_item"), a.lines[0]!.unit, 4500)]);
    if (rel && rel.day <= day) { A.shipNotice(p.id, p.reg, rel.id, { day, arrives: day, ref: "TRK-204", lines: [{ sku: rel.lines[0]!.sku, qty: rel.lines[0]!.qty / 2 }] }); A.invoice(p.id, p.reg, rel.id, { number: "INV-204", date: day, taxBp: 2000 }); }
    const invited = S.regs.filter((r) => S.eligible(r.id)); for (const r of invited) if (!X.people.some((x) => x.reg === r.id && x.state === "active")) { const w = X.people.find((x) => x.reg === r.id && x.state === "invited"); if (w) X.join(w.id, w.account); }
    const start = acAddMinutes(this.c.now(), 1), bidders = X.people.filter((x) => x.state === "active" && invited.some((r) => r.id === x.reg));
    const au = A.createAuction({ title: this.t("sc_hint_title"), lines: [{ sku: a.lines[0]!.sku, qty: 100_000, unit: a.lines[0]!.unit }], starts: start, ends: acAddMinutes(start, 90), ceiling: 1_200_000, step: 10_000, target: 1_050_000, shows: "rank", near: 5, extend: 5, maxExtensions: 3, invited: invited.map((r) => r.id) }, "u-owner");
    if (au.ok) { this.c.later(1); [11_500, 11_300].forEach((price, i) => { const b = bidders[i]; if (b) A.auctionBid(b.id, b.reg, au.id!, [price]); }); }
  }
  act(a: string): boolean {
    if (!a.startsWith("of:sk:")) return false;
    const rest = a.slice(6), [k = "", v = ""] = rest.split(":"), A = this.c.acct(), f = this.f; this.note = null;
    if (k === this.lines.id) { this.lines.act(rest); return true; }
    if (k === "sample") this.loadSample();
    else if (k === "inv") f[`inv:${v}`] = f[`inv:${v}`] === "1" ? "" : "1";
    else if (k === "go") this.jump = v;
    else if (k === "find") { /* the page draws again with what was typed */ }
    else if (k === "accept") { const r = A.decideCatalogue(this.who, v, true); this.say(r, r.changes?.length ? "sk_ok_accepted_lower" : "sk_ok_accepted", { n: r.changes?.length ?? 0 }); }
    else if (k === "turndown") { if (this.say(A.decideCatalogue(this.who, v, false, f["why"] ?? ""), "sa_ok_turned_down")) f["why"] = ""; }
    else if (k === "price") this.say(this.c.src().decideChange(v, true, this.who), "sk_ok_price");
    else if (k === "visit") this.say(A.startVisit(v, this.who), "sk_ok_visit");
    else if (k === "basket") { const vis = A.visits.find((x) => x.id === v), l = vis ? this.c.src().agreement(vis.agreement)?.lines[0] : undefined; this.say(l ? A.basketBack(v, [{ item: l.sku, qty: 3000, price: l.price }, { item: "GIFT-1", qty: 1000, price: 500 }]) : { ok: false }, "sk_ok_basket"); }
    else if (k === "order") { if (this.say(A.orderBasket(v, (f["due"] ?? "").trim(), this.who), "sk_ok_order")) f["due"] = ""; }
    else if (k === "refuse") { if (this.say(A.turnDownInvoice(this.who, v, f["why"] ?? ""), "sa_ok_turned_down")) f["why"] = ""; }
    else if (k === "end") { const x = A.auction(v); if (x) this.c.later(Math.max(0, Math.round((Date.parse(`${x.ends}:00Z`) - Date.parse(`${this.c.now()}:00Z`)) / 60000))); }
    else if (k === "cancel") this.say(A.cancelAuction(v, this.who, f[`because-${v}`] ?? ""), "sk_ok_cancelled");
    else if (k === "close") this.say(A.closeAuction(v, this.who, f[`because-${v}`] ?? ""), "sk_ok_closed");
    else if (k === "create") this.create();
    else return false;
    return true;
  }
  private create(): void {
    const f = this.f, S = this.c.src(), invited = S.regs.filter((r) => f[`inv:${r.id}`] === "1").map((r) => r.id), d = glDecimals(S.reg(invited[0] ?? "")?.currency ?? "") ?? 2;
    const m = (k: string): number => parseAmount((f[k] ?? "").trim(), d) ?? NaN, n = (k: string): number => (/^\d+$/.test((f[k] ?? "").trim() || "0") ? Number((f[k] ?? "").trim() || "0") : NaN), at = (k: string): string => (f[k] ?? "").trim().replace(/\s+/, "T");
    const r = this.c.acct().createAuction({ title: f["title"] ?? "", lines: this.lines.filled().map((l) => ({ sku: l["sku"] ?? "", qty: parseAmount((l["qty"] ?? "").trim(), 3) ?? NaN, unit: (l["unit"] ?? "").trim() })), starts: at("starts"), ends: at("ends"), ceiling: m("ceiling"), step: m("step"), target: m("target"), shows: (f["shows"] ?? "rank") as "rank", near: n("near"), extend: n("extend"), maxExtensions: n("times"), invited }, this.who);
    if (this.say(r, "sk_ok_created")) { this.f = {}; this.lines.reset(1); }
  }
  input(key: string, value: string): boolean {
    if (!key.startsWith("of:sk:")) return false;
    const k = key.slice(6);
    if (k === "who") { this.who = value; this.note = null; return true; }
    if (k.startsWith("f:")) { this.f[k.slice(2)] = value; return k === "f:shows"; }
    this.lines.input(k, value); return false;
  }
}
