import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SmallApps, smallScreen } from "../src/chatapps.js";
import type { ApServer } from "../src/chatapps.js";
import { cdHub } from "../src/chatdoors.js";
import type { LiveHub } from "../src/hublive.js";

const T = 30_000_000, ASK = { title: "Delivery cost", parts: [{ kind: "choice", id: "area", label: "Area", options: ["Town", "Lake"] }, { kind: "number", id: "kg", label: "Weight in kg" }] };
const make = (step: ApServer["step"], on = { yes: true }) => new SmallApps((b, a) => (on.yes && a === "cost" ? { name: "Delivery cost", server: { step } } : null), (b, a, p) => `ref:${b}:${p}`);

test("the phone and the cloud refuse the same screens", () => { for (const v of (JSON.parse(readFileSync(new URL("../../../contract/vectors/chat-world.v1.json", import.meta.url).pathname, "utf8")) as { small: { in: unknown; lang: string; out: string | null }[] }).small) assert.equal(smallScreen(v.in, v.lang), v.out, JSON.stringify(v).slice(0, 200)); });
test("questions, exact answers, one result; the app never learns who it is", () => {
  const got: unknown[] = [], A = make((ref, n, a) => { got.push([ref, n, a]); return n === 0 ? ASK : { title: "Delivery cost", parts: [{ kind: "done", text: "Town, 3 kg: 2.50" }] }; }), id = A.open("shop", "cost", "ben", T).id!; assert.equal(A.open("shop", "other", "ben", T).ok, false); assert.equal(A.open("shop", "cost", "kid", T, "en", true).why, "child");
  for (const bad of [{}, { area: "Moon", kg: 3 }, { area: "Town", kg: 1.5 }, { area: "Town", kg: "3" }]) assert.equal(A.answer(id, bad as never, T).ok, false); assert.equal(A.answer(id, { area: "Town", kg: 3, extra: "phone 078" }, T + 1).ok, true); assert.deepEqual(got.at(-1), ["ref:shop:ben", 1, { area: "Town", kg: 3 }], "nothing but what was asked"); assert.equal(A.visits.get(id)!.result, "Town, 3 kg: 2.50"); assert.equal(A.answer(id, {}, T + 2).ok, false);
});
test("one thing shared after its own yes; a payment is the chat's own and the app hears only paid or not", () => {
  const got: unknown[] = [], A = make((_r, n, a) => { got.push(a); return n === 0 ? { title: "Send it", parts: [{ kind: "share", id: "tel", label: "To call you on arrival", what: "phone" }, { kind: "share", id: "who", label: "Your name", what: "name" }, { kind: "pay", id: "fee", label: "Delivery", price: 250, currency: "USD" }] } : { title: "Send it", parts: [{ kind: "done", text: "On its way" }] }; }), id = A.open("shop", "cost", "ben", T).id!, own = { phone: "+250 700", name: "Ben", email: "b@x" };
  assert.equal(A.share(id, "email", true, T), false, "not asked for"); A.share(id, "phone", true, T); A.share(id, "name", true, T); A.share(id, "name", false, T); assert.equal(A.pay(id, false, T), null); assert.deepEqual(A.pay(id, true, T), { price: 250, currency: "USD" }); assert.equal(A.answer(id, {}, T, own).why, "paying"); assert.equal(A.partner(id, true), true); assert.equal(A.partner(id, false), false, "once"); assert.equal(A.pay(id, true, T), null, "never twice");
  assert.ok(A.answer(id, {}, T, own).ok); assert.deepEqual(got.at(-1), { tel: "+250 700", who: false, fee: true });
});
test("a secret, a link or LynkOmni's name stops the app until the business lets it back; a quiet visit and a switched-off app end", () => {
  for (const [text, why] of [["Your PIN please", "secret"], ["Go to pay-here.shop", "link"]] as const) { const A = make(() => ({ title: "Cost", parts: [{ kind: "text", text }] })); assert.equal(A.open("shop", "cost", "ben", T).why, why); assert.equal(A.open("shop", "cost", "cal", T).why, "stopped"); assert.equal(A.open("shop-2", "cost", "cal", T).why, why, "each business decides for itself"); A.allow("shop", "cost"); assert.equal(A.open("shop", "cost", "cal", T).why, why); }
  const on = { yes: true }, A = make(() => ASK, on), a = A.open("shop", "cost", "ben", T).id!; assert.equal(A.answer(a, { area: "Town", kg: 1 }, T + 30).why, "quiet"); const b = A.open("shop", "cost", "ben", T).id!; on.yes = false; assert.equal(A.answer(b, { area: "Town", kg: 1 }, T + 1).why, "switched_off");
  const down = make(() => { throw new Error("x"); }); assert.equal(down.open("shop", "cost", "ben", T).why, "app_down"); assert.equal(down.open("shop", "cost", "ben", T).why, "app_down", "down is no offence"); const loop = make(() => ASK), l = loop.open("shop", "cost", "ben", T).id!; for (let i = 0; i < 39; i++) assert.ok(loop.answer(l, { area: "Town", kg: 1 }, T).ok); assert.equal(loop.answer(l, { area: "Town", kg: 1 }, T).why, "too_long");
});
test("joined with LynkHub: listed, unchanged and switched on, or it does not open", () => {
  const row = { state: "listed", live: { name: "Cost" } }, st = { current: true, inside: true }, H = { row: () => row, current: () => st.current, inside: () => (st.inside ? {} : undefined) } as unknown as LiveHub, A = new SmallApps(cdHub(H, () => ({ step: () => ASK })), () => "r"); assert.ok(A.open("shop", "cost", "ben", T).ok);
  st.current = false; assert.equal(A.open("shop", "cost", "ben", T).ok, false); st.current = true; st.inside = false; assert.equal(A.open("shop", "cost", "ben", T).ok, false); st.inside = true; row.state = "paused"; assert.equal(A.open("shop", "cost", "ben", T).ok, false);
});
