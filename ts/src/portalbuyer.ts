/** LynkInv's customer portal as a buyer sees it (enterprise step 7, Johnny's ERP-03B; catalog/portal.v1.json): one company at a time,
 *  what it owes and how late, its invoices and credit notes with Download, Pay, Dispute, Promise and Ask for a plan, its quotes with
 *  Accept and Turn down, its orders, deliveries, payments and requests. Drawn only here, from a PtView (frozen copies the portal
 *  engine ts/src/portallive.ts reads from LynkInv), in the person's own account (account.lynkomni.com/invoices) and in LynkInv's
 *  preview "As your buyer sees it". It holds no records and works nothing out: every figure is the view's. A payment shows its state
 *  in the five words (sent until the provider confirms). Words live in web/portal (prefix pt_; the state words st_ are the shell's); acts are `${prefix}...`. */
import type { PtView } from "./portallive.js";
import { PORTAL } from "./portal.generated.js";
import { palette, paletteVars } from "./branding.js";
import type { Mode } from "./branding.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
export interface PtLook { t: Tf; money: (minor: number, currency: string) => string; icon: (id: string) => string; prefix: string; role: string; look?: { name: string; colour: string | null } | null; mode?: Mode }
/** The business's palette for its own page (catalog/branding.v1.json themed place customer_portal or pay_link_page); never the pay step. */
const ptVars = (L: PtLook): string => {
  const pal = L.look?.colour ? palette(L.look.colour) : null;
  if (!pal) return "";
  // both modes travel with the page (web/shell/office.css picks the one of the page's theme); paletteVars is the one source
  const pre = (mode: Mode, tag: string): string => paletteVars(pal, mode).replace(/--brand-/g, `--pt${tag}-`);
  return L.mode ? paletteVars(pal, L.mode) : pre("light", "l") + pre("dark", "d");
};
/** A certificate's state in the words the page already has. */
export const PT_CE: Record<string, string> = { waiting: "pt_ra_waiting", accepted: "pt_q_accepted", turned_down: "pt_q_rejected" };
const ptPct = (bp: number): string => `${Math.floor(bp / 100)}${bp % 100 ? `.${String(bp % 100).padStart(2, "0").replace(/0$/, "")}` : ""}%`;
const ptEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const PT_STATE: Record<string, string> = { sent: "sent", confirmed: "confirmed", failed: "failed" };

/** May this role do this right (the register's roles)? */
export function ptMay(role: string, right: string): boolean { return ((PORTAL.roles as Record<string, readonly string[]>)[role] ?? []).includes(right); }

/** The chooser of companies (a parent and its branches) and the chosen company's page. */
export function ptBuyerHtml(views: readonly PtView[], current: string, L: PtLook, f: Record<string, string> = {}): string {
  const t = L.t, p = L.prefix, v = views.find((x) => x.customer === current) ?? views[0];
  if (!v) return `<div class="of-empty"><p>${ptEsc(t("pt_no_companies"))}</p><p class="note">${ptEsc(t("pt_no_companies_how"))}</p></div>`;
  const m = (n: number): string => ptEsc(L.money(n, v.currency));
  const btn = (act: string, word: string, cls = "secondary", vars?: Record<string, string | number>): string => `<button class="${cls}" data-act="${ptEsc(p + act)}">${ptEsc(t(word, vars))}</button>`;
  const table = (head: string[], rows: string[][], num: number[] = []): string => {
    const h = head.map((x) => t(x));
    return `<div class="dg-wrap acl-wrap acl-wide"><table class="of-table of-stack"><thead><tr>${h.map((x, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${ptEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${ptEsc(h[i] ?? "")}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  };
  const section = (title: string, body: string, rule?: string): string => `<section class="of-form"><h2>${ptEsc(t(title))}</h2>${rule ? `<p class="note">${ptEsc(t(rule))}</p>` : ""}${body}</section>`;
  const none = `<p class="note">${ptEsc(t("pt_none"))}</p>`;
  const chooser = views.length > 1 ? `<div class="acl-acts" role="group" aria-label="${ptEsc(t("pt_companies"))}">${views.map((x) => `<button class="secondary" data-act="${ptEsc(p)}company:${ptEsc(x.customer)}" aria-pressed="${x.customer === v.customer}">${ptEsc(x.name)}</button>`).join("")}</div>` : "";
  const ageing = Object.entries(v.ageing).filter(([, n]) => n > 0).map(([k, n]) => `${ptEsc(t(`pt_age_${k}`))}: ${m(n)}`).join(" · ");
  const sum = `<div class="gl-tiles"><div class="gl-tile"><span class="note">${ptEsc(t("pt_open"))}</span><strong>${m(v.open)}</strong></div><div class="gl-tile"><span class="note">${ptEsc(t("pt_overdue"))}</span><strong>${m(v.overdue)}</strong></div>${v.credit ? `<div class="gl-tile"><span class="note">${ptEsc(t("pt_credit"))}</span><strong>${m(v.credit)}</strong></div>` : ""}</div>${ageing ? `<p class="note">${ageing}</p>` : ""}`;
  const canPay = ptMay(L.role, "pay"), canDispute = ptMay(L.role, "dispute"), canAccept = ptMay(L.role, "accept");
  const openInv = v.invoices.filter((i) => i.kind === "invoice" && i.open > 0);
  const reasons = (PORTAL.dispute_reasons as readonly string[]).map((r) => `<option value="${r}"${(f["reason"] ?? "") === r ? " selected" : ""}>${ptEsc(t(`pt_reason_${r}`))}</option>`).join("");
  const invRows = v.invoices.map((i) => {
    const acts = [btn(`download:${i.no}`, "pt_download", "link")];
    if (i.kind === "invoice" && i.open > 0) {
      if (canPay) acts.push(btn(`pay:${i.no}`, "pt_pay_this", "primary"));
      if (canDispute && !i.disputed) acts.push(btn(`dispute:${i.no}`, "pt_dispute"));
      if (canPay) acts.push(btn(`promise:${i.no}`, "pt_promise"), btn(`plan:${i.no}`, "pt_ask_plan"));
    }
    const state = i.kind === "credit_note" ? t("pt_credit_note_of", { no: i.of ?? "" }) : i.disputed ? t("pt_disputed") : i.open === 0 ? t("pt_paid") : i.due < (f["today"] ?? "") ? t("pt_late") : t("pt_due_on", { day: i.due });
    return [`<strong>${ptEsc(i.no)}</strong><br><span class="note">${ptEsc(i.issued)}</span>`, m(i.total), m(i.open), `${ptEsc(state)}${i.promise ? `<br><span class="note">${ptEsc(t("pt_promised", { day: i.promise }))}</span>` : ""}`, `<span class="acl-acts">${acts.join("")}</span>`];
  });
  const payAll = canPay && openInv.length > 1 ? `<div class="acl-acts">${btn("payall", "pt_pay_all", "primary", { amount: L.money(openInv.reduce((s, i) => s + i.open, 0), v.currency) })}</div>` : "";
  const ways = (PORTAL.ways as readonly string[]).map((w) => `<option value="${w}"${(f["way"] ?? "card") === w ? " selected" : ""}>${ptEsc(t(`pt_way_${w}`))}</option>`).join("");
  const payForm = canPay && openInv.length ? `<details${f["way"] || f["amount"] || f["ref"] ? " open" : ""}><summary>${ptEsc(t("pt_pay_details"))}</summary><div class="acl-form"><label class="of-field" for="ptWay"><span>${ptEsc(t("pt_f_way"))}</span><select id="ptWay" data-in="${ptEsc(p)}f:way">${ways}</select></label><label class="of-field" for="ptAmount"><span>${ptEsc(t("pt_f_amount"))}</span><input id="ptAmount" data-in="${ptEsc(p)}f:amount" inputmode="decimal" autocomplete="off" value="${ptEsc(f["amount"] ?? "")}" placeholder="${ptEsc(t("pt_eg", { x: "100.00" }))}"></label><label class="of-field" for="ptRef"><span>${ptEsc(t("pt_f_ref"))}</span><input id="ptRef" data-in="${ptEsc(p)}f:ref" autocomplete="off" value="${ptEsc(f["ref"] ?? "")}" placeholder="${ptEsc(t("pt_eg", { x: "PO-7781" }))}"></label></div><p class="note">${ptEsc(t("pt_pay_rule"))}</p></details>` : "";
  const disputeForm = canDispute && openInv.length ? `<details${f["reason"] || f["note"] || f["day"] || f["parts"] ? " open" : ""}><summary>${ptEsc(t("pt_other_details"))}</summary><div class="acl-form"><label class="of-field" for="ptReason"><span>${ptEsc(t("pt_f_reason"))}</span><select id="ptReason" data-in="${ptEsc(p)}f:reason">${reasons}</select></label><label class="of-field" for="ptNote"><span>${ptEsc(t("pt_f_note"))}</span><input id="ptNote" data-in="${ptEsc(p)}f:note" autocomplete="off" value="${ptEsc(f["note"] ?? "")}" placeholder="${ptEsc(t("pt_eg", { x: t("pt_hint_note") }))}"></label><label class="of-field" for="ptDay"><span>${ptEsc(t("pt_f_day"))}</span><input id="ptDay" data-in="${ptEsc(p)}f:day" inputmode="numeric" autocomplete="off" value="${ptEsc(f["day"] ?? "")}" placeholder="${ptEsc(t("pt_eg", { x: "2026-12-20" }))}"></label><label class="of-field" for="ptParts"><span>${ptEsc(t("pt_f_parts"))}</span><input id="ptParts" data-in="${ptEsc(p)}f:parts" inputmode="numeric" autocomplete="off" value="${ptEsc(f["parts"] ?? "")}" placeholder="${ptEsc(t("pt_eg", { x: "3" }))}"></label></div></details>` : "";
  const quotes = v.quotes.map((q) => [`<strong>${ptEsc(q.no)}</strong><br><span class="note">${ptEsc(t("pt_valid_until", { day: q.validUntil }))}</span>`, m(q.net), ptEsc(t(`pt_q_${q.state}`)), q.state === "issued" && canAccept ? `<span class="acl-acts">${btn(`accept:${q.no}`, "pt_accept", "primary")}${btn(`reject:${q.no}`, "pt_turn_down")}</span>` : ""]);
  const orders = v.orders.map((o) => [`<strong>${ptEsc(o.no)}</strong>`, ptEsc(o.day), ptEsc(t(`pt_o_${o.state}`)), ptEsc(v.deliveries.filter((d) => d.order === o.no).map((d) => `${d.no} (${d.day})`).join(", ") || t("pt_not_yet"))]);
  const pays = v.payments.map((x) => [ptEsc(x.day), m(x.amount), ptEsc(t(`pt_way_${x.way}`)), `<strong>${ptEsc(t(`st_${PT_STATE[x.state] ?? "sent"}`))}</strong>`, ptEsc(x.covers.join(", "))]);
  const reqs = v.requests.map((r) => [ptEsc(r.inv), ptEsc(t(`pt_req_${r.kind}`)), ptEsc(r.kind === "dispute" ? t(`pt_reason_${r.reason}`) : t("pt_parts", { n: r.count })), `<strong>${ptEsc(t(`pt_rq_${r.state}`))}</strong>${r.answer ? `<br><span class="note">${ptEsc(r.answer)}</span>` : ""}`]);
  const ap = v.autopay;
  const autopay = ap ? `<p>${ptEsc(t("pt_autopay_on", { way: t(`pt_way_${ap.way}`), cap: L.money(ap.cap, v.currency) }))}</p>${canPay ? `<div class="acl-acts">${btn(`apstop:${ap.id}`, "pt_autopay_stop")}</div>` : ""}`
    : canPay ? `<div class="acl-form"><label class="of-field" for="ptApWay"><span>${ptEsc(t("pt_f_way"))}</span><select id="ptApWay" data-in="${ptEsc(p)}f:apway">${(PORTAL.autopay.ways as readonly string[]).map((w) => `<option value="${w}"${(f["apway"] ?? "card") === w ? " selected" : ""}>${ptEsc(t(`pt_way_${w}`))}</option>`).join("")}</select></label><label class="of-field" for="ptApCap"><span>${ptEsc(t("pt_f_cap"))}</span><input id="ptApCap" data-in="${ptEsc(p)}f:apcap" inputmode="decimal" autocomplete="off" value="${ptEsc(f["apcap"] ?? "")}" placeholder="${ptEsc(t("pt_eg", { x: "3000.00" }))}"></label></div><div class="acl-acts">${btn("apset", "pt_autopay", "primary")}</div>` : `<p class="note">${ptEsc(t("pt_autopay_off"))}</p>`;
  const notices = v.notices.map((n) => [ptEsc(n.day), ptEsc(t(`pt_n_${n.kind}`, { no: n.ref, amount: L.money(n.amount, v.currency) }))]);
  const remits = v.remittances.map((r) => [ptEsc(r.day), `<bdi>${ptEsc(r.ref)}</bdi>`, ptEsc(String(r.rows)), m(r.paid), ptEsc(t(`pt_ra_${r.state}`))]);
  const certs = v.certificates.map((c) => [ptEsc(t(`pt_cert_${c.kind}`)), `<bdi>${ptEsc(c.number)}</bdi>`, ptEsc(c.until), `<strong>${ptEsc(t(PT_CE[c.state] ?? "pt_ra_waiting"))}</strong>${c.answer ? `<br><span class="note">${ptEsc(c.answer)}</span>` : ""}`]);
  const look = L.look?.name ? `<p class="pt-from">${ptEsc(t("pt_from_business", { name: L.look.name }))}</p>` : "";
  const sur = v.surcharge_bp ? `<p class="note">${ptEsc(t("pt_surcharge_note", { pct: ptPct(v.surcharge_bp) }))}</p>` : "";
  const paySection = payForm || payAll ? `<section class="pt-pay of-form"><h2>${ptEsc(t("pt_pay_this"))}</h2>${payAll}${payForm}${sur}</section>` : "";
  return `<div class="of-col"><div class="pt-look${L.look?.colour ? " bd-branded" : ""}"${ptVars(L) ? ` style="${ptVars(L)}"` : ""}>${look}<h2>${ptEsc(v.name)}</h2>${chooser}${sum}
    ${section("pt_invoices", (invRows.length ? table(["pt_col_no", "pt_col_total", "pt_col_open", "pt_col_state", "pt_col_action"], invRows, [1, 2]) : none) + disputeForm, "pt_invoices_rule")}
    ${v.quotes.length ? section("pt_quotes", table(["pt_col_no", "pt_col_net", "pt_col_state", "pt_col_action"], quotes, [1])) : ""}
    ${v.orders.length ? section("pt_orders", table(["pt_col_no", "pt_col_day", "pt_col_state", "pt_col_deliveries"], orders)) : ""}
    ${section("pt_payments", pays.length ? table(["pt_col_day", "pt_col_amount", "pt_col_way", "pt_col_state", "pt_col_covers"], pays, [1]) : none, "pt_payments_rule")}
    ${v.requests.length ? section("pt_requests", table(["pt_col_no", "pt_col_kind", "pt_col_what", "pt_col_state"], reqs)) : ""}
    ${section("pt_autopay", autopay + (notices.length ? table(["pt_col_day", "pt_col_what"], notices) : ""), "pt_autopay_rule")}
    ${section("pt_remittances", (remits.length ? table(["pt_col_day", "pt_col_ref", "pt_col_rows", "pt_col_amount", "pt_col_state"], remits, [3]) : none) + (canPay ? `<div class="acl-acts">${btn("remit", "pt_remit_send")}</div>` : ""), "pt_remittances_rule")}
    ${section("su_certificates", (certs.length ? table(["pt_col_kind", "pt_col_no", "pt_col_until", "pt_col_state"], certs) : none) + (canDispute ? `<div class="acl-acts">${btn("cert", "pt_cert_send")}</div>` : ""), "pt_certificates_rule")}</div>
    ${paySection}</div>`;
}

/** A pay link page: the business's name in its look, the one invoice, then the plain pay step (amount, way, the surcharge shown
 *  first). Nothing else of the customer is ever on it. Acts: `${prefix}lpay`; inputs `${prefix}f:lamount` and `${prefix}f:lway`. */
export function ptLinkHtml(v: { no: string; business: string; due: string; total: number; open: number; currency: string; surcharge_bp: number } | null, L: PtLook, f: Record<string, string> = {}): string {
  const t = L.t, p = L.prefix;
  if (!v) return `<div class="of-empty"><p>${ptEsc(t("pt_link_gone"))}</p><p class="note">${ptEsc(t("pt_link_gone_how"))}</p></div>`;
  const m = (n: number): string => ptEsc(L.money(n, v.currency));
  const ways = (PORTAL.ways as readonly string[]).map((w) => `<option value="${w}"${(f["lway"] ?? "card") === w ? " selected" : ""}>${ptEsc(t(`pt_way_${w}`))}</option>`).join("");
  const name = v.business || L.look?.name || "";
  const head = `<div class="pt-look${L.look?.colour ? " bd-branded" : ""}"${ptVars(L) ? ` style="${ptVars(L)}"` : ""}>${name ? `<p class="pt-from">${ptEsc(t("pt_from_business", { name }))}</p>` : ""}<h2>${ptEsc(t("pt_link_title", { no: v.no }))}</h2>
    <div class="gl-tiles"><div class="gl-tile"><span class="note">${ptEsc(t("pt_col_total"))}</span><strong>${m(v.total)}</strong></div><div class="gl-tile"><span class="note">${ptEsc(t("pt_open"))}</span><strong>${m(v.open)}</strong></div><div class="gl-tile"><span class="note">${ptEsc(t("su_col_due"))}</span><strong>${ptEsc(v.due)}</strong></div></div></div>`;
  const pay = v.open > 0 ? `<section class="pt-pay of-form"><h2>${ptEsc(t("pt_pay_this"))}</h2><div class="acl-form"><label class="of-field" for="ptLAmt"><span>${ptEsc(t("pt_f_amount"))}</span><input id="ptLAmt" data-in="${ptEsc(p)}f:lamount" inputmode="decimal" autocomplete="off" value="${ptEsc(f["lamount"] ?? "")}" placeholder="${ptEsc(t("pt_eg", { x: "100.00" }))}"></label><label class="of-field" for="ptLWay"><span>${ptEsc(t("pt_f_way"))}</span><select id="ptLWay" data-in="${ptEsc(p)}f:lway">${ways}</select></label></div>${v.surcharge_bp ? `<p class="note">${ptEsc(t("pt_surcharge_note", { pct: ptPct(v.surcharge_bp) }))}</p>` : ""}<p class="note">${ptEsc(t("pt_pay_rule"))}</p><div class="acl-acts"><button class="primary" data-act="${ptEsc(p)}lpay">${ptEsc(t("pt_pay_this"))}</button></div></section>`
    : `<p class="note">${ptEsc(t("pt_paid"))}</p>`;
  return `<div class="of-col">${head}${pay}</div>`;
}
