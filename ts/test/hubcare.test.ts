/** Beside LynkHub's list (ts/src/hubcare.ts): saved, compared, asked, helped, left, and the developer's figures. Worked by hand. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { HubCare, hcNext, hcSeek, hcSpread } from "../src/hubcare.js";
import { LiveDev } from "../src/devlive.js";
import { LiveHub } from "../src/hublive.js";
import type { HbPage } from "../src/hublive.js";

const T = 1_800_000_000, DAY = 86400, why = (r: { ok: boolean; why?: string }): string => (r.ok ? "ok" : r.why!);
function world() {
  const at = { t: T }, X = new LiveDev(() => at.t), H = new LiveHub(X), C = new HubCare(X, H);
  const app = (who: string, name: string, asks: [string, boolean][], cents = 0, period = "month"): string => {
    const r = X.create(who, name, asks.map((x) => x[0])); assert.ok(r.ok); const id = r.ok ? r.app.id : ""; const p: HbPage = { name, short: "Each day in one picture.", long: "x".repeat(90), notes: "The first version.", kind: "app", group: "sell", seen_by: "everyone", privacy: "https://example.com/p", help: "https://example.com/h", permissions: Object.fromEntries(asks.map(([s, needed]) => [s, { why: "It cannot work without.", needed }])), price: cents ? { cents, period } : null, leave_hook: "" };
    H.write(id, who, p); const w = H.row(id)!; w.sent = at.t; for (let i = 0; i < 2 && w.sent !== null; i++) H.look(id, true); return id;
  };
  return { at, X, H, C, app };
}
test("the list is filtered and ordered by the person's own choices, never by money", () => {
  const { at, H, C, app } = world(), a = app("ana", "Bee", [["pos:sales.read", true]]); at.t += DAY; const b = app("ben", "Ant", [["crm:contacts.read", true]], 500); at.t += DAY; const c = app("cem", "Cat", [["invoicing:invoices.write", true]], 900);
  for (let i = 0; i < 5; i++) H.reviews.push({ app: a, business: `r${i}`, stars: i < 4 ? 4 : 5, words: "", at: at.t }); const l = H.find("shop"), ids = (q: Parameters<typeof hcSeek>[1]): string[] => hcSeek(l, q).map((x) => x.app);
  assert.deepEqual([ids({ sort: "name" }), ids({ sort: "newest" }), ids({ sort: "stars" })], [[b, a, c], [c, b, a], [a, b, c]]); assert.deepEqual([ids({ price: "free" }), ids({ price: "paid", sort: "name" }), ids({ works: "crm" }), ids({ risk: "high" }), ids({ stars: true }), ids({ quality: true })], [[a], [b, c], [b], [c], [a], []], "4.2 of 5 is at least 4");
  assert.deepEqual(hcSpread(H.reviews).map((x) => x.n), [1, 4, 0, 0, 0]); C.keep("shop", b); assert.deepEqual(C.kept("shop").map((x) => x.app), [b]); C.keep("shop", b); assert.equal(C.kept("shop").length, 0); for (const x of [a, b, c]) C.put(x); const d = app("dan", "Dog", [["pos:sales.read", true]]); C.put(d); assert.deepEqual(C.beside, [b, c, d]); C.put(c); assert.deepEqual(C.beside, [b, d]);
});
test("what fits is worked out from services already opened to an app; a choice changes later, what is needed does not", () => {
  const { X, H, C, app } = world(), a = app("ana", "Bee", [["pos:sales.read", true], ["stock:stock.read", false]]), b = app("ben", "Ant", [["stock:stock.read", true]]), c = app("cem", "Cat", [["crm:contacts.read", true]]); assert.deepEqual(C.suits("shop"), []); H.join("shop", a, ["pos:sales.read"]); assert.deepEqual(C.suits("shop"), []);
  assert.equal(why(C.change("shop", a, ["pos:sales.read", "stock:stock.read"])), "ok"); assert.ok(X.gives("shop", a).has("stock:stock.read")); assert.deepEqual(C.suits("shop").map((x) => x.app), [b]); assert.equal(why(C.change("shop", a, ["stock:stock.read"])), "needed"); assert.equal(why(C.change("shop", a, ["pos:sales.read"])), "ok"); assert.equal(X.gives("shop", a).size, 1); assert.equal(why(C.change("shop", c, [])), "gone");
});
test("a question stays between the two; a review is helped once each, answered by the developer and taken away by its writer", () => {
  const { H, C, app } = world(), a = app("ana", "Bee", [["pos:sales.read", true]]); assert.equal(why(C.ask("shop", a, "no")), "mend"); for (let i = 0; i < 5; i++) assert.equal(why(C.ask("shop", a, `Question ${i}`)), "ok"); assert.equal(why(C.ask("shop", a, "One more?")), "nothing", "five open at once"); const q = C.asks[0]!; assert.equal(why(C.answer(q.id, "ben", "Yes.")), "owner"); assert.equal(why(C.answer(q.id, "ana", "Yes.")), "ok"); assert.equal(q.answered, T); assert.equal(why(C.ask("shop", a, "One more?")), "ok");
  H.joined.push({ app: a, business: "r1", at: T - 40 * DAY, ends: null, left: null, price: null }); H.reviews.push({ app: a, business: "r1", stars: 4, words: "Good", at: T - DAY }, { app: a, business: "r2", stars: 5, words: "", at: T }); assert.equal(C.usedDays(H.reviews[0]!), 39); assert.equal(why(C.help("r1", a, "r1")), "nothing"); C.help("shop", a, "r1"); assert.equal(C.of(a)[0]!.business, "r1", "what helped comes first"); C.help("shop", a, "r1"); assert.equal(C.helps(H.reviews[0]!).length, 0);
  assert.equal(why(C.answerReview(a, "ana", "r1", "Write to me at a@b.com")), "mend"); assert.equal(why(C.answerReview(a, "ana", "r1", "Thank you.")), "ok"); assert.equal(H.reviews[0]!.answer, "Thank you."); assert.equal(why(C.takeAway("r1", a)), "ok"); assert.equal(H.reviews.length, 1);
});
test("the developer sees totals; words from 5 searches and reasons from 5 businesses", () => {
  const { at, H, C, app } = world(), a = app("ana", "Bee", [["pos:sales.read", true]], 500), l = H.find("shop"); C.count("list", a); at.t += 31 * DAY; C.count("list", a); C.count("open", a); for (let i = 0; i < 4; i++) C.searched("busy hours", l); assert.deepEqual(C.figures(a).words, []); C.searched("busy", l); assert.deepEqual(C.figures(a).words, [{ word: "busy", n: 5 }]);
  for (let i = 0; i < 5; i++) { C.because(a, "price"); if (i < 4) C.because(a, "no_need"); } C.because(a, "nonsense"); const f = C.figures(a); assert.deepEqual([f.list, f.open, f.reasons], [1, 1, [{ reason: "price", n: 5 }]], "31 days ago is outside"); assert.equal(C.figures(a, 90).list, 2); const w = C.days(a, 90); assert.deepEqual([w.length, w.at(-1)!.list, w[19]!.list, w.reduce((n, x) => n + x.list, 0)], [30, 1, 1, 2], "3 days each: 31 days back is in the 11th part from the end"); assert.deepEqual(C.days(a, 7).map((x) => x.open), [0, 0, 0, 0, 0, 0, 1]); H.join("s1", a, ["pos:sales.read"]); H.join("s2", a, ["pos:sales.read"], true); assert.equal(C.figures(a).month, 500, "a trial pays nothing");
});
test("the developer invites, rests and appeals; LynkOmni's own closing stops everything", () => {
  const { X, H, C, app } = world(), a = app("ana", "Bee", [["pos:sales.read", true]]); assert.equal(why(C.invite(a, "ben", "shop", true)), "owner"); C.invite(a, "ana", "shop", true); C.invite(a, "ana", "shop", true); assert.deepEqual(H.row(a)!.invited, ["shop"]); H.join("shop", a, ["pos:sales.read"]);
  assert.equal(why(C.rest(a, "ana", true)), "ok"); assert.equal(why(H.join("two", a, ["pos:sales.read"])), "closed"); assert.ok(H.inside(a, "shop"), "those inside go on"); assert.equal(why(C.rest(a, "ana", false)), "ok"); assert.equal(why(H.join("two", a, ["pos:sales.read"])), "ok");
  H.remove(a); assert.equal(X.gives("shop", a).size, 0); assert.equal(H.row(a)!.state, "removed"); assert.equal(why(C.rest(a, "ana", false)), "nothing"); assert.equal(why(C.appeal(a, "ana", "We repaired it.")), "ok"); assert.equal(why(C.appeal(a, "ana", "Again please")), "nothing");
});
test("the next bill keeps its day, or takes the month's last", () => {
  const d = (s: string): number => Date.parse(`${s}T00:00:00Z`) / 1000; assert.equal(hcNext(d("2027-01-31"), "month", d("2027-02-01")), d("2027-02-28")); assert.equal(hcNext(d("2027-01-31"), "month", d("2027-02-28")), d("2027-03-31")); assert.equal(hcNext(d("2028-02-29"), "year", d("2028-03-01")), d("2029-02-28"));
});
