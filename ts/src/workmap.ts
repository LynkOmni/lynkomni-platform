/** LynkHR and LynkProj on LynkMap (catalog/map-places.v1.json hr-map and proj-map): where the units of a business work and how long the way
 *  between two places of work takes, and where a project's site is and how far it reaches. A place is only a name somebody of the business
 *  wrote, with the two numbers of the shared place book; it says nothing about where a person is. The way is over real roads or it is said
 *  that none is known. The map itself is LynkMap's own (ts/src/placemap.ts). */
import { mwLand, mwTown } from "./mapworld.js";
import { PlaceBook } from "./placebook.js";
import { PlaceMap } from "./placemap.js";
import type { PlShow } from "./placemap.js";
import type { LocPlace } from "./location.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
export interface WmRef { id: string; name: string; /** What the card tells about it: the people of a unit, the state of a project. */ note: string; /** How many people it stands for. */ n: number }
export interface WmSite { ref: string; place: string; radius: number | null; by: string }
const wmEsc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
/** The furthest a place may be from a road and still have a way, in metres, and how large a site may be. */
const WM_DOOR = 1_000, WM_LEAST = 10, WM_SITE = 50_000;

/** Minutes by car between two places over the roads the device has, or null where no way is known. */
export function wmMinutes(a: LocPlace, b: LocPlace, at: number, net = mwLand().city().net): number | null {
  const x = net.nearest(a, "car"), y = net.nearest(b, "car"); if (!x || !y || x.m > WM_DOOR || y.m > WM_DOOR) return null;
  if (x.node === y.node) return 1; const r = net.route({ from: x.node, to: y.node, mode: "car", at }); return r.ok ? Math.max(1, Math.ceil((r.s + x.m + y.m) / 60)) : null;
}

export class WorkSites {
  sites: WmSite[] = []; readonly log: { by: string; ref: string; place: string }[] = [];
  /** One place for a unit or a project; a new one takes the old one's place, and an empty one takes it off. */
  set(ref: string, place: string, radius: number | null, by: string): { ok: boolean; why?: string } {
    if (!ref) return { ok: false, why: "wm_why_place" }; if (radius !== null && (!Number.isSafeInteger(radius) || radius < WM_LEAST || radius > WM_SITE)) return { ok: false, why: "wm_why_radius" };
    const p = place.trim(); if (!p && !this.sites.some((s) => s.ref === ref)) return { ok: false, why: "wm_why_place" };
    this.sites = [...this.sites.filter((s) => s.ref !== ref), ...(p ? [{ ref, place: p, radius, by }] : [])]; this.log.push({ by, ref, place: p }); return { ok: true };
  }
}

export interface WmHost { t: Tf; ns: string; slot: string; places?: PlaceBook; refs: () => readonly WmRef[]; /** A project's site has a size; a place of work has the way to the others. */ kind: "hr" | "pj"; now: () => number }
export class WorkMap {
  readonly S = new WorkSites(); private own: PlaceBook | null = null; private f: { ref: string; place: string | null; radius: string | null } = { ref: "", place: null, radius: null }; private map: PlaceMap;
  constructor(private h: WmHost) { this.map = new PlaceMap(h.t, h.ns, h.slot, () => this.book, () => this.what()); }
  get book(): PlaceBook { return this.h.places ?? (this.own ??= new PlaceBook(undefined, mwTown)); }
  private e = (k: string, v?: Record<string, string | number>): string => wmEsc(this.h.t(k, v));
  private get ref(): string { const l = this.h.refs(); return l.some((r) => r.id === this.f.ref) ? this.f.ref : l[0]?.id ?? ""; }
  private what(): PlShow | null {
    const refs = new Map(this.h.refs().map((r) => [r.id, r])), S = this.S.sites.filter((s) => refs.has(s.ref)), by = new Map<string, WmSite[]>(); for (const s of S) by.set(s.place, [...(by.get(s.place) ?? []), s]);
    const at = (p: string): LocPlace | null => this.book.get(p)?.at ?? null;
    return { title: `wm_title_${this.h.kind}`, rule: `wm_rule_${this.h.kind}`, near: true, marks: [...by].map(([place, l]) => { const n = l.reduce((x, s) => x + refs.get(s.ref)!.n, 0); return { key: place, place, text: this.h.kind === "hr" ? String(n) : refs.get(l[0]!.ref)!.name.split(" · ")[0]!.slice(0, 8), name: `${place}: ${l.map((s) => refs.get(s.ref)!.name).join(", ")}` }; }),
      zones: S.flatMap((s) => { const p = at(s.place); return p && s.radius ? [{ zone: { shape: "circle" as const, lat: p[0], lon: p[1], radius_m: s.radius } }] : []; }),
      card: (place) => {
        const here = at(place), others = this.h.kind === "hr" && here ? [...by.keys()].filter((p) => p !== place && at(p)) : [];
        return `<p><strong data-names="off" dir="auto">${wmEsc(place)}</strong></p><ul>${by.get(place)!.map((s) => `<li>${wmEsc(refs.get(s.ref)!.name)} · ${wmEsc(refs.get(s.ref)!.note)}</li>`).join("")}</ul>${others.length ? `<h3>${this.e("wm_way")}</h3><ul>${others.map((p) => { const m = wmMinutes(here!, at(p)!, this.h.now()); return `<li>${wmEsc(p)}: ${m === null ? this.e("cb_why_way") : this.e("po_minutes", { n: m })}</li>`; }).join("")}</ul>` : ""}`;
      } };
  }
  /** The sample's own places, on streets of LynkMap's sample city. */
  sample(rows: readonly (readonly [string, string, LocPlace, number | null])[], who: string): void { for (const [ref, place, at, radius] of rows) { this.book.set(place, at, who); this.S.set(ref, place, radius, who); } }
  html(): string {
    const refs = this.h.refs(); if (!refs.length) return ""; const { ns, slot: s } = this.h, now = this.S.sites.find((x) => x.ref === this.ref);
    const box = (id: string, key: string, label: string, v: string, hint: string, num = false): string => `<label class="of-field" for="${s}${id}"><span>${this.e(label)}</span><input id="${s}${id}" data-in="${ns}:s${key}"${num ? ' inputmode="numeric"' : ""} autocomplete="off" value="${wmEsc(v)}" placeholder="${this.e("of_grid_eg", { x: hint })}"></label>`;
    return `${this.map.html()}<section class="of-form"><h2>${this.e(`wm_set_${this.h.kind}`)}</h2><div class="acl-form"><label class="of-field" for="${s}R"><span>${this.e(this.h.kind === "hr" ? "wf_f_unit" : "po_f_project")}</span><select id="${s}R" data-in="${ns}:sref">${refs.map((r) => `<option value="${wmEsc(r.id)}"${r.id === this.ref ? " selected" : ""}>${wmEsc(r.name)}</option>`).join("")}</select></label>
      ${box("P", "place", "fcm_col_place", this.f.place ?? now?.place ?? "", "Riverside")}${this.h.kind === "pj" ? box("M", "radius", "wm_radius", this.f.radius ?? String(now?.radius ?? ""), "200", true) : ""}</div><div class="acl-acts"><button class="primary" data-act="${ns}:site">${this.e("acl_save")}</button></div></section>`;
  }
  /** Takes a press of its own; null when it is not for the map. */
  act(a: string, who: string): { note: { ok: boolean; text: string } | null } | null {
    if (a !== `${this.h.ns}:site`) return this.map.act(a, who); const now = this.S.sites.find((x) => x.ref === this.ref), r = (this.f.radius ?? String(now?.radius ?? "")).trim(), n = r ? Number(r) : null;
    const out = this.S.set(this.ref, this.f.place ?? now?.place ?? "", n, who); if (out.ok) this.f = { ref: this.ref, place: null, radius: null }; return { note: out.ok ? { ok: true, text: this.h.t("wf_ok_saved") } : { ok: false, text: this.h.t(out.why!, { from: WM_LEAST, to: "50\u00a0000" }) } };
  }
  input(a: string, v: string): boolean {
    const k = a.startsWith(`${this.h.ns}:s`) ? a.slice(this.h.ns.length + 2) : ""; if (k === "ref") this.f = { ref: v, place: null, radius: null }; else if (k === "place") this.f.place = v; else if (k === "radius") this.f.radius = v; else return this.map.input(a, v); return true;
  }
}
