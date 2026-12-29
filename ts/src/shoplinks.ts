/** A shop's links page (build section 7, row 71.9): one page with the shop, its chat, the way there and its own links, from A to Z. Rules:
 *  catalog/market.v1.json links; the Python reference is core/market.py (contract/vectors/market.v1.json); the cloud
 *  (services/market_pages.py) alone keeps a link and counts, as a total and never who. Words: web/market. Styles: web/shell/shoplinks.css. */
import { MARKET } from "./market.generated.js";
import { classifyLink } from "./outlink.js";

export interface SlLink { id: string; name: string; url: string; /** How often it was opened lately; null while it is too few to say. */ opened?: number | null }
export type SlWhy = "full" | "name" | "address";
/** An address as it is kept: with https:// when nothing stood before the site's name. */
export const slAddress = (text: string): string => { const x = text.trim(); return !x || x.includes("://") || x.startsWith("//") || /^[a-zA-Z][a-zA-Z0-9+.-]*:(?!\d)/.test(x) ? x : `https://${x}`; };
const slFold = (s: string): string => s.toLowerCase().replace(/ß/g, "ss");
export function slProblem(held: readonly string[], name: string, address: string): SlWhy | null {
  const R = MARKET.links; if (held.length >= R.most) return "full";
  const n = name.trim(), long = [...n].length; if (long < 1 || long > R.name_longest || held.some((h) => slFold(h) === slFold(n))) return "name";
  const x = slAddress(address), c = classifyLink(x);
  return x.slice(0, 8).toLowerCase() === "https://" && [...x].length <= R.address_longest && !/\s/.test(x) && c.ok && !c.look_alike && (c.inside ? (R.inside as readonly string[]).includes(c.host) : c.host.includes(".")) ? null : "address";
}
export interface SlLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; icon: (id: string) => string; link: (href: string, label: string) => string }
/** What anybody sees. The site each own link leads to stands under it, so nobody is surprised. */
export function slPageHtml(shop: { name: string; handle: string; avatarHtml: string; links: readonly SlLink[] }, act: string, o: SlLook): string {
  const { t, esc } = o, at = `https://shop.lynkomni.com/${shop.handle}`;
  const own = shop.links.map((x) => { const c = classifyLink(x.url); return `<li data-link="${esc(x.id)}">${o.link(x.url, x.name)}<bdi class="sl-site" dir="ltr">${esc(c.shown || c.host)}</bdi></li>`; }).join("");
  return `<section class="sl"><header>${shop.avatarHtml}<h1>${esc(shop.name)}</h1><p class="mk-sub" dir="ltr">@${esc(shop.handle)}</p></header><button type="button" class="primary sl-go" data-act="${esc(act)}">${o.icon("ui-cart")}<span>${esc(t("mk_visit"))}</span></button>
    <ul class="sl-list" role="list" data-order="fixed" data-why="most_used"><li>${o.link(`${at}/chat`, t("mk_l_chat"))}</li><li>${o.link(`${at}/map`, t("mk_directions"))}</li></ul>${own ? `<ul class="sl-list" role="list" data-order="alpha" data-label="a">${own}</ul>` : ""}</section>`;
}
