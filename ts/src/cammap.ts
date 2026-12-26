/** The business's own sites and cameras on LynkMap (MAP; catalog/connections.v1.json cctv-map; CCTV UPDATE point 17): each site with what
 *  is open there, each camera where somebody put it with what it can see as a slice of the ground, and nobody else's cameras ever. A
 *  person sees only the cameras they may look at. Used by the control room (web/emulators/cctv-room) and drawn by LynkMap's own frame. */
import type { LiveCameras } from "./camlive.js";
import { fmGroups } from "./fleetmap.js";
import type { FleetMap, FmMark, FmShow, FmZone } from "./fleetmap.js";
import type { LocPlace } from "./location.js";

/** How wide a camera looks, in degrees (a working value; most fixed cameras see about this much). */
const CMP_WIDE = 80, CMP_STEP = 10, CMP_DEG_M = 111_320;
/** What a camera sees from where it hangs: a slice of the ground. dir: degrees from north, clockwise. */
export function cmpSight(at: LocPlace, dir: number, reach_m: number): LocPlace[] {
  const to = (deg: number): LocPlace => { const a = (deg * Math.PI) / 180, up = (Math.cos(a) * reach_m * 1e6) / CMP_DEG_M, side = (Math.sin(a) * reach_m * 1e6) / (CMP_DEG_M * Math.max(0.01, Math.cos((at[0] * Math.PI) / 180e6))); return [Math.round(at[0] + up), Math.round(at[1] + side)]; };
  const out: LocPlace[] = [[...at]]; for (let d = -CMP_WIDE / 2; d <= CMP_WIDE / 2; d += CMP_STEP) out.push(to(dir + d)); return out;
}
export interface CmpHost { t: (k: string, v?: Record<string, string | number>) => string; name: (camera: string) => string; num: (n: number) => string; me: () => string }
/** Marks that would cover each other become one with their number; a press on it opens the site. */
export function cmpShow(C: LiveCameras, alarms: readonly { site: string; camera: string | null }[], h: CmpHost, map: FleetMap): FmShow | null {
  const mine = C.cameras.filter((c) => c.spot && C.can(h.me(), c.id, "live")), sites = C.sites.filter((s) => s.spot); if (!sites.length && !mine.length) return null;
  const open = (f: (a: { site: string; camera: string | null }) => boolean): number => alarms.filter(f).length;
  const dots = [...sites.map((s) => { const n = open((a) => a.site === s.id); return { id: s.id, at: s.spot!, text: `${n ? "! " : ""}${s.name}`, layer: "sites", act: `site:${s.id}`, name: `${s.name}${n ? `, ${h.t("cv_mp_open", { n: h.num(n) })}` : ""}`, hot: n > 0 }; }),
    ...mine.map((c) => { const n = open((a) => a.camera === c.id); return { id: c.id, at: c.spot!.at, text: n ? "!" : h.name(c.id).slice(0, 1), layer: "cams", act: `camera:${c.id}`, name: `${h.name(c.id)}${n ? `, ${h.t("cv_mp_open", { n: h.num(n) })}` : ""}`, hot: n > 0 }; })];
  const at = dots.map((d) => d.at), key = dots.map((d) => d.id + d.at.join()).join(";");
  const marks = fmGroups(map.spots(at)).map((g): FmMark => { const all = g.map((i) => dots[i]!), one = all.length === 1, d = all.find((x) => x.layer === "sites") ?? all[0]!; return { id: `m${all[0]!.id}`, at: d.at, layer: d.layer, text: one || d.layer === "sites" ? d.text : `×${all.length}`, look: d.layer === "sites" ? "word" : one ? (d.hot ? "stop" : "still") : "many", press: { act: d.act, name: all.map((x) => x.name).join(", "), on: false } }; });
  const zones = mine.map((c): FmZone => ({ shape: "polygon", points: cmpSight(c.spot!.at, c.spot!.dir, c.spot!.reach_m) }));
  return { key, label: h.t("cv_mp_t"), marks, zones, zone_layers: zones.map(() => "sight"), fit: at, offer: { layers: [{ id: "sites", name: h.t("cv_sites") }, { id: "cams", name: h.t("cv_cameras") }, { id: "sight", name: h.t("cv_mp_sight") }] } };
}
