import test from "node:test";
import assert from "node:assert/strict";
import { TrackHere } from "../src/trackhere.js";
import { format, luhnDigit } from "../src/idformat.js";
import type { View } from "../src/tracking.js";

const id = (code: string, p: string): string => format(code, p + luhnDigit(p)), ORD = id("ORD", "12345678901"), V = (k: string): View => ({ kind: k, label: `trk_${k}`, state: "accepted", step: "x", ended: false, steps: [], eta: null, late: false, progress: null, children: [] });
const L = { t: (k: string) => k, esc: (s: string) => s.replace(/[<>"&]/g, "_"), icon: () => "", time: (x: string) => x, chip: () => "", scanner: true };
function make(): { h: TrackHere; said: string[]; at: { online: boolean } } { const said: string[] = [], at = { online: true }; return { said, at, h: new TrackHere({ online: () => at.online, here: (w) => (w === "SRV-7K3M9Q" ? V("queue_ticket") : null), cloud: (x) => (x === ORD ? V("order") : null), note: (o) => { said.push(o); } }) }; }
test("a code or a typed number shows the customer's tracker, and nothing says who", () => {
  const { h, said } = make(); for (const x of [ORD, ` ${ORD.toLowerCase()} `, `https://shop.lynkomni.com/track/${ORD}`]) { h.clear(); h.look(x); assert.equal(h.state.on, "found", x); } assert.match(h.html(L), /kt_private/); assert.deepEqual(new Set(said), new Set(["found"]));
});
test("its own tickets are found without internet; an order says it needs it", () => {
  const { h, at } = make(); at.online = false; h.look("srv-7k3m9q"); assert.equal(h.state.on, "found"); h.look(ORD); assert.equal(h.state.on, "offline"); assert.match(h.html(L), /kt_offline/);
});
test("a wrong number, a code for the person's own phone, and another company's address", () => {
  const { h } = make(); for (const x of ["LOORD-1111-1111-1111", id("ORD", "99999999999"), "hello", "LOORD-12", "https://example.com/track/1", `https://shop.lynkomni.com.example.com/track/${ORD}`]) { h.look(x); assert.equal(h.state.on, "none", x); }
  for (const x of [`https://pay.lynkomni.com/r/${id("RCP", "12345678901")}`]) { h.look(x); assert.equal(h.state.on, "phone", x); assert.doesNotMatch(h.html(L), /href|example/); }
  h.look("   "); h.clear(); h.input("th:n", `"><img>`); assert.doesNotMatch(h.html(L), /<img/); h.act("th:go"); assert.equal(h.typed, ""); assert.equal(h.state.on, "none");
});
