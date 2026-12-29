import type { AbFact } from "./arriveboard.js";
import type { TfLive } from "./linefeed.js";

/** What the stops' boards were told (ts/src/arriveboard.ts facts, from LynkMotion or the staff) as live times for the feed, so a board and a
 *  map app never say two different things. The newest word counts, in whatever order they come; a person's word stays until the next one. */
export function tfHeard(facts: readonly AbFact[], now: number): TfLive[] {
  const runs = new Map<string, { run: string; day: string; heard: number; off: boolean; calls: Map<number, { call: number; arrive?: number; leave?: number }> }>(), done = new Set<string>();
  for (const f of [...facts].filter((x) => x.at <= now * 1000).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))) {
    const m = /^(.+)\|(\d{4}-\d{2}-\d{2})\|(\d+)\|(in|out)$/.exec(f.trip); if (!m || f.what === "bay" || f.what === "room") continue;
    const k = `${m[1]}|${m[2]}`, r = runs.get(k) ?? { run: m[1]!, day: m[2]!, heard: 0, off: false, calls: new Map() }, n = Number(m[3]), c = r.calls.get(n) ?? { call: n }, at = Math.floor(f.at / 1000), field = m[4] === "in" ? "arrive" as const : "leave" as const, own = `${k}|${n}|${field}`; runs.set(k, r);
    if (f.what === "cancelled" || f.what === "not_cancelled") r.off = f.what === "cancelled";
    else if (f.what === "expected") { if (f.time === undefined || !Number.isSafeInteger(f.time) || done.has(own)) continue; c[field] = Math.floor(f.time / 1000); }      // once it was here, a late guess changes nothing
    else if (f.what === "here") { c.arrive = at; done.add(`${k}|${n}|arrive`); } else if (f.what === "left") { c.leave = at; done.add(`${k}|${n}|leave`); }
    else { const x = f.what === "not_here" ? "arrive" as const : "leave" as const; delete c[x]; done.delete(`${k}|${n}|${x}`); }
    if (c.arrive === undefined && c.leave === undefined) r.calls.delete(n); else r.calls.set(n, c);
    r.heard = Math.max(r.heard, f.by === "staff" && f.what === "expected" ? now : at);
  }
  return [...runs.values()].filter((r) => r.off || r.calls.size).map((r) => ({ run: r.run, day: r.day, heard: r.heard, ...(r.off ? { off: true } : { calls: [...r.calls.values()].sort((a, b) => a.call - b.call) }) }));
}
