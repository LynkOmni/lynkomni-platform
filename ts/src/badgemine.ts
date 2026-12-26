/** The person's own badge with its changing numbers, for their own phone (CHECK UPDATE, blueprint 117.18 row 83; section 9), and what every
 *  badge page shares. Words live in web/check (prefix kg_). */
import { BA, baSampleProof } from "./badges.js";
import type { BaRow } from "./badges.js";

export interface BgLook { t: (k: string, v?: Record<string, string | number>) => string; icon: (id: string) => string; now: () => number; online: () => boolean; tier?: () => string }
export const bgEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** A number in groups that are easy to read aloud. */
export const bgSplit = (n: string, by: number): string => n.replace(new RegExp(`(\\d{${by}})(?=\\d)`, "g"), "$1 ");


/** The person's own changing numbers, for their own phone. bgWatch keeps them fresh without drawing the page again. */
export function bgMineHtml(l: Pick<BgLook, "t" | "now">, b: BaRow, business: string): string {
  const { t } = l, p = baSampleProof(b.number, l.now());
  return `<div class="bg-mine"><p><strong><bdi>${bgEsc(business)}</bdi></strong> · ${bgEsc(t(`kg_k_${b.kind}`))}</p><dl class="kc-facts"><div><dt>${bgEsc(t("kg_f_number"))}</dt><dd><bdi dir="ltr">${bgSplit(b.number, 4)}</bdi></dd></div><div><dt>${bgEsc(t("kg_f_now"))}</dt><dd><bdi class="bg-now" dir="ltr" data-badge="${b.number}">${bgSplit(p.numbers, 3)}</bdi></dd></div></dl><p class="note">${bgEsc(t("kg_mine_how", { n: BA.change_seconds }))}</p></div>`;
}
let bgTimer = 0;
/** One clock for a page: only the numbers change, nothing else on the page moves and nothing typed is lost. */
export function bgWatch(root: () => ParentNode, now: () => number): void {
  if (!bgTimer && typeof window !== "undefined") bgTimer = window.setInterval(() => { for (const e of root().querySelectorAll<HTMLElement>("[data-badge]")) { const x = bgSplit(baSampleProof(e.dataset["badge"]!, now()).numbers, 3); if (e.textContent !== x) e.textContent = x; } }, 1000);
}
