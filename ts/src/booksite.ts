/** LynkBooking's own website around its services (section 8; owner, 29 December 2026; catalog/booking-site.v1.json): flights are the main page at
 *  booking.lynkomni.com, seven more services have a full page there with the smaller services joined in, and every page leads to every other one.
 *  This part draws the header, the moving picture with the service's own search inside, the cards below it and the other pages; the services
 *  themselves draw their searches, results and tickets as before. Words bs_ and bc_ (web/bookcust), styles web/shell/booksite.css. */
import { BOOKSITE } from "./booksite.generated.js";

export type BsPageId = (typeof BOOKSITE.pages)[number]["id"];
export interface BsPage { id: BsPageId; path: string; opens: string; services: Readonly<Record<string, string>>; icon: string }
export interface BsLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; icon: (id: string) => string; logo: string; /** Drawn pictures: the wide ones move, the cards stand still. */ hero: (page: BsPageId) => string; thumb: (id: string) => string; dark: boolean; /** The language drop-down with this id. */ langs: (id: string) => string; menu: boolean }
export interface BsCard { name: string; sub: string; price: string; pic: string; act: string }
const BS_PAGES: readonly BsPage[] = BOOKSITE.pages;

export const bsPages = (): readonly BsPage[] => BS_PAGES;
export const bsPage = (id: string): BsPage | undefined => BS_PAGES.find((p) => p.id === id);
/** The main page that holds a service. */
export const bsOf = (svc: string): BsPage | undefined => BS_PAGES.find((p) => svc in p.services);
const BS_SVC: Record<string, string> = { stall: "bc_j_stall", layout: "bs_layouts" };
const bsSvcWord = (svc: string): string => BS_SVC[svc] ?? `bc_s_${svc}`;
/** A service's own address on the website. */
export function bsPath(svc: string): string { const p = bsOf(svc); return p ? `${p.path === "/" ? "" : p.path}${p.services[svc] ?? ""}` || "/" : "/search"; }
/** The service an address on the website opens: the longest address of a service it begins with; null for an address that is no service. */
export function bsAt(address: string): string | null {
  const path = address.split("?")[0]!; let hit = "", svc: string | null = path === "/" || path === "" ? "flight" : null;
  for (const p of BS_PAGES) for (const [s, more] of [["", ""], ...Object.entries(p.services)] as [string, string][]) { const to = `${p.path === "/" ? "" : p.path}${more}`; if (to && to.length > hit.length && (path === to || path.startsWith(`${to}/`))) { hit = to; svc = s || p.opens; } }
  return svc;
}
/** The address a page of before stands at now: the longest old address wins, what follows it (a step, a record) comes along. */
export function bsMoved(old: string): string {
  const [path = "", query = ""] = old.split("?"), hit = Object.keys(BOOKSITE.old).filter((k) => path === k || path.startsWith(`${k}/`)).sort((a, b) => b.length - a.length)[0];
  if (!hit) return old; const to = BOOKSITE.old[hit as keyof typeof BOOKSITE.old] + path.slice(hit.length); return query ? `${to}?${query}` : to;
}

/** One of our own drawings as a still picture beside words that say the same: hidden from a screen reader by what it stands in. */
const BS_TH = new Map<string, number>(); let bsSheet: CSSStyleSheet | null = null;
/** A picture is one rule of the page's own style, written the first time it is shown; what is drawn again and again is then only its short name. */
export function bsThumb(svg: string): string {
  let n = BS_TH.get(svg); if (n === undefined) { n = BS_TH.size + 1; BS_TH.set(svg, n); if (typeof document !== "undefined") { if (!bsSheet) { const s = document.createElement("style"); document.head.append(s); bsSheet = s.sheet; } bsSheet?.insertRule(`.bk-th${n} { background-image: url("data:image/svg+xml,${encodeURIComponent(svg).replace(/['()]/g, (c) => `%${c.charCodeAt(0).toString(16)}`)}"); }`, bsSheet.cssRules.length); } }
  return `<span class="bk-th bk-th${n}"></span>`;
}
const bsGo = (L: BsLook, act: string, inner: string, cls: string, more = ""): string => `<button type="button" class="${cls}" data-act="bk:${act}"${more}>${inner}</button>`;
export function bsHeader(L: BsLook, now: string, sample: boolean): string {
  const { t, esc } = L, links = BS_PAGES.map((p, i) => `<li${i ? "" : ' data-place="first"'}>${bsGo(L, `page:${p.id}`, esc(t(`bs_n_${p.id}`)), "bk-nav", p.id === now ? ' aria-current="page"' : "")}</li>`).join("");
  return `${sample ? `<p class="bk-sample">${esc(t("bs_sample"))}</p>` : ""}<header class="bk-head"><div class="bk-bar">${bsGo(L, "page:flights", `${L.logo}<span class="bk-name" data-names="off">LynkBooking</span>`, "bk-logo", ` aria-label="LynkBooking: ${esc(t("bs_n_flights"))}"`)}<div class="bk-tools">${bsGo(L, "search", `${L.icon("ui-search")}<span>${esc(t("bs_search"))}</span>`, "bk-tool bk-find")}${bsGo(L, "mine", `${L.icon("ui-receipt")}<span>${esc(t("bc_mine"))}</span>`, "bk-tool")}<label class="bk-lang"><span class="bk-hid">${esc(t("bs_lang"))}</span>${L.langs("bkLang")}</label>${bsGo(L, "theme", L.icon("ui-theme"), "bk-tool bk-only", ` aria-pressed="${L.dark}" aria-label="${esc(t("bs_dark"))}"`)}${bsGo(L, "menu", `${L.icon(L.menu ? "ui-close" : "ui-menu")}<span class="bk-hid">${esc(t("bs_menu"))}</span>`, "bk-tool bk-only bk-burger", ` aria-expanded="${L.menu}" aria-controls="bkNav"`)}</div></div>
    <nav id="bkNav" class="bk-links${L.menu ? " open" : ""}" aria-label="${esc(t("bs_menu"))}"><ul data-order="alpha" data-menu="booking-site" data-find="off">${links}</ul>${L.menu ? `<label class="bk-lang2"><span>${esc(t("bs_lang"))}</span>${L.langs("bkLang2")}</label>` : ""}</nav></header>`;
}
/** The first screen of a main page: its picture, its words, the services joined in it, and the open service's own search. */
export function bsHero(L: BsLook, p: BsPage, svc: string, panel: string): string {
  const { t, esc } = L, all = Object.keys(p.services), tabs = all.length > 1 ? `<div class="bk-tabs" role="group" aria-label="${esc(t(`bs_n_${p.id}`))}" data-order="fixed" data-why="most_used">${all.map((s) => bsGo(L, `svc:${s}`, esc(t(bsSvcWord(s))), "bk-tab", ` aria-pressed="${s === svc}"`)).join("")}</div>` : "";
  return `<section class="bk-hero"><div class="bk-scene" aria-hidden="true">${L.hero(p.id)}</div><div class="bk-words"><h1>${esc(t(`bs_h_${p.id}`))}</h1><p>${esc(t(`bs_p_${p.id}`))}</p></div></section><div class="bk-panel">${tabs}${panel}</div>`;
}
/** Cards with pictures: places to fly to, houses to sleep in. */
export function bsCards(L: BsLook, title: string, cards: readonly BsCard[]): string {
  const { esc } = L; return cards.length ? `<section class="bk-sec"><h2>${esc(title)}</h2><ul class="bk-cards" data-order="fixed" data-why="time_size">${cards.map((c) => `<li><button type="button" class="bk-card" data-act="${esc(c.act)}"><span class="bk-pic">${L.thumb(c.pic)}</span><span class="bk-cap"><strong data-names="off">${esc(c.name)}</strong>${c.sub ? `<span>${esc(c.sub)}</span>` : ""}${c.price ? `<b>${esc(c.price)}</b>` : ""}</span></button></li>`).join("")}</ul></section>` : "";
}
/** Every other main page, each with its own picture. */
export function bsOthers(L: BsLook, now: string): string {
  const { t, esc } = L; return `<section class="bk-sec"><h2>${esc(t("bs_else"))}</h2><ul class="bk-others" data-order="alpha" data-menu="booking-pages" data-find="off">${BS_PAGES.filter((p) => p.id !== now).map((p) => `<li data-label="${esc(t(`bs_n_${p.id}`))}"><button type="button" class="bk-card" data-act="bk:page:${p.id}"><span class="bk-pic">${L.thumb(`hero-${p.id}`)}</span><span class="bk-cap"><strong>${esc(t(`bs_n_${p.id}`))}</strong><span>${esc(t(`bs_p_${p.id}`))}</span></span></button></li>`).join("")}</ul></section>`;
}
const BS_WHY = [["price", "ui-check"], ["calm", "ui-info"], ["change", "ui-edit"], ["help", "ui-user"]] as const, BS_ASK = ["sure", "change", "offline"] as const;
export function bsWhy(L: BsLook): string {
  const { t, esc } = L; return `<section class="bk-sec"><h2>${esc(t("bs_why"))}</h2><ul class="bk-why" data-order="fixed" data-why="most_used">${BS_WHY.map(([k, i]) => `<li><span class="bk-ic">${L.icon(i)}</span><strong>${esc(t(`bs_w_${k}`))}</strong><p>${esc(t(`bs_w_${k}_p`))}</p></li>`).join("")}</ul></section><section class="bk-sec bk-ask"><h2>${esc(t("bs_ask"))}</h2>${BS_ASK.map((k) => `<details><summary>${esc(t(`bs_q_${k}`))}</summary><p>${esc(t(`bs_a_${k}`))}</p></details>`).join("")}</section>`;
}
