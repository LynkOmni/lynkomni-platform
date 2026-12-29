/** The questions about people, the planet and honest business on a supplier's own page (its own account and LynkStock's preview), drawn only
 *  here from frozen copies (ts/src/fairlive.ts forSupplier). Words live in web/portal (prefix fr_); acts are `${prefix}fr:...`. */
import { SOURCING } from "./sourcing.generated.js";
import type { FrAnswer, FrPart, FrSupplierView, LiveFair } from "./fairlive.js";
import type { SuLook } from "./supplierpage.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
const FR_SET = SOURCING.fair;
export const frEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** Where a plan stands. */
export const frPlanWord = (t: Tf, s: string, day: string): string => (s === "accepted" ? t("fr_seen") : s === "done" ? `${t("fr_done")} · ${t("fr_unseen")}` : s === "late" ? t("fr_plan_late", { day }) : t("fr_plan_open", { day }));
export const frAnswerWord = (t: Tf, a: string | null): string => (a ? t(a === "yes" ? "fr_yes" : a === "no" ? "fr_no" : "fr_not_us") : "–");
const frParts = (t: Tf): [FrPart, string][] => FR_SET.parts.map((p) => [p, t(`fr_part_${p}`)]);

/** The questions on a supplier's own page: one row each, sent all together. A role that may not send documents only reads. */
export function frSupplierHtml(v: FrSupplierView, L: SuLook, f: Record<string, string>): string {
  const t = L.t, p = `${L.prefix}fr:`; if (!v.asked) return "";
  const may = L.role !== "viewer", hint = frEsc(t("su_eg", { x: "LODOC-1001-0001-3000" }));
  const parts = frParts(t).map(([part, word]) => `<h3>${frEsc(word)}</h3><ul class="rows">${v.lines.filter((l) => l.part === part).map((l) => {
    const a = f[`a:${l.q}`] ?? l.answer ?? "", said = l.state === "accepted" ? t("fr_seen") : l.state === "turned_down" ? `${t("fr_turned_down")} ${l.note}` : "";
    const box = (key: string, label: string, val: string, eg: string): string => `<label class="of-field"><span>${frEsc(t(label))}</span><input data-in="${frEsc(`${p}f:${key}:${l.q}`)}" aria-label="${frEsc(t(label))}" autocomplete="off" value="${frEsc(f[`${key}:${l.q}`] ?? val)}" placeholder="${eg}"></label>`;
    const form = `<div class="acl-form"><label class="of-field"><span>${frEsc(t("fr_answer"))}</span><select data-in="${frEsc(`${p}f:a:${l.q}`)}">${["", ...FR_SET.answers].map((x) => `<option value="${x}"${x === a ? " selected" : ""}>${frEsc(frAnswerWord(t, x || null))}</option>`).join("")}</select></label>${a === "yes" ? box("r", "su_f_ref", l.ref, hint) : a ? box("w", "fr_why", l.why, frEsc(t("fr_why_hint"))) : ""}</div>`;
    return `<li><div class="fr-line"><strong>${frEsc(t(`fr_q_${l.q}`))}</strong>${said ? `<br><span class="note">${frEsc(said)}</span>` : ""}${may ? form : `<br>${frEsc(frAnswerWord(t, l.answer))}`}</div></li>`;
  }).join("")}</ul>`).join("");
  const plans = v.plans.map((x) => `<li><div class="fr-line"><strong>${frEsc(x.todo)}</strong><br><span class="note">${frEsc(t(`fr_q_${x.q}`))} · ${frEsc(frPlanWord(t, x.state, x.due))}</span>${may && (x.state === "open" || x.state === "late") ? `<div class="acl-form"><label class="of-field"><span>${frEsc(t("su_f_ref"))}</span><input data-in="${frEsc(`${p}f:d:${x.id}`)}" aria-label="${frEsc(t("su_f_ref"))}" autocomplete="off" value="${frEsc(f[`d:${x.id}`] ?? "")}" placeholder="${hint}"></label></div><div class="acl-acts"><button class="secondary" data-act="${frEsc(`${p}done:${x.id}`)}">${frEsc(t("fr_done"))}</button></div>` : ""}</div></li>`).join("");
  return `<section class="of-form"><h2>${frEsc(t("fr_title"))}</h2><p class="note">${frEsc(t("fr_you"))}</p>${v.held ? `<p><strong>${frEsc(t("fr_held_you"))}</strong></p>` : ""}${plans ? `<ul class="rows">${plans}</ul>` : ""}${parts}${v.until ? `<p class="note">${frEsc(t("fr_until", { day: v.until }))}</p>` : ""}${may ? `<div class="acl-acts"><button class="primary" data-act="${frEsc(`${p}send`)}">${frEsc(t("fr_send"))}</button></div>` : ""}</section>`;
}
/** What the supplier pressed, through the engine. The host has checked who the person is and that they may send documents. */
export function frSupplierAct(E: LiveFair, reg: string, me: string, parts: readonly string[], f: Record<string, string>): { ok: boolean; why?: string; word: string } | null {
  const [k = "", id = ""] = parts;
  if (k === "done") return { ...E.done(id, reg, f[`d:${id}`] ?? "", me), word: "su_ok_sent" };
  if (k !== "send") return null;
  for (const { id: q } of FR_SET.questions) {
    const l = E.lines[reg]?.[q], a = (f[`a:${q}`] ?? l?.answer ?? "") as FrAnswer | "", yes = a === "yes"; if (!a) return { ok: false, why: "fr_why_open", word: "" };
    const r = E.answer(reg, q, { answer: a, ref: yes ? f[`r:${q}`] ?? l?.ref ?? "" : "", why: yes ? "" : f[`w:${q}`] ?? l?.why ?? "" }, me); if (!r.ok) return { ...r, word: "" };
  }
  const r = E.send(reg, me); if (r.ok) for (const x of Object.keys(f)) if (/^[arw]:/.test(x)) delete f[x];
  return { ...r, word: "su_ok_sent" };
}
