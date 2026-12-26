/** A driver's toll roads, gates and car parks on LynkMap (MAP; catalog/connections.v1.json gate-map): the roads LynkGate charges for as
 *  lines, and the person's own gate and car parks as marks. It only shows places; where the driver is now stays on the phone. Used by
 *  LynkGate Pass (web/emulators/gate-pass). */
import type { FmShow } from "./fleetmap.js";
import type { LocPlace } from "./location.js";

export interface GmRoad { id: string; name: string; line: readonly LocPlace[] }
export interface GmPlace { id: string; name: string; at: LocPlace }
export function gmShow(roads: readonly GmRoad[], places: readonly GmPlace[], t: (k: string) => string, wait: ReadonlySet<string> = new Set()): FmShow | null {
  if (!roads.length && !places.length) return null; const lines = roads.filter((r) => r.line.length > 1);
  return { key: [...lines, ...places].map((x) => x.id).join(), label: [t("ga_mp_t"), ...lines.map((r) => r.name), ...places.map((p) => p.name)].join(". "),
    marks: [...places.map((p) => ({ id: p.id, at: p.at, text: p.name, look: "word" as const, layer: "places" })), ...lines.map((r) => ({ id: r.id, at: r.line[Math.floor(r.line.length / 2)]!, text: r.name, look: "word" as const, layer: "roads" }))],
    paths: lines.map((r) => ({ pts: [...r.line], ...(wait.has(r.id) ? { gap: true } : {}) })), fit: [...places.map((p) => p.at), ...lines.flatMap((r) => r.line)],
    offer: { layers: [{ id: "roads", name: t("ga_o_road") }, { id: "places", name: t("ga_mp_gates") }] } };
}
