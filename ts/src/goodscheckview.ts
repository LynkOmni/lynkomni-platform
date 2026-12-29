/** LynkMarket's checks for fake goods on LynkSafety's staff desk (build section 12), drawn only here on ts/src/goodscheck.ts: what the check saw beside
 *  a case, and the protected brands (a lead enters one with its owner's proof, another person approves it). Words: gcs_. Acts are gcs:<what>:<value>. */
import { GOODS_CHECKS } from "./goodschecks.generated.js";
import type { GcSign, GoodsCheck } from "./goodscheck.js";
import type { SzLook } from "./safetydeskview.js";
import { noticeHtml } from "./errorbox.js";
import type { Notice } from "./errorbox.js";
import { menuOrder } from "./navigation.js";

export interface GcView { open: boolean; name: string; sellers: string; proof: string; msg: Notice | null }
export const newGcView = (): GcView => ({ open: false, name: "", sellers: "", proof: "", msg: null });
const GC_WORD: Readonly<Record<GcSign, string>> = { brand: "gcs_brand", says_copy: "gcs_copy", back_again: "gcs_back", far_below: "gcs_price", same_picture: "gcs_picture", removed_before: "gcs_before" };
const GC_YEAR = 365;

/** What the check saw, for the people who decide. The shop never sees it. */
export function gcSignsHtml(G: GoodsCheck, L: SzLook, id: string): string {
  const s = G.seen.get(id); if (!s) return "";
  return `<h3>${L.esc(L.t("gcs_head"))}</h3><ul class="cc-log" data-order="fixed" data-why="safety">${s.signs.map((k) => `<li data-names="off">${L.esc(L.t(GC_WORD[k], k === "brand" ? { name: s.brand } : {}))}</li>`).join("")}</ul><p class="cc-small">${L.esc(L.t("gcs_note"))}</p>`;
}
const gcBox = (L: SzLook, id: string, word: string, k: string, v: string, hint: string): string => `<label class="field" for="${id}"><span>${L.esc(L.t(word))}</span><input id="${id}" type="text" autocomplete="off" data-in="gcs:${k}" data-draft placeholder="${L.esc(L.t(hint))}" value="${L.esc(v)}"></label>`;
export function gcBrandsHtml(G: GoodsCheck, L: SzLook, st: GcView, me: string, at: number): string {
  const { t, esc } = L, lead = G.desk.lead(me); if (!G.desk.desks(me).length) return "";
  const btn = (act: string, word: string, cls = "btn ghost"): string => `<button type="button" class="${cls}" data-act="gcs:${esc(act)}">${esc(t(word))}</button>`;
  const rows = menuOrder(G.brands.filter((b) => !b.stopped && at < b.until).map((b) => ({ id: b.id, label: b.name })), L.lang).map(({ id }) => { const b = G.brands.find((y) => y.id === id)!, wait = b.yes === "";
    return `<li><strong data-names="off">${esc(b.name)}</strong><span>${esc(wait ? t("ctv_second") : t("sz_until", { when: new Intl.DateTimeFormat(L.lang, { dateStyle: "medium", timeZone: "UTC" }).format(b.until * 60_000) }))}</span>${b.sellers.length ? `<span dir="ltr" data-names="off">${esc(b.sellers.map((s) => `@${s}`).join(", "))}</span>` : ""}${(wait && b.by !== me) || lead ? `<div class="cc-acts">${wait && b.by !== me ? btn(`yes:${id}`, "ctv_yes", "btn") : ""}${lead ? btn(`stop:${id}`, "gcs_stop") : ""}</div>` : ""}</li>`; }).join("");
  const form = !lead ? "" : st.open ? `<div class="cc-form">${gcBox(L, "gcName", "gcs_name", "name", st.name, "gcs_name_hint")}${gcBox(L, "gcSellers", "gcs_sellers", "sellers", st.sellers, "gcs_sellers_hint")}${gcBox(L, "gcProof", "gcs_proof", "proof", st.proof, "gcs_proof_hint")}</div><p class="cc-small">${esc(t("gcs_year"))} ${esc(t("ctv_second"))}</p><div class="cc-acts">${btn("save", "cc_save", "btn")}</div>` : `<div class="cc-acts">${btn("add", "gcs_add")}</div>`;
  return `<section class="cc-block"><h2>${esc(t("gcs_brands"))}</h2>${st.msg ? noticeHtml(t, st.msg) : ""}${rows ? `<ul class="cc-rows gc-rows" data-order="alpha">${rows}</ul>` : `<p class="cc-empty">${esc(t("cc_none"))}</p>`}${form}</section>`;
}
export function gcInput(st: GcView, k: string, v: string): boolean { const w = k.startsWith("gcs:") ? k.slice(4) : ""; if (w !== "name" && w !== "sellers" && w !== "proof") return false; st[w] = v; return true; }
/** One press; true when it was this part's. kept is told each step that was kept, never who. */
export function gcAct(G: GoodsCheck, st: GcView, L: SzLook, me: string, online: boolean, at: number, act: string, kept: (id: string, what: string) => void): boolean {
  const m = /^gcs:([a-z]+)(?::(.*))?$/.exec(act); if (!m) return false; const { t } = L, w = m[1]!, id = m[2] ?? ""; st.msg = null;
  if (w === "add") { st.open = true; return true; }
  if (!online) { st.msg = { level: "error", text: t("offline"), how: t("fd_go_online") }; return true; }
  const r = w === "save" ? G.addBrand(me, { name: st.name, words: [], sellers: st.sellers.split(/[,،、，;\s]+/u), proof: st.proof, days: Math.min(GC_YEAR, GOODS_CHECKS.brands.most_days) }, at) : w === "yes" ? G.approveBrand(me, id) : G.stopBrand(me, id);
  if (r.ok) { if (w === "save") Object.assign(st, newGcView()); kept(r.id ?? id, w); st.msg = { level: "success", text: t("cc_ok") }; return true; }
  const field = (word: string, label: string, focus: string): Notice => ({ level: "error", text: t(word), fix: { label: t(label), focus } });
  st.msg = r.why === "name" ? field("gcs_e_name", "gcs_name", "gcName") : r.why === "proof" ? field("gcs_e_proof", "gcs_proof", "gcProof") : r.why === "twice" ? field("gcs_e_twice", "gcs_name", "gcName") : { level: "info", text: t("crv_known") };
  return true;
}
