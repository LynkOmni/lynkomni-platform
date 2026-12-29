/** The room of a restaurant as the tills show it: LynkLayout's own plan (ts/src/placeplan.ts, drawn by ts/src/plandraw.ts), with where each
 *  table stands, so that ts/src/tablepart.ts can put its buttons on it. A business uses the layout it confirmed in LynkLayout; the previews
 *  use this sample. No second plan maker. */
import { plPut, plStart } from "./placekinds.js";
import { PlacePlan } from "./placeplan.js";
import { pdEdge, pdMini } from "./plandraw.js";
import type { TbRoom } from "./tablepart.js";

const RP_WORDS: Readonly<Record<string, string>> = { pp_bar: "tb_bar", pp_door: "tb_door", pp_toilet: "tb_toilet" };
/** A confirmed layout as a room: every table with its name, its chairs and its middle in percent of the picture. */
export function rpRoom(P: PlacePlan, t: (k: string) => string, esc: (s: string) => string, num: (n: number) => string): TbRoom {
  const e = pdEdge(P), x0 = e.x - 14, y0 = e.y - 14, w = e.w + 28, h = e.h + 28;
  return { svg: pdMini(P, { t: (k) => (RP_WORDS[k] ? t(RP_WORDS[k]!) : ""), esc, num }), w, h, tables: P.parts.filter((p) => p.kind === "table").map((p) => ({ name: P.title(p), chairs: p.chairs, x: ((p.x - x0) * 100) / w, y: ((p.y - y0) * 100) / h })) };
}
/** The sample room of the previews. */
export function rpSample(t: (k: string) => string, esc: (s: string) => string, num: (n: number) => string): TbRoom {
  const P = new PlacePlan(() => 0, (n) => String(n)); plPut(P, "restaurant", plStart("restaurant", { n: 44, big: "4", ter: false }), "", (k, v) => (v?.["name"] !== undefined ? String(v["name"]) : k)); P.b.ok = true; return rpRoom(P, t, esc, num);
}
