/** Pictures of the dishes and items a shop sells, on every LynkPOS screen: chosen or taken on the device, checked by every picture rule
 *  and LynkOmni's own scan before anything is sent (ts/src/picturefile.ts), and shown to customers only after the cloud checked it again
 *  (services/images.py). Nothing here waits for a picture: an item without one looks as it always did. Words: web/shell (prefix bd_). */
import { markedPictureHtml, pictureProblemsHtml, pictureRulesHtml } from "./brandview.js";
import { pictureHtml, uploadHtml } from "./placeholder.js";
import { pfFix, pfRead } from "./picturefile.js";
import type { PfRead } from "./picturefile.js";

export interface TwHost {
  /** Draws the screen again: reading a picture takes a moment. */ draw: () => void;
  /** Whether the cloud can check it now. */ online: () => boolean;
  /** The device writes the picture's event: its id, its kind and its fingerprint, never the picture. */ emit?: (type: "PictureAdded" | "PictureRemoved", payload: Record<string, unknown>) => void; id?: () => string;
}
export interface TwPicture { src: string; /** Until the cloud's own check says yes, only staff see it. */ checked: boolean }
const twEsc = (s: unknown): string => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export class TillPics {
  readonly kept: Record<string, TwPicture> = {}; private last: PfRead | null = null; private sku = ""; private print: Record<string, string> = {}; private ids: Record<string, string> = {};
  constructor(private readonly t: (k: string, v?: Record<string, string | number>) => string, private readonly btn: (act: string, word: string) => string, private readonly h: TwHost, /** Only who may change the goods may change their picture; another member of staff needs their yes. */ private readonly may: (run: () => void) => void) {}
  /** An item's step opens or shuts: what was wrong with the last picture goes. */
  open(sku: string): void { this.sku = sku; this.last = null; }
  /** The small picture on a tile or a line: staff see it at once, customers once it is checked. The name stands beside it, so it says nothing. */
  tile(sku: string, customer = false): string { const p = this.kept[sku]; return p && (p.checked || !customer) ? `<span class="tp-pic" aria-hidden="true">${pictureHtml(p.src, "", "1 / 1")}</span>` : ""; }
  html(sku: string, name: string): string {
    const p = this.kept[sku], L = this.sku === sku ? this.last : null;
    return `<section class="tp-picbox" aria-label="${twEsc(name)}">${p ? `<span class="tp-pic tp-big">${pictureHtml(p.src, name, "1 / 1")}</span>${p.checked ? "" : `${uploadHtml(name, this.h.online() ? 100 : 0, this.h.online() ? "sent" : "queued", (k) => this.t(k))}<p class="tp-note" role="status">${twEsc(this.t("bd_me_wait"))}</p>`}` : ""}${L?.problems.length ? `${markedPictureHtml(this.t, L.src, L.problems)}${pictureProblemsHtml(this.t, L.problems, "tp:pic", "tpPic")}` : ""}
      <div class="tp-row"><input class="tp-file" id="tpPic" type="file" accept="image/png,image/jpeg,image/webp" data-tpfile="${twEsc(sku)}"><label class="tp-chip" for="tpPic">${twEsc(this.t(p ? "bd_change" : "bd_add"))}</label>${p ? this.btn(`pic:drop:${sku}`, this.t("bd_remove")) : ""}</div>${p ? "" : pictureRulesHtml(this.t, "product_photo")}</section>`;
  }
  /** Prints of the other pictures, so the same picture is not put on two items by mistake. */
  private prints(): string[] { return Object.entries(this.print).filter(([k]) => k !== this.sku).map(([, v]) => v); }
  private came(sku: string, r: PfRead): void {
    if (sku !== this.sku) return; this.last = r; if (!r.problems.length) this.may(() => { this.keep(sku, r.src, r.print); }); this.h.draw();
  }
  private keep(sku: string, src: string, print: string): void { this.off(sku); this.kept[sku] = { src, checked: false }; this.print[sku] = print; this.last = null; this.wrote(sku); this.check(sku); }
  /** An item that has no number yet is written down once it has one. */
  private wrote(sku: string): void {
    const p = this.kept[sku], id = this.h.id?.(); if (!sku || !p || !id || !this.h.emit) return; this.ids[sku] = id;
    void crypto.subtle?.digest("SHA-256", new TextEncoder().encode(p.src)).then((d) => { if (this.ids[sku] === id) this.h.emit!("PictureAdded", { picture_id: id, kind: "product_photo", sha256: Array.from(new Uint8Array(d), (x) => x.toString(16).padStart(2, "0")).join(""), for_id: sku, order_index: 0 }); });
  }
  private off(sku: string): void { const id = this.ids[sku]; delete this.ids[sku]; if (id) this.h.emit?.("PictureRemoved", { picture_id: id }); }
  /** The cloud's answer, on a sample device: it comes a moment later, and only while the network is there. */
  private check(sku: string): void { if (typeof window === "undefined") return; const p = this.kept[sku]!; window.setTimeout(() => { if (this.kept[sku] !== p || p.checked) return; if (this.h.online()) this.answer(sku, true); else this.check(sku); }, 4_000); }
  /** Only the cloud says this: the picture is safe to show, or it goes. */
  answer(sku: string, ok: boolean): void { const p = this.kept[sku]; if (!p) return; if (ok) p.checked = true; else this.drop(sku); this.h.draw(); }
  drop(sku: string): void { if (!this.kept[sku]) return; delete this.kept[sku]; delete this.print[sku]; this.last = null; this.off(sku); }
  file(sku: string, f: Blob, name: string): void { this.sku = sku; pfRead("product_photo", f, name, this.prints(), (r) => this.came(sku, r)); }
  act(how: string, sku: string): void {
    if (how === "drop") { this.may(() => { this.drop(sku); }); return; } const L = this.last, at = this.sku; if (!L) return;
    if (how === "ask") { this.may(() => { this.off(at); this.kept[at] = { src: L.src, checked: false }; this.last = null; this.wrote(at); }); return; }   // a person at LynkOmni decides: it stays hidden until then
    pfFix("product_photo", how, L, this.prints(), (r) => this.came(at, r));
  }
  /** A new item got its number. */
  renamed(from: string, to: string): void { const p = this.kept[from]; if (!p || from === to) return; this.kept[to] = p; delete this.kept[from]; this.print[to] = this.print[from] ?? ""; delete this.print[from]; this.wrote(to); if (!p.checked) this.check(to); }
}
