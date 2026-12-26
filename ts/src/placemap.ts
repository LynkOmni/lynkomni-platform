/** "On the map" for any office page (MAP): the business's own places on LynkMap, the one pressed told under it, and a place nobody has placed
 *  yet put in by pasting its two numbers. The page says only what stands where; this part draws it, keeps what was chosen and takes the
 *  presses. A place put in once is known on every page that uses the same PlaceBook. It never holds where a person is now.
 *  Used by LynkTrace, LynkCRM's visits, LynkStock and LynkSurvey. */
import { PageMap } from "./pagemap.js";
import type { PmShow } from "./pagemap.js";
import type { MtOffer } from "./maptools.js";
import type { PlaceBook } from "./placebook.js";
import type { LocPlace } from "./location.js";
import { tmPlace } from "./placetext.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
/** place: the name people use for it; text: what stands on the mark; name: what the mark says to someone who cannot see it. */
export interface PlMark { /** Where it stands by itself, when the service knows it: then `place` is not looked up. */ at?: LocPlace; layer?: string; key: string; place: string; text: string; name: string }
export interface PlShow { /** Ways and zones by their own places, parts to switch off, and a trip to play again. */ /** More places that belong in the first picture. */ look?: readonly LocPlace[]; ways?: readonly { pts: readonly LocPlace[]; gap?: boolean }[]; zones?: PmShow["zones"]; layers?: MtOffer["layers"]; replay?: MtOffer["replay"] | null; /** The marks as a list by distance from the person. */ near?: boolean; /** How many each place stands for, by its name, for a heat map. */ heat?: readonly { place?: string; at?: LocPlace; n: number; /** What makes a square darker instead of how many. */ w?: number }[]; title: string; rule: string; marks: readonly PlMark[]; /** Lines between places, by their names; `gap` is still to come. */ lines?: readonly { from: string; to: string; gap?: boolean }[]; many?: PmShow["many"]; /** What is told under the map about the pressed mark: text already made safe. */ card: (key: string) => string }

const placeMapEsc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export class PlaceMap {
  chosen = ""; private map: PageMap; private asked = ""; private typed = "";
  /** ns: the page's own beginning of its acts, like "of:tc". */
  constructor(private t: Tf, private ns: string, readonly slot: string, private book: () => PlaceBook, private what: () => PlShow | null) { this.map = new PageMap(t, slot, () => this.show()); }
  private show(): PmShow | null {
    const w = this.what(); if (!w) return null; const at = (n: string): LocPlace | null => this.book().get(n)?.at ?? null, seen = new Set<string>(), paths: { pts: LocPlace[]; gap?: boolean }[] = (w.ways ?? []).map((x) => ({ ...x, pts: [...x.pts] }));
    for (const l of w.lines ?? []) { const a = at(l.from), b = at(l.to), k = `${a}|${b}|${!!l.gap}`; if (a && b && a.join() !== b.join() && !seen.has(k)) { seen.add(k); paths.push({ pts: [a, b], ...(l.gap ? { gap: true } : {}) }); } }
    return { label: this.t(w.title), act: `${this.ns}:mspot`, paths, ...(w.many ? { many: w.many } : {}), also: (w.ways ?? []).flatMap((x) => [x.pts[0]!, x.pts.at(-1)!]).concat(w.look ?? []), ...(w.zones ? { zones: w.zones } : {}), offer: { ...(w.layers ? { layers: w.layers } : {}), ...(w.replay ? { replay: w.replay } : {}), ...(w.near ? { near: true } : {}), ...(w.heat ? { heat: w.heat.flatMap((x) => { const p = x.at ?? at(x.place ?? ""); return p ? [{ at: p, n: x.n, ...(x.w === undefined ? {} : { w: x.w }) }] : []; }) } : {}) }, items: w.marks.flatMap((m, i) => { const p = m.at ?? at(m.place); return p ? [{ ...(m.layer ? { layer: m.layer } : {}), id: `m${i}`, at: p, text: m.text, name: m.name, on: m.key === this.chosen }] : []; }) };
  }
  html(): string {
    const w = this.what(); if (!w || !w.marks.length) return ""; const names = w.marks.filter((m) => !m.at).map((m) => m.place), missing = this.book().missing(names), placed = w.marks.some((m) => m.at) || names.some((n) => this.book().get(n)), card = placed && w.marks.some((m) => m.key === this.chosen) ? `<div aria-live="polite">${w.card(this.chosen)}</div>` : "", s = this.slot;
    const put = missing.length ? `<h3>${placeMapEsc(this.t("tcm_places"))}</h3><p class="note">${placeMapEsc(this.t("fcm_places_rule"))} ${placeMapEsc(this.t("tcm_town"))}</p><div class="acl-form"><label class="of-field" for="${s}N"><span>${placeMapEsc(this.t("fcm_col_missing"))}</span><select id="${s}N" data-in="${this.ns}:mwhich">${missing.map((n) => `<option value="${placeMapEsc(n)}"${n === this.asked ? " selected" : ""}>${placeMapEsc(n)}</option>`).join("")}</select></label><label class="of-field" for="${s}P"><span>${placeMapEsc(this.t("fcm_col_place"))}</span><input id="${s}P" data-in="${this.ns}:mtyped" autocomplete="off" value="${placeMapEsc(this.typed)}" placeholder="${placeMapEsc(this.t("of_grid_eg", { x: "-1.9441, 30.0619" }))}"></label></div><div class="acl-acts"><button class="secondary" data-act="${this.ns}:mplaced">${placeMapEsc(this.t("acl_save"))}</button></div>` : "";
    return `<section class="of-form"><h2>${placeMapEsc(this.t(w.title))}</h2><p class="note">${placeMapEsc(this.t(w.rule))}</p>${placed ? this.map.html() : ""}${card}${put}</section>`;
  }
  /** Takes a press of its own; null when the press is not for the map. `note` is what the page then tells. */
  act(a: string, who: string): { note: { ok: boolean; text: string } | null } | null {
    if (a.startsWith(`${this.ns}:mspot:`)) { const ids = a.split(":").at(-1)!.split("+"), k = this.what()?.marks[Number(ids[0]!.slice(1))]?.key ?? ""; this.map.pressed(ids); this.chosen = this.chosen === k ? "" : k; return { note: null }; }
    if (a !== `${this.ns}:mplaced`) return null;
    const list = this.book().missing((this.what()?.marks ?? []).filter((m) => !m.at).map((m) => m.place)), r = this.book().set(list.includes(this.asked) ? this.asked : list[0] ?? "", tmPlace(this.typed), who); if (r.ok) this.asked = this.typed = "";
    return { note: r.ok ? { ok: true, text: this.t("fcm_ok_places", { n: 1 }) } : { ok: false, text: this.t(r.why!) } };
  }
  input(a: string, v: string): boolean { if (a === `${this.ns}:mwhich`) this.asked = v; else if (a === `${this.ns}:mtyped`) this.typed = v; else return false; return true; }
}
