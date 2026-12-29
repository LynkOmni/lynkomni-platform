import test from "node:test";
import assert from "node:assert/strict";
import { SC_TRIES, ScanSteps } from "../src/scansteps.js";
import { Tracking } from "../src/tracking.js";
import { REGISTER } from "../src/tracking.generated.js";
const at = 1_800_000_000;
function set() {
    const T = new Tracking(REGISTER), log = [], ev = (type, payload, dt = 0) => { T.apply({ type, payload, at: at + dt }, "shop"); };
    for (const d of ["d1", "d2"]) {
        ev("DeliveryRequested", { delivery_id: d, order_id: `o${d}`, own_rider: true, price: 0, currency: "USD" });
        ev("DeliveryAccepted", { delivery_id: d }, 10);
    }
    ev("OrderSentToKitchen", { order_id: "o1", table_id: "t", lines: [{ line_no: 0 }] });
    ev("KitchenItemReady", { order_id: "o1", line_no: 0 }, 20);
    ev("OrderSentToKitchen", { order_id: "o2", table_id: "t", lines: [{ line_no: 0 }] });
    const map = { "DLV-1": ["delivery", "d1"], "DLV-2": ["delivery", "d2"], "ORD-1": ["order", "o1"], "ORD-2": ["order", "o2"] };
    const s = new ScanSteps({ track: T, steps: [{ kind: "delivery", step: "on_the_way" }, { kind: "delivery", step: "delivered" }, { kind: "order", step: "collected" }], find: (c) => (map[c] ? { kind: map[c][0], record: map[c][1] } : null), codeRight: (_r, c) => c === "4821",
        emit: (event, kind, record, _s, proof) => { log.push(`${event}:${record}:${proof ?? ""}`); ev(event, { [REGISTER.kinds.find((k) => k.id === kind).key]: record }, 100 + log.length); } });
    return { s, log };
}
test("one step, one label after another; the same label twice is marked once", () => {
    const { s, log } = set();
    assert.equal(s.scan("DLV-1"), null, "no step chosen yet");
    s.act("sc:step:delivery:on_the_way");
    assert.equal(s.scan("dlv-1").how, "ok");
    assert.equal(s.scan("DLV-2").how, "ok");
    assert.equal(s.scan("DLV-1").how, "same");
    assert.deepEqual([s.count, log], [2, ["DeliveryPickedUp:d1:", "DeliveryPickedUp:d2:"]]);
});
test("a label of another kind, another company or nobody marks nothing", () => { const { s, log } = set(); s.choose("delivery", "on_the_way"); for (const c of ["ORD-1", "NOPE-1", "https://evil.example/track/DLV-1"])
    assert.equal(s.scan(c).how, "unknown", c); assert.equal(log.length, 0); });
test("a step never jumps ahead", () => { const { s, log } = set(); s.choose("delivery", "delivered"); const r = s.scan("DLV-1"); assert.deepEqual([r.how, r.why], ["refused", "after:on_the_way"]); assert.equal(log.length, 0); });
test("the hand-over asks for that customer's code, and five wrong ones stop it", () => {
    const { s, log } = set();
    s.choose("order", "collected");
    assert.equal(s.scan("ORD-1"), null);
    assert.equal(s.ask.record, "o1");
    s.input("sc:code", "48 21x");
    assert.equal(s.typed, "4821");
    assert.equal(s.code().how, "ok");
    assert.deepEqual(log, ["PickupHandedOver:o1:code"]);
    const b = set();
    b.s.choose("order", "collected");
    b.s.scan("ORD-1");
    for (let i = 0; i < SC_TRIES; i++) {
        b.s.input("sc:code", "0000");
        b.s.code();
    }
    assert.equal(b.s.bad, "stop");
    b.s.scan("ORD-1");
    b.s.input("sc:code", "4821");
    assert.equal(b.s.code(), null);
    assert.equal(b.log.length, 0);
});
