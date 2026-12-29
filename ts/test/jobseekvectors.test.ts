/** The person's side of LynkJobs gives the same answers on the device and in the cloud (contract/vectors/jobseek.v1.json, tools/jobseek_vectors.py). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { LiveJobs } from "../src/jobslive.js";
import type { JbStaff } from "../src/jobslive.js";
import { LiveSeek } from "../src/jobseek.js";

interface Walk { seed: number; steps: { at: number; do: string; with: unknown[]; is: unknown }[]; told: string[][]; end: Record<string, unknown> }
const V = JSON.parse(readFileSync(`${existsSync("contract") ? "." : ".."}/contract/vectors/jobseek.v1.json`, "utf8")) as { staff: JbStaff[]; walks: Walk[] };
const flat = (x: unknown): unknown => (x === undefined ? null : JSON.parse(JSON.stringify(x))), camel = (s: string): string => s.replace(/_(\w)/g, (_, c: string) => c.toUpperCase());
for (const w of V.walks) test(`walk ${w.seed}: every step has the same answer and the records end the same`, () => {
  let now = 0; const told: string[][] = [], hear = (...a: string[]): void => { told.push(a); }, H = new LiveJobs(structuredClone(V.staff), () => now, (o) => ({ openJobs: null, contacts: o === "duo" ? 4 : null }), hear), S = new LiveSeek(H, hear);
  w.steps.forEach((s, i) => {
    now = s.at; const [on, name] = s.do.startsWith("H.") ? [H, s.do.slice(2)] : [S, s.do === "save_job" ? "save" : s.do], f = (on as unknown as Record<string, (...x: unknown[]) => unknown>)[camel(name)]!; assert.deepEqual(flat(f.apply(on, structuredClone(s.with))), s.is, `step ${i} ${s.do} ${JSON.stringify(s.with).slice(0, 200)}`);
  });
  assert.deepEqual(told, w.told); for (const k of Object.keys(w.end)) assert.deepEqual(k === "keys" ? Object.fromEntries((S as unknown as { keys: Map<string, string> }).keys) : flat((S as unknown as Record<string, unknown>)[k]), w.end[k], k);
});
