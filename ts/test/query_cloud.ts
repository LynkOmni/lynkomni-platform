/** A device's LynkQuery page beside the real door of the cloud (tests/query_door_lines.py), for the tests that need both. */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { after } from "node:test";
import { fileURLToPath } from "node:url";
import { QyLink } from "../src/querylink.js";
import type { QyCall } from "../src/querylink.js";
import type { QyDoors } from "../src/querylive.js";
import { QueryView } from "../src/queryview.js";
import type { QsWorld } from "../src/querysample.js";

export const ROOT = new URL("../../../", import.meta.url), read = (p: string): unknown => JSON.parse(readFileSync(new URL(p, ROOT), "utf8").replaceAll("{me}", "LynkQuery").replaceAll("{ads}", "LynkAds")), W = { ...(read("web/fields/strings.en.json") as Record<string, string>), ...(read("web/query/strings.en.json") as Record<string, string>) } as Record<string, string>, C = read("web/querychecks/strings.en.json") as Record<string, string>;
const cloud = spawn("python3", ["-W", "ignore", fileURLToPath(new URL("tests/query_door_lines.py", ROOT))], { stdio: ["pipe", "pipe", "inherit"] }), lines = createInterface({ input: cloud.stdout })[Symbol.asyncIterator]();
after(() => cloud.kill());
let T = 1798156800; export const clock = (): number => T; export const say = async (x: unknown): Promise<unknown> => { cloud.stdin.write(`${JSON.stringify(x)}\n`); return JSON.parse((await lines.next()).value as string); };
export const later = async (days: number, ...clock: string[]): Promise<string[]> => { const r = (await say({ days, clock })) as { now: number; ran: string[] }; T = r.now; return r.ran; };
export const tick = async (n: number): Promise<void> => { T = ((await say({ tick: n })) as { now: number }).now; };
export const store = (): { v: string | null; read(): string | null; write(v: string | null): void } => ({ v: null, read() { return this.v; }, write(v) { this.v = v; } });
let n = 0; export const random = (): string => `visit${String(++n).padStart(15, "0")}`;
export type Net = { on: boolean; lose: number; calls: QyCall[] };
export const device = (me: string, role: string, keep = store(), net: Net = { on: true, lose: 0, calls: [] }, id = `phone-${me}`, doors: QyDoors = {}) => {
  const post = async (body: QyCall): Promise<unknown> => { if (!net.on) throw new Error("no connection"); net.calls.push(body); const r = await say({ me, role, device: id, body }); if (net.lose-- > 0) throw new Error("the answer was lost"); return r; };
  return { link: new QyLink(me, post, keep, () => T, random, doors), keep, net };
};
export const view = (w: QsWorld, link: QyLink): QueryView => { const v = new QueryView({ t: (x, y = {}) => { const s = W[x] ?? C[x]; assert.ok(s !== undefined, x); return s.replace(/\{(\w+)\}/g, (_, k: string) => String(y[k])); }, num: String, money: (x) => `$${x}`, day: (d) => d, chip: (s) => s, since: () => link.at, open: (s) => void link.sync(s) }, w); v.fresh(w); return v; };
