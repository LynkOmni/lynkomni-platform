/** The seller's form for a payment link and what comes back from it (LynkCart options, piece 1): goods from the shop, a shared sum, an open
 *  amount, what the buyer is asked, the limits, the words after paying, the shop's own terms, and each payment with what the buyer told.
 *  Part of ts/src/cartdesk.ts, on the rules of ts/src/checkoutlink.ts; the cloud (services/checkout_links.py) checks all of it again.
 *  Words: web/checkout (prefix ckd_l_). */
import { CHECKOUT } from "./checkout.generated.js";
import { clButton, clDigits, clSetupProblems, clPoliciesProblems } from "./checkoutlink.js";
import type { ClButton, ClPolicies, ClQuestion, ClSetup } from "./checkoutlink.js";
import type { CartDesk, CdAsk, CdLink, CdLook } from "./cartdesk.js";
import { copyFieldHtml } from "./copyfield.js";
import { noticeHtml } from "./errorbox.js";
import { qrSvg } from "./qr.js";

export type CdKind = "pay_link" | "sale" | "collect" | "donation";
export interface CdPay { id: string; amount: number; state: "asked" | "confirmed" | "failed"; day: string; lines: readonly { name: string; n: number }[]; told: boolean; terms: boolean }
export type CdTold = Partial<Record<"name" | "email" | "phone" | "company" | "tax" | "address" | "country", string>> & { answers?: readonly (readonly [string, string])[] };
export const CD_KIND: Record<CdKind, string> = { pay_link: "ck_k_pay_link", sale: "ckd_l_k_sale", collect: "ck_k_collect", donation: "ck_k_donation" };
const DS = CHECKOUT.setup, DS_ASK = { email: "ck_l_email", name: "ck_l_name", company: "ck_l_company", phone: "ck_l_phone", address: "ck_l_address" } as const, DS_WAY = { off: "ckd_l_off", may: "ckd_l_may", must: "ckd_l_must" } as const;
const DS_Q = { text: "ckd_l_q_text", number: "ckd_l_q_number", choice: "ckd_l_q_choice" } as const, DS_BUTTON: Record<ClButton, string> = { pay: "ck_continue", book: "ck_l_book", order: "ck_l_order", donate: "ck_l_donate" };
const DS_TOLD = { name: "ck_l_name", email: "ck_l_email", phone: "ck_l_phone", company: "ck_l_company", tax: "ck_l_tax", address: "ck_l_address", country: "ck_l_country" } as const;
/** A problem's words and how to put it right, by where and why. */
function dsSay(where: string, why: string): [string, string] {
  if (where.startsWith("q:")) return why === "choices" ? ["ckd_l_e_choices", "ckd_l_choices"] : why === "long" ? ["ck_l_long", "ck_l_long_how"] : ["mk_need", "ck_l_needed"];
  return where === "goods" ? why === "number" ? ["ckd_e_whole", "ck_e_bad_how"] : ["ck_l_none", "ck_l_needed"] : where === "page" ? ["ckd_e_host", "ckd_l_e_page_how"] : where === "times" || where === "days" || where === "members" ? ["ckd_e_whole", where === "days" ? "ckd_l_days_note" : where === "members" ? "ckd_l_e_people" : "ck_e_bad_how"] : why === "below" || why === "outside" ? ["ckd_e_most", "ckd_e_most_how"] : why === "long" ? ["ck_l_long", "ck_l_long_how"] : ["ck_e_bad_amount", "ck_e_bad_how"];
}
const dsN = (d: CartDesk): number => Number(d.f["qn"] ?? 0);
const dsSelect = (o: CdLook, k: string, word: string, items: readonly { id: string; label: string }[], on: string): string => `<div class="ms-field"><label for="cd_${k}">${o.esc(o.t(word))}</label><select id="cd_${k}" data-in="cd:${k}">${items.map((x) => `<option value="${x.id}"${x.id === on ? " selected" : ""}>${o.esc(x.label)}</option>`).join("")}</select></div>`;
const dsArea = (d: CartDesk, o: CdLook, k: string, word: string, hint: string, max: number, rows = 3): string => `<div class="ms-field"><label for="cd_${k}">${o.esc(o.t(word))}</label><textarea id="cd_${k}" data-in="cd:${k}" data-draft="cd:${k}" rows="${rows}" maxlength="${max}" placeholder="${o.esc(hint.includes("@") ? hint : o.t(hint))}"${d.told?.field === k ? ' aria-invalid="true"' : ""}>${o.esc(d.f[k] ?? "")}</textarea>${d.why(o, k)}</div>`;

export function clfHtml(d: CartDesk, o: CdLook): string {
  const { t, esc } = o, f = d.f, kind = (f["kind"] ?? "pay_link") as CdKind, many = CHECKOUT.kinds[kind].payers === "many", L = DS.longest;
  const goods = kind !== "sale" ? "" : `<fieldset class="ms-choose ck-pickgoods" data-order="fixed" data-why="most_used"><legend>${esc(t("ck_c_goods"))}</legend>${d.d.goods.slice(0, DS.most_goods).map((g, i) => `<div class="ck-pg"><label><input type="checkbox" data-act="toggle:cd:g_${i}:${f[`g_${i}`] ? "" : "1"}"${f[`g_${i}`] ? " checked" : ""}><span><span data-names="off">${esc(g.name)}</span> · ${esc(o.money(g.price))}</span></label>${f[`g_${i}`] ? `<div class="ck-two">${d.field(o, `gl_${i}`, "ckd_l_least_n", o.num(0), "numeric")}${d.field(o, `gm_${i}`, "ckd_l_most_n", o.num(DS.most_of_one), "numeric")}</div>` : ""}</div>`).join("")}</fieldset>${d.why(o, "goods")}`;
  const amount = kind === "pay_link" || kind === "collect" ? d.field(o, "amount", "amount", o.hints.amount, "decimal") : "", people = kind === "collect" ? d.field(o, "members", "ckd_l_people", o.num(5), "numeric", "ckd_l_people_note") : "";
  const open = kind === "donation" ? `<div class="ck-two">${d.field(o, "least", "ckd_l_least", o.hints.amount, "decimal", "ckd_optional")}${d.field(o, "most", "ckd_l_largest", o.hints.amount, "decimal", "ckd_optional")}</div>` : "";
  const asks = `<fieldset class="ck-set"><legend>${esc(t("ckd_l_ask"))}</legend><p class="sub">${esc(t("ckd_l_ask_note"))}</p>${DS.asks.map((k) => dsSelect(o, `ask_${k}`, DS_ASK[k], DS.ask_ways.map((w) => ({ id: w, label: t(DS_WAY[w]) })), f[`ask_${k}`] ?? "off")).join("")}</fieldset>`;
  const q = (n: number): string => { const qk = (f[`q${n}_kind`] ?? "text") as keyof typeof DS_Q; return `<div class="card ck-q">${d.field(o, `q${n}_text`, "ckd_l_question", t("ck_l_eg_card"))}${d.choose(o, `q${n}_kind`, "ckd_l_q_kind", DS.questions.kinds.map((x) => ({ id: x, word: DS_Q[x] })), qk)}${qk === "choice" ? dsArea(d, o, `q${n}_choices`, "ckd_l_choices", "ck_l_eg_morning", 1500, 4) : ""}${d.tick(o, `q${n}_must`, "ckd_l_q_must")}<div class="ms-acts"><button type="button" class="ghost inline" data-act="cd:dropq:${n}"><span>${esc(t("ck_c_remove"))}</span></button></div></div>`; };
  const questions = `<fieldset class="ck-set"><legend>${esc(t("ckd_l_questions"))}</legend>${Array.from({ length: dsN(d) }, (_, n) => q(n)).join("")}${dsN(d) < DS.questions.most ? `<div class="ms-acts"><button type="button" class="ghost inline" data-act="cd:addq"><span>${esc(t("ckd_l_add_q"))}</span></button></div>` : ""}</fieldset>`;
  const words = kind === "collect" ? "" : dsSelect(o, "button", "ckd_l_button", DS.button_words.map((b) => ({ id: b, label: t(DS_BUTTON[b]) })), f["button"] ?? clButton(kind, {}));
  const more = `<button type="button" class="ghost inline ck-more" data-act="cd:more" aria-expanded="${!!f["more"]}"><span>${esc(t("ckd_l_more"))}</span></button>${f["more"] ? `<div class="ck-moreset">${asks}${questions}${many ? d.field(o, "times", "ckd_l_times", o.num(100), "numeric", "ckd_optional") : ""}${d.field(o, "days", "ckd_l_days", o.num(CHECKOUT.link.default_days), "numeric", "ckd_l_days_note")}${words}${d.tick(o, "agree", "ckd_l_agree")}${d.why(o, "agree")}${dsArea(d, o, "after", "ckd_l_after", "ck_l_eg_after", L.after)}${d.field(o, "page", "ckd_l_page", "https://yourshop.example/thanks", "url", "ckd_l_page_note")}${dsArea(d, o, "closed", "ckd_l_closed", "ck_l_eg_closed", L.closed, 2)}</div>` : ""}`;
  return `${d.choose(o, "kind", "of_col_type", (["pay_link", "sale", "collect", "donation"] as const).map((id) => ({ id, word: CD_KIND[id] })), kind)}${d.field(o, "about", "ckd_for", o.hints.about)}${goods}${amount}${people}${open}${more}`;
}
/** What was typed as the cloud takes it, or null with the message on its field. */
export function clfAsk(d: CartDesk, o: CdLook): CdAsk | null {
  const f = d.f, kind = (f["kind"] ?? "pay_link") as CdKind, about = (f["about"] ?? "").trim(), has = (k: string): boolean => !!(f[k] ?? "").trim(), whole = (k: string): number | null => { const x = clDigits((f[k] ?? "").trim()); return !x ? null : /^\d{1,9}$/.test(x) ? Number(x) : -1; }, sum = (k: string): number | null => (has(k) ? o.parse(f[k]!) ?? -1 : null);
  if (!about) return d.bad(o, "about", "mk_need", "ckd_e_about");
  const amount = kind === "pay_link" || kind === "collect" ? d.money(o, "amount") : null; if ((kind === "pay_link" || kind === "collect") && amount === null) return d.bad(o, "amount", "ck_e_bad_amount", "ck_e_bad_how");
  const members = kind === "collect" ? whole("members") : null; if (kind === "collect" && (members === null || members < CHECKOUT.collect.least_members || members > CHECKOUT.collect.most_members)) return d.bad(o, "members", "ckd_e_whole", "ckd_l_e_people");
  const goods = d.d.goods.map((g, i) => ({ g, i })).filter((x) => f[`g_${x.i}`]).map(({ g, i }) => ({ ref: g.ref, name: g.name, price: g.price, least: whole(`gl_${i}`) ?? 0, most: whole(`gm_${i}`) ?? DS.most_of_one }));
  const questions: ClQuestion[] = Array.from({ length: dsN(d) }, (_, n) => ({ text: (f[`q${n}_text`] ?? "").trim(), kind: f[`q${n}_kind`] ?? "text", must: !!f[`q${n}_must`], ...(f[`q${n}_kind`] === "choice" ? { choices: (f[`q${n}_choices`] ?? "").split("\n").map((c) => c.trim()).filter(Boolean) } : {}) }));
  const setup: ClSetup = { ...(kind === "sale" ? { goods } : {}), ...(kind === "donation" ? { least: sum("least"), most: sum("most") } : {}), asks: Object.fromEntries(DS.asks.map((k) => [k, f[`ask_${k}`] ?? "off"])), questions, times: whole("times"), days: whole("days"), after: f["after"] ?? "", closed: f["closed"] ?? "", page: (f["page"] ?? "").trim(), button: kind === "collect" ? null : (f["button"] as ClButton | undefined) ?? null, agree: !!f["agree"] };
  if (setup.agree && !(d.d.rules.terms ?? "").trim()) return d.bad(o, "agree", "mk_need", "ckd_l_e_no_terms");
  const first = clSetupProblems(kind, setup)[0];
  if (first) { const [where, why] = first, q = /^q:(\d)$/.exec(where), [a, b] = dsSay(where, why); if (where !== "goods" && where !== "least" && where !== "most") f["more"] = "1"; return d.bad(o, q ? `q${q[1]}_${why === "choices" ? "choices" : "text"}` : where, a, b); }
  return { what: "link", kind, about, amount, members, setup };
}
/** One link opened: its address again, and every payment with what the buyer told, opened one at a time. */
export function clfOpenHtml(d: CartDesk, o: CdLook, x: CdLink): string {
  const { t, esc } = o, live = x.state === "open" || x.state === "part_paid", pays = d.d.pays[x.id] ?? [], st = { asked: "ckd_l_waiting", confirmed: "of_state_paid", failed: "ckd_l_failed" } as const;
  const made = d.made ? `${copyFieldHtml(t, { name: t("it_pay_links"), value: d.made })}<div class="ol-qr">${qrSvg(d.made, t("it_pay_links"), esc)}</div>` : live ? `<div class="ms-acts">${d.btn(o, `again:${x.id}`, "ckd_l_show", true)}</div>` : "";
  const told = (p: CdPay): string => { const T = d.answers?.id === p.id ? d.answers.told : null; return !p.told ? "" : !T ? `<button type="button" class="ghost inline" data-act="cd:told:${esc(p.id)}"${o.online ? "" : " disabled"}><span>${esc(t("ckd_l_told"))}</span></button>` : `<dl class="ms-fig ck-told">${(Object.keys(DS_TOLD) as (keyof typeof DS_TOLD)[]).filter((k) => T[k]).map((k) => `<div class="kv"><dt>${esc(t(DS_TOLD[k]))}</dt><dd data-names="off">${esc(T[k]!)}</dd></div>`).join("")}${(T.answers ?? []).map(([a, b]) => `<div class="kv"><dt data-names="off">${esc(a)}</dt><dd data-names="off">${esc(b)}</dd></div>`).join("")}</dl>`; };
  const list = pays.map((p) => `<li><div class="rowbtn static ck-r"><span class="main"><span class="nm">${esc(o.money(p.amount))}</span><span class="sub">${esc(o.day(p.day))}</span>${p.lines.map((l) => `<span class="sub">${esc(o.num(l.n))} × <span data-names="off">${esc(l.name)}</span></span>`).join("")}${p.terms ? `<span class="sub">${esc(t("ckd_l_agreed"))}</span>` : ""}</span><span class="sub">${esc(t(st[p.state]))}</span></div>${told(p)}</li>`).join("");
  return `<div class="card" data-item="cart_open"><button type="button" class="ghost inline" data-act="cd:shut"><span>${esc(t("back"))}</span></button><h2 data-names="off">${esc(x.what)}</h2><p class="sub">${esc(t(CD_KIND[x.kind]))}${x.total === null ? "" : ` · ${esc(o.money(x.total))}`}</p>${made}</div><h2>${esc(t("ckd_l_payments"))}</h2>${list ? `<ul class="list card ck-pays" data-order="fixed" data-why="time_size">${list}</ul>${pays.some((p) => p.told) ? `<p class="sub">${esc(t("ckd_l_told_note", { n: o.num(DS.keep_days) }))}</p>` : ""}` : d.empty(o)}`;
}
/** The shop's own terms, return rules and how buyers reach it: once, for all its links. */
export function clfRulesHtml(d: CartDesk, o: CdLook): string {
  const L = DS.longest; for (const k of ["terms", "returns", "reach"] as const) d.f[`r_${k}`] ??= d.d.rules[k] ?? "";
  return `<div class="card" data-item="cart_rules"><p class="sub">${o.esc(o.t("ckd_l_rules_note"))}</p>${dsArea(d, o, "r_terms", "ckd_l_terms", "ck_l_eg_terms", L.terms, 6)}${dsArea(d, o, "r_returns", "ckd_l_returns", "ck_l_eg_returns", L.returns)}${dsArea(d, o, "r_reach", "ckd_l_reach", "hello@yourshop.example", L.reach, 2)}<div class="ms-acts">${d.btn(o, "rules", "save", true)}</div></div>`;
}
export function clfRulesAsk(d: CartDesk, o: CdLook): CdAsk | null {
  const rules: ClPolicies = { terms: (d.f["r_terms"] ?? "").trim(), returns: (d.f["r_returns"] ?? "").trim(), reach: (d.f["r_reach"] ?? "").trim() }, bad = clPoliciesProblems(rules)[0]; return bad ? d.bad(o, `r_${bad[0]}`, "ck_l_long", "ck_l_long_how") : { what: "rules", rules };
}
/** A question taken off: the ones after it move up. */
export function clfDrop(d: CartDesk, n: number): void {
  const all = dsN(d), K = ["text", "kind", "must", "choices"]; for (let i = n; i < all; i++) for (const k of K) { const next = d.f[`q${i + 1}_${k}`]; if (i + 1 < all && next !== undefined) d.f[`q${i}_${k}`] = next; else delete d.f[`q${i}_${k}`]; } d.f["qn"] = String(Math.max(0, all - 1));
}
export const clfAdd = (d: CartDesk): void => { d.f["qn"] = String(Math.min(DS.questions.most, dsN(d) + 1)); };
