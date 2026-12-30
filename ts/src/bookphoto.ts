/** A business's own photos on LynkBooking's pages (section 8; blueprint 64.12.12): the page's side of services/booking_photos.py. A photo travels where a drawing's name does, so every page that shows a
 *  drawing shows the business's own photo instead, with its words for who cannot see it. Without one, or while pictures have no address yet, the drawing stays. Words bc_ph_ (web/bookcust). */
import { pictureHtml } from "./placeholder.js";

export interface BdPhoto { id: string; alt: string; src: string | null }
export const BP_REASONS = { harmful: "bc_ph_r_harmful", adult: "bc_ph_r_adult", copies_a_brand: "bc_ph_r_copies", not_theirs: "bc_ph_r_theirs", other: "bc_ph_r_other" } as const;
const BP_MARK = "photo:";
/** The names of a business's photos that have an address, the cover first. */
export const bpNames = (l: readonly BdPhoto[] | undefined): string[] => (l ?? []).filter((p) => p.src).map((p) => BP_MARK + JSON.stringify({ id: p.id, alt: p.alt, src: p.src }));
export const bpRead = (name: string): BdPhoto | null => (name.startsWith(BP_MARK) ? (JSON.parse(name.slice(BP_MARK.length)) as BdPhoto) : null);
/** The own photos when there are any, else the drawings. */
export const bpOr = (l: readonly BdPhoto[] | undefined, drawn: readonly string[]): readonly string[] => { const own = bpNames(l); return own.length ? own : drawn; };
/** One picture in its frame: a photo is read out by its words, a drawing says nothing. */
export function bpThumb(name: string, cls: string, drawn: string): string { const p = bpRead(name); return p ? `<span class="${cls} bk-photo">${pictureHtml(p.src!, p.alt, "3 / 2")}</span>` : `<span class="${cls}" aria-hidden="true">${drawn}</span>`; }
export interface BpLook { t: (k: string, v?: Record<string, string>) => string; e: (s: string) => string; num: (n: number) => string; act: string; info: (text: string) => string; /** The photo somebody reports, and the one that was. */ open: string; told: string }
/** Every photo large, by group, each with a way to report it. */
export function bpGallery(groups: readonly { title: string; pics: readonly string[] }[], x: BpLook): string {
  const g = groups.map((y) => ({ title: y.title, l: y.pics.map(bpRead).filter((p): p is BdPhoto => !!p) })).filter((y) => y.l.length), n = g.reduce((k, y) => k + y.l.length, 0); if (!n) return ""; const b = (a: string, w: string): string => `<button type="button" class="secondary" data-act="${x.act}:${x.e(a)}">${x.e(w)}</button>`;
  return `<details class="bc-card bk-gallery"${x.open || x.told ? " open" : ""}><summary>${x.e(x.t("bc_ph_all", { n: x.num(n) }))}</summary>${g.map((y) => `${y.title ? `<h3 data-names="off">${x.e(y.title)}</h3>` : ""}<ul class="bk-photos" data-order="fixed" data-why="most_used">${y.l.map((p) => `<li>${pictureHtml(p.src!, p.alt, "3 / 2")}<span class="bc-sub" data-names="off">${x.e(p.alt)}</span>${x.told === p.id ? x.info(x.t("bc_ph_told")) : x.open === p.id ? `<fieldset class="bc-acts" data-order="fixed" data-why="safety"><legend>${x.e(x.t("bc_ph_why"))}</legend>${Object.entries(BP_REASONS).map(([r, w]) => b(`phs:${p.id}:${r}`, x.t(w))).join("")}</fieldset>` : b(`phr:${p.id}`, x.t("bc_ph_report"))}</li>`).join("")}</ul>`).join("")}</details>`;
}
