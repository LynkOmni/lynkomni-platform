/** See where something is, on a shared screen (build section 13, blueprint 72.9): a person holds a LynkOmni code up to the device's scanner or
 *  types the number, and sees the customer's steps of that order, delivery or ticket, the same tracker as on their phone. Only customer
 *  steps show: never a name, an address or a position. A code for paying, collecting or joining belongs on the person's own phone, and a
 *  code of another company is never opened. The device's own tickets are found without internet; the rest needs it. */
import { readCode } from "./personscan.js";
import { trackerHtml } from "./trackview.js";
import type { TrackLook } from "./trackview.js";
import type { View } from "./tracking.js";
import { noticeHtml } from "./errorbox.js";

export type ThState = { on: "start" } | { on: "found"; what: string; view: View } | { on: "none" | "phone" | "offline" };
export interface ThPort {
  /** A tracker the device itself holds: a ticket by the number printed on it, or a record it wrote. */
  here: (what: string) => View | null;
  /** The cloud's answer for a public number (LOORD-, LODLV-, LOSHP-, LOTKT-): the customer's view, or null when there is none. */
  cloud: (id: string) => View | null;
  online: () => boolean;
  note: (outcome: "found" | "none" | "phone" | "offline") => void;
}
export const TH_MAX = 512;
const thAddress = "https://shop.lynkomni.com/track/";

export class TrackHere {
  typed = ""; state: ThState = { on: "start" };
  constructor(private p: ThPort) {}
  clear(): void { this.typed = ""; this.state = { on: "start" }; }
  private go(s: ThState): void { this.typed = ""; this.state = s; if (s.on !== "start") this.p.note(s.on); }
  /** What the scanner read or the person typed. */
  look(raw: string): void {
    const text = raw.normalize("NFKC").trim().slice(0, TH_MAX); if (!text) return;
    const bare = text.toUpperCase().replace(/\s+/g, ""), mine = this.p.here(bare); if (mine) { this.go({ on: "found", what: bare, view: mine }); return; }
    const r = readCode(/^LO[A-Z]{2,4}-/.test(bare) ? thAddress + bare : text);
    if (!r.path.startsWith("/track/") || !r.value) { this.go({ on: r.kind === "unknown" || r.kind === "outside" || (r.kind === "open" && !r.value) ? "none" : "phone" }); return; }
    if (!this.p.online()) { this.go({ on: "offline" }); return; }
    const v = this.p.cloud(r.value); this.go(v ? { on: "found", what: r.value, view: v } : { on: "none" });
  }
  act(a: string): boolean { if (!a.startsWith("th:")) return false; if (a === "th:go") this.look(this.typed); else if (a === "th:again") this.clear(); return true; }
  input(k: string, v: string): boolean { if (k !== "th:n") return false; this.typed = v.slice(0, TH_MAX); return true; }

  html(L: TrackLook & { scanner: boolean }): string {
    const { t, esc } = L, s = this.state, btn = (a: string, w: string, cls: string): string => `<button type="button" class="${cls}" data-act="${a}">${esc(w)}</button>`;
    if (s.on === "found") return `<div class="th">${trackerHtml(s.view, L)}<p class="sub"><bdi dir="ltr">${esc(s.what)}</bdi></p><p class="sub">${esc(t("kt_private"))}</p>${btn("th:again", t("kt_another"), "ghost")}</div>`;
    const wrong = s.on === "none" ? noticeHtml(t, { level: "error", field: "th-n", text: t("kth_none"), how: t("kt_none_how") }) : s.on === "phone" ? noticeHtml(t, { level: "info", text: t("kt_phone"), how: t("kt_phone_how") }) : s.on === "offline" ? noticeHtml(t, { level: "warning", text: t("kt_offline"), how: t("kt_offline_how") }) : "";
    return `<div class="th"><p class="th-how">${L.icon("ui-qr")}<span>${esc(t(L.scanner ? "kt_how" : "kt_how_type"))}</span></p><label class="fld" for="th-n"><span>${esc(t("kt_box"))}</span><input id="th-n" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" dir="ltr" data-in="th:n" aria-label="${esc(t("kt_box"))}" placeholder="LOORD-0000-0000-0000" value="${esc(this.typed)}"></label>${wrong}${btn("th:go", t("kt_go"), "primary")}<p class="sub">${esc(t("kt_private"))}</p></div>`;
  }
}
