/**
 * The website lynkomni.com (build section 5; catalog/site.v1.json). Every page is drawn here, from the registers only: the pages and
 * their titles from catalog/search.v1.json, every product from catalog/products.v1.json with its Lynk name and plain word
 * (catalog/names.v1.json), its plans and prices from services/billing.py (whole US cents) and its availability from the provider
 * ledger. The same functions serve the website emulator and the built site; nothing on a page is typed by hand.
 * Pages are plain strings (no DOM), so a build step can write them as files; the head comes from ts/src/pagehead.ts.
 */
import { esc } from "./shell.js";
import type { SearchPage } from "./pagehead.js";
import { aboutOf, forFamily, nameLabel, plainOf } from "./names.js";

type T = (k: string, vars?: Record<string, string | number>) => string;
export interface SiteProduct { family: string; name: string; page: string; group: string; tiers: string[]; cents: number[]; gate: string | null; picture: { light: string; dark: string } }
export interface SiteGroup { id: string; label: string; families: string[] }
export interface SiteData { products: SiteProduct[]; groups: SiteGroup[]; pages: SearchPage[]; open: Record<string, string[]> }
export interface SiteLook { t: T; lang: string; dark: boolean; country: string; locale: string; logo: string; icon: (id: string) => string; menu: boolean; notified: string[] }

export const SITE_ORIGIN = "https://lynkomni.com";
/** The address of a website page in one language: the language is its first step (/fr/pricing); English has none. The same rule
 *  as ts/src/pagehead.ts langUrl, which writes the served page's head; the website itself carries no head tags. */
export function addressIn(url: string, lang: string): string {
  const u = new URL(url);
  return lang === "en" ? u.href : `${u.origin}/${lang}${u.pathname === "/" ? "" : u.pathname}`;
}
/** The path of a page on the website, or null for a product that lives on its own host (built in its own section). */
export const pathOf = (p: SiteProduct): string | null => (p.page.startsWith("/") ? p.page : null);
export const productAt = (d: SiteData, path: string): SiteProduct | undefined => d.products.find((p) => p.page === path);
export const pageAt = (d: SiteData, path: string): SearchPage | undefined => d.pages.find((p) => new URL(p.url).pathname === path);
/** The Lynk name that carries a product's plain word and description (LynkMotion's three products share one name). */
export const nameOf = (p: SiteProduct): string => forFamily(p.family) ?? p.name;
/** True when the product works in this country: every product without a gate, and a regulated one once its partner is signed. */
export const isOpen = (d: SiteData, p: SiteProduct, country: string): boolean => !p.gate || (d.open[country] ?? []).includes(p.gate);

/** A price from whole cents, in the reader's own number format (US dollars: the person's own currency shows when they pay). */
export function usd(cents: number, locale: string): string {
  try { return new Intl.NumberFormat(locale, { style: "currency", currency: "USD", minimumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100); }
  catch { return `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`; }
}
const priceText = (L: SiteLook, cents: number): string => (cents === 0 ? L.t("ws_tier_free") : L.t("ws_month", { price: usd(cents, L.locale) }));
const link = (path: string, inner: string, cls = "", label = ""): string => `<a href="${esc(path)}" data-go="${esc(path)}"${cls ? ` class="${cls}"` : ""}${label ? ` aria-label="${esc(label)}"` : ""}>${inner}</a>`;

/** The header (catalog/navigation.v1.json header.website): Skip to content, the logo home, Products with every product in its group,
 *  Solutions, Pricing, Developers, country and language, Open LynkOmni. On a phone the menu folds behind one button. */
export function siteHeaderHtml(d: SiteData, L: SiteLook): string {
  const t = L.t;
  const groups = d.groups.map((g) => `<section class="ws-mgroup"><h3>${esc(t(`ws_g_${g.id}`))}</h3><ul>${g.families.map((f) => d.products.find((p) => p.family === f)).filter((p): p is SiteProduct => Boolean(p))
    .map((p) => `<li>${link(pathOf(p) ?? p.page, `${esc(p.name)} <span class="ws-plain">${esc(plainOf(nameOf(p), t))}</span>`)}</li>`).join("")}</ul></section>`).join("");
  return `<a class="ws-skip" href="#main">${esc(t("ws_skip"))}</a><header class="ws-head"><div class="ws-bar">${link("/", L.logo, "ws-logo", `LynkOmni: ${t("ws_home")}`)}
    <button type="button" class="ws-menubtn" data-act="site:menu" aria-expanded="${L.menu}" aria-controls="wsMenu">${L.icon("ui-menu")}<span>${esc(t(L.menu ? "ws_close" : "ws_menu"))}</span></button>
    <nav class="ws-nav${L.menu ? " open" : ""}" id="wsMenu" aria-label="${esc(t("ws_products"))}"><details class="ws-products"><summary>${esc(t("ws_products"))}</summary><div class="ws-mega">${groups}</div></details>
    ${link("/solutions", esc(t("ws_solutions")))}${link("/pricing", esc(t("ws_pricing")))}${link("/developers", esc(t("ws_developers")))}</nav>
    <div class="ws-tools"><button type="button" class="ws-ghost" data-act="site:globe" aria-label="${esc(t("ws_country_lang"))}">${L.icon("ui-globe")}<span>${esc(L.country)} · ${esc(L.lang)}</span></button>
    <button type="button" class="ws-primary" data-act="site:app">${esc(t("ws_open"))}</button></div></div></header>`;
}

function crumbs(L: SiteLook, trail: [string, string][]): string {
  return `<nav class="ws-crumbs" aria-label="${esc(L.t("ws_crumbs"))}"><ol>${trail.map(([path, label], i) => `<li>${i === trail.length - 1 ? `<span aria-current="page">${esc(label)}</span>` : link(path, esc(label))}</li>`).join("")}</ol></nav>`;
}
const card = (L: SiteLook, p: SiteProduct): string =>
  `<li class="ws-card">${link(pathOf(p) ?? p.page, `<span class="ws-pic" aria-hidden="true">${L.dark ? p.picture.dark : p.picture.light}</span><strong>${esc(p.name)}</strong><span class="ws-plain">${esc(plainOf(nameOf(p), L.t))}</span>`)}</li>`;

/** The home page: the tag phrase, the plain line and every product in its menu group (company profile, blueprint 81.2). */
export function homeHtml(d: SiteData, L: SiteLook): string {
  const t = L.t;
  return `<section class="ws-hero"><h1>${esc(t("ws_tagline"))}</h1><p class="ws-lead">${esc(t("ws_plain_line"))}</p>
    <p class="ws-ctas">${link("/start", esc(t("ws_start")), "ws-primary")}${link("/pricing", esc(t("ws_pricing")), "ws-ghost")}</p></section>
    <h2 class="ws-h2">${esc(t("ws_explore"))}</h2>${d.groups.map((g) => `<section class="ws-group"><h3>${esc(t(`ws_g_${g.id}`))}</h3><ul class="ws-cards">${g.families
      .map((f) => d.products.find((p) => p.family === f)).filter((p): p is SiteProduct => Boolean(p)).map((p) => card(L, p)).join("")}</ul></section>`).join("")}`;
}

/** The plans of one product: each tier's name and its monthly price from billing (Free is always first). */
export function plansHtml(L: SiteLook, p: SiteProduct): string {
  return `<table class="ws-plans"><caption>${esc(L.t("ws_plans"))}</caption><tbody>${p.tiers.map((tier, i) =>
    `<tr><th scope="row">${esc(L.t(`ws_tier_${tier}`))}</th><td>${esc(priceText(L, p.cents[i] ?? 0))}</td></tr>`).join("")}</tbody></table>`;
}
/** A product page: its Lynk name with the plain word, the one-line description, its picture, whether it works in this country
 *  (otherwise "Coming to your country soon." with Notify me, told once) and its plans. */
export function productHtml(d: SiteData, L: SiteLook, p: SiteProduct): string {
  const t = L.t, nm = nameOf(p), open = isOpen(d, p, L.country);
  const parent = p.page.split("/").slice(0, -1).join("/");
  const trail: [string, string][] = [["/", t("ws_home")], ...(parent && pageAt(d, parent) ? [[parent, nm] as [string, string]] : []), [p.page, p.name]];
  const told = L.notified.includes(p.family);
  const cta = open ? `${link("/start", esc(t("ws_start")), "ws-primary")}`
    : `<p class="ws-soon" role="status">${L.icon("ui-info")}<span>${esc(t("ws_coming"))}</span></p>${told ? `<p class="ws-note" role="status">${esc(t("ws_notify_done"))}</p>` : `<button type="button" class="ws-ghost" data-act="site:notify:${esc(p.family)}">${esc(t("ws_notify"))}</button>`}`;
  return `${crumbs(L, trail)}<section class="ws-hero ws-product"><div><h1>${nameLabel(nm === p.name ? nm : p.name, t, "header")}</h1>
    ${nm !== p.name ? `<p class="ws-plainline">${esc(plainOf(nm, t))}</p>` : ""}<p class="ws-lead">${esc(aboutOf(nm, t))}</p><div class="ws-ctas">${cta}</div></div>
    <span class="ws-pic big" role="img" aria-label="${esc(p.name)}">${L.dark ? p.picture.dark : p.picture.light}</span></section>
    <section class="ws-section">${plansHtml(L, p)}<p class="ws-note">${esc(t("ws_usd"))}</p><p>${link("/pricing", esc(t("ws_compare")))}</p></section>`;
}
/** The LynkMotion page: its three products, for land, sea and air. */
export function motionHtml(d: SiteData, L: SiteLook): string {
  const list = d.products.filter((p) => p.page.startsWith("/motion/"));
  return `${crumbs(L, [["/", L.t("ws_home")], ["/motion", list[0] ? nameOf(list[0]) : ""]])}<section class="ws-hero"><h1>${nameLabel(list[0] ? nameOf(list[0]) : "", L.t, "header")}</h1>
    <p class="ws-lead">${esc(L.t("ws_motion_lead"))}</p></section><ul class="ws-cards">${list.map((p) => card(L, p)).join("")}</ul>`;
}
/** The pricing page: every product in its menu group with each plan's monthly price, all from billing. */
export function pricingHtml(d: SiteData, L: SiteLook): string {
  const t = L.t, cols = ["free", "plus", "pro", "max"];
  const row = (p: SiteProduct): string => `<tr><th scope="row">${link(pathOf(p) ?? p.page, `${esc(p.name)} <span class="ws-plain">${esc(plainOf(nameOf(p), t))}</span>`)}</th>${p.tiers.map((tier, i) =>
    `<td data-tier="${esc(t(`ws_tier_${tier}`))}">${p.tiers.length === 4 && tier !== cols[i] ? `<span class="ws-tiername">${esc(t(`ws_tier_${tier}`))}</span> ` : ""}${esc(priceText(L, p.cents[i] ?? 0))}</td>`).join("")}</tr>`;
  return `${crumbs(L, [["/", t("ws_home")], ["/pricing", t("ws_pricing")]])}<section class="ws-hero"><h1>${esc(t("ws_pricing"))}</h1><p class="ws-lead">${esc(t("ws_pricing_lead"))}</p><p class="ws-note">${esc(t("ws_usd"))}</p></section>
    ${d.groups.map((g) => `<section class="ws-section"><h2>${esc(t(`ws_g_${g.id}`))}</h2><table class="ws-price"><thead><tr><th scope="col">${esc(t("ws_product"))}</th>${cols.map((c) => `<th scope="col">${esc(t(`ws_tier_${c}`))}</th>`).join("")}</tr></thead><tbody>${g.families
      .map((f) => d.products.find((p) => p.family === f)).filter((p): p is SiteProduct => Boolean(p)).map(row).join("")}</tbody></table></section>`).join("")}`;
}
/** A page the build has not reached yet: said plainly, with the way home (never a placeholder text). */
export function laterHtml(L: SiteLook, path: string): string {
  return `${crumbs(L, [["/", L.t("ws_home")], [path, path]])}<section class="ws-hero"><p class="ws-soon" role="status">${L.icon("ui-info")}<span>${esc(L.t("ws_later"))}</span></p><p>${link("/", esc(L.t("ws_home")))}</p></section>`;
}
/** The page for an address: the home, pricing and LynkMotion pages, a product page, or the not-yet-built note. */
export function sitePageHtml(d: SiteData, L: SiteLook, path: string): string {
  if (path === "/") return homeHtml(d, L);
  if (path === "/pricing") return pricingHtml(d, L);
  if (path === "/motion") return motionHtml(d, L);
  const p = productAt(d, path);
  return p ? productHtml(d, L, p) : laterHtml(L, path);
}

/** The title of a page in the reader's language: a product page leads with its name and plain word (catalog/search.v1.json names). */
export function titleOf(d: SiteData, path: string, t: T): string {
  const p = productAt(d, path);
  if (p) { const plain = plainOf(nameOf(p), t); return plain ? `${p.name}: ${plain}` : p.name; }
  const pg = pageAt(d, path);
  return pg ? t(pg.title_key) : "LynkOmni";
}
export function descriptionOf(d: SiteData, path: string, t: T): string {
  const p = productAt(d, path);
  if (p) return aboutOf(nameOf(p), t);
  const pg = pageAt(d, path);
  return pg ? t(pg.description_key) : "";
}
/** Structured data for search engines: the organisation on the home page; a product with one offer per plan (whole cents read as
 *  a price, never a float carried in data); nothing else is claimed. */
export function pageData(d: SiteData, path: string, t: T): Record<string, unknown> | null {
  const p = productAt(d, path);
  if (p) return { "@context": "https://schema.org", "@type": "Product", name: p.name, description: aboutOf(nameOf(p), t), brand: { "@type": "Brand", name: "LynkOmni" },
    offers: p.tiers.map((tier, i) => ({ "@type": "Offer", name: t(`ws_tier_${tier}`), price: ((p.cents[i] ?? 0) / 100).toFixed(2), priceCurrency: "USD", url: `${SITE_ORIGIN}${p.page}` })) };
  if (path === "/") return { "@context": "https://schema.org", "@type": "Organization", name: "LynkOmni", url: SITE_ORIGIN, parentOrganization: { "@type": "Organization", name: "CruxOmni Group" } };
  return null;
}
/** Everything a search engine reads from a page: title, description, canonical address, the number of language versions and the
 *  page data. The served page writes them as head tags with ts/src/pagehead.ts pageHead (title and description from here). */
export function pageFacts(d: SiteData, path: string, lang: string, t: T): { title: string; description: string; canonical: string; langs: number; data: Record<string, unknown> | null } {
  const pg = pageAt(d, path) ?? { url: `${SITE_ORIGIN}${path}`, kind: "page", title_key: "", description_key: "", breadcrumb: ["/"], langs: "all" as const };
  return { title: titleOf(d, path, t), description: descriptionOf(d, path, t), canonical: addressIn(pg.url, lang), langs: pg.langs === "all" ? 38 : pg.langs.length, data: pageData(d, path, t) };
}
