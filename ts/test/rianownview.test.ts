import { test } from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs"; import { fileURLToPath } from "node:url";
import { RnOwnSample, RnOwnView } from "../src/rianownview.js";
const W = JSON.parse(readFileSync(fileURLToPath(new URL("../../../web/rian/strings.en.json", import.meta.url)), "utf8")) as Record<string, string>;
const make = (limit: number | null): { v: RnOwnView; p: RnOwnSample; kept: [string, string][] } => {
  const kept: [string, string][] = [], p = new RnOwnSample(() => limit, "Till 1", ["c1"]);
  return { p, kept, v: new RnOwnView({ t: (k) => { assert.ok(k in W, k); return W[k]!; }, icon: () => "", place: p, people: () => [{ id: "o1", name: "Grace" }, { id: "c1", name: "<b>Aline" }], keep: (n, x) => kept.push([n, x]) }) };
};
test("a device is let in for named people, once, and shut out only after a second tap", () => {
  const { v, p, kept } = make(3); assert.ok(/Till 1/.test(v.html("")) && /&lt;b&gt;Aline/.test(v.html("")) && !/<b>Aline/.test(v.html("")));
  v.act("add:device"); v.act("show"); assert.ok(/data-act="rn:own:show"/.test(v.html(""))); assert.equal(p.state().devices.length, 1);   // no name, nobody chosen
  v.input("name", "Tablet/2"); v.act("show"); assert.equal(p.state().devices.length, 1); v.act("who:o1"); v.act("show"); assert.equal(p.state().devices.length, 2);
  assert.ok(/<svg class="qr-code"/.test(v.html(""))); v.act("file"); assert.equal(kept[0]![0], "Tablet2.txt"); v.act("close");
  v.act("sure:d1"); assert.equal(p.state().devices.length, 2); v.act("remove:d1"); assert.deepEqual(p.state().devices.map((d) => d.name), ["Tablet/2"]);
});
test("another computer only within the plan, and hours only as real times", () => {
  const { v, p } = make(2); v.act("add:computer"); v.input("name", "Office PC"); v.act("show"); v.act("close"); assert.equal(p.state().used, 2);
  v.act("add:computer"); v.input("name", "Third"); v.act("show"); assert.equal(p.state().used, 2); assert.ok(v.html("").includes(W["rn_own_full"]!)); v.act("close");
  v.input("from", "25:00"); v.act("hours"); assert.deepEqual(p.state().hours, ["19:00", "07:00"]); assert.ok(v.html("").includes(W["rn_own_bad"]!));
  v.input("from", "20:30"); v.act("hours"); assert.deepEqual(p.state().hours, ["20:30", "07:00"]); v.input("from", ""); v.input("to", ""); v.act("hours"); assert.equal(p.state().hours, null);
  v.act("on"); assert.ok(!/rn:own:add/.test(v.html(""))); assert.equal(p.state().on, false);
});
