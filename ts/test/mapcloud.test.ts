import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MapCloudSide } from "../src/mapcloud.js";
import type { McAnswer } from "../src/mapcloud.js";
import { LiveMap } from "../src/maplive.js";
import type { LocPlace } from "../src/location.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/map-door.v1.json", import.meta.url), "utf8")) as { now: number; say: { who: string; op: string; a: Record<string, unknown>; r: McAnswer }[] };
const SHOP: LocPlace = [-1_267_600, 36_810_800], GATE: LocPlace = [-1_283_300, 36_830_400], AREA: LocPlace[] = [[-1_258_000, 36_797_000], [-1_258_000, 36_820_000], [-1_276_000, 36_822_000]];
const settle = async (): Promise<void> => { for (let i = 0; i < 40; i++) await Promise.resolve(); };

test("the page's side of the door asks exactly what the real door was asked, and shows what it answered", async () => {
  const say = V.say.filter((x) => x.who === "ada"), told: string[] = []; let n = 0, k = 0, on = true, box: string | null = null;
  const L = new LiveMap([{ id: "me", role: "owner" }], "max", () => V.now, { digest: (s) => s, code: () => "c" }), call = async (op: string, a: Record<string, unknown>): Promise<McAnswer> => { if (!on) throw new Error("offline"); const x = say[n++]!; assert.deepEqual({ op, a: JSON.parse(JSON.stringify(a)) as unknown }, { op: x.op, a: x.a }, `question ${n}`); return structuredClone(x.r); };
  const host = { now: () => V.now, after: () => undefined, refused: (w: string, name: string) => void told.push(`no ${w} ${name}`), changed: (name: string) => void told.push(`theirs ${name}`), keep: (s: string | null) => { box = s; }, kept: () => box, key: () => `k${++k}` }, C = new MapCloudSide(call, L, host);
  await C.load(); assert.equal(C.loaded, true);
  L.add({ kind: "shop", name: "Safi", at: SHOP, landmark: "Waiyaki Way", note: "Key at the bakery", hours: [{ day: 1, open: 480, close: 1200 }], public: true, by: "me" }); L.addArea({ name: "Westlands", kind: "delivery", points: AREA, price: { minor: 50_000, currency: "KES" }, by: "me" }); C.look(); await settle(); assert.equal(C.waits, 0); assert.equal(L.places[0]!.note, "Key at the bakery");
  C.look(); await settle(); assert.equal(n, 4, "nothing changed, nothing is asked");
  on = false; const id = L.places[0]!.id, rename = (name: string): void => { const p = L.place(id)!; assert.equal(L.change(id, { name }, "me", p.v).ok, true); C.look(); }; rename("Safi 1"); await settle(); rename("Safi Shop"); await settle();
  const g = L.add({ kind: "gate", name: "Old gate", at: [-1_290_000, 36_830_400], by: "me" }); C.look(); await settle(); L.remove(g.id!, "me"); C.look(); await settle(); L.add({ kind: "gate", name: "Blue gate", at: GATE, by: "me" }); C.look(); await settle(); assert.equal(C.waits, 2, "the newest name once, and the gate that stayed"); assert.ok(box!.includes("Safi Shop") && !box!.includes("Old gate"));
  // the page is opened again without a connection: what waited is on the map
  const L2 = new LiveMap([{ id: "me", role: "owner" }], "max", () => V.now, { digest: (s) => s, code: () => "c" }), again = new MapCloudSide(async () => { throw new Error("offline"); }, L2, { ...host, keep: () => undefined }); assert.equal(again.waits, 2); assert.deepEqual(L2.places.map((p) => p.name), ["Safi Shop", "Blue gate"]);
  on = true; await C.flush(); assert.equal(C.waits, 0); assert.equal(L.places.length, 2);
  rename("Safi East"); await settle(); assert.deepEqual(told, ["theirs Safi West"]); assert.equal(L.place(id)!.name, "Safi West");
  L.remove(L.places.find((p) => p.name === "Blue gate")!.id, "me"); C.look(); await settle(); assert.deepEqual(L.places.map((p) => p.name), ["Safi West"]);
  L.addArea({ name: "Second", kind: "sales", points: AREA, by: "me" }); C.look(); await settle(); assert.deepEqual(told.at(-1), "no plan_areas Second"); assert.deepEqual(L.areas.map((a) => a.name), ["Westlands"], "the cloud's list comes back as it is there"); assert.equal(n, say.length); assert.equal(box, null);
});
