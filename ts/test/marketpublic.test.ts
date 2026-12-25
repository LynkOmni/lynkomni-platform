/** The Storefront's public page for its owner (ts/src/marketpublic.ts): who may change it, what is asked of the cloud, and what is drawn. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { PublicDemo, PublicPage } from "../src/marketpublic.js";
import type { PbData, PbLook } from "../src/marketpublic.js";

const o: PbLook = { t: (k, v) => k + (v ? ` ${Object.values(v).join("/")}` : ""), esc: (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;"), num: String, online: true, handle: "handle", step: "" };
const data = (more: Partial<PbData> = {}): PbData => ({ address: "https://shop.lynkomni.com/a", on: { search: false, feed: false, ai: false }, feed: null, live: 2, complete: 1, lacks: [{ name: "Tea <1 kg>", lacks: ["picture"] }], waiting: 0, domain: null, ownDomain: true, role: "owner", deleted: false, ...more });

test("staff see the page but change nothing", () => {
  const p = new PublicPage(data({ role: "cashier" })), h = p.html(o);
  for (const a of ["search", "feed", "ai", "domain", "check", "delete"]) assert.equal(p.act(a, true), null);
  assert.ok(h.includes("mkd_pb_role") && !h.includes('data-act="pb:delete"') && !h.includes("pb_host")); assert.equal((h.match(/ disabled /g) ?? []).length, 3);
});
test("a choice asks for the other way round, and nothing is asked offline", () => {
  const p = new PublicPage(data({ on: { search: true, feed: false, ai: false } }));
  assert.deepEqual(p.act("search", true), { what: "switch", choice: "search", on: false }); assert.deepEqual(p.act("ai", true), { what: "switch", choice: "ai", on: true }); assert.equal(p.act("ai", false), null);
});
test("only the owner deletes, and never while a buyer waits", () => {
  assert.deepEqual(new PublicPage(data()).act("delete", true), { what: "delete" }); assert.equal(new PublicPage(data({ role: "manager" })).act("delete", true), null);
  const p = new PublicPage(data({ waiting: 3 })); assert.equal(p.act("delete", true), null); assert.ok(p.html(o).includes("mkd_pb_delete_wait 3"));
});
test("an own address must be one a business can own; the record shows until it is found", () => {
  const d = new PublicDemo("mamas.kitchen", ["Tea", "Milk"], 0, "owner", true), p = d.page;
  p.input("host", "shop.lynkomni.com"); d.act("domain", true); assert.equal(p.d.domain, null); assert.ok(p.html(o).includes("ckd_e_host"));
  p.input("host", "www.mamas.example"); d.act("domain", true); assert.ok(p.html(o).includes("_lynkomni-shop.www.mamas.example")); d.act("check", true); assert.ok(p.html(o).includes("ckd_d_not"));
  d.act("feed", true); d.act("check", true); assert.equal(p.d.address, "https://www.mamas.example"); assert.equal(d.act("copy:feed", true).copy, "https://www.mamas.example/feed.xml");
});
test("no handle, nothing public; names cannot break out; a deleted Storefront says so and does nothing", () => {
  assert.ok(new PublicPage(data({ address: "" })).html(o).includes("hub:online_shop")); assert.ok(new PublicPage(data()).html(o).includes("Tea &lt;1 kg>"));
  const d = new PublicDemo("a", ["Tea"], 0, "owner", false); assert.equal(d.act("delete", true).ask, "delete"); d.deleted(); assert.ok(d.page.html(o).includes("mkd_pb_deleted")); assert.deepEqual(d.act("search", true), {});
});
