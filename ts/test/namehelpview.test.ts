import test from "node:test";
import assert from "node:assert/strict";
import { NameHelpDesk } from "../src/namehelpview.js";

function desk() {
  const o = { online: true, asked: [] as string[][], wait: 0 };
  const d = new NameHelpDesk({ t: (k, v) => (v && Object.keys(v).length ? `${k}(${Object.values(v).join(",")})` : k), esc: (s) => s.replace(/</g, "&lt;"), icon: () => "", online: () => o.online,
    door: { open: (c) => (o.wait ? o.wait : c === "4MN8RT" ? { shown: "Ama <b>", username: "ama.shop" } : "code"), propose: (k, n) => { if (n === "Bad") return false; o.asked.push([k, n]); return true; } } });
  return { d, o };
}
test("the code opens the help, a wrong one says so and is cleared, and too many make the shop wait", () => {
  const { d, o } = desk(); d.input("code", "xx"); d.act("code"); assert.match(d.html(), /nh_bad_code/); assert.equal(d.code, "");
  o.wait = 10; d.input("code", "4MN8RT"); d.act("code"); assert.match(d.html(), /nh_wait\(10\)/);
  o.wait = 0; d.input("code", " 4mn 8rt "); d.act("code"); assert.equal(d.step, "name"); assert.match(d.html(), /Ama &lt;b>/); assert.match(d.html(), /@ama\.shop/);
});
test("a name goes to the customer, is refused with its reason, and only the customer's own word ends it", () => {
  const { d, o } = desk(); d.input("code", "4MN8RT"); d.act("code"); assert.equal(d.kind, "legal"); d.act("ask"); assert.match(d.html(), /nh_bad_name/);
  d.input("name", "Bad"); d.act("ask"); assert.equal(d.step, "name"); d.act("kind:shown"); d.input("name", "  Tantie   Ama "); d.act("ask"); assert.deepEqual(o.asked, [["shown", "Tantie Ama"]]); assert.match(d.html(), /nh_asked/); assert.doesNotMatch(d.html(), /nh:ask/);
  assert.equal(d.heard("done"), true); assert.match(d.html(), /nh_done/); assert.equal(d.name, ""); assert.equal(d.heard("refused"), false); d.act("again"); assert.equal(d.step + String(d.who), "codenull");
});
test("nothing is done or queued without the internet", () => {
  const { d, o } = desk(); o.online = false; d.input("code", "4MN8RT"); d.act("code"); assert.equal(d.step, "code"); assert.match(d.html(), /online_only/); assert.match(d.html(), /disabled/);
  o.online = true; d.act("code"); o.online = false; d.input("name", "Ama Mensah"); d.act("ask"); assert.equal(o.asked.length, 0);
});
