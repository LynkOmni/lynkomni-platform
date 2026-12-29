/** LynkMarket's search with a picture, on screen (section 7; blueprint 104.6): the picture is read on the person's own device, never sent
 *  and never kept. A product's barcode finds exactly that product, a LynkOmni code opens its page, and otherwise the items that look most
 *  like it are shown as a likeness (catalog/market.v1.json picture). Words: web/market (prefix mk_q_). */
import { MARKET } from "./market.generated.js";
import { mkFind, mkFindable, mkProductCode, mkShown } from "./market.js";
import type { MkListing } from "./market.js";
import { readBar } from "./barread.js";
import { readQr } from "./qrread.js";
import { plAlike, plLook } from "./picturelook.js";
import type { PlLook, PlPicture } from "./picturelook.js";
import { noticeHtml } from "./errorbox.js";
import { pictureHtml } from "./placeholder.js";

/** What was read in a picture: a product's number, the text of a LynkOmni code, or only what it looks like. */
export interface MlRead { src: string; code: string | null; link: string | null; look: PlLook | null }
/** Reads one picture already in memory: the surest first. */
export function mlOf(p: PlPicture, src: string): MlRead {
  const code = mkProductCode(readBar(p)), link = code ? null : readQr(p); return { src, code, link, look: code || link ? null : plLook(p) };
}
/** Reads a chosen file on the device; null when it is not a picture that can be opened. */
export function mlFile(file: Blob, done: (r: MlRead | null) => void): void {
  const r = new FileReader(); r.onerror = () => done(null);
  r.onload = () => {
    const img = new Image(); img.onerror = () => done(null);
    img.onload = () => {
      const k = Math.min(1, MARKET.picture.read_side / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement("canvas"), g = c.getContext("2d");
      c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k)); if (!g) { done(null); return; }
      g.fillStyle = "white"; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      done(mlOf({ data: g.getImageData(0, 0, c.width, c.height).data, width: c.width, height: c.height }, String(r.result)));
    };
    img.src = String(r.result);                                              // a page only draws pictures from data addresses
  };
  r.readAsDataURL(file);
}
/** The items a picture finds: `same` is exactly this product, `alike` is a likeness; `listing` is the one a LynkOmni code names. */
export function mlFind(r: MlRead, listings: readonly MkListing[]): { how: "same" | "alike" | "no_code" | "none"; ids: string[] } {
  if (r.code) { const ids = mkFind(listings, r.code).ids; return { how: ids.length ? "same" : "no_code", ids }; }
  if (r.link) { const at = r.link.toUpperCase(), x = listings.find((y) => mkShown(y) && at.includes(y.id)); return x ? { how: "same", ids: [x.id] } : { how: "none", ids: [] }; }
  const ids = plAlike(r.look, listings, mkFindable); return { how: ids.length ? "alike" : "none", ids };
}
export interface MlLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; icon: (id: string) => string; btn: { primary: string; secondary: string } }
export function mlHtml(r: MlRead | null, bad: boolean, listings: readonly MkListing[], card: (x: MkListing) => string, o: MlLook): string {
  const { t, esc } = o, f = r ? mlFind(r, listings) : null, how = f ? { same: "mk_q_same", alike: "mk_q_alike", no_code: "mk_q_nocode", none: "mk_q_none" }[f.how] : "";
  const pick = `<div class="bd-acts"><input class="bd-file" id="mkPic" type="file" accept="image/png,image/jpeg,image/webp" data-file="mk:look"><label class="${r ? o.btn.secondary : o.btn.primary} bd-upload" for="mkPic">${o.icon("ui-plus")}<span>${esc(t("mk_q_pick"))}</span></label></div>`;
  return `<h1>${esc(t("mk_q_title"))}</h1>${bad ? noticeHtml(t, { level: "error", text: t("mk_q_bad"), how: t("mk_q_pick") }) : ""}${r ? `<div class="mk-mine">${pictureHtml(r.src, t("mk_q_mine"), "1 / 1")}</div>` : ""}${pick}<p class="mk-note">${esc(t("mk_q_note"))}</p>${f ? `<section class="mk-help-out" role="status">${f.ids.length ? `<h2>${esc(t(how))}</h2><ul class="mk-list" data-order="fixed" data-why="most_used">${f.ids.map((id) => card(listings.find((x) => x.id === id)!)).join("")}</ul>` : noticeHtml(t, { level: "info", text: t(how), how: t("mk_q_none_how") })}</section>` : ""}`;
}
