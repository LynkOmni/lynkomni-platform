/** The rest of Your look on screen (SUPPORT): what is chosen is saved as one, undone as one, and planned for a day. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { newSowState, supportLookAct, supportLookInput, supportOwnAct, supportOwnHtml, supportOwnInput } from "../src/supportownview.js";
import { OLV_PARTS, olvCodeHtml } from "../src/ownlookview.js";
import { olCheck } from "../src/ownlook.js";
import type { SpLook } from "../src/supportplan.js";
const look: SpLook = { brand: "main", name: "Kivu", colour: "#0F766E", welcome: { en: "Hello" }, footer: [], address: "", powered: true, assistant: "" };
const V = { t: (k: string, v: Record<string, string | number> = {}): string => [k, ...Object.values(v)].join(" "), esc: (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;"), lang: "en", num: String };
const count = (h: string, x: string): number => h.split(x).length - 1;
test("every part opens on every plan, a higher plan is named and never sold as included", () => {
  for (const tier of ["free", "plus", "pro", "max"] as const) for (const part of OLV_PARTS) { const st = newSowState(tier, look); supportLookInput(V, st, "olv:part", part); const h = supportOwnHtml(V, st); assert.ok(h.includes(`olv_p_${part}`)); if (tier === "max") assert.equal(h.includes("sow_from"), false, part); }
  const st = newSowState("free", look); supportLookInput(V, st, "olv:part", "ready"); assert.equal(count(supportOwnHtml(V, st), 'data-act="olv:ready:'), 3); assert.ok(supportOwnHtml(V, st).includes("sow_from pv_plus"));
});
test("a ready look, its foot and its words are saved together and undone together", () => {
  const st = newSowState("plus", look); supportLookAct(V, st, "olv:ready:3"); assert.notEqual(st.now.colour, look.colour); supportLookInput(V, st, "olv:w_waiting", "One moment <b>"); supportOwnAct(st, "sow:save");
  assert.equal(st.looks.now.get("main")!.more.ready, 3); const h = supportOwnHtml(V, st); assert.equal(h.includes("<b>One"), false); assert.ok(h.includes("One moment &lt;b>")); supportOwnAct(st, "sow:undo"); assert.equal(st.now.colour, look.colour); assert.equal(st.more.more.ready, 0);
});
test("a mistake in another part is named with the way there, and nothing is saved", () => {
  const st = newSowState("pro", look); supportLookAct(V, st, "olv:footer:6"); supportLookInput(V, st, "olv:links", "example.com"); supportOwnAct(st, "sow:save"); assert.equal(st.looks.now.get("main")!.more.footer.preset, 0);
  const h = supportOwnHtml(V, st); assert.ok(h.includes("olv_e_link")); assert.ok(h.includes('data-act="olv:part:footer"')); supportLookInput(V, st, "olv:links", "https://example.com"); supportOwnAct(st, "sow:save"); assert.equal(st.looks.now.get("main")!.more.footer.preset, 6);
});
test("a question that depends on a removed one is asked freely again; two questions never share a name", () => {
  const st = newSowState("pro", look); for (const a of ["olv:ask", "olv:ask"]) supportLookAct(V, st, a); supportLookInput(V, st, "olv:ask0", "What"); supportLookInput(V, st, "olv:kind0", "choice"); supportLookInput(V, st, "olv:choices0", "A\nB\n"); supportLookInput(V, st, "olv:ask1", "Number"); supportLookInput(V, st, "olv:after1", '["q1","A"]');
  assert.deepEqual(st.more.more.questions[1]!.after, { id: "q1", is: "A" }); supportLookAct(V, st, "olv:remove:0"); assert.equal(st.more.more.questions[0]!.after, undefined); supportLookAct(V, st, "olv:ask"); assert.deepEqual(st.more.more.questions.map((q) => q.id), ["q2", "q3"]);
});
test("a change waits for its day and only a day to come is taken", () => {
  const st = newSowState("plus", look); st.clock = Date.UTC(2027, 0, 4, 10) / 60_000; st.now.name = "Kivu Two"; st.more.day = "2027-01-04"; supportOwnAct(st, "sow:plan"); assert.equal(st.more.planned, "bad"); st.more.day = "2027-02-01"; supportOwnAct(st, "sow:plan"); assert.equal(st.more.planned, "2027-02-01");
  assert.equal(st.looks.now.get("main")!.look.name, "Kivu"); assert.deepEqual(st.looks.tick(Date.UTC(2027, 1, 1) / 60_000), ["main"]); assert.equal(st.looks.now.get("main")!.look.name, "Kivu Two");
});
test("the printed code: the business's colour only when a phone can still read it", () => {
  const st = newSowState("pro", look); st.more.more.code = "colour"; assert.ok(olvCodeHtml(V, look, st.more.more, "https://shop.lynkomni.com/kivu/chat").includes("--olv-code"));
  assert.equal(olvCodeHtml(V, { ...look, colour: "#FFF59D" }, st.more.more, "https://shop.lynkomni.com/kivu/chat").includes("--olv-code:#FFF59D"), false);
});
test("brands: each keeps its own page, unsaved changes wait, and the plan says how many", () => {
  const st = newSowState("pro", look); st.now.name = "Kivu Two"; supportOwnAct(st, "sow:addbrand"); supportOwnAct(st, "sow:addbrand:yes"); assert.equal(st.brandMsg, "empty"); supportOwnInput(st, "en", "sow:brandname", "Kivu"); supportOwnAct(st, "sow:addbrand:yes"); assert.equal(st.brandMsg, "same");
  supportOwnInput(st, "en", "sow:brandname", "Bakery"); supportOwnAct(st, "sow:addbrand:yes"); assert.equal(st.now.name, "Bakery"); supportOwnInput(st, "en", "sow:brand", "main"); assert.equal(st.now.name, "Kivu Two"); assert.equal(st.saved.name, "Kivu"); supportOwnInput(st, "en", "sow:brand", "b2"); supportOwnAct(st, "sow:dropbrand"); assert.equal(st.looks.now.size, 2); supportOwnAct(st, "sow:dropbrand:yes"); assert.equal(st.looks.now.size, 1); assert.equal(st.now.name, "Kivu Two");
  const free = newSowState("free", look); assert.match(supportOwnHtml(V, free), /data-act="sow:addbrand" disabled/); free.brandName = "Two"; supportOwnAct(free, "sow:addbrand:yes"); assert.equal(free.looks.now.size, 1);
});
test("a welcome for each page on screen: added, filled in, refused with its reason, tried in two versions and kept", () => {
  const st = newSowState("max", look), act = (a: string): void => { supportLookAct(V, st, a); }, put = (b: string, x: string): void => { supportLookInput(V, st, `olv:${b}`, x); }, html = (): string => supportOwnHtml(V, st); act("olv:part:greets"); act("olv:greet"); put("gpage0", "prices"); put("gwords0", "Ask about <prices>"); assert.equal(olCheck("max", st.more.more).map((b) => b.why).join(), "page");
  put("gpage0", "/prices"); put("gsecond0", "Need a price?"); put("gwho0", "back"); act("olv:gday:0-3"); put("gwho0", "all"); assert.deepEqual([st.more.more.greets[0]!.who, st.more.more.greets[0]!.days], ["", [3]]); assert.ok(html().includes("Ask about &lt;prices>") || html().includes("Ask about &lt;prices&gt;")); assert.ok(html().includes("olw_early"));
  st.looks.save({ look: st.now, more: st.more.more }); act("olv:gkeep:g1-b"); assert.equal(st.more.more.greets[0]!.words["en"], "Need a price?"); assert.deepEqual(st.looks.now.get(st.now.brand)!.more.greets, st.more.more.greets); act("olv:gremove:0"); assert.equal(st.more.more.greets.length, 0);
  const low = newSowState("plus", look); supportLookAct(V, low, "olv:part:greets"); supportLookAct(V, low, "olv:greet"); assert.equal(low.more.more.greets.length, 0); assert.match(supportOwnHtml(V, low), /data-act="olv:greet" disabled/);
});
test("a picture in the foot says what it shows, and own signs are drawn safely", () => {
  const st = newSowState("pro", look), pic = { src: "data:image/png;base64,AAAA", wait: false, problems: [], held: "", name: "b.png" }; supportLookInput(V, st, "olv:part", "footer"); supportOwnAct(st, "sow:foot:1"); st.logos.set("main:foot2", pic);
  let h = supportOwnHtml(V, st); assert.ok(h.includes("olv_e_shows")); assert.ok(h.includes("olv-shows")); supportOwnInput(st, "en", "sow:shows", "Fair trade"); assert.deepEqual(st.more.more.footer.shows, ["", "Fair trade"]);
  h = supportOwnHtml(V, st); assert.equal(h.includes("olv_e_shows"), false); assert.ok(h.includes('"Fair trade"')); st.tier = "plus"; assert.equal(supportOwnHtml(V, st).includes("olv-shows"), false);
  const m = newSowState("max", look); supportLookInput(V, m, "olv:part", "rating"); supportLookAct(V, m, "olv:style:own"); supportLookInput(V, m, "olv:marks", "<b>\nGood"); h = supportOwnHtml(V, m); assert.ok(h.includes('<b class="olv-mark" dir="auto">&lt;b></b>')); assert.equal(olCheck("max", m.more.more).length, 0);
});
test("the parts of the page in the business's own order from Pro, and the look of another brand with its own words kept", () => {
  const st = newSowState("pro", look); supportLookInput(V, st, "olv:part", "layout"); supportLookAct(V, st, "olv:move:tickets-0"); assert.deepEqual(st.more.more.order, ["tickets", "search", "ask"]); assert.ok(supportOwnHtml(V, st).includes("1. owp_cases"));
  supportLookAct(V, st, "olv:move:tickets--1"); assert.equal(st.more.more.order![0], "tickets"); assert.equal(olCheck("plus", st.more.more).map((b) => b.box).join(), "order"); supportLookAct(V, st, "olv:layout:1"); assert.deepEqual(st.more.more.order, []);
  const low = newSowState("plus", look); supportLookAct(V, low, "olv:move:tickets-0"); assert.deepEqual(low.more.more.order, []);
  supportOwnAct(st, "sow:save"); assert.ok(st.looks.addBrand("main", "Hill").ok); const b = st.looks.now.get("b2")!; b.look.colour = "#B45309"; b.look.welcome = { en: "Hill says hello" }; supportLookInput(V, st, "olv:part", "looks"); assert.ok(supportOwnHtml(V, st).includes("sow:likebrand:b2"));
  supportOwnAct(st, "sow:likebrand:b2"); assert.deepEqual([st.now.colour, st.now.name, st.now.welcome["en"]], ["#B45309", "Kivu", "Hello"]); supportOwnAct(st, "sow:undo"); assert.equal(st.now.colour, look.colour);
  supportOwnAct(st, "sow:wide:tablet"); assert.ok(supportOwnHtml(V, st).includes("olv-on-tablet"));
});
