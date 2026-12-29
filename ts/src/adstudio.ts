/** LynkAds Studio (build section 12): photos, videos and cards of an advert: added from the device, checked at once by the shared picture
 *  rules and the video reader, cut for each place with a slider or the arrow keys, described, and shown as they will look. Drawn only
 *  here. Words adp_ (web/advert) and bd_ (web/shell). Nothing leaves the device before the advert is sent; the cloud reads every file
 *  again (services/ad_files.py). A video cannot play in this page yet, so its cover photo stands for it. */
import { STU_SHAPE, adMarksCut, adPictureHtml, adPlacedAs } from "./admediaview.js";
import type { AdGood } from "./admediaview.js";
import { AD_SALES } from "./adsales.generated.js";
import { AD_BRING } from "./adown.generated.js";
import { adPick, adPickWrong } from "./adown.js";
import type { AoRule } from "./adown.js";
import { adDigits } from "./adwhere.js";
import { parseAmount } from "./enterprise.js";
import { adCut, adFormats, adMediaProblems, adShapeSize } from "./admedia.js";
import type { AdCrop, AdFile, AdFormat, AdMedia, AdShape } from "./admedia.js";
import { checkPicture, markedPictureHtml, pictureProblemsHtml, pictureRulesHtml, smallerSize, sniffPicture, trimBox } from "./brandview.js";
import type { PicProblem } from "./brandview.js";
import { cropBox } from "./branding.js";
import { noticeHtml } from "./errorbox.js";
import { BRANDING } from "./branding.generated.js";
import { uploadHtml } from "./placeholder.js";
import { AdLayoutPage } from "./adlayoutview.js";
import type { AlvKit } from "./adlayoutview.js";
import { readVideo } from "./videoread.js";

export interface StudioLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; icon: (id: string) => string; locale: string; btn: { primary: string; secondary: string } }
type StudioKind = "words" | "photo" | "video" | "cards" | "collection";
const ADST = AD_SALES.media;
const STU_KIND: Readonly<Record<StudioKind, string>> = { words: "adp_words", photo: "adp_photo", video: "adp_video", cards: "adp_cards", collection: "adp_products" };
const stuEmpty = (kind: AdFormat): AdMedia => ({ format: kind, files: [], cover: null, cut: [0, 0], quiet: false, captions: [], products: [] });
const stuMb = (n: number): number => Math.floor(n / 1_048_576);

export class AdStudio {
  kind: StudioKind = "words"; m: AdMedia = stuEmpty("photo"); shape: AdShape = "square"; at = 0; tried = false; mark = 0;
  private L: StudioLook | null = null; private bad: { src: string; problems: PicProblem[]; to: string; keep: AdFile | null } | null = null; private vbad = "";
  /** Crop to fit, Make it smaller or Trim the edges, on the photo that was just refused. */
  redo: ((how: string) => void) | null = null;
  /** The products of this ad by a rule instead of by hand, and what is typed in it (ts/src/adown.ts adPick); a file of the business's own. */
  rule: AoRule | null = null; private ruleBox = { word: "", least: "", most: "" }; private ruleBad: string[] = []; own: ((what: string, bytes: Uint8Array) => Promise<void>) | null = null; decimals = 2;
  private follow(): number { if (!this.rule) return 0; const [ids, n] = adPick(this.goods().map((g) => ({ id: g.id, name: g.name, cents: g.cents ?? null, left: g.left })), this.rule, ADST.products[1]); this.m.products = ids; return n; }
  private ruleHtml(L: StudioLook): string {
    const { t, esc } = L, num = (n: number): string => new Intl.NumberFormat(L.locale).format(n), box = (k: "word" | "least" | "most", word: string, hint: string): string => `<label class="sv-field" for="adpRule_${k}"><span>${esc(t(word))}</span><input class="text" id="adpRule_${k}" data-in="adp:stu_r_${k}"${k === "word" ? ` maxlength="${AD_BRING.pick.letters}"` : ' inputmode="decimal"'} placeholder="${esc(hint)}" value="${esc(this.ruleBox[k])}" autocomplete="off"></label>`;
    const e = this.ruleBad[0]; if (this.rule) { const n = this.m.products.length; return `${noticeHtml(t, { level: n < ADST.products[0] ? "warning" : "info", text: t("adp_ow_fit", { n: num(this.follow()), a: num(ADST.products[1]) }), ...(n < ADST.products[0] ? { how: t("adp_e_products", { a: num(ADST.products[0]), b: num(ADST.products[1]) }) } : {}) })}<p class="sv-note">${esc(t("adp_ow_rule_on"))}</p><p class="sv-btns"><button type="button" class="${L.btn.secondary}" data-act="adp:stu_r_off">${esc(t("adp_ow_hand"))}</button></p>`; }
    return `<details class="ad-how"${this.ruleBad.length ? " open" : ""}><summary>${esc(t("adp_ow_rule"))}</summary>${box("word", "adp_ow_word", t("adp_x_bread"))}<div class="ad-rule">${box("least", "adp_ow_least", "5.00")}${box("most", "adp_ow_most", "50.00")}</div>${e ? noticeHtml(t, { level: "error", field: `adpRule_${e === "least" || e === "most" ? e : e === "order" ? "most" : "word"}`, text: t(e === "order" ? "adp_ow_e_order" : e === "empty" ? "adp_ow_e_empty" : "adp_ow_e_read"), fix: { label: t("adp_edit"), focus: `adpRule_${e === "least" || e === "most" ? e : e === "order" ? "most" : "word"}` } }) : ""}<p class="sv-btns"><button type="button" class="${L.btn.secondary}" data-act="adp:stu_r_on">${esc(t("adp_ow_rule_do"))}</button></p></details>`;
  }
  /** What ready layouts are made from; the page that shows this studio hands it in, and how it is drawn again. */
  kit: AlvKit | null = null; again: () => void = () => undefined;
  readonly lay = new AdLayoutPage({ photos: () => this.sources, give: (what, bytes, type, w, h, words) => { this.gave(what, bytes, type, w, h, words); } }, () => this.kit);
  /** The photos a layout is made from: those chosen here, never one that a layout made itself. */
  private raw: string[] = [];
  private get sources(): string[] { const now = this.m.files.filter((f) => f.src && !f.made).map((f) => f.src!); if (now.length) this.raw = now; return this.raw; }
  /** A finished layout: a person at LynkOmni looks at it like at every ad, because it holds words. */
  private gave(what: "photo" | "video" | "cover", bytes: Uint8Array<ArrayBuffer>, type: string, w: number, h: number, words: string[]): void {
    void this.sources; const alt = words.filter(Boolean).join(". ").slice(0, ADST.description_max), src = `data:${type};base64,${btoa(bytes.reduce((s, b) => s + String.fromCharCode(b), ""))}`; if (what === "video") { this.kind = "video"; this.file("video", bytes, "", 0, 0, null); if (this.m.files[0]) { this.m.captions = words; this.m.files[0].alt = alt; this.m.files[0].made = true; } return; }
    const f: AdFile = { type: type.split("/")[1]!, w, h, bytes: bytes.length, alt, crop: {}, src, asked: true, made: true, keep: [[0, 0, w, h]] }; if (what === "cover") { this.m.cover = f; return; } if (this.kind !== "photo") { this.kind = "photo"; this.m = stuEmpty("photo"); } this.m.files = [f]; this.at = 0; this.bad = null;
  }
  constructor(public stream: string, private goods: () => readonly AdGood[] = () => [], /** for outside platforms too: their tall and wide places, and the buttons they draw */ private out = false) {}

  /** The place changed: only what it can show stays chosen; the files themselves stay. */
  place(stream: string): void { this.stream = stream; if (this.kind !== "words" && !adFormats(stream).includes(this.kind)) this.kind = "words"; const s = this.shapes(); if (!s.includes(this.shape)) this.shape = s[0] ?? "square"; }
  shapes(): AdShape[] { return this.kind === "cards" || this.kind === "collection" ? ["square"] : this.out ? ["square", "card", "tall", "wide"] : [...((ADST.streams as unknown as Record<string, { shapes: AdShape[] }>)[this.stream]?.shapes ?? [])]; }
  take(m: AdMedia | null): void { this.rule = null; if (m) { this.m = { ...m, files: m.files.map((f) => ({ ...f, crop: { ...f.crop } })), captions: [...m.captions], products: [...m.products] }; this.kind = m.format as StudioKind; } else { this.m = stuEmpty("photo"); this.kind = "words"; } this.at = 0; this.bad = null; this.vbad = ""; this.tried = false; this.place(this.stream); }
  media(): AdMedia | null { return this.kind === "words" ? null : { ...this.m, format: this.kind, captions: this.m.captions.map((x) => x.trim()).filter(Boolean) }; }
  problems(): [string, string][] { this.tried = true; return this.kind === "words" ? [] : this.m.files.length ? adMediaProblems(this.stream, this.media()) : [["files", "file"]]; }

  why(t: StudioLook["t"], field: string, code: string): string {
    const v = ADST.video, W: Readonly<Record<string, () => string>> = { file: () => t("adp_e_file"), small: () => t("adp_e_small", { name: t(STU_SHAPE[this.shapes()[0] ?? "square"]) }), video_size: () => t("adp_e_small", { name: t(STU_SHAPE[this.shapes()[0] ?? "square"]) }), codec: () => t("adp_e_vtype"), type: () => t("adp_e_vtype"), heavy: () => t("adp_e_heavy", { n: stuMb(v.max_bytes) }),
      length: () => t("adp_e_length", { a: v.seconds[0], b: v.seconds[1] }), description: () => t("adp_e_alt"), cover: () => t("adp_e_cover"), captions: () => t("adp_e_caps"), captions_long: () => t("adp_e_capslong", { n: ADST.captions.lines, m: ADST.captions.max }), cards: () => t("adp_e_cards", { a: ADST.cards[0], b: ADST.cards[1] }), products: () => t("adp_e_products", { a: ADST.products[0], b: ADST.products[1] }), card_words: () => t("adp_e_cardwords", { n: ADST.card_words_max }) };
    void field; return (W[code] ?? W["file"]!)();
  }
  box(field: string, code: string): string { return code === "description" ? "adpAlt" : code === "products" ? "adpGoods" : code === "card_words" ? "adpCard" : code === "length" ? "adpCutA" : code === "captions" || code === "captions_long" ? "adpCaps" : code === "cover" || field === "cover" ? "adpFcover" : this.kind === "video" ? "adpFvideo" : "adpFphoto"; }

  // ---- drawing
  private pick(L: StudioLook, what: "photo" | "video" | "cover", word: string): string {
    return `<label class="${L.btn.secondary} bd-upload" for="adpF${what}">${L.icon("ui-plus")}<span>${L.esc(L.t(word))}</span></label><input class="bd-file" id="adpF${what}" type="file" accept="${what === "video" ? "video/mp4,video/webm" : "image/png,image/jpeg,image/webp"}" data-file="adp:${what}">`;
  }
  private slider(L: StudioLook, id: string, word: string, v: number, min: number, max: number): string { return `<label class="bd-range" for="adpC${id}"><span>${L.esc(L.t(word))}</span><input type="range" id="adpC${id}" min="${min}" max="${max}" step="5" value="${v}" data-in="adp:stu_${id}" aria-valuetext="${v}%"></label>`; }
  private cutter(L: StudioLook, f: AdFile): string {
    const s = this.shapes(), now = s.includes(this.shape) ? this.shape : s[0]!, c = f.crop[now] ?? [50, 50, 100], ok = adCut(now, f.w, f.h, f.crop[now]).ok, size = adShapeSize(now).best;
    return `${s.length > 1 ? `<div class="sv-chips" role="group" aria-label="${L.esc(L.t("adp_looks"))}">${s.map((x) => `<button type="button" class="${L.btn.secondary}" data-act="adp:stu_shape:${x}" aria-pressed="${x === now}">${L.esc(L.t(STU_SHAPE[x]))}</button>`).join("")}</div>` : ""}
      <div class="ad-frame">${adPictureHtml(L.esc, f, now, this.out)}</div><div class="ad-said">${this.saidHtml(L, f, now)}</div><p class="sv-note">${L.esc(L.t("bd_rule_best", { w: size[0], h: size[1] }))}</p>${ok ? "" : noticeHtml(L.t, { level: "warning", text: L.t("adp_e_small", { name: L.t(STU_SHAPE[now]) }), fix: { label: L.t("bd_fix_picture"), focus: this.kind === "video" ? "adpFcover" : "adpFphoto" } })}
      <div class="ad-cut">${this.slider(L, "x", "adp_cx", c[0], 0, 100)}${this.slider(L, "y", "adp_cy", c[1], 0, 100)}${this.slider(L, "zoom", "bd_zoom", c[2], 100, ADST.zoom_max)}</div>${this.marksHtml(L, f)}`;
  }
  /** Whether this place cuts off a marked part, shows the whole photo instead, or has buttons of its own over it. */
  private saidHtml(L: StudioLook, f: AdFile, now: AdShape): string {
    const cut = adMarksCut(f, now, this.out), whole = adPlacedAs(f, now, this.out).how === "whole";
    return `${cut ? `${noticeHtml(L.t, { level: "warning", text: L.t("adp_ct_bad"), fix: { label: L.t("adp_ct_auto"), act: "adp:stu_auto" } })}` : whole ? `<p class="sv-note">${L.esc(L.t("adp_ct_whole"))}</p>` : ""}${now === "tall" && this.out ? `<p class="sv-note">${L.esc(L.t("adp_ct_clear"))}</p>` : ""}`;
  }
  /** What must always show: up to three marks on the whole photo, each moved by sliders, so keys and one thumb do it too. */
  private marksHtml(L: StudioLook, f: AdFile): string {
    const { t, esc } = L, k = f.keep ?? [], n = Math.min(this.mark, k.length - 1), m = k[n], pct = (v: number, of: number): number => Math.round((v * 100) / of);
    const pick = k.length > 1 ? `<div class="sv-chips" role="group" aria-label="${esc(t("adp_ct_title"))}">${k.map((_, i) => `<button type="button" class="${L.btn.secondary}" data-act="adp:stu_mark:${i}" aria-pressed="${i === n}">${new Intl.NumberFormat(L.locale).format(i + 1)}</button>`).join("")}</div>` : "";
    return `<h4>${esc(t("adp_ct_title"))}</h4><p class="sv-note">${esc(t("adp_ct_note"))}</p>${m ? `<div class="ad-frame ad-marks">${this.marksPic(L.esc, f)}</div>${pick}<div class="ad-cut">${this.slider(L, "mx", "adp_cx", pct(m[0], f.w), 0, 95)}${this.slider(L, "my", "adp_cy", pct(m[1], f.h), 0, 95)}${this.slider(L, "mw", "adp_ct_w", pct(m[2], f.w), 5, 100)}${this.slider(L, "mh", "adp_ct_h", pct(m[3], f.h), 5, 100)}</div>` : ""}<p class="sv-btns">${k.length < 3 ? `<button type="button" class="${L.btn.secondary}" data-act="adp:stu_marked">${esc(t("adp_ct_add"))}</button>` : ""}${m ? `<button type="button" class="${L.btn.secondary}" data-act="adp:stu_unmark:${n}" aria-label="${esc(`${t("bd_remove")}: ${n + 1}`)}">${esc(t("bd_remove"))}</button>` : ""}</p>`;
  }
  private marksPic(esc: (s: string) => string, f: AdFile): string {
    const line = Math.max(2, Math.round(Math.max(f.w, f.h) / 160)); return f.src ? `<svg class="ad-pic" viewBox="0 0 ${f.w} ${f.h}" aria-hidden="true"><image href="${esc(f.src)}" width="${f.w}" height="${f.h}" preserveAspectRatio="none"/>${(f.keep ?? []).map((m, i) => `<rect class="ad-mark${i === this.mark ? " on" : ""}" x="${m[0]}" y="${m[1]}" width="${m[2]}" height="${m[3]}" stroke-width="${line}"/>`).join("")}</svg>` : "";
  }
  private alt(L: StudioLook, f: AdFile): string { return `<label class="sv-field" for="adpAlt"><span>${L.esc(L.t("adp_alt"))}</span><input class="text" id="adpAlt" data-in="adp:stu_alt" maxlength="${ADST.description_max}" placeholder="${L.esc(L.t("adp_x_alt"))}" value="${L.esc(f.alt)}" autocomplete="off"></label>`; }
  /** Made with AI: said beside the label of the ad, wherever it shows. */
  private made(L: StudioLook, f: AdFile | undefined): string { return f ? `<label class="ad-tick" for="adpAi"><input type="checkbox" id="adpAi" data-act="adp:stu_ai"${f.ai ? " checked" : ""}><span class="sv-main"><span class="sv-nm">${L.esc(L.t("adp_ai"))}</span><span class="sv-sub">${L.esc(L.t("adp_ai_h"))}</span></span></label>` : ""; }
  private film(L: StudioLook): string {
    const f = this.m.files[0]!, v = ADST.video, num = (id: string, word: string, ms: number): string => `<label class="sv-field" for="${id}"><span>${L.esc(L.t(word))}</span><input class="text" id="${id}" inputmode="decimal" data-in="adp:stu_${id}" placeholder="${v.seconds[1]}" value="${ms / 1000}" autocomplete="off"></label>`;
    return `<p class="sv-note" dir="ltr" data-names="off">${L.esc(`${f.type.toUpperCase()} · ${f.w} × ${f.h} · ${new Intl.NumberFormat(L.locale, { style: "unit", unit: "second", maximumFractionDigits: 1 }).format((f.ms ?? 0) / 1000)}`)}</p>${uploadHtml(L.t("adp_video"), 0, "queued", L.t)}
      <div class="ad-two">${num("adpCutA", "adp_cut_a", this.m.cut[0])}${num("adpCutZ", "adp_cut_z", this.m.cut[1])}</div><p class="sv-note">${L.esc(L.t("adp_v_cover"))}</p>${this.m.cover ? "" : `<p class="sv-btns">${this.pick(L, "cover", "adp_add_cover")}</p>`}
      <label class="sv-field" for="adpCaps"><span>${L.esc(L.t("adp_caps"))}</span><textarea id="adpCaps" rows="3" data-in="adp:stu_caps" data-draft="adp:stu_caps" placeholder="${L.esc(L.t("adp_x_bread"))}">${L.esc(this.m.captions.join("\n"))}</textarea></label>
      ${f.sound ? `<label class="ad-tick"><input type="checkbox" data-act="adp:stu_quiet"${this.m.quiet ? " checked" : ""}><span>${L.esc(L.t("adp_quiet"))}</span></label>` : ""}`;
  }
  html(L: StudioLook): string {
    this.L = L;
    const { t, esc } = L, can = adFormats(this.stream).filter((k) => k !== "collection" || this.goods().length >= ADST.products[0]); if (!can.length) return "";
    const v = ADST.video, f = this.kind === "video" ? this.m.cover : this.m.files[this.at], n = this.m.files.length;
    const kinds = `<div class="sv-chips" role="group" aria-label="${esc(t("adp_files"))}">${(["words", ...can] as StudioKind[]).map((k) => `<button type="button" class="${L.btn.secondary}" data-act="adp:stu_kind:${k}" aria-pressed="${k === this.kind}">${esc(t(STU_KIND[k]))}</button>`).join("")}</div>`;
    let body = "";
    if (this.kind === "photo" || this.kind === "cards" || this.kind === "collection") { this.follow();
      const list = this.kind === "cards" && n ? `<div class="ad-thumbs" role="group" aria-label="${esc(t("adp_cards"))}">${this.m.files.map((c, i) => `<button type="button" class="${L.btn.secondary}" data-act="adp:stu_at:${i}" aria-pressed="${i === this.at}" aria-label="${i + 1}">${adPictureHtml(esc, { ...c, alt: "" }, "square")}</button>`).join("")}</div>` : "";
      const more = this.kind !== "cards" ? "adp_photo_add" : "adp_add_card";
      const goods = this.kind === "collection" ? `<fieldset class="ad-pickgoods" id="adpGoods" tabindex="-1"><legend>${esc(t("adp_e_products", { a: ADST.products[0], b: ADST.products[1] }))}</legend>${this.goods().filter((g) => !this.rule || this.m.products.includes(g.id)).map((g) => { const on = this.m.products.includes(g.id), out = g.left !== null && g.left <= 0, id = `adpG_${g.id}`; return `<label class="ad-tick" for="${esc(id)}"><input type="checkbox" id="${esc(id)}" data-act="adp:stu_good:${esc(g.id)}"${on ? " checked" : ""}${out && !on ? ` disabled data-why="${esc(t("adp_sold_out"))}"` : this.rule ? ` disabled data-why="${esc(t("adp_ow_rule_on"))}"` : ""}><span class="sv-main"><span class="sv-nm" dir="auto" data-names="off">${esc(g.name)}</span><span class="sv-sub">${esc(g.price)}${out ? ` · ${esc(t("adp_sold_out"))}` : ""}</span></span></label>`; }).join("")}</fieldset>${this.ruleHtml(L)}<p class="sv-note">${esc(t("adp_goods_rule"))}</p>` : "";
      body = `${goods}${list}${f ? `${this.cutter(L, f)}${uploadHtml(t("adp_photo"), 0, "queued", t)}${this.alt(L, f)}${this.made(L, f)}${this.kind === "cards" ? `<label class="sv-field" for="adpCard"><span>${esc(t("adp_card_words"))}</span><input class="text" id="adpCard" maxlength="${ADST.card_words_max}" data-in="adp:stu_card" placeholder="${esc(t("adp_x_bread"))}" value="${esc(f.words ?? "")}" autocomplete="off"></label>` : ""}` : pictureRulesHtml(t, "ad_photo")}
        <p class="sv-btns">${this.kind !== "cards" && f ? this.pick(L, "photo", "bd_change") : n < ADST.cards[1] ? this.pick(L, "photo", more) : ""}${f ? `<button type="button" class="${L.btn.secondary}" data-act="adp:stu_drop">${esc(t("bd_remove"))}</button>` : ""}</p>`;
    } else if (this.kind === "video") {
      body = `${n ? `${this.film(L)}${f ? `${this.cutter(L, f)}${this.alt(L, f)}` : ""}${this.made(L, this.m.files[0])}` : `<p class="sv-note">${esc(t("adp_v_rule", { a: v.seconds[0], b: v.seconds[1], n: stuMb(v.max_bytes) }))}</p>`}<p class="sv-btns">${this.pick(L, "video", n ? "bd_change" : "adp_add_video")}${f ? this.pick(L, "cover", "adp_add_cover") : ""}${n ? `<button type="button" class="${L.btn.secondary}" data-act="adp:stu_drop">${esc(t("bd_remove"))}</button>` : ""}</p>`;
    }
    const b = this.bad, bad = b ? `${markedPictureHtml(t, b.src, b.problems)}${pictureProblemsHtml(t, b.problems, "adp:stu", b.to === "cover" ? "adpFcover" : "adpFphoto")}` : this.vbad ? noticeHtml(t, { level: "error", field: "adpFvideo", text: this.why(t, "file0", this.vbad), fix: { label: t("adp_add_video"), focus: "adpFvideo" } }) : "";
    return `<section class="ad-studio" aria-label="${esc(t("adp_files"))}"><h3>${esc(t("adp_files"))}</h3>${kinds}${body}${bad}${this.lay.html(L)}</section>`;
  }

  // ---- pressing and typing
  act(w: string, v: string): boolean {
    if (w.startsWith("stu_l_")) return this.lay.act(w, v, () => { this.again(); });
    if (w === "stu_kind") { if (!Object.hasOwn(STU_KIND, v)) return true; const old = this.kind; this.kind = v as StudioKind; if ((old === "video") !== (v === "video") && v !== "words" && this.m.files.length && Boolean(this.m.files[0]!.ms) !== (v === "video")) this.m = stuEmpty("photo"); if (v === "photo" || v === "collection") this.m.files = this.m.files.slice(0, 1); this.at = 0; this.bad = null; this.vbad = ""; this.place(this.stream); return true; }
    if (w === "stu_shape") { this.shape = this.shapes().find((x) => x === v) ?? this.shape; return true; }                          // only a shape this place has
    const f = this.kind === "video" ? this.m.cover : this.m.files[this.at];
    if (w === "stu_marked" && f) { const k = (f.keep ??= []); if (k.length < 3) { k.push([Math.floor(f.w * 0.35), Math.floor(f.h * 0.35), Math.floor(f.w * 0.3), Math.floor(f.h * 0.3)]); this.mark = k.length - 1; } return true; }
    if (w === "stu_unmark" && f?.keep) { f.keep.splice(Number(v), 1); this.mark = 0; return true; }
    if (w === "stu_mark") { this.mark = Number(v); return true; }
    if (w === "stu_auto" && f) { delete f.crop[this.shape]; return true; }
    if (w === "stu_at") { this.mark = 0; this.at = Number(v); return true; }
    if (w === "stu_drop") { if (this.kind === "video") this.m = stuEmpty("video"); else { this.m.files.splice(this.at, 1); this.at = Math.max(0, Math.min(this.at, this.m.files.length - 1)); } return true; }
    if (w === "stu_r_off") { this.rule = null; return true; }
    if (w === "stu_r_on") {
      const n = (s: string): number | null => (s.trim() ? parseAmount(adDigits(s), this.decimals) ?? -1 : null), r = { word: this.ruleBox.word, least: n(this.ruleBox.least), most: n(this.ruleBox.most) }; this.ruleBad = adPickWrong(r); if (!this.ruleBad.length) this.rule = r; return true;
    }
    if (w === "stu_good") { if (this.rule) return true; const p = this.m.products; this.m.products = p.includes(v) ? p.filter((x) => x !== v) : p.length < ADST.products[1] ? [...p, v] : p; return true; }
    if (w === "stu_ai") { const a = this.kind === "video" ? this.m.files[0] : f; if (a) a.ai = !a.ai; return true; }
    if (w === "stu_quiet") { this.m.quiet = !this.m.quiet; return true; }
    if (w === "stu" && this.bad) { if (v === "ask" && this.bad.keep) { this.put({ ...this.bad.keep, asked: true }, this.bad.to); this.bad = null; } else this.redo?.(v); return true; }
    return false;
  }
  input(w: string, v: string): "redraw" | "typed" {
    if (w.startsWith("stu_l_")) return this.lay.input(w, v); if (w.startsWith("stu_r_")) { const k = w.slice(6); if (k === "word" || k === "least" || k === "most") this.ruleBox[k] = v; return "typed"; }
    const f = this.kind === "video" ? this.m.cover : this.m.files[this.at];
    if (w === "stu_caps") this.m.captions = v.split("\n"); else if (w === "stu_alt" && f) f.alt = v; else if (w === "stu_card" && f) f.words = v;
    else if (w === "stu_adpCutA" || w === "stu_adpCutZ") { const n = Math.round(Number(v.replace(",", ".")) * 1000); if (Number.isFinite(n)) this.m.cut[w.endsWith("A") ? 0 : 1] = n; }
    else if (f?.keep && ["stu_mx", "stu_my", "stu_mw", "stu_mh"].includes(w)) {
      const m = f.keep[Math.min(this.mark, f.keep.length - 1)]; if (!m) return "typed"; const n = Number(v), i = ["stu_mx", "stu_my", "stu_mw", "stu_mh"].indexOf(w), of = i % 2 ? f.h : f.w; m[i as 0] = Math.floor((of * n) / 100);
      const at = i % 2, size = at + 2; if (i < 2) m[size as 2] = Math.min(m[size as 2], of - m[at as 0]); else m[at as 0] = Math.min(m[at as 0], of - m[size as 2]);
    }
    else if (f && (w === "stu_x" || w === "stu_y" || w === "stu_zoom")) { const c: AdCrop = [...(f.crop[this.shape] ?? [50, 50, 100])]; c[w === "stu_x" ? 0 : w === "stu_y" ? 1 : 2] = Number(v); f.crop[this.shape] = c; }
    return "typed";
  }
  /** While a slider moves only the picture is drawn again, so the finger or key never loses it. */
  moved(root: ParentNode, esc: (s: string) => string): void {
    const f = this.kind === "video" ? this.m.cover : this.m.files[this.at], o = root.querySelector(".ad-studio .ad-frame .ad-pic"); if (!f || !o) return;
    o.outerHTML = adPictureHtml(esc, f, this.shape, this.out); const k = root.querySelector(".ad-studio .ad-marks .ad-pic"); if (k) k.outerHTML = this.marksPic(esc, f);
    const said = root.querySelector(".ad-studio .ad-said"); if (said && this.L) said.innerHTML = this.saidHtml(this.L, f, this.shapes().includes(this.shape) ? this.shape : this.shapes()[0]!);
  }
  private put(f: AdFile, to: string): void {
    if (to === "cover") { this.m.cover = f; return; }
    if (this.kind === "photo" || this.kind === "collection") this.m.files = [f]; else { this.m.files.push(f); this.at = this.m.files.length - 1; }
  }
  tooBig(): void { this.bad = null; this.vbad = "heavy"; }
  get found(): readonly PicProblem[] { return this.bad?.problems ?? []; }
  /** What the person chose from the device; done() draws the page again. */
  file(what: string, bytes: Uint8Array, src: string, w: number, h: number, small: { w: number; h: number; rgba: ArrayLike<number> } | null): void {
    this.bad = null; this.vbad = "";
    if (what === "video") {
      const r = readVideo(bytes), v = ADST.video;
      if ("refused" in r || !(v.types as readonly string[]).includes(r.type) || !(v.codecs as readonly string[]).includes(r.codec)) { this.vbad = "codec"; return; }
      if (bytes.length > v.max_bytes) { this.vbad = "heavy"; return; }
      if (r.ms < v.seconds[0] * 1000) { this.vbad = "length"; return; }
      this.m = { ...stuEmpty("video"), cover: this.m.cover, files: [{ type: r.type, w: r.w, h: r.h, bytes: bytes.length, alt: this.m.cover?.alt ?? "", crop: {}, ms: r.ms, codec: r.codec, sound: r.sound }], cut: [0, Math.min(r.ms, v.seconds[1] * 1000)] };
      return;
    }
    const kind = sniffPicture(bytes), p = checkPicture("ad_photo", bytes, w, h, small);
    const f: AdFile = { type: "format" in kind ? kind.format : "", w, h, bytes: bytes.length, alt: "", crop: {}, src };
    if (p.length) this.bad = { src, problems: p, to: what, keep: f }; else this.put(f, what);
  }
}

/** Reads a chosen file on the page and gives it to the studio (the page shows pictures only from data addresses). */
export function studioFile(el: HTMLInputElement, st: AdStudio, done: () => void): void {
  const f = el.files?.[0], what = (el.dataset["file"] ?? "").slice(4); el.value = ""; if (!f) return;
  if (what.startsWith("own_")) { if (st.own) void f.arrayBuffer().then((b) => st.own!(what.slice(4), new Uint8Array(b))).then(done); return; }
  if (what === "video" && f.size > ADST.video.max_bytes) { st.tooBig(); done(); return; }
  void f.arrayBuffer().then((buf) => studioRead(st, what, new Uint8Array(buf), f.type, done));
}
function studioRead(st: AdStudio, what: string, bytes: Uint8Array<ArrayBuffer>, type: string, done: () => void): void {
    if (what === "video") { st.file(what, bytes, "", 0, 0, null); done(); return; }
    const r = new FileReader();
    r.onload = () => {
      const src = String(r.result), img = new Image();
      img.onload = () => {
        const k = Math.max(1, Math.ceil(Math.max(img.naturalWidth, img.naturalHeight) / BRANDING.pictures.scan.size)), w = Math.max(1, Math.floor(img.naturalWidth / k)), h = Math.max(1, Math.floor(img.naturalHeight / k)), c = document.createElement("canvas"); c.width = w; c.height = h;
        const g = c.getContext("2d"); if (g) g.drawImage(img, 0, 0, w, h);
        st.file(what, bytes, src, img.naturalWidth, img.naturalHeight, g ? { w, h, rgba: g.getImageData(0, 0, w, h).data } : null);
        st.redo = (how) => {
          const W = img.naturalWidth, H = img.naturalHeight, [x, y, bw, bh] = how === "trim" ? trimBox(st.found, W, H) ?? [0, 0, W, H] : how === "fit" ? cropBox("ad_photo", W, H, 100, 50, 50, W > H ? [3, 1] : [1, 3]) : [0, 0, W, H], [nw, nh] = smallerSize("ad_photo", bw, bh), o = document.createElement("canvas"); o.width = nw; o.height = nh;
          const d = o.getContext("2d"); if (!d) return; d.drawImage(img, x, y, bw, bh, 0, 0, nw, nh);
          o.toBlob((b) => { if (b) void b.arrayBuffer().then((n) => studioRead(st, what, new Uint8Array(n), b.type, done)); }, "image/webp", 0.9);
        };
        done();
      };
      img.onerror = () => { st.file(what, bytes, "", 0, 0, null); done(); };
      img.src = src;
    };
    r.readAsDataURL(new Blob([bytes], { type: type || "image/png" }));
}
