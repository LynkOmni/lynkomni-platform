import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveBizLinks } from "../src/bizlink.js";
import type { BzDoc, BzLine, BzPaper, BzRes } from "../src/bizlink.js";

const id = (r: BzRes): string => { assert.ok(r.ok, JSON.stringify(r)); return (r as { id: string }).id; }, why = (r: BzRes): string => (r.ok ? "" : r.why);
function make() {
  const day = { now: "2027-02-01" }, made: Record<string, { p: BzPaper; lines: readonly BzLine[] }[]> = { shop: [], mill: [] }, refuse = { why: "" };
  const items: Record<string, string[]> = { shop: ["FLOUR", "BAG"], mill: ["M-1", "M-2", "BAG"] };
  const X = new LiveBizLinks(() => day.now, (b) => (items[b] ? { knows: (c) => items[b]!.includes(c), take: (p, lines) => { if (refuse.why) return { ok: false, why: refuse.why }; made[b]!.push({ p, lines }); return { ok: true, id: `${b}-${made[b]!.length}` }; } } : null));
  const link = id(X.ask("shop", "owner", "mill", ["delivery", "invoice"])); id(X.reply("mill", "manager", link, true, ["order"]));
  return { X, day, made, refuse, link };
}
const L = (code: string, qty: number, price: number): BzLine => ({ code, name: code, qty, price }), D = (x: Partial<BzDoc>): BzDoc => ({ kind: "order", number: "PO-1", order: "", day: "2027-02-01", currency: "USD", lines: [L("FLOUR", 10_000, 2500), L("BAG", 4_000, 100)], tax: 0, ...x });

test("a link needs a yes from an owner or a manager on both sides, and one ends it for both", () => {
  const { X, link, day } = make(); assert.equal(why(X.ask("shop", "owner", "mill", [])), "again"); assert.equal(why(X.ask("mill", "owner", "shop", [])), "again"); assert.equal(why(X.ask("shop", "staff", "farm", [])), "role"); assert.equal(why(X.ask("shop", "owner", "shop", [])), "own");
  const b = id(X.ask("farm", "owner", "shop", ["order"])); assert.equal(why(X.reply("farm", "owner", b, true)), "state", "the asker cannot say yes for the other"); assert.equal(why(X.reply("shop", "accountant", b, true)), "role"); assert.equal(why(X.send("farm", b, D({}))), "state");
  day.now = "2027-03-04"; assert.equal(X.linksOf("farm")[0]!.state, "declined", "nobody answered in 30 days"); assert.deepEqual(X.linksOf("stranger"), []);
  const p = id(X.send("shop", link, D({}))); assert.equal(why(X.end("stranger", "owner", link)), "state"); id(X.end("mill", "owner", link)); assert.equal(X.inbox("mill").find((x) => x.id === p)!.state, "returned"); assert.equal(why(X.send("shop", link, D({ number: "PO-2" }))), "state");
});
test("an order arrives to check, its codes are matched once, and the receiver's own service makes the record", () => {
  const { X, made, refuse, link } = make(), p = id(X.send("shop", link, D({}))); assert.equal(id(X.send("shop", link, D({}))), p, "the same paper twice is one"); assert.equal(X.inbox("mill")[0]!.total, 25_400);   // 10 x 25.00 + 4 x 1.00
  assert.deepEqual(X.unknown("mill", p), ["FLOUR"]); const r = X.take("mill", "staff", "Ann", p); assert.deepEqual(r, { ok: false, why: "codes", codes: ["FLOUR"] }); assert.equal(why(X.match("mill", "owner", p, "FLOUR", "M-9")), "form"); id(X.match("mill", "owner", p, "FLOUR", "M-1"));
  assert.equal(why(X.take("mill", "accountant", "Ann", p)), "role"); assert.equal(why(X.take("shop", "owner", "Olga", p)), "state", "the sender cannot take its own"); refuse.why = "so_why_customer"; assert.deepEqual(X.take("mill", "owner", "Ann", p), { ok: false, why: "refused", detail: "so_why_customer" }); assert.equal(X.inbox("mill")[0]!.state, "waiting"); refuse.why = "";
  id(X.take("mill", "owner", "Ann", p)); assert.deepEqual(made["mill"]![0]!.lines.map((x) => x.code), ["M-1", "BAG"]); assert.equal(why(X.take("mill", "owner", "Ann", p)), "state"); assert.equal(why(X.send("shop", link, D({ tax: 5 }))), "already_taken");
  const out = X.outbox("shop")[0]!; assert.deepEqual([out.state, out.by, out.became], ["taken", "", ""]); assert.deepEqual(X.linksOf("shop")[0]!.codes, { shop: {} }, "one side never sees the other's codes");
  const q = id(X.send("shop", link, D({ number: "PO-2" }))); assert.deepEqual(X.unknown("mill", q), [], "remembered"); const q2 = id(X.send("shop", link, D({ number: "PO-2", tax: 9 }))); assert.notEqual(q, q2); assert.equal(X.inbox("mill").find((x) => x.id === q)!.state, "replaced");
  id(X.send("mill", link, D({ kind: "delivery", number: "DN-9", order: "PO-1", lines: [L("M-1", 1_000, 0)] }))); assert.deepEqual([X.inbox("shop")[0]!.lines[0]!.code, X.flags("shop", X.inbox("shop")[0]!.id)], ["FLOUR", []], "the mill's own code goes out as the shop's");
  assert.equal(why(X.turnDown("mill", "owner", "Ann", q2, " ")), "reason"); id(X.turnDown("mill", "owner", "Ann", q2, "Out of stock")); assert.equal(X.outbox("shop")[0]!.reason, "Out of stock"); assert.notEqual(id(X.send("shop", link, D({ number: "PO-2", tax: 9 }))), q2, "after a no it may be sent again");
});
test("a delivery and an invoice are held against the order: please check, never blocked", () => {
  const { X, link } = make(); id(X.send("shop", link, D({}))); const del = D({ kind: "delivery", number: "DN-1", order: "PO-1", lines: [L("FLOUR", 6_000, 0)] });
  assert.equal(why(X.send("mill", link, { ...del, order: "PO-9" })), "no_order"); assert.equal(why(X.send("shop", link, D({ kind: "invoice", number: "I" }))), "not_taken"); const a = id(X.send("mill", link, del)); assert.deepEqual(X.flags("shop", a), []); id(X.take("shop", "staff", "Sam", a));
  const b = id(X.send("mill", link, { ...del, number: "DN-2", lines: [L("FLOUR", 5_000, 0), L("SUGAR", 1_000, 0)] })); assert.deepEqual(X.flags("shop", b), [{ line: 0, what: "more", was: 10_000, is: 11_000 }, { line: 1, what: "not_ordered", was: 0, is: 1_000 }]); id(X.turnDown("shop", "staff", "Sam", b, "Too much"));
  const inv = id(X.send("mill", link, D({ kind: "invoice", number: "INV-7", order: "PO-1", lines: [L("FLOUR", 7_000, 2600)], tax: 100 }))); assert.deepEqual(X.flags("shop", inv), [{ line: 0, what: "price", was: 2500, is: 2600 }, { line: 0, what: "more", was: 6_000, is: 7_000 }]);
  assert.equal(why(X.take("shop", "staff", "Sam", inv)), "role"); id(X.take("shop", "accountant", "Amina", inv)); assert.equal(X.inbox("shop")[0]!.total, 18_300);   // 7 x 26.00 + 1.00
  for (const bad of [{ number: " " }, { lines: [] }, { currency: "usd" }, { day: "2027-02-30" }, { lines: [L("FLOUR", 1.5, 1)] }, { tax: -1 }]) assert.equal(why(X.send("mill", link, D({ kind: "invoice", ...bad }))), "form", JSON.stringify(bad));
});
