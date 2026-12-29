import test from "node:test";
import assert from "node:assert/strict";
import { CHAT } from "../src/chat.generated.js";
import type { ChatRegister } from "../src/chat.js";
import { HomeTalk } from "../src/hometalk.js";
import { LiveProperty } from "../src/propertylive.js";
import type { LetTerms } from "../src/propertylive.js";
import { LiveUpkeep } from "../src/propertycare.js";

const day = "2026-11-02", t = (k: string): string => (k === "ch_code_words" ? "code, PIN" : k); let s = Date.parse(`${day}T09:00:00Z`);
function set() {
  const h = new LiveProperty([{ id: "mia", name: "Mia", role: "manager" }, { id: "leo", name: "Leo", role: "letting" }, { id: "bea", name: "Bea", role: "accountant" }], () => day), care = new LiveUpkeep(h, () => s / 1000), T = new HomeTalk(h, care, () => ++s, CHAT as unknown as ChatRegister), place = h.addPlace("mia", { name: "River House", kind: "building", currency: "EUR", country: "XX", owners: [{ owner: "Ann", bp: 10000 }], from: day }).id!, u = h.addUnit("mia", { place, name: "A1", kind: "home" }).id!;
  const l = h.write("leo", { unit: u, tenants: ["Tom", "Iris"], kind: "home", from: day, to: null, rent: 1000, every: "month", align: "calendar", due_in: 4, extras: [], steps: [], free: [], deposit: 0, notice_days: 30, rise: null, late: null, words: "" } as LetTerms).id!; h.agree(l, "mia"); for (const x of ["Tom", "Iris"]) h.sign(l, x, h.hash(h.lease(l)!)); return { h, care, T, place, u, l };
}
test("each tenant has their own conversation, and a stranger none", () => {
  const { T, l, place, care, u } = set(); assert.equal(T.write("Zed", l, null, "Hello", t, true).why, "not_allowed"); T.write("Tom", l, null, "The lift is loud", t, true); assert.equal(T.thread("Iris", l), undefined); const j = care.report("Iris", { place, unit: u, kind: "plumbing", what: "Tap" }).id!; T.write("Iris", l, j, "It drips at night", t, true); assert.equal(T.threads.length, 2); assert.equal(T.forOffice("bea", place).length, 0, "only who looks after the place"); assert.deepEqual(T.forOffice("mia", place).map((x) => x.person), ["Iris", "Tom"]);
});
test("a card number is asked about first and never kept", () => {
  const { T, l } = set(); const r = T.write("Tom", l, null, "My card is 4111 1111 1111 1111", t, true); assert.equal(r.why, "masked"); assert.ok(r.found!.length); assert.equal(T.threads.length, 0); T.write("Tom", l, null, "My card is 4111 1111 1111 1111", t, true, true); assert.ok(!T.threads[0]!.msgs[0]!.text.includes("4111 1111 1111 1111"));
});
test("without internet it waits; only the cloud takes it; reading makes it seen", () => {
  const { T, l, place } = set(), id = T.write("Tom", l, null, "Hello", t, false).id!, m = (): string[] => T.threads[0]!.msgs.map((x) => x.state); assert.deepEqual(m(), ["queued"]); assert.equal(T.tick(false), false); T.tick(true); assert.deepEqual(m(), ["sent"]); assert.equal(T.forOffice("mia", place)[0]!.office_unread, 1); T.tick(true); assert.deepEqual(m(), ["accepted"]); T.read(id, "office"); assert.deepEqual(m(), ["confirmed"]);
  assert.equal(T.answer("bea", id, "Yes?", t, true).why, "not_allowed"); T.answer("mia", id, "We look today", t, true); assert.equal(T.threads[0]!.tenant_unread, 1); assert.equal(T.threads[0]!.msgs[1]!.from!.name, "Mia"); T.tick(true); T.read(id, "tenant"); assert.equal(T.threads[0]!.tenant_unread, 0); assert.equal(T.answer("mia", id, "  ", t, true).why, "what");
});
