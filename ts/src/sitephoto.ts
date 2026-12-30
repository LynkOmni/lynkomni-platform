/** The picture resizer of the website's free tools: a picture is opened, made the right size for its place (catalog/branding.v1.json) or a
 *  width the person types, and saved, all on their own device. It is drawn again from its points, so where and with what it was taken
 *  is gone; nothing is sent or kept. */
import { BRANDING } from "./branding.generated.js";
import { noticeHtml } from "./errorbox.js";
import { pictureHtml } from "./placeholder.js";
type T = (k: string, v?: Record<string, string | number>) => string;
const spEsc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
export const PHOTO_USES = ["product_photo", "logo", "cover", "avatar", "own"] as const;
export type PhotoUse = (typeof PHOTO_USES)[number];
export const PHOTO_MAX_WIDTH = 6000;
const SP_WORD: Record<PhotoUse, string> = { product_photo: "ws_tl_photo_product", logo: "bd_logo", cover: "bd_cover", avatar: "bd_me", own: "ws_tl_photo_own" };
/** The size a picture gets and the part of it that is kept: a logo is shown whole, every other place takes its middle; never made bigger than it is. */
export function photoPlan(w: number, h: number, use: PhotoUse, width: number): { w: number; h: number; sx: number; sy: number; sw: number; sh: number } {
  const best = use === "own" ? null : (BRANDING.pictures.kinds as unknown as Record<string, { best: readonly number[] }>)[use]!.best;
  const bw = best ? best[0]! : width, bh = best ? best[1]! : Math.max(1, Math.round((h * width) / w));
  if (use === "own" || use === "logo") { const k = Math.min(1, bw / w, bh / h); return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)), sx: 0, sy: 0, sw: w, sh: h }; }
  const sw = Math.min(w, Math.round((h * bw) / bh)), sh = Math.min(h, Math.round((w * bh) / bw)), k = Math.min(1, bw / sw);
  return { w: Math.max(1, Math.round(sw * k)), h: Math.max(1, Math.round(sh * k)), sx: Math.floor((w - sw) / 2), sy: Math.floor((h - sh) / 2), sw, sh };
}
export class SitePhoto {
  use: PhotoUse = "product_photo"; width = ""; bad = ""; private img: HTMLImageElement | null = null; private was = 0; private name = "";
  out: { src: string; w: number; h: number; bytes: number } | null = null;
  constructor(private redraw: () => void) {}
  pick(f: File | undefined): void {
    if (!f) return; this.bad = ""; this.out = null; this.img = null;
    if (!["image/png", "image/jpeg", "image/webp"].includes(f.type) || f.size > 40_000_000) { this.bad = "file"; this.redraw(); return; }
    const read = new FileReader(), img = new Image(); this.was = f.size; this.name = f.name.replace(/\.[^.]*$/, "").replace(/[^\p{L}\p{N}_-]+/gu, "-").slice(0, 60) || "picture";
    img.onload = () => { this.img = img; this.make(); }; img.onerror = () => { this.bad = "file"; this.redraw(); }; read.onload = () => { img.src = String(read.result); }; read.readAsDataURL(f);   // the safe page policy opens a picture only from the page itself
  }
  make(): void {
    const img = this.img; this.bad = ""; this.out = null; if (!img) { this.redraw(); return; }
    const n = /^\d{1,4}$/.test(this.width.trim()) ? Number(this.width) : 0; if (this.use === "own" && (n < 16 || n > PHOTO_MAX_WIDTH)) { this.bad = "width"; this.redraw(); return; }
    const p = photoPlan(img.naturalWidth, img.naturalHeight, this.use, n), c = document.createElement("canvas"); c.width = p.w; c.height = p.h; const g = c.getContext("2d"); if (!g) return;
    g.imageSmoothingQuality = "high"; g.drawImage(img, p.sx, p.sy, p.sw, p.sh, 0, 0, p.w, p.h);
    const src = c.toDataURL("image/webp", .86), body = src.slice(src.indexOf(",") + 1); this.out = { src, w: p.w, h: p.h, bytes: Math.floor((body.length * 3) / 4) }; this.redraw();
  }
  set(use: string): void { if ((PHOTO_USES as readonly string[]).includes(use)) { this.use = use as PhotoUse; this.make(); } }
  html(t: T, locale: string): string {
    const kb = (n: number): string => { try { return new Intl.NumberFormat(locale, { style: "unit", unit: "kilobyte", maximumFractionDigits: 0 }).format(Math.max(1, Math.round(n / 1000))); } catch { return `${Math.round(n / 1000)} kB`; } };
    const say = !this.bad ? "" : noticeHtml(t, this.bad === "width" ? { level: "error", field: "wsPhotoW", text: `${t("ws_tl_photo_width")}: ${t("ws_tl_bad")}`, how: t("ws_tl_range", { min: 16, max: PHOTO_MAX_WIDTH }) } : { level: "error", field: "wsPhoto", text: t("bd_why_not_a_picture"), how: t("bd_fix_picture") });
    const o = this.out, i = this.img, ext = o?.src.startsWith("data:image/webp") ? "webp" : "png";
    const done = o && i ? `<div class="ws-photo" role="status"><div class="ws-photopic">${pictureHtml(o.src, t("ws_tl_photo_nav"), `${o.w} / ${o.h}`)}</div><dl class="pl-one ws-tlout"><div><dt>${spEsc(t("ws_tl_was"))}</dt><dd><bdi dir="ltr">${i.naturalWidth} × ${i.naturalHeight}</bdi><br><bdi>${spEsc(kb(this.was))}</bdi></dd></div><div><dt>${spEsc(t("ws_tl_now"))}</dt><dd><bdi dir="ltr">${o.w} × ${o.h}</bdi><br><bdi>${spEsc(kb(o.bytes))}</bdi></dd></div></dl><p><a class="ws-ghost" download="${spEsc(this.name)}-${o.w}x${o.h}.${ext}" href="${o.src}">${spEsc(t("ws_tl_photo_save"))}</a></p></div>` : "";
    return `<p class="ws-photobtn"><input class="bd-file" type="file" id="wsPhoto" data-photo accept="image/png,image/jpeg,image/webp"><label class="ws-primary" for="wsPhoto">${spEsc(t(i ? "bd_change" : "bd_add"))}</label></p><div class="ws-tlfields"><label class="field" for="wsPhotoUse"><span>${spEsc(t("ws_tl_photo_use"))}</span><select id="wsPhotoUse" data-photo-use data-order="fixed" data-why="most_used">${PHOTO_USES.map((u) => `<option value="${u}"${u === this.use ? " selected" : ""}>${spEsc(t(SP_WORD[u]))}</option>`).join("")}</select></label>${this.use === "own" ? `<label class="field" for="wsPhotoW"><span>${spEsc(t("ws_tl_photo_width"))}</span><input type="text" id="wsPhotoW" inputmode="numeric" dir="ltr" data-photo-width value="${spEsc(this.width)}" placeholder="1200" autocomplete="off"></label>` : ""}</div>${say}${done}`;
  }
}
