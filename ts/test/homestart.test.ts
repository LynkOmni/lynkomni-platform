/** What a new tenant sets up, points for rent, and viewings by video (catalog/property.v1.json start and video). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { hsPointsFrom, LiveHomeStart } from "../src/homestart.js";
import { LiveAhead } from "../src/propertyahead.js";
import { LiveDoors } from "../src/propertydoors.js";
import { LiveHomes } from "../src/propertyhomes.js";
import { LivePropertyLinks } from "../src/propertylinks.js";
import { LiveProperty, letAdd } from "../src/propertylive.js";
import { LiveUpkeep } from "../src/propertycare.js";
import { LiveRewards } from "../src/rewardslive.js";

const T0 = Date.parse("2026-12-01T09:00:00Z") / 1000;
function make() {
  const c = { day: "2026-12-01", t: T0, video: true }, h = new LiveProperty([["man", "manager"], ["leo", "letting"], ["bea", "accountant"]].map(([id, role]) => ({ id: id!, name: id!, role: role as "manager" })), () => c.day), a = new LiveAhead(h, () => c.t, () => c.video);
  const place = h.addPlace("man", { name: "River House", kind: "building", currency: "EUR", country: "FR", owners: [{ owner: "Ann", bp: 10000 }], from: c.day }).id!, u1 = h.addUnit("man", { place, name: "A1", kind: "home", area: 5000 }).id!, u2 = h.addUnit("man", { place, name: "A2", kind: "home", area: 5000 }).id!;
  const id = h.write("leo", { unit: u1, tenants: ["Nadia", "Tom"], kind: "home", from: c.day, to: null, rent: 90_000, every: "month", align: "calendar", due_in: 4, extras: [], steps: [], free: [], deposit: 0, notice_days: 30, rise: null, late: null, words: "x" }).id!; h.agree(id, "man");
  return { c, h, a, place, u1, u2, id, sign: () => { for (const x of ["Nadia", "Tom"]) h.sign(id, x, h.hash(h.lease(id)!)); return h.lease(id)!; } };
}
test("what to set up: shown after signing, ticked for oneself, gone after moving in", () => {
  const { c, h, place, id, sign } = make(), S = new LiveHomeStart(h);
  assert.equal(S.set("bea", place, { service: "power", way: "in_rent" }).why, "not_allowed"); assert.equal(S.set("leo", place, { service: "power", way: "yours" }).why, "start_company");
  assert.ok(S.set("leo", place, { service: "power", way: "yours", company: " Volta ", note: "Call" }).ok); assert.ok(S.set("leo", place, { service: "water", way: "in_rent", company: "kept out" }).ok);
  assert.deepEqual(S.list("Nadia", h.lease(id)!), []); const l = sign();
  assert.deepEqual(S.list("Nadia", l), [{ service: "power", way: "yours", company: "Volta", note: "Call", done: false }, { service: "water", way: "in_rent", company: "", note: "", done: true }]); assert.deepEqual(S.list("Zed", l), []);
  assert.ok(S.tick("Nadia", l, "power").ok); assert.equal(S.list("Nadia", l)[0]!.done, true); assert.equal(S.list("Tom", l)[0]!.done, false); assert.equal(S.tick("Nadia", l, "water").ok, false);
  c.day = letAdd(c.day, 200); assert.deepEqual(S.list("Nadia", l), []);
});
test("points for rent: only after a yes, each confirmed payment once, early and late alike", () => {
  const { c, h, place, sign } = make(), R = new LiveRewards(), S = new LiveHomeStart(h, hsPointsFrom(() => R, () => c.day, () => "EUR")), l = sign();
  assert.equal(S.offer("leo", place, true).why, "no_points"); R.setProgramme("owner", { points: { every: 100, give: 1 } }); assert.equal(new LiveHomeStart(h, hsPointsFrom(() => R, () => c.day, () => "USD")).offer("leo", place, true).why, "points_currency");
  assert.equal(S.join("Nadia", l, true).ok, false); assert.ok(S.offer("leo", place, true).ok); h.billAll("man"); const paid = (who: string, n: number, yes = true): void => { const r = h.pay(who, l.id, n, "link"); assert.ok(r.ok); h.answer(r.id!, yes); };
  paid("Nadia", 10_000); assert.equal(S.carry(), 0);                                     // nobody said yes yet
  c.day = "2026-12-02"; assert.ok(S.join("Nadia", l, true).ok); assert.equal(S.carry(), 0);          // nothing from before the yes
  paid("Nadia", 20_050); paid("Tom", 10_000); paid("Nadia", 5_000, false); assert.equal(S.carry(), 1); assert.equal(S.carry(), 0); assert.equal(S.balance("Nadia"), 200); assert.equal(R.of("Tom"), undefined);
  c.day = "2026-12-30"; paid("Nadia", 20_050); assert.equal(S.carry(), 1); assert.equal(S.balance("Nadia"), 400);   // late gives the same
  h.pays.filter((p) => p.by === "Nadia" && p.state === "confirmed").at(-1)!.state = "failed"; assert.equal(S.carry(), 1); assert.equal(S.balance("Nadia"), 200);
  S.join("Nadia", l, false); paid("Nadia", 10_000); assert.equal(S.carry(), 0); assert.ok(![...R.sales.keys()].some((k) => /2026/.test(k)));
});
test("a viewing by video: for two, in its own minutes, without the address or a door", () => {
  const { c, h, a, place, u2 } = make(), L = new LivePropertyLinks(h, a, { now: () => c.t }), P = new LiveHomes(h, a, L), D = new LiveDoors(h, new LiveUpkeep(h, () => c.t), a, () => "open"), at = T0 + 3600;
  L.setSpot("man", place, { lat: 48_850_000, lon: 2_350_000 }); L.setHood("man", place, "Riverside"); const ad = L.advert("leo", { unit: u2, rent: 90_000, from: "2026-12-10", words: "Bright home", deposit: 0 }).id!; D.add("man", { place, unit: u2, name: "A2", lock: "S" });
  c.video = false; assert.equal(a.addView("leo", u2, at, at + 1800, true).why, "soon"); c.video = true; const v = a.addView("leo", u2, at, at + 1800, true).id!; assert.equal(P.times(ad)[0]!.video, true); assert.ok(P.book("Zoe", ad, v).ok);
  assert.deepEqual(P.mine("Zoe").map((x) => [x.where, x.spot, x.video]), [["Riverside", null, true]]); assert.equal(L.where(u2, "Zoe")?.exact, false);
  assert.equal(a.enter(v, "Zoe").why, "room_shut"); c.t = at - 599; assert.equal(a.enter(v, "Max").why, "room_shut"); assert.ok(a.enter(v, "Zoe").ok); assert.ok(a.enter(v, "leo").ok); assert.equal(a.enter(v, "man").why, "taken");
  assert.equal(D.may("Zoe", D.doors[0]!.id), null); a.leaveRoom(v, "leo"); assert.ok(a.enter(v, "man").ok); a.leaveRoom(v, "man"); a.leaveRoom(v, "Zoe"); assert.equal(a.views[0]!.room, undefined);
  c.t = at + 1800; assert.equal(a.enter(v, "Zoe").why, "room_shut"); assert.deepEqual(P.mine("Zoe"), []);
});
