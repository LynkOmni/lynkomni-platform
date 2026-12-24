/** LynkMap's drawing (MAP; design/tokens.v1.json map_styles): the same place on the screen and back again in every view, the date line,
 *  dragging and zooming that keep the place under the finger, a round scale, readable names in all five styles, and the credit. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { MpScene, mpDrag, mpDraw, mpFit, mpGlobe, mpProject, mpScale, mpTap, mpUnproject, mpZoomAt } from "../src/mapdraw.js";
import type { MpCam } from "../src/mapdraw.js";
import { MAP_STYLES } from "../src/mapstyle.generated.js";
import { MAP_REG } from "../src/map.generated.js";
import { locDistanceMm } from "../src/location.js";
import type { LocPlace } from "../src/location.js";

const K: LocPlace = [-1_944_000, 30_062_000], cam = (x: Partial<MpCam> = {}): MpCam => ({ at: K, zoom: 15, turn: 0, tilt: 0, w: 360, h: 640, ...x });

test("a place goes to the screen and back in every view", () => {
  for (const c of [cam(), cam({ turn: 217 }), cam({ tilt: 55, turn: 40, pivot: 70 }), cam({ zoom: 1.5 }), cam({ zoom: 3.2, at: [60_000_000, 179_900_000] }), cam({ zoom: 18, tilt: 60 })]) for (const [x, y] of [[180, 320], [40, 400], [330, 600], [180, 460]] as const) {
    const p = mpUnproject(c, x, y);
    if (!p) { assert.ok(mpGlobe(c), "only outside the globe is there no place here"); continue; }
    const q = mpProject(c, p)!; assert.ok(Math.hypot(q.x - x, q.y - y) < (mpGlobe(c) ? 0.5 : c.zoom > 17 ? 1 : 0.5), `${JSON.stringify(c)} ${x},${y} -> ${q.x},${q.y}`);
  }
  assert.equal(mpUnproject(cam({ zoom: 1 }), 2, 2), null, "beside the globe is the sky"); assert.equal(mpProject(cam({ zoom: 1 }), [1_944_000, -149_938_000]), null, "the other side of the earth is hidden");
  // North is up, east is right; turned a quarter, east is up.
  const n = mpProject(cam(), [K[0] + 1_000, K[1]])!, e = mpProject(cam({ turn: 90 }), [K[0], K[1] + 1_000])!; assert.ok(n.y < 320 && Math.abs(n.x - 180) < 0.01); assert.ok(e.y < 320 && Math.abs(e.x - 180) < 0.01);
});

test("the date line is an ordinary place", () => {
  const c = cam({ at: [-16_800_000, 179_950_000], zoom: 9 }), a = mpProject(c, [-16_800_000, 179_990_000])!, b = mpProject(c, [-16_800_000, -179_990_000])!; assert.ok(b.x > a.x && b.x - a.x < 20);
  const f = mpFit([[-18_000_000, 178_000_000], [-14_000_000, -172_000_000]], 360, 360); assert.equal(f.at[1], -177_000_000); assert.ok(f.zoom > 4);
});

test("drag and zoom keep the place under the finger", () => {
  for (const c of [cam(), cam({ turn: 30 }), cam({ zoom: 2 })]) { const p = mpUnproject(c, 150, 300)!, d = mpDrag(c, 150, 300, 170, 330), q = mpProject(d, p)!; assert.ok(Math.hypot(q.x - 170, q.y - 330) < (mpGlobe(c) ? 4 : 0.5), `${q.x} ${q.y}`); }
  const p = mpUnproject(cam(), 60, 100)!, z = mpZoomAt(cam(), 17, 60, 100), q = mpProject(z, p)!; assert.ok(Math.hypot(q.x - 60, q.y - 100) < 1); assert.equal(mpZoomAt(cam(), 99, 60, 100).zoom, 20);
});

test("the scale is round and true", () => {
  // At zoom 15 on the equator a pixel is 40 075 016.686 / (256 x 32 768) = 4.777 m; 120 px are 573 m, so 500 m and 105 px.
  assert.deepEqual(mpScale(cam({ at: [0, 0] }), false), { value: 500, unit: "m", px: 105 }); assert.deepEqual(mpScale(cam({ at: [0, 0], zoom: 10 }), false), { value: 10, unit: "km", px: 65 });
  assert.equal(mpScale(cam({ at: [0, 0] }), true).unit, "ft"); assert.equal(mpScale(cam({ at: [0, 0], zoom: 10 }), true).unit, "mi");
  const c = cam({ at: [0, 0] }), a = mpUnproject(c, 100, 320)!, b = mpUnproject(c, 205, 320)!; assert.ok(Math.abs(locDistanceMm(a, b) / 1000 - 500) < 5);
});

test("exactly five styles, each readable", () => {
  const lum = (h: string): number => { const v = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * v[0]! + 0.7152 * v[1]! + 0.0722 * v[2]!; }, C = (a: string, b: string): number => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x! + 0.05) / (y! + 0.05); };
  assert.deepEqual(Object.keys(MAP_STYLES), [...MAP_REG.styles]);
  for (const [n, s] of Object.entries(MAP_STYLES)) { assert.ok(C(s.label, s.halo) >= 7 && C(s.water_label, s.water) >= 4.5, `${n}: names`); for (const on of [s.land, s.halo, s.park]) { assert.ok(C(s.label, on) >= 4.5, `${n}: a name on ${on}`); assert.ok(C(s.mine, on) >= 3, `${n}: the route on ${on} is ${C(s.mine, on).toFixed(2)}`); } }
});

test("drawing: streets once, nothing over anything, taps found, the credit always there", () => {
  const texts: string[] = [], g = new Proxy({} as Record<string, unknown>, { get: (t, k) => (k === "measureText" ? (x: string) => ({ width: x.length * 7 }) : k === "fillText" ? (x: string) => { texts.push(x); } : k in t ? t[k as string] : () => {}), set: (t, k, v) => { t[k as string] = v; return true; } }) as unknown as CanvasRenderingContext2D;
  const at = (x: number, y: number): LocPlace => [K[0] + y * 1_000, K[1] + x * 1_000], city = new MpScene({ lines: [{ c: "main", name: "Hill Road", pts: [at(-6, 0), at(0, 0)] }, { c: "main", name: "Hill Road", pts: [at(0, 0), at(6, 0)] }, { c: "road", name: "Far Road", pts: [at(900, 900), at(901, 900)] }], areas: [{ c: "park", pts: [at(1, 1), at(2, 1), at(2, 2)] }] });
  for (const style of MAP_REG.styles) { texts.length = 0; const d = mpDraw(g, city, cam({ zoom: 16 }), style, { pins: [{ id: "a", at: at(0, 3), chosen: true, name: "Shop" }, { id: "b", at: at(3, 3), n: 40 }], me: { at: K, turn: 90, acc_m: 20 }, route: [at(0, 0), at(3, 0)], grid: true }); assert.equal(d.roads, 2, "what is far away is not drawn"); assert.equal(d.names.filter((x) => x === "Hill Road").length, 1); assert.equal(texts.at(-1), MAP_REG.credit); assert.equal(mpTap(d.hits, d.hits[0]!.x + 5, d.hits[0]!.y), "a"); assert.equal(mpTap(d.hits, 5, 5), null); }
  mpDraw(g, city, cam({ zoom: 1 }), "standard", {}, "x", city); mpDraw(g, city, cam({ zoom: 17, tilt: 60, turn: 200 }), "dark"); mpDraw(g, city, cam({ zoom: 5 }), "terrain", { grid: true }, "x", city);
});
