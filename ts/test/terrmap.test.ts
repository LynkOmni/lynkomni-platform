/** LynkCRM's customer map (section 7B; ts/src/terrmap.ts). Every figure is worked by hand: one degree north is about 111.2 km. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { tmPlace } from "../src/placetext.js";
import { LiveTerrMap } from "../src/terrmap.js";
import { LiveCRM } from "../src/crmlive.js";
import { LiveDeals } from "../src/deallive.js";
import { FcStaffList, LiveForecast } from "../src/forecastlive.js";
import type { Territory } from "../src/forecastlive.js";
import { fmGroups } from "../src/fleetmap.js";
import { mpFit } from "../src/mapdraw.js";
import { mwLand } from "../src/mapworld.js";
import { DataGrid } from "../src/datagrid.js";

const PEOPLE = [{ id: "omar", role: "owner" }, { id: "johnny", role: "manager" }, { id: "dee", role: "staff" }];
function world(): { X: LiveForecast; M: LiveTerrMap; crm: LiveCRM; id: Record<string, string>; model: string } {
  const crm = new LiveCRM(PEOPLE, () => "2027-01-05"), X = new LiveForecast(crm, new LiveDeals(crm, PEOPLE.map((p) => ({ ...p, team: "" }))), new FcStaffList(), "USD"), id: Record<string, string> = {};
  for (const [n, c] of [["A", "RW"], ["B", "RW"], ["C", "KE"], ["D", "US"]] as const) id[n] = crm.addAccount({ name: `Contoso ${n}`, country: c }, "johnny").id!;
  const T = (code: string, parent: string | null, countries: string[], more: Partial<Territory> = {}): Territory => ({ code, name: code, parent, kind: "geography", accounts: [], countries, industries: [], owner: "johnny", members: [], ...more });
  const model = X.newModel("Plan", "johnny").id!;
  for (const t of [T("TOP", null, []), T("RW", "TOP", ["RW"]), T("KE", "TOP", ["KE"]), T("KEY", "TOP", [], { kind: "named", accounts: [id["D"]!] })]) assert.ok(X.setTerritory(model, t, "johnny").ok);
  return { X, M: new LiveTerrMap(X), crm, id, model };
}

test("a place is read as any map app writes it, never guessed", () => {
  assert.deepEqual(tmPlace("-1.9441, 30.0619"), [-1_944_100, 30_061_900]);
  assert.deepEqual(tmPlace("(\u22121.94410072, 30.06188549)"), [-1_944_101, 30_061_885]);
  assert.deepEqual(tmPlace("\u0663\u0660.\u0665, \u0663\u0661"), [30_500_000, 31_000_000], "Arabic digits");
  assert.deepEqual(tmPlace("0 180"), [0, 180_000_000]);
  for (const bad of ["", "Kigali", "30.06", "91, 0", "0, 181", "1.9441 S, 30 E", "1,2,3", "90.0000009, 0"]) assert.equal(tmPlace(bad), null, bad);
});

test("a customer is on the map where someone placed it; one without a place is said, not drawn", () => {
  const { M, X, crm, id, model } = world(), m = X.model(model)!;
  assert.equal(M.set(id["A"]!, null, "johnny").why, "fcm_why_place");
  assert.equal(M.set(id["A"]!, [0, 0], "nobody").why, "fc_why_person");
  assert.equal(M.dots(m).length, 0);
  M.set(id["A"]!, [0, 0], "dee"); M.set(id["B"]!, [0, 5_000_000], "dee"); M.set(id["C"]!, [4_000_000, 0], "dee");
  assert.deepEqual(M.dots(m), [{ account: id["A"], territory: "RW", at: [0, 0] }, { account: id["B"], territory: "RW", at: [0, 5_000_000] }, { account: id["C"], territory: "KE", at: [4_000_000, 0] }]);
  // Far ways are on the mean sphere: 5 x 111.195 = 556.0 km, 4 x 111.195 = 444.8 km, and across sqrt(556.0^2 + 444.8^2) = 712 km.
  assert.deepEqual(M.missing(), [id["D"]]);
  assert.deepEqual(M.balance(m).map((b) => [b.territory, b.customers, b.unplaced, b.across_m === null ? null : Math.round(b.across_m / 1000)]), [["TOP", 4, 1, 712], ["RW", 2, 0, 556], ["KE", 1, 0, null], ["KEY", 1, 1, null]]);
  M.set(id["C"]!, [0, 179_500_000], "dee"); M.set(id["A"]!, [0, -179_500_000], "dee"); M.clear(id["B"]!, "dee");
  // One degree apart across the date line: the whole world is 360 degrees and 512 pixels at zoom 0, so 304 pixels hold one degree at about zoom 7.7.
  assert.ok(mpFit(M.dots(m).map((d) => d.at), 400, 400).zoom > 7, "never a whole world for two customers next to each other");
  assert.ok(!JSON.stringify(M.log).includes("179500000"), "the trail never holds a place");
  const twin = crm.addAccount({ name: "Contoso A2", country: "RW" }, "johnny").id!, g = crm.merge("account", [twin, id["A"]!], "johnny", {});
  assert.ok(g.ok); assert.ok(M.placeOf(crm.account(twin) ? twin : id["A"]!), "a merged customer keeps its place");
});

test("chosen customers move to one territory of a planned model, and no territory's rule changes by the way", () => {
  const { M, X, id, model } = world(), m = X.model(model)!;
  assert.equal(M.give(model, "KE", [id["A"]!], "dee").why, "fc_why_role");
  assert.equal(M.give(model, "KE", [], "johnny").why, "fcm_why_none");
  assert.equal(M.give(model, "TOP", [id["A"]!], "johnny").why, "fcm_why_rest", "the top takes everything left over; a list would end that");
  assert.equal(M.give(model, "KE", [id["D"]!], "johnny").why, "fcm_why_rest", "an emptied named list would take everything left over");
  assert.ok(M.give(model, "KE", [id["A"]!, id["A"]!], "johnny").ok);
  assert.deepEqual([M.territoryIn(m, id["A"]!), M.territoryIn(m, id["B"]!), M.territoryIn(m, id["D"]!)], ["KE", "RW", "KEY"]);
  assert.ok(M.give(model, "KEY", [id["A"]!], "johnny").ok);
  assert.deepEqual([M.territoryIn(m, id["A"]!), m.territories.find((t) => t.code === "KE")!.accounts], ["KEY", []]);
  assert.ok(X.simulate(model, "2027-01-06", "johnny").ok); assert.equal(X.activate(model, "johnny").why, "acl_why_own"); assert.ok(X.activate(model, "omar").ok);
  assert.equal(M.give(model, "KE", [id["B"]!], "johnny").why, "fc_why_state", "a live model never changes from the map");
});

test("many places at once: a pasted line keeps both numbers", () => {
  const g = new DataGrid("g", [{ key: "a", label: "a", kind: "text" }, { key: "p", label: "p", kind: "text", rest: true }]);
  assert.equal(g.paste("Contoso A,-1.9441, 30.0619\nContoso B\t1.5\t2.5"), 2);
  assert.deepEqual(g.filled().map((r) => tmPlace(r["p"]!)), [[-1_944_100, 30_061_900], [1_500_000, 2_500_000]]);
});

test("customers that would cover each other are one mark until the map is near enough", () => {
  const p = (x: number, y: number) => ({ x, y });
  // 0 and 1 are 30 apart (one mark), 2 is 40 from 0 and 10 from 1 (its own: a group is measured from its first place), 3 is out of the picture.
  assert.deepEqual(fmGroups([p(100, 100), p(130, 100), p(140, 100), null, p(300, 300)]), [[0, 1], [2], [4]]);
  assert.deepEqual(fmGroups([p(200, 100), p(260, 100), p(280, 100)]), [[0], [1, 2]], "twice as near: the first two are apart");
  assert.deepEqual(fmGroups([]), []);
});

test("the ground of every service's map has every country as land with its name, and its larger towns", () => {
  const w = mwLand().scene((cc) => `<${cc}>`), names = new Set(w.labels.filter((l) => l.kind === "country").map((l) => l.name));
  for (const cc of ["RW", "CM", "KE", "FJ", "KI", "US", "RU"]) assert.ok(names.has(`<${cc}>`), cc);
  assert.ok(w.labels.some((l) => l.kind === "city" && l.name === "Nairobi")); assert.ok(w.areas.length > 200);
  assert.ok(w.areas.every((a) => a.rings.length > 0 && a.rings.every((r) => r.m.length >= 8)), "no piece of land is too thin to see");
});
