/**
 * The website lynkomni.com (build section 5; catalog/site.v1.json). Every page is drawn here, from the registers only: the pages and
 * their titles from catalog/search.v1.json, every product from catalog/products.v1.json with its Lynk name, plain word and mark
 * (catalog/names.v1.json), its plans and prices from services/billing.py (whole US cents), its availability from the provider ledger,
 * every count from the registers and every company sentence from the locked company profile (blueprint 81). The same functions serve
 * the website emulator and the built site; nothing on a page is typed by hand.
 *
 * Design (owner, 29 November 2026; catalog/site.v1.json design): one theme at a time, never light and dark mixed on one page
 * (owner, 29 November 2026): the light theme is light all through and the dark theme dark all through, with the same design;
 * showcase sections are set apart by LynkOmni's own soft violet and blue tints of that theme; the home opens on the moving network of everything linked to LynkOmni and turns, on scroll, into real screens on a phone,
 * a tablet and a computer (labelled Sample); every product page plays a short walkthrough and then lets the visitor try it; movement
 * is rich but calm and stops under reduced motion and in Lite mode (ts/src/sitemotion.ts). Pages are plain strings (no DOM).
 */
import { copyFieldHtml } from "./copyfield.js";
import { slotHtml, whyHtml } from "./ads.js";
import { MESSAGES } from "./parts.generated.js";
import { featureKeys, featureLabel, featureRowHtml, firstTier, planCompareHtml, resolveTiers, valueHtml, whatYouGetHtml, type TierFeatures } from "./plans.js";
import { esc } from "./shell.js";
import { salesAnswer, type SaSales } from "./salesask.js";
import { canRun, type EmulatorRegister } from "./emulators.js";
import { checkResult, type CheckResult } from "./checks.js";
import { verifyText } from "./verify.js";
import type { VoteView } from "./votedemo.js";
import { BAR_MAX, barMake, barSvg } from "./barmake.js";
import type { FindItem, Found } from "./sitefind.js";
import { LOAN_MAX_MONTHS, LOAN_MAX_RATE_BP, loan, margin, plainDigits, readHundredths, type ToolId, CAM_LIMITS, cameraPlan, cameraTier, type CamField, BUTTON_WORDS_MAX, buttonCode, offerAddress } from "./freetools.js";
import { USERNAME_RULE } from "./usernames.generated.js";
import { check, handleFieldHtml, HANDLE_LABEL } from "./usernames.js";
import type { LiteChoice, LiteState } from "./lite.js";
import { TPL, TPL_LONG, type TemplateDesk, type TplKind } from "./doctemplates.js";
import { outputsHtml } from "./outputs.js";
import type { OutDoc } from "./outputs.js";
import { POLICY_FIELDS, policyMissing, type PolicyField, type PolicyIn } from "./shoppolicy.js";
import { QR_MAX_BYTES, qrSvg } from "./qr.js";
import { format, luhnOk } from "./idformat.js";
import { noticeHtml } from "./errorbox.js";
import { menuOrder } from "./navigation.js";
import { LITE_NAME } from "./footer.js";
import { aboutOf, forFamily, iconOf, nameById, nameLabel, namesIndexHtml, plainOf } from "./names.js";
import { NAME_INFO_KEYS } from "./nameinfo.js";

/** Every product page leads with its one-line description (web/nameinfo): importing the part makes those words travel with
 *  the page (web/emulators/build_data.py DEEP_WORDS), and "What is {name}?" is asked with the same words. */
export const SITE_NAME_INFO = NAME_INFO_KEYS;

type T = (k: string, vars?: Record<string, string | number>) => string;
export interface SearchPageLite { url: string; kind: string; title_key: string; description_key: string; breadcrumb: string[]; langs: "all" | string[] }
export interface SiteProduct { /** still being built (core/build_sections.py built): never shown as working */ soon?: boolean; family: string; name: string; page: string; group: string; tiers: string[]; cents: number[]; gate: string | null; picture: { light: string; dark: string };
  /** What each plan gives (billing FEATURES, each tier its own additions); present only once every feature of the product has words. */
  features?: TierFeatures[];
  /** Prices and limits are placeholders until the licensed partner is signed (catalog/site.v1.json placeholder_prices); said in the
   *  emulator's review panel only, never on the website (owner 2026-11-29: no build or rule notes on visitor pages). */
  placeholder?: boolean }
/** One Solutions page (catalog/site.v1.json solutions): a kind of customer and the products that fit it. */
export interface SiteSolution { id: string; path: string; entity: string; families: string[] }
export interface SiteGroup { id: string; label: string; families: string[] }
export interface SiteData { /** LynkDoc's pages, handed in by a page that carries them (ts/src/docslive.ts). */ docs?: (path: string, t: T) => { title: string; about: string } | null; templates?: { id: TplKind; path: string; family: string }[]; industries?: { id: string; families: string[] }[]; glossary?: { id: string; family: string }[]; tools?: { id: ToolId; path: string; family: string }[]; vote?: { trustees: number[]; small: number; board: number[]; host: string }; products: SiteProduct[]; groups: SiteGroup[]; pages: SearchPageLite[]; open: Record<string, string[]>;
  counts: { products: number; languages: number; packs: number; countries: number }; recommended: string; yearlyMonths: number;
  chart: Record<"light" | "dark", { svg: string; alt: string }>;
  /** What the Cookies page lists (catalog/storage.v1.json): every item kept on a device, the three kinds and what LynkOmni never does. */
  storage: { kinds: string[]; never: string[]; items: { id: string; place: string; kind: string; keep: string; synced: boolean }[] };
  /** Website pages planned for a later step (they say so plainly) and addresses removed for good (catalog/addresses.v1.json system gone). */
  planned?: string[]; gone?: string[]; solutions?: SiteSolution[]; contacts?: Record<string, string[]>;
  /** The families that have an API (catalog/apis.v1.json), for the developer pages. */
  apis?: string[];
  /** The honest comparisons with kinds of tools (catalog/site.v1.json comparisons) and LynkAssist's quality bars (catalog/assist-trust.v1.json). */
  comparisons?: { columns: string[]; lynkomni: Record<string, string>; pages: { id: string; path: string; values: Record<string, string>; families: string[] }[] };
  quality?: { samples: number; solved: number; wrong: number; runs: number; accepted: number };
  /** The public facts about the company (catalog/site.v1.json company), for the facts page's data. */
  company?: { made_by: string; founded: number; founder: string; city: string; country: string };
  /** Who LynkAssist hands a product question to and where it points when unsure (catalog/site.v1.json sales). */
  sales?: SaSales;
  /** The API price list (billing API_PRICES in whole US cents, API_FREE_MONTHLY, the Business discount in basis points, the developer family). */
  api?: { prices: Record<string, number>; free: Record<string, number>; discount_bps: number; family: string; discount_tier: string };
  /** Where a tracking number opens (catalog/addresses.v1.json shop_paths /track/{id}): the host and the kinds of number it takes. */
  track?: { base: string; kinds: string[] };
  /** LynkOmni's share of a delivery fee in basis points (billing SERVICE_FEES delivery_share_bps), only on deliveries it matched. */
  deliveryShareBps?: number;
  /** The ad rules (catalog/ads.v1.json): the kinds of ad by rule, and how many businesses' reports pause one. */
  adPolicy?: { categories: Record<"blocked" | "age_sensitive" | "regulated", string[]>; reports: number };
  /** What each built emulator needs to run (catalog/emulators.v1.json), for Will It Work?. */
  runs?: EmulatorRegister["emulators"];
  /** Works with LynkOmni: the kinds of hardware the products use (catalog/drivers.v1.json). */
  /** What LynkMap knows of each country (catalog/map.v1.json geo, catalog/map-countries.v1.json) and the credit every map carries. */
  map?: { left: string[]; mph: string[]; power: Record<string, [string[], number, number[]]>; shared: Record<string, string[]>; credit: string };
  /** The makers' models that were checked, beside their kind (catalog/device-models.v1.json). */
  models?: { kind: string; name: string }[];
  hardware?: { id: string; by: string[]; std: string[]; used: string[] }[];
  /** The pictures of the connection guides (visuals guide-connect-*), in both themes; the steps beside each say the same in words. */
  guides?: Record<"usb" | "bluetooth" | "network", { light: string; dark: string }> }
export type DemoDevice = "phone" | "tablet" | "computer";
/** canSend is false on the published website until the cloud that takes the report runs: the page then shows the safety desk's address. */
export interface SiteReal { text: string; asked: string | null; what: string; where: string; state: "" | "bad" | "sent"; canSend: boolean }
export interface SiteDevice { size: "small" | "phone" | "tablet" | "large"; touch: boolean; keys: boolean; camera: boolean; sound: boolean }
/** What a page needs from its host: words, language, theme, country, the logo, the emblem and icons, and what the visitor has done. */
/** The Country and language sheet (LITE UPDATE 96): the choosers ready as options, light mode, and what the Lite web app can do now. */
export interface SiteSettings { open: boolean; langs: string; countries: string; choice: LiteChoice; state: LiteState; install: boolean; card?: string; installed: boolean; ready: boolean; missing: string }
export interface SiteLook {
  /** The website's chat (CHAT IDENTITY 119, ts/src/sitechat.ts): its button in the header and, while it is open, the conversation. */
  chat?: { button: string; panel: string };
  /** The LynkSaver orbit (ts/src/orbitsite.ts, a later part): small in the top bar, and the large one of the home page's band. */
  orbit?: { small: string; panel: string; band: string; mix?: string; beside?: string };
  /** Search, the picture resizer and Tell us what you need: what the person typed, on this page only. */
  find?: { q: string; html: string }; photo?: () => string; logoTool?: () => string; policy?: { v: PolicyIn; tried: boolean; doc: OutDoc | null }; write?: Record<string, string>;
  set?: SiteSettings; tpl?: TemplateDesk; currency?: string; tool?: { v: Record<string, string>; asked: Record<string, string> | null; copied?: string }; countryName?: string; compare?: string[]; vote?: VoteView; t: T; lang: string; dark: boolean; country: string; locale: string; logo: string; emblem: string; icon: (id: string) => string; menu: boolean; notified: string[];
  demo: { device: DemoDevice; offline: boolean; trying: boolean }; calcTier: number; group: string;
  /** Prices for a year (10 months' price, billing YEARLY_MONTHS) instead of a month: the visitor's Monthly or Yearly choice. */
  yearly?: boolean; yearlyMonths?: number;
  /** The product question box: what is typed and what was last asked (kept on the page only, never stored or sent). */
  ask?: { q: string; asked: string; none?: boolean };
  /** The sample ad on the advertiser page: whether its answer is open and whether it was reported (kept on the page only). */
  ad?: { why: boolean; reported: boolean };
  /** Is it real? and Report a fake: what is pasted, what was last checked, and the report being written (kept on the page only). */
  real?: SiteReal;
  /** The Track box: what is typed and what was last looked for (kept on the page only). */
  track?: { q: string; asked: string; none?: boolean };
  /** Will It Work?: what the visitor says the device has. It starts from what this browser reports and stays on the page. */
  dev?: SiteDevice;
  /** How many settings Clear my settings just removed on this device (the Cookies page says so), or null before. */
  cleared?: number | null }

export const SITE_ORIGIN = "https://lynkomni.com";
/** The address of a website page in one language: the language is its first step (/fr/pricing, /zh-hans/pricing: always small letters, as every address); English has none. The same rule
 *  as ts/src/pagehead.ts langUrl, which writes the served page's head; the website itself carries no head tags. */
export const LANGUAGE_FOLDERS: Record<string, string> = { hr: "hr-hr" };   // catalog/addresses.v1.json system.languages.folders: that code is a product page
export function addressIn(url: string, lang: string): string {
  const u = new URL(url);
  return lang === "en" ? u.href : `${u.origin}/${LANGUAGE_FOLDERS[lang] ?? lang.toLowerCase()}${u.pathname === "/" ? "" : u.pathname}`;
}
/** The path of a page on the website, or null for a product that lives on its own host (built in its own section). */
export const pathOf = (p: SiteProduct): string | null => (p.page.startsWith("/") ? p.page : null);
export const productAt = (d: SiteData, path: string): SiteProduct | undefined => d.products.find((p) => p.page === path);
export const pageAt = (d: SiteData, path: string): SearchPageLite | undefined => d.pages.find((p) => new URL(p.url).pathname === path);
/** The Lynk name that carries a product's plain word, description and mark (LynkMotion's three products share one name). */
const nameOf = (p: SiteProduct): string => forFamily(p.family) ?? p.name;
/** True when the product works in this country: every product without a gate, and a regulated one once its partner is signed. */
export const isOpen = (d: SiteData, p: SiteProduct, country: string): boolean => !p.soon && (!p.gate || (d.open[country] ?? []).includes(p.gate));
const siteGroupOf = (d: SiteData, id: string): SiteProduct[] => (d.groups.find((g) => g.id === id)?.families ?? []).map((f) => d.products.find((p) => p.family === f)).filter((p): p is SiteProduct => Boolean(p));
/** How tall a group card's heading and padding are, counted in product rows, when the groups are shared out over the columns. */
const GROUP_HEAD = 1.76;
const siteOrdered = (d: SiteData): SiteProduct[] => d.groups.flatMap((g) => siteGroupOf(d, g.id));

/** A price from whole cents, in the reader's own number format (US dollars: the person's own currency shows when they pay). */
/** One number formatter per language and style, kept: building a formatter is slow, and a pricing page shows hundreds of prices. */
const SITE_FMT = new Map<string, Intl.NumberFormat>();
function siteFmt(locale: string, o: Intl.NumberFormatOptions): Intl.NumberFormat {
  const k = `${locale}|${JSON.stringify(o)}`; let f = SITE_FMT.get(k);
  if (!f) { f = new Intl.NumberFormat(locale, o); SITE_FMT.set(k, f); }
  return f;
}
export function usd(cents: number, locale: string): string {
  try { return siteFmt(locale, { style: "currency", currency: "USD", minimumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100); }
  catch { return `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`; }
}
const percentText = (share: number, locale: string): string => { try { return siteFmt(locale, { style: "percent", maximumFractionDigits: 0 }).format(share); } catch { return `${Math.round(share * 100)}%`; } };
const num = (n: number, locale: string): string => { try { return siteFmt(locale, {}).format(n); } catch { return String(n); } };
/** A plan's price as the visitor chose to see it: a month, or a year at 10 months' price (billing yearly_cents). */
const periodCents = (L: SiteLook, cents: number): number => (L.yearly ? cents * (L.yearlyMonths ?? 10) : cents);
const priceText = (L: SiteLook, cents: number): string => (cents === 0 ? L.t("ws_tier_free") : L.t(L.yearly ? "ws_year" : "ws_month", { price: usd(periodCents(L, cents), L.locale) }));
/** Monthly or Yearly: one switch for every price on the page; Yearly says what it saves. */
function periodHtml(L: SiteLook): string {
  const t = L.t, free = 12 - (L.yearlyMonths ?? 10);
  return `<div class="ws-period" role="group" aria-label="${esc(t("ws_billing"))}"><button type="button" class="ws-periodbtn" data-act="site:period:month" aria-pressed="${!L.yearly}">${esc(t("ws_monthly"))}</button><button type="button" class="ws-periodbtn" data-act="site:period:year" aria-pressed="${!!L.yearly}">${esc(t("ws_yearly"))} <span class="ws-saveflag">${esc(t("ws_months_free", { n: free }))}</span></button></div>`;
}
export const link = (path: string, inner: string, cls = "", label = ""): string => `<a href="${esc(path)}" data-go="${esc(path)}"${cls ? ` class="${cls}"` : ""}${label ? ` aria-label="${esc(label)}"` : ""}>${inner}</a>`;
/** A product's own mark from the brand module (the names register says which), never a product name drawn in a picture. */
const mark = (L: SiteLook, p: SiteProduct, cls = "ws-mark"): string => { const id = iconOf(nameOf(p)); return id ? `<span class="${cls}" aria-hidden="true">${L.icon(id)}</span>` : ""; };
/** The mark alone, for a planet of the LynkSaver orbit. */
export const siteMarkOf = (L: SiteLook, p: SiteProduct): string => { const id = iconOf(nameOf(p)); return id ? L.icon(id) : ""; };
const plainLine = (L: SiteLook, p: SiteProduct): string => `<span class="ws-plain">${esc(plainOf(nameOf(p), L.t))}</span>`;
const nameBlock = (L: SiteLook, p: SiteProduct): string => `${mark(L, p)}<span class="ws-nb"><strong>${esc(p.name)}</strong>${plainLine(L, p)}</span>`;
export const reveal = (inner: string, cls = ""): string => `<section class="ws-sec ws-reveal${cls ? ` ${cls}` : ""}"><div class="ws-wrap">${inner}</div></section>`;
const showSec = (inner: string, cls = ""): string => `<section class="ws-sec ws-show ws-reveal${cls ? ` ${cls}` : ""}"><div class="ws-glow" aria-hidden="true"></div><div class="ws-wrap">${inner}</div></section>`;
const notifyOrStart = (L: SiteLook, open: boolean, key: string): string => open ? `${link("/start", esc(L.t("ws_start")), "ws-primary ws-big")}`
  : `<span class="ws-soon" role="status">${L.icon("ui-info")}<span>${esc(L.t("ws_coming"))}</span></span>${L.notified.includes(key) ? `<span class="ws-note" role="status">${esc(L.t("ws_notify_done"))}</span>` : `<button type="button" class="ws-ghost ws-big" data-act="site:notify:${esc(key)}">${esc(L.t("ws_notify"))}</button>`}`;

/** The header (catalog/navigation.v1.json header.website): Skip to content, the logo home, Products with every product in its group,
 *  Solutions, Getting paid, Pricing, Developers, country and language, Open LynkOmni. On a phone the menu folds behind one button. */
export function siteHeaderHtml(d: SiteData, L: SiteLook): string {
  const t = L.t;
  // MENU ORDER (owner 2026-12-18): the groups, the products in each group and the header's links are alphabetical in the
  // reader's language (ts/src/menuorder.ts sorts them before the page is painted); Open LynkOmni stays the call to action.
  const groups = d.groups.map((g) => `<section class="ws-mgroup" data-label="${esc(t(`ws_g_${g.id}`))}"><h3>${esc(t(`ws_g_${g.id}`))}</h3><ul data-order="alpha" data-find="off" data-menu="web:${esc(g.id)}">${siteGroupOf(d, g.id).map((p) => `<li>${link(pathOf(p) ?? p.page, nameBlock(L, p))}</li>`).join("")}</ul></section>`).join("");
  return `<a class="ws-skip" href="#main">${esc(t("ws_skip"))}</a><header class="ws-head"><div class="ws-bar">${link("/", L.logo, "ws-logo", `LynkOmni: ${t("ws_home")}`)}
    <div class="ws-tools">${L.orbit ? `<span class="ob-slot">${L.orbit.small}</span>` : ""}${link("/search", L.icon("ui-search"), "ws-ghost ws-findbtn", t("action_search"))}${L.chat?.button ?? ""}<button type="button" class="ws-ghost ws-globe" data-act="site:globe" aria-expanded="${L.set?.open ?? false}" aria-controls="wsSet" aria-label="${esc(t("ws_country_lang"))}">${L.icon("ui-globe")}<span>${esc(L.country === "XX" ? L.lang : `${L.country} · ${L.lang}`)}</span></button>
    <button type="button" class="ws-primary ws-toolopen" data-act="site:app">${esc(t("ws_open"))}</button><button type="button" class="ws-menubtn" data-act="site:menu" aria-expanded="${L.menu}" aria-controls="wsMenu">${L.icon(L.menu ? "ui-close" : "ui-menu")}<span>${esc(t(L.menu ? "ws_close" : "ws_menu"))}</span></button></div>
    <nav class="ws-nav${L.menu ? " open" : ""}" id="wsMenu" aria-label="${esc(t("ws_products"))}">${link("/search", `${L.icon("ui-search")}<span>${esc(t("action_search"))}</span>`, "ws-ghost ws-navfind")}<span class="ws-navitems" data-order="alpha" data-menu="web:header"><details class="ws-products" data-place="first" data-label="${esc(t("ws_products"))}"><summary>${esc(t("ws_products"))}</summary><div class="ws-mega" data-order="alpha" data-find="off" data-menu="web:groups">${groups}</div></details>
    ${link("/solutions", esc(t("ws_solutions")))}${link("/payments", esc(t("ws_pay_nav")))}${link("/pricing", esc(t("ws_pricing")))}${link("/developers", esc(t("ws_developers")))}</span><button type="button" class="ws-primary ws-navopen" data-act="site:app">${esc(t("ws_open"))}</button></nav>
    ${settingsHtml(L)}${L.chat?.panel ?? ""}${L.orbit?.panel ?? ""}
</div></header>`;
}
const liteWhy = (L: SiteLook, s: SiteSettings): string => (s.state.why === "choice" ? "" : `<p class="ws-setnote" role="status">${esc(L.t(`ws_lt_why_${s.state.why}`))}</p>`);
/** Light mode: Automatic, On or Off, with why it is on or off now. */
export function lightModeHtml(L: SiteLook): string {
  const t = L.t, s = L.set; if (!s) return "";
  return `<div class="ws-light"><h3>${esc(t("ws_lt_light"))}</h3><p>${esc(t("ws_lt_light_about"))}</p><div class="ws-chips" role="group" aria-label="${esc(t("ws_lt_light"))}">${(["auto", "on", "off"] as const).map((c) => `<button type="button" class="ws-chipbtn" data-act="site:lite:${c}" aria-pressed="${s.choice === c}">${esc(t(`ws_lt_${c}`))}</button>`).join("")}</div>${liteWhy(L, s)}</div>`;
}
/** Country, language and light mode in one place, under the globe button. */
function settingsHtml(L: SiteLook): string {
  const t = L.t, s = L.set; if (!s?.open) return "";
  const pick = (id: string, word: string, own: string, options: string, now: string): string => `<label class="field" for="${id}"><span>${esc(t(word))}</span><select id="${id}" data-own-from="${own}" data-own-word="${own === "country" ? "mo_your_country" : "mo_your_languages"}" data-set="${own}">${options.replace(`value="${esc(now)}"`, `value="${esc(now)}" selected`)}</select></label>`;
  return `<section class="ws-set" id="wsSet" aria-label="${esc(t("ws_country_lang"))}"><div class="ws-setrow">${pick("wsSetCountry", "ws_lt_country", "country", s.countries, L.country)}${pick("wsSetLang", "ws_lt_language", "languages", s.langs, L.lang)}</div>${s.missing ? noticeHtml(t, { level: "error", field: "wsSetLang", text: t("ws_lt_missing", { name: s.missing }), how: t("ws_lt_missing_how") }) : ""}${lightModeHtml(L)}<p class="ws-ctas"><button type="button" class="ws-ghost" data-act="site:globe">${esc(t("ws_close"))}</button></p></section>`;
}

/** The label that opens every hero: a soft violet pill with a mark (the LynkOmni emblem, or the product's own mark) and a few
 *  words that say something the headline does not (the meaning of the name, the product's group, a locked company line). Big
 *  enough to read at a glance, never louder than the headline (owner, 29 November 2026). */
export const eyebrow = (art: string, words: string): string => `<p class="ws-eyebrow"><span class="ws-ebmark" aria-hidden="true">${art}</span><span>${esc(words)}</span></p>`;
export function crumbs(L: SiteLook, trail: [string, string][]): string {
  return `<nav class="ws-crumbs" aria-label="${esc(L.t("ws_crumbs"))}"><ol data-order="fixed" data-why="steps">${trail.map(([path, label], i) => `<li>${i === trail.length - 1 ? `<span aria-current="page">${esc(label)}</span>` : link(path, esc(label))}</li>`).join("")}</ol></nav>`;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Moving parts: each is drawn complete and still; ts/src/sitemotion.ts only adds movement where the visitor allows it.

/** "Linking everything": LynkOmni's emblem (brand module) at the centre and every product's mark on two rings around it, each joined
 *  to the centre by a line a light runs along. Every mark is a link to its product; the order is the menu order. */
export function networkHtml(d: SiteData, L: SiteLook): string {
  const list = siteOrdered(d), inner = list.slice(0, 12), outer = list.slice(12);
  // Every mark starts at its own share of the ring and the two rings turn slowly in opposite directions (web/shell/site.css
  // ws-orbit); they stop while a person points at or focuses the network, so a mark is never moving when it is picked.
  const at = (i: number, n: number): string => `--a:${Math.round((360 * i) / n - 90)}deg;--d:${((i % 7) * 0.4).toFixed(1)}s`;
  // Each mark carries its name and plain word for the label that pops up beside it (ts/src/sitemotion.ts wireNetTips): the Lynk name
  // is never translated, the plain word is in the reader's language. Screen readers already hear both from the link's own name.
  const ring = (ps: SiteProduct[], cls: string): string => ps.map((p, i) => {
    const plain = plainOf(nameOf(p), L.t), href = pathOf(p) ?? p.page;
    return `<li class="ws-node ${cls}" style="${at(i, ps.length)}"><a href="${esc(href)}" data-go="${esc(href)}" class="ws-nlink" aria-label="${esc(`${p.name}: ${plain}`)}" data-tip-name="${esc(p.name)}" data-tip-plain="${esc(plain)}">${mark(L, p, "ws-nmark")}</a></li>`;
  }).join("");
  const spokes = (ps: SiteProduct[], cls: string): string => ps.map((_, i) => `<i class="${cls}" style="${at(i, ps.length)}"></i>`).join("");
  return `<div class="ws-net" role="group" aria-label="${esc(L.t("ws_net_label"))}"><div class="ws-ring ws-ring-in" aria-hidden="true"></div><div class="ws-ring ws-ring-out" aria-hidden="true"></div>
    <div class="ws-spokes" aria-hidden="true">${spokes(inner, "ws-in")}${spokes(outer, "ws-out")}</div><ul class="ws-nodes">${ring(inner, "ws-in")}${ring(outer, "ws-out")}</ul><div class="ws-core" aria-hidden="true">${L.emblem}</div><div class="ws-ntip" aria-hidden="true" data-names="off" hidden><strong></strong><span></span></div></div>`;
}
/** The states a record moves through, with their words (queued, sent, accepted, confirmed); without internet it waits as queued. */
const statesHtml = (L: SiteLook, offline: boolean): string =>
  `<ol class="ws-states${offline ? " off" : ""}">${(offline ? ["queued"] : ["queued", "sent", "accepted", "confirmed"]).map((s, i) => `<li class="chip st-${s}" style="--i:${i}">${L.icon(`status-${s}`)}<span>${esc(L.t(`st_${s}`))}</span></li>`).join("")}</ol>`;
/** A sample screen inside a device frame: what LynkOmni shows there, labelled Sample, with sample amounts in whole cents. */
function sampleScreen(L: SiteLook, kind: DemoDevice, offline = false): string {
  const t = L.t, money = (c: number): string => usd(c, L.locale);
  const top = (k: string): string => `<p class="ws-scrtop"><strong>${esc(t(k))}</strong><span class="ws-tag">${esc(t("ws_sample"))}</span></p>`;
  if (kind === "phone") return `<div class="ws-scr">${top("ws_s_sale")}<ul class="ws-lines"><li><span>${esc(t("ws_s_item1"))}</span><span>${money(450)}</span></li><li><span>${esc(t("ws_s_item2"))}</span><span>${money(1200)}</span></li></ul>
    <p class="ws-total"><span>${esc(t("ws_s_total"))}</span><strong>${money(1650)}</strong></p>${statesHtml(L, offline)}</div>`;
  if (kind === "tablet") return `<div class="ws-scr">${top("ws_s_invoice")}<ul class="ws-lines"><li><span>${esc(t("ws_s_item1"))}</span><span>${money(18000)}</span></li><li><span>${esc(t("ws_s_item2"))}</span><span>${money(30000)}</span></li></ul>
    <p class="ws-total"><span>${esc(t("ws_s_total"))}</span><strong>${money(48000)}</strong></p>${statesHtml(L, offline)}</div>`;
  const week = [42000, 51500, 38000, 60250, 72000, 91000, 30500], max = Math.max(...week);
  return `<div class="ws-scr">${top("ws_s_week")}<div class="ws-chart" aria-hidden="true">${week.map((v, i) => `<i style="--h:${Math.round((v / max) * 100)}%;--i:${i}"></i>`).join("")}</div>
    <p class="ws-total"><span>${esc(t("ws_s_total"))}</span><strong>${money(week.reduce((a, b) => a + b, 0))}</strong></p></div>`;
}
const deviceHtml = (L: SiteLook, kind: DemoDevice, inner: string, extra = ""): string =>
  `<figure class="ws-dev ws-dev-${kind}"${extra}><div class="ws-glass">${inner}</div><figcaption>${esc(L.t(`ws_d_${kind}`))}</figcaption></figure>`;

// ---------------------------------------------------------------------------------------------------------------------------------
// Pages

/** The number a person typed, pasted or read out as a tracking number: a whole tracking address, or the number with or without its
 *  dashes and in any script's digits. Null when it is not one the tracking page takes (its kind, 12 digits and its check digit). */
export function trackNumber(kinds: string[], typed: string): string | null {
  const latin = typed.normalize("NFKC").replace(/\p{Nd}/gu, (ch) => { let c = ch.codePointAt(0)!, n = 0; while (n < 9 && /\p{Nd}/u.test(String.fromCodePoint(c - 1))) { c -= 1; n += 1; } return ch >= "0" && ch <= "9" ? ch : String(n % 10); });
  const m = /^LO([A-Z]{3,4})(\d{12})$/.exec((latin.trim().split("/track/").pop() ?? "").split(/[?#]/)[0]!.toUpperCase().replace(/[\s.\-\u2010-\u2015]/g, ""));
  return m && kinds.includes(`LO${m[1]}`) && luhnOk(m[2]!) ? format(m[1]!, m[2]!) : null;
}
/** The Track box (TRACKING UPDATE, blueprint 72.9): a person types the number of an order or a delivery and goes to its public
 *  tracking page, with no account. The box only checks the number's form; the tracking page alone says what it may show. */
function trackBoxHtml(d: SiteData, L: SiteLook, help = false): string {
  const t = L.t, k = d.track, a = L.track ?? { q: "", asked: "" };
  if (!k) return "";
  const id = a.asked ? trackNumber(k.kinds, a.asked) : null, url = id ? `${k.base}${id}` : "";
  const out = !a.asked ? ("none" in a && a.none ? noticeHtml(t, { level: "error", field: "wsTrack", text: t("fd_must_type"), fix: { label: t("ws_tk_label"), focus: "wsTrack" } }) : "") : id ? `<div class="bl-answer" role="status"><p class="ws-addr" translate="no">${esc(id)}</p>${link(url, esc(t("ws_tk_open")), "ws-primary")}</div>`
    : noticeHtml(t, { level: "error", field: "wsTrack", text: t("ws_tk_bad"), how: t("ws_tk_how") });
  const more = help ? `<ul class="ws-tkhelp">${[1, 2, 3].map((i) => `<li>${esc(t(`ws_tk_${i}`))}</li>`).join("")}</ul><p>${link("/how-it-works", esc(t("ws_hiw_nav")), "ws-textlink")}</p>` : "";
  return `<section class="ws-panel ws-ask ws-track"><h2>${esc(t("ws_tk_title"))}</h2><p>${esc(t("ws_tk_lead"))}</p><div class="bl-askrow"><label class="field" for="wsTrack"><span>${esc(t("ws_tk_label"))}</span><input type="text" id="wsTrack" dir="ltr" data-in="site:track" value="${esc(a.q)}" placeholder="${esc(format("ORD", "123456789012"))}" autocomplete="off" autocapitalize="characters" spellcheck="false"${a.asked && !id ? ' aria-invalid="true"' : ""}></label><button type="button" class="ws-primary" data-act="site:track">${esc(t("ws_tk_btn"))}</button></div>${out}${more}</section>`;
}
/** Everything below a page's first section on a phone, with its main action always within reach at the bottom (INTERFACE UPDATE
 *  73.9, the sticky button). It appears once the first section is scrolled past and never covers the footer. */
const withSticky = (inner: string, action: string): string => `<div class="ws-afterhero">${inner}<div class="ws-stick">${action}</div></div>`;
/** The home page (company profile, blueprint 81.2): the tag phrase and the plain line over the moving network; real screens on three
 *  devices; the counts from the registers; every product group in packed columns that leave no empty space; never stops; built on trust and grows with you; the close. */
export function homeHtml(d: SiteData, L: SiteLook): string {
  const t = L.t, c = d.counts;
  const hero = `<section class="ws-hero ws-show"><div class="ws-glow" aria-hidden="true"></div><div class="ws-wrap ws-herogrid"><div class="ws-herotext">${eyebrow(L.emblem, t("ws_profile_link_title"))}<h1 class="ws-display">${esc(t("ws_tagline"))}</h1>
    <p class="ws-lead">${esc(t("ws_plain_line"))}</p><p class="ws-ctas">${link("/start", esc(t("ws_start")), "ws-primary ws-big")}${link("/pricing", esc(t("ws_see_pricing")), "ws-ghost ws-big")}</p></div>${networkHtml(d, L)}</div>
    <p class="ws-meaning"><strong>${esc(t("ws_profile_link_title"))}</strong> ${esc(t("ws_profile_link"))}</p></section>`;
  const live = reveal(`<div class="ws-sechead"><h2>${esc(t("ws_live_title"))}</h2><p class="ws-lead">${esc(t("ws_profile_devices"))}</p></div>
    <div class="ws-devices ws-rise">${deviceHtml(L, "phone", sampleScreen(L, "phone"))}${deviceHtml(L, "computer", sampleScreen(L, "computer"))}${deviceHtml(L, "tablet", sampleScreen(L, "tablet"))}</div>`, "ws-live");
  const counter = (n: number, key: string): string => `<li><strong class="ws-count" data-count="${n}">${esc(num(n, L.locale))}</strong><span>${esc(t(key))}</span></li>`;
  const counts = reveal(`<ul class="ws-counts">${counter(c.products, "ws_c_products")}${counter(c.languages, "ws_c_languages")}${counter(c.countries, "ws_c_countries")}</ul>`, "ws-band");
  // The product groups are shared out over three columns so the columns come out as level as possible (largest first into the
  // shortest column), and every column ends with one card that grows to meet the others (your set of plans, Getting paid, Start free):
  // no group card is stretched and no space is left empty. On a narrow screen the columns simply follow one another.
  const cols: { h: number; gs: SiteGroup[] }[] = [{ h: 0, gs: [] }, { h: 0, gs: [] }, { h: 0, gs: [] }];
  [...d.groups].sort((x, y) => y.families.length - x.families.length).forEach((g) => { const c = cols.reduce((m, x) => (x.h < m.h ? x : m)); c.gs.push(g); c.h += g.families.length + GROUP_HEAD; });
  cols.forEach((c) => c.gs.sort((x, y) => d.groups.indexOf(x) - d.groups.indexOf(y)));
  const groupCard = (g: SiteGroup): string => `<li class="ws-slide"><h3>${esc(t(`ws_g_${g.id}`))}</h3><ul>${siteGroupOf(d, g.id).map((p) => `<li>${link(pathOf(p) ?? p.page, nameBlock(L, p))}</li>`).join("")}</ul></li>`;
  const pos = d.products.find((p) => p.family === "lynkpos");
  const pic = (p?: SiteProduct): string => (p ? `<span class="ws-pic" aria-hidden="true">${L.dark ? p.picture.dark : p.picture.light}</span>` : "");
  const tile = (art: string, head: string, text: string, path: string, label: string): string => `<li class="ws-slide ws-filltile">${art}<h3>${esc(head)}</h3><p>${esc(text)}</p>${link(path, esc(label), "ws-ghost")}</li>`;
  const tiles = [tile(`<span class="ws-pic ws-emblem" aria-hidden="true">${L.emblem}</span>`, t("sb_mix"), t("sb_line"), "/pricing", t("ws_see_pricing")),
    tile(pic(pos), t("ws_pay_nav"), t("ws_pay_title"), "/payments", t("ws_pay_nav")),
    tile(`<span class="ws-pic ws-emblem" aria-hidden="true">${L.emblem}</span>`, t("ws_start"), t("ws_plain_line"), "/start", t("ws_start"))];
  const byHeight = [...cols].sort((x, y) => x.h - y.h);
  const groupsSec = reveal(`<div class="ws-sechead"><h2>${esc(t("ws_explore"))}</h2></div>
    <div class="ws-groups">${cols.map((c) => `<ul class="ws-gcol">${c.gs.map(groupCard).join("")}${tiles[byHeight.indexOf(c)] ?? ""}</ul>`).join("")}</div>`);
  const never = showSec(`<div class="ws-split"><div><h2>${esc(t("ws_profile_never_title"))}</h2><p class="ws-lead">${esc(t("ws_profile_never"))}</p></div>
    <div class="ws-flow">${deviceHtml(L, "phone", sampleScreen(L, "phone", true))}<span class="ws-wire" aria-hidden="true"><i></i></span>${deviceHtml(L, "phone", sampleScreen(L, "phone"))}</div></div>`);
  const trust = reveal(`<div class="ws-split ws-cards2"><article class="ws-panel"><h2>${esc(t("ws_profile_trust_title"))}</h2><p>${esc(t("ws_profile_trust"))}</p></article>
    <article class="ws-panel"><h2>${esc(t("ws_profile_grow_title"))}</h2><p>${esc(t("ws_profile_grow"))}</p><p>${link("/pricing", esc(t("ws_see_pricing")), "ws-ghost")}</p></article></div>`);
  const close = showSec(`<h2 class="ws-display">${esc(t("ws_tagline"))}</h2><p class="ws-ctas">${link("/start", esc(t("ws_start")), "ws-primary ws-big")}</p>`, "ws-close");
  const saver = L.orbit?.band ? reveal(`<div class="ws-sechead"><h2>${esc(t("sb_line"))}</h2><p class="ws-lead">${esc(t("sb_band"))}</p></div>${L.orbit.band}`, "ws-saver") : "";   // added below the first screen; it replaces nothing (SAVER 13)
  return hero + saver + live + counts + groupsSec + reveal(trackBoxHtml(d, L)) + never + trust + close;
}

/** The plans of one product as cards: each tier's name and its monthly price from billing (Free first, always). */
export function plansHtml(L: SiteLook, p: SiteProduct, recommended: string, to?: (key: string) => string): string {
  return `<ul class="ws-tiers">${p.tiers.map((tier, i) => `<li class="ws-tier${i === 0 ? " free" : ""}${tier === recommended ? " best" : ""}" style="--i:${i}">${tier === recommended ? `<span class="ws-best">${esc(L.t("ws_recommended"))}</span>` : ""}<h3>${esc(L.t(`ws_tier_${tier}`))}</h3><p class="ws-price">${esc(priceText(L, p.cents[i] ?? 0))}</p>
    ${p.features ? whatYouGetHtml(p.features, p.tiers, i, L.t, L.locale, L.icon) : ""}${link("/start", esc(i === 0 ? L.t("ws_start") : L.t("ws_choose", { tier: L.t(`ws_tier_${tier}`) })), i === 0 ? "ws-primary" : "ws-ghost")}</li>`).join("")}</ul>${p.features ? planCompareHtml(p.features, p.tiers, L.t, L.locale, L.icon, recommended, to) : ""}`;
}
/** The walkthrough on a product page: the product on the devices people already own. It plays by itself (sitemotion: the device
 *  changes every few seconds); Try it yourself stops it and lets the visitor pick the device and switch the internet off, to watch a
 *  record wait as queued and then go on to confirmed. */
function demoScreen(L: SiteLook, p: SiteProduct): string {
  return deviceHtml(L, L.demo.device, `<div class="ws-scr ws-prodscr"><p class="ws-scrtop">${mark(L, p)}<strong>${esc(p.name)}</strong><span class="ws-tag">${esc(L.t("ws_sample"))}</span></p>
    <span class="ws-pic" aria-hidden="true">${L.dark ? p.picture.dark : p.picture.light}</span>${statesHtml(L, L.demo.offline)}</div>`, ` data-device="${L.demo.device}"`);
}
function demoHtml(L: SiteLook, p: SiteProduct): string {
  const t = L.t, D = L.demo;
  const tabs = (["phone", "tablet", "computer"] as const).map((k) => `<button type="button" class="ws-chipbtn" data-act="site:device:${k}" aria-pressed="${D.device === k}">${esc(t(`ws_d_${k}`))}</button>`).join("");
  const controls = D.trying ? `<div class="ws-democtl" role="group" aria-label="${esc(t("ws_try"))}">${tabs}<button type="button" class="ws-chipbtn" data-act="site:offline" aria-pressed="${D.offline}">${esc(t("ws_offline"))}</button></div>
    <p class="ws-note" role="status">${esc(t(D.offline ? "ws_offline_note" : "ws_online_note"))}</p>`
    : `<p class="ws-ctas"><button type="button" class="ws-ghost" data-act="site:try">${esc(t("ws_try"))}</button></p>`;
  return `<div class="ws-demo${D.trying ? " trying" : " auto"}" data-demo>${demoScreen(L, p)}${controls}</div>`;
}
/** The device of the walkthrough at this address alone, for the host to swap in as it moves on: its buttons stay where they are. */
export function productDemoHtml(d: SiteData, L: SiteLook, path: string): string { const p = productAt(d, path); return p ? demoScreen(L, p) : ""; }
const card = (L: SiteLook, p: SiteProduct): string =>
  `<li class="ws-card">${link(pathOf(p) ?? p.page, `<span class="ws-pic" aria-hidden="true">${L.dark ? p.picture.dark : p.picture.light}</span>${nameBlock(L, p)}`)}</li>`;
/** A product page: name and plain word, its description, the walkthrough, availability in this country (otherwise "Coming to your
 *  country soon." with Notify me, told once), its plans, and more from its group. */
export function productHtml(d: SiteData, L: SiteLook, p: SiteProduct): string {
  const t = L.t, nm = nameOf(p), open = isOpen(d, p, L.country);
  const parent = p.page.split("/").slice(0, -1).join("/");
  const trail: [string, string][] = [["/", t("ws_home")], ...(parent && pageAt(d, parent) ? [[parent, nm] as [string, string]] : []), [p.page, p.name]];
  const more = siteGroupOf(d, p.group).filter((x) => x.family !== p.family);
  return `<section class="ws-hero ws-show ws-producthero"><div class="ws-glow" aria-hidden="true"></div><div class="ws-wrap ws-herogrid"><div class="ws-herotext">${crumbs(L, trail)}
    ${eyebrow(L.icon(iconOf(nameOf(p)) ?? "ui-info"), t(`ws_g_${p.group}`))}<h1 class="ws-display">${nameLabel(nm === p.name ? nm : p.name, t, "header")}</h1>
    ${nm !== p.name ? `<p class="ws-plainline">${esc(plainOf(nm, t))}</p>` : ""}<p class="ws-lead">${esc(aboutOf(nm, t))}</p><p class="ws-ctas">${notifyOrStart(L, open, p.family)}${open ? link("/pricing", esc(t("ws_see_pricing")), "ws-ghost ws-big") : ""}</p></div>${demoHtml(L, p)}</div></section>
    ${withSticky(`${reveal(`<div class="ws-sechead"><h2>${esc(t("ws_plans"))}</h2>${periodHtml(L)}</div>${L.orbit?.beside ?? ""}${plansHtml(L, p, d.recommended)}<p class="ws-ctas">${link(`${p.page}/pricing`, esc(t("ws_pp_title", { name: p.name })), "ws-textlink")}${link("/pricing", esc(t("ws_compare")), "ws-textlink")}</p>`)}
    ${p.family === "lynkvote" ? reveal(moreList(L, "web:vote", votePages(L))) : ""}${p.family === "lynkmap" ? reveal(moreList(L, "web:map-product", [["/map/coverage", t("ws_mv_nav")], ["/developers/docs", nameById("docs") ?? ""]])) : ""}${p.family === "lynkcheck" ? reveal(moreList(L, "web:check-product", [["/verify", t("ws_vf_nav")], ["/check/coverage", t("ws_cv_nav")]])) : ""}${p.family === "lynkassist" ? reveal(moreList(L, "web:assist", [["/assistant/quality", t("ws_aq_nav")]])) : ""}${more.length ? reveal(`<div class="ws-sechead"><h2>${esc(t("ws_more_in", { group: t(`ws_g_${p.group}`) }))}</h2></div><ul class="ws-cards">${more.map((x) => card(L, x)).join("")}</ul>`) : ""}`, notifyOrStart(L, open, p.family))}`;
}
/** The LynkMotion page: its three products, for land, sea and air. */
export function motionHtml(d: SiteData, L: SiteLook): string {
  const list = d.products.filter((p) => p.page.startsWith("/motion/"));
  const nm = list[0] ? nameOf(list[0]) : "";
  return `<section class="ws-hero ws-show"><div class="ws-glow" aria-hidden="true"></div><div class="ws-wrap"><div class="ws-herotext">${crumbs(L, [["/", L.t("ws_home")], ["/motion", nm]])}${list[0] ? eyebrow(L.icon(iconOf(nameOf(list[0])) ?? "ui-info"), L.t(`ws_g_${list[0].group}`)) : ""}<h1 class="ws-display">${nameLabel(nm, L.t, "header")}</h1>
    <p class="ws-lead">${esc(L.t("ws_motion_lead"))}</p></div></div></section>${reveal(`<ul class="ws-cards ws-cards-big">${list.map((p) => card(L, p)).join("")}</ul>`)}`;
}
/** The page about getting paid (blueprint 100): every service that takes money is paid through licensed partners; LynkOmni never
 *  holds the money. Until a partner is signed in the country it says "Coming to your country soon." with Notify me. */
export function paymentsHtml(d: SiteData, L: SiteLook): string {
  const t = L.t, open = (d.open[L.country] ?? []).includes("payments");
  return `<section class="ws-hero ws-show"><div class="ws-glow" aria-hidden="true"></div><div class="ws-wrap ws-herogrid"><div class="ws-herotext">${crumbs(L, [["/", t("ws_home")], ["/payments", t("ws_pay_nav")]])}${eyebrow(L.emblem, t("ws_profile_trust_title"))}<h1 class="ws-display">${esc(t("ws_pay_title"))}</h1>
    <p class="ws-lead">${esc(t("ws_pay_lead"))}</p><p class="ws-ctas">${notifyOrStart(L, open, "payments")}</p></div>${deviceHtml(L, "phone", sampleScreen(L, "phone"))}</div></section>
    ${reveal(`<div class="ws-split ws-cards2"><article class="ws-panel"><h2>${esc(t("ws_profile_trust_title"))}</h2><p>${esc(t("ws_profile_trust"))}</p></article><article class="ws-panel"><h2>${esc(t("ws_profile_never_title"))}</h2><p>${esc(t("ws_profile_never"))}</p></article></div>`)}`;
}
/** The pricing page: the LynkSaver plan mixer (ts/src/orbitsite.ts), every product's plans by group, and the
 *  price ladder chart (visuals module). Every figure comes from billing. */
/** The Developers tab of the Pricing page: the API price list, read only from billing (API_PRICES in whole cents). Each row names
 *  its use, its price by unit and what a paid developer plan includes each month. A price in billing with no row here fails the tests. */
export const API_ROWS: [string, string, "each" | "k" | "month" | "m" | "stops", string][] = [
  ["tracking_shipment_cents", "ws_ap_tracking", "each", "tracked_shipments"], ["geocoding_per_1000_cents", "ws_ap_geocoding", "k", "geocoding"],
  ["routing_per_1000_cents", "ws_ap_routing", "k", "routing"], ["routing_25_stops_per_1000_cents", "ws_ap_routing25", "stops", ""],
  ["map_tiles_per_1000_cents", "ws_ap_tiles", "k", "map_tiles"], ["offline_region_month_cents", "ws_ap_offline", "month", ""],
  ["zone_events_per_1000_cents", "ws_ap_zone", "k", ""], ["lynkstat_queries_per_1000_cents", "ws_ap_stat", "k", ""],
  ["lynkassist_requests_per_1000_cents", "ws_ap_assist", "k", ""], ["translation_per_million_chars_cents", "ws_ap_translation", "m", ""]];
function apiPricesHtml(d: SiteData, L: SiteLook): string {
  const t = L.t, a = d.api;
  if (!a) return "";
  const price = (cents: number, unit: string): string => { const p = usd(cents, L.locale);
    return unit === "each" ? t("ws_ap_each", { price: p }) : unit === "month" ? t("ws_month", { price: p }) : unit === "m" ? t("ws_ap_chars", { price: p, n: num(1000000, L.locale) }) : t("ws_ap_per", { price: p, n: num(1000, L.locale) }); };
  const rows = API_ROWS.filter(([k]) => k in a.prices).map(([k, label, unit, free]) => `<tr><th scope="row">${esc(t(label, { n: num(25, L.locale) }))}</th><td data-tier="${esc(t("ws_ap_price"))}">${esc(price(a.prices[k]!, unit))}</td><td data-tier="${esc(t("ws_ap_free"))}">${free && a.free[free] ? esc(num(a.free[free]!, L.locale)) : ""}</td></tr>`).join("");
  const dev = d.products.find((p) => p.family === a.family);
  const pct = percentText(a.discount_bps / 10000, L.locale);
  return `<div class="ws-pgroup ws-apiprices"><h2>${esc(t("ws_ap_title"))}</h2><p class="ws-lead">${esc(t("ws_ap_lead"))}</p><table class="ws-ptable"><thead><tr><th scope="col">${esc(t("ws_ap_use"))}</th><th scope="col">${esc(t("ws_ap_price"))}</th><th scope="col">${esc(t("ws_ap_free"))}</th></tr></thead><tbody>${rows}</tbody></table>
    <p class="ws-pfnote">${esc(t("ws_ap_free_note"))}</p><p class="ws-pfnote">${esc(t("ws_ap_discount", { plan: t(`ws_tier_${a.discount_tier}`), percent: pct }))}</p>${dev ? `<p>${link(pathOf(dev) ?? dev.page, esc(dev.name), "ws-textlink")}</p>` : ""}</div>`;
}
export function pricingHtml(d: SiteData, L: SiteLook): string {
  const t = L.t, cols = ["free", "plus", "pro", "max"];
  const shown = L.group ? d.groups.filter((g) => g.id === L.group) : d.groups;
  const chips = `<div class="ws-chips" role="group" aria-label="${esc(t("ws_products"))}"><button type="button" class="ws-chipbtn" data-act="site:group:" aria-pressed="${!L.group}">${esc(t("ws_all"))}</button>${d.groups.map((g) =>
    `<button type="button" class="ws-chipbtn" data-act="site:group:${g.id}" aria-pressed="${L.group === g.id}">${esc(t(`ws_g_${g.id}`))}</button>`).join("")}${d.api ? `<button type="button" class="ws-chipbtn" data-act="site:group:api" aria-pressed="${L.group === "api"}">${esc(t("ws_developers"))}</button>` : ""}</div>`;
  const row = (p: SiteProduct): string => `<tr><th scope="row">${link(pathOf(p) ?? p.page, nameBlock(L, p))}</th>${p.tiers.map((tier, i) =>
    `<td data-tier="${esc(t(`ws_tier_${tier}`))}">${p.tiers.length === 4 && tier !== cols[i] ? `<span class="ws-tiername">${esc(t(`ws_tier_${tier}`))}</span> ` : ""}${esc(priceText(L, p.cents[i] ?? 0))}</td>`).join("")}</tr>`;
  const chart = d.chart[L.dark ? "dark" : "light"];
  return `<section class="ws-hero ws-pricehero"><div class="ws-wrap"><div class="ws-herotext">${crumbs(L, [["/", t("ws_home")], ["/pricing", t("ws_pricing")]])}${eyebrow(L.emblem, t("ws_profile_grow_title"))}<h1 class="ws-display">${esc(t("ws_pricing"))}</h1>
    <p class="ws-lead">${esc(t("ws_pricing_lead"))}</p>${periodHtml(L)}</div></div></section>
    ${withSticky(`${reveal(`<div class="ws-sechead"><h2>${esc(t("sb_mix"))}</h2><p class="ws-lead">${esc(t("sb_mix_lead"))}</p></div>${L.orbit?.mix ?? ""}`, "ws-saver")}
    ${reveal(`${chips}${L.group === "api" ? apiPricesHtml(d, L) : ""}${shown.map((g) => `<div class="ws-pgroup"><h2>${esc(t(`ws_g_${g.id}`))}</h2><table class="ws-ptable"><thead><tr><th scope="col">${esc(t("ws_product"))}</th>${cols.map((c) => `<th scope="col"${c === d.recommended ? ' class="best"' : ""}>${esc(t(`ws_tier_${c}`))}${c === d.recommended ? ` <span class="ws-best">${esc(t("ws_recommended"))}</span>` : ""}</th>`).join("")}</tr></thead><tbody>${siteGroupOf(d, g.id).map(row).join("")}</tbody></table></div>`).join("")}`)}${reveal(`<figure class="ws-figure"><div class="ws-chartimg" role="img" aria-label="${esc(chart.alt)}">${chart.svg}</div></figure>`)}${priceQuestions(L)}`, link("/start", esc(t("ws_start")), "ws-primary ws-big"))}`;
}
/** The Cookies page (COOKIE UPDATE, blueprint 99), drawn from the storage register only: what LynkOmni never does, everything it keeps
 *  on a device by kind (what for, where, how long, whether it follows the account), and Your choices with Clear my settings. */
export function cookiesHtml(d: SiteData, L: SiteLook): string {
  const t = L.t, st = d.storage;
  const never = `<ul class="ws-never">${st.never.map((n) => `<li>${L.icon("ui-close")}<span>${esc(t(`ws_ck_never_${n}`))}</span></li>`).join("")}</ul>`;
  const table = (kind: string): string => {
    const rows = st.items.filter((i) => i.kind === kind);
    if (!rows.length) return `<p class="ws-ck-none">${esc(t(`ws_ck_none_${kind}`))}</p>`;
    return `<table class="ws-ptable ws-cktable"><thead><tr><th scope="col">${esc(t("ws_ck_what"))}</th><th scope="col">${esc(t("ws_ck_where"))}</th><th scope="col">${esc(t("ws_ck_how_long"))}</th><th scope="col">${esc(t("ws_ck_follows"))}</th></tr></thead><tbody>${rows.map((i) =>
      `<tr><th scope="row">${esc(t(`ws_ck_${i.id}`))}</th><td data-tier="${esc(t("ws_ck_where"))}">${esc(t(`ws_ck_place_${i.place}`))}</td><td data-tier="${esc(t("ws_ck_how_long"))}">${esc(t(`ws_ck_keep_${i.keep}`))}</td><td data-tier="${esc(t("ws_ck_follows"))}">${esc(t(i.synced ? "ws_ck_synced" : "ws_ck_device_only"))}</td></tr>`).join("")}</tbody></table>`;
  };
  const kinds = st.kinds.map((k) => `<div class="ws-pgroup" id="ck-${k}"><h2>${esc(t(`ws_ck_kind_${k}`))}</h2><p class="ws-lead">${esc(t(`ws_ck_kind_${k}_about`))}</p>${table(k)}</div>`).join("");
  const done = L.cleared == null ? "" : `<p class="ws-soon" role="status">${L.icon("ui-check")}<span>${esc(t("ws_ck_cleared", { n: L.cleared }))}</span></p>`;
  const choices = `<article class="ws-panel" id="choices"><h2>${esc(t("ws_ck_choices"))}</h2><p>${esc(t("ws_ck_choices_about"))}</p><p>${esc(t("ws_ck_gpc"))}</p>
    <p class="ws-ctas"><button type="button" class="ws-ghost" data-act="site:clear">${esc(t("ws_ck_clear"))}</button></p><p class="ws-ck-note">${esc(t("ws_ck_clear_keeps"))}</p>${done}</article>`;
  return `<section class="ws-hero ws-pricehero"><div class="ws-wrap"><div class="ws-herotext">${crumbs(L, [["/", t("ws_home")], ["/legal/cookies", t("ws_ck_nav")]])}${eyebrow(L.emblem, t("ws_ck_eyebrow"))}<h1 class="ws-display">${esc(t("ws_ck_title"))}</h1>
    <p class="ws-lead">${esc(t("ws_ck_lead"))}</p></div></div></section>
    ${reveal(`<div class="ws-split ws-cards2"><article class="ws-panel"><h2>${esc(t("ws_ck_never"))}</h2>${never}</article>${choices}</div>`)}${reveal(kinds)}`;
}
/** A page the build has not reached yet: said plainly, with the way home (never a placeholder text). */
export function laterHtml(L: SiteLook, path: string): string {
  return `<section class="ws-hero"><div class="ws-wrap"><div class="ws-herotext">${crumbs(L, [["/", L.t("ws_home")], [path, path.startsWith("https://") ? path.split("/").pop()! : path]])}<p class="ws-soon" role="status">${L.icon("ui-info")}<span>${esc(L.t("ws_later"))}</span></p><p>${link("/", esc(L.t("ws_home")), "ws-ghost")}</p></div></div></section>`;
}
/** Where to go from a page that is not there: the home page, pricing, Names A to Z and help, all real pages. */
function wayOnHtml(L: SiteLook): string {
  const t = L.t;
  return `<ul class="ws-wayon">${[["/", t("ws_home")], ["/pricing", t("ws_pricing")], ["/names", t("nm_az_title")]].map(([h, w]) => `<li>${link(h!, esc(w!), "ws-ghost")}</li>`).join("")}</ul>`;
}
/** The designed not-found page (the served page answers 404): said plainly, never blaming the visitor, with ways on. */
export function notFoundHtml(L: SiteLook, path: string): string {
  return `<section class="ws-hero"><div class="ws-wrap"><div class="ws-herotext">${crumbs(L, [["/", L.t("ws_home")], [path, path]])}<h1 class="ws-display">${esc(L.t("ws_nf_title"))}</h1>
    <p class="ws-lead">${esc(L.t("ws_nf_text"))}</p>${wayOnHtml(L)}</div></div></section>`;
}
/** The designed gone page for an address removed for good (the served page answers 410). */
export function goneHtml(L: SiteLook, path: string): string {
  return `<section class="ws-hero"><div class="ws-wrap"><div class="ws-herotext">${crumbs(L, [["/", L.t("ws_home")], [path, path]])}<h1 class="ws-display">${esc(L.t("ws_gone_title"))}</h1>
    <p class="ws-lead">${esc(L.t("ws_gone_text"))}</p>${wayOnHtml(L)}</div></div></section>`;
}
/** Names A to Z (lynkomni.com/names): every Lynk name with its plain word and what it does, from the names register. */
export function namesPageHtml(L: SiteLook): string {
  return `<section class="ws-hero ws-pricehero"><div class="ws-wrap"><div class="ws-herotext">${crumbs(L, [["/", L.t("ws_home")], ["/names", L.t("nm_az_title")]])}${eyebrow(L.emblem, L.t("ws_profile_link_title"))}<h1 class="ws-display">${esc(L.t("nm_az_title"))}</h1>
    <p class="ws-lead">${esc(L.t("nm_az_note"))}</p></div></div></section><div class="ws-wrap ws-names">${namesIndexHtml(L.t, L.icon, true)}</div>`;
}
/** What a served page answers: 200 for a page (a planned page says so plainly), 410 for an address removed for good, 404 for anything else. */
export function statusOf(d: SiteData, path: string): 200 | 404 | 410 {
  if ((d.gone ?? []).includes(path)) return 410;
  if (d.track && path.startsWith(d.track.base)) return 200;      // the public tracking page, on the shop's own host
  if (pricingProduct(d, path) || featureAt(d, path) || termAt(d, path) || d.docs?.(path, (k) => k)) return 200;
  if (path === "/" || path === "/search" || path === "/pricing" || path === "/motion" || path === "/payments" || path === "/legal/cookies" || path === "/names" || productAt(d, path) || pageAt(d, path) || (d.planned ?? []).includes(path)) return 200;
  return 404;
}
/** The company pages (locked company profile, blueprint 81): About (step 7), Newsroom (the press boilerplate, step 9), Investors (the
 *  elevator pitch, step 8) and Careers (the core values, step 5). Their words are the profile's own, word for word; the language
 *  count is read from the build and never typed; each email address comes from catalog/contacts.v1.json for that page. */
export const contactOf = (d: SiteData, path: string): string => (d.contacts?.[path] ?? [])[0] ?? "";
const contactBox = (L: SiteLook, d: SiteData, path: string, key: string): string => { const a = contactOf(d, path); return a ? `<article class="ws-panel ws-contact"><h2>${esc(L.t(key))}</h2><p class="ws-addr" translate="no">${esc(a)}</p></article>` : ""; };
const langWord = (d: SiteData, L: SiteLook): { languages: string } => ({ languages: num(d.counts.languages, L.locale) });
function companyHero(L: SiteLook, path: string, nav: string, title: string, lead: string, long = false): string {
  return `<section class="ws-hero ws-show"><div class="ws-glow" aria-hidden="true"></div><div class="ws-wrap"><div class="ws-herotext">${crumbs(L, [["/", L.t("ws_home")], [path, nav]])}${eyebrow(L.emblem, nav)}<h1 class="ws-display${long ? " ws-long" : ""}">${esc(title)}</h1>${lead ? `<p class="ws-lead">${esc(lead)}</p>` : ""}</div></div></section>`;
}
export function aboutHtml(d: SiteData, L: SiteLook): string {
  const t = L.t, n = langWord(d, L);
  const glance = [1, 2, 3, 4, 5].map((i) => `<li>${esc(t(`ws_ab_glance${i}`, n))}</li>`).join("");
  const panel = (k: string): string => `<article class="ws-panel"><h2>${esc(t(`ws_profile_${k}_title`))}</h2><p>${esc(t(`ws_profile_${k}`))}</p></article>`;
  return companyHero(L, "/about", t("ws_ab_nav"), t("ws_ab_def"), t("ws_ab_body", n), true)
    + reveal(`<div class="ws-split ws-cards2"><article class="ws-panel"><h2>${esc(t("ws_ab_mission_h"))}</h2><p class="ws-statement">${esc(t("ws_ab_mission"))}</p></article><article class="ws-panel"><h2>${esc(t("ws_ab_vision_h"))}</h2><p class="ws-statement">${esc(t("ws_ab_vision"))}</p></article></div>`)
    + reveal(`<div class="ws-sechead"><h2>${esc(t("ws_ab_glance"))}</h2></div><ul class="ws-glance ws-solhub" data-order="fixed" data-why="most_used">${glance}</ul>`)
    + reveal(`<div class="ws-split ws-cards2">${panel("grow")}${panel("never")}${panel("trust")}${panel("link")}</div>`)
    + reveal(`<div class="ws-split ws-cards2"><article class="ws-panel"><p class="ws-statement">${esc(t("ws_tagline"))}</p><p>${esc(t("ws_ab_made"))}</p></article>${contactBox(L, d, "/about", "ws_co_write")}</div>${moreList(L, "web:about-more", [["/about/facts", t("ws_fx_nav")], ["/newsroom", t("ws_nr_nav")], ["/brand", t("ws_br_nav")]])}`);
}
/** Comparisons with kinds of tools (LynkReach comparisons): the hub shows every kind side by side; each kind says first when it is
 *  enough, then when LynkOmni helps. No company is ever named. The values come from catalog/site.v1.json comparisons. */
function comparisonTable(d: SiteData, L: SiteLook, ids: string[]): string {
  const t = L.t, c = d.comparisons!, pages = c.pages.filter((p) => ids.includes(p.id)), heads = [...pages.map((p) => t(`ws_cq_${p.id}`)), "LynkOmni"], values = [...pages.map((p) => p.values), c.lynkomni];
  const word = (v: string): string => (v === "yes" ? t("ws_cq_yes") : v === "no" ? t("ws_cq_no") : t("ws_cq_some"));
  return `<table class="pl-table ws-pctable" data-names="off" data-cols="${values.length > 2 ? 3 : 2}"><thead><tr><th scope="col"><span class="sr">${esc(t("ws_cq_side"))}</span></th>${heads.map((h) => `<th scope="col">${esc(h)}</th>`).join("")}</tr></thead><tbody>${c.columns.map((k) => `<tr><th scope="row">${esc(t(`ws_cq_c_${k}`))}</th>${values.map((v, i) => `<td data-tier="${esc(heads[i]!)}">${esc(word(v[k] ?? "some"))}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
}
export function comparisonsHtml(d: SiteData, L: SiteLook, path: string): string {
  const t = L.t, all = d.comparisons!.pages, one = all.find((p) => p.path === path), name = (id: string): string => t(`ws_cq_${id}`), side = `<div class="ws-sechead"><h2>${esc(t("ws_cq_side"))}</h2></div>`;
  const others = (skip?: string): [string, string][] => all.filter((p) => p.id !== skip).map((p) => [p.path, name(p.id)]);
  if (!one) return plainHero(L, [["/", t("ws_home")], ["/comparisons", t("ws_cq_nav")]], t("ws_cq_nav"), t("ws_cq_title"), t("ws_cq_lead"))
    + reveal(`<ul class="ws-cards ws-solcards" data-order="alpha" data-find="off" data-menu="web:comparisons">${menuOrder(all.map((p) => ({ id: p.id, label: name(p.id), p })), L.lang).map((x) => `<li class="ws-card ws-solcard" data-label="${esc(x.label)}">${link(x.p.path, `<strong class="ws-soltitle">${esc(x.label)}</strong><span class="ws-soltext">${esc(t(`ws_cq_${x.id}_helps`))}</span>`)}</li>`).join("")}</ul>`)
    + reveal(`${side}${comparisonTable(d, L, all.map((p) => p.id))}`) + reveal(moreList(L, "web:comparisons-more", [["/pricing/compare", t("ws_pc_nav")], ["/solutions", t("ws_solutions")], ["/about/facts", t("ws_fx_nav")]]));
  const panel = (h: string, x: string): string => `<article class="ws-panel"><h2>${esc(t(h))}</h2><p>${esc(t(x))}</p></article>`, fit = one.families.map((f) => d.products.find((p) => p.family === f)).filter((p): p is SiteProduct => Boolean(p));
  return plainHero(L, [["/", t("ws_home")], ["/comparisons", t("ws_cq_nav")], [path, name(one.id)]], t("ws_cq_nav"), t("ws_cq_one", { name: name(one.id) }), t("ws_cq_lead"))
    + reveal(`<div class="ws-split ws-cards2">${panel("ws_cq_enough_h", `ws_cq_${one.id}_enough`)}${panel("ws_cq_helps_h", `ws_cq_${one.id}_helps`)}</div>`)
    + reveal(`${side}${comparisonTable(d, L, [one.id])}<p class="ws-solopen">${esc(t("ws_cq_move"))}</p>`)
    + reveal(`<div class="ws-sechead"><h2>${esc(t("ws_products"))}</h2></div><ul class="ws-cards ws-solcards ws-solhub" data-order="alpha" data-find="off" data-menu="web:comparison-products">${menuOrder(fit.map((p) => ({ id: p.family, label: p.name, p })), L.lang).map((x) => solCard(L, x.p)).join("")}</ul>${moreList(L, "web:comparison-more", others(one.id))}`);
}
/** LynkAssist's public quality page: the bars of catalog/assist-trust.v1.json in plain words, and an honest "no scores yet". */
export function assistQualityHtml(d: SiteData, L: SiteLook): string {
  const t = L.t, q = d.quality!, pct = (bp: number): string => new Intl.NumberFormat(L.locale, { style: "percent", maximumFractionDigits: 2 }).format(bp / 10000), name = nameById("assist") ?? t("ws_products");
  const points = [t("ws_aq_1", { n: num(q.samples, L.locale), m: pct(q.solved), k: pct(q.wrong) }), t("ws_aq_2", { n: num(q.runs, L.locale), m: pct(q.accepted) }), t("ws_aq_3")];
  return plainHero(L, [["/", t("ws_home")], ["/assistant", name], ["/assistant/quality", t("ws_aq_nav")]], t("ws_aq_nav"), t("ws_aq_title"), t("ws_aq_lead"))
    + reveal(`<div class="ws-dlcards ws-trlist ws-bzlist">${points.map((p) => `<p class="ws-panel"><span>${esc(p)}</span></p>`).join("")}</div><p class="ws-soon ws-after" role="status">${L.icon("ui-info")}<span>${esc(t("ws_aq_none"))}</span></p>${moreList(L, "web:quality-more", [["/assistant", name], ["/trust", t("ws_tr_nav")]])}`);
}
/** The public facts page (LynkReach, blueprint 97.6): one page a reader, a journalist or an AI assistant can quote. The counts come
 *  from the registers, the company line from the locked profile, each product's words from the names register and its lowest paid
 *  price from billing (never for a price that is still a placeholder). What LynkOmni is not is said as plainly as what it is. Every
 *  claim here, as on every page, names its proof in catalog/claims.v1.json (core/claims.py). */
export function factsHtml(d: SiteData, L: SiteLook): string {
  const t = L.t, c = d.counts;
  const count = (n: number, key: string): string => `<li><strong class="ws-count">${esc(num(n, L.locale))}</strong><span>${esc(t(key))}</span></li>`;
  const panel = (h: string, text: string): string => `<article class="ws-panel"><h2>${esc(t(h))}</h2><p>${esc(t(text))}</p></article>`;
  const list = menuOrder(d.products.map((p) => ({ id: p.family, label: p.name, p })), L.lang).map((x) => x.p);
  const card = (p: SiteProduct): string => {
    const paid = p.cents.filter((x) => x > 0), from = paid.length && !p.placeholder ? `<span class="ws-soltext">${esc(t("ws_ask_from", { price: priceText(L, Math.min(...paid)) }))}</span>` : "";
    return `<li class="ws-card ws-solcard" data-label="${esc(p.name)}">${link(pathOf(p) ?? p.page, `${nameBlock(L, p)}<span class="ws-soltext">${esc(aboutOf(nameOf(p), t))}</span>${from}`)}</li>`;
  };
  return plainHero(L, [["/", t("ws_home")], ["/about", t("ws_ab_nav")], ["/about/facts", t("ws_fx_nav")]], t("ws_fx_nav"), t("ws_fx_title"), t("ws_fx_lead"))
    + reveal(`<ul class="ws-counts">${count(c.products, "ws_c_products")}${count(c.languages, "ws_c_languages")}${count(c.countries, "ws_c_countries")}</ul>`, "ws-band")
    + reveal(`<div class="ws-split ws-cards2">${panel("ws_fx_what", "ws_ab_def")}${panel("ws_fx_who", "ws_ab_made")}${panel("ws_fx_cost", "ws_pricing_lead")}${panel("ws_offline", "ws_profile_never")}</div>`)
    + reveal(`<div class="ws-sechead"><h2>${esc(t("ws_fx_not"))}</h2></div>${pointList(t, "ws_fx_n", 5, "")}`)
    + reveal(`<div class="ws-split ws-cards2">${panel("ws_fx_name_h", "ws_fx_name")}${panel("ws_fx_check_h", "ws_fx_check")}${panel("ws_faq_q_country", "ws_faq_a_country")}<article class="ws-panel"><h2>${esc(t("ws_fx_wrong_h"))}</h2><p>${esc(t("ws_fx_wrong"))}</p><p class="ws-addr" translate="no">${esc(contactOf(d, "/about") ?? "")}</p></article></div>`)
    + reveal(`<div class="ws-sechead"><h2>${esc(t("ws_products"))}</h2></div><ul class="ws-cards ws-solcards" data-order="alpha" data-find="off" data-menu="web:facts">${list.map(card).join("")}</ul>${moreList(L, "web:facts-more", [["/names", t("nm_az_title")], ["/pricing", t("ws_pricing")], ["/newsroom", t("ws_nr_nav")], ["/trust", t("ws_tr_nav")]])}`);
}
export function newsroomHtml(d: SiteData, L: SiteLook): string {
  const t = L.t;
  return companyHero(L, "/newsroom", t("ws_nr_nav"), t("ws_nr_nav"), t("ws_nr_lead"))
    + reveal(`<p class="ws-soon" role="status">${L.icon("ui-info")}<span>${esc(t("ws_nr_none"))}</span></p>`)
    + reveal(`<div class="ws-split ws-cards2"><article class="ws-panel"><h2>${esc(t("ws_nr_about"))}</h2><p>${esc(t("ws_nr_boiler", langWord(d, L)))}</p></article>${contactBox(L, d, "/newsroom", "ws_nr_media")}</div>${moreList(L, "web:newsroom-more", [["/about/facts", t("ws_fx_nav")], ["/about", t("ws_ab_nav")], ["/brand", t("ws_br_nav")]])}`);
}
export function investorsHtml(d: SiteData, L: SiteLook): string {
  const t = L.t;
  const pitch = [1, 2, 3, 4].map((i) => `<p>${esc(t(`ws_inv_p${i}`, langWord(d, L)))}</p>`).join("");
  return companyHero(L, "/investors", t("ws_inv_nav"), t("ws_ab_mission"), t("ws_inv_lead"))
    + reveal(`<div class="ws-split ws-cards2"><article class="ws-panel ws-pitch">${pitch}<p class="ws-statement">${esc(t("ws_tagline"))}</p></article>${contactBox(L, d, "/investors", "ws_inv_contact")}</div>`);
}
export function careersHtml(d: SiteData, L: SiteLook): string {
  const t = L.t;
  const values = [1, 2, 3, 4, 5, 6].map((i) => `<li class="ws-panel"><span class="ws-stepno" aria-hidden="true">${esc(num(i, L.locale))}</span><h3>${esc(t(`ws_val${i}`))}</h3><p>${esc(t(`ws_val${i}_text`))}</p></li>`).join("");
  return companyHero(L, "/careers", t("ws_car_nav"), t("ws_ab_mission"), t("ws_car_lead"))
    + reveal(`<div class="ws-sechead"><h2>${esc(t("ws_car_values"))}</h2></div><ol class="ws-steps ws-values" data-order="fixed" data-why="numbered">${values}</ol>`)
    + reveal(`<div class="ws-split ws-cards2"><article class="ws-panel"><p class="ws-soon" role="status">${L.icon("ui-info")}<span>${esc(t("ws_car_none"))}</span></p></article>${contactBox(L, d, "/careers", "ws_co_write")}</div>`);
}
/** Contact, the help page and the safety page: every address comes from catalog/contacts.v1.json for its page, every Lynk name from
 *  the names register with its own description, and nobody is ever asked for a password, PIN or code. */
const svcCard = (L: SiteLook, id: string, path: string): string => { const nm = nameById(id) ?? ""; const ic = iconOf(nm);
  return `<li class="ws-card ws-solcard" data-label="${esc(nm)}">${link(path, `${ic ? `<span class="ws-mark" aria-hidden="true">${L.icon(ic)}</span>` : ""}<span class="ws-nb"><strong>${esc(nm)}</strong><span class="ws-plain">${esc(plainOf(nm, L.t))}</span></span><span class="ws-soltext">${esc(aboutOf(nm, L.t))}</span>`)}</li>`; };
const neverAsk = (L: SiteLook): string => `<p class="ws-soon ws-never" role="note">${L.icon("ui-info")}<span>${esc(L.t("ws_ct_never"))}</span></p>`;
export function contactHtml(d: SiteData, L: SiteLook): string {
  const t = L.t, safety = nameById("safety") ?? "";
  const rows: [string, string][] = [[t("ws_ct_general"), "/contact"], [t("ws_ct_help"), "/support"], [safety, "/safety"], [t("ws_ct_vuln"), "/trust/disclosure"], [t("ws_nr_nav"), "/newsroom"],
    [t("ws_inv_nav"), "/investors"], [t("ws_car_nav"), "/careers"], [t("ws_ct_ent"), "/enterprise"], [t("ws_ct_partner"), "/partners"]];
  const cards = menuOrder(rows.map(([label, path]) => ({ id: path, label, path })), L.lang).map((r) => `<li class="ws-panel ws-contact" data-label="${esc(r.label)}"><h2>${r.path === "/contact" ? esc(r.label) : link(r.path, esc(r.label))}</h2><p class="ws-addr" translate="no">${esc(contactOf(d, r.path))}</p></li>`).join("");
  return companyHero(L, "/contact", t("ws_ct_nav"), t("ws_ct_nav"), t("ws_ct_lead"))
    + reveal(`<ul class="ws-dlcards ws-ctcards" data-order="alpha" data-find="off" data-menu="web:contact">${cards}</ul><p class="ws-solopen">${esc(t("ws_ct_reply"))}</p>${neverAsk(L)}`);
}
function nameHero(L: SiteLook, path: string, id: string, lead: string): string {
  const nm = nameById(id) ?? "";
  return `<section class="ws-hero ws-show"><div class="ws-glow" aria-hidden="true"></div><div class="ws-wrap"><div class="ws-herotext">${crumbs(L, [["/", L.t("ws_home")], [path, nm]])}${eyebrow(iconOf(nm) ? L.icon(iconOf(nm)!) : L.emblem, plainOf(nm, L.t))}<h1 class="ws-display">${nameLabel(nm, L.t, "header")}</h1><p class="ws-lead">${esc(lead)}</p></div></div></section>`;
}
/** LynkMarket, the public marketplace (MARKETPLACE UPDATE, blueprint 104), and its Delivery page: information only until build
 *  section 7 opens it. They say what the agreed rules promise: every category, pickup or delivery, one tracking code from LynkOmni,
 *  delivered only on the hand-over code, and full checks before anyone carries an order. LynkOmni's share comes from billing. */
export function marketHtml(d: SiteData, L: SiteLook): string {
  const t = L.t;
  return nameHero(L, "/marketplace", "market", t("ws_mk_lead"))
    + reveal(`${pointList(t, "ws_mk", 4)}<p class="ws-solopen">${esc(t("ws_mk_law"))}</p><p class="ws-soon ws-after" role="status">${L.icon("ui-info")}<span>${esc(t("ws_coming"))}</span></p>`)
    + reveal(`<div class="ws-split ws-cards2"><article class="ws-panel"><h2>${esc(t("ws_mk_sell"))}</h2><p>${esc(t("ws_mk_sell_text"))}</p><p>${link("/start", esc(t("ws_start")), "ws-ghost")}</p></article>
      <article class="ws-panel"><h2>${esc(t("ws_dv_nav"))}</h2><p>${esc(t("ws_dv_lead"))}</p><p>${link("/marketplace/delivery", esc(t("ws_dv_title")), "ws-textlink")}</p></article></div>`)
    + reveal(moreList(L, "web:market", [["/solutions/merchants", t("ws_sol_merchants")], ["/solutions/suppliers", t("ws_sol_suppliers")], ["/payments", t("ws_pay_nav")]]));
}
export function deliveryHtml(d: SiteData, L: SiteLook): string {
  const t = L.t, market = nameById("market") ?? "", pct = percentText((d.deliveryShareBps ?? 0) / 10000, L.locale);
  const join = [1, 2, 3].map((i) => `<li>${esc(t(`ws_dv_j${i}`))}</li>`).join("") + (d.deliveryShareBps ? `<li>${esc(t("ws_dv_j4", { percent: pct }))}</li>` : "");
  return plainHero(L, [["/", t("ws_home")], ["/marketplace", market], ["/marketplace/delivery", t("ws_dv_nav")]], t("ws_dv_nav"), t("ws_dv_title"), t("ws_dv_lead"))
    + reveal(`${pointList(t, "ws_dv", 3)}<p class="ws-soon ws-after" role="status">${L.icon("ui-info")}<span>${esc(t("ws_coming"))}</span></p>`)
    + reveal(`<article class="ws-panel"><h2>${esc(t("ws_dv_join"))}</h2><ul class="ws-tkhelp">${join}</ul></article>${trackBoxHtml(d, L)}`, "ws-stack")
    + reveal(moreList(L, "web:delivery", [["/marketplace", market], ["/partners", t("ws_ct_partner")], ["/safety", nameById("safety") ?? ""]]));
}
/** The ad policy (ADS UPDATE, blueprint 79): every kind of ad by its rule, read from catalog/ads.v1.json; a kind added there needs
 *  its words (ws_po_cat_<id>) in the same change, or the tests fail. */
export function adPolicyHtml(d: SiteData, L: SiteLook): string {
  const t = L.t, p = d.adPolicy, kinds = ["blocked", "age_sensitive", "regulated"] as const;
  const group = (k: typeof kinds[number]): string => `<article class="ws-panel"><h2>${esc(t(`ws_po_${k}`))}</h2><ul class="ws-tkhelp" data-order="alpha" data-find="off" data-menu="web:ads-${k}">${menuOrder((p?.categories[k] ?? []).map((c) => ({ id: c, label: t(`ws_po_cat_${c}`) })), L.lang).map((c) => `<li data-label="${esc(c.label)}">${esc(c.label)}</li>`).join("")}</ul></article>`;
  return plainHero(L, [["/", t("ws_home")], ["/ads", t("ws_ad_nav")], ["/ads/policy", t("ws_po_nav")]], t("ws_po_nav"), t("ws_po_title"), t("ws_po_lead"))
    + reveal(`<div class="ws-pocols">${kinds.map(group).join("")}</div>`)
    + reveal(`<div class="ws-poboxes"><article class="ws-panel"><h2>${esc(t("ws_po_where"))}</h2><p>${esc(t("ws_po_never"))}</p></article>
      <article class="ws-panel"><h2>${esc(t("ws_po_do"))}</h2><ul class="ws-tkhelp"><li>${esc(t("ws_po_person"))}</li><li>${esc(t("ws_po_business"))}</li><li>${esc(t("ws_po_reports", { n: num(p?.reports ?? 0, L.locale) }))}</li></ul></article></div>${moreList(L, "web:policy", [["/ads", t("ws_ad_nav")], ["/safety", nameById("safety") ?? ""]])}`);
}
/** The shortest side of each screen size a visitor can choose, in px: the sizes the emulator register asks for (240, 320, 480, 540). */
const DEV_SIDE: Record<SiteDevice["size"], number> = { small: 240, phone: 360, tablet: 720, large: 1080 };
/** What this browser reports about its own device; asks for no permission and sends nothing. */
export function deviceHere(win: { screen?: { width: number; height: number }; innerWidth: number; innerHeight: number; matchMedia(q: string): { matches: boolean }; navigator: { maxTouchPoints?: number } }): SiteDevice {
  const side = Math.min(win.screen?.width || win.innerWidth, win.screen?.height || win.innerHeight), touch = (win.navigator.maxTouchPoints ?? 0) > 0, fine = win.matchMedia("(any-pointer: fine)").matches;
  return { size: side < 320 ? "small" : side < 540 ? "phone" : !fine || touch ? "tablet" : "large", touch, keys: fine || !touch, camera: touch, sound: true };
}
/** Will It Work? (EMULATOR UPDATE, blueprint 70.16): the same check the Emulator Panel makes before it gives a screen to a device
 *  (ts/src/emulators.ts canRun), for every service with screens of its own. */
export function deviceCheckHtml(d: SiteData, L: SiteLook): string {
  const t = L.t, v = L.dev ?? { size: "phone", touch: true, keys: false, camera: true, sound: true }, list = d.runs ?? [];
  const chip = (act: string, on: boolean, word: string): string => `<button type="button" class="ws-chipbtn" data-act="site:dev:${act}" aria-pressed="${on}">${esc(t(word))}</button>`;
  const sizes = (["small", "phone", "tablet", "large"] as const).map((s) => chip(s, v.size === s, `ws_wk_size_${s}`)).join("");
  const has = (["touch", "keys", "camera", "sound"] as const).map((h) => chip(h, v[h], `ws_wk_${h}`)).join("");
  const caps = { short_side: DEV_SIDE[v.size], touch: v.touch, keys: v.keys, camera: v.camera, speaker: v.sound, hardware: [] };
  const rows = menuOrder(d.products.filter((p) => list.some((e) => e.service === p.family)).map((p) => ({ id: p.family, label: p.name, p })), L.lang).map(({ p }) => {
    const all = list.filter((e) => e.service === p.family).map((e) => canRun({ emulators: list } as unknown as EmulatorRegister, e.id, caps)), ok = all.filter((r) => r.ok), full = ok.filter((r) => !r.missing.length);
    const needs = full.length ? [] : ok.length ? [...new Set(ok.flatMap((r) => r.missing.map((m) => m.need)))].map((n) => t(`ws_wk_need_${n}`)) : [t("ws_wk_need_screen")];
    const good = checkResult("device.fit", full.length ? "works" : ok.length ? "needs_more" : "too_small") === "passed";   // the one check engine says what the fit means
    const say = full.length ? [t("ws_wk_works"), ...(all.length > ok.length ? [t("ws_wk_some")] : [])] : needs;
    return `<li class="ws-panel ws-contact ws-wkrow" data-label="${esc(p.name)}"><h3>${link(pathOf(p) ?? p.page, esc(p.name))}</h3><p class="${good ? "ws-wkok" : "ws-wkno"}">${L.icon(good ? "ui-check" : "ui-info")}<span>${esc(say[0]!)}</span></p>${say.slice(1).map((x) => `<p>${esc(x)}</p>`).join("")}</li>`; }).join("");
  const out = v.touch || v.keys ? `<ul class="ws-dlcards ws-trlist ws-wklist" data-order="alpha" data-find="off" data-menu="web:check" role="status">${rows}</ul>` : `<p class="ws-soon" role="status">${L.icon("ui-info")}<span>${esc(t("ws_wk_pick"))}</span></p>`;
  return plainHero(L, [["/", t("ws_home")], ["/hardware", t("ws_hw_nav")], ["/hardware/check", t("ws_wk_nav")]], t("ws_wk_nav"), t("ws_wk_title"), t("ws_wk_lead"))
    + reveal(`<h2 class="ws-wkh">${esc(t("ws_wk_size"))}</h2><div class="ws-chips" role="group" aria-label="${esc(t("ws_wk_size"))}">${sizes}</div><h2 class="ws-wkh">${esc(t("ws_wk_has"))}</h2><div class="ws-chips" role="group" aria-label="${esc(t("ws_wk_has"))}">${has}</div>${out}<p class="ws-solopen">${esc(t("ws_wk_note"))}</p>${moreList(L, "web:check-more", [["/hardware", t("ws_hw_nav")], ["/hardware/works-with", t("ws_wo_nav")], ["/download", t("ws_dl_nav")]])}`);
}
/** Is it real? (CHECK UPDATE, blueprint 117; ts/src/verify.ts): one box for a link, an email address, a message or a LynkOmni code,
 *  checked on the visitor's own device, then Report a fake. The page never says a code is real before it can be looked up. */
const VF_ICON: Record<CheckResult, string> = { passed: "ui-check", not_passed: "ui-warning", please_check: "ui-info", waiting: "ui-info" };
const VF_WHAT = ["message", "link", "document", "product", "person"] as const;
export function verifyPageHtml(d: SiteData, L: SiteLook): string {
  const t = L.t, r = L.real ?? { text: "", asked: null, what: "", where: "", state: "", canSend: true }, found = r.asked ? verifyText(r.asked) : [], desk = contactOf(d, "/safety"), safety = nameById("safety") ?? "";
  const rows = found.map((f) => `<li class="ws-vfrow"><bdi dir="ltr">${esc(f.what)}</bdi><p class="${f.result === "passed" ? "ws-wkok" : "ws-wkno"}">${L.icon(VF_ICON[f.result])}<span>${esc(t(`ws_vf_r_${f.result}`))}</span></p><p>${esc(t(`ws_vf_${f.native}`))}</p></li>`).join("");
  const empty = r.asked === null ? "" : noticeHtml(t, r.asked ? { level: "info", text: t("ws_vf_nothing") } : { level: "error", field: "wsReal", text: t("ws_vf_empty"), how: t("ws_vf_what") });
  const box = `<article class="ws-panel ws-vt ws-real"><label class="field" for="wsReal"><span>${esc(t("ws_vf_what"))}</span><textarea id="wsReal" rows="4" dir="auto" data-in="site:real:text" placeholder="${esc(`${SITE_ORIGIN}/pricing`)}" autocomplete="off" spellcheck="false"${r.asked === "" ? ' aria-invalid="true"' : ""}>${esc(r.text)}</textarea></label>
    <p class="ws-ctas"><button type="button" class="ws-primary" data-act="site:real:check">${esc(t("ws_vf_go"))}</button></p><div role="status">${rows ? `<ul class="ws-vflist" data-order="fixed" data-why="safety">${rows}</ul>` : empty}</div></article>`;
  const chips = VF_WHAT.map((w) => `<button type="button" class="ws-chipbtn" data-act="site:real:what:${w}" aria-pressed="${r.what === w}">${esc(t(`ws_vf_w_${w}`))}</button>`).join("");
  const form = !r.canSend ? `<p class="ws-addr" translate="no">${esc(desk)}</p>` : r.state === "sent" ? noticeHtml(t, { level: "success", text: t("ws_vf_rep_done") })
    : `<h3 class="ws-wkh">${esc(t("ws_vf_rep_what"))}</h3><div class="ws-chips" role="group" aria-label="${esc(t("ws_vf_rep_what"))}">${chips}</div><label class="field" for="wsWhere"><span>${esc(t("ws_vf_rep_where"))}</span><input type="text" id="wsWhere" dir="auto" maxlength="500" data-in="site:real:where" value="${esc(r.where)}" placeholder="${esc(t("ws_vf_rep_eg"))}" autocomplete="off"${r.state === "bad" && !r.where.trim() ? ' aria-invalid="true"' : ""}></label>
      ${r.state === "bad" ? noticeHtml(t, { level: "error", field: "wsWhere", text: t("ws_vf_rep_empty"), how: t(r.what ? "ws_vf_rep_where" : "ws_vf_rep_what") }) : ""}<p class="ws-ctas"><button type="button" class="ws-primary" data-act="site:real:send">${esc(t("ws_vf_rep_send"))}</button></p>`;
  return plainHero(L, [["/", t("ws_home")], ["/verify", t("ws_vf_nav")]], t("ws_vf_nav"), t("ws_vf_title"), t("ws_vf_lead"))
    + reveal(box) + reveal(`<article class="ws-panel ws-vt ws-real"><h2>${esc(t("ws_vf_rep"))}</h2><p>${esc(t("ws_vf_rep_lead"))}</p>${form}<p class="ws-solopen">${esc(t("ws_vf_rep_answer"))}</p></article>`)
    + reveal(moreList(L, "web:verify", [["/check", d.products.find((p) => p.family === "lynkcheck")?.name ?? ""], ["/check/coverage", t("ws_cv_nav")], ["/voting/verify", t("ws_vt_ver_nav")], ["/hardware/check", t("ws_wk_nav")], ["/safety", safety]]));
}
/** Where checks work (117.16): each kind of check with whether it works in the visitor's country. LynkOmni's own checks work
 *  everywhere; a partner's check opens with its partner (providers.availability), and is never called unavailable. */
const CV_ROWS: [string, string | null][] = [["links", ""], ["codes", ""], ["door", ""], ["id", "payments"], ["phone", "phone_owner_match"], ["work", "hr_checks"], ["tenant", "tenant_screening"], ["supplier", "supplier_screening"], ["business", null], ["things", null]];
export function checkCoverageHtml(d: SiteData, L: SiteLook): string {
  const t = L.t, on = d.open[L.country] ?? [];
  const rows = menuOrder(CV_ROWS.map(([id, gate]) => ({ id, label: t(`ws_cv_${id}`), gate })), L.lang).map(({ label, gate }) => { const ok = gate === "" || (gate !== null && on.includes(gate));
    return `<li class="ws-panel ws-contact ws-wkrow" data-label="${esc(label)}"><h2>${esc(label)}</h2><p class="${ok ? "ws-wkok" : "ws-wkno"}">${L.icon(ok ? "ui-check" : "ui-info")}<span>${esc(t(ok ? (gate ? "ws_rm_now" : "ws_av_every") : "ws_coming"))}</span></p></li>`; }).join("");
  return plainHero(L, [["/", t("ws_home")], ["/check", d.products.find((p) => p.family === "lynkcheck")?.name ?? ""], ["/check/coverage", t("ws_cv_nav")]], t("ws_cv_nav"), t("ws_cv_nav"), t("ws_cv_lead"))
    + reveal(`<ul class="ws-dlcards ws-trlist ws-wklist" data-order="alpha" data-find="off" data-menu="web:coverage">${rows}</ul>`)
    + reveal(moreList(L, "web:coverage-more", [["/verify", t("ws_vf_nav")], ["/availability", t("ws_av_nav")]]));
}
/** What the map covers (MAP, blueprint 120.12): what works in every country today, what opens with LynkOmni's own map data, and what is
 *  known about the visitor's country. A fact nobody has checked for a country is said to be so; the map data is always credited. */
const MV_NOW: readonly string[] = ["coords", "places"];
const MV_LATER: readonly string[] = ["roads", "street", "offline", "traffic", "satellite", "drawn"];
export function mapCoverageHtml(d: SiteData, L: SiteLook): string {
  const t = L.t, m = d.map, c = L.country, lynkmap = d.products.find((p) => p.family === "lynkmap"), ready = lynkmap ? isOpen(d, lynkmap, c) : false;
  const row = (id: string, ok: boolean): string => `<li class="ws-panel ws-contact ws-wkrow" data-label="${esc(t(`ws_mv_${id}`))}"><h3>${esc(t(`ws_mv_${id}`))}</h3><p class="${ok ? "ws-wkok" : "ws-wkno"}">${L.icon(ok ? "ui-check" : "ui-info")}<span>${esc(t(ok ? "ws_av_every" : "ws_coming"))}</span></p></li>`;
  const list = menuOrder([...MV_NOW.map((id) => ({ id, label: t(`ws_mv_${id}`), ok: ready })), ...MV_LATER.map((id) => ({ id, label: t(`ws_mv_${id}`), ok: false }))], L.lang).map((x) => row(x.id, x.ok)).join("");
  const power = m?.power[c], ride = m?.shared[c], fact = (k: string, v: string): string => `<div><dt>${esc(t(k))}</dt><dd>${v}</dd></div>`;
  const facts = m && c !== "XX" ? `<article class="ws-panel ws-vt ws-mvfacts"><h2>${esc(L.countryName ?? c)}</h2><dl>${fact("ws_mv_side", esc(t(m.left.includes(c) ? "ws_mv_left" : "ws_mv_right")))}${fact("ws_mv_signs", esc(t(m.mph.includes(c) ? "ws_mv_mi" : "ws_mv_km")))}${power ? fact("ws_mv_power", `<bdi>${esc(`${power[0].join(", ")} · ${power[1]} V · ${power[2].join(" / ")} Hz`)}</bdi>`) : ""}${ride?.length ? fact("ws_mv_ride", `<bdi>${esc(ride.join(", "))}</bdi>`) : ""}</dl><p class="ws-soon">${L.icon("ui-info")}<span>${esc(t("ws_mv_unknown"))}</span></p></article>` : "";
  return plainHero(L, [["/", t("ws_home")], ["/map", lynkmap?.name ?? ""], ["/map/coverage", t("ws_mv_nav")]], t("ws_mv_nav"), t("ws_mv_nav"), t("ws_mv_lead"))
    + reveal(`${facts}<ul class="ws-dlcards ws-trlist ws-wklist" data-order="alpha" data-find="off" data-menu="web:map-coverage">${list}</ul>${m ? `<p class="ws-pfnote"><bdi>${esc(m.credit)}</bdi></p>` : ""}`)
    + reveal(moreList(L, "web:map-more", [["/availability", t("ws_av_nav")], ["/check/coverage", t("ws_cv_nav")]]));
}
/** Names of open standards and connections as they are printed on a box: names, never translated. */
const HW_STD: Record<string, string> = { esc_pos: "ESC/POS", zpl: "ZPL", epl: "EPL", pdf: "PDF", onvif: "ONVIF", rtsp: "RTSP", uvc: "UVC", hid_keyboard: "HID", ble_hid: "HID", ble_beacon: "BLE", ble_gatt: "BLE", nfc_forum: "NFC Forum", mqtt: "MQTT", obd_ii: "OBD-II", dlms_cosem: "DLMS/COSEM", modbus: "Modbus", m_bus: "M-Bus", wiegand: "Wiegand", osdp: "OSDP", matter: "Matter", rs485: "RS-485", epc_gen2: "EPC Gen2", iso_18000_6b: "ISO 18000-6B", en_15509: "EN 15509", contact_id: "Contact ID", sia: "SIA", snmp: "SNMP", sip: "SIP", fido2: "FIDO2", cctalk: "ccTalk", ssp: "SSP", ocpp: "OCPP" };
const HW_BY: Record<string, string> = { usb: "USB", bluetooth: "Bluetooth", nfc: "NFC", rs485: "RS-485", wiegand: "Wiegand" };
const HW_PARTNER: readonly string[] = ["payment_partner_path", "tax_authority_path", "satellite_partner_path"];
/** Works with LynkOmni (DRIVER UPDATE D6, blueprint 89.10 and 95.8): every kind of hardware the products use, with how it connects and
 *  the standards to look for. A model shows beside its kind only once it passed its test and LynkOmni's own check; until then none is named. */
export function worksWithHtml(d: SiteData, L: SiteLook): string {
  const t = L.t, rows = menuOrder((d.hardware ?? []).map((k) => ({ id: k.id, label: t(`ws_wo_k_${k.id}`), k })), L.lang).map(({ k, label }) => {
    const std = [...new Set(k.std.map((s) => HW_STD[s]).filter((s): s is string => Boolean(s)))], partner = k.std.some((s) => HW_PARTNER.includes(s));
    const models = (d.models ?? []).filter((m) => m.kind === k.id).map((m) => m.name).sort(); const by = k.by.map((c) => HW_BY[c] ?? t(`ws_wo_cn_${c}`)), used = menuOrder(k.used.map((f) => d.products.find((p) => p.family === f)).filter((p): p is SiteProduct => Boolean(p)).map((p) => ({ id: p.family, label: p.name, p })), L.lang);
    return `<li class="ws-panel ws-contact ws-worow" data-label="${esc(label)}"><h2>${esc(label)}</h2><dl><div><dt>${esc(t("ws_wo_standards"))}</dt><dd>${partner ? esc(t("ws_wo_partner")) : std.length ? `<bdi>${esc(std.join(", "))}</bdi>` : esc(t("ws_wo_driver"))}</dd></div><div><dt>${esc(t("ws_wo_connects"))}</dt><dd>${by.map((x) => `<bdi>${esc(x)}</bdi>`).join(", ")}</dd></div>${models.length ? `<div><dt>${esc(t("ws_wo_model"))}</dt><dd>${models.map((m) => `<bdi>${esc(m)}</bdi>`).join(", ")}</dd></div>` : ""}${used.length ? `<div><dt>${esc(t("ws_wo_used"))}</dt><dd>${used.map((u) => link(u.p.page, esc(u.label))).join(", ")}</dd></div>` : ""}</dl></li>`; }).join("");
  return plainHero(L, [["/", t("ws_home")], ["/hardware", t("ws_hw_nav")], ["/hardware/works-with", t("ws_wo_nav")]], t("ws_hw_nav"), t("ws_wo_title"), t("ws_wo_lead"))
    + reveal(`<p class="ws-soon">${L.icon("ui-info")}<span>${esc(t("ws_wo_models"))}</span></p><ul class="ws-wolist" data-order="alpha" data-find="off" data-menu="web:works-with">${rows}</ul><article class="ws-panel ws-vt ws-askmodel"><h2>${esc(t("ws_wo_ask"))}</h2><p>${esc(t("ws_wo_ask_text"))}</p><p class="ws-ctas"><button type="button" class="ws-ghost" data-act="fk:suggest:driver">${esc(t("ws_wo_ask_go"))}</button></p></article>${moreList(L, "web:works-more", [["/hardware/check", t("ws_wk_nav")], ["/tools/camera-planner", t("ws_tl_camera_nav")], ["/contact", t("ws_ct_nav")]])}`);
}
/** LynkVote's public pages (VOTE UPDATE, blueprint 68.14): how a vote is protected, a demo vote with the real security core, checking
 *  a result, the directory of public votes, the oversight board and the transparency report. They promise only what the register
 *  says (honest_words), and say plainly what does not exist yet: no public vote, no board member and no report is ever made up. */
/** Picture guides (DRIVER UPDATE D9): one guide for each way a device connects, the same last steps for all; and Order Hardware (D31):
 *  nothing needs buying, LynkOmni's own is supplied only on order, and it opens in a country once a supplier is there. */
const GUIDES: ["usb" | "bluetooth" | "network", string[]][] = [["usb", ["ws_gd_usb_1", "ws_gd_on"]], ["bluetooth", ["ws_gd_bt_1", "ws_gd_bt_2"]], ["network", ["ws_gd_net_1", "ws_gd_net_2"]]];
const stepList = (t: T, keys: string[]): string => `<ol class="ws-steps" data-order="fixed" data-why="steps">${keys.map((k) => `<li>${esc(t(k))}</li>`).join("")}</ol>`;
export function guidesHtml(d: SiteData, L: SiteLook): string {
  const t = L.t, cards = GUIDES.map(([id, steps]) => { const g = d.guides?.[id]; return `<article class="ws-panel ws-guide">${g ? `<div class="ws-guidepic" aria-hidden="true">${g[L.dark ? "dark" : "light"]}</div>` : ""}<h2>${esc(t(`ws_gd_${id}`))}</h2>${stepList(t, [...steps, "ws_gd_find", "ws_gd_test"])}</article>`; }).join("");
  return plainHero(L, [["/", t("ws_home")], ["/hardware", t("ws_hw_nav")], ["/hardware/guides", t("ws_gd_nav")]], t("ws_hw_nav"), t("ws_gd_title"), t("ws_gd_lead"))
    + reveal(`<div class="ws-guides">${cards}</div><p class="ws-soon" role="note">${L.icon("ui-info")}<span>${esc(t("ws_gd_stand"))}</span></p>`)
    + reveal(moreList(L, "web:guides", [["/hardware/works-with", t("ws_wo_nav")], ["/hardware/check", t("ws_wk_nav")], ["/download/driver", nameById("driver") ?? ""]]));
}
export function orderHtml(d: SiteData, L: SiteLook): string {
  const t = L.t;
  return plainHero(L, [["/", t("ws_home")], ["/hardware", t("ws_hw_nav")], ["/hardware/order", t("ws_or_nav")]], t("ws_or_nav"), t("ws_or_title"), t("ws_or_lead"))
    + reveal(`<article class="ws-panel ws-vt">${stepList(t, ["ws_or_1", "ws_or_2", "ws_or_3"])}<p class="ws-soon" role="note">${L.icon("ui-info")}<span>${esc(t("ws_coming"))}</span></p><p class="ws-addr" translate="no">${esc(contactOf(d, "/contact"))}</p></article>`)
    + reveal(moreList(L, "web:order", [["/hardware/check", t("ws_wk_nav")], ["/hardware/works-with", t("ws_wo_nav")], ["/hardware/guides", t("ws_gd_nav")]]));
}
const VOTE_PAGES: [string, string][] = [["/voting/security", "sec"], ["/voting/demo", "demo"], ["/voting/verify", "ver"], ["/voting/directory", "dir"], ["/voting/oversight", "ov"], ["/voting/transparency", "tr"]];
const votePages = (L: SiteLook, but = ""): [string, string][] => VOTE_PAGES.filter(([p]) => p !== but).map(([p, k]) => [p, L.t(`ws_vt_${k}_nav`)]);
export function votePageHtml(d: SiteData, L: SiteLook, path: string): string {
  const t = L.t, k = VOTE_PAGES.find(([p]) => p === path)?.[1], f = d.vote, nm = nameById("vote") ?? "";
  if (!k || !f) return "";
  const n = (x: number): string => num(x, L.locale), board = { min: n(f.board[0]!), max: n(f.board[1]!) };
  const hero = plainHero(L, [["/", t("ws_home")], ["/voting", nm], [path, t(`ws_vt_${k}_nav`)]], t(`ws_vt_${k}_nav`), t(`ws_vt_${k}_title`), t(`ws_vt_${k}_lead`), L.icon(iconOf(nm) ?? "ui-info"));
  const box = (title: string, inner: string): string => `<article class="ws-panel"><h2>${esc(t(title))}</h2>${inner}</article>`;
  const points = (pre: string, count: number, v: Record<string, string> = {}): string => `<div class="ws-dlcards ws-trlist ws-bzlist">${Array.from({ length: count }, (_, i) => `<p class="ws-panel">${esc(t(`${pre}${i + 1}`, v))}</p>`).join("")}</div>`;
  const none = (key: string): string => `<p class="ws-soon ws-after" role="status">${L.icon("ui-info")}<span>${esc(t(key))}</span></p>`;
  const more = reveal(moreList(L, `web:vote-${k}`, votePages(L, path)));
  if (k === "demo") return hero + reveal(demoVoteHtml(L)) + more;
  if (k === "ver") return hero + reveal(verifyVoteHtml(L, f.host)) + reveal(box("ws_vt_own", `<p>${esc(t("ws_vt_own_text"))}</p><p class="ws-ctas"><a class="ws-primary" href="${esc(SITE_ORIGIN)}/developers/vote-check/check-vote.mjs" download data-names="off">${esc(t("ws_vt_own_get"))}</a></p>`)) + more;
  if (k === "sec") return hero + reveal(points("ws_vt_s", 6, { min: n(f.trustees[0]!), max: n(f.trustees[1]!), n: n(f.small) })) + reveal(box("ws_vt_not", `<p>${esc(t("ws_vt_not_text"))}</p>`)) + more;
  if (k === "dir") return hero + reveal(`${none("ws_vt_dir_none")}<p class="ws-solopen">${esc(t("ws_vt_dir_how"))}</p><div class="ws-poboxes">${box("ws_vt_see", `<p>${esc(t("ws_vt_see_text"))}</p>`)}${box("ws_vt_notsee", `<p>${esc(t("ws_vt_notsee_text"))}</p>`)}</div>`) + more;
  if (k === "ov") return hero + reveal(`<div class="ws-poboxes">${box("ws_vt_who", `<ul class="ws-tkhelp" data-order="fixed" data-why="steps">${[1, 2, 3, 4, 5, 6].map((i) => `<li>${esc(t(`ws_vt_w${i}`))}</li>`).join("")}</ul>`)}${box("ws_vt_can", `<ul class="ws-tkhelp">${[1, 2, 3, 4].map((i) => `<li>${esc(t(`ws_vt_o${i}`, board))}</li>`).join("")}</ul>`)}</div>${none("ws_vt_ov_none")}`) + more;
  return hero + reveal(points("ws_vt_t", 4) + none("ws_vt_tr_none")) + more;
}
const voteBtn = (L: SiteLook, act: string, word: string, main = true): string => `<button type="button" class="${main ? "ws-primary" : "ws-ghost"}" data-act="site:vote:${act}"${L.vote?.busy ? " disabled" : ""}>${esc(L.t(word))}</button>`;
const voteBusy = (L: SiteLook): string => (L.vote?.busy ? `<p class="ws-soon" role="status">${L.icon("ui-info")}<span>${esc(L.t("ws_vt_busy"))}</span></p>` : "");
const voteCode = (c: string): string => `<code class="ws-vtcode" dir="ltr" translate="no">${esc((c.slice(0, 32).match(/.{4}/g) ?? []).join(" "))}</code>`;
function demoVoteHtml(L: SiteLook): string {
  const t = L.t, v = L.vote, opt = (i: number): string => t(`ws_vt_a${i + 1}`);
  if (!v) return "";
  const btns = (...b: string[]): string => `${voteBusy(L)}<p class="ws-ctas">${b.join("")}</p>`;
  const list = `<ul class="ws-vtlist" data-order="fixed" data-why="steps">${v.codes.map((c, i) => `<li>${voteCode(c)}<span>${esc(t(i === v.codes.length - 1 ? "ws_vt_yours" : "ws_vt_sample"))}</span></li>`).join("")}</ul>`;
  const panel = (title: string, inner: string): string => `<article class="ws-panel ws-vt" aria-live="polite"><h2>${esc(title)}</h2>${inner}</article>`;
  if (v.stage === "choose") return panel(t("ws_vt_q"), `<div class="ws-chips" role="group" aria-label="${esc(t("ws_vt_q"))}">${[0, 1, 2].map((i) => `<button type="button" class="ws-chipbtn" data-act="site:vote:pick:${i}" aria-pressed="${v.choice === i}"${v.busy ? " disabled" : ""}>${esc(opt(i))}</button>`).join("")}</div>${v.ask ? `<p class="ws-soon" role="status">${L.icon("ui-info")}<span>${esc(t("ws_vt_pick"))}</span></p>` : ""}${btns(voteBtn(L, "lock", "ws_vt_lock"))}`);
  if (v.stage === "locked") return panel(t("ws_vt_locked"), `<p>${esc(t("ws_vt_code"))}</p><p>${voteCode(v.code)}</p>${btns(voteBtn(L, "cast", "ws_vt_cast"), voteBtn(L, "device", "ws_vt_device", false))}`);
  if (v.stage === "checked") return panel(t("ws_vt_device"), `<p>${esc(t(v.deviceOk ? "ws_vt_dev_ok" : "ws_vt_dev_bad", { choice: opt(v.choice ?? 0) }))}</p><p>${esc(t("ws_vt_dev_again"))}</p>${btns(voteBtn(L, "relock", "ws_vt_again_lock"))}`);
  if (v.stage === "cast") return panel(t("ws_vt_listed"), `<p>${esc(t("ws_vt_listed_text"))}</p>${list}${btns(voteBtn(L, "count", "ws_vt_count"))}`);
  const top = Math.max(1, ...v.totals);
  return panel(t("ws_vt_result"), `<ul class="ws-vtres" data-order="fixed" data-why="numbered">${v.totals.map((x, i) => `<li><span>${esc(opt(i))}</span><span class="ws-vtbar" aria-hidden="true"><i style="inline-size:${Math.round((x / top) * 100)}%"></i></span><b>${esc(num(x, L.locale))}</b></li>`).join("")}</ul><p>${esc(t("ws_vt_opened"))}</p><p class="ws-ctas">${link("/voting/verify", esc(t("ws_vt_ver_nav")), "ws-primary")}${voteBtn(L, "again", "ws_vt_again", false)}</p>`);
}
function verifyVoteHtml(L: SiteLook, host: string): string {
  const t = L.t, v = L.vote;
  if (!v) return "";
  const done = v.checks.length > 0, good = v.checks.every(Boolean);
  const rows = [1, 2, 3, 4, 5].map((i) => { const ok = v.checks[i - 1]; return `<li><span>${esc(t(`ws_vt_c${i}`))}</span>${done ? `<b class="${ok ? "ws-wkok" : "ws-wkno"}">${L.icon(ok ? "ui-check" : "ui-warning")}<span>${esc(t(ok ? "ws_vt_pass" : "ws_vt_fail"))}</span></b>` : ""}</li>`; }).join("");
  return `<article class="ws-panel ws-vt" aria-live="polite"><h2>${esc(t("ws_vt_checks"))}</h2><ol class="ws-vtchecks" data-order="fixed" data-why="steps">${rows}</ol>${done && !v.busy ? `<p class="ws-soon" role="status">${L.icon(good ? "ui-check" : "ui-warning")}<span>${esc(t(v.changed ? "ws_vt_found" : good ? "ws_vt_good" : "ws_vt_bad"))}</span></p>` : ""}${voteBusy(L)}<p class="ws-ctas">${voteBtn(L, "check", "ws_vt_run")}${done ? voteBtn(L, "change", "ws_vt_change", false) : ""}</p></article><p class="ws-solopen">${esc(t("ws_vt_real", { host }))}</p>`;
}
/** The address pages of the website (ADDRESS SYSTEM 110.9): each product's own Pricing page and one page for each feature of its plans,
 *  Compare Products and Availability. Everything comes from billing (prices, features), the names register and the provider gates. */
export const pricingProduct = (d: SiteData, path: string): SiteProduct | undefined => (path.endsWith("/pricing") && path !== "/pricing" ? productAt(d, path.slice(0, -"/pricing".length)) : undefined);
export const featureSlug = (key: string): string => key.replace(/_/g, "-");
export function featureAt(d: SiteData, path: string): { p: SiteProduct; key: string } | undefined {
  const [page = "", slug = "", over] = path.split("/features/"), p = over === undefined && slug ? productAt(d, page) : undefined;
  const key = p?.features ? featureKeys(p.features).find((k) => featureSlug(k) === slug) : undefined;
  return p && key ? { p, key } : undefined;
}
const productTrail = (L: SiteLook, p: SiteProduct): [string, string][] => [["/", L.t("ws_home")], [p.page, p.name]];
export function productPricingHtml(d: SiteData, L: SiteLook, p: SiteProduct): string {
  const t = L.t, open = isOpen(d, p, L.country), path = `${p.page}/pricing`;
  return plainHero(L, [...productTrail(L, p), [path, t("ws_pricing")]], plainOf(nameOf(p), t), t("ws_pp_title", { name: p.name }), t("ws_pp_lead", { name: p.name }), L.icon(iconOf(nameOf(p)) ?? "ui-info"), true)
    + withSticky(reveal(`<div class="ws-sechead"><h2>${esc(t("ws_plans"))}</h2>${periodHtml(L)}</div>${open ? "" : `<p class="ws-ctas ws-ppsoon">${notifyOrStart(L, open, p.family)}</p>`}${plansHtml(L, p, d.recommended, (k) => `${p.page}/features/${featureSlug(k)}`)}`)
      + reveal(moreList(L, `web:pp-${p.family}`, [[p.page, p.name], ["/pricing", t("ws_compare")], ["/pricing/compare", t("ws_pc_nav")]])), notifyOrStart(L, open, p.family));
}
export function featurePageHtml(d: SiteData, L: SiteLook, p: SiteProduct, key: string): string {
  const t = L.t, list = p.features ?? [], name = featureLabel(key, t), from = firstTier(list, key), tier = p.tiers[from];
  const also = d.products.filter((x) => x.family !== p.family && x.features && firstTier(x.features, key) >= 0);
  return plainHero(L, [...productTrail(L, p), [`${p.page}/pricing`, t("ws_pricing")], [`${p.page}/features/${featureSlug(key)}`, name]], p.name, name, t("ws_ft_lead", { name: p.name, plain: plainOf(nameOf(p), t) }), L.icon(iconOf(nameOf(p)) ?? "ui-info"))
    + reveal(`<div class="ws-ftbox">${featureRowHtml(list, p.tiers, key, t, L.locale, L.icon)}<p class="ws-solopen">${esc(from <= 0 ? t("ws_ft_every") : t("ws_ft_from", { tier: t(`ws_tier_${tier}`) }))}</p><p>${link(`${p.page}/pricing`, esc(t("ws_pp_title", { name: p.name })), "ws-textlink")}</p></div>`)
    + (also.length ? reveal(`<div class="ws-sechead"><h2>${esc(t("ws_ft_also"))}</h2></div>${moreList(L, `web:ft-${key}`, also.map((x) => [`${x.page}/features/${featureSlug(key)}`, x.name]))}`) : "");
}
/** Compare Products: up to three products side by side at every plan: prices, whether each works in the visitor's country, and every
 *  feature that at least two of them have, at the plan chosen. */
export function compareProductsHtml(d: SiteData, L: SiteLook): string {
  const t = L.t, cols = ["free", "plus", "pro", "max"], lvl = Math.min(Math.max(L.calcTier, 0), 3), pick = (L.compare ?? []).map((f) => d.products.find((p) => p.family === f)).filter((p): p is SiteProduct => Boolean(p));
  const chips = `<div class="ws-chips" data-order="alpha" data-find="off" data-menu="web:compare">${menuOrder(d.products.map((p) => ({ id: p.family, label: p.name })), L.lang).map((x) => `<button type="button" class="ws-chipbtn" data-label="${esc(x.label)}" data-act="site:cmp:${x.id}" aria-pressed="${pick.some((p) => p.family === x.id)}"${pick.length >= 3 && !pick.some((p) => p.family === x.id) ? ` disabled data-why="${esc(t("ws_pc_three"))}"` : ""}>${esc(x.label)}</button>`).join("")}</div>`;
  const levels = `<div class="ws-chips" role="group" aria-label="${esc(t("ws_plans"))}">${cols.map((c, i) => `<button type="button" class="ws-chipbtn" data-act="site:calc:${i}" aria-pressed="${lvl === i}">${esc(t(`ws_tier_${c}`))}</button>`).join("")}</div>`;
  const full = pick.filter((p) => p.features), all = full.map((p) => resolveTiers(p.features ?? [])[lvl] ?? new Map()), keys = [...new Set(full.flatMap((p) => featureKeys(p.features ?? [])))].filter((k) => full.filter((p) => featureKeys(p.features ?? []).includes(k)).length > 1);
  const cell = (p: SiteProduct, inner: string): string => `<td data-tier="${esc(p.name)}">${inner}</td>`;
  const row = (head: string, f: (p: SiteProduct, i: number) => string, of = pick): string => `<tr><th scope="row">${esc(head)}</th>${of.map((p, i) => cell(p, f(p, i))).join("")}</tr>`;
  const table = !pick.length ? `<p class="ws-soon" role="status">${L.icon("ui-info")}<span>${esc(t("ws_pc_pick"))}</span></p>` : `<table class="pl-table ws-pctable" data-cols="${pick.length > 2 ? 3 : 2}"><thead><tr><th scope="col">${esc(t("ws_product"))}</th>${pick.map((p) => `<th scope="col">${link(`${p.page}/pricing`, esc(p.name))}</th>`).join("")}</tr></thead><tbody>${cols.map((c, i) => row(t(`ws_tier_${c}`), (p) => esc(p.tiers.length === 4 ? priceText(L, p.cents[i] ?? 0) : "")) ).join("")}${row(t("ws_av_nav"), (p) => esc(t(isOpen(d, p, L.country) ? "ws_rm_now" : "ws_coming")))}</tbody></table>
    ${keys.length ? `<h2 class="ws-wkh ws-pcsame">${esc(t("ws_pc_same"))}</h2>${levels}<table class="pl-table ws-pctable" data-cols="${full.length > 2 ? 3 : 2}"><thead><tr><th scope="col">${esc(t("pl_feature"))}</th>${full.map((p) => `<th scope="col">${esc(p.name)}</th>`).join("")}</tr></thead><tbody>${keys.map((k) => row(featureLabel(k, t), (_, i) => valueHtml(k, all[i]!.has(k) ? all[i]!.get(k) : undefined, t, L.locale, L.icon), full)).join("")}</tbody></table>` : ""}`;
  return plainHero(L, [["/", t("ws_home")], ["/pricing", t("ws_pricing")], ["/pricing/compare", t("ws_pc_nav")]], t("ws_pc_nav"), t("ws_pc_title"), t("ws_pc_lead"))
    + reveal(`<div class="ws-sechead"><h2>${esc(t("ws_products"))}</h2>${periodHtml(L)}</div>${chips}${table}`)
    + reveal(moreList(L, "web:compare-more", [["/pricing", t("ws_pricing")], ["/solutions", t("ws_solutions")]]));
}
/** Availability: every product with its state in the visitor's country, from the provider gates (never "not available"). */
export function availabilityHtml(d: SiteData, L: SiteLook): string {
  const t = L.t, on = d.products.filter((p) => isOpen(d, p, L.country)).length;
  const rows = menuOrder(d.products.map((p) => ({ id: p.family, label: p.name, p })), L.lang).map(({ p }) => { const ok = isOpen(d, p, L.country);
    return `<li class="ws-panel ws-contact ws-wkrow" data-label="${esc(p.name)}"><h3>${link(p.page, esc(p.name))}</h3><p class="${ok ? "ws-wkok" : "ws-wkno"}">${L.icon(ok ? "ui-check" : "ui-info")}<span>${esc(t(ok ? (p.gate ? "ws_rm_now" : "ws_av_every") : "ws_coming"))}</span></p></li>`; }).join("");
  return plainHero(L, [["/", t("ws_home")], ["/availability", t("ws_av_nav")]], t("ws_av_nav"), t("ws_av_title"), t("ws_rm_lead"))
    + reveal(`<h2 class="ws-wkh">${esc(L.country === "XX" ? t("ws_av_here_all", { n: num(d.products.filter((p) => !p.gate && !p.soon).length, L.locale), total: num(d.products.length, L.locale) }) : t("ws_av_here", { n: num(on, L.locale), total: num(d.products.length, L.locale), country: L.countryName ?? L.country }))}</h2><ul class="ws-dlcards ws-trlist ws-wklist" data-order="alpha" data-find="off" data-menu="web:availability">${rows}</ul><p class="ws-solopen">${esc(t("ws_av_note"))}</p>${moreList(L, "web:availability-more", [["/roadmap", t("ws_rm_nav")], ["/pricing", t("ws_pricing")]])}`);
}
/** Everything the search box can find, in the reader's language: products by name and plain word, their features, the pages of the
 *  register, the business words, the questions and answers, and what the page hands in (posts). */
export function siteFindItems(d: SiteData, L: SiteLook, extra: readonly FindItem[] = []): FindItem[] {
  const t = L.t, words = (k: string): string => { const v = t(k); return v === k ? "" : v; };
  const own = new Set(d.products.map((p) => pathOf(p) ?? p.page)), out: FindItem[] = d.products.map((p) => ({ path: pathOf(p) ?? p.page, title: `${p.name}: ${plainOf(nameOf(p), t)}`, about: aboutOf(nameOf(p), t), weight: 8 }));
  for (const [q, a] of FAQ) out.push({ path: `/faq#${q}`, title: t(`ws_faq_q_${q}`), about: t(a), weight: 3 });
  for (const k of PRICE_QUESTIONS) out.push({ path: `/pricing#${k}`, title: t(`ws_pq_${k}`), about: t(`ws_pq_${k}_a`, { n: num(L.yearlyMonths ?? 10, L.locale) }), weight: 3 });
  for (const g of d.pages) { const path = new URL(g.url).pathname; if ((d.planned ?? []).includes(path) || own.has(path) || path.includes("{") || path.endsWith("/pricing")) continue; out.push({ path, title: titleOf(d, path, t), about: words(g.description_key), weight: path.split("/").length === 2 ? 2 : 0 }); }
  for (const x of d.glossary ?? []) out.push({ path: `/glossary/${featureSlug(x.id)}`, title: t(`ws_gl_${x.id}`), about: t(`ws_gl_${x.id}_is`), weight: 1 });
  return [...out, ...extra];
}
/** What was found, alone, so typing never redraws the box. */
export function foundHtml(L: SiteLook, q: string, f: Found): string {
  const t = L.t; if (!q.trim()) return "";
  const near = f.near ? `<p class="ws-solopen">${esc(t("fd_email_suggest", { email: f.near }))}</p>` : "";
  if (!f.items.length) return `<div class="bl-answer" role="status"><p>${esc(t("no_results"))}</p></div>`;
  return `<p class="ws-solopen" role="status">${esc(t("ppl_results"))}: ${esc(num(f.items.length, L.locale))}</p>${near}<ul class="ws-found" data-order="fixed" data-why="most_used" data-find="off">${f.items.map((x) => `<li class="ws-panel ws-contact"><h2>${link(x.path, esc(x.title))}</h2>${x.about ? `<p>${esc(x.about)}</p>` : ""}<p class="ws-addr" translate="no" dir="ltr">${esc(`lynkomni.com${x.path === "/" ? "" : x.path.split("#")[0]!}`)}</p></li>`).join("")}</ul>`;
}
/** The search page (navigation register header.website search): one box, answers while typing, and LynkAssist or a person when nothing fits. */
function searchHtml(d: SiteData, L: SiteLook): string {
  const t = L.t, f = L.find ?? { q: "", html: "" };
  return plainHero(L, [["/", t("ws_home")], ["/search", t("action_search")]], t("action_search"), t("action_search"), t("ws_sf_lead"))
    + reveal(`<section class="ws-panel ws-ask"><div class="bl-askrow"><label class="field" for="wsFind"><span>${esc(t("action_search"))}</span><input type="search" id="wsFind" data-in="site:find" data-recents="off" value="${esc(f.q)}" placeholder="${esc(t("ws_gl_invoice"))}" autocomplete="off" enterkeyhint="search"></label></div></section><div id="wsFound">${f.html}</div>${askHtml(d, L)}${moreList(L, "web:search-more", [["/faq", nameById("faq") ?? ""], ["/contact", t("ws_ct_nav")], ["/names", t("nm_az_title")]])}`);
}
/** The questions people ask about prices, each answered from an agreed rule (billing: US dollars, a year at its months' price; LynkSaver's Plans page). */
export const PRICE_QUESTIONS = ["currency", "year", "change", "more"] as const;
const priceQuestions = (L: SiteLook): string => reveal(`<div class="ws-sechead"><h2>${esc(L.t("ws_pq_title"))}</h2></div><ul class="ws-faqs" data-order="fixed" data-why="most_used">${PRICE_QUESTIONS.map((k) => `<li><details class="ws-panel ws-faq" id="${k}"><summary><h3>${esc(L.t(`ws_pq_${k}`))}</h3></summary><p>${esc(L.t(`ws_pq_${k}_a`, { n: num(L.yearlyMonths ?? 10, L.locale) }))}</p></details></li>`).join("")}</ul>`);
/** Tell us what you need: the words go into the person's own email and nowhere else; nothing is sent or kept by the page. */
export const WRITE_FIELDS = ["name", "org", "people", "places", "need"] as const;
const writeLabel = (t: T, k: (typeof WRITE_FIELDS)[number]): string => t(k === "name" ? "ppl_sv_q_name" : k === "org" ? "side_organisation" : `ws_en_${k}`);
export function writeAddress(to: string, t: T, v: Record<string, string>, country = ""): string {
  const lines = [...WRITE_FIELDS.filter((k) => v[k]?.trim()).map((k) => `${writeLabel(t, k)}: ${v[k]!.trim()}`), ...(country ? [`${t("ws_lt_country")}: ${country}`] : [])];
  return `mailto:${to}?subject=${encodeURIComponent(`LynkOmni: ${v["org"]?.trim() || t("ws_ct_ent")}`)}&body=${encodeURIComponent(lines.join("\r\n"))}`;
}
function writeHtml(L: SiteLook, to: string): string {
  const t = L.t, v = L.write ?? {}, eg: Record<string, string> = { name: t("ws_tp_eg_person"), org: t("ws_tp_eg_shop"), people: "250", places: "10", need: t("ws_ask_hint") };
  const box = (k: "name" | "org" | "people" | "places"): string => `<label class="field" for="wsWrite_${k}"><span>${esc(writeLabel(t, k))}</span><input type="text" id="wsWrite_${k}"${k === "people" || k === "places" ? ' inputmode="numeric"' : ""} data-in="site:write:${k}" value="${esc(v[k] ?? "")}" placeholder="${esc(eg[k]!)}" autocomplete="${k === "name" ? "name" : k === "org" ? "organization" : "off"}" dir="auto"></label>`;
  const need = `<label class="field" for="wsWrite_need"><span>${esc(t("ws_en_need"))}</span><textarea id="wsWrite_need" rows="3" data-in="site:write:need" placeholder="${esc(eg["need"]!)}" dir="auto">${esc(v["need"] ?? "")}</textarea></label>`;
  return `<section class="ws-panel ws-vt ws-tool ws-write"><h2>${esc(t("ws_en_form"))}</h2><div class="ws-tlfields">${(["name", "org", "people", "places"] as const).map(box).join("")}${need}</div><p class="ws-ctas"><a class="ws-primary" id="wsWriteGo" href="${esc(writeAddress(to, t, v, L.country === "XX" ? "" : L.countryName ?? ""))}">${esc(t("ws_en_mail"))}</a></p><p class="ws-pfnote">${esc(t("ws_en_kept"))}</p></section>`;
}
/** The free tools (110.9, LynkReach): the QR code maker, the margin calculator and the loan calculator. Each works on the visitor's
 *  own device from what they typed when they pressed the button; nothing is kept or sent. */
export function toolsHtml(d: SiteData, L: SiteLook): string {
  const t = L.t, cards = menuOrder((d.tools ?? []).map((x) => ({ id: x.id, label: t(`ws_tl_${x.id}_nav`), x })), L.lang).map(({ x, label }) => `<li class="ws-card ws-solcard" data-label="${esc(label)}">${link(x.path, `<strong class="ws-soltitle">${esc(label)}</strong><span class="ws-soltext">${esc(t(`ws_tl_${x.id}_lead`))}</span>`)}</li>`).join("");
  return plainHero(L, [["/", t("ws_home")], ["/tools", t("ws_tl_nav")]], t("ws_tl_nav"), t("ws_tl_title"), t("ws_tl_lead"))
    + reveal(`<ul class="ws-cards ws-solcards" data-order="alpha" data-find="off" data-menu="web:tools">${cards}</ul>`);
}
/** The shop policy maker: six boxes, then the policy on paper with print and files. */
function policyHtml(L: SiteLook): string {
  const t = L.t, P = L.policy ?? { v: {}, tried: false, doc: null }, bad = P.tried ? policyMissing(P.v) : [], eg: Record<PolicyField, string> = { shop: t("ws_tp_eg_shop"), days: "14", payer: "", money: "7", delivery: "3", reach: "hello@example.com" };
  const label = (k: PolicyField): string => t(`ws_po_${k}`);
  const box = (k: PolicyField): string => k === "payer" ? `<label class="field" for="wsPol_payer"><span>${esc(label(k))}</span><select id="wsPol_payer" data-policy="payer">${["shop", "customer"].map((x) => `<option value="${x}"${(P.v.payer ?? "shop") === x ? " selected" : ""}>${esc(t(`ws_po_payer_${x}`))}</option>`).join("")}</select></label>`
    : `<label class="field" for="wsPol_${k}"><span>${esc(label(k))}</span><input type="text" id="wsPol_${k}" data-in="site:policy:${k}"${k === "shop" || k === "reach" ? ' dir="auto"' : ' inputmode="numeric" dir="ltr"'} value="${esc(P.v[k] ?? "")}" placeholder="${esc(eg[k])}" autocomplete="off"${bad.includes(k) ? ' aria-invalid="true"' : ""}></label>`;
  const say = bad.map((k) => noticeHtml(t, { level: "error", field: `wsPol_${k}`, text: `${label(k)}: ${t("ws_tl_bad")}`, how: k === "shop" || k === "reach" ? t("fd_must_type") : t("ws_tl_range", { min: num(k === "days" ? 0 : 1, L.locale), max: num(365, L.locale) }) })).join("");
  const paper = !P.doc ? "" : `<div class="ws-paper ws-policy" role="status"><h2>${esc(P.doc.title)}</h2>${P.doc.about.map((x) => `<p dir="auto">${esc(x)}</p>`).join("")}${P.doc.sections.map((s) => `<h3>${esc(s.heading)}</h3>${(s.lines ?? []).map((x) => `<p dir="auto">${esc(x)}</p>`).join("")}`).join("")}</div>${outputsHtml(t, esc, "site:policyout", "ws-ghost")}<p class="ws-pfnote">${esc(t("ws_po_law"))}</p>`;
  return `<div class="ws-tlfields">${POLICY_FIELDS.map(box).join("")}</div>${say}<p class="ws-ctas"><button type="button" class="ws-primary" data-act="site:policy">${esc(t("ws_po_make"))}</button></p>${paper}`;
}
function toolPageHtml(d: SiteData, L: SiteLook, x: { id: ToolId; path: string; family: string }): string {
  const t = L.t, st: NonNullable<SiteLook["tool"]> = L.tool ?? { v: {}, asked: null }, a = st.asked, p = d.products.find((y) => y.family === x.family);
  if (x.id === "photo" || x.id === "logo" || x.id === "policy") return plainHero(L, [["/", t("ws_home")], ["/tools", t("ws_tl_nav")], [x.path, t(`ws_tl_${x.id}_nav`)]], t("ws_tl_nav"), t(`ws_tl_${x.id}_nav`), t(`ws_tl_${x.id}_lead`))
    + reveal(`<article class="ws-panel ws-vt ws-tool">${x.id === "photo" ? L.photo?.() ?? "" : x.id === "logo" ? L.logoTool?.() ?? "" : policyHtml(L)}<p class="ws-pfnote">${esc(t("ws_tl_private"))}</p></article>`) + reveal(moreList(L, `web:tool-${x.id}`, [...(d.tools ?? []).filter((y) => y.id !== x.id).map((y): [string, string] => [y.path, t(`ws_tl_${y.id}_nav`)]), ...(p ? [[p.page, p.name] as [string, string]] : [])]));
  const bad = new Map<string, string>(), money = (h: number): string => { try { return siteFmt(L.locale, { minimumFractionDigits: h % 100 ? 2 : 0, maximumFractionDigits: 2 }).format(h / 100); } catch { return String(h / 100); } };
  const share = (bp: number): string => { try { return siteFmt(L.locale, { style: "percent", maximumFractionDigits: 2 }).format(bp / 10000); } catch { return `${bp / 100}%`; } };
  const field = (id: string, hint: string, number = true): string => `<label class="field" for="wsTool_${id}"><span>${esc(t(`ws_tl_${id}`))}</span><input type="text" id="wsTool_${id}"${number ? ' inputmode="decimal"' : ""} dir="${number ? "ltr" : "auto"}" data-in="site:tool:${id}" value="${esc(st.v[id] ?? "")}" placeholder="${esc(hint)}" autocomplete="off"${bad.has(id) ? ' aria-invalid="true"' : ""}></label>`;
  const read = (id: string, max: number, min = 0): number | null => { const v = readHundredths(a?.[id] ?? ""); if (v === null || v < min || v > max) { bad.set(id, t("ws_tl_bad_how", { example: num(100, L.locale) })); return null; } return v; };
  const lines = (rows: [string, string][]): string => `<dl class="pl-one ws-tlout${x.id === "camera" ? " ws-tlcam" : ""}" role="status">${rows.map(([k, v]) => `<div><dt>${esc(t(k))}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>`;
  let out = "", fields: [string, string][] = [];
  if (x.id === "qr") {
    const text = (a?.["text"] ?? "").trim();
    if (a && !text) bad.set("text", t("ws_tl_text_empty")); else if (a && new TextEncoder().encode(text).length > QR_MAX_BYTES) bad.set("text", t("ws_tl_text_long"));
    else if (a) { const svg = qrSvg(text, t("ws_tl_alt"), esc), file = svg.replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" ').replace('class="qr-bg"', 'fill="white"').replace("currentColor", "black"); out = `<div class="ws-tlqr" role="status">${svg}<a class="ws-ghost" download="qr-code.svg" href="data:image/svg+xml,${encodeURIComponent(file)}">${esc(t("ws_tl_save"))}</a></div>`; }
    fields = [["text", SITE_ORIGIN]];
  } else if (x.id === "barcode") {
    const b = a ? barMake(a["digits"] ?? "") : null;
    if (a && (!b || b === "check")) bad.set("digits", t("ws_tl_digits_how", { max: num(BAR_MAX, L.locale) }));
    else if (b && b !== "check") { const svg = barSvg(b, `${t("ws_tl_barcode_nav")}: ${b.text}`, esc); out = `<div class="ws-tlqr ws-tlbar" role="status">${svg}<a class="ws-ghost" download="barcode-${esc(b.text.replace(/[^A-Za-z0-9]+/g, "-"))}.svg" href="data:image/svg+xml,${encodeURIComponent(svg)}">${esc(t("ws_tl_photo_save"))}</a>${b.kind === "product" ? `<p>${esc(t("ws_tl_gs1"))}</p>` : ""}</div>`; }
    fields = [["digits", "400638133393"]];
  } else if (x.id === "margin") {
    if (a) { const c = read("cost", 1e13), s = read("price", 1e13, 1), m = c !== null && s !== null ? margin(c, s) : null; if (m) out = lines([["ws_tl_profit", money(m.profit)], ["ws_tl_margin", share(m.margin_bp)], ...(m.markup_bp === null ? [] : [["ws_tl_markup", share(m.markup_bp)] as [string, string]])]); }
    fields = [["cost", "0"], ["price", "0"]];
  } else if (x.id === "camera") {
    const keys = Object.keys(CAM_LIMITS) as CamField[], v = {} as Record<CamField, number>;
    if (a) {
      for (const k of keys) { const [min, max] = CAM_LIMITS[k], s = plainDigits(a[k] ?? "").trim(), n = s === "" && min === 0 ? 0 : /^\d{1,3}$/.test(s) ? Number(s) : -1; v[k] = n; if (n < min || n > max) bad.set(k, t("ws_tl_range", { min: num(min, L.locale), max: num(max, L.locale) })); }
      const c = bad.size ? null : cameraPlan(v);
      if (!bad.size && !c) bad.set("doors", t("ws_tl_none"));
      if (c) {
        const unit = (n: number, u: string, dec = 0): string => { try { return siteFmt(L.locale, { style: "unit", unit: u, unitDisplay: "short", maximumFractionDigits: dec }).format(n); } catch { return String(n); } };
        const disk = (gb: number): string => (gb >= 1000 ? unit(Math.ceil(gb / 100) / 10, "terabyte", 1) : unit(gb, "gigabyte"));
        const tiers = resolveTiers(p?.features ?? []).map((m, i) => ({ cents: p?.cents[i] ?? 0, cameras: Number(m.get("cameras") ?? 0), extra: (m.get("extra_camera_cents") ?? null) as number | null })), best = cameraTier(c.cameras, tiers);
        out = lines([["ws_tl_cameras", num(c.cameras, L.locale)], ["ws_tl_disk_hd", disk(c.hdGb)], ["ws_tl_disk_4k", disk(c.uhdGb)], ["ws_tl_up", unit(c.upMbps, "megabit-per-second")], ...(best && p ? [["ws_tl_fits", `${p.name} ${t(`ws_tier_${p.tiers[best.tier]}`)}${best.cents ? `: ${t("ws_month", { price: usd(best.cents, L.locale) })}` : ""}`] as [string, string]] : [])])
          + `<h2 class="ws-wkh">${esc(t("ws_tl_look"))}</h2><ul class="ws-tkhelp">${[1, 2, 3].map((i) => `<li>${esc(t(`ws_tl_look_${i}`))}</li>`).join("")}</ul>`;
      }
    }
    fields = keys.map((k): [string, string] => [k, String(k === "hours" ? 24 : k === "days" ? 30 : 0)]);
  } else if (x.id === "chat" || x.id === "buy") {
    const shop = d.track ? new URL(d.track.base).origin : "", words = (a?.["words"] ?? "").trim() || t(x.id === "chat" ? "ws_tl_chat_say" : "ws_tl_buy_say"), h = x.id === "chat" && a ? check(a["handle"] ?? "") : null, offer = x.id === "buy" && a ? offerAddress(shop, a["offer"] ?? "", luhnOk) : null;
    if (h && !h.ok) bad.set("handle", t("ws_tl_handle_how", { min: num(USERNAME_RULE.min, L.locale), max: num(USERNAME_RULE.max, L.locale) }));
    if (x.id === "buy" && a && !offer) bad.set("offer", t("ws_tl_offer_how"));
    if ([...words].length > BUTTON_WORDS_MAX) bad.set("words", t("ws_tl_words_how", { max: num(BUTTON_WORDS_MAX, L.locale) }));
    if (a && !bad.size) {
      const href = h ? `${shop}/${h.username}/chat` : offer!, part = (id: string, head: string, text: string, how = ""): string => `<h2 class="ws-wkh">${esc(t(head))}</h2>${how ? `<p>${esc(t(how))}</p>` : ""}${copyFieldHtml(t, { name: t(head), value: text, long: true, id: `wsCopy_${id}`, cls: "ws-code" })}`;
      out = `<div role="status"><h2 class="ws-wkh">${esc(t("ws_tl_preview"))}</h2><p><span class="ws-ownbtn">${esc(words)}</span></p></div>${part("code", "ws_tl_code", buttonCode(href, words), "ws_tl_code_how")}<p>${esc(t("ws_tl_code_safe"))}</p>${part("address", "ws_tl_share", href)}`;
    }
    fields = [...(x.id === "buy" ? [["offer", `${shop}/amani/products/${format("LST", "123456789015")}`] as [string, string]] : []), ["words", t(x.id === "chat" ? "ws_tl_chat_say" : "ws_tl_buy_say")]];
  } else {
    if (a) { const s = read("amount", 1e13, 1), r = read("rate", LOAN_MAX_RATE_BP), n = plainDigits(a["months"] ?? "").trim(), mo = /^\d{1,3}$/.test(n) ? Number(n) : 0; if (mo < 1 || mo > LOAN_MAX_MONTHS) bad.set("months", t("ws_tl_months_how", { max: num(LOAN_MAX_MONTHS, L.locale) }));
      const k = s !== null && r !== null && !bad.has("months") ? loan(s, r, mo) : null; if (k) out = lines([["ws_tl_pay", money(k.payment)], ...(k.last !== k.payment ? [["ws_tl_last", money(k.last)] as [string, string]] : []), ["ws_tl_interest", money(k.interest)], ["ws_tl_total", money(k.total)]]); }
    fields = [["amount", "0"], ["rate", "0"], ["months", "0"]];
  }
  const problems = [...bad].map(([id, how]) => noticeHtml(t, { level: "error", field: `wsTool_${id}`, text: `${t(id === "handle" ? HANDLE_LABEL.business : `ws_tl_${id}`)}: ${t("ws_tl_bad")}`, how })).join("");
  return plainHero(L, [["/", t("ws_home")], ["/tools", t("ws_tl_nav")], [x.path, t(`ws_tl_${x.id}_nav`)]], t("ws_tl_nav"), t(`ws_tl_${x.id}_nav`), t(`ws_tl_${x.id}_lead`))
    + reveal(`<article class="ws-panel ws-vt ws-tool"><div class="ws-tlfields">${x.id === "chat" ? handleFieldHtml({ id: "wsTool_handle", kind: "business", value: st.v["handle"] ?? "", label: t(HANDLE_LABEL.business), attrs: `data-in="site:tool:handle"${bad.has("handle") ? ' aria-invalid="true"' : ""}` }) : ""}${fields.map(([id, h]) => field(id, h, !["qr", "chat", "buy", "barcode"].includes(x.id))).join("")}</div>${problems}<p class="ws-ctas"><button type="button" class="ws-primary" data-act="site:tool">${esc(t(x.id === "qr" || x.id === "barcode" ? "ws_tl_make" : x.id === "chat" || x.id === "buy" ? "ws_tl_button_make" : "ws_tl_calc"))}</button></p>${out}${x.id === "loan" ? `<p class="ws-solopen">${esc(t("ws_tl_note"))}</p>` : ""}${x.id === "buy" && !(d.open[L.country] ?? []).includes("payments") ? `<p class="ws-soon" role="note">${L.icon("ui-info")}<span>${esc(t("ws_tl_pay_online"))}: ${esc(t("ws_coming"))}</span></p>` : ""}${x.id === "camera" ? `<p class="ws-solopen">${esc(t("ws_tl_camera_note"))} ${esc(t("ws_tl_camera_real"))}</p><p class="ws-solopen">${esc(t("ws_tl_law"))}</p>` : ""}<p class="ws-solopen">${esc(t("ws_tl_private"))}</p></article>`)
    + reveal(moreList(L, `web:tool-${x.id}`, [...(d.tools ?? []).filter((y) => y.id !== x.id).map((y): [string, string] => [y.path, t(`ws_tl_${y.id}_nav`)]), ...(p ? [[p.page, p.name] as [string, string]] : []), ...(x.id === "camera" ? [["/hardware/works-with", t("ws_wo_nav")] as [string, string]] : [])]));
}
/** The free templates (110.9): the everyday documents of a business, filled in here and printed or saved (ts/src/doctemplates.ts). */
const TPL_OWN: readonly string[] = ["delivery_note", "payslip", "timesheet"];   // the others share their name and meaning with the glossary
const tplName = (id: TplKind, t: T): string => t(TPL_OWN.includes(id) ? `ws_tp_${id}` : `ws_gl_${id}`), tplIs = (id: TplKind, t: T): string => t(TPL_OWN.includes(id) ? `ws_tp_${id}_is` : `ws_gl_${id}_is`);
export function templatesHtml(d: SiteData, L: SiteLook): string {
  const t = L.t, cards = menuOrder((d.templates ?? []).map((x) => ({ id: x.id, label: tplName(x.id, t), x })), L.lang).map(({ x, label }) => `<li class="ws-card ws-solcard" data-label="${esc(label)}">${link(x.path, `<strong class="ws-soltitle">${esc(label)}</strong><span class="ws-soltext">${esc(tplIs(x.id, t))}</span>`)}</li>`).join("");
  return plainHero(L, [["/", t("ws_home")], ["/templates", t("ws_tp_nav")]], t("ws_tp_nav"), t("ws_tp_title"), t("ws_tp_lead"))
    + reveal(`<ul class="ws-cards ws-solcards" data-order="alpha" data-find="off" data-menu="web:templates">${cards}</ul>`) + reveal(moreList(L, "web:templates-more", [["/tools", t("ws_tl_nav")], ["/glossary", t("ws_gl_nav")]]));
}
function templateHtml(d: SiteData, L: SiteLook, x: { id: TplKind; path: string; family: string }): string {
  const t = L.t, D = L.tpl, name = tplName(x.id, t), p = d.products.find((y) => y.family === x.family), k = TPL[x.id];
  const hero = plainHero(L, [["/", t("ws_home")], ["/templates", t("ws_tp_nav")], [x.path, name]], t("ws_tp_nav"), t("ws_tp_one", { name }), tplIs(x.id, t));
  if (!D) return hero;
  const here = D.made === x.id, bad = here ? D.bad : null, doc = here ? D.doc : null;
  const hint: Record<string, string> = { number: "001", date: "2026-12-01", due: "2026-12-31", valid: "2026-12-31", invoice: "001", period: "2026-12", currency: L.currency ?? "", tax: "18" };
  const field = (f: string): string => { const id = `wsTpl_${f}`, val = D.v[f] ?? (f === "currency" ? L.currency ?? "" : ""), eg = hint[f] ?? t(f === "from" || f === "supplier" ? "ws_tp_eg_shop" : f === "note" ? "ws_tp_eg_note" : "ws_tp_eg_person"), wrong = bad?.fields[f] ? ' aria-invalid="true"' : "";
    return `<label class="field" for="${id}"><span>${esc(t(`ws_tp_${f}`))}</span>${TPL_LONG.includes(f) || f === "note" ? `<textarea id="${id}" rows="2" data-in="site:tpl:v:${f}" placeholder="${esc(eg)}" autocomplete="off" dir="auto">${esc(val)}</textarea>` : `<input type="text" id="${id}"${f === "tax" ? ' inputmode="decimal"' : ""} data-in="site:tpl:v:${f}" placeholder="${esc(eg)}" autocomplete="off" dir="auto"${wrong} value="${esc(val)}">`}</label>`; };
  const row = Math.max(0, (bad?.rows ?? []).findIndex(Boolean)), why = bad?.empty ? "ws_tp_empty" : bad?.rows.find(Boolean), first = `dg-${x.id}-${row}-item`, notes = !bad ? "" : Object.entries(bad.fields).map(([f, how]) => noticeHtml(t, { level: "error", field: `wsTpl_${f}`, text: `${t(`ws_tp_${f}`)}: ${t("ws_tl_bad")}`, how: t(how, { example: num(18, L.locale) }) })).join("") + (why ? noticeHtml(t, { level: "error", field: first, text: bad.empty ? t("ws_tl_bad") : `${t("of_grid_row", { n: row + 1 })}: ${t("ws_tl_bad")}`, how: t(why) }) : "");
  const paper = !doc ? "" : `<article class="ws-panel ws-paper" role="status"><h2>${esc(doc.title)}</h2>${doc.about.map((l) => `<p>${esc(l)}</p>`).join("")}${doc.sections.map((s) => (s.table ? `<div class="ws-papertable"><table><thead><tr>${s.table.head.map((h, i) => `<th scope="col"${s.table?.num?.includes(i) ? ' class="n"' : ""}>${esc(h)}</th>`).join("")}</tr></thead><tbody>${s.table.rows.map((r) => `<tr>${r.map((c, i) => `<td${s.table?.num?.includes(i) ? ' class="n"' : ""}>${esc(typeof c === "string" ? c : c.text)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>` : `<h3>${esc(s.heading)}</h3>${(s.lines ?? []).map((l) => `<p>${esc(l)}</p>`).join("")}`)).join("")}</article>${outputsHtml(t, esc, "site:tpl:out", "ws-ghost")}`;
  return hero + reveal(`<div class="ws-panel ws-vt ws-tool ws-tplform"><div class="ws-tlfields">${k.top.map(field).join("")}</div>${D.grid(x.id).html(t, esc, "site:tpl:g", bad?.rows ?? [])}<div class="ws-tlfields">${k.shape === "money" ? field("tax") : ""}${field("note")}</div>${notes}<p class="ws-ctas"><button type="button" class="ws-primary" data-act="site:tpl:make">${esc(t("ws_tp_make"))}</button></p><p class="ws-solopen">${esc(t("ws_tp_law"))} ${esc(t("ws_tl_private"))}</p></div>${paper}`)
    + (p && L.orbit?.beside ? reveal(`<div class="ws-sechead"><h2>${esc(p.name)}</h2></div>${L.orbit.beside}`) : "") + reveal(moreList(L, `web:tpl-${x.id}`, [...(d.templates ?? []).filter((y) => y.id !== x.id).map((y): [string, string] => [y.path, tplName(y.id, t)]), ...(p ? [[p.page, p.name] as [string, string]] : [])]));
}
/** Industries (110.9): one page for each kind of business, with what it does here and the products that fit (catalog/site.v1.json). */
export function industriesHtml(d: SiteData, L: SiteLook): string {
  const t = L.t, cards = menuOrder((d.industries ?? []).map((x) => ({ id: x.id, label: t(`ws_ind_${x.id}`) })), L.lang).map((x) => `<li class="ws-card ws-solcard" data-label="${esc(x.label)}">${link(`/industries/${x.id}`, `<strong class="ws-soltitle">${esc(x.label)}</strong><span class="ws-soltext">${esc(t(`ws_ind_${x.id}_lead`))}</span>`)}</li>`).join("");
  return plainHero(L, [["/", t("ws_home")], ["/industries", t("ws_ind_nav")]], t("ws_ind_nav"), t("ws_ind_title"), t("ws_ind_lead"))
    + reveal(`<ul class="ws-cards ws-solcards" data-order="alpha" data-find="off" data-menu="web:industries">${cards}</ul><p class="ws-solopen">${esc(t("ws_sol_open"))}</p>${moreList(L, "web:industries-more", [["/solutions", t("ws_sol_all")], ["/solutions/merchants", t("ws_sol_merchants")], ["/solutions/schools", t("ws_sol_schools")]])}`);
}
function industryHtml(d: SiteData, L: SiteLook, x: { id: string; families: string[] }): string {
  const t = L.t, name = t(`ws_ind_${x.id}`), list = menuOrder(x.families.map((f) => d.products.find((p) => p.family === f)).filter((p): p is SiteProduct => Boolean(p)).map((p) => ({ id: p.family, label: p.name, p })), L.lang).map((y) => y.p);
  return plainHero(L, [["/", t("ws_home")], ["/industries", t("ws_ind_nav")], [`/industries/${x.id}`, name]], t("ws_ind_nav"), name, t(`ws_ind_${x.id}_lead`))
    + reveal(`<div class="ws-sechead"><h2>${esc(t("ws_sol_fit"))}</h2></div><ul class="ws-cards ws-solcards" data-order="alpha" data-find="off" data-menu="web:industry-${esc(x.id)}">${list.map((p) => solCard(L, p)).join("")}</ul><p class="ws-ctas ws-indctas">${link("/start", esc(t("ws_start")), "ws-primary")}${L.orbit ? `<button type="button" class="ws-ghost" data-act="ob:ready:${esc(x.id)}:go">${esc(t("sb_ready_go"))}</button>` : link("/pricing", esc(t("ws_see_pricing")), "ws-ghost")}</p>${moreList(L, "web:industry-more", [["/industries", t("ws_ind_all")], ["/hardware/check", t("ws_wk_nav")]])}`);
}
/** The glossary (110.9): business words explained in plain language, each with the product that does it. */
export const termAt = (d: SiteData, path: string): { id: string; family: string } | undefined => (path.startsWith("/glossary/") ? (d.glossary ?? []).find((x) => path === `/glossary/${featureSlug(x.id)}`) : undefined);
const termProduct = (d: SiteData, x: { family: string }): string => { const p = d.products.find((y) => y.family === x.family); return p ? `<p>${link(p.page, esc(p.name), "ws-textlink")}</p>` : ""; };
export function glossaryHtml(d: SiteData, L: SiteLook): string {
  const t = L.t, rows = menuOrder((d.glossary ?? []).map((x) => ({ id: x.id, label: t(`ws_gl_${x.id}`), x })), L.lang).map(({ x, label }) => `<li class="ws-panel ws-contact ws-term" data-label="${esc(label)}"><h2>${link(`/glossary/${featureSlug(x.id)}`, esc(label))}</h2><p>${esc(t(`ws_gl_${x.id}_is`))}</p>${termProduct(d, x)}</li>`).join("");
  return plainHero(L, [["/", t("ws_home")], ["/glossary", t("ws_gl_nav")]], t("ws_gl_nav"), t("ws_gl_title"), t("ws_gl_lead"))
    + reveal(`<ul class="ws-terms" data-order="alpha" data-find="off" data-menu="web:glossary">${rows}</ul>`) + reveal(moreList(L, "web:glossary-more", [["/names", t("nm_az_title")], ["/tools", t("ws_tl_nav")], ["/faq", nameById("faq") ?? ""]]));
}
function termHtml(d: SiteData, L: SiteLook, x: { id: string; family: string }): string {
  const t = L.t, name = t(`ws_gl_${x.id}`), at = `/glossary/${featureSlug(x.id)}`;
  return plainHero(L, [["/", t("ws_home")], ["/glossary", t("ws_gl_nav")], [at, name]], t("ws_gl_nav"), name, t(`ws_gl_${x.id}_is`))
    + reveal(`${termProduct(d, x)}${moreList(L, "web:terms", (d.glossary ?? []).filter((y) => y.id !== x.id).map((y): [string, string] => [`/glossary/${featureSlug(y.id)}`, t(`ws_gl_${y.id}`)]))}`);
}
export function supportHtml(d: SiteData, L: SiteLook): string {
  const t = L.t, assist = d.products.find((p) => p.family === "lynkassist");
  const cards = [svcCard(L, "faq", "/faq"), assist ? svcCard(L, "assist", assist.page) : "", svcCard(L, "feedback", "/feedback"), svcCard(L, "safety", "/safety")].join("");
  return nameHero(L, "/support", "support", t("ws_su_lead"))
    + reveal(`<ul class="ws-cards ws-solcards" data-order="alpha" data-find="off" data-menu="web:support">${cards}</ul>`)
    + reveal(trackBoxHtml(d, L, true))
    + reveal(`<div class="ws-split ws-cards2"><article class="ws-panel ws-contact"><h2>${esc(t("ws_co_write"))}</h2><p class="ws-addr" translate="no">${esc(contactOf(d, "/support"))}</p><p>${esc(t("ws_su_case"))}</p></article><article class="ws-panel">${neverAsk(L)}</article></div>`);
}
export function safetyHtml(d: SiteData, L: SiteLook): string {
  const t = L.t, nm = nameById("safety") ?? "";
  const what = [1, 2, 3, 4].map((i) => `<li>${esc(t(`ws_sf_r${i}`))}</li>`).join("");
  return nameHero(L, "/safety", "safety", aboutOf(nm, t))
    + reveal(`<div class="ws-split ws-cards2"><article class="ws-panel"><h2>${esc(t("ws_sf_what"))}</h2><ul class="ws-sflist" data-order="fixed" data-why="safety">${what}</ul></article><article class="ws-panel ws-contact"><h2>${esc(t("ws_sf_report"))}</h2><p class="ws-addr" translate="no">${esc(contactOf(d, "/safety"))}</p><p>${esc(t("ws_sf_checked"))}</p><p>${link("/trust/disclosure", esc(t("ws_ct_vuln")), "ws-textlink")}</p></article></div>`)
    + reveal(`<p class="ws-soon" role="note">${L.icon("ui-info")}<span>${esc(t("ws_sf_emergency"))}</span></p>${neverAsk(L)}`);
}
/** Hardware (the profile's own devices line: software only, the hardware people bring), the driver page, the Brand Kit (the two
 *  marks from the brand module, the usage rules and the locked brand voice, blueprint 81 step 12) and the Roadmap (what works in the
 *  visitor's country and what is coming there, read from the same gates as the product pages; never a date). */
const pointList = (t: T, pre: string, n: number, sep = "_"): string => `<div class="ws-dlcards ws-trlist ws-bzlist">${Array.from({ length: n }, (_, i) => `<p class="ws-panel"><span>${esc(t(`${pre}${sep}${i + 1}`))}</span></p>`).join("")}</div>`;
const moreList = (L: SiteLook, menu: string, rows: [string, string][]): string => `<ul class="ws-dlcards ws-trlist ws-morelist" data-order="alpha" data-find="off" data-menu="${menu}">${menuOrder(rows.map(([path, label]) => ({ id: path, label, path })), L.lang).map((r) => `<li class="ws-panel ws-contact" data-label="${esc(r.label)}"><h2>${link(r.path, esc(r.label))}</h2></li>`).join("")}</ul>`;
const plainHero = (L: SiteLook, trail: [string, string][], label: string, title: string, lead: string, art = "", named = false): string =>
  `<section class="ws-hero ws-show"><div class="ws-glow" aria-hidden="true"></div><div class="ws-wrap"><div class="ws-herotext">${crumbs(L, trail)}${eyebrow(art || L.emblem, label)}<h1 class="ws-display"${named ? ' data-names="off"' : ""}>${esc(title)}</h1><p class="ws-lead"${named ? ' data-names="off"' : ""}>${esc(lead)}</p></div></div></section>`;
export function hardwareHtml(_d: SiteData, L: SiteLook): string {
  const t = L.t, driver = nameById("driver") ?? t("ws_dl_nav");
  return plainHero(L, [["/", t("ws_home")], ["/hardware", t("ws_hw_nav")]], t("ws_hw_nav"), t("ws_hw_title"), t("ws_profile_devices"))
    + reveal(`${pointList(t, "ws_hw", 4)}${moreList(L, "web:hardware", [["/hardware/check", t("ws_wk_nav")], ["/hardware/works-with", t("ws_wo_nav")], ["/hardware/guides", t("ws_gd_nav")], ["/hardware/order", t("ws_or_nav")], ["/download/driver", driver], ["/download", t("ws_dl_nav")]])}`);
}
export function driverHtml(_d: SiteData, L: SiteLook): string {
  const t = L.t, label = nameById("driver") ?? t("ws_dl_nav");
  return plainHero(L, [["/", t("ws_home")], ["/download", t("ws_dl_nav")], ["/download/driver", label]], label, t("ws_dd_title"), t("ws_dd_lead"))
    + reveal(`${pointList(t, "ws_dd", 2)}<p class="ws-soon ws-after" role="status">${L.icon("ui-info")}<span>${esc(t("ws_dl_soon"))}</span></p>${moreList(L, "web:driver", [["/hardware", t("ws_hw_nav")], ["/download", t("ws_dl_nav")]])}`);
}
export function brandHtml(_d: SiteData, L: SiteLook): string {
  const t = L.t;
  const mark = (art: string, head: string, use: string): string => `<article class="ws-panel ws-brcard"><div class="ws-brmark" aria-hidden="true">${art}</div><h2>${esc(head)}</h2><p>${esc(use)}</p></article>`;
  return plainHero(L, [["/", t("ws_home")], ["/brand", t("ws_br_nav")]], t("ws_br_nav"), t("ws_br_title"), t("ws_br_lead"))
    + reveal(`<div class="ws-dlcards ws-trlist">${mark(L.logo, t("ws_br_logo"), t("ws_br_use_logo"))}${mark(L.emblem, t("ws_br_emblem"), t("ws_br_use_emblem"))}</div>${pointList(t, "ws_br_r", 3, "").replace("ws-bzlist", "ws-bzlist ws-after")}`)
    + reveal(`<div class="ws-sechead"><h2>${esc(t("ws_br_voice"))}</h2></div>${pointList(t, "ws_br_v", 5, "")}<p class="ws-solopen">${esc(t("ws_br_ask"))}</p>${moreList(L, "web:brand", [["/newsroom", t("ws_nr_nav")], ["/partners", t("ws_ct_partner")]])}`);
}
export function roadmapHtml(d: SiteData, L: SiteLook): string {
  const t = L.t;
  const sorted = (open: boolean): SiteProduct[] => menuOrder(d.products.filter((p) => isOpen(d, p, L.country) === open).map((p) => ({ id: p.family, label: p.name, p })), L.lang).map((x) => x.p);
  const list = (head: string, menu: string, ps: SiteProduct[]): string => ps.length ? `<div class="ws-sechead"><h2>${esc(head)}</h2></div><ul class="ws-cards ws-solcards" data-order="alpha" data-find="off" data-menu="${menu}">${ps.map((p) => solCard(L, p)).join("")}</ul>` : "";
  return plainHero(L, [["/", t("ws_home")], ["/roadmap", t("ws_rm_nav")]], t("ws_rm_nav"), t("ws_rm_title"), t("ws_rm_lead"))
    + reveal(list(t("ws_rm_now"), "web:roadmap-now", sorted(true)))
    + (sorted(false).length ? reveal(list(t("ws_coming"), "web:roadmap-next", sorted(false))) : "")
    + reveal(`<p class="ws-solopen">${esc(t("ws_rm_idea"))}</p>${moreList(L, "web:roadmap", [["/feedback", t("seo_title_www-feedback")], ["/names", t("nm_az_title")]])}`);
}
/** The developer pages under LynkDev: the APIs (every product that has one, from catalog/apis.v1.json), the documentation and the
 *  software kits. They state only what the API rules promise, name no price, and say plainly that the reference, guides and kits are
 *  published when the APIs open (build section 11). */
const DEV: { path: string; id: string; pre: string }[] = [{ path: "/developers/api", id: "api", pre: "ws_da" }, { path: "/developers/docs", id: "doc", pre: "ws_dc" }, { path: "/developers/sdks", id: "sdk", pre: "ws_dk" }];
export function devHtml(d: SiteData, L: SiteLook, path: string): string {
  const t = L.t, v = DEV.find((x) => x.path === path)!, name = (id: string): string => nameById(id) ?? t("ws_developers"), dev = name("dev");
  const withApi = menuOrder(d.products.filter((p) => (d.apis ?? []).includes(p.family)).map((p) => ({ id: p.family, label: p.name, p })), L.lang).map((x) => x.p);
  const apis = v.id === "api" && withApi.length ? `<div class="ws-sechead"><h2>${esc(t("ws_da_list"))}</h2></div><ul class="ws-cards ws-solcards" data-order="alpha" data-find="off" data-menu="web:apis">${withApi.map((p) => solCard(L, p)).join("")}</ul>` : "";
  const kit = v.id === "sdk" ? d.docs?.("/developers/docs/kits", t) : null, kits = kit ? link("/developers/docs/kits", esc(kit.title), "ws-primary") : ""; // LynkSDK's kits are given out on their own page of the documentation
  const others: [string, string][] = [["/developers", dev], ...DEV.filter((x) => x.path !== path).map((x) => [x.path, name(x.id)] as [string, string]), ["/enterprise/integrations", t("ws_in_nav")]];
  return plainHero(L, [["/", t("ws_home")], ["/developers", dev], [path, name(v.id)]], name(v.id), t(`${v.pre}_title`), t(`${v.pre}_lead`))
    + reveal(`${pointList(t, v.pre, 3)}${kits ? `<p class="ws-ctas ws-after">${kits}</p>` : `<p class="ws-soon ws-after" role="status">${L.icon("ui-info")}<span>${esc(t("ws_dv_soon"))}</span></p>`}${apis}${moreList(L, "web:developers", others)}`);
}
/** LynkDoc on the website: the hero of the documentation (or a page's own name) around what ts/src/docsview.ts draws. */
export function docsFrameHtml(d: SiteData, L: SiteLook, path: string, body: string): string {
  const t = L.t, dev = nameById("dev") ?? t("ws_developers"), name = nameById("doc") ?? t("ws_developers"), trail: [string, string][] = [["/", t("ws_home")], ["/developers", dev], ["/developers/docs", name]], own = d.docs?.(path, t);
  return plainHero(L, own ? [...trail, [path, own.title]] : trail, name, own ? own.title : t("ws_dc_title"), own ? own.about : t("ws_dc_lead"), "", !!own) + reveal(body);
}
/** The pages for organisations that work with LynkOmni (Enterprise, Custom Integrations, Partner Program, Accountants, Become an
 *  Agent, Suppliers, Advertise): each says only what the rules already promise, names no price, and shows the address
 *  catalog/contacts.v1.json gives for that page. */
type BizPage = { path: string; up?: string; nav: (L: SiteLook) => string; pre: string; points: number; write?: string; soon?: boolean; more?: string[] };
const BIZ: BizPage[] = [
  { path: "/enterprise", nav: (L) => L.t("ws_ct_ent"), pre: "ws_en", points: 4, more: ["/enterprise/integrations", "/partners"] },
  { path: "/enterprise/integrations", up: "/enterprise", nav: (L) => L.t("ws_in_nav"), pre: "ws_in", points: 3, write: "/enterprise", more: ["/developers"] },
  { path: "/partners", nav: (L) => L.t("ws_ct_partner"), pre: "ws_pa", points: 3, more: ["/partners/accountants", "/agents", "/suppliers", "/ads"] },
  { path: "/partners/accountants", up: "/partners", nav: (L) => L.t("ws_pc_nav"), pre: "ws_pc", points: 3 },
  { path: "/agents", nav: (L) => L.t("ws_ag_nav"), pre: "ws_ag", points: 4, soon: true },
  { path: "/suppliers", nav: (L) => L.t("ws_su_nav"), pre: "ws_su", points: 3 },
  { path: "/ads", nav: (L) => L.t("ws_ad_nav"), pre: "ws_ad", points: 5, more: ["/ads/policy"] },
];
/** What an ad looks like (blueprint 79.10): the one shared ad slot itself, with a sample in it, so an advertiser sees the label and
 *  tries both buttons. Nothing is counted and nothing is sent. */
function adSampleHtml(L: SiteLook): string {
  const t = L.t, look = { t, esc, icon: L.icon };
  return `<section class="ws-adsee" aria-labelledby="ws-adsee"><h2 id="ws-adsee">${esc(t("ws_ad_see"))}</h2><p>${esc(t("ws_ad_try"))}</p>${slotHtml("discover_listing", { id: "sample", text: t("ad_sample_text"), sample: true }, look)}`
    + `<div aria-live="polite">${L.ad?.why ? whyHtml(look) : ""}${L.ad?.reported ? `<p class="ad-why" role="status">${esc(t("ad_reported"))}</p>` : ""}</div></section>`;
}
export function bizHtml(d: SiteData, L: SiteLook, path: string): string {
  const t = L.t, b = BIZ.find((x) => x.path === path)!;
  const of = (p: string): BizPage | undefined => BIZ.find((x) => x.path === p);
  const up = b.up ? of(b.up) : undefined;
  const trail: [string, string][] = [["/", t("ws_home")], ...(up ? [[up.path, up.nav(L)] as [string, string]] : []), [b.path, b.nav(L)]];
  const points = Array.from({ length: b.points }, (_, i) => `<p class="ws-panel">${esc(t(`${b.pre}_${i + 1}`))}</p>`).join("");
  const label = (p: string): string => of(p)?.nav(L) ?? t(p === "/ads/policy" ? "ws_po_nav" : "ws_developers");
  const more = b.more?.length ? `<ul class="ws-dlcards ws-trlist" data-order="alpha" data-find="off" data-menu="web:biz">${menuOrder(b.more.map((p) => ({ id: p, label: label(p), path: p })), L.lang).map((r) => `<li class="ws-panel ws-contact" data-label="${esc(r.label)}"><h2>${link(r.path, esc(r.label))}</h2></li>`).join("")}</ul>` : "";
  const addr = contactOf(d, b.write ?? b.path);
  const write = b.write ? `<article class="ws-panel ws-contact ws-bzwrite"><h2>${link(b.write, esc(of(b.write)!.nav(L)))}</h2><p>${esc(t("ws_bz_person"))}</p></article>` : `<article class="ws-panel ws-contact ws-bzwrite"><h2>${esc(t("ws_co_write"))}</h2><p class="ws-addr" translate="no">${esc(addr)}</p><p>${esc(t("ws_bz_person"))}</p></article>`;
  return `<section class="ws-hero ws-show"><div class="ws-glow" aria-hidden="true"></div><div class="ws-wrap"><div class="ws-herotext">${crumbs(L, trail)}${eyebrow(L.emblem, b.nav(L))}<h1 class="ws-display">${esc(t(`${b.pre}_title`))}</h1><p class="ws-lead">${esc(t(`${b.pre}_lead`))}</p></div></div></section>`
    + reveal(`<div class="ws-dlcards ws-trlist ws-bzlist">${points}</div>${b.soon ? `<p class="ws-soon">${esc(t("ws_coming"))}</p>` : ""}${path === "/ads" ? adSampleHtml(L) : ""}${write}${path === "/enterprise" ? writeHtml(L, addr) : ""}${more}`);
}
/** The trust pages: the hub (the locked trust words and the ways in), how an account is protected (only protections that exist,
 *  and never a claim that anything is perfectly secure) and how to report a security weakness (address and reply time from
 *  catalog/contacts.v1.json). */
function trustHero(L: SiteLook, trail: [string, string][], title: string, lead: string): string {
  return `<section class="ws-hero ws-show"><div class="ws-glow" aria-hidden="true"></div><div class="ws-wrap"><div class="ws-herotext">${crumbs(L, [["/", L.t("ws_home")], ...trail])}${eyebrow(L.emblem, L.t("ws_profile_trust_title"))}<h1 class="ws-display">${esc(title)}</h1><p class="ws-lead">${esc(lead)}</p></div></div></section>`;
}
export function trustHtml(d: SiteData, L: SiteLook): string {
  const t = L.t;
  const rows: [string, string][] = [[t("ws_tr_sec"), "/trust/security"], [t("nx_r_title"), "/trust/security#notifications"], [t("ws_ct_vuln"), "/trust/disclosure"], [t("ws_ck_nav"), "/legal/cookies"], [nameById("safety") ?? "", "/safety"]];
  const cards = menuOrder(rows.map(([label, path]) => ({ id: path, label, path })), L.lang).map((r) => `<li class="ws-panel ws-contact" data-label="${esc(r.label)}"><h2>${link(r.path, esc(r.label))}</h2></li>`).join("");
  return trustHero(L, [["/trust", t("ws_tr_nav")]], t("ws_tr_nav"), t("ws_profile_trust"))
    + reveal(`<ul class="ws-dlcards ws-trlist" data-order="alpha" data-find="off" data-menu="web:trust">${cards}</ul>${neverAsk(L)}`);
}
export function trustSecurityHtml(d: SiteData, L: SiteLook): string {
  const t = L.t;
  const items = [1, 2, 3, 4, 5, 6, 7].map((i) => `<li class="ws-panel">${esc(t(`ws_tr_s${i}`))}</li>`).join("");
  return trustHero(L, [["/trust", t("ws_tr_nav")], ["/trust/security", t("ws_tr_sec")]], t("ws_tr_how"), t("ws_profile_trust"))
    + reveal(`<ul class="ws-dlcards ws-trlist" data-order="fixed" data-why="safety">${items}</ul><p class="ws-solopen">${esc(t("ws_tr_honest"))}</p><p>${link("/trust/disclosure", esc(t("ws_ct_vuln")), "ws-textlink")}</p>${neverAsk(L)}`) + noticeRulesHtml(L);
}
/** NOTICE's rules, open to everyone (owner 2026-12-25, point 141): how LynkOmni treats notifications, each one held by a test, and where to report one that pushed. */
export function noticeRulesHtml(L: SiteLook): string {
  const t = L.t, items = [t("nx_r_1"), t("nx_r_2"), t("nx_r_3"), t("nx_r_4", { n: MESSAGES.daily_cap }), t("nx_r_5"), t("nx_r_6"), t("nx_r_7"), t("nx_r_8"), t("nx_r_9"), t("nx_r_10")];
  return reveal(`<section id="notifications" class="ws-part" aria-labelledby="wsNoticeRules"><h2 id="wsNoticeRules" class="ws-wkh">${esc(t("nx_r_title"))}</h2><ul class="ws-dlcards ws-trlist" data-order="fixed" data-why="safety">${items.map((x) => `<li class="ws-panel">${esc(x)}</li>`).join("")}</ul><p>${link("/feedback", esc(t("nx_r_report")), "ws-textlink")}</p></section>`);
}
export function trustDisclosureHtml(d: SiteData, L: SiteLook): string {
  const t = L.t;
  return trustHero(L, [["/trust", t("ws_tr_nav")], ["/trust/disclosure", t("ws_ct_vuln")]], t("ws_ct_vuln"), t("ws_tr_d_lead"))
    + reveal(`<div class="ws-split ws-cards2"><article class="ws-panel"><h2>${esc(t("ws_tr_d_what_h"))}</h2><p>${esc(t("ws_tr_d_what"))}</p><p>${esc(t("ws_tr_d_please"))}</p></article><article class="ws-panel ws-contact"><h2>${esc(t("ws_co_write"))}</h2><p class="ws-addr" translate="no">${esc(contactOf(d, "/trust/disclosure"))}</p><p>${esc(t("ws_tr_d_reply"))}</p><p>${esc(t("ws_tr_d_thanks"))}</p></article></div>`);
}
/** The download page: the four ways in that the footer lists (its ids are the page's parts, so /download#pwa lands on its card).
 *  Only what exists is offered: the browser and the installed web app now; the store apps say they are coming soon (no store
 *  badge or mark is ever drawn); LynkOmni Lite is the same app made light. */
export function downloadHtml(d: SiteData, L: SiteLook): string {
  const t = L.t;
  const card = (id: string, head: string, text: string, extra: string): string => `<li class="ws-panel ws-dlcard" id="${id}"><h2>${esc(head)}</h2><p>${esc(text)}</p>${extra}</li>`;
  const soon = `<p class="ws-soon" role="status">${L.icon("ui-info")}<span>${esc(t("ws_dl_soon"))}</span></p>`;
  const cards = [card("web", t("ws_dl_web"), t("ws_dl_web_text"), `<p><button type="button" class="ws-primary" data-act="site:app">${esc(t("ws_open"))}</button></p>`),
    card("pwa", t("ws_dl_install"), t("ws_dl_install_text"), ""),
    card("lite", LITE_NAME, t("ws_dl_lite_text"), `${L.set?.installed ? `<p class="ws-soon" role="status">${L.icon("ui-check")}<span>${esc(t("ws_lt_installed"))}</span></p>` : L.set?.install ? `<p><button type="button" class="ws-primary" data-act="site:install">${esc(t("ws_lt_install"))}</button></p>` : ""}${L.set?.ready ? `<p class="ws-soon" role="status">${L.icon("ui-check")}<span>${esc(t("ws_lt_ready"))}</span></p>` : ""}`),
    card("appstore", "App Store", t("ws_dl_store_text"), soon),
    card("gplay", "Google Play", t("ws_dl_store_text"), soon)].join("");
  return `<section class="ws-hero ws-show"><div class="ws-glow" aria-hidden="true"></div><div class="ws-wrap ws-herogrid"><div class="ws-herotext">${crumbs(L, [["/", t("ws_home")], ["/download", t("ws_dl_nav")]])}${eyebrow(L.emblem, t("ws_dl_nav"))}<h1 class="ws-display">${esc(t("ws_dl_title"))}</h1>
    <p class="ws-lead">${esc(t("ws_profile_devices"))}</p></div><div class="ws-devices ws-rise">${deviceHtml(L, "phone", sampleScreen(L, "phone"))}</div></div></section>
    ${reveal(`${L.set?.card ? `<div class="ws-panel ws-install">${L.set.card}</div>` : ""}<ul class="ws-dlcards ws-solhub" data-order="fixed" data-why="most_used">${cards}</ul>`)}${L.set ? reveal(`<div class="ws-panel ws-vt">${lightModeHtml(L)}</div>`) : ""}`;
}
/** The start page: one free account for every service; what sign-up asks for (said plainly, never the age needed), the two ways
 *  in, and what comes next. Create account and Sign in open the account site (the app), like Open LynkOmni. */
export function startHtml(d: SiteData, L: SiteLook): string {
  const t = L.t;
  const need = ["email", "phone", "time"].map((k) => `<li class="ws-panel ws-need"><span class="ws-needmark" aria-hidden="true">${L.icon(k === "email" ? "ui-mail" : k === "phone" ? "ui-phone" : "ui-info")}</span><span>${esc(t(`ws_start_need_${k}`))}</span></li>`).join("");
  const after = [2, 3].map((i) => `<li class="ws-panel ws-step"><span class="ws-stepno" aria-hidden="true">${esc(num(i - 1, L.locale))}</span><h3>${esc(t(`ws_hiw_s${i}`))}</h3><p>${esc(t(`ws_hiw_s${i}_text`))}</p></li>`).join("");
  return `<section class="ws-hero ws-show"><div class="ws-glow" aria-hidden="true"></div><div class="ws-wrap ws-herogrid"><div class="ws-herotext">${crumbs(L, [["/", t("ws_home")], ["/start", t("ws_start")]])}${eyebrow(L.emblem, t("ws_start"))}<h1 class="ws-display">${esc(t("ws_start_title"))}</h1>
    <p class="ws-lead">${esc(t("ws_start_lead"))}</p><p class="ws-ctas"><button type="button" class="ws-primary ws-big" data-act="site:app">${esc(t("ws_start_create"))}</button><button type="button" class="ws-ghost ws-big" data-act="site:app">${esc(t("ws_start_signin"))}</button></p></div>${deviceHtml(L, "phone", sampleScreen(L, "phone"))}</div></section>
    ${reveal(`<div class="ws-sechead"><h2>${esc(t("ws_start_need"))}</h2></div><ul class="ws-needs" data-order="fixed" data-why="steps">${need}</ul>`)}
    ${reveal(`<div class="ws-sechead"><h2>${esc(t("ws_start_after"))}</h2></div><ol class="ws-steps" data-order="fixed" data-why="steps">${after}</ol><p>${link("/solutions", esc(t("ws_sol_all")), "ws-textlink")}</p>`)}`;
}
/** The questions-and-answers page (names register id faq): the questions people ask first: each answer is the locked company profile's own words where one exists, so nothing here
 *  says more than LynkOmni has agreed; the page also tells search engines it is a list of questions and answers. */
export const FAQ: [string, string][] = [["free", "ws_pricing_lead"], ["offline", "ws_profile_never"], ["hardware", "ws_profile_devices"], ["money", "ws_profile_trust"],
  ["alone", "ws_profile_grow"], ["country", "ws_faq_a_country"], ["names", "ws_faq_a_names"]];
/** What LynkAssist says to a product question, in plain lines, with the one page it points to: the question box and the website's chat share it. */
export function askAnswer(d: SiteData, L: SiteLook, asked: string): { lines: string[]; path: string; label: string; product?: SiteProduct } {
  const t = L.t, s = d.sales, contact = { path: "/contact", label: t("ws_ct_nav") };
  if (!s) return { lines: [t("ws_ask_none")], ...contact };
  const r = salesAnswer(s, d.products.map((p) => ({ family: p.family, words: [nameOf(p), plainOf(nameOf(p), t)].filter(Boolean) })), asked);
  const p = r.family ? d.products.find((x) => x.family === r.family) : undefined;
  if (r.kind === "product" && p) {
    const paid = p.cents.filter((c) => c > 0);
    return { lines: [t("ws_ask_product"), ...(paid.length && !p.placeholder ? [t("ws_ask_from", { price: priceText(L, Math.min(...paid)) })] : [])], path: pathOf(p) ?? p.page, label: nameOf(p), product: p };
  }
  return r.kind === "hand_over" ? { lines: [t("ws_ask_hand")], path: s.hand_over_page, label: t("ws_ct_ent") } : { lines: [t("ws_ask_none")], ...contact };
}
/** The product question box (automation sales-questions): LynkAssist finds the product a question names through ts/src/salesask.ts
 *  and shows its page and where its paid plans start, hands a larger buyer to a person without a price, or says where to ask.
 *  Always labelled a suggestion; the question stays on the page and is never kept. */
function askHtml(d: SiteData, L: SiteLook): string {
  const t = L.t, s = d.sales, a = L.ask ?? { q: "", asked: "" };
  if (!s) return "";
  let out = "none" in a && a.none ? noticeHtml(t, { level: "error", field: "wsAsk", text: t("fd_must_type"), fix: { label: t("lb_question"), focus: "wsAsk" } }) : "";
  if (a.asked) {
    const r = askAnswer(d, L, a.asked);
    const more = r.product ? `<ul class="ws-cards ws-solcards" data-order="alpha" data-find="off" data-menu="web:ask">${solCard(L, r.product)}</ul>` : link(r.path, esc(r.label), "ws-ghost");
    out = `<div class="bl-answer" role="status">${r.lines.map((x) => `<p>${esc(x)}</p>`).join("")}${more}</div>`;
  }
  return `<section class="ws-panel ws-ask"><h2>${esc(t("ws_ask_title"))}</h2><div class="bl-askrow"><label class="field" for="wsAsk"><span>${esc(t("lb_question"))}</span><input type="text" id="wsAsk" data-in="site:ask" value="${esc(a.q)}" placeholder="${esc(t("ws_ask_hint"))}" autocomplete="off"></label><button type="button" class="ws-primary" data-act="site:ask">${esc(t("lb_ask_btn"))}</button></div>${out}<p class="ws-pfnote">${esc(t("ws_ask_note"))}</p></section>`;
}
export function faqHtml(d: SiteData, L: SiteLook): string {
  const t = L.t, faq = nameById("faq") ?? "";
  const items = FAQ.map(([q, a]) => `<li><details class="ws-panel ws-faq" id="${q}"><summary><h2>${esc(t(`ws_faq_q_${q}`))}</h2></summary><p>${esc(t(a))}</p>${q === "names" ? `<p>${link("/names", esc(t("seo_title_www-names")), "ws-textlink")}</p>` : q === "free" ? `<p>${link("/pricing", esc(t("ws_see_pricing")), "ws-textlink")}</p>` : ""}</details></li>`).join("");
  return `<section class="ws-hero ws-show"><div class="ws-glow" aria-hidden="true"></div><div class="ws-wrap"><div class="ws-herotext">${crumbs(L, [["/", t("ws_home")], ["/faq", faq]])}${eyebrow(L.icon(iconOf(faq) ?? "ui-info"), t("ws_faq_eyebrow"))}<h1 class="ws-display">${nameLabel(faq, t, "header")}</h1>
    <p class="ws-plainline">${esc(plainOf(faq, t))}</p><p class="ws-lead">${esc(t("ws_faq_lead"))}</p></div></div></section>
    ${reveal(`<ol class="ws-faqs" data-order="fixed" data-why="most_used">${items}</ol>${askHtml(d, L)}`)}`;
}
/** How it works: three steps to start, work that never stops without internet, what each of the five states means, and trust. */
export function howItWorksHtml(d: SiteData, L: SiteLook): string {
  const t = L.t, states = ["queued", "sent", "accepted", "confirmed", "failed"];
  const steps = [1, 2, 3].map((i) => `<li class="ws-panel ws-step"><span class="ws-stepno" aria-hidden="true">${esc(num(i, L.locale))}</span><h3>${esc(t(`ws_hiw_s${i}`))}</h3><p>${esc(t(`ws_hiw_s${i}_text`))}</p></li>`).join("");
  const meaning = states.map((s) => `<li class="ws-panel ws-statemean"><span class="chip st-${s}">${L.icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span><p>${esc(t(`ws_hiw_${s}`))}</p></li>`).join("");
  return `<section class="ws-hero ws-show"><div class="ws-glow" aria-hidden="true"></div><div class="ws-wrap ws-herogrid"><div class="ws-herotext">${crumbs(L, [["/", t("ws_home")], ["/how-it-works", t("ws_hiw_nav")]])}${eyebrow(L.emblem, t("ws_hiw_nav"))}<h1 class="ws-display">${esc(t("ws_hiw_title"))}</h1>
    <p class="ws-lead">${esc(t("ws_hiw_lead"))}</p><p class="ws-ctas">${link("/start", esc(t("ws_start")), "ws-primary ws-big")}${link("/pricing", esc(t("ws_see_pricing")), "ws-ghost ws-big")}</p></div>${deviceHtml(L, "phone", sampleScreen(L, "phone"))}</div></section>
    ${reveal(`<div class="ws-sechead"><h2>${esc(t("ws_hiw_steps"))}</h2></div><ol class="ws-steps" data-order="fixed" data-why="steps">${steps}</ol>`)}
    ${showSec(`<div class="ws-split"><div><h2>${esc(t("ws_profile_never_title"))}</h2><p class="ws-lead">${esc(t("ws_profile_never"))}</p></div>
    <div class="ws-flow">${deviceHtml(L, "phone", sampleScreen(L, "phone", true))}<span class="ws-wire" aria-hidden="true"><i></i></span>${deviceHtml(L, "phone", sampleScreen(L, "phone"))}</div></div>`)}
    ${reveal(`<div class="ws-sechead"><h2>${esc(t("ws_hiw_states"))}</h2></div><ol class="ws-statelist" data-order="fixed" data-why="steps">${meaning}</ol>`)}
    ${reveal(`<div class="ws-split ws-cards2"><article class="ws-panel"><h2>${esc(t("ws_profile_trust_title"))}</h2><p>${esc(t("ws_profile_trust"))}</p></article>
    <article class="ws-panel"><h2>${esc(t("ws_profile_grow_title"))}</h2><p>${esc(t("ws_profile_grow"))}</p><p>${link("/solutions", esc(t("ws_sol_all")), "ws-ghost")}</p></article></div>`)}`;
}
/** The Solutions pages: the hub lists every kind of customer; each page lists the products that fit it, A to Z in the reader's
 *  language, with their marks, plain words and descriptions, and says every product is open to everyone. */
const solutionAt = (d: SiteData, path: string): SiteSolution | undefined => (d.solutions ?? []).find((x) => x.path === path);
const solProducts = (d: SiteData, sol: SiteSolution, lang: string): SiteProduct[] =>
  menuOrder(sol.families.map((f) => d.products.find((p) => p.family === f)).filter((p): p is SiteProduct => Boolean(p)).map((p) => ({ id: p.family, label: p.name, p })), lang).map((x) => x.p);
const solCard = (L: SiteLook, p: SiteProduct): string =>
  `<li class="ws-card ws-solcard" data-label="${esc(p.name)}">${link(pathOf(p) ?? p.page, `${nameBlock(L, p)}<span class="ws-soltext">${esc(aboutOf(nameOf(p), L.t))}</span>`)}</li>`;
export function solutionsHtml(d: SiteData, L: SiteLook): string {
  const t = L.t, list = menuOrder((d.solutions ?? []).map((x) => ({ id: x.id, label: t(`ws_sol_${x.id}`), x })), L.lang).map((y) => y.x);
  const cards = list.map((x) => `<li class="ws-card ws-solcard" data-label="${esc(t(`ws_sol_${x.id}`))}">${link(x.path, `<strong class="ws-soltitle">${esc(t(`ws_sol_${x.id}`))}</strong><span class="ws-soltext">${esc(t(`ws_sol_${x.id}_lead`))}</span>`)}</li>`).join("");
  return `<section class="ws-hero ws-show"><div class="ws-glow" aria-hidden="true"></div><div class="ws-wrap"><div class="ws-herotext">${crumbs(L, [["/", t("ws_home")], ["/solutions", t("ws_solutions")]])}${eyebrow(L.emblem, t("ws_sol_eyebrow"))}<h1 class="ws-display">${esc(t("ws_sol_title"))}</h1>
    <p class="ws-lead">${esc(t("ws_sol_lead"))}</p></div></div></section>${reveal(`<ul class="ws-cards ws-solcards ws-solhub" data-order="alpha" data-find="off" data-menu="web:solutions">${cards}</ul><p class="ws-solopen">${esc(t("ws_sol_open"))}</p>${moreList(L, "web:solutions-more", [["/templates", t("ws_tp_nav")], ["/industries", t("ws_ind_nav")], ["/glossary", t("ws_gl_nav")], ["/tools", t("ws_tl_nav")], ["/pricing/compare", t("ws_pc_nav")], ["/comparisons", t("ws_cq_nav")], ["/availability", t("ws_av_nav")]])}`)}`;
}
/** Where each kind of customer goes next, beside every solution. */
const SOL_MORE: Record<string, [string, string][]> = { large_organisations: [["/enterprise", "ws_ct_ent"], ["/enterprise/integrations", "ws_in_nav"]], suppliers: [["/marketplace", "@market"], ["/suppliers", "ws_su_nav"]],
  merchants: [["/marketplace", "@market"], ["/hardware", "ws_hw_nav"]], public_bodies: [["/enterprise", "ws_ct_ent"]] };
export function solutionHtml(d: SiteData, L: SiteLook, sol: SiteSolution): string {
  const t = L.t, list = solProducts(d, sol, L.lang);
  return `<section class="ws-hero ws-show"><div class="ws-glow" aria-hidden="true"></div><div class="ws-wrap"><div class="ws-herotext">${crumbs(L, [["/", t("ws_home")], ["/solutions", t("ws_solutions")], [sol.path, t(`ws_sol_${sol.id}`)]])}${eyebrow(L.emblem, t(`ws_sol_${sol.id}`))}<h1 class="ws-display">${esc(t(`ws_sol_${sol.id}_title`))}</h1>
    <p class="ws-lead">${esc(t(`ws_sol_${sol.id}_lead`))}</p><p class="ws-ctas">${link("/start", esc(t("ws_start")), "ws-primary ws-big")}${link("/pricing", esc(t("ws_see_pricing")), "ws-ghost ws-big")}</p></div></div></section>
    ${reveal(`<div class="ws-sechead"><h2>${esc(t("ws_sol_fit"))}</h2></div><ul class="ws-cards ws-solcards" data-order="alpha" data-find="off" data-menu="web:solution-${esc(sol.id)}">${list.map((p) => solCard(L, p)).join("")}</ul><p class="ws-solopen">${esc(t("ws_sol_open"))}</p>${saverPlace(L)}${moreList(L, "web:solution-more", [["/solutions", t("ws_sol_all")], ...(SOL_MORE[sol.id] ?? []).map(([p, k]) => [p, k.startsWith("@") ? nameById(k.slice(1)) ?? "" : t(k)] as [string, string])])}`)}`;
}
/** LynkSaver beside a list of products: one line, and the way to the plan mixer. */
const saverPlace = (L: SiteLook): string => (L.orbit ? `<div class="ob-beside"><p>${esc(L.t("sb_line"))}</p>${link("/pricing", esc(L.t("sb_mix")), "ws-ghost")}</div>` : "");
/** The page for an address. */
export function sitePageHtml(d: SiteData, L: SiteLook, path: string): string {
  if (path === "/") return homeHtml(d, L);
  if (path === "/pricing") return pricingHtml(d, L);
  if (path === "/motion") return motionHtml(d, L);
  if (path === "/payments") return paymentsHtml(d, L);
  if (path === "/legal/cookies") return cookiesHtml(d, L);
  if (path === "/names") return namesPageHtml(L);
  if (path === "/solutions") return solutionsHtml(d, L);
  if (path === "/how-it-works") return howItWorksHtml(d, L);
  if (path === "/faq") return faqHtml(d, L);
  if (path === "/start") return startHtml(d, L);
  if (path === "/download") return downloadHtml(d, L);
  if (path === "/about") return aboutHtml(d, L);
  if (path === "/about/facts") return factsHtml(d, L);
  if (path === "/comparisons" || d.comparisons?.pages.some((p) => p.path === path)) return comparisonsHtml(d, L, path);
  if (path === "/assistant/quality") return assistQualityHtml(d, L);
  if (path === "/hardware") return hardwareHtml(d, L);
  if (path === "/download/driver") return driverHtml(d, L);
  if (path === "/brand") return brandHtml(d, L);
  if (path === "/roadmap") return roadmapHtml(d, L);
  if (DEV.some((v) => v.path === path)) return devHtml(d, L, path);
  if (BIZ.some((b) => b.path === path)) return bizHtml(d, L, path);
  if (path === "/trust") return trustHtml(d, L);
  if (path === "/trust/security") return trustSecurityHtml(d, L);
  if (path === "/trust/disclosure") return trustDisclosureHtml(d, L);
  if (path === "/ads/policy") return adPolicyHtml(d, L);
  if (path === "/hardware/check") return deviceCheckHtml(d, L);
  if (path === "/verify") return verifyPageHtml(d, L);
  if (path === "/check/coverage") return checkCoverageHtml(d, L);
  if (path === "/map/coverage") return mapCoverageHtml(d, L);
  if (path === "/hardware/guides") return guidesHtml(d, L);
  if (path === "/hardware/order") return orderHtml(d, L);
  if (path === "/hardware/works-with") return worksWithHtml(d, L);
  if (path === "/search") return searchHtml(d, L);
  if (path === "/tools") return toolsHtml(d, L);
  if (path === "/templates") return templatesHtml(d, L);
  const tpl = (d.templates ?? []).find((x) => x.path === path);
  if (tpl) return templateHtml(d, L, tpl);
  if (path === "/industries") return industriesHtml(d, L);
  const ind = path.startsWith("/industries/") ? (d.industries ?? []).find((x) => path === `/industries/${x.id}`) : undefined;
  if (ind) return industryHtml(d, L, ind);
  if (path === "/glossary") return glossaryHtml(d, L);
  const term = termAt(d, path);
  if (term) return termHtml(d, L, term);
  const tool = (d.tools ?? []).find((x) => x.path === path);
  if (tool) return toolPageHtml(d, L, tool);
  if (path === "/availability") return availabilityHtml(d, L);
  if (path === "/pricing/compare") return compareProductsHtml(d, L);
  const priced = pricingProduct(d, path), feat = featureAt(d, path);
  if (priced) return productPricingHtml(d, L, priced);
  if (feat) return featurePageHtml(d, L, feat.p, feat.key);
  if (path.startsWith("/voting/")) return votePageHtml(d, L, path);
  if (path === "/marketplace") return marketHtml(d, L);
  if (path === "/marketplace/delivery") return deliveryHtml(d, L);
  if (path === "/contact") return contactHtml(d, L);
  if (path === "/support") return supportHtml(d, L);
  if (path === "/safety") return safetyHtml(d, L);
  if (path === "/newsroom") return newsroomHtml(d, L);
  if (path === "/investors") return investorsHtml(d, L);
  if (path === "/careers") return careersHtml(d, L);
  const sol = solutionAt(d, path);
  if (sol) return solutionHtml(d, L, sol);
  const p = productAt(d, path);
  if (p) return productHtml(d, L, p);
  const st = statusOf(d, path);
  return st === 410 ? goneHtml(L, path) : st === 404 ? notFoundHtml(L, path) : laterHtml(L, path);
}
/** The skeleton shape of each page while it waits (ts/src/placeholder.ts). */
export const shapeOf = (path: string): string => (path === "/pricing" || path.startsWith("/pricing/") || path.endsWith("/pricing") || path === "/legal/cookies" ? "table" : path === "/" || path === "/motion" || path.startsWith("/solutions") || path.startsWith("/industries") || path === "/templates" ? "cards" : "record");

/** The title of a page in the reader's language: a product page leads with its name and plain word (catalog/search.v1.json names). */
export function titleOf(d: SiteData, path: string, t: T): string {
  if (path === "/search") return t("action_search");
  const p = productAt(d, path);
  if (p) { const plain = plainOf(nameOf(p), t); return plain ? `${p.name}: ${plain}` : p.name; }
  const pr = pricingProduct(d, path), ft = featureAt(d, path);
  if (pr) return t("ws_pp_title", { name: pr.name });
  if (ft) return `${featureLabel(ft.key, t)}: ${ft.p.name}`;
  const tm = termAt(d, path);
  if (tm) return t(`ws_gl_${tm.id}`);
  const doc = d.docs?.(path, t);
  if (doc) return doc.title;
  const pg = pageAt(d, path);
  return pg ? t(pg.title_key) : "LynkOmni";
}
export function descriptionOf(d: SiteData, path: string, t: T): string {
  const p = productAt(d, path);
  if (p) return aboutOf(nameOf(p), t);
  const pr = pricingProduct(d, path), ft = featureAt(d, path);
  if (pr) return t("ws_pp_lead", { name: pr.name });
  const tm = termAt(d, path);
  if (tm) return t(`ws_gl_${tm.id}_is`);
  if (ft) return t("ws_ft_lead", { name: ft.p.name, plain: plainOf(nameOf(ft.p), t) });
  const doc = d.docs?.(path, t);
  if (doc) return doc.about;
  const pg = pageAt(d, path);
  return pg ? t(pg.description_key) : "";
}
/** Structured data for search engines: the organisation on the home page; a product with one offer per plan (whole cents written as
 *  a price); nothing else is claimed. */
export function pageData(d: SiteData, path: string, t: T): Record<string, unknown> | null {
  const p = productAt(d, path) ?? pricingProduct(d, path);
  if (p) return { "@context": "https://schema.org", "@type": "Product", name: p.name, description: aboutOf(nameOf(p), t), brand: { "@type": "Brand", name: "LynkOmni" },
    offers: p.tiers.map((tier, i) => ({ "@type": "Offer", name: t(`ws_tier_${tier}`), price: ((p.cents[i] ?? 0) / 100).toFixed(2), priceCurrency: "USD", url: `${SITE_ORIGIN}${p.page}` })) };
  if (path === "/glossary") return { "@context": "https://schema.org", "@type": "DefinedTermSet", name: t("ws_gl_nav"), hasDefinedTerm: (d.glossary ?? []).map((x) => ({ "@type": "DefinedTerm", name: t(`ws_gl_${x.id}`), description: t(`ws_gl_${x.id}_is`) })) };
  if (path === "/faq") return { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: FAQ.map(([q, a]) => ({ "@type": "Question", name: t(`ws_faq_q_${q}`), acceptedAnswer: { "@type": "Answer", text: t(a) } })) };
  if (path === "/about/facts" && d.company) return { "@context": "https://schema.org", "@type": "AboutPage", name: t("ws_fx_title"), url: `${SITE_ORIGIN}/about/facts`, mainEntity: { "@type": "Organization", name: "LynkOmni", url: SITE_ORIGIN, description: t("ws_ab_def"), slogan: t("ws_tagline"),
    parentOrganization: { "@type": "Organization", name: d.company.made_by, foundingDate: String(d.company.founded), founder: { "@type": "Person", name: d.company.founder }, address: { "@type": "PostalAddress", addressLocality: d.company.city, addressCountry: d.company.country } } } };
  if (path === "/") return { "@context": "https://schema.org", "@type": "Organization", name: "LynkOmni", url: SITE_ORIGIN, parentOrganization: { "@type": "Organization", name: "CruxOmni Group" } };
  return null;
}
/** Everything a search engine reads from a page: title, description, canonical address, the number of language versions and the
 *  page data. The served page writes them as head tags with ts/src/pagehead.ts pageHead (title and description from here). */
export function pageFacts(d: SiteData, path: string, lang: string, t: T): { title: string; description: string; canonical: string; langs: number; data: Record<string, unknown> | null } {
  const pg = pageAt(d, path) ?? { url: `${SITE_ORIGIN}${path}`, kind: "page", title_key: "", description_key: "", breadcrumb: ["/"], langs: "all" as const };
  return { title: titleOf(d, path, t), description: descriptionOf(d, path, t), canonical: addressIn(termAt(d, path) ? `${SITE_ORIGIN}/glossary` : pg.url, lang), langs: pg.langs === "all" ? d.counts.packs : pg.langs.length, data: pageData(d, path, t) };
}
