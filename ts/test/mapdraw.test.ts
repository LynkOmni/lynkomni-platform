/** LynkMap's drawing (MAP; design/tokens.v1.json map_styles): the same place on the screen and back again in every view, globe and flat,
 *  the date line, dragging and zooming that keep the place under the finger, a round scale, the approved five styles, and the credit. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { MpScene, mpDrag, mpDraw, mpFit, mpGlobe, mpMiddle, mpNight, mpProject, mpRoadWidth, mpScale, mpTap, mpUnproject, mpZoomAt } from "../src/mapdraw.js";
import type { MpCam } from "../src/mapdraw.js";
import { MAP_STYLES } from "../src/mapstyle.generated.js";
import { MAP_REG } from "../src/map.generated.js";
import { mpSun } from "../src/mapgeo.js";
import { locDistanceMm } from "../src/location.js";
import type { LocPlace } from "../src/location.js";

const K: LocPlace = [-1_944_000, 30_062_000], cam = (x: Partial<MpCam> = {}): MpCam => ({ at: K, zoom: 14, turn: 0, tilt: 0, w: 360, h: 640, ...x });

test("a place goes to the screen and back in every view", () => {
  for (const c of [cam(), cam({ turn: 217 }), cam({ tilt: 55, turn: 40, pad: { top: 200, right: 0, bottom: 100, left: 0 } }), cam({ zoom: 0.5 }), cam({ zoom: 1.4, tilt: 40, turn: 70 }), cam({ zoom: 5.2, at: [60_000_000, 179_900_000] }), cam({ zoom: 2, globe: false }), cam({ zoom: 17, tilt: 60 })]) {
    const m = mpMiddle(c), here = mpProject(c, c.at)!; assert.ok(Math.hypot(here.x - m.x, here.y - m.y) < 1e-6, "the middle of what is not covered");
    let n = 0; for (const [x, y] of [[180, 320], [40, 400], [330, 600], [180, 460], [200, 250]] as const) { const p = mpUnproject(c, x, y); if (!p) { assert.ok(mpGlobe(c), "only beside the globe is there no place"); continue; } n++; const q = mpProject(c, p)!; assert.ok(q && Math.hypot(q.x - x, q.y - y) < 1, `${JSON.stringify(c)} ${x},${y} -> ${q?.x},${q?.y}`); }
    assert.ok(n >= 2);
  }
  assert.equal(mpUnproject(cam({ zoom: 0 }), 2, 2), null, "beside the globe is the sky"); assert.equal(mpProject(cam({ zoom: 0 }), [1_944_000, -149_938_000]), null, "the other side of the earth is hidden");
  const n = mpProject(cam(), [K[0] + 1_000, K[1]])!, e = mpProject(cam({ turn: 90 }), [K[0], K[1] + 1_000])!; assert.ok(n.y < 320 && Math.abs(n.x - 180) < 0.01); assert.ok(e.y < 320 && Math.abs(e.x - 180) < 0.01);
});

test("the globe and the flat map meet without a jump", () => {
  const g = cam({ zoom: 5.49, at: [0, 30_000_000] }), f = { ...g, globe: false }, p: LocPlace = [1_000_000, 31_000_000], a = mpProject(g, p)!, b = mpProject(f, p)!; assert.ok(mpGlobe(g) && !mpGlobe(f)); assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 0.6, `${a.x},${a.y} ${b.x},${b.y}`);
});

test("the date line is an ordinary place", () => {
  const c = cam({ at: [-16_800_000, 179_950_000], zoom: 8 }), a = mpProject(c, [-16_800_000, 179_990_000])!, b = mpProject(c, [-16_800_000, -179_990_000])!; assert.ok(b.x > a.x && b.x - a.x < 20);
  const f = mpFit([[-18_000_000, 178_000_000], [-14_000_000, -172_000_000]], 360, 360); assert.equal(f.at[1], -177_000_000); assert.ok(f.zoom > 3);
});

test("drag and zoom keep the place under the finger", () => {
  for (const c of [cam(), cam({ turn: 30 }), cam({ zoom: 1 }), cam({ zoom: 16, tilt: 50 })]) { const p = mpUnproject(c, 170, 330)!, d = mpDrag(c, 170, 330, 195, 350), q = mpProject(d, p)!; assert.ok(Math.hypot(q.x - 195, q.y - 350) < 1.5, `${JSON.stringify(c)}: ${q.x} ${q.y}`); }
  const p = mpUnproject(cam(), 60, 100)!, z = mpZoomAt(cam(), 16, 60, 100), q = mpProject(z, p)!; assert.ok(Math.hypot(q.x - 60, q.y - 100) < 1); assert.equal(mpZoomAt(cam(), 99, 60, 100).zoom, 20);
  assert.notDeepEqual(mpDrag(cam({ zoom: 0 }), 5, 5, 40, 5).at, K, "beside the globe a drag still turns it");
});

test("the scale is round and true", () => {
  // At zoom 14 on the equator a pixel is 40 075 016.686 / (512 x 16 384) = 4.777 m; 120 px are 573 m, so 500 m and 105 px.
  assert.deepEqual(mpScale(cam({ at: [0, 0] }), false), { value: 500, unit: "m", px: 105 }); assert.deepEqual(mpScale(cam({ at: [0, 0], zoom: 9 }), false), { value: 10, unit: "km", px: 65 }); assert.deepEqual([mpScale(cam({ at: [0, 0] }), true).unit, mpScale(cam({ at: [0, 0], zoom: 9 }), true).unit], ["ft", "mi"]);
  const c = cam({ at: [0, 0] }), a = mpUnproject(c, 100, 320)!, b = mpUnproject(c, 205, 320)!; assert.ok(Math.abs(locDistanceMm(a, b) / 1000 - 500) < 5);
});

test("the five approved styles, with readable names", () => {
  const lum = (h: string): number => { const v = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * v[0]! + 0.7152 * v[1]! + 0.0722 * v[2]!; }, C = (a: string, b: string): number => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x! + 0.05) / (y! + 0.05); };
  assert.deepEqual(Object.keys(MAP_STYLES), [...MAP_REG.styles]);
  for (const [n, s] of Object.entries(MAP_STYLES)) { assert.ok(C(s.txt, s.halo) >= 7, `${n}: names on their halo`); for (const on of [s.land, s.sea, s.park]) assert.ok(C(s.txt, on) >= 4.5, `${n}: a name on ${on}: ${C(s.txt, on).toFixed(1)}`); assert.ok(C(s.route, s.route_edge) >= 3, `${n}: the route in its white edge`); }
  assert.deepEqual([mpRoadWidth(0, 14).fill, mpRoadWidth(4, 14).fill, mpRoadWidth(0, 18).edge, mpRoadWidth(4, 7).fill], [6, 1.6, 44, 0]);
});

test("night is where the sun is down", () => {
  const t = Date.UTC(2026, 11, 24, 0) / 1000, n = mpNight(t), dark = (p: LocPlace): boolean => { let k = false; n.forEach((a, i) => { const b = n[(i + 1) % n.length]!; if (a[0] > p[0] !== b[0] > p[0] && p[1] < ((b[1] - a[1]) * (p[0] - a[0])) / (b[0] - a[0]) + a[1]) k = !k; }); return k; };
  for (const p of [[-1_944_000, 30_062_000], [4_050_000, 9_700_000], [35_600_000, 139_700_000], [-33_800_000, 151_200_000], [40_700_000, -74_000_000], [64_000_000, -22_000_000]] as LocPlace[]) assert.equal(dark(p), mpSun(p, t) < 0, `${p} ${mpSun(p, t)}`);
});

test("drawing: streets once, nothing over anything, taps found, the credit there unless the screen shows it", () => {
  const texts: string[] = [], grad = { addColorStop: () => {} }, g = new Proxy({} as Record<string, unknown>, { get: (t, k) => (k === "measureText" ? (x: string) => ({ width: x.length * 7 }) : k === "createRadialGradient" ? () => grad : k === "fillText" ? (x: string) => { texts.push(x); } : k in t ? t[k as string] : () => {}), set: (t, k, v) => { t[k as string] = v; return true; } }) as unknown as CanvasRenderingContext2D;
  const at = (x: number, y: number): LocPlace => [K[0] + y * 1_000, K[1] + x * 1_000], city = new MpScene({ lines: [{ c: 1, name: "Hill Road", pts: [at(-6, 0), at(6, 0)] }, { c: 4, name: "Far Road", pts: [at(900, 900), at(901, 900)] }], areas: [{ c: "park", rings: [[at(1, 1), at(2, 1), at(2, 2)]] }, { c: "building", high_m: 20, rings: [[at(3, 3), at(3.2, 3), at(3.2, 3.2)]] }], labels: [{ at: at(0, -4), name: "Remera", kind: "area", size: 1 }] });
  const world = new MpScene({ areas: [{ c: "land", rings: [[[-20e6, 10e6], [20e6, 10e6], [20e6, 50e6], [-20e6, 50e6]]] }], borders: [[[-20e6, 30e6], [20e6, 30e6]]], labels: [{ at: K, name: "Rwanda", kind: "country", size: 26 }, { at: [0, 32e6], name: "Kampala", kind: "city", size: 9_000 }] });
  for (const style of MAP_REG.styles) { texts.length = 0; const d = mpDraw(g, city, cam({ zoom: 15 }), style, { pins: [{ id: "a", at: at(0, 3), chosen: true, name: "Shop" }, { id: "b", at: at(3, 3), n: 40 }], me: { at: K, turn: 90, acc_m: 20 }, route: [at(0, 0), at(3, 0)] }); assert.equal(d.roads, 1, "what is far away is not drawn"); assert.equal(d.names.filter((x) => x === "Hill Road").length, 1); assert.ok(d.names.includes("Remera")); assert.equal(texts.at(-1), MAP_REG.credit); assert.equal(mpTap(d.hits, d.hits[0]!.x + 5, d.hits[0]!.y), "a"); assert.equal(mpTap(d.hits, 5, 5), null); }
  texts.length = 0; const w = mpDraw(g, city, cam({ zoom: 3, at: [0, 30e6] }), "standard", { grid: true, grid_words: { equator: "Equator 0°", prime: "Prime meridian 0°" }, night_at: 1_798_000_000, credit: false }, "x", world); assert.ok(w.names.includes("Rwanda") && w.names.includes("Kampala")); assert.ok(!texts.includes(MAP_REG.credit));
  assert.equal(mpDraw(g, city, cam({ zoom: 16, tilt: 60, turn: 200 }), "dark", { trail: [at(0, 0), at(4, 4)], areas: [{ pts: [at(0, 0), at(3, 0), at(3, 3)] }], news: [at(1, 0)] }, "x", world).roads, 1);
});

test("main roads of the whole world show from far, and a speed limit is not the speed people reach", async () => {
  const g = new Proxy({} as Record<string, unknown>, { get: (t, k) => (k === "measureText" ? (x: string) => ({ width: x.length * 7 }) : k === "createRadialGradient" ? () => ({ addColorStop: () => {} }) : k in t ? t[k as string] : () => {}), set: (t, k, v) => { t[k as string] = v; return true; } }) as unknown as CanvasRenderingContext2D;
  const world = new MpScene({ lines: [{ c: 0, pts: [[4_050_000, 9_700_000], [3_860_000, 11_510_000]] }, { c: 3, pts: [[3_860_000, 11_510_000], [2_900_000, 11_150_000]] }] }), none = new MpScene({}), at: LocPlace = [3_900_000, 10_700_000];
  assert.deepEqual([3, 4.6, 7].map((zoom) => mpDraw(g, none, cam({ at, zoom }), "standard", {}, "x", world).roads), [0, 1, 2]);
  const { MpNet } = await import("../src/mapnet.js"), net = new MpNet([{ id: 1, at: K }, { id: 2, at: [K[0], K[1] + 10_000] }], [{ id: "a", a: 1, b: 2, m: 1_000, kind: "motorway", limit_kmh: 50 }]);
  // 50 km/h is 13,888 mm a second; 70% of it is 9,722 mm: 1,000 m take 103 s. On a motorbike 82% is 11,388 mm: 88 s.
  const s = (mode: "car" | "motorbike"): number => { const r = net.route({ from: 1, to: 2, mode, at: 0 }); assert.ok(r.ok); return r.s; }; assert.deepEqual([s("car"), s("motorbike")], [103, 88]);
});

test("places all round the world are shown by the short way, whichever comes first", () => {
  // San Francisco, Singapore, London: from -122 to 104 degrees is 226 wide; the other way round would be 236 or more. The middle is -9.
  const sf: LocPlace = [37_800_000, -122_000_000], sg: LocPlace = [1_300_000, 104_000_000], ld: LocPlace = [51_500_000, 0];
  for (const list of [[sf, sg, ld], [sg, ld, sf], [ld, sf, sg]]) assert.equal(Math.round(mpFit(list, 800, 400).at[1] / 1e6), -9);
  assert.equal(Math.abs(mpFit([[0, 179_000_000], [0, -179_000_000]], 400, 400).at[1]), 180_000_000, "across the date line");
});
