/** What LynkSaver took off a basket and what the next step brings, said the same way in LynkCart and LynkMarket (words ck_c_sv_ in
 *  web/checkout). The figures are the cloud's; this part only says them. */
export interface SaverSaid { count: number; saved: number; percent: number; next: { more: number; up_to_bps: number } | null }
export interface SaverLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; lang?: string | undefined; money: (minor: number) => string }

/** `on`: LynkSaver is what lowered this price; `code`: a discount code was typed that takes off less. */
export function saverLineHtml(o: SaverLook, shop: string, sv: SaverSaid | null | undefined, on: boolean, code = false): string {
  if (!sv) return "";
  const { t, esc } = o, pct = (n: number): string => new Intl.NumberFormat(o.lang ?? "en", { style: "percent", maximumFractionDigits: 2 }).format(n);
  return `${on ? `<p class="ck-saver" role="status" data-names="off"><strong>${esc(shop)}</strong> · ${esc(t("ck_c_sv_on", { n: sv.count, amount: o.money(sv.saved), pct: pct(sv.percent / 100) }))}</p>` : ""}${sv.next ? `<p class="ck-note">${esc(t("ck_c_sv_next", { n: sv.next.more, pct: pct(sv.next.up_to_bps / 10_000) }))}</p>` : ""}${on && code ? `<p class="ck-note" data-names="off">${esc(t("ck_c_sv_code"))}</p>` : ""}`;
}
