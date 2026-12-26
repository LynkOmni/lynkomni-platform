/** A map inside an office page (MAP): LynkMap's one map part (ts/src/fleetmap.ts) on the light world, with marks people can press and marks
 *  put together while they would cover each other. The page only says what stands where; the map finds its place on the page after each
 *  drawing, keeps the person's own zoom, and keeps the keyboard on the mark pressed last. Used by LynkCRM and LynkTrace. */
import { FleetMap, fmGroups } from "./fleetmap.js";
import type { FmMark, FmShow, FmZone } from "./fleetmap.js";
import type { MtOffer } from "./maptools.js";
import type { LocPlace } from "./location.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
/** id: letters, digits and dashes only, because it travels in the mark's own press. */
export interface PmItem { /** The part of the map it belongs to, when the page offers layers. */ layer?: string; id: string; at: LocPlace; text: string; name: string; on: boolean }
export interface PmShow { /** Several marks may be chosen at once, so an area a person drew can choose all in it. */ several?: boolean; /** Settings this page offers besides the ones every map has. */ offer?: MtOffer; label: string; act: string; items: readonly PmItem[]; /** Zones with their layer, and more places that belong in the first picture. */ zones?: readonly { zone: FmZone; layer?: string }[]; also?: readonly LocPlace[]; paths?: FmShow["paths"]; /** What several marks together say; the number of them when not given. */ many?: (items: readonly PmItem[]) => string }

export class PageMap {
  private fm: FleetMap | null = null; private lang = ""; private last: string[] = []; private back = false;
  constructor(private t: Tf, readonly slot: string, private what: () => PmShow | null) {}
  /** The place on the page. The page is put on the screen right after this text is made and before anything is painted; then the map moves in. */
  html(): string { if (typeof document !== "undefined") queueMicrotask(() => this.show()); return `<div class="fcm-map" id="${this.slot}"></div>`; }
  pressed(ids: string[]): void { this.last = ids; this.back = true; }
  forget(): void { this.last = []; }
  /** Which of these are in the picture now. */
  inView(at: readonly LocPlace[]): boolean[] { return (this.fm?.spots(at) ?? []).map(Boolean); }
  private show(): void {
    const slot = document.getElementById(this.slot), s = slot && this.what(); if (!slot || !s) return;
    const lang = slot.closest<HTMLElement>("[lang]")?.lang || "en";
    this.lang = lang; this.fm ??= new FleetMap({ t: this.t, all: () => this.t("of_show_all"), dark: () => !!document.getElementById(this.slot)?.closest(".dark"), locale: () => this.lang, moved: () => this.show() });
    const at = s.items.map((d) => d.at), fit = [...at, ...(s.also ?? [])], key = s.items.map((d) => d.id + d.at.join()).join(";");
    if (!this.fm.ready(slot, key, fit)) return;
    const spots = this.fm.spots(at), wide = s.items.map((d) => (d.text.length > 4 ? d.text.length * 7 + 16 : 0)), layers = [...new Set(s.items.map((d) => d.layer))];      // marks of two layers are never put together: one of them may be switched off
    const marks = layers.flatMap((l) => fmGroups(spots.map((p, i) => (s.items[i]!.layer === l ? p : null)), 38, wide)).map((g): FmMark => {
      const all = g.map((i) => s.items[i]!), one = all.length === 1, on = all.filter((d) => d.on).length;
      return { ...(all[0]!.layer ? { layer: all[0]!.layer } : {}), id: `c${all[0]!.id}`, at: one ? all[0]!.at : [Math.round(all.reduce((n, d) => n + d.at[0], 0) / all.length), all[0]!.at[1]], text: one ? all[0]!.text : s.many?.(all) ?? `×${all.length}`, look: one ? "moving" : "many",
        press: { act: `${s.act}:${all.map((d) => d.id).join("+")}`, name: all.map((d) => d.name).join(", "), on: on === all.length || (on ? "mixed" : false) } };
    });
    this.fm.show(slot, { key, label: s.label, marks, fit, ...(s.zones?.length ? { zones: s.zones.map((z) => z.zone), zone_layers: s.zones.map((z) => z.layer ?? "") } : {}), ...(s.paths ? { paths: s.paths } : {}), offer: { ...s.offer, ...(s.offer?.near ? { near: s.items.map((d) => ({ at: d.at, name: d.name, act: `${s.act}:${d.id}` })) } : {}), inside: { items: s.items, ...(s.several ? { act: s.act } : {}) } }, toward: s.items.filter((d) => this.last.includes(d.id)).map((d) => d.at) });
    if (this.back) { this.back = false; const own = (b: HTMLElement): string[] => (b.dataset["act"] ?? "").split(":").at(-1)!.split("+"); [...slot.querySelectorAll<HTMLElement>("button.fm-mark")].find((b) => own(b).includes(this.last[0] ?? ""))?.focus({ preventScroll: true }); }
  }
}
