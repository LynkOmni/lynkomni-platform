// Profile pictures, logos, covers and brand colours on screen (PROFILE AND BRAND UPDATE, master blueprint 106; build table 106.9).
// Every screen draws a person's or business's picture, initials and cover only with avatarHtml and coverHtml, and the Brand settings
// page only with brandSettingsHtml (words in web/shell, prefix bd_; styles web/shell/brand.css). The rules are ts/src/branding.ts.
// A picture is checked here only as a first look on the device (its type from its bytes, its size and shape); the cloud checks it
// again, removes location and camera data and shows nothing before the safety scan (services/images.py).
import { initials, palette, paletteVars, pictureProblem, cropBox, safeArea, parseColour, hexOf } from "./branding.js";
import { BRANDING } from "./branding.generated.js";
import type { Palette, Mode } from "./branding.js";
import { noticeHtml } from "./errorbox.js";
import { hintFor } from "./hints.js";
import { pictureHtml, uploadHtml } from "./placeholder.js";
import { tokens } from "./tokens.js";

type T = (k: string, v?: Record<string, string | number>) => string;
const bdEsc = (s: string): string => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

// ---- the shared parts ---------------------------------------------------------------------------------------------------------
/** The placeholder pictures (owner 2026-12-01, catalog/branding.v1.json placeholders): the person placeholder icon, the LynkOmni
 *  emblem for a business (brand place placeholder-picture) and for a cover (placeholder-cover), and the Change icon. Each page sets
 *  them once from the brand module (it alone draws LynkOmni's marks); without them the initials show. */
export interface BrandPlaceholders { person: string; business: string; cover: string; edit: string }
let BD_ART: BrandPlaceholders | null = null;
export function setBrandPlaceholders(p: BrandPlaceholders): void { BD_ART = p; }
const changeBtn = (act?: string, label?: string, word = true): string =>
  act && label ? `<button class="bd-change" data-act="${bdEsc(act)}" aria-label="${bdEsc(label)}" title="${bdEsc(label)}">${BD_ART?.edit ?? ""}${word ? `<span class="bd-change-word">${bdEsc(label)}</span>` : ""}</button>` : "";

export interface AvatarOpts { name: string; src?: string | null; size?: "s" | "m" | "l"; shape?: "circle" | "square"; label?: string;
  kind?: "person" | "business"; changeAct?: string; changeLabel?: string }
/** A person's picture (a circle) or a business's logo (a rounded square). Without a picture, or for a viewer who may not see it,
 *  the placeholder shows: the person placeholder, or the LynkOmni emblem for a business (the name is always written beside it).
 *  The owner's own picture carries a Change button (changeAct). Only a picture carried in the page (data:) is ever drawn. */
export function avatarHtml(o: AvatarOpts): string {
  const size = o.size ?? "m", shape = o.shape ?? "circle", label = o.label ?? o.name;
  const kind = o.kind ?? (shape === "square" ? "business" : "person");
  const cls = `bd-av bd-av-${size} bd-av-${shape}`, edit = changeBtn(o.changeAct, o.changeLabel, false);   // a small badge: its name is the label
  const wrap = (inner: string): string => (edit ? `<span class="bd-av-wrap">${inner}${edit}</span>` : inner);
  if (o.src && o.src.startsWith("data:image/")) return wrap(`<span class="${cls}">${pictureHtml(o.src, label, "1 / 1")}</span>`);
  const art = BD_ART ? (kind === "business" ? BD_ART.business : BD_ART.person) : "";
  if (art) return wrap(`<span class="${cls} bd-av-ph bd-av-ph-${kind}" role="img" aria-label="${bdEsc(label)}"><span aria-hidden="true">${art}</span></span>`);
  return wrap(`<span class="${cls} bd-av-initials" role="img" aria-label="${bdEsc(label)}"><span aria-hidden="true" dir="auto">${bdEsc(initials(o.name))}</span></span>`);
}

export interface CoverOpts { src?: string | null; alt: string; pal?: Palette | null; mode: Mode; safe?: boolean; crop?: "phone" | "computer"; zoom?: number; changeAct?: string; changeLabel?: string }
/** A business's cover photo, or the placeholder cover: the designed pattern in its brand colour (the neutral tint without one) with
 *  the LynkOmni emblem as a faint watermark. The outer edges stay clear of the name, logo and buttons (the safe area), shown as a
 *  dashed frame while the owner edits; the owner's own cover carries a Change button (changeAct). */
export function coverHtml(o: CoverOpts): string {
  const crop = o.crop ?? "computer";
  const ratio = (BRANDING.pictures.kinds.cover.crops as Record<string, readonly number[]>)[crop] ?? [3, 1];
  const vars = paletteVars(o.pal ?? null, o.mode);
  const z = Math.min(400, Math.max(100, o.zoom ?? 100));
  const pic = o.src && o.src.startsWith("data:image/") ? pictureHtml(o.src, o.alt, `${ratio[0] ?? 3} / ${ratio[1] ?? 1}`) : `<span class="bd-pattern" aria-hidden="true">${BD_ART ? `<span class="bd-watermark">${BD_ART.cover}</span>` : ""}</span>`;
  const s = BRANDING.pictures.kinds.cover.safe_area_pct;
  const safe = o.safe ? `<span class="bd-safe" aria-hidden="true" style="inset: ${s.block}% ${s.inline}%"></span>` : "";
  return `<span class="bd-cover${o.pal ? " bd-branded" : ""}" role="img" aria-label="${bdEsc(o.alt)}" data-crop="${crop}" style="aspect-ratio: ${ratio[0] ?? 3} / ${ratio[1] ?? 1};--bd-zoom:${z / 100};${vars}">${pic}${safe}${changeBtn(o.changeAct, o.changeLabel)}</span>`;
}

// ---- a first look at a picture on the device --------------------------------------------------------------------------------
/** The picture's type from its own bytes, or why it is refused (the same reasons as services/images.py inspect). */
export function sniffPicture(b: Uint8Array): { format: "png" | "jpeg" | "webp" } | { refused: string } {
  const at = (i: number): number => b[i] ?? -1;
  const starts = (sig: number[], off = 0): boolean => sig.every((x, i) => at(off + i) === x);
  if (!b.length) return { refused: "empty" };
  if (starts([0x4d, 0x5a]) || starts([0x7f, 0x45, 0x4c, 0x46]) || starts([0x23, 0x21]) || starts([0x50, 0x4b, 0x03, 0x04])) return { refused: "program" };
  if (starts([0x47, 0x49, 0x46, 0x38])) return { refused: "gif" };
  const text = new TextDecoder("latin1").decode(b.subarray(0, 4096)).toLowerCase();
  if (/<svg|<script|<\?xml|<html|<!doctype|javascript:|<iframe|<object|<embed/.test(text) || text.trimStart().startsWith("<")) return { refused: "svg_or_markup" };
  if (starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return text.slice(0, 256).includes("actl") ? { refused: "animated" } : { format: "png" };
  if (starts([0xff, 0xd8, 0xff])) return { format: "jpeg" };
  if (starts([0x52, 0x49, 0x46, 0x46]) && starts([0x57, 0x45, 0x42, 0x50], 8)) return text.slice(0, 64).includes("anim") ? { refused: "animated" } : { format: "webp" };
  return { refused: "not_a_picture" };
}

// ---- the Brand settings page ----------------------------------------------------------------------------------------------------
export interface BrandPic { src: string; w: number; h: number; sample: boolean; name?: string; state?: "queued" | "sent" | "accepted" | "confirmed" | "failed" }
export interface BrandState {
  name: string; logo: BrandPic | null; cover: BrandPic | null; main: string; second: string; secondOn: boolean;
  zoom: number; x: number; y: number; preview: Mode; crop: "phone" | "computer";
  why: { kind: "logo" | "cover"; reason: string } | null; saved: boolean; available: boolean;
}
export function brandStart(name: string, available = true): BrandState {
  return { name, logo: null, cover: null, main: "", second: "", secondOn: false, zoom: 100, x: 50, y: 50, preview: "light", crop: "phone", why: null, saved: true, available };
}
export interface BrandLook { t: T; icon: (id: string) => string; btn: { primary: string; secondary: string } }

const kept = (st: BrandState): Palette | null => palette(st.main);
const keptSecond = (st: BrandState): Palette | null => (st.secondOn ? palette(st.second) : null);

function bdPreviewHtml(look: BrandLook, st: BrandState): string {
  const t = look.t, p = kept(st), mode = st.preview;
  const page = tokens[mode]["bg-base"], text = tokens[mode]["text-primary"], muted = tokens[mode]["text-secondary"];
  const m = p?.[mode];
  const vars = `--pv-page:${page};--pv-text:${text};--pv-muted:${muted};--pv-fill:${m?.fill ?? tokens[mode]["brand-primary"]};--pv-on-fill:${m?.on_fill ?? tokens[mode]["on-brand"]};`
    + `--pv-ink:${m?.ink ?? tokens[mode]["brand-ink"]};--pv-subtle:${m?.subtle ?? tokens[mode]["brand-subtle"]};--pv-on-subtle:${m?.on_subtle ?? text};`;
  const s = keptSecond(st)?.[mode];
  const chip = s ? `<span class="bd-pv-chip2" style="background:${s.subtle};color:${s.on_subtle}">${bdEsc(t("bd_pv_offer"))}</span>` : "";
  return `<figure class="bd-pv" data-item="preview_${mode}" style="${vars}" aria-label="${bdEsc(t(mode === "light" ? "bd_preview_light" : "bd_preview_dark"))}">`
    + coverHtml({ src: st.cover?.src ?? null, alt: t("bd_cover"), pal: p, mode, crop: st.crop, zoom: st.zoom })
    + `<div class="bd-pv-head">${avatarHtml({ name: st.name, src: st.logo?.src ?? null, size: "l", shape: "square" })}<div><p class="bd-pv-name" dir="auto">${bdEsc(st.name)}</p>`
    + `<p class="bd-pv-sub">${bdEsc(t("bd_pv_open"))}</p></div></div>`
    + `<div class="bd-pv-row"><span class="bd-pv-btn">${bdEsc(t("bd_pv_order"))}</span><span class="bd-pv-link">${bdEsc(t("bd_pv_menu"))}</span></div>`
    + `<p class="bd-pv-chips"><span class="bd-pv-chip">${bdEsc(t("bd_pv_new"))}</span>${chip}</p>`
    + `<figcaption class="bd-pv-cap">${bdEsc(t(mode === "light" ? "bd_preview_light" : "bd_preview_dark"))}</figcaption></figure>`;
}

function picCard(look: BrandLook, st: BrandState, kind: "logo" | "cover"): string {
  const t = look.t, pic = st[kind];
  const why = st.why && st.why.kind === kind ? noticeHtml(t, { level: "error", text: t(`bd_why_${st.why.reason}`), field: `bdFile${kind}`, how: t("bd_fix_picture") }) : "";
  const k = BRANDING.pictures.kinds[kind];
  const rule = t(kind === "logo" ? "bd_logo_rule" : "bd_cover_rule", { min: k.min_side, kb: Math.floor(k.max_bytes / 1024) });
  const show = kind === "logo"
    ? avatarHtml({ name: st.name, src: pic?.src ?? null, size: "l", shape: "square", label: t("bd_logo"), kind: "business", ...(st.available ? { changeAct: "bd:pick:logo", changeLabel: t(pic ? "bd_change" : "bd_add") } : {}) })
    : coverHtml({ src: pic?.src ?? null, alt: t("bd_cover"), pal: kept(st), mode: st.preview, safe: true, crop: st.crop, zoom: st.zoom, ...(st.available ? { changeAct: "bd:pick:cover", changeLabel: t(pic ? "bd_change" : "bd_add") } : {}) });
  const crops = kind === "cover" ? `<div class="bd-seg" role="group" aria-label="${bdEsc(t("bd_crop"))}">${(["phone", "computer"] as const).map((c) => `<button class="${look.btn.secondary}" data-act="bd:crop:${c}" aria-pressed="${st.crop === c}">${bdEsc(t(`bd_crop_${c}`))}</button>`).join("")}</div>`
    + `<p class="bd-note">${bdEsc(t("bd_safe_note"))}</p>` : "";
  const zoom = kind === "cover" && pic ? `<label class="bd-range"><span>${bdEsc(t("bd_zoom"))}</span><input type="range" min="100" max="400" step="10" value="${st.zoom}" data-in="bd:zoom" aria-valuetext="${st.zoom}%"></label>` : "";
  const sample = pic?.sample ? `<p class="bd-sample">${bdEsc(t("bd_sample"))}</p>`
    : pic ? uploadHtml(pic.name ?? t(kind === "logo" ? "bd_logo" : "bd_cover"), pic.state === "queued" ? 0 : 100, pic.state ?? "queued", t) : "";   // nothing shows to others before the cloud's scan
  const upload = st.available
    ? `<label class="${look.btn.secondary} bd-upload" for="bdFile${kind}">${look.icon("ui-plus")}<span>${bdEsc(t(pic ? "bd_change" : "bd_add"))}</span></label>`
      + `<input class="bd-file" id="bdFile${kind}" type="file" accept="image/png,image/jpeg,image/webp" data-file="bd:${kind}" aria-describedby="bdFile${kind}-msg">`
      + `<button class="${look.btn.secondary}" data-act="bd:sample:${kind}">${bdEsc(t("bd_use_sample"))}</button>`
      + (pic ? `<button class="${look.btn.secondary}" data-act="bd:remove:${kind}">${bdEsc(t("bd_remove"))}</button>` : "")
    : noticeHtml(t, { level: "info", text: t("bd_pictures_soon") });
  return `<section class="card bd-card" data-item="${kind}"><h2>${bdEsc(t(kind === "logo" ? "bd_logo" : "bd_cover"))}</h2>`
    + `<div class="bd-show bd-show-${kind}">${show}</div>${sample}${crops}${zoom}${why}<p class="bd-note">${bdEsc(rule)}</p><div class="bd-acts">${upload}</div></section>`;
}

function colourField(look: BrandLook, id: string, field: "main" | "second", value: string, label: string): string {
  const t = look.t, ok = !value || parseColour(value);
  const shown = parseColour(value);
  return `<div class="bd-colour"><label for="${id}">${bdEsc(label)}</label><div class="bd-colour-row">`
    + `<input class="bd-swatch" type="color" value="${shown ? hexOf(shown).toLowerCase() : tokens.light["brand-primary"].toLowerCase()}" data-in="bd:${field}" aria-label="${bdEsc(t("bd_pick"))}">`
    + `<input class="text" id="${id}" data-in="bd:${field}" value="${bdEsc(value)}" maxlength="7" data-count="off" inputmode="text" autocomplete="off" spellcheck="false" dir="ltr" placeholder="${bdEsc(hintFor("colour", t))}" aria-describedby="${id}-msg"></div>`
    + (ok ? "" : noticeHtml(t, { level: "error", text: t("bd_not_colour"), field: id, how: t("fd_type_again") })) + `</div>`;
}

/** The Brand settings page (Business app, /business/settings/brand): logo, cover, colours and a live preview in light and dark.
 *  Every plan, Free included. Payment, PIN and security screens never take this look. */
export function brandSettingsHtml(look: BrandLook, st: BrandState): string {
  const t = look.t, p = kept(st), q = keptSecond(st);
  const adjusted = (p && p.adjusted) || (q && q.adjusted)
    ? noticeHtml(t, { level: "info", text: t("bd_adjusted") }) : "";
  const near = p && p.near_lynkomni ? noticeHtml(t, { level: "info", text: t("bd_near_lynkomni") }) : "";
  const colours = `<section class="card bd-card" data-item="colours"><h2>${bdEsc(t("bd_colours"))}</h2><p class="bd-note">${bdEsc(t("bd_colours_note"))}</p>`
    + colourField(look, "bdMain", "main", st.main, t("bd_main"))
    + (st.logo ? `<button class="${look.btn.secondary}" data-act="bd:fromlogo">${bdEsc(t("bd_from_logo"))}</button>` : "")
    + (st.secondOn ? colourField(look, "bdSecond", "second", st.second, t("bd_second")) + `<button class="${look.btn.secondary}" data-act="bd:second:off">${bdEsc(t("bd_second_remove"))}</button>`
      : `<button class="${look.btn.secondary}" data-act="bd:second:on">${bdEsc(t("bd_second_add"))}</button>`)
    + adjusted + near + `</section>`;
  const preview = `<section class="card bd-card" data-item="preview"><h2>${bdEsc(t("bd_preview"))}</h2><div class="bd-seg" role="group" aria-label="${bdEsc(t("bd_preview"))}">`
    + (["light", "dark"] as const).map((m) => `<button class="${look.btn.secondary}" data-act="bd:preview:${m}" aria-pressed="${st.preview === m}">${bdEsc(t(m === "light" ? "bd_preview_light" : "bd_preview_dark"))}</button>`).join("")
    + `</div>${bdPreviewHtml(look, st)}<p class="bd-note">${bdEsc(t("bd_where"))}</p><p class="bd-note">${bdEsc(t("bd_never"))}</p></section>`;
  const foot = `<div class="bd-foot"><button class="${look.btn.secondary}" data-act="bd:reset" data-item="reset">${bdEsc(t("bd_reset"))}</button>`
    + `<button class="${look.btn.primary}" data-act="bd:save" data-saves ${st.main && !parseColour(st.main) ? "disabled data-why=\"bd_not_colour\"" : ""}>${bdEsc(t("bd_save"))}</button></div>`
    + (st.saved ? "" : `<p class="bd-note" role="status">${bdEsc(t("bd_unsaved"))}</p>`);
  return `<div class="bd" data-bd="settings"><p class="bd-note">${bdEsc(t("bd_intro"))}</p>${picCard(look, st, "logo")}${picCard(look, st, "cover")}${colours}${preview}${foot}</div>`;
}

/** A tap on the page. Returns true when the screen must be drawn again; "save" and "reset" also return what the host records. */
export function brandAct(st: BrandState, act: string, sample: (kind: "logo" | "cover") => BrandPic | null): { redraw: boolean; record?: { main: string | null; second: string | null } } {
  const [area, verb, arg] = act.split(":");
  if (area !== "bd") return { redraw: false };
  if (verb === "crop" && (arg === "phone" || arg === "computer")) st.crop = arg;
  else if (verb === "preview" && (arg === "light" || arg === "dark")) st.preview = arg;
  else if (verb === "second") { st.secondOn = arg === "on"; if (!st.secondOn) st.second = ""; st.saved = false; }
  else if (verb === "remove" && (arg === "logo" || arg === "cover")) { st[arg] = null; st.why = null; st.saved = false; }
  else if (verb === "sample" && (arg === "logo" || arg === "cover")) { st[arg] = sample(arg); st.why = null; st.saved = false; }
  else if (verb === "fromlogo") return { redraw: false };                    // the host reads the logo's pixels and calls brandInput with brandColourFrom
  else if (verb === "reset") { const n = brandStart(st.name, st.available); Object.assign(st, n, { saved: true }); return { redraw: true, record: { main: null, second: null } }; }
  else if (verb === "save") {
    if (st.main && !parseColour(st.main)) return { redraw: true };
    st.saved = true;
    const p = palette(st.main), q = st.secondOn ? palette(st.second) : null;
    return { redraw: true, record: { main: p?.colour ?? null, second: q?.colour ?? null } };
  }
  return { redraw: true };
}
/** Typing or sliding on the page; the host redraws only after a choice, never while a box is being typed in. */
export function brandInput(st: BrandState, field: string, value: string): void {
  const f = field.replace(/^bd:/, "");
  if (f === "main") { st.main = value.trim().toUpperCase(); st.saved = false; }
  else if (f === "second") { st.second = value.trim().toUpperCase(); st.saved = false; }
  else if (f === "zoom") { st.zoom = Math.min(400, Math.max(100, Number(value) || 100)); st.saved = false; }
}
/** A chosen file: its type from its bytes, then its size and shape for the kind; the host reads the picture's width and height. */
export function brandPicture(st: BrandState, kind: "logo" | "cover", bytes: Uint8Array, w: number, h: number, src: string, name?: string): boolean {
  const s = sniffPicture(bytes);
  if ("refused" in s) { st.why = { kind, reason: s.refused }; return false; }
  const why = pictureProblem(kind, w, h, bytes.length);
  if (why) { st.why = { kind, reason: why }; return false; }
  st[kind] = { src, w, h, sample: false, state: "queued", ...(name ? { name } : {}) }; st.why = null; st.saved = false;
  return true;
}
/** The most common clear colour of a logo's pixels (red, green, blue, alpha), as #RRGGBB; null for a logo with no clear colour. */
export function brandColourFrom(rgba: Uint8ClampedArray): string | null {
  const count = new Map<number, number>();
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    if ((rgba[i + 3] ?? 0) < 200) continue;
    const r = rgba[i] ?? 0, g = rgba[i + 1] ?? 0, b = rgba[i + 2] ?? 0;
    const hi = Math.max(r, g, b), lo = Math.min(r, g, b);
    if (hi - lo < 40) continue;                                  // greys, black and white say nothing about the brand
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    count.set(key, (count.get(key) ?? 0) + 1);
  }
  let best = -1, n = 0;
  for (const [k, c] of count) if (c > n) { best = k; n = c; }
  if (best < 0) return null;
  return hexOf([((best >> 8) & 15) * 17, ((best >> 4) & 15) * 17, (best & 15) * 17]);
}
/** The part of a picture kept for the cover at this zoom (shared with the cloud's crop rule). */
export const brandCoverBox = (st: BrandState): [number, number, number, number] | null =>
  st.cover ? cropBox("cover", st.cover.w, st.cover.h, st.zoom, st.x, st.y, (BRANDING.pictures.kinds.cover.crops as Record<string, readonly number[]>)[st.crop] ?? null) : null;
export const brandSafeArea = safeArea;
