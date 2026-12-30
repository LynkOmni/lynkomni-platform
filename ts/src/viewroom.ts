/** The room of a viewing by video (build section 9B; catalog/property.v1.json video; rules in ts/src/propertyahead.ts): the visitor on their
 *  phone and one of the business in the home. The visitor only looks, so their own camera is never asked for. Nothing is recorded, and
 *  the room is gone once the viewing ends. Drawn only here, in the practice room until the video partner is signed. */
import type { LaView } from "./propertyahead.js";

const vrE = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export function viewRoomHtml(t: (k: string, x?: Record<string, string | number>) => string, v: LaView, me: "visitor" | "staff", names: { home: string; visitor: string }): string {
  const r = v.room ?? { person: false, staff: null }, home = r.staff !== null, both = home && r.person, pane = (name: string, here: boolean): string => `<div class="qv-pane${here ? " in" : ""}"><strong><bdi>${vrE(name)}</bdi></strong></div>`;
  return `<div class="qv-room" role="group" aria-label="${vrE(t("prp_vd_by"))}">${pane(names.home, home)}${pane(names.visitor, r.person)}</div><p role="status">${vrE(t(both ? "prp_vd_both" : "prp_vd_wait"))}</p>${me === "visitor" ? `<p class="note">${vrE(t("prp_vd_look"))}</p>` : ""}<p class="note">${vrE(t("prp_vd_sample"))}</p>`;
}
