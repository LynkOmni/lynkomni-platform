import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveUpkeep } from "../src/propertycare.js";
import { LiveProperty } from "../src/propertylive.js";
import { LiveWorkLinks, PropertyTrail } from "../src/propertywork.js";
const DAY = "2026-11-02", T0 = Date.parse(`${DAY}T09:00:00Z`) / 1000;
function set() {
  let t = T0; const staff = [{ id: "mia", name: "Mia", role: "manager" as const }, { id: "olu", name: "Olu", role: "owner" as const }, { id: "cal", name: "Cal", role: "caretaker" as const }];
  const H0 = new LiveProperty(staff, () => DAY), names = (id: string): string => H0.place(id)?.name ?? H0.unit(id)?.name ?? "", trail = new PropertyTrail(() => t, () => staff, names), H = trail.watch(H0), K = trail.watch(new LiveUpkeep(H, () => t));
  const place = H.addPlace("mia", { name: "River House", kind: "building", currency: "EUR", country: "DE", owners: [{ owner: "Ann", bp: 10000 }], from: DAY, cost_limit: 10000 }).id!, unit = H.addUnit("mia", { place, name: "A1", kind: "home", area: 5000 }).id!;
  const pia = K.addWorker("cal", { name: "Pia", does: ["plumbing"], insured_to: "2027-01-01", licence_to: null }).id!, job = K.report("cal", { place, unit, kind: "plumbing", what: "The tap drips" }).id!; let k = 0; const L = new LiveWorkLinks(K, () => t, (n) => Uint8Array.from({ length: n }, () => (k += 7) % 256));
  return { H, K, L, trail, place, unit, pia, job, later: (s: number) => { t += s; } };
}
test("a worker's link opens one job only, is kept only as a fingerprint and ends with the job", () => {
  const { K, L, pia, job, later } = set(); assert.equal(L.make("cal", job).why, "worker", "nobody has the job yet"); K.give(job, "cal", pia); assert.equal(L.make("Zoe", job).why, "not_allowed"); const code = L.make("cal", job).code!; assert.equal(code.length, 20); assert.ok(!JSON.stringify(L.links).includes(code));
  assert.equal(L.see("ABC"), null); assert.deepEqual([L.see(code)!.place, L.see(code)!.home, L.see(code)!.what], ["River House", "A1", "The tap drips"]); const next = L.make("cal", job).code!; assert.equal(L.see(code), null, "a new link ends the old one"); assert.equal(L.end("cal", job).ok, true); assert.equal(L.see(next), null);
  const c3 = L.make("cal", job).code!; later(30 * 86_400); assert.equal(L.see(c3), null); assert.equal(L.price(c3, 100).why, "ended");
});
test("time, price and bill go through the ordinary rules; one bill number counts once", () => {
  const { K, L, pia, job, place, unit } = set(); K.give(job, "cal", pia); const code = L.make("cal", job).code!; assert.equal(L.time(code, T0 + 3600, T0 + 7200).ok, true); assert.equal(L.price(code, 25000).ok, true); assert.equal(L.see(code)!.quote!.agreed, false, "above the limit of 100.00 it waits"); assert.equal(L.done(code, { note: "New tap", cost: 25000, bill: "R-1" }).why, "quote_waiting"); K.okQuote(job, "mia");
  assert.equal(L.done(code, { note: "New tap", cost: 25000, bill: "" }).why, "bill"); assert.equal(L.done(code, { note: "New tap", cost: 25000, bill: "R-1" }).ok, true); assert.deepEqual(L.see(code)!.done, { note: "New tap", cost: 25000, bill: "R-1" });
  const two = K.report("cal", { place, unit, kind: "plumbing", what: "The sink" }).id!; K.give(two, "cal", pia); const c2 = L.make("cal", two).code!; assert.equal(L.done(c2, { note: "Done", cost: 100, bill: "R-1" }).why, "already"); K.give(two, "cal", "mia"); assert.equal(L.see(c2), null, "given to somebody else, the link is over");
});
test("who changed what: accepted changes only, once each, without amounts", () => {
  const { H, K, trail, place, job, pia } = set(), n = trail.lines.length; assert.deepEqual(trail.lines.slice(0, 2).map((x) => [x.who, x.did, x.area, x.about]), [["mia", "add", "places", "River House"], ["mia", "add", "places", "A1"]]); assert.equal(K.give(job, "cal", "nobody").ok, false); assert.equal(trail.lines.length, n, "a refusal is no change");
  K.give(job, "cal", pia); K.finish(job, "cal", { note: "Fixed", cost: 4200 }); const m = trail.lines.length; assert.equal(m, n + (K.jobs[0]!.done ? 2 : 1)); if (K.jobs[0]!.done) { K.toCosts(job, "mia"); assert.equal(trail.lines.length, m + 1, "the cost inside it is not a second line"); } assert.ok(!JSON.stringify(trail.lines).includes("4200")); assert.equal(H.place(place)!.name, "River House"); assert.throws(() => { (trail.lines[0] as { who: string }).who = "olu"; });
});
