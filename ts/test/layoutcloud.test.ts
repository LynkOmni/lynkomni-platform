/** LynkLayout's page against the real door (ts/src/layoutcloud.ts, planmine.ts): the page asks exactly what contract/vectors/layout-door.v1.json holds, and shows what the cloud answered. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { LayoutCloud } from "../src/layoutcloud.js";
import type { LcAnswer } from "../src/layoutcloud.js";
import { PlanMine } from "../src/planmine.js";
import type { PvKept } from "../src/planmine.js";

interface Say { who: string; now: number; op: string; a: Record<string, unknown>; r: LcAnswer }
const SAY = (JSON.parse(readFileSync(new URL("../../../contract/vectors/layout-door.v1.json", import.meta.url).pathname, "utf8")) as { say: Say[] }).say, T = SAY[0]!.now, D = 86400;
const rest = (): Promise<void> => new Promise((r) => setTimeout(r, 0));
function page() {
  let i = 0, now = T, net = true, n = 0, kept: string | null = null; const said: string[] = [], t = (k: string, v: Record<string, string | number> = {}): string => `${k}(${Object.values(v).join()})`;
  const call = async (op: string, a: Record<string, unknown>): Promise<LcAnswer> => { if (!net) throw new Error("no connection"); const x = SAY[i++]!; assert.ok(!!x, `asked too much: ${op}`); assert.equal(op, x.op); assert.deepEqual(JSON.parse(JSON.stringify(a)), x.a); return structuredClone(x.r); };
  const host = { now: () => now, after: () => {}, refused: (w: string, name: string) => { said.push(`${w}|${name}`); }, keep: (s: string | null) => { kept = s; }, kept: () => kept, key: () => `k${++n}` }, C = new LayoutCloud(call, host);
  const N = new PlanMine({ t, e: (s) => s, n: String, now: () => now, lang: () => "en", act: "x", btn: (a, w) => `<b data-act="${a}">${w}</b>`, raw: (a, w) => `<b data-act="${a}">${w}</b>`, field: (k) => `<i>${k}</i>`, select: (k) => `<i>${k}</i>`, mine: () => C.mine, tier: () => "free", usd: (c) => `$${c / 100}`, sample: () => false, tell: (_l, x) => { said.push(x); }, cloud: () => C }); N.gone = C.gone;
  return { C, N, said, at: (): number => i, go: (x: number): void => { now = x; }, off: (x: boolean): void => { net = !x; }, kept: () => kept, again: () => new LayoutCloud(call, host), skip: (k: number): void => { i = k; } };
}
const layout = (s: Say): PvKept => { const b = s.a["book"] as { name: string; kind: PvKept["kind"] }; return { name: b.name, kind: b.kind, book: JSON.stringify(b), last: 0 }; };
const keep = (P: ReturnType<typeof page>, m: PvKept): void => { if (!P.C.mine.includes(m)) P.C.mine.unshift(m); P.N.kept(m); };

test("kept, changed without a connection, put away and back: the page asks for exactly this, and each thing once", async () => {
  const P = page(), { C, N } = P; await C.load(); assert.ok(C.loaded && C.cents![1] === 4000); const hall = layout(SAY[1]!), party = layout(SAY[2]!);
  keep(P, hall); keep(P, party); await rest(); await rest(); assert.deepEqual([P.at(), C.waits, P.kept()], [4, 0, null]); assert.equal(C.mine.length, 2); assert.deepEqual(C.mine.map((m) => m.id).sort(), ["L1", "L2"]);
  // the list has no guest in it: the party's guests stay in the cloud until it is opened there, and here, where it was made, they are still at hand
  assert.ok(!JSON.stringify(SAY[3]!.r).includes("Ama")); assert.ok(C.mine.find((m) => m.id === "L2")!.book.includes("Ama"));
  P.off(true); const h = (): PvKept => C.mine.find((m) => m.id === "L1")!, late = SAY[4]!.a["book"]; P.go(T + 10); N.kept(h()); h().book = JSON.stringify(late); P.go(T + 20); N.kept(h()); const at = String(C.mine.findIndex((m) => m.id === "L2")); N.act("smore", at); N.set("s_folder", "Family"); P.go(T + D); N.act("drop", at); await rest();
  assert.equal(C.waits, 3); assert.ok(P.kept()!.includes("Family")); assert.ok(N.list().includes("gl_offline_waiting(3)")); assert.equal(P.again().waits, 3);          // closed and opened again, it still waits
  P.off(false); await C.flush(); assert.deepEqual([C.waits, P.at(), C.mine.length, C.gone.length, P.kept()], [0, 8, 1, 1, null]); assert.ok(N.html().includes("sback:0"));
  N.act("sback", "0"); await rest(); await rest(); assert.deepEqual([C.mine.length, C.gone.length, P.at()], [2, 0, 10]);
  // another device of the same person has only the picture until it opens the party
  const Q = page(); Q.go(T + D); Q.skip(9); await Q.C.load(); const p = Q.C.mine.find((m) => m.id === "L2")!; assert.ok(p.part && !p.book.includes("Ama")); Q.off(true); assert.equal(await Q.C.whole(p), false); Q.off(false); assert.equal(await Q.C.whole(p), true); assert.ok(!p.part && p.book.includes("Ama") && Q.at() === 11);
});
test("No Deletion waits for the partner's answer, which the page can never give", async () => {
  const P = page(), { C, N, said } = P; P.go(T + D); P.skip(11); N.act("spay", "year"); assert.ok(N.html().includes("$20") || N.html().includes("sgo")); P.skip(11); N.act("sgo", ""); await rest(); assert.deepEqual(said, ["not_allowed|"]); assert.equal(C.paying, false);
  await rest(); P.skip(12); N.act("spay", "year"); N.act("sgo", ""); await rest(); await rest(); assert.ok(C.paying && !C.org.forever); assert.ok(N.html().includes("pp_s_waits") && !N.html().includes("spaid")); await C.load(); assert.ok(C.org.forever && !C.paying); assert.ok(N.html().includes("pp_s_is_on"));
  assert.deepEqual(SAY.at(-1)!.r, { ok: false, why: "none" });
});
test("a refused save is said, and does not stop what waits behind it", async () => {
  const said: string[] = [], asked: string[] = [], C = new LayoutCloud(async (op) => { asked.push(op); return op === "save" ? { ok: false, why: "rows" } : { ok: true, layouts: [], org: { tier: "plus", waits: false }, cents: [700, 7000] }; }, { now: () => T, after: () => {}, refused: (w, n) => { said.push(`${w}|${n}`); } });
  const m = { ...layout(SAY[1]!), last: T }; C.mine.push(m); C.save(m); C.push("stop", null); await rest(); await rest(); assert.deepEqual(asked, ["save", "stop", "list"]); assert.deepEqual(said, ["rows|Hall"]); assert.equal(C.mine.length, 0);
});
