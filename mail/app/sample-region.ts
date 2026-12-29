/** Where data stays in the made-up company: a move takes a few looks and then it is there. */
import type { Answer } from "./door.js"; import { HERE, type RegionState } from "../src/region.js";
export function sampleRegion(note: (call: string, a: Record<string, unknown>) => void): (name: string, a: Record<string, unknown>) => Answer | null {
  let r: RegionState = { ...HERE }, begun = 0; const steps = (): void => { if (!r.phase) return; const s = (Date.now() - begun) / 1000, to = r.phase === "going" ? r.other! : r.at; if (s > 24) r = { ...HERE, at: to, born: to, since: Date.now() }; else if (s > 16) r = { ...r, at: to, other: r.phase === "going" ? r.at : r.other, phase: "sweeping", done: 11, all: 11 }; else r = { ...r, done: Math.max(0, Math.floor(s - 5)), all: s > 5 ? 11 : 0, files: Math.min(6741, Math.floor(s * 1400)) }; };
  return (name, a) => { switch (name) {
    case "run.region": steps(); return { v: { ...r, list: ["eu", "us"], smart: "here", stays: ["eu"] } };
    case "run.region.set": if (r.phase) return { error: "region_moving" }; r = { ...r, other: String(a["to"]), phase: "going", since: Date.now(), done: 0, all: 0, files: 0 }; begun = Date.now(); note(name, a); return { v: null };
    default: return null;
  } };
}
