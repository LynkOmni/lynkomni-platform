/** "About this partner" (EXCHANGE UPDATE, master blueprint 65.7): who does the exchange, its licence and until when it runs, who supervises
 *  it, where the money stays, what it can send and what to do if something goes wrong. Shown before the first payment, the same on a
 *  person's phone and in a business's pages. Only what the partner's own entry in the Partner Hub says is shown; an empty part is left out. */
import type { XcPage } from "./xclive.js";

export interface XpLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; date: (s: number) => string; money: (n: number, cur: string) => string }
export function xpHtml(p: XcPage, need: { least: number; most: number; cur: string } | null, L: XpLook): string {
  const t = L.t, row = (k: string, v: string, note = ""): string => `<div><dt>${L.esc(t(k))}</dt><dd>${L.esc(v)}${note ? `<span class="xp-note">${L.esc(note)}</span>` : ""}</dd></div>`;
  return `<dl class="xp">${row("xp_licence", p.licence)}${row("xp_until", L.date(p.until), t("xp_checked"))}${p.regulator ? row("xp_watch", p.regulator) : ""}${need ? row("xp_one", `${L.money(need.least, need.cur)} – ${L.money(need.most, need.cur)}`) : ""}${row("xp_money", t("xc_kept"), p.protects)}${row("xp_wrong", t("xp_wrong_how", { name: p.name }))}</dl>`;
}
