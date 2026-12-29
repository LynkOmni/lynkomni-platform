/** How an advert's photo, video cover or cards are drawn (LynkAds; build section 12), everywhere: the advertiser's page, the person who
 *  looks, and the shared advert slot (ts/src/ads.ts takes what this draws as its art). Words adp_ (web/advert); styles web/shell/admedia.css. */
import { AD_CLEAR, adMarkSeen, adPlace } from "./adcut.js";
import type { AdPlaced } from "./adcut.js";
import { adCut, adShown } from "./admedia.js";
import type { AdFile, AdMedia, AdShape } from "./admedia.js";

export const STU_SHAPE: Readonly<Record<AdShape, string>> = { square: "adp_sh_square", card: "adp_sh_card", wide: "adp_sh_wide", tall: "adp_sh_tall", banner: "adp_sh_banner" };

/** A product of the shop as an advert shows it: its name and price come from the shop, never typed again. left: null when it is not counted. */
export interface AdGood { id: string; name: string; price: string; left: number | null; /** in cents, where the page knows it */ cents?: number; photo?: boolean }

const STU_FORM: Readonly<Record<AdShape, string>> = { square: "sq", card: "p45", wide: "w", tall: "v", banner: "b31" };
/** What a shape shows of a file: as its owner moved it, else around what must stay. */
export function adPlacedAs(f: AdFile, shape: AdShape, outside = false): AdPlaced { const c = f.crop[shape]; if (f.keep?.length && !c) return adPlace(STU_FORM[shape], f.w, f.h, f.keep, outside); const x = adCut(shape, f.w, f.h, c); return { how: "cut", box: x.box, fine: x.ok }; }
export const adMarksCut = (f: AdFile, shape: AdShape, outside = false): boolean => (f.keep ?? []).some((k) => !adMarkSeen(adPlacedAs(f, shape, outside), k));

/** The part of a photo a place shows, drawn from the whole photo: nothing is cut away from the file itself. */
export function adPictureHtml(esc: (s: string) => string, f: AdFile, shape: AdShape, clear = false, outside = clear): string {
  if (!f.src) return "";
  const p = adPlacedAs(f, shape, outside), say = f.alt.trim() ? `role="img" aria-label="${esc(f.alt.trim())}"` : `aria-hidden="true"`;
  const shade = (x: number, y: number, w: number, h: number): string => { const c = clear ? AD_CLEAR[STU_FORM[shape]] : undefined; return c ? `<rect class="ad-shade" x="${x}" y="${y}" width="${w}" height="${(h * c[0]) / 100}"/><rect class="ad-shade" x="${x}" y="${y + (h * (100 - c[1])) / 100}" width="${w}" height="${(h * c[1]) / 100}"/>` : ""; };
  if (p.how === "whole") return `<svg class="ad-pic" data-shape="${esc(shape)}" viewBox="0 0 ${p.on![0]} ${p.on![1]}" ${say}><rect class="ad-ground" width="100%" height="100%"/><image href="${esc(f.src)}" x="${p.box[0]}" y="${p.box[1]}" width="${p.box[2]}" height="${p.box[3]}" preserveAspectRatio="none"/>${shade(0, 0, p.on![0], p.on![1])}</svg>`;
  const [x, y, w, h] = p.box;
  if (clear && AD_CLEAR[STU_FORM[shape]]) return `<svg class="ad-pic" data-shape="${esc(shape)}" viewBox="${x} ${y} ${w} ${h}" ${say}><image href="${esc(f.src)}" x="0" y="0" width="${f.w}" height="${f.h}" preserveAspectRatio="none"/>${shade(x, y, w, h)}</svg>`;
  return `<svg class="ad-pic" data-shape="${esc(shape)}" viewBox="${x} ${y} ${w} ${h}" ${f.alt.trim() ? `role="img" aria-label="${esc(f.alt.trim())}"` : `aria-hidden="true"`}><image href="${esc(f.src)}" x="0" y="0" width="${f.w}" height="${f.h}" preserveAspectRatio="none"/></svg>`;
}
/** An advert as a screen shows it, with its photo, cover or cards. */
export function adMediaHtml(L: { esc: (s: string) => string }, m: AdMedia | null, shape: AdShape, goods: readonly AdGood[] = [], outside = false): string {
  if (!m || !m.files.length) return "";
  if (m.format === "cards") return `<ul class="ad-cards">${m.files.map((f) => `<li>${adPictureHtml(L.esc, f, "square")}<span dir="auto" data-names="off">${L.esc(f.words ?? "")}</span></li>`).join("")}</ul>`;
  const f = m.format === "video" ? m.cover : m.files[0]!;
  const pic = f ? `<div class="ad-frame">${adPictureHtml(L.esc, f, shape, false, outside)}${m.format === "video" ? `<span class="ad-play" aria-hidden="true"></span>` : ""}</div>` : "";
  if (m.format !== "collection") return pic;
  const stock = Object.fromEntries(goods.map((g) => [g.id, g.left ?? 1])), show = adShown(m, stock, false).products.flatMap((id) => goods.filter((g) => g.id === id));
  return `${pic}${show.length ? `<ul class="ad-goods">${show.map((g) => `<li><span dir="auto" data-names="off">${L.esc(g.name)}</span><strong>${L.esc(g.price)}</strong></li>`).join("")}</ul>` : ""}`;
}
