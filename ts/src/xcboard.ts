/** LynkExchange's rate board (EXCHANGE UPDATE, master blueprint 65.4): a licensed seller's own rates on a wall screen. Every figure
 *  comes from the seller's prices in LiveRates.board, so a rate older than an hour or of a seller whose licence ended is never shown.
 *  Both prices are cut on the safe side: what the seller pays is rounded down and what it takes is rounded up, so nobody gets less
 *  at the counter than the wall said. The board sells nothing and shows nobody's name. */
import type { XcRate } from "./exchange.js";
import type { LiveRates } from "./xcratelive.js";

export interface XbLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; icon: (id: string) => string; num: (plain: string) => string; money: (n: number, cur: string) => string; clock: (t: number) => string; name: (cur: string) => string; decimals: (cur: string) => number }
export interface XbRow { cur: string; per: number; buy: string; sell: string }

/** What `per` whole units of one currency are worth in the other, with four digits after the point below 10, else two: cut down, or up. */
export function xbPrice(rate: XcRate, fromDec: number, toDec: number, per: number, up: boolean): string {
  const at = (digits: number): bigint => { const n = BigInt(rate[0]) * BigInt(per) * 10n ** BigInt(fromDec + digits), d = BigInt(rate[1]) * 10n ** BigInt(toDec); return up ? (n + d - 1n) / d : n / d; };
  const digits = at(0) < 10n ? 4 : 2, s = at(digits).toString().padStart(digits + 1, "0"); return `${s.slice(0, -digits)}.${s.slice(-digits)}`;
}
/** One line a currency (hidden: also the ones too old to show, for the seller's own form): the price of 1, 100 or 1,000 units, so that a small currency still shows real figures. */
export function xbRows(R: LiveRates, seller: string, home: string, decimals: (cur: string) => number, hidden = false): XbRow[] {
  const by = new Map(hidden ? Object.entries(R.sellers.find((s) => s.id === seller)?.sells ?? {}).map(([p, o]) => [p, o.rate] as const) : R.board(seller).map((b) => [b.pair, b.rate] as const)), curs = [...new Set([...by.keys()].flatMap((p) => p.split("-")).filter((c) => c !== home))].sort((a, b) => (a < b ? -1 : 1)), H = decimals(home);
  return curs.map((cur) => {
    const buy = by.get(`${cur}-${home}`), out = by.get(`${home}-${cur}`), sell: XcRate | undefined = out && [out[1], out[0]], one = buy ?? sell!, D = decimals(cur);
    const per = [1, 100, 1000].find((k) => BigInt(one[0]) * BigInt(k) * 10n ** BigInt(D) >= BigInt(one[1]) * 10n ** BigInt(H)) ?? 1000;
    return { cur, per, buy: buy ? xbPrice(buy, D, H, per, false) : "", sell: sell ? xbPrice(sell, D, H, per, true) : "" };
  }).filter((r) => r.buy || r.sell);
}
/** How many pages the board has at so many lines a page: a wall never scrolls. */
export const xbPages = (rows: number, perPage: number): number => Math.max(1, Math.ceil(rows / perPage));

export function xbBoardView(R: LiveRates, seller: string, home: string, L: XbLook, page: number, perPage: number): string {
  const t = L.t, s = R.sellers.find((x) => x.id === seller), rows = xbRows(R, seller, home, L.decimals), pages = xbPages(rows.length, perPage), at = page % pages;
  if (!s || !rows.length) return `<div class="xb xb-none"><h2>${L.esc(s?.name ?? t("xc_t_rates"))}</h2><p class="notice">${L.icon("ui-info")}<span>${L.esc(t("xb_ask"))}</span></p></div>`;
  const oldest = Math.min(...R.board(seller).map((b) => b.t)), cell = (v: string): string => (v ? `<bdi dir="ltr">${L.esc(L.num(v))}</bdi>` : "–");
  const fees = Object.entries(s.sells).filter(([p]) => p.startsWith(`${home}-`)).map(([, o]) => o.fee), low = Math.min(...fees), high = Math.max(...fees);
  return `<div class="xb"><div class="xb-top"><h2>${L.esc(s.name)}</h2><p class="sub">${L.esc(t("xc_t_rates"))}${pages > 1 ? ` <bdi dir="ltr">${L.num(String(at + 1))}/${L.num(String(pages))}</bdi>` : ""}</p></div>
    <table class="xb-t"><thead><tr><th scope="col">${L.esc(t("xb_in", { cur: home }))}</th><th scope="col">${L.esc(t("xb_buy"))}</th><th scope="col">${L.esc(t("xb_sell"))}</th></tr></thead>
    <tbody>${rows.slice(at * perPage, (at + 1) * perPage).map((r) => `<tr><th scope="row"><strong><bdi dir="ltr">${L.num(String(r.per))} ${L.esc(r.cur)}</bdi></strong> <span>${L.esc(L.name(r.cur))}</span></th><td>${cell(r.buy)}</td><td>${cell(r.sell)}</td></tr>`).join("")}</tbody></table>
    <p class="sub xb-foot">${L.esc(t("xb_changed", { time: L.clock(oldest) }))} ${high > 0 ? `${L.esc(t("xd_fee"))}: ${L.esc(low === high ? L.money(high, home) : `${L.money(low, home)} – ${L.money(high, home)}`)}. ` : ""}${L.esc(t("xb_own", { name: s.name }))} ${L.esc(t("xc_licence", { n: s.licence }))}${s.regulator ? ` · ${L.esc(s.regulator)}` : ""}</p></div>`;
}
