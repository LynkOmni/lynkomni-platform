/** Freelance work, shifts and agencies give the same answers on the device and in the cloud (contract/vectors/jobwork.v1.json, tools/jobwork_vectors.py). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { LiveJobs } from "../src/jobslive.js";
import type { JbStaff } from "../src/jobslive.js";
import { LiveWork } from "../src/jobwork.js";

interface Walk { seed: number; steps: { at: number; do: string; with: unknown[]; is: unknown }[]; told: string[][]; asked: unknown[]; end: Record<string, unknown> }
const V = JSON.parse(readFileSync(`${existsSync("contract") ? "." : ".."}/contract/vectors/jobwork.v1.json`, "utf8")) as { staff: JbStaff[]; share_bp: number; walks: Walk[] };
const flat = (x: unknown): unknown => (x === undefined ? null : JSON.parse(JSON.stringify(x))), camel = (s: string): string => s.replace(/_(\w)/g, (_, c: string) => c.toUpperCase());
for (const w of V.walks) test(`walk ${w.seed}: every step has the same answer, the money steps are the same and the records end the same`, () => {
  let now = 0; const told: string[][] = [], asked: unknown[] = [], H = new LiveJobs(structuredClone(V.staff), () => now), W = new LiveWork(H, V.share_bp, (d) => { asked.push({ ...d }); }, (...a) => { told.push(a); });
  w.steps.forEach((s, i) => { now = s.at; const [on, name] = s.do.startsWith("H.") ? [H, s.do.slice(2)] : [W, s.do], f = (on as unknown as Record<string, (...x: unknown[]) => unknown>)[camel(name)]!; assert.deepEqual(flat(f.apply(on, structuredClone(s.with))), s.is, `step ${i} ${s.do} ${JSON.stringify(s.with).slice(0, 200)}`); });
  assert.deepEqual(told, w.told); assert.deepEqual(asked, w.asked); for (const k of Object.keys(w.end)) assert.deepEqual(flat((W as unknown as Record<string, unknown>)[k]), w.end[k], k);
});
