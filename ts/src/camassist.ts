/** LynkAssist in LynkCCTV (master blueprint section 89; the actions and their "never" lines are in catalog/assist.v1.json). Each skill
 *  only reads the site's own records and gives back facts, each with the record it came from; the screen puts them into words. Nothing
 *  here changes a record, looks at a face, says who somebody is or decides an answer. */
import { ckColours } from "./camask.js";
import type { LiveCameraAlarms } from "./camalarmlive.js";
import type { LiveCameraWatch } from "./camwatchlive.js";
import type { LiveVisitor } from "./camvisitor.js";

export type CaWhat = "late" | "camera" | "recorder" | "plate" | "request" | "disk";
export interface CaFact { what: CaWhat; /** The camera, recorder, plate match or request it came from. */ source: string; /** Whole days until an answer is due, or how many percent of the disk are used. */ n: number }
const CA_ORDER: readonly CaWhat[] = ["late", "camera", "recorder", "plate", "request", "disk"], CA_DAY = 86_400, CA_FULL = 95;

/** What needs a person at one site besides the open alarms, the most pressing first. */
export function caToday(A: LiveCameraAlarms, Q: LiveCameraWatch, site: string, by: string): CaFact[] {
  const C = A.c, T = C.now(), out: CaFact[] = [];
  for (const r of C.requests) if (r.site === site && r.state === "asked") out.push({ what: T >= r.due ? "late" : "request", source: r.id, n: Math.max(0, Math.ceil((r.due - T) / CA_DAY)) });
  for (const c of C.cameras) if (c.site === site && !c.off && c.at.state !== "ok") out.push({ what: "camera", source: c.id, n: 0 });
  for (const r of C.recorders) if (r.site === site) { if (C.quiet(r.id)) out.push({ what: "recorder", source: r.id, n: 0 }); const used = Math.round((r.used * 100) / r.disk); if (used >= CA_FULL) out.push({ what: "disk", source: r.id, n: used }); }
  for (const m of Q.matches) if (m.state === "check" && C.camera(m.camera)?.site === site && C.can(by, m.camera, "recorded")) out.push({ what: "plate", source: m.id, n: 0 });
  return out.sort((a, b) => CA_ORDER.indexOf(a.what) - CA_ORDER.indexOf(b.what) || a.n - b.n || (a.source < b.source ? -1 : 1));
}
/** Where a person who asked for their own video may be: people seen where and when they were, by the clothes they wrote about, the ones
 *  that fit first. Only somewhere to look first; the member of staff looks and decides. One question is one look in the log. */
export function caThem(Q: LiveCameraWatch, V: LiveVisitor, request: string, by: string, most = 4): { id: string; fits: boolean }[] {
  const C = Q.a.c, r = C.requests.find((x) => x.id === request), w = V.asks.find((x) => x.request === request && x.over === null); if (!r || !w || r.state !== "asked") return [];
  const said = ckColours(w.wear, w.lang), L = Q.find({ kind: "person", cameras: r.cameras, from: r.start, until: r.end }, by) ?? [];
  return L.map((s) => ({ id: s.id, from: s.from, known: s.colour !== null, fits: s.colour !== null && said.includes(s.colour) })).filter((s) => s.fits || !s.known || !said.length).sort((a, b) => Number(b.fits) - Number(a.fits) || a.from - b.from).slice(0, most).map(({ id, fits }) => ({ id, fits }));
}
