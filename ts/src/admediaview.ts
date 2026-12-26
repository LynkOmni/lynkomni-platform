/** How an advert's photo, video cover or cards are drawn (LynkAds; build section 12), everywhere: the advertiser's page, the person who
 *  looks, and the shared advert slot (ts/src/ads.ts takes what this draws as its art). Words adp_ (web/advert); styles web/shell/admedia.css. */
import { adCut, adShown } from "./admedia.js";
import type { AdFile, AdMedia, AdShape } from "./admedia.js";

export const STU_SHAPE: Readonly<Record<AdShape, string>> = { square: "adp_sh_square", card: "adp_sh_card", wide: "adp_sh_wide", tall: "adp_sh_tall", banner: "adp_sh_banner" };

/** A product of the shop as an advert shows it: its name and price come from the shop, never typed again. left: null when it is not counted. */
export interface AdGood { id: string; name: string; price: string; left: number | null }

/** The part of a photo a place shows, drawn from the whole photo: nothing is cut away from the file itself. */
export function adPictureHtml(esc: (s: string) => string, f: AdFile, shape: AdShape): string {
  if (!f.src) return "";
  const [x, y, w, h] = adCut(shape, f.w, f.h, f.crop[shape]).box;
  return `<svg class="ad-pic" data-shape="${esc(shape)}" viewBox="${x} ${y} ${w} ${h}" ${f.alt.trim() ? `role="img" aria-label="${esc(f.alt.trim())}"` : `aria-hidden="true"`}><image href="${esc(f.src)}" x="0" y="0" width="${f.w}" height="${f.h}" preserveAspectRatio="none"/></svg>`;
}
/** An advert as a screen shows it, with its photo, cover or cards. */
export function adMediaHtml(L: { esc: (s: string) => string }, m: AdMedia | null, shape: AdShape, goods: readonly AdGood[] = []): string {
  if (!m || !m.files.length) return "";
  if (m.format === "cards") return `<ul class="ad-cards">${m.files.map((f) => `<li>${adPictureHtml(L.esc, f, "square")}<span dir="auto" data-names="off">${L.esc(f.words ?? "")}</span></li>`).join("")}</ul>`;
  const f = m.format === "video" ? m.cover : m.files[0]!;
  const pic = f ? `<div class="ad-frame">${adPictureHtml(L.esc, f, shape)}${m.format === "video" ? `<span class="ad-play" aria-hidden="true"></span>` : ""}</div>` : "";
  if (m.format !== "collection") return pic;
  const stock = Object.fromEntries(goods.map((g) => [g.id, g.left ?? 1])), show = adShown(m, stock, false).products.flatMap((id) => goods.filter((g) => g.id === id));
  return `${pic}${show.length ? `<ul class="ad-goods">${show.map((g) => `<li><span dir="auto" data-names="off">${L.esc(g.name)}</span><strong>${L.esc(g.price)}</strong></li>`).join("")}</ul>` : ""}`;
}
