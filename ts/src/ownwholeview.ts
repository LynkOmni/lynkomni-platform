/** What a business sets once for its whole help desk (SUPPORT, "Bold rows" F, 2026-12-30): how long a solved ticket can be opened again, who may ask, names that are never
 *  translated, the networks its helpers work from, and forgetting one customer who asks for it; and the problems it knows about. The rules are the engine's (ts/src/ownhelp.ts);
 *  this part only draws and presses. Words: prefix ohu_. Drawn inside ts/src/ownhelpview.ts, which hands in its own fields and buttons. */
import { noticeHtml } from "./errorbox.js";
import { ohNet } from "./ownhelp.js";
import { otcBasics } from "./owntouchview.js";
import { spHas } from "./supportplan.js";
import { SUPPORT_PLANS } from "./supportplans.generated.js";
import type { OhhKit } from "./ownhandview.js";
import type { OhRes, OhTicket, OwnHelpDesk } from "./ownhelp.js";

interface ObwLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; lang: string; num: (n: number) => string }
const obwLines = (s: string): string[] => s.split("\n").map((x) => x.trim()).filter(Boolean);
const obwDays = (L: ObwLook, n: number): string => new Intl.NumberFormat(L.lang, { style: "unit", unit: "day", unitDisplay: "long" }).format(n);
/** Customers whose tickets the desk holds with a name, for the one who asks to be forgotten. */
const obwCustomers = (D: OwnHelpDesk): { value: string; label: string }[] => [...new Map(D.tickets.filter((t) => t.name && !t.customer.startsWith("kept:")).map((t) => [t.customer, t.name])).entries()].map(([value, label]) => ({ value, label }));

/** f: what is typed in the boxes of this part; plan: the notice that a higher plan has it. */
export function obwHtml(L: ObwLook, K: OhhKit, D: OwnHelpDesk, me: string, f: Readonly<Record<string, string>>, plan: string): string {
  const { t, esc } = L, b = D.basics, owner = D.person(me)?.role === "owner", nets = !spHas(D.tier, "stricter_rules") ? plan : owner ? `${K.box("ohuNets", "u_nets", "ohu_nets", f["u_nets"] ?? b.nets.join("\n"), "203.0.113.0/24", true)}<div class="sup-btns">${K.btn("ohv:u:nets", "sow_save", "sup-primary")}</div>` : `<p dir="ltr">${esc(b.nets.join(", ") || "–")}</p>`;
  const who = K.sorted(obwCustomers(D)), pick = f["u_who"] ?? "";
  return `${otcBasics(L, K, D)}<section class="sup-card">${K.pick("ohuDays", "u_days", "ohu_open_days", String(b.open_days), SUPPORT_PLANS.desk.basics.open_days.map((n) => ({ value: String(n), label: obwDays(L, n) })), false)}<div class="ohv-days ohr-wide">${K.toggle("ohv:u:signed", t("ohu_signed_in"), b.signed_in)}</div></section>
    <section class="sup-card">${K.box("ohuWords", "u_words", "ohu_words", f["u_words"] ?? b.words.join("\n"), "Kivu Fresh\nZola", true)}<div class="sup-btns">${K.btn("ohv:u:words", "sow_save", "sup-primary")}</div></section>
    <section class="sup-card"><p>${esc(t("otj_thanks_rule"))}</p>${K.box("otjThanks", "u_thanks", "otj_thanks", f["u_thanks"] ?? b.thanks.join("\n"), t("otj_thanks_hint"), true)}<div class="sup-btns">${K.btn("ohv:u:thanks", "sow_save", "sup-primary")}</div></section>
    <section class="sup-card">${nets.startsWith("<label") ? "" : `<h2>${esc(t("ohu_nets"))}</h2>`}<p>${esc(t("ohu_nets_rule"))}</p>${nets}</section>
    ${D.may(me, "people") && who.length ? `<section class="sup-card"><h2>${esc(t("ohu_forget"))}</h2><p>${esc(t("ohu_forget_rule"))}</p>${K.pick("ohuWho", "u_who", "oht_customer", pick, who)}${pick && f["u_sure"] ? noticeHtml(t, { level: "warning", text: t("ohu_forget_rule"), fix: { label: t("ohu_forget"), act: "ohv:u:forget" } }) : ""}<div class="sup-btns">${pick && f["u_sure"] ? K.btn("ohv:u:keep", "sul_stay") : K.btn("ohv:u:sure", "ohu_forget", "", pick ? "" : ` disabled data-why="${esc(t("sud_pick"))}"`)}</div></section>` : ""}`;
}
/** One press; null: nothing to say. done: the words for a success. */
export function obwAct(D: OwnHelpDesk, me: string, f: Record<string, string>, what: string, now: number): { r: OhRes; focus: string; label: string; done: string } | null {
  if (what === "sure") { f["u_sure"] = "1"; return null; } if (what === "keep") { delete f["u_sure"]; return null; }
  if (what === "signed") return { r: D.setBasic(me, "signed_in", !D.basics.signed_in, now), focus: "ohuDays", label: "ohu_open_days", done: "sow_saved" };
  if (what === "words" || what === "nets" || what === "thanks") { const r = D.setBasic(me, what, obwLines(f[`u_${what}`] ?? D.basics[what].join("\n")), now); if (r.ok) delete f[`u_${what}`]; return { r, focus: what === "words" ? "ohuWords" : what === "thanks" ? "otjThanks" : "ohuNets", label: what === "thanks" ? "otj_thanks" : `ohu_${what}`, done: "sow_saved" }; }
  if (what === "forget") { const r = D.forget(me, f["u_who"] ?? "", now); delete f["u_sure"]; if (r.ok) delete f["u_who"]; return { r, focus: "ohuWho", label: "oht_customer", done: "ohv_removed" }; }
  return null;
}
export const obwBad = (f: Readonly<Record<string, string>>): string => obwLines(f["u_nets"] ?? "").find((x) => !ohNet(x.toLowerCase())) ?? "";

// ---- a problem the business knows about ------------------------------------------------------------------------------------------
export function obwKnownForm(L: ObwLook, K: OhhKit, D: OwnHelpDesk, me: string, f: Readonly<Record<string, string>>): string {
  const { t } = L, mains = D.tickets.filter((x) => x.solved === null && x.step !== "closed" && !x.main && D.sees(me, x.id));
  return `<p>${L.esc(t("ohu_known_rule"))}</p>${K.box("ohvText", "text", "ohv_text", f["text"] ?? "", t("sup_is_delivery_late"), true)}${spHas(D.tier, "linked_tickets") && mains.length ? K.pick("ohuMain", "u_main", "ohu_main", f["u_main"] ?? "", [{ value: "", label: t("ohb_nothing") }, ...mains.slice(-50).map((x) => ({ value: x.id, label: `${x.ref} · ${x.text}` }))], false) : ""}${K.brands.length > 1 ? K.pick("ohuBrand", "u_brand", "ohv_brand", f["u_brand"] ?? "", [{ value: "", label: t("ohw_all") }, ...K.sorted(K.brands.map((b) => ({ value: b.id, label: b.name })))], false) : ""}`;
}

// ---- the steps for the helper on a ticket ----------------------------------------------------------------------------------------
export function obwPlan(L: ObwLook, D: OwnHelpDesk, x: OhTicket, may: boolean): string {
  const { t, esc } = L, rows = D.plan(x); if (!rows.length) return "";
  return `<section class="sup-card"><h2>${esc(t("ohu_plan"))} ${esc(`${L.num(rows.filter((r) => r.done).length)} / ${L.num(rows.length)}`)}</h2>${rows.map((r, i) => `<label class="sow-tick" for="ohuPlan${i}"><input type="checkbox" id="ohuPlan${i}" data-in="ohv:plan_${i}"${r.done ? " checked" : ""}${may ? "" : ` disabled data-why="${esc(t("sud_t_general"))}"`}><span dir="auto">${esc(r.text)}</span></label>`).join("")}</section>`;
}
/** How much of a customer's contract is used, where it holds a number of tickets. */
export function obwContract(L: ObwLook, D: OwnHelpDesk, x: OhTicket, now: number): string { const y = D.times.find((z) => z.what === "customer" && z.who === x.customer && z.most); return y ? `<p>${L.esc(L.t("ohu_used", { n: L.num(Math.min(D.usedOf(y, now), y.most!)), m: L.num(y.most!) }))}</p>` : ""; }
