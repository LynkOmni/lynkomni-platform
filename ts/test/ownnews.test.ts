import test from "node:test";
import assert from "node:assert/strict";
import { oatAdd, oatHtml } from "../src/ownarticle.js";
import { OwnHelpDesk } from "../src/ownhelp.js";
import { newOwpState, ownPageInput, owpKeepTicks, owpTicksOf } from "../src/ownpageview.js";
import { OwnLooks, newOlMore } from "../src/ownlook.js";

const MON = 29985660, L = { t: (k: string) => k, esc: (s: string) => s.replace(/</g, "&lt;") };
const desk = (): OwnHelpDesk => new OwnHelpDesk("pro", { id: "ama", name: "Ama", langs: ["en"] }, { team: "Help", hours: "Day", offset: 0 });
test("a step to tick is a real box, numbered through the whole text, and only shown where nobody can tick", () => {
  const text = "- [ ] Unpack\n- [ ] Plug in <b>\n\nThen\n- [] Print", h = oatHtml(L, text, [], 3, [1]); assert.equal(h.match(/type="checkbox"/g)!.length, 3); assert.match(h, /checked data-in="owp:step:1"/); assert.match(h, /owp:step:2/); assert.ok(!h.includes("<b>")); assert.equal(h.match(/<ul/g)!.length, h.match(/<\/ul>/g)!.length);
  assert.match(oatHtml(L, text), /disabled/); assert.equal(oatAdd("", "steps", "x"), "- [ ] x\n- [ ] x");
});
test("news stands on top for thirty days from the day customers can read it, the newest first", () => {
  const D = desk(), add = (n: string, live: boolean): string => D.addArticle("ama", { title: { en: n }, text: { en: "Words" }, live }, MON).id!; const a = add("One", true), b = add("Two", true), c = add("Three", false);
  for (const id of [a, b, c]) assert.ok(D.setNews("ama", id, true, MON).ok); assert.equal(D.setNews("eve", a, true, MON).why, "rights"); assert.deepEqual(D.newsNow(MON), [b, a]);
  D.showArticle("ama", c, true, MON + 1440); assert.deepEqual(D.newsNow(MON + 1440), [c, b, a]); assert.deepEqual(D.newsNow(MON + 30 * 1440), [c]); D.setNews("ama", c, false, MON); assert.deepEqual(D.newsNow(MON + 30 * 1440), []);
});
test("ticks belong to one business, go away again, and a broken value is nothing", () => {
  const st = newOwpState(desk(), new OwnLooks("max", [{ look: { brand: "main", name: "Kivu", colour: "#0F766E", welcome: {}, footer: [], address: "", powered: true, assistant: "", team: "" }, more: newOlMore() }]), MON); st.article = "a1";
  assert.equal(ownPageInput(st, "owp:step:2", ""), "chosen"); owpKeepTicks("kivu", st.ticks); assert.deepEqual(owpTicksOf("kivu"), { a1: [2] }); assert.deepEqual(owpTicksOf("other"), {}); ownPageInput(st, "owp:step:2", ""); owpKeepTicks("kivu", st.ticks); assert.deepEqual(owpTicksOf("kivu"), {});
});
