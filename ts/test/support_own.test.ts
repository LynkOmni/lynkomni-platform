/** A business's own help desk on screen and the plan of a ticket (SUPPORT part 2). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveSupport } from "../src/supportlive.js";
import { newSowState, supportOwnAct, supportOwnHtml, supportOwnInput } from "../src/supportownview.js";
import { visitorAct } from "../src/supportvisit.js";
import type { SpLook } from "../src/supportplan.js";
const look: SpLook = { brand: "main", name: "Kivu Fresh Market", colour: "#0F766E", welcome: { en: "Hello" }, footer: [], address: "", powered: true, assistant: "" };
const V = { t: (k: string, v: Record<string, string | number> = {}): string => [k, ...Object.values(v)].join(" "), esc: (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;"), lang: "en", num: String };
test("Your look: nothing is saved until it is right, every save can be undone, and nobody is LynkSupport", () => {
  const st = newSowState("free", look); supportOwnInput(st, "en", "sow:name", "LynkSupport"); supportOwnAct(st, "sow:save"); assert.equal(st.saved.name, "Kivu Fresh Market"); assert.ok(supportOwnHtml(V, st).includes("sow_e_taken"));
  supportOwnInput(st, "en", "sow:name", "Kivu <b>"); supportOwnAct(st, "sow:save"); assert.equal(st.saved.name, "Kivu <b>"); assert.equal(supportOwnHtml(V, st).includes("Kivu <b>"), false);
  supportOwnAct(st, "sow:undo"); assert.equal(st.saved.name, "Kivu Fresh Market"); assert.equal(st.now.name, "Kivu Fresh Market");
  supportOwnInput(st, "en", "sow:powered", "", false); supportOwnAct(st, "sow:save"); assert.equal(st.saved.powered, true);                     // Free always shows Powered by LynkOmni
  st.tier = "plus"; supportOwnAct(st, "sow:save"); assert.equal(st.saved.powered, false); assert.ok(supportOwnHtml(V, st).includes("sow_np"));      // and no plan hides that it is not a person
});
test("the plan never cuts a customer off, and a visitor learns nothing about accounts", () => {
  const st = newSowState("plus", look); st.tab = "plan"; st.used = { helpers: 5, tickets_a_month: 2140 }; const h = supportOwnHtml(V, st); assert.ok(h.includes("sow_over_how")); st.other = "max"; assert.ok(supportOwnHtml(V, st).includes("sow_move_ok"));
  st.tab = "page"; st.ask.text = "Does ama@shop.example have an account?"; visitorAct(st.ask, "sv:send"); assert.equal(st.ask.answer, ""); st.ask.email = { text: "me@mail.example", valid: true }; visitorAct(st.ask, "sv:send"); assert.equal(st.ask.answer, "sign_in");
  st.ask.text = "How do I print?"; visitorAct(st.ask, "sv:send"); assert.equal(st.ask.answer, "general");
});
test("the plan of a ticket: six steps at most, done once, and never a word that money is on its way", () => {
  const S = new LiveSupport([{ id: "ana", desk: "payments", langs: ["en"], lead: false, online: true, last: 0 }]), at = Date.UTC(2027, 0, 4, 9) / 60_000, id = S.open({ account: "ama", topic: "payments", side: "internal", asks: "business", service: "lynkpos", level: "help", lang: "en", country: "GH", text: "x", at }).id!;
  S.person(id, at); assert.equal(S.planStep("ana", id, "a", at).why, "not_yours"); S.assign(at); S.askRefund("ana", id, at); assert.equal(S.planStep("ana", id, "Your money is on its way", at).why, "money_not_confirmed");
  for (let i = 0; i < 6; i++) assert.equal(S.planStep("ana", id, `step ${i}`, at).ok, true); assert.equal(S.planStep("ana", id, "seven", at).why, "full"); assert.equal(S.planDone("ana", id, 0, at + 1).ok, true); assert.equal(S.planDone("ana", id, 0, at + 2).why, "step");
});
test("an own web address: a wrong one is said at its box, the plan's number holds, and only the cloud's answer puts it on", async () => {
  const { newSowState, supportOwnAct, supportOwnHtml, supportOwnInput, supportSite } = await import("../src/supportownview.js"), T = (k: string, v: Record<string, string | number> = {}): string => [k, ...Object.values(v)].join(" "), V = { t: T, esc: (s: string) => s, lang: "en", num: String };
  const st = newSowState("plus", look), page = (): string => supportOwnHtml(V, st); assert.match(page(), /id="sowAddress"[^>]* disabled/); assert.equal(page().includes("sow:site:ask"), false); st.tier = "pro"; const type = (x: string): void => { supportOwnInput(st, "en", "sow:site", x); supportOwnAct(st, "sow:site:ask"); };
  type("lynkomni.com"); assert.equal(st.siteAsk, null); assert.ok(page().includes("ows_e_host")); type(" Help.Kivu.example"); assert.deepEqual(st.siteAsk, { what: "ask", brand: "main", host: "help.kivu.example" }); supportSite(st, "main", "taken"); assert.ok(page().includes("ohv_same"));
  supportSite(st, "main", { host: "help.kivu.example", name: "_lynkomni-help.help.kivu.example", value: "abc", on: false, asked: false }); assert.ok(page().includes("abc")); assert.equal(page().includes("ows_on"), false); supportOwnAct(st, "sow:site:check"); assert.equal((st.siteAsk as unknown as { what: string }).what, "check"); assert.equal(st.sites.get("main")!.on, false);
  supportSite(st, "main", { ...st.sites.get("main")!, on: true, asked: true }); assert.ok(page().includes("ows_on")); st.looks.tier = "pro"; const b = st.looks.addBrand("main", "Hill"); assert.equal(b.ok, true); supportOwnInput(st, "en", "sow:brand", b.id!); type("hill.example"); assert.equal(st.siteWhy, "limit"); assert.equal(st.siteAsk, null);
});
