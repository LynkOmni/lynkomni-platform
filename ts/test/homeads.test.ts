import test from "node:test";
import assert from "node:assert/strict";
import { LiveProperty, letAdd } from "../src/propertylive.js";
import { LiveAhead } from "../src/propertyahead.js";
import { LivePropertyLinks } from "../src/propertylinks.js";
import { LiveHomes } from "../src/propertyhomes.js";
import { haLayout, LiveHomeAds } from "../src/homeads.js";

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
test("rooms to one scale: 5 m by 4 m is twice as long as 2.5 m by 2 m, and nothing overlaps", () => {
  const { A, u } = set(), a = u("A1"); assert.equal(A.setPlan("leo", a, [{ name: "Hall", w: 20, l: 300 }]).why, "amount"); const rooms = [{ name: "Living room", w: 500, l: 400 }, { name: "Bath", w: 200, l: 250 }, { name: "Bedroom", w: 300, l: 400 }]; assert.equal(A.setPlan("leo", a, rooms).ok, true); const p = haLayout(rooms), of = (n: string) => p.at.find((x) => x.room.name === n)!;
  assert.ok(Math.abs(of("Living room").w - 2 * of("Bath").w) <= 1); assert.ok(p.at.every((x) => x.x >= 0 && x.x + x.w <= p.w + 1 && x.y + x.h <= p.h + 1)); for (const x of p.at) for (const y of p.at) assert.ok(x === y || x.x + x.w <= y.x || y.x + y.w <= x.x || x.y + x.h <= y.y || y.y + y.h <= x.y);
});
test("a question is answered from the ad alone; any other goes to a person and is shown without who asked", () => {
  const { A, p, u, ad, l } = set(), a = u("A1"), x = ad(a, 90000); A.setFacts("leo", a, { rooms: 2, floor: null, has: ["pets"] }); assert.deepEqual(A.reply(p, x, "pets"), { yes: true }); assert.equal(A.reply(p, x, "parking"), null, "not said is never no"); assert.deepEqual(A.reply(p, x, "cost"), { n: 90000 }); assert.deepEqual(A.reply(p, x, "free"), { day: "2026-11-12" });
  assert.equal(A.ask(null, p, x, "Is it loud?").why, "sign_in"); assert.equal(A.ask("Zoe", p, x, "Call me on 0788 123 456").why, "contact"); assert.equal(A.ask("Zoe", p, x, "zoe@mail.example").why, "contact"); const q = A.ask("Zoe", p, x, "Is it loud at night?").id!; assert.deepEqual(A.asked(x, "Omar"), []); assert.equal(A.asked(x, "Zoe").length, 1);
  assert.ok(!JSON.stringify(A.toAnswer("leo", a, l)).includes("Zoe")); assert.equal(A.answerAsk("cal", q, "No.").why, "not_allowed"); A.answerAsk("leo", q, "No, the street is quiet."); assert.deepEqual(A.asked(x, "Omar"), [{ text: "Is it loud at night?", answer: "No, the street is quiet.", mine: false }]);
});
test("a person hears once of each home that fits, for ninety days, and nobody else sees what they want", () => {
  const { A, p, u, ad } = set(), a = u("A1"), b = u("A2"); assert.equal(A.wish(null, {}).why, "sign_in"); const w = A.wish("Zoe", { most: { amount: 85000, currency: "EUR" } }).id!; assert.equal(A.wish("Zoe", { most: { amount: 85000, currency: "EUR" } }).why, "already"); A.wish("Zoe", { rooms: 1 });
  A.setFacts("leo", b, { rooms: 1, floor: null, has: [] }); ad(a, 90000); const y = ad(b, 80000); assert.deepEqual(A.tell(p), [{ person: "Zoe", ad: y }], "it fits both wishes and is told once"); assert.deepEqual(A.tell(p), []); assert.deepEqual(A.mine("Omar"), []); assert.equal(A.endWish("Omar", w).why, "nothing_waiting");
  A.wish("Zoe", { has: ["pets"] }); assert.equal(A.wish("Zoe", { has: ["lift"] }).why, "limit"); A.endWish("Zoe", w); assert.equal(A.mine("Zoe").length, 2); day = letAdd(day, 91); assert.deepEqual(A.mine("Zoe"), []); assert.equal(A.wishes.length, 0, "an ended wish is not kept");
});
