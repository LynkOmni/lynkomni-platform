/** The personal account frame of the one LynkOmni app (INTERFACE UPDATE, master blueprint 73.3, 73.4 and 73.9; section 7): the
 *  person's five places (Home, Track, Scan, Chats, Me) as a bottom bar, a side rail or the first column of the side bar, the pages
 *  of the open place beside or above the page, the one Scan, and the pay focus frame. Places and rules come from
 *  catalog/person-app.v1.json (ts/src/personscan.ts), the bar itself from ts/src/appshell.ts.
 *  No DOM here except the camera watcher: parts return HTML strings and the host binds data-act. Words: web/person (pn_). */
import { tabsHtml } from "./appshell.js";
import type { Icon, T } from "./appshell.js";
import { noticeHtml } from "./errorbox.js";
import type { Layout } from "./interfaces.js";
import { menuOrder } from "./navigation.js";
import { NAV } from "./navigation.generated.js";
import { outLinkHtml } from "./outlink.js";
import { PERSON } from "./person.generated.js";
import { personPlaceOf } from "./personscan.js";
import type { CodeRead, PayStep } from "./personscan.js";
import { readQr } from "./qrread.js";

const pnEsc = (s: string): string => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export interface PersonLook { t: T; icon: Icon; lang: string }
export interface PersonPage { label: string; icon: string }

/** The page a place opens on. */
export const PLACE_START: Record<string, string> = Object.fromEntries(Object.entries(PERSON.places).map(([place, pages]) => [place, pages[0]!]));

/** The five places: a bottom bar on an upright phone (four on a small one), a side rail when turned, on a tablet and on a computer.
 *  Nothing on a focus screen (a payment). badge counts only things that need the person. */
export const personBarHtml = (look: PersonLook, o: { layout: Layout; screen: string; page: string; badge?: (place: string) => number }): string =>
  tabsHtml(NAV, { t: look.t, icon: look.icon, ...(o.badge ? { badge: o.badge } : {}) }, { kind: "person", layout: o.layout, screen: o.screen, current: personPlaceOf(o.page) ?? "home", act: "ptab" });

/** The other pages of the open place, A to Z with the place's own start page first. "list" is the Me page on a phone (one row
 *  each, with its icon); "row" sits above the page; "column" is the second column of the side bar. A place with one page has none. */
export function placeMenuHtml(look: PersonLook, o: { page: string; look: "row" | "column" | "list"; of: (page: string) => PersonPage }): string {
  const place = personPlaceOf(o.page), pages = place ? PERSON.places[place]! : [];
  if (!place || pages.length < 2) return "";
  const shown = o.look === "list" ? pages.filter((p) => p !== o.page) : pages;
  const items = menuOrder(shown.map((id) => ({ id, label: o.of(id).label, ...(id === pages[0] ? { place: "first" as const } : {}) })), look.lang);
  const row = (id: string, label: string, first: boolean): string => `<button type="button" data-act="nav:${pnEsc(id)}"${first ? ' data-place="first"' : ""}${id === o.page ? ' aria-current="page"' : ""}>${o.look === "row" ? "" : look.icon(o.of(id).icon)}<span>${pnEsc(label)}</span></button>`;
  return `<nav class="pn-menu pn-${o.look}" aria-label="${pnEsc(look.t(`nv_${place}`))}"><div class="pn-items" data-order="alpha" data-menu="person:${pnEsc(place)}">${items.map((i) => row(i.id, i.label, i.place === "first")).join("")}</div></nav>`;
}

export interface ScanView { text: string; read: CodeRead | null; camera: "off" | "on" | "none"; online: boolean; samples: readonly { kind: string; text: string }[] }
const SCAN_ICON: Record<string, string> = { pay: "ui-pay-card", collect: "ui-cart", join_queue: "product-queue", connect_emulator: "ui-grid", open: "ui-globe" };

function readHtml(look: PersonLook, v: ScanView): string {
  const { t } = look, r = v.read;
  if (!r) return "";
  if (r.kind === "unknown") return `<div class="pn-read" id="pnRead">${noticeHtml(t, { level: "error", text: t("pn_unknown"), how: t("pn_unknown_fix") })}</div>`;
  if (r.kind === "outside") {
    // outside addresses are only ever followed through the leaving notice (ts/src/outlink.ts), never from the scan itself
    const href = /^https?:/i.test(v.text.trim()) ? v.text.trim() : "";
    return `<div class="pn-read" id="pnRead">${noticeHtml(t, { level: "warning", text: t("pn_outside", { site: r.host }), how: t("pn_unknown_fix") })}${href ? `<p class="pn-out">${outLinkHtml({ href, label: r.host, newTab: t("ol_new_tab") })}</p>` : ""}</div>`;
  }
  return `<div class="pn-read" id="pnRead">${noticeHtml(t, { level: "success", text: t("pn_found") })}<div class="pn-what">${look.icon(SCAN_ICON[r.kind] ?? "ui-globe")}<span><strong>${pnEsc(t(`pn_k_${r.kind}`))}</strong><span class="deeplink" dir="ltr">${pnEsc(r.host + r.path)}</span></span></div>`
    + `${v.online ? "" : noticeHtml(t, { level: "info", text: t("pn_needs_net") })}<div class="actions"><button type="button" class="primary" data-act="scan:go"${v.online ? "" : ` disabled data-why="${pnEsc(t("pn_needs_net"))}"`}>${pnEsc(t("continue"))}</button><button type="button" class="secondary" data-act="scan:clear">${pnEsc(t("cancel"))}</button></div></div>`;
}
/** The one Scan: the camera or the typed address, what the code opens (the person still goes on themselves), and what can be
 *  scanned. Samples are labelled and go through the same check as a real code. */
export function oneScanHtml(look: PersonLook, v: ScanView): string {
  const { t } = look;
  const cam = v.camera === "on" ? `<div class="pn-cam on"><video id="pnVideo" muted playsinline aria-label="${pnEsc(t("pn_camera_on"))}"></video><span class="pn-frame" aria-hidden="true"></span></div><p class="muted" role="status">${pnEsc(t("pn_camera_on"))}</p><button type="button" class="secondary" data-act="scan:stop">${pnEsc(t("pn_stop_camera"))}</button>`
    : `<div class="pn-cam" aria-hidden="true">${look.icon("ui-qr")}<span class="pn-frame"></span></div><button type="button" class="primary" data-act="scan:camera">${pnEsc(t("pn_open_camera"))}</button>${v.camera === "none" ? noticeHtml(t, { level: "info", text: t("pn_no_camera") }) : ""}`;
  const typed = `<label class="pn-typed" for="pnCode"><span>${pnEsc(t("pn_address"))}</span><input id="pnCode" type="text" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" dir="ltr" placeholder="shop.lynkomni.com/…" value="${pnEsc(v.text)}" data-in="pn:code" data-unsaved="off"></label><button type="button" class="secondary" data-act="scan:check">${pnEsc(t("pn_check"))}</button>`;
  const kinds = menuOrder(v.samples.map((s, i) => ({ id: String(i), label: t(`pn_k_${s.kind}`) })), look.lang);
  const list = kinds.map((k) => { const s = v.samples[Number(k.id)]!; return `<li><button type="button" class="pn-sample" data-act="scan:sample:${pnEsc(k.id)}">${look.icon(SCAN_ICON[s.kind] ?? "ui-globe")}<span>${pnEsc(t("pn_sample", { what: k.label }))}</span></button></li>`; }).join("");
  return `<div class="cards pn-scan"><div class="card"><p class="muted">${pnEsc(t("pn_scan_help"))}</p>${cam}</div><div class="card">${readHtml(look, v)}${typed}<h2 class="pn-can">${pnEsc(t("pn_can_scan"))}</h2><ul class="pn-samples" data-order="alpha" data-menu="scan">${list}</ul></div></div>`;
}

export interface PayView { step: PayStep; name: string; handle: string; what: string; amount: string; ways: readonly { id: string; label: string; icon: string }[]; way: string; online: boolean; when?: string; extra?: string }
/** The pay focus frame's head: only Back or Cancel and the connection chip (catalog/navigation.v1.json header.focus). */
export const focusHeadHtml = (look: PersonLook, o: { chip: string; act: string; cancel: boolean }): string =>
  `<header class="pn-focus" role="banner"><button type="button" class="pn-back" data-act="${pnEsc(o.act)}">${look.icon("ui-arrow-left", "ic flip")}<span>${pnEsc(look.t(o.cancel ? "cancel" : "nv_back"))}</span></button>${o.chip}</header>`;
/** The payment itself: who, what for and the full amount first, then the way, then only what the provider answers. */
export function payHtml(look: PersonLook, v: PayView): string {
  const { t } = look;
  const who = `<dl class="pn-bill"><div><dt>${pnEsc(t("pn_pay_to"))}</dt><dd><strong>${pnEsc(v.name)}</strong><span class="sub" dir="ltr">@${pnEsc(v.handle)}</span></dd></div><div><dt>${pnEsc(t("pn_pay_for"))}</dt><dd>${pnEsc(v.what)}</dd></div><div class="pn-total"><dt>${pnEsc(t("pn_pay_total"))}</dt><dd>${pnEsc(v.amount)}</dd></div></dl>`;
  const back = `<button type="button" class="secondary" data-act="pay:close">${pnEsc(t("close"))}</button>`;
  const step = v.step === "review"
    ? `<p class="muted">${pnEsc(t("pn_pay_check"))}</p><fieldset class="pn-ways" data-order="fixed" data-why="most_used"><legend>${pnEsc(t("pn_pay_way"))}</legend>${v.ways.map((w) => `<label><input type="radio" name="pnWay" value="${pnEsc(w.id)}" data-act="toggle:payway:${pnEsc(w.id)}"${w.id === v.way ? " checked" : ""}>${look.icon(w.icon)}<span>${pnEsc(w.label)}</span></label>`).join("")}</fieldset>${v.extra ?? ""}`
      + `${v.online ? "" : noticeHtml(t, { level: "info", text: t("pn_needs_net") })}<div class="actions"><button type="button" class="primary" data-act="pay:send" data-wait${v.online ? "" : ` disabled data-why="${pnEsc(t("pn_needs_net"))}"`}>${pnEsc(t("pn_pay_now", { amount: v.amount }))}</button></div>`
    : v.step === "waiting" ? `${noticeHtml(t, { level: "info", text: t("pn_pay_waiting") })}<div class="actions">${back}</div>`
    : v.step === "done" ? `${noticeHtml(t, { level: "success", text: t("pn_pay_done"), ...(v.when ? { how: v.when } : {}) })}<div class="actions">${back}</div>`
    : `${noticeHtml(t, { level: "error", text: t("pn_pay_failed"), fix: { label: t("fd_try_again"), act: "pay:again" } })}<div class="actions">${back}</div>`;
  return `<div class="card pn-pay">${who}${step}</div>`;
}

/** Looks at the open camera four times a second until it reads a code: with the browser's own reader where there is one, otherwise with
 *  LynkOmni's (ts/src/qrread.ts), so Scan works in every browser. Returns how to stop. Nothing the camera sees is kept or sent. */
export function watchCode(video: () => HTMLVideoElement | null, found: (text: string) => void): () => void {
  type Reader = { detect(v: HTMLVideoElement): Promise<{ rawValue: string }[]> };
  const R = (globalThis as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Reader }).BarcodeDetector;
  let on = true, reader: Reader | null = null;
  try { reader = R ? new R({ formats: ["qr_code"] }) : null; } catch { reader = null; }
  const canvas = document.createElement("canvas"), pen = canvas.getContext("2d", { willReadFrequently: true });
  const own = (v: HTMLVideoElement): string | null => {
    const side = Math.min(v.videoWidth, v.videoHeight), px = Math.min(480, side);
    if (!side || !pen) return null;
    canvas.width = canvas.height = px;
    pen.drawImage(v, (v.videoWidth - side) / 2, (v.videoHeight - side) / 2, side, side, 0, 0, px, px);
    return readQr(pen.getImageData(0, 0, px, px));
  };
  const look = async (): Promise<void> => {
    if (!on) return;
    const v = video();
    let hit: string | null | undefined = null;
    if (v) { try { hit = reader ? (await reader.detect(v))[0]?.rawValue : own(v); } catch { reader = null; } }   // the browser's reader failed: LynkOmni's takes over
    if (hit && on) { on = false; found(hit); return; }
    if (on) window.setTimeout(() => void look(), 250);
  };
  void look();
  return () => { on = false; };
}
