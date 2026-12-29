import test from "node:test";
import assert from "node:assert/strict";
import { LiveProperty, letAdd } from "../src/propertylive.js";
import { LiveAhead } from "../src/propertyahead.js";
import { LivePropertyLinks } from "../src/propertylinks.js";
import { LiveHomes } from "../src/propertyhomes.js";
import { LiveHomeAds } from "../src/homeads.js";

let day = "2026-11-02"; const now = (): number => Date.parse(`${day}T09:00:00Z`) / 1000;
function set() {
  day = "2026-11-02"; const h = new LiveProperty([{ id: "leo", name: "Leo", role: "letting" }, { id: "mia", name: "Mia", role: "manager" }, { id: "cal", name: "Cal", role: "caretaker" }], () => day), a = new LiveAhead(h, now), l = new LivePropertyLinks(h, a, { now }), p = new LiveHomes(h, a, l), A = new LiveHomeAds(h);
  const place = h.addPlace("mia", { name: "River House", kind: "building", currency: "EUR", country: "XX", owners: [{ owner: "Ann", bp: 10000 }], from: day }).id!, u = (n: string): string => h.addUnit("mia", { place, name: n, kind: "home", area: 5000 }).id!, ad = (unit: string, rent: number): string => l.advert("leo", { unit, rent, from: letAdd(day, 10), words: "Bright.", deposit: rent }).id!;
  return { h, l, p, A, u, ad };
}
const PIC = "data:image/webp;base64,AA==";

test("what is not said never counts as yes, and is never shown as no", () => {
  const { A, p, u, ad } = set(), a = u("A1"), b = u("A2"), x = ad(a, 90000), y = ad(b, 80000); assert.equal(A.setFacts("cal", a, { rooms: 2, floor: 3, has: ["pets"] }).why, "not_allowed"); assert.equal(A.setFacts("leo", a, { rooms: 31, floor: 0, has: [] }).why, "amount"); assert.equal(A.setFacts("leo", a, { rooms: 2, floor: 3, has: ["pets", "lift"] }).ok, true);
  assert.deepEqual(A.list(p, {}).map((h) => h.id), [y, x]); assert.deepEqual(A.list(p, { has: ["pets"] }).map((h) => h.id), [x]); assert.deepEqual(A.list(p, { rooms: 2 }).map((h) => h.id), [x]); assert.deepEqual(A.list(p, { rooms: 3 }), []); assert.equal(A.look(p, y).facts, null);
});
test("a picture needs its words, at most ten, and the first is the one in the list", () => {
  const { A, p, u, ad, l } = set(), a = u("A1"), x = ad(a, 90000); assert.equal(A.addPicture("leo", a, PIC, " ").why, "what"); assert.equal(A.addPicture("leo", a, "https://x.example/a.jpg", "Kitchen").why, "what", "never a web address"); for (let i = 0; i < 10; i++) assert.equal(A.addPicture("leo", a, PIC, `Room ${i}`).ok, true); assert.equal(A.addPicture("leo", a, PIC, "One more").why, "limit");
  A.firstPicture("leo", a, 4); assert.equal(A.look(p, x).pictures[0]!.words, "Room 4"); A.dropPicture("leo", a, 0); assert.equal(A.look(p, x).pictures.length, 9); l.down("leo", x); assert.deepEqual(A.look(p, x).pictures, [], "gone with the ad");
});
test("what a person adds to an application is seen by those who decide and by them, and goes when it is over", () => {
  const { h, A, p, u, ad } = set(), a = u("A1"), x = ad(a, 90000); h.setAsks("leo", a, ["income"]); p.apply("Zoe", x, ["income"]); const id = h.applied[0]!.id; assert.equal(A.addTo("Omar", id, { note: "x" }).why, "not_allowed"); assert.equal(A.addTo("Zoe", id, { from: "2026-10-01" }).why, "days"); assert.equal(A.addTo("Zoe", id, { note: "a".repeat(401) }).why, "days"); assert.equal(A.addTo("Zoe", id, { from: "2026-12-01", note: "I play the piano." }).ok, true);
  assert.equal(A.added("cal", id), null); assert.equal(A.added("leo", id)!.note, "I play the piano."); h.decide(id, "mia", false, "let_to_another"); assert.equal(A.added("leo", id), null);
});
test("a person hears once of each home that fits, for ninety days, and nobody else sees what they want", () => {
  const { A, p, u, ad } = set(), a = u("A1"), b = u("A2"); assert.equal(A.wish(null, {}).why, "sign_in"); const w = A.wish("Zoe", { most: { amount: 85000, currency: "EUR" } }).id!; assert.equal(A.wish("Zoe", { most: { amount: 85000, currency: "EUR" } }).why, "already"); A.wish("Zoe", { rooms: 1 });
  A.setFacts("leo", b, { rooms: 1, floor: null, has: [] }); ad(a, 90000); const y = ad(b, 80000); assert.deepEqual(A.tell(p), [{ person: "Zoe", ad: y }], "it fits both wishes and is told once"); assert.deepEqual(A.tell(p), []); assert.deepEqual(A.mine("Omar"), []); assert.equal(A.endWish("Omar", w).why, "nothing_waiting");
  A.wish("Zoe", { has: ["pets"] }); assert.equal(A.wish("Zoe", { has: ["lift"] }).why, "limit"); A.endWish("Zoe", w); assert.equal(A.mine("Zoe").length, 2); day = letAdd(day, 91); assert.deepEqual(A.mine("Zoe"), []); assert.equal(A.wishes.length, 0, "an ended wish is not kept");
});
