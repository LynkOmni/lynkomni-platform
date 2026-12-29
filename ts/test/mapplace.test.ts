/** The areas of the map (MAP): countries, clocks and roads of the sample, checked against facts anyone can look up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { MapLand, mlNear } from "../src/mapplace.js";
import { mpParts, mpSent } from "../src/mapgeo.js";
import { MS_NAMES, MS_ROADS, MS_STREETS, MS_TOWNS, MS_WORLD } from "../src/mapsample.generated.js";
const L = new MapLand({ world: MS_WORLD, towns: MS_TOWNS, names: MS_NAMES, roads: MS_ROADS, streets: MS_STREETS, made: "2026-12-24" }, (cc) => ({ RW: "Africa/Kigali", CM: "Africa/Douala", JP: "Asia/Tokyo", IN: "Asia/Kolkata", FR: "Europe/Paris" })[cc] ?? null), NOW = Date.UTC(2026, 11, 24, 12) / 1000;
test("which country a point is in", () => {
  for (const [p, cc] of [[[-1_950_000, 30_060_000], "RW"], [[4_050_000, 9_700_000], "CM"], [[35_680_000, 139_750_000], "JP"], [[48_857_000, 2_352_000], "FR"], [[-1_284_100, 36_821_900], "KE"], [[-23_550_000, -46_630_000], "BR"], [[-29_300_000, 27_480_000], "LS"]] as const) assert.equal(L.country(p), cc);
  assert.equal(L.country([0, -30_000_000]), null, "the middle of the Atlantic");
});
test("the clock there; two where a line between clocks is near", () => {
  assert.deepEqual(L.zones([-1_950_000, 30_060_000], NOW), ["Africa/Kigali"]); assert.deepEqual(L.zones([0, -30_000_000], NOW), ["Etc/GMT+2"], "at sea, two hours behind");
  assert.deepEqual(L.zones([40_710_000, -74_000_000], NOW), ["America/New_York"]); assert.deepEqual(L.zones([-4_330_000, 15_310_000], NOW), ["Africa/Kinshasa"]);
});
test("a real trip: Kigali to Nairobi by main road", () => {
  const R = L.wide(), a = mlNear(R, [-1_950_000, 30_060_000]), b = mlNear(R, [-1_284_100, 36_821_900]); assert.equal(R.part.get(a.node), R.part.get(b.node), "joined");
  const r = R.net.route({ from: a.node, to: b.node, mode: "car", at: NOW }); assert.ok(r.ok); assert.ok(r.m > 1_000_000 && r.m < 1_400_000, `${r.m} m; about 1,200 km by road`); assert.ok(r.s > 10 * 3600 && r.s < 30 * 3600, String(r.s));
});
test("a street trip stays in the city", () => { const R = L.city(), r = R.net.route({ from: mlNear(R, [-1_299_000, 36_816_000]).node, to: mlNear(R, [-1_267_600, 36_810_800]).node, mode: "car", at: NOW }); assert.ok(r.ok && r.m > 3_500 && r.m < 9_000); assert.ok(L.inCity([-1_284_100, 36_821_900]) && !L.inCity([-1_950_000, 30_060_000])); });

test("an address from an email: the whole of it first, then its street and its town without the house number", () => {
  assert.deepEqual(mpParts("Hall 3, 12 Market Street,  Nairobi"), ["Hall 3, 12 Market Street, Nairobi", "Market Street", "Nairobi", "Hall"]);
  assert.deepEqual(mpParts("Hauptstraße 12a, 10115 Berlin"), ["Hauptstraße 12a, 10115 Berlin", "Hauptstraße", "Berlin"]); assert.deepEqual(mpParts("شارع النيل 14، القاهرة").at(-1), "القاهرة"); assert.deepEqual(mpParts("Nairobi"), ["Nairobi"]);
  assert.equal(mpSent("#find=" + encodeURIComponent("4 River Street & more?#x, Town")), "4 River Street & more?#x, Town"); for (const no of ["", "#", "#find=", "#find=%E0%A4%A", "#place=x", "#find=a&b=c"]) assert.equal(mpSent(no), "", no);
});
