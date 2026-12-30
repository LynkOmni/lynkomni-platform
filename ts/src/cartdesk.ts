/** The seller's own side of LynkCart (section 7): payment links, discount codes, subscriptions, how the pay page does and the business's
 *  own web address, in the Storefront of the Business app (/e/business/pay-links). The rules are ts/src/cart.ts; the cloud
 *  (services/cart.py) alone makes a link, starts a subscription or finds a record: this part only asks, and draws what came back. It
 *  never shows who paid. Words: web/checkout (prefix ckd_). Acts cd:…; inputs cd:… */
import { copyFieldHtml } from "./copyfield.js";
import { CHECKOUT } from "./checkout.generated.js";
import { caCode, caCompare, caDomain, caFunnel, caPlanOk } from "./cart.js";
import type { CaEvery } from "./cartview.js";
import type { CaRow } from "./cart.js";
import { CD_KIND, clfAdd, clfAddP, clfAddR, clfAsk, clfCopyAsk, clfDoc, clfDrop, clfDropP, clfDropR, clfFill, clfHtml, clfOpenHtml, clfRulesAsk, clfRulesHtml } from "./cartlinkdesk.js";
import type { CdKind, CdPay, CdTold } from "./cartlinkdesk.js";
import { clDigits } from "./checkoutlink.js";
import type { ClPolicies, ClSetup } from "./checkoutlink.js";
import { noticeHtml } from "./errorbox.js";
import { deliverOutput } from "./outputs.js";
import type { OutputKind } from "./outputs.js";
import { planPreviewHtml } from "./placeholder.js";
import { qrSvg } from "./qr.js";

export interface CdLink { id: string; kind: CdKind; what: string; total: number | null; paid: number; state: "open" | "part_paid" | "paid" | "full" | "ended" | "stopped"; url: string; ends?: string; times?: { n: number; most: number } | null; setup?: ClSetup; copies?: { name: string }[]; history?: { day: string; what: string[] }[] }
export interface CdCode { text: string; off_bp: number | null; off: number | null; least: number; lastDay: string; most_uses: number | null; each_once: boolean; uses: number; ended: boolean }
export interface CdPlan { id: string; what: string; amount: number; every: CaEvery; trial: number; most: number; other?: { every: CaEvery; amount: number; most: number } | null; noWay?: boolean; free?: number; once?: { name: string; n: number }[]; buyers: number; next: string; over: number; open: boolean; url: string }
export interface CdData { links: CdLink[]; codes: CdCode[]; plans: CdPlan[]; page: CaRow; ways: CaRow[]; test: { a: { n: number; paid: number }; b: { n: number; paid: number } } | null; domain: { host: string; token: string; on: boolean; asked: boolean } | null; goods: { ref: string; name: string; price: number }[]; rules: ClPolicies; pays: Record<string, CdPay[]>; payWays: readonly string[]; has: { codes: boolean; plans: boolean; domain: boolean } }
/** What the seller asked for; the host sends it and gives the cloud's answer back. */
export type CdAsk = { what: "link"; kind: CdKind; about: string; amount: number | null; members: number | null; setup: ClSetup } | { what: "change"; id: string; about: string; amount: number | null; setup: ClSetup } | { what: "copy"; id: string; name: string } | { what: "restart"; id: string } | { what: "again"; id: string } | { what: "told"; id: string } | { what: "rules"; rules: ClPolicies } | { what: "stop"; id: string } | { what: "code"; rule: Omit<CdCode, "uses" | "ended"> } | { what: "end_code"; text: string } | { what: "plan"; about: string; amount: number; every: CdPlan["every"]; trial: number; most: number; other: CdPlan["other"] & object | null; noWay: boolean; once: { ref: string; name: string; price: number; n: number }[] } | { what: "close_plan"; id: string } | { what: "test" } | { what: "domain"; host: string } | { what: "check" };
export interface CdLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; icon: (id: string) => string; money: (minor: number) => string; num: (n: number, digits?: number) => string; parse: (text: string, currency?: string) => number | null; day: (iso: string) => string; hints: { amount: string; about: string; number: string }; wayName: (id: string) => string; online: boolean; typed: (minor: number, currency?: string) => string; /** other currencies a price may be set in by hand */ currencies: readonly { id: string; label: string }[]; decimals: number; lang: string; dir: "ltr" | "rtl" }

const CD_TABS = ["links", "codes", "plans", "figures", "rules", "address"] as const; export type CdTab = (typeof CD_TABS)[number];
const CD_TAB: Record<CdTab, string> = { links: "it_pay_links", codes: "ckd_codes", plans: "iv_subs", figures: "mkd_figures", rules: "ckd_l_rules", address: "gw_slug" };
const CD_STATE: Record<CdLink["state"], string> = { open: "ckd_open", part_paid: "of_state_part_paid", paid: "of_state_paid", full: "ckd_l_full", ended: "ct_st_terminated", stopped: "ag_state_stopped" };
const CD_STEP: Record<string, string> = { opened: "gr_ev_opened", went_on: "ckd_f_went", asked: "ckd_f_asked", paid: "of_state_paid" };
const CD_EVERY = ["week", "two_weeks", "month", "year"] as const, CD_OTHER: Partial<Record<CaEvery, CaEvery>> = { month: "year", year: "month" };

/** The record to add where the seller bought their domain, and whether it was looked for; also the Storefront's own address (ts/src/marketpublic.ts). */
export function cdRecordHtml(o: { t: CdLook["t"]; esc: CdLook["esc"] }, record: string, D: { host: string; token: string; asked: boolean }, check: string): string {
  const { t, esc } = o, row = (k: string, v: string): string => `<div class="kv"><dt>${esc(t(k))}</dt><dd dir="ltr" data-names="off">${esc(v)}</dd></div>`;
  return `<div class="card" data-item="cart_record"><p>${esc(t("ckd_d_how"))}</p><dl class="ms-fig">${row("of_col_type", "TXT")}</dl>${[["ppl_at_name", `${record}.${D.host}`], ["of_col_value", D.token]].map(([k, v]) => `<p class="sub">${esc(t(k!))}</p>${copyFieldHtml(t, { name: t(k!), value: v! })}`).join("")}${D.asked ? noticeHtml(t, { level: "info", text: t("ckd_d_not") }) : ""}<div class="ms-acts">${check}</div></div>`;
}

export class CartDesk {
  tab: CdTab = "links"; told: { level: "success" | "error" | "info"; text: string; how?: string; field?: string } | null = null; made = ""; open = ""; editing = ""; answers: { id: string; told: CdTold } | null = null;
  private adding = false; f: Record<string, string> = {}; private asking = "";
  constructor(readonly d: CdData) {}
  show(tab: CdTab, adding = false): void { this.tab = tab; this.told = null; this.made = ""; this.open = ""; this.editing = ""; this.answers = null; this.adding = adding; this.asking = ""; this.f = {}; }

  html(o: CdLook): string {
    const { t, esc } = o, tabs = `<div class="ms-tabs acl-scroll" role="group" aria-label="${esc(t("it_pay_links"))}" data-order="fixed" data-why="most_used" data-item="cart_tabs">${CD_TABS.map((x) => `<button type="button" class="pk-chip" data-item="cart_${x}" data-act="cd:tab:${x}" aria-pressed="${x === this.tab}">${esc(t(CD_TAB[x]))}</button>`).join("")}</div>`;
    const said = this.told && !this.told.field ? noticeHtml(t, { level: this.told.level, text: this.told.text, ...(this.told.how ? { how: this.told.how } : {}) } as Parameters<typeof noticeHtml>[1]) : "", off = o.online ? "" : noticeHtml(t, { level: "info", text: t("fd_go_online") });
    const body = this.tab === "links" ? this.links(o) : this.tab === "codes" ? this.codes(o) : this.tab === "plans" ? this.plans(o) : this.tab === "figures" ? this.figures(o) : this.tab === "rules" ? clfRulesHtml(this, o) : this.address(o);
    return `<div class="ms" data-item="cart_desk">${tabs}${said}${off}<div class="ms-body">${body}</div></div>`;
  }
  btn(o: CdLook, act: string, word: string, main = false, vars?: Record<string, string | number>): string { return `<button type="button" class="${main ? "primary inline" : "ghost inline"}" data-act="cd:${act}"${main ? " data-wait" : ""}${o.online ? "" : ` disabled data-why="${o.esc(o.t("fd_go_online"))}"`}><span>${o.esc(o.t(word, vars))}</span></button>`; }
  field(o: CdLook, k: string, word: string, hint: string, mode = "text", note = ""): string {
    const id = `cd_${k}`, bad = this.told?.field === k;
    return `<div class="ms-field"><label for="${id}">${o.esc(o.t(word))}</label><input class="text" id="${id}" data-in="cd:${k}" ${mode === "date" ? 'type="date"' : `inputmode="${mode}" placeholder="${o.esc(hint)}"`} autocomplete="off" value="${o.esc(this.f[k] ?? "")}"${bad ? ` aria-invalid="true" aria-describedby="${id}-msg"` : ""}>${note ? `<p class="sub">${o.esc(o.t(note))}</p>` : ""}${bad ? noticeHtml(o.t, { level: "error", text: this.told!.text, field: id, how: this.told!.how ?? "" }) : ""}</div>`;
  }
  /** The message of a part that is not one typing box. */
  why(o: CdLook, k: string): string { return this.told?.field === k ? noticeHtml(o.t, { level: "error", text: this.told.text, field: `cd_${k}`, how: this.told.how ?? "" }) : ""; }
  choose(o: CdLook, k: string, legend: string, items: readonly { id: string; word: string }[], on: string): string { return `<fieldset class="ms-choose" data-order="fixed" data-why="most_used"><legend>${o.esc(o.t(legend))}</legend>${items.map((x) => `<label><input type="radio" name="cd_${k}" data-act="toggle:cd:${k}:${x.id}"${x.id === on ? " checked" : ""}><span>${o.esc(o.t(x.word))}</span></label>`).join("")}</fieldset>`; }
  tick(o: CdLook, k: string, word: string): string { return `<fieldset class="ms-choose"><label><input type="checkbox" data-act="toggle:cd:${k}:${this.f[k] ? "" : "1"}"${this.f[k] ? " checked" : ""}><span>${o.esc(o.t(word))}</span></label></fieldset>`; }
  private form(o: CdLook, inner: string, act: string, word: string): string { return `<div class="card">${inner}<div class="ms-acts">${this.btn(o, act, word, true)}<button type="button" class="ghost inline" data-act="cd:never"><span>${o.esc(o.t("cancel"))}</span></button></div></div>`; }
  empty(o: CdLook): string { return `<div class="card ms-empty"><p><strong>${o.esc(o.t("state_empty_title"))}</strong></p></div>`; }
  /** A new link, once: its address to copy and its square code to show. */
  private link(o: CdLook, url: string): string { return `<div class="card" data-item="cart_made"><p>${o.esc(o.t("ckd_ready"))}</p>${copyFieldHtml(o.t, { name: o.t("it_pay_links"), value: url })}<div class="ol-qr">${qrSvg(url, o.t("it_pay_links"), o.esc)}</div></div>`; }
  private row(o: CdLook, name: string, lines: readonly string[], state: string, end = ""): string { return `<li><div class="rowbtn static ck-r"><span class="main"><span class="nm" data-names="off">${o.esc(name)}</span>${lines.filter(Boolean).map((x) => `<span class="sub">${o.esc(x)}</span>`).join("")}</span>${state ? `<span class="sub">${o.esc(o.t(state))}</span>` : ""}${end}</div></li>`; }
  private end(o: CdLook, act: string, word: string, name: string, offline = false): string { return `<button type="button" class="ghost inline" data-act="cd:${act}" aria-label="${o.esc(`${o.t(word)}: ${name}`)}"${offline || o.online ? "" : " disabled"}><span>${o.esc(o.t(word))}</span></button>`; }

  private links(o: CdLook): string {
    if (this.editing) return this.form(o, clfHtml(this, o), "make", "save"); const seen = this.open ? this.d.links.find((x) => x.id === this.open) : null; if (seen) return clfOpenHtml(this, o, seen);
    const top = this.made ? this.link(o, this.made) : this.adding ? this.form(o, clfHtml(this, o), "make", "ckd_make") : `<div class="ms-acts">${this.btn(o, "new", "ckd_new_link", true)}</div>`;
    const list = this.d.links.map((x) => { const live = x.state === "open" || x.state === "part_paid"; return this.row(o, x.what, [`${o.t(CD_KIND[x.kind])}${x.total === null ? "" : ` · ${o.money(x.total)}`}`, x.paid ? `${o.t("ck_paid")}: ${o.money(x.paid)}` : "", x.times ? `${o.t("ckd_l_used")}: ${o.num(x.times.n)} / ${o.num(x.times.most)}` : "", live && x.ends ? o.t("ckd_l_open_to", { date: o.day(x.ends) }) : ""], CD_STATE[x.state], `<span class="ck-ends">${this.end(o, `open:${x.id}`, "ck_open", x.what, true)}${live ? this.end(o, `stop:${x.id}`, "ag_stop", x.what) : ""}</span>`); }).join("");
    return `${top}${list ? `<ul class="list card" data-order="fixed" data-why="time_size">${list}</ul>` : this.empty(o)}`;
  }
  private codes(o: CdLook): string {
    if (!this.d.has.codes) return planPreviewHtml(o.t, "ckd_higher", "ckd_codes");
    const by = this.f["by"] ?? "share", top = this.adding ? this.form(o, `${this.field(o, "code", "ck_c_code", "SAVE10")}${this.choose(o, "by", "ckd_off", [{ id: "share", word: "ckd_share" }, { id: "amount", word: "amount" }], by)}${this.field(o, "off", by === "share" ? "ckd_share" : "amount", by === "share" ? o.hints.number : o.hints.amount, "decimal")}${this.field(o, "least", "ckd_least", o.hints.amount, "decimal", "ckd_optional")}${this.field(o, "last", "ckd_last", "", "date", "ckd_optional")}${this.field(o, "uses", "ckd_most", "100", "numeric", "ckd_optional")}${this.tick(o, "once", "ckd_once")}`, "code", "save") : `<div class="ms-acts">${this.btn(o, "new", "ckd_new_code", true)}</div>`;
    const list = this.d.codes.map((c) => this.row(o, c.text, [`−${c.off_bp !== null ? new Intl.NumberFormat(o.lang, { style: "percent", maximumFractionDigits: 2 }).format(c.off_bp / 10000) : o.money(c.off ?? 0)}${c.least ? ` · ${o.t("ckd_least")}: ${o.money(c.least)}` : ""}`, `${o.t("ckd_uses", { n: o.num(c.uses) })}${c.most_uses ? ` / ${o.num(c.most_uses)}` : ""}${c.lastDay ? ` · ${o.t("ckd_last")}: ${o.day(c.lastDay)}` : ""}${c.each_once ? ` · ${o.t("ckd_once")}` : ""}`], c.ended ? "ct_st_terminated" : "on", c.ended ? "" : this.end(o, `endcode:${c.text}`, "ag_stop", c.text))).join("");
    return `${top}${list ? `<ul class="list card" data-order="fixed" data-why="time_size">${list}</ul>` : this.empty(o)}`;
  }
  private plans(o: CdLook): string {
    if (!this.d.has.plans) return planPreviewHtml(o.t, "ckd_higher", "iv_subs");
    const every = this.f["every"] ?? "month", top = this.made ? this.link(o, this.made) : this.adding ? this.form(o, `${this.field(o, "about", "ckd_for", o.hints.about)}${this.field(o, "amount", "price", o.hints.amount, "decimal")}${this.choose(o, "every", "gl_f_every", CD_EVERY.map((e) => ({ id: e, word: `ck_c_every_${e}` })), every)}${this.field(o, "trial", "ckd_free", "14", "numeric")}${this.field(o, "most", "ckd_highest", o.hints.amount, "decimal", "ckd_highest_note")}${CD_OTHER[every as CaEvery] ? this.field(o, "other", every === "month" ? "ckd_p_year" : "ckd_p_month", o.hints.amount, "decimal", "ckd_p_both") : ""}${this.tick(o, "noway", "ckd_p_noway")}<p class="sub">${o.esc(o.t("ckd_p_noway_note"))}</p>${this.d.goods.length ? `<fieldset class="ms-choose" data-order="fixed" data-why="most_used"><legend>${o.esc(o.t("ckd_p_once"))}</legend>${this.d.goods.map((g, i) => `<label><input type="checkbox" data-act="toggle:cd:o_${i}:${this.f[`o_${i}`] ? "" : "1"}"${this.f[`o_${i}`] ? " checked" : ""}><span data-names="off">${o.esc(`${g.name} · ${o.money(g.price)}`)}</span></label>${this.f[`o_${i}`] ? this.field(o, `on_${i}`, "of_quantity", o.num(1), "numeric") : ""}`).join("")}</fieldset>` : ""}`, "plan", "ckd_make") : `<div class="ms-acts">${this.btn(o, "new", "ckd_new_plan", true)}</div>`;
    const list = this.d.plans.map((p) => `${this.row(o, p.what, [`${o.money(p.amount)} · ${o.t(`ck_c_every_${p.every}`)}`, p.other ? `${o.money(p.other.amount)} · ${o.t(`ck_c_every_${p.other.every}`)}` : "", p.noWay ? o.t("ckd_p_noway") : "", p.once?.length ? `${o.t("ckd_p_once")}: ${p.once.map((x) => `${x.name} × ${o.num(x.n)}`).join(", ")}` : "", p.free ? o.t("ckd_p_infree", { n: o.num(p.free) }) : "", `${o.t("ckd_buyers", { n: o.num(p.buyers) })}${p.next ? ` · ${o.t("ckd_next", { date: o.day(p.next) })}` : ""}`, p.over ? o.t("ckd_over", { n: o.num(p.over) }) : ""], p.open ? "ckd_open" : "ckd_closed", p.open ? this.end(o, `close:${p.id}`, "ckd_close", p.what) : "")}`).join("");
    return `${top}${list ? `<ul class="list card" data-order="fixed" data-why="time_size">${list}</ul>` : this.empty(o)}`;
  }
  private figures(o: CdLook): string {
    const { t, esc } = o, page = caFunnel([this.d.page]).rows[0], ways = caFunnel(this.d.ways), T = this.d.test, L = CHECKOUT.cart.layout_test, tenth = (n: number): string => o.num(n / 10, n % 10 ? 1 : 0);
    const bars = page ? `<h2>${esc(t("ckd_f_28"))}</h2><ul class="ck-bars" role="list" data-order="fixed" data-why="steps">${CHECKOUT.cart.figures.steps.map((s) => `<li><span class="kv"><span>${esc(t(CD_STEP[s]!))}</span><strong>${esc(o.num(page[s]))}</strong></span><span class="ck-bar" aria-hidden="true"><i style="inline-size:${Math.round((100 * page[s]) / Math.max(1, page.opened))}%"></i></span></li>`).join("")}</ul><p>${esc(t("ckd_f_of", { n: tenth(page.paid_of_100) }))}</p>${page.lost_at ? `<p class="sub">${esc(t("ckd_f_lost", { step: t(CD_STEP[page.lost_at]!) }))}</p>` : ""}` : `<p>${esc(t("ckd_f_hidden"))}</p>`;
    const by = ways.rows.length ? `<div class="card"><h2>${esc(t("ckd_f_ways"))}</h2><ul class="ms-lines" role="list" data-order="fixed" data-why="most_used">${[...ways.rows].sort((a, b) => b.opened - a.opened).map((w) => `<li class="kv"><span data-names="off">${esc(o.wayName(w.key))}</span><strong>${esc(t("ckd_f_of", { n: tenth(w.paid_of_100) }))}</strong></li>`).join("")}</ul>${ways.hidden ? `<p class="sub">${esc(t("ckd_f_hidden"))}</p>` : ""}</div>` : "";
    const r = T ? caCompare(T.a, T.b) : null, said = r === "too_few" ? t("ckd_t_few", { n: o.num(L.least_each) }) : r === "no_difference" ? t("ppl_sv_diff_no_difference") : r ? t("ckd_t_win", { x: r.toUpperCase() }) : "";
    const test = `<div class="card" data-item="cart_test"><h2>${esc(t("ckd_t_title"))}</h2><p class="sub">${esc(t("ckd_t_how"))}</p>${T ? `<ul class="ms-lines" role="list" data-order="fixed" data-why="numbered">${L.layouts.map((k) => `<li class="kv"><span>${esc(t("ckd_t_layout", { x: k.toUpperCase() }))}: ${esc(t(k === "a" ? "ckd_t_a" : "ckd_t_b"))}</span><strong>${esc(`${o.num(T[k].paid)} / ${o.num(T[k].n)}`)}</strong></li>`).join("")}</ul>${noticeHtml(t, { level: r === "a" || r === "b" ? "success" : "info", text: said })}` : `<div class="ms-acts">${this.btn(o, "test", "ckd_t_start")}</div>`}</div>`;
    return `<div class="card">${bars}</div>${by}${test}`;
  }
  private address(o: CdLook): string {
    const { t, esc } = o, D = this.d.domain, now = `<div class="card"><p class="sub">${esc(t("ckd_d_now"))}</p><p class="ck-url" dir="ltr" data-names="off">${esc(D?.on ? `${D.host}${CHECKOUT.link.path}` : `pay.lynkomni.com${CHECKOUT.link.path}`)}</p>${D?.on ? `<p class="sub">${esc(t("ckd_d_pay"))}</p>` : ""}</div>`;
    const look = `<div class="card"><h2>${esc(t("bd_title"))}</h2><p class="sub">${esc(t("ckd_look"))}</p><div class="ms-acts"><button type="button" class="ghost inline" data-act="view:brand"><span>${esc(t("bd_title"))}</span></button></div></div>`;
    if (!this.d.has.domain) return `${now}${planPreviewHtml(t, "ckd_higher", "gw_slug")}${look}`;
    const rec = D && !D.on ? cdRecordHtml(o, CHECKOUT.cart.domain.record, D, this.btn(o, "check", "ckd_d_check", true)) : "";
    const ask = D ? "" : `<div class="card">${this.field(o, "host", "gw_slug", "pay.yourshop.example", "url")}<div class="ms-acts">${this.btn(o, "domain", "save", true)}</div></div>`;
    return `${now}${D?.on ? noticeHtml(t, { level: "success", text: t("ckd_d_on") }) : ""}${rec}${ask}${look}`;
  }

  input(k: string, v: string): void { this.f[k] = v; }
  bad(o: CdLook, field: string, text: string, how: string): null { this.told = { level: "error", text: o.t(text), how: o.t(how, { tab: o.t("ckd_l_rules") }), field }; return null; }
  money(o: CdLook, k: string): number | null { const x = (this.f[k] ?? "").trim() ? o.parse(this.f[k]!) : null; return x !== null && x > 0 ? x : null; }
  /** Handles one act; what the cloud must do comes back as an ask. */
  act(a: string, o: CdLook): CdAsk | null {
    const [k = "", v = "", x = ""] = a.split(":"); this.told = null;
    if (k === "tab") { this.show(v as CdTab); return null; } if (k === "new") { this.show(this.tab, true); return null; } if (k === "never") { const at = this.editing; this.show(this.tab); this.open = at; return null; }
    if (k === "open") { this.made = ""; this.answers = null; this.open = v; return null; } if (k === "shut") { this.show("links"); return null; } if (k === "more") { this.f["more"] = this.f["more"] ? "" : "1"; return null; } if (k === "change") { const x = this.d.links.find((y) => y.id === v); if (x) { this.editing = v; this.made = ""; clfFill(this, o, x); } return null; } if (k === "out") { const x = this.d.links.find((y) => y.id === this.open); if (x) void deliverOutput(clfDoc(this, o, x), v as OutputKind); return null; } if (k === "addp") { clfAddP(this, o); return null; } if (k === "dropp") { clfDropP(this, Number(v)); return null; } if (k === "addr") { clfAddR(this); return null; } if (k === "dropr") { clfDropR(this, Number(v)); return null; } if (k === "addq") { clfAdd(this); return null; } if (k === "dropq") { clfDrop(this, Number(v)); return null; }
    if (k === "kind" || k === "by" || k === "every" || k === "once" || k === "agree" || k === "bill" || k === "noway" || /^o_\d+$/.test(k) || /^w_/.test(k) || /^r\d_kind$/.test(k) || /^g_\d+$/.test(k) || /^q\d_(kind|must)$/.test(k)) { this.f[k] = v; return null; } void x; if (!o.online) return null;
    if (k === "restart") return { what: "restart", id: v }; if (k === "copy") return clfCopyAsk(this, o, v); if (k === "again") return { what: "again", id: v }; if (k === "told") return { what: "told", id: v }; if (k === "rules") return clfRulesAsk(this, o); if (k === "make") return clfAsk(this, o);
    if (k === "stop") return { what: "stop", id: v }; if (k === "endcode") return { what: "end_code", text: v }; if (k === "close") return { what: "close_plan", id: v }; if (k === "test") return { what: "test" }; if (k === "check") return { what: "check" };
    const about = (this.f["about"] ?? "").trim();
    if (k === "code") {
      const text = caCode(this.f["code"]), share = this.f["by"] !== "amount", raw = (this.f["off"] ?? "").trim().replace(",", "."), bp = /^\d{1,3}(\.\d{1,2})?$/.test(raw) ? Math.round(Number(raw) * 100) : 0, off = share ? null : this.money(o, "off"), least = (this.f["least"] ?? "").trim(), uses = (this.f["uses"] ?? "").trim();
      if (!text) return this.bad(o, "code", "ckd_e_code", "ckd_e_code_how"); if (this.d.codes.some((c) => c.text === text && !c.ended)) return this.bad(o, "code", "ckd_e_same", "ckd_e_code_how");
      if (share ? bp < 1 || bp > 10000 : off === null) return this.bad(o, "off", "ck_e_bad_amount", share ? "ckd_e_share_how" : "ck_e_bad_how"); if (least && this.money(o, "least") === null) return this.bad(o, "least", "ck_e_bad_amount", "ck_e_bad_how"); if (uses && !/^[1-9]\d{0,8}$/.test(uses)) return this.bad(o, "uses", "ckd_e_whole", "ck_e_bad_how");
      return { what: "code", rule: { text, off_bp: share ? bp : null, off, least: least ? this.money(o, "least")! : 0, lastDay: this.f["last"] ?? "", most_uses: uses ? Number(uses) : null, each_once: !!this.f["once"] } };
    }
    if (k === "plan") {
      const amount = this.money(o, "amount"), most = (this.f["most"] ?? "").trim() ? this.money(o, "most") : amount, every = (this.f["every"] ?? "month") as CdPlan["every"], raw = (this.f["trial"] ?? "").trim(), trial = /^\d{0,3}$/.test(raw) ? Number(raw || 0) : -1;
      if (!about) return this.bad(o, "about", "mk_need", "ckd_e_about"); if (amount === null) return this.bad(o, "amount", "ck_e_bad_amount", "ck_e_bad_how"); if (most === null) return this.bad(o, "most", "ck_e_bad_amount", "ck_e_bad_how");
      const why = caPlanOk(every, trial, amount, most); if (why === "trial") return this.bad(o, "trial", "ckd_e_whole", "ckd_e_trial_how"); if (why) return this.bad(o, "most", "ckd_e_most", "ckd_e_most_how"); 
      const raw2 = CD_OTHER[every] ? (this.f["other"] ?? "").trim() : "", two = raw2 ? this.money(o, "other") : null; if (raw2 && two === null) return this.bad(o, "other", "ck_e_bad_amount", "ck_e_bad_how"); const other = two === null ? null : { every: CD_OTHER[every]!, amount: two, most: two };
      if (this.f["noway"] && !trial) return this.bad(o, "trial", "mk_need", "ck_l_needed");
      const once = this.d.goods.flatMap((g, i) => (this.f[`o_${i}`] ? [{ ref: g.ref, name: g.name, price: g.price, n: Number(clDigits((this.f[`on_${i}`] ?? "").trim() || "1")) }] : [])), wrong = this.d.goods.findIndex((_g, i) => !!this.f[`o_${i}`] && !/^[1-9]\d{0,2}$/.test(clDigits((this.f[`on_${i}`] ?? "").trim() || "1"))); if (once.length > CHECKOUT.cart.plan.once_most) return this.bad(o, "about", "ck_l_long", "ck_l_long_how"); if (wrong >= 0) return this.bad(o, `on_${wrong}`, "ckd_e_whole", "fd_type_again");
      return { what: "plan", about, amount, every, trial, most, other, noWay: !!this.f["noway"], once };
    }
    if (k === "domain") { const host = caDomain(this.f["host"]); return host ? { what: "domain", host } : this.bad(o, "host", "ckd_e_host", "ckd_e_host_how"); }
    return null;
  }
}
