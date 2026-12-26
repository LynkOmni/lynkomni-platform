/** Ready layouts in LynkAds Studio (ADS piece 13; improvements 10, 12, 68, 73 and 75): the shop's photo, words, a product's own price, an offer's own last day, its colours and
 *  its logo as a picture, a short video, every banner size or a flyer with its own code. All on the device; drawn only here on ts/src/adlayout.ts. Words adp_ly_. */
import { AD_LAYOUTS } from "./adlayouts.generated.js";
import { adFilmLength, adLayoutIds, adPaint } from "./adlayout.js";
import type { LayId, LayParts, LayPen, LayPictures } from "./adlayout.js";
import type { AdGood } from "./admediaview.js";
import { palette } from "./branding.js";
import { noticeHtml } from "./errorbox.js";
import { fileName, saveFile, zip } from "./outputs.js";
import { enhanceFields, pictureHtml } from "./placeholder.js";
import { qrMatrix } from "./qr.js";
import { tokens } from "./tokens.js";

export interface AlvLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; locale: string; btn: { primary: string; secondary: string } }
export interface AlvKit { brand: () => { name: string; colour: string; logo: string }; goods: () => readonly AdGood[]; offers: () => Readonly<Record<string, { name: string; last: number }>>; day: (d: number) => string; say: () => { head: string; text: string }; link: () => string; lang: () => string; rtl: () => boolean }
export interface AlvStudio { photos: () => string[]; /** a finished picture or video for the ad */ give: (what: "photo" | "video" | "cover", bytes: Uint8Array<ArrayBuffer>, type: string, w: number, h: number, words: string[]) => void }
/** Whether the page around the studio is read from right to left. */
export const adReadsRight = (): boolean => { const s = typeof document === "undefined" ? null : document.querySelector(".ad-studio"); return s ? getComputedStyle(s).direction === "rtl" : false; };
const ALV_NAME: Readonly<Record<LayId, string>> = { event: "adp_ly_event", new: "adp_ly_new", opening: "adp_ly_opening", sale: "adp_ly_sale", season: "adp_ly_season" };
const ALV_BAD: Readonly<Record<string, string>> = { head: "adp_o_head", text: "adp_words", price: "adp_ly_good", until: "adp_ly_offer", shop: "adp_name", tag: "adp_ly_title" };
type Img = { img: HTMLImageElement; w: number; h: number };
const alvLoad = (src: string): Promise<Img | null> => new Promise((ok) => { if (!src) { ok(null); return; } const i = new Image(); i.onload = () => { ok({ img: i, w: i.naturalWidth, h: i.naturalHeight }); }; i.onerror = () => { ok(null); }; i.src = src; });
const alvBytes = (c: HTMLCanvasElement, type: string, q = 0.9): Promise<Uint8Array<ArrayBuffer>> => new Promise((ok, no) => { c.toBlob((b) => { if (b) void b.arrayBuffer().then((x) => { ok(new Uint8Array(x)); }); else no(new Error("canvas")); }, type, q); });
const alvCanvas = (w: number, h: number): [HTMLCanvasElement, LayPen] => { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d") as unknown as LayPen]; };

export class AdLayoutPage {
  id: LayId | "" = ""; good = ""; offer = ""; colour = ""; busy = ""; bad: string[] = []; done = ""; shown = ""; private key = ""; private n = 0; private L: AlvLook | null = null;
  constructor(private s: AlvStudio, private k: () => AlvKit | null) {}
  private parts(qr = false): LayParts {
    const k = this.k()!, t = this.L!.t, g = k.goods().find((x) => x.id === this.good), o = k.offers()[this.offer], say = k.say(), link = k.link(); return { head: say.head.trim() || say.text.trim() || g?.name || "", text: say.head.trim() ? say.text.trim() : g && say.text.trim() ? g.name : "", price: g?.price ?? "", until: o ? t("adp_ly_until", { n: k.day(o.last) }) : "", tag: this.id && this.id !== "season" ? t(ALV_NAME[this.id]) : "", shop: k.brand().name, button: "", qr: qr && link ? qrMatrix(link)?.rows ?? null : null, rtl: k.rtl() };
  }
  /** A shop without a colour gets a quiet one, never LynkOmni's violet. */
  private colours() { const own = String((tokens.light as Record<string, string>)["text-primary"]); return (palette(this.k()!.brand().colour) ?? palette(own)!).light; }
  private async pictures(photo = this.s.photos()[0] ?? ""): Promise<LayPictures> { const [p, l] = await Promise.all([alvLoad(photo), alvLoad(this.k()!.brand().logo)]); return { photo: p, logo: l }; }
  /** The preview follows what is typed; only the picture changes, no box is drawn again. */
  async follow(): Promise<void> {
    if (!this.id || typeof document === "undefined" || !this.k() || this.busy) return; const key = JSON.stringify([this.id, this.parts(), this.k()!.brand().colour, this.s.photos()[0]?.length ?? 0]); if (key === this.key) return; this.key = key; const n = ++this.n, pic = await this.pictures(); await document.fonts?.ready; if (n !== this.n || !this.id) return;
    const [w, h] = AD_LAYOUTS.picture, [c, g] = alvCanvas(w / 2, h / 2); this.bad = adPaint(g, this.id, w / 2, h / 2, this.parts(), pic, this.colours(), this.k()!.lang()); this.shown = c.toDataURL("image/webp", 0.85); const i = document.getElementById("adLayPic") as HTMLElement | null, b = document.getElementById("adLayBad"); if (i && this.L) { i.innerHTML = this.picHtml(this.L); enhanceFields(i, this.L.t); } if (b && this.L) b.innerHTML = this.badHtml(this.L);
  }
  private picHtml(L: AlvLook): string { return this.shown ? pictureHtml(this.shown, L.t("adp_ly_alt", { n: this.parts().head }), AD_LAYOUTS.picture.join(" / ")) : ""; }
  private badHtml(L: AlvLook): string { return this.bad.length ? noticeHtml(L.t, { level: "warning", text: L.t("adp_ly_long", { n: this.bad.map((x) => L.t(ALV_BAD[x] ?? "adp_words")).join(", ") }) }) : ""; }
  html(L: AlvLook): string {
    this.L = L; const k = this.k(); if (!k) return ""; const { t, esc } = L, goods = k.goods(), offers = Object.entries(k.offers()), b = (act: string, word: string, main = false): string => `<button type="button" class="${main ? L.btn.primary : L.btn.secondary}" data-act="adp:stu_l_${act}"${this.busy ? ` disabled data-why="${esc(t("adp_ly_busy"))}"` : ""}>${esc(t(word))}</button>`;
    const pick = (id: string, word: string, key: string, now: string, rows: [string, string][]): string => (rows.length ? `<label class="sv-field" for="${id}"><span>${esc(t(word))}</span><select id="${id}" data-in="adp:stu_l_${key}"><option value="">${esc(t("adp_se_one"))}</option>${rows.map(([v, n]) => `<option value="${esc(v)}"${v === now ? " selected" : ""}>${esc(n)}</option>`).join("")}</select></label>` : "");
    queueMicrotask(() => { void this.follow(); });
    return `<h4>${esc(t("adp_ly_title"))}</h4><p class="sv-note">${esc(t("adp_ly_note"))}</p><div class="sv-chips" role="group" aria-label="${esc(t("adp_ly_title"))}">${[...adLayoutIds()].map((x): [LayId, string] => [x, t(ALV_NAME[x])]).sort((a, z) => a[1].localeCompare(z[1], L.locale)).map(([x, n]) => `<button type="button" class="${L.btn.secondary}" aria-pressed="${x === this.id}" data-act="adp:stu_l_id:${x}">${esc(n)}</button>`).join("")}</div>
      ${this.id ? `${pick("adLayGood", "adp_ly_good", "good", this.good, goods.map((g) => [g.id, `${g.name} · ${g.price}`]))}${pick("adLayOffer", "adp_ly_offer", "offer", this.offer, offers.map(([i, o]) => [i, o.name]))}<div class="ad-frame ad-lay"><div id="adLayPic">${this.picHtml(L)}</div></div><div id="adLayBad" aria-live="polite">${this.badHtml(L)}</div>${this.busy ? `<p role="status">${esc(t("adp_ly_busy"))}</p>` : this.done ? noticeHtml(t, { level: this.done === "adp_ly_no_film" ? "warning" : "success", text: t(this.done) }) : ""}<p class="sv-btns">${b("use", "adp_ly_use", true)}${b("film", "adp_ly_film")}${b("banners", "adp_ly_banners")}${b("print", "adp_ly_print")}</p>` : ""}`;
  }
  input(w: string, v: string): "redraw" { this.done = ""; if (w === "stu_l_good") this.good = v; else if (w === "stu_l_offer") this.offer = v; return "redraw"; }
  /** done() draws the page again once something is finished. */
  act(w: string, v: string, done: () => void): boolean {
    if (!this.k()) return false; if (w === "stu_l_id") { this.id = this.id === v ? "" : (v as LayId); this.done = ""; this.key = ""; return true; } if (!this.id || this.busy) return true; this.done = "";
    const run = (what: () => Promise<string>): boolean => { this.busy = w; void what().catch(() => "adp_ly_no_film").then((word) => { this.busy = ""; this.done = word; this.key = ""; done(); }); return true; };
    if (w === "stu_l_use") return run(async () => { const [x, y] = AD_LAYOUTS.picture, [c, g] = alvCanvas(x, y), p = this.parts(); this.bad = adPaint(g, this.id as LayId, x, y, p, await this.pictures(), this.colours(), this.k()!.lang()); this.s.give("photo", await alvBytes(c, "image/webp"), "image/webp", x, y, [p.head, p.text]); return "adp_ly_used"; });
    if (w === "stu_l_banners") return run(() => this.banners()); if (w === "stu_l_print") return run(() => this.paper()); if (w === "stu_l_film") return run(() => this.film()); return false;
  }
  private async banners(): Promise<string> {
    const pic = await this.pictures(), files: [string, Uint8Array][] = [], lost = new Set<string>(); for (const [w, h] of AD_LAYOUTS.banners.sizes) {
      const [c, g] = alvCanvas(w, h); for (const x of adPaint(g, this.id as LayId, w, h, this.parts(), pic, this.colours(), this.k()!.lang())) lost.add(x); let q = 0.92, b = await alvBytes(c, AD_LAYOUTS.banners.type, q); while (b.length > AD_LAYOUTS.banners.max_bytes && q > 0.3) { q -= 0.12; b = await alvBytes(c, AD_LAYOUTS.banners.type, q); } files.push([`${w}x${h}.jpg`, b]); }
    this.bad = [...lost]; saveFile(fileName(this.parts().head || "banners", "zip"), new Blob([zip(files) as BlobPart], { type: "application/zip" })); return "adp_mo_saved";
  }
  private async paper(): Promise<string> {
    const [w, h] = AD_LAYOUTS.paper.pixels, [c, g] = alvCanvas(w, h); this.bad = adPaint(g, this.id as LayId, w, h, this.parts(true), await this.pictures(), this.colours(), this.k()!.lang()); const f = document.createElement("iframe"); f.setAttribute("aria-hidden", "true"); f.style.cssText = "position:fixed;inline-size:0;block-size:0;border:0";
    f.srcdoc = `<!doctype html><style>@page{margin:0}html,body{margin:0}img{display:block;width:100vw;height:auto}</style><body></body>`; const pic = new Image(); pic.src = c.toDataURL("image/jpeg", 0.92); await pic.decode(); document.body.appendChild(f); f.onload = () => { f.contentDocument?.body.appendChild(pic); f.contentWindow?.focus(); f.contentWindow?.print(); setTimeout(() => { f.remove(); }, 60_000); }; return "";
  }
  /** Photos and words as a short video without sound: a slow zoom, one photo after another, captions beside it. */
  private async film(): Promise<string> {
    const F = AD_LAYOUTS.film, [w, h] = F.pixels, [c, g] = alvCanvas(w, h), p = this.parts(), srcs = this.s.photos().slice(0, F.photos), pics = await Promise.all((srcs.length ? srcs : [""]).map((x) => this.pictures(x))), ms = Math.min(F.seconds[1], Math.max(F.seconds[0], pics.length * F.each_s)) * 1000, type = ["video/mp4;codecs=avc1.42E01E", "video/webm;codecs=vp9", "video/webm;codecs=vp8"].find((x) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(x)); if (!type || !c.captureStream) return "adp_ly_no_film";
    const draw = (at: number): void => { const n = Math.min(pics.length - 1, Math.floor((at * pics.length) / ms)), part = ms / pics.length; this.bad = adPaint(g, this.id as LayId, w, h, p, pics[n]!, this.colours(), this.k()!.lang(), Math.min(1, (at - n * part) / part)); }; draw(0); const cover = await alvBytes(c, "image/webp"), rec = new MediaRecorder(c.captureStream(F.frames), { mimeType: type, videoBitsPerSecond: 2_500_000 }), got: Blob[] = []; rec.ondataavailable = (e) => { if (e.data.size) got.push(e.data); };
    await new Promise<void>((ok, no) => { rec.onstop = () => { ok(); }; rec.onerror = () => { no(new Error("film")); }; const from = performance.now(), timer = window.setInterval(() => { const at = performance.now() - from; if (at >= ms) { window.clearInterval(timer); rec.stop(); } else draw(at); }, 1000 / F.frames); rec.start(); });
    let b: Uint8Array<ArrayBuffer> = new Uint8Array(await new Blob(got).arrayBuffer()); if (type.startsWith("video/webm")) b = (adFilmLength(b, ms) ?? b) as Uint8Array<ArrayBuffer>; this.s.give("video", b, type.split(";")[0]!, w, h, [p.head, p.text, p.until].filter(Boolean)); this.s.give("cover", cover, "image/webp", w, h, [p.head, p.text]); return "adp_ly_used";
  }
}
