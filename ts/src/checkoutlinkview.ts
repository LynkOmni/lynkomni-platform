/** The part of a pay link's page that the seller set (LynkCart options, piece 1): goods with their numbers, an amount between a least and a
 *  most, the details and questions with the reason beside each, the shop's own terms, and its words after paying. Drawn only here from
 *  ts/src/checkoutlink.ts; the host keeps what is typed and the cloud works everything out again. Words: web/checkout (prefix ck_l_). Acts
 *  ck:l:…; inputs data-in="ck:l:…". */
import type { CaPromo } from "./cart.js";
import { clAnswerProblems, clAsked, clOrderTotal, clRange } from "./checkoutlink.js";
import type { ClAnswers, ClButton, ClGood, ClOrder, ClPolicies, ClProblem, ClSetup } from "./checkoutlink.js";
import type { CkLook } from "./checkoutview.js";
import { emailFieldHtml } from "./emailfield.js";
import { noticeHtml } from "./errorbox.js";
import { phoneFieldHtml } from "./fields.js";
import type { FieldCtx } from "./fields.js";
import { outLinkHtml } from "./outlink.js";

export interface ClView {
  setup: ClSetup; button: ClButton; policies: ClPolicies; closed: string; countries: readonly { code: string; name: string }[]; picked: Record<string, number>; answers: ClAnswers & { phoneCountry?: string; phoneDigits?: string };
  tried: boolean; num: (n: number) => string; fields: FieldCtx; newTerms?: boolean; short?: string;
  /** the name of the way chosen, the day it comes, the code in use, and whether this buyer asked to be reminded */
  receive?: string; day?: (daysFromNow: number) => string; code?: { typed: string; on: string; promo: CaPromo | null; refused: string }; reminded?: boolean; remindBad?: boolean;
}
/** The whole sum as the page shows it; the cloud works it out again. */
export const clSum = (v: ClView): ClOrder | null => clOrderTotal(v.setup.goods ?? [], v.picked, v.code?.promo ?? null, (v.setup.receive ?? []).find((r) => r.name === v.receive) ?? null);
export const CL_BUTTON: Record<ClButton, string> = { pay: "ck_continue", book: "ck_l_book", order: "ck_l_order", donate: "ck_l_donate" };
export const clHasTerms = (v: ClView): boolean => !!v.policies.terms && !!v.setup.agree;
/** What the buyer still has to fill in or put right before going on. */
export const clOpen = (v: ClView): ClProblem[] => [...(v.setup.goods && !clSum(v) ? [["goods", "number"] as ClProblem] : []), ...(v.setup.receive?.length && !v.setup.receive.some((r) => r.name === v.receive) ? [["receive", "missing"] as ClProblem] : []), ...clAnswerProblems(clAsked(v.setup, v.receive ?? ""), v.answers, clHasTerms(v), (v.setup.asks?.["address"] ?? "off") === "off" ? null : v.countries.map((c) => c.code))];

/** The goods of a link: one less and one more of each, never past what the seller set. */
export function clGoodsHtml(v: ClView, o: CkLook, online: boolean): string {
  const { t, esc } = o, goods = v.setup.goods ?? []; if (!goods.length) return ""; const sum = clSum(v), R = v.setup.receive ?? [], C = v.code, row = (k: string, n: number): string => `<div><dt>${esc(t(k))}</dt><dd>${esc(o.money(n))}</dd></div>`;
  const step = (g: ClGood, by: 1 | -1, n: number): string => { const stop = by === 1 ? n >= g.most : n <= g.least; return `<button type="button" class="ck-step" data-act="ck:l:n:${esc(g.ref)}:${by}" aria-label="${esc(`${t(by === 1 ? "ck_l_one_more" : "ck_l_one_less")}: ${g.name}`)}"${stop || !online ? ` disabled data-why="${esc(!online ? t("fd_go_online") : t(by === 1 ? "ck_e_most" : "ck_l_least", { amount: v.num(by === 1 ? g.most : g.least) }))}"` : ""}>${by === 1 ? "+" : "−"}</button>`; };
  const rows = goods.map((g) => { const n = v.picked[g.ref] ?? 0; return `<li><span class="ck-gn"><span class="ck-item" data-names="off">${esc(g.name)}</span><span class="ck-note">${esc(o.money(g.price))}</span></span><span class="ck-num" role="group" aria-label="${esc(g.name)}">${step(g, -1, n)}<output aria-live="polite">${esc(v.num(n))}</output>${step(g, 1, n)}</span></li>`; }).join("");
  const bad = v.short ? noticeHtml(t, { level: "error", text: t("ck_l_short", { item: v.short }), how: t("ck_l_short_how") }) : v.tried && !sum ? noticeHtml(t, { level: "error", text: t("ck_l_none"), how: t("ck_l_needed") }) : "";
  const come = (r: (typeof R)[number]): string => (!v.day ? "" : r.first === r.last ? t(r.kind === "pickup" ? "ck_l_ready" : "ck_l_arrives_on", { date: v.day(r.first) }) : t("ck_l_arrives", { from: v.day(r.first), to: v.day(r.last) }));
  const ways = R.length ? `<fieldset class="ck-ways" data-order="fixed" data-why="most_used"><legend>${esc(t("ck_c_way"))}</legend>${R.map((r, i) => `<label class="ck-check"><input type="radio" name="ckReceive" data-act="toggle:ck:receive:${i}"${r.name === v.receive ? " checked" : ""}><span><span data-names="off">${esc(r.name)}</span>${r.fee ? `: <strong>${esc(o.money(r.fee))}</strong>` : ""}<span class="ck-come">${esc(come(r))}</span></span></label>`).join("")}</fieldset>${v.tried && !R.some((r) => r.name === v.receive) ? noticeHtml(t, { level: "error", text: t("fd_must_choose"), how: t("ck_l_needed") }) : ""}` : "";
  const code = !C ? "" : C.on ? `<div class="ck-used"><span>${esc(t("ck_c_code"))}: <strong dir="ltr" data-names="off">${esc(C.on)}</strong></span><button type="button" class="ck-text" data-act="ck:l:nocode">${esc(t("ck_c_remove"))}</button></div>` : `<div class="ck-field"><label for="ckLCode">${esc(t("ck_c_code"))}</label><div class="ck-inline"><input id="ckLCode" data-in="ck:l:code" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="SAVE10" value="${esc(C.typed)}"${C.refused ? ' aria-invalid="true" aria-describedby="ckLCode-msg"' : ""}><button type="button" class="${o.btn.secondary}" data-act="ck:l:usecode" data-wait${online ? "" : " disabled"}>${esc(t("ck_c_use"))}</button></div>${C.refused ? noticeHtml(t, { level: "error", text: t(C.refused === "who" ? "ck_l_code_who" : `ck_c_r_${C.refused}`), how: t("ck_c_code_how"), field: "ckLCode" }) : ""}</div>`;
  const parts = sum && (sum.discount || sum.delivery) ? `${row("ck_c_goods", sum.goods)}${sum.discount ? row("ck_c_discount", -sum.discount) : ""}${sum.delivery ? row("ck_c_delivery", sum.delivery) : ""}` : "";
  return `<ul class="ck-goods" role="list" data-order="fixed" data-why="numbered">${rows}</ul>${bad}${ways}${code}<dl class="ck-sums">${parts}<div class="ck-total"><dt>${esc(t("ck_total"))}</dt><dd aria-live="polite">${esc(o.money(sum?.total ?? 0))}</dd></div></dl>`;
}
/** For a buyer who cannot finish now: one message, at their own wish, and the address goes with it. */
export function clRemindHtml(v: ClView, o: CkLook, online: boolean): string {
  const { t, esc } = o; if ((v.setup.asks?.["email"] ?? "off") === "off") return ""; if (v.reminded) return noticeHtml(t, { level: "success", text: t("ck_l_reminded") });
  return `<div class="ck-remind"><button type="button" class="ck-text" data-act="ck:l:remind" data-wait${online ? "" : " disabled"}>${esc(t("ck_l_remind"))}</button>${v.remindBad ? noticeHtml(t, { level: "error", text: t("fd_email_format"), how: t("ck_l_remind_note") }) : `<p class="ck-note">${esc(t("ck_l_remind_note"))}</p>`}</div>`;
}
/** Said before typing: the least and the most of an open amount. */
export const clRangeHtml = (s: ClSetup, o: CkLook): string => { const { t, money } = o, a = s.least ?? null, b = s.most ?? null, text = a !== null && b !== null ? t("ck_l_between", { least: money(a), most: money(b) }) : a !== null ? t("ck_l_least", { amount: money(a) }) : b !== null ? t("ck_e_most", { amount: money(b) }) : ""; return text ? `<p class="ck-note">${o.esc(text)}</p>` : ""; };
export const clRangeWhy = (s: ClSetup, amount: number | null): "too_little" | "too_much" | null => (amount === null ? null : clRange(amount, s.least, s.most));

/** The details and questions, each with its reason; a signed-in buyer's phone fills them from its own saved details (autocomplete). */
export function clAsksHtml(v: ClView, o: CkLook, shop: string): string {
  const { t, esc } = o, asks = clAsked(v.setup, v.receive ?? "").asks ?? {}, a = v.answers, bad = new Map(v.tried ? clOpen(v) : []), on = (k: string): boolean => (asks[k] ?? "off") !== "off";
  const label = (word: string, must: boolean): string => `${esc(word)}${must ? "" : ` <span class="ck-opt">${esc(t("ck_l_optional"))}</span>`}`;
  const say = (k: string, id: string): string => {
    const w = bad.get(k); if (!w) return ""; const kind = w === "private" ? ["ck_l_private", "fd_type_again"] : w === "long" ? ["ck_l_long", "ck_l_long_how"] : w === "number" ? ["ckd_e_whole", "fd_type_again"] : w === "choice" ? ["fd_must_choose", "ck_l_needed"] : ["fd_must_type", "ck_l_needed"];
    return noticeHtml(t, { level: "error", text: t(kind[0]!), how: t(kind[1]!), field: id });
  };
  const box = (k: string, id: string, word: string, must: boolean, body: (extra: string) => string, why = ""): string => `<div class="ck-field"><label for="${id}">${label(word, must)}</label>${why ? `<p class="ck-note" id="${id}-why">${esc(why)}</p>` : ""}${body(`${bad.has(k) ? ' aria-invalid="true"' : ""} aria-describedby="${[why ? `${id}-why` : "", bad.has(k) ? `${id}-msg` : ""].filter(Boolean).join(" ")}"`)}${say(k, id)}</div>`;
  const input = (k: string, id: string, word: string, auto: string, must: boolean, why = "", hint = "", mode = ""): string => box(k, id, word, must, (x) => `<input id="${id}" data-in="ck:l:${k}" autocomplete="${auto}"${mode ? ` inputmode="${mode}"` : ""}${hint ? ` placeholder="${esc(hint)}"` : ""} value="${esc(String((k.startsWith("q:") ? a.answers?.[Number(k.slice(2))] : (a as Record<string, unknown>)[k]) ?? ""))}"${x}>`, why);
  const opt = (k: string): string => (asks[k] === "must" ? "" : ` ${t("ck_l_optional")}`);
  const own = (k: string, html: string): string => `<div class="ck-field">${html}<p class="ck-note">${esc(t(`ck_l_why_${k}`, { shop }))}</p>${bad.get(k) === "missing" ? noticeHtml(t, { level: "error", text: t("fd_must_type"), how: t("ck_l_needed") }) : ""}</div>`;
  const parts = [
    on("name") ? input("name", "ckName", t("ck_l_name"), "name", asks["name"] === "must", t("ck_l_why_name", { shop }), t("ck_l_name_hint")) : "",
    on("email") ? own("email", emailFieldHtml(v.fields, { id: "ckEmail", label: t("ck_l_email") + opt("email"), text: a.email ?? "", submitted: v.tried, dataIn: "ck:l:email" })) : "",
    on("phone") ? own("phone", phoneFieldHtml(v.fields, { id: "ckPhone", label: t("ck_l_phone") + opt("phone"), country: a.phoneCountry ?? "", digits: a.phoneDigits ?? "", submitted: v.tried })) : "",
    on("company") ? input("company", "ckCompany", t("ck_l_company"), "organization", asks["company"] === "must", t("ck_l_why_company"), t("ck_l_company_hint")) + input("tax", "ckTax", t("ck_l_tax"), "off", false, "", "123456789") : "",
    on("address") ? box("address", "ckAddress", t("ck_l_address"), asks["address"] === "must", (x) => `<textarea id="ckAddress" aria-label="${esc(t("ck_l_address"))}" rows="3" data-in="ck:l:address" autocomplete="street-address" placeholder="${esc(t("ck_l_address_hint"))}"${x}>${esc(a.address ?? "")}</textarea>`, t("ck_l_why_address")) + `<div class="ck-field"><label for="ckCountry">${esc(t("ck_l_country"))}</label><select id="ckCountry" data-in="ck:l:country" autocomplete="country" data-own-from="country">${v.countries.map((c) => `<option value="${esc(c.code)}"${c.code === a.country ? " selected" : ""}>${esc(c.name)}</option>`).join("")}</select></div>` : "",
    ...(v.setup.questions ?? []).map((q, n) => { const k = `q:${n}`, id = `ckQ${n}`; return q.kind === "choice" ? box(k, id, q.text, !!q.must, (x) => `<select id="${id}" data-in="ck:l:${k}"${x}><option value="">${esc(t("fd_must_choose"))}</option>${(q.choices ?? []).map((c) => `<option value="${esc(c)}"${a.answers?.[n] === c ? " selected" : ""}>${esc(c)}</option>`).join("")}</select>`) : input(k, id, q.text, "off", !!q.must, "", q.kind === "number" ? "12" : t("ck_l_answer_hint"), q.kind === "number" ? "numeric" : ""); }),
  ].join("");
  return parts ? `<section class="ck-asks"><h2>${esc(t("ck_l_details"))}</h2>${parts}</section>` : "";
}
/** The shop's own terms, return rules and how to reach it; the yes to the terms is the buyer's own and never ticked in advance. */
export function clTermsHtml(v: ClView, o: CkLook, shop: string): string {
  const { t, esc } = o, P = v.policies, rows = ([["terms", "ck_l_terms"], ["returns", "ck_l_returns"], ["reach", "ck_l_reach"]] as const).filter(([k]) => P[k]);
  const read = rows.map(([k, w]) => `<details class="ck-read"><summary><span>${esc(t(w, { shop }))}</span>${o.icon("ui-chevron-down")}</summary><p data-names="off">${esc(P[k]!)}</p></details>`).join("");
  const missing = v.tried && clHasTerms(v) && v.answers.agreed !== true;
  const agree = clHasTerms(v) ? `${v.newTerms ? noticeHtml(t, { level: "warning", text: t("ck_l_new_terms"), how: t("ck_l_new_terms_how") }) : ""}<label class="ck-check"><input type="checkbox" id="ckTerms" data-act="toggle:ck:terms"${v.answers.agreed ? " checked" : ""}><span>${esc(t("ck_l_agree", { shop }))}</span></label>${missing ? noticeHtml(t, { level: "error", text: t("ck_l_needed"), how: t("ck_c_agree_how") }) : ""}` : "";
  return read || agree ? `<section class="ck-terms">${read}${agree}</section>` : "";
}
/** Once it is paid: the seller's own words, and its own page, opened only through the leaving notice. */
export function clAfterHtml(after: string | undefined, page: string | undefined, shop: string, o: CkLook): string {
  const go = page ? outLinkHtml({ href: page, label: o.t("ck_l_page", { shop }), newTab: o.t("ol_new_tab"), cls: `${o.btn.secondary} ck-out` }) : ""; return after || go ? `<section class="ck-card ck-afterwards">${after ? `<p data-names="off">${o.esc(after)}</p>` : ""}${go}</section>` : "";
}
