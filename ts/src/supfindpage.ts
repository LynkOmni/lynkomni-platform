/** The supplier's own part of the supplier finder (section 7; catalog/sourcing.v1.json finder): the profile buyers see and the buyers
 *  who asked for a price. Drawn on the supplier's own account page and in LynkStock's preview, from frozen copies of ts/src/supfind.ts.
 *  Words live in web/portal (su_); acts are `${prefix}find:...`, typed boxes `${prefix}f:find...`. */
import type { FiSupplier } from "./supfind.js";
import type { SuLook } from "./supplierpage.js";
import { suMay } from "./supplierpage.js";
import { SOURCING } from "./sourcing.generated.js";

const fpEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export function fiSupplierHtml(v: FiSupplier | null, L: SuLook, f: Record<string, string>): string {
  if (!v) return "";
  const t = L.t, p = L.prefix, pr = v.profile, FI = SOURCING.finder;
  const btn = (act: string, word: string, cls = "secondary"): string => `<button class="${cls}"${act === "show" || act.startsWith("answer:") ? " data-send" : ""} data-act="${fpEsc(`${p}find:${act}`)}">${fpEsc(t(word))}</button>`;
  const field = (id: string, key: string, label: string, eg: string, now = ""): string => `<label class="of-field" for="${id}"><span>${fpEsc(t(label))}</span><input data-must id="${id}" data-in="${fpEsc(p)}f:${fpEsc(key)}" autocomplete="off" maxlength="600" value="${fpEsc(f[key] ?? now)}" placeholder="${fpEsc(t("su_eg", { x: eg }))}"></label>`;
  const long = (id: string, key: string, label: string, eg: string, now = ""): string => `<label class="of-field" for="${id}"><span>${fpEsc(t(label))}</span><textarea class="of-note" data-must data-draft="${id}" id="${id}" data-in="${fpEsc(p)}f:${fpEsc(key)}" maxlength="${key === "finditems" ? 600 : FI.about_most}" placeholder="${fpEsc(t("su_eg", { x: eg }))}">${fpEsc(f[key] ?? now)}</textarea></label>`;
  const writes = suMay(L.role, FI.writes), answers = suMay(L.role, FI.answers);
  const form = writes ? `<div data-form>${long("fiAbout", "findabout", "su_find_about", t("su_find_about_eg"), pr?.about)}${long("fiItems", "finditems", "su_find_items", t("su_find_items_eg"), pr?.items.join(", "))}<div class="acl-form">${field("fiCountries", "findcountries", "su_find_countries", "GB, FR, DE", pr?.countries.join(", "))}</div><div class="acl-acts">${btn("show", "su_find_show", "primary")}${pr?.shown ? btn("hide", "su_find_hide") : ""}</div></div>` : "";
  const asks = v.asks.map((a) => `<div class="of-form" data-form><h3>${fpEsc(a.buyer)}</h3><p>${fpEsc(a.what)} · ${fpEsc(a.qty)}</p><p class="note">${fpEsc(t("su_col_due"))}: <bdi>${fpEsc(a.needed)}</bdi></p>${a.state === "waiting" && answers ? `${long(`fiAns${a.id}`, `findans:${a.id}`, "fr_answer", t("su_find_answer_eg"))}<div class="acl-acts">${btn(`answer:${a.id}`, "su_send", "primary")}${btn(`no:${a.id}`, "su_find_no")}</div>` : `<p><strong>${fpEsc(fiStateWord(t, a.state, a.answer))}</strong></p>`}</div>`).join("");
  return `<section class="of-form"><h2>${fpEsc(t("su_find_title"))}</h2><p class="note">${fpEsc(t("su_find_rule"))}</p>${pr ? `<p><strong>${fpEsc(t(pr.shown ? "su_find_on" : "su_find_off"))}</strong></p>` : ""}${form}</section>`
    + `<section class="of-form"><h2>${fpEsc(t("su_find_asks"))}</h2><p class="note">${fpEsc(t("su_find_asks_rule", { n: FI.answer_days }))}</p>${asks || `<p class="note">${fpEsc(t("su_none"))}</p>`}</section>`;
}
/** A question's state in words, the answer itself once it is given. */
export function fiStateWord(t: SuLook["t"], state: string, answer: string): string { return state === "answered" ? answer : t(state === "declined" ? "su_find_no" : state === "expired" ? "su_find_expired" : "fr_unseen"); }
