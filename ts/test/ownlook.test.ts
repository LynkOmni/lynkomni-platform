/** Your look: what each plan holds, what is refused and why, and nothing of a business's words lost on the way down. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { SUPPORT_PLANS } from "../src/supportplans.generated.js";
import { newOlMore, olAnswers, olAsk, olCheck, olColours, olDown, olFooter, olLink, olMany, olReady, olWelcome, OwnLooks } from "../src/ownlook.js";
import type { OlMore } from "../src/ownlook.js";
import type { SpLook, SpTier } from "../src/supportplan.js";
import { contrastX100, parseColour } from "../src/branding.js";

const look = (brand = "sea"): SpLook => ({ brand, name: `Hotel ${brand}`, colour: "#0F766E", welcome: { en: "Hello", fr: "Bonjour" }, footer: [], address: "", powered: true, assistant: "" });
const T: readonly SpTier[] = ["free", "plus", "pro", "max"], with_ = (f: (m: OlMore) => void): OlMore => { const m = newOlMore(); f(m); return m; }, why = (tier: SpTier, m: OlMore): string => olCheck(tier, m).map((b) => `${b.box}:${b.why}`).join();
test("the numbers of the plan: ready looks, feet, shapes, letters and sounds", () => {
  assert.deepEqual(T.map((t) => olMany(t, "ready")), [3, 12, 30, 30]); assert.deepEqual(T.map((t) => olMany(t, "footer")), [3, 10, 25, 25]); assert.deepEqual(T.map((t) => olMany(t, "chat")), [3, 10, 10, 10]); assert.deepEqual(T.map((t) => olMany(t, "letters")), [1, 6, 6, 6]); assert.deepEqual(T.map((t) => olMany(t, "sounds")), [1, 5, 20, 20]);
  assert.equal(new Set(SUPPORT_PLANS.look.parts.footers.map((x) => x.join())).size, 25); assert.equal(new Set(SUPPORT_PLANS.look.parts.sounds.map((x) => JSON.stringify(x))).size, 20); assert.equal(new Set(SUPPORT_PLANS.look.parts.ready.map((r) => [r.colour, r.letters, r.footer, r.shape].join())).size, 30);
  for (const t of T) for (let i = 0; i < olMany(t, "ready"); i++) { const r = olReady(i, look(), newOlMore())!, f = r.more.footer; Object.assign(f, { contact: "a", legal: "b", links: ["https://a.example"], social: [] }); assert.equal(olCheck(t, r.more).filter((b) => b.why === "plan").length, 0, `${t} look ${i}`); }      // every ready look a plan offers is one it can really use
});
test("each choice opens with its plan and names the box when it does not", () => {
  const cases: [string, SpTier, (m: OlMore) => void][] = [["second", "pro", (m) => { m.second = "#1D4ED8"; }], ["waiting", "plus", (m) => { m.words.waiting = { en: "Nearly" }; }], ["back", "pro", (m) => { m.welcomes.back = { en: "Again!" }; }], ["words", "plus", (m) => { m.chat.words = { en: "Ask" }; }], ["size", "pro", (m) => { m.chat.size = "large"; }], ["style", "plus", (m) => { m.rating.style = "faces"; }], ["ask", "pro", (m) => { m.rating.ask = { en: "Well?" }; }], ["code", "pro", (m) => { m.code = "framed"; }]];
  for (const [box, from, f] of cases) for (const t of T) assert.equal(why(t, with_(f)), T.indexOf(t) < T.indexOf(from) ? `${box}:plan` : "", `${box} ${t}`);
  assert.equal(why("pro", with_((m) => { m.second = "blue"; })), "second:colour"); assert.equal(why("free", with_((m) => { m.footer.preset = 1; })), "contact:empty"); assert.equal(why("plus", with_((m) => { m.footer.preset = 6; m.footer.links = ["http://a.example"]; })), "links:link"); assert.equal(why("plus", with_((m) => { m.footer.preset = 6; m.footer.links = Array.from({ length: 11 }, (_, i) => `https://a.example/${i}`); })), "links:limit");
  assert.deepEqual(["https://a.example", "javascript:alert(1)", "https://me:pw@a.example", "https://localhost", "a.example"].map(olLink), [true, false, false, false, false]);
});
test("questions before the chat follow the answers, and a changed answer takes its follow-up away", () => {
  const m = with_((x) => { x.questions = [{ id: "a", ask: { en: "About?" }, kind: "choice", choices: ["Order", "Other"], must: true }, { id: "b", ask: { en: "Number?" }, kind: "number", choices: [], must: true, after: { id: "a", is: "Order" } }, { id: "c", ask: { en: "Name?" }, kind: "text", choices: [], must: false }]; });
  assert.equal(why("pro", m), ""); assert.equal(why("plus", m), "after1:plan"); assert.equal(why("free", m), "questions:limit,after1:plan"); assert.deepEqual(olAsk(m, {}).map((q) => q.id), ["a", "c"]); assert.deepEqual(olAsk(m, { a: "Order" }).map((q) => q.id), ["a", "b", "c"]);
  assert.deepEqual(olAnswers(m, { a: "Order", b: "12x" }), { bad: ["b"], kept: { a: "Order" } }); assert.deepEqual(olAnswers(m, { a: "Other", b: "12" }), { bad: [], kept: { a: "Other" } });
  m.questions[1]!.after = { id: "c", is: "x" }; assert.equal(why("pro", m), "after1:after"); m.questions[0]!.choices = ["One", " "]; assert.ok(why("pro", m).includes("choices0:choices"));
});
test("the first words follow the moment and the language, and the foot leaves out what is empty", () => {
  const m = with_((x) => { x.words.away = { en: "Closed now" }; x.welcomes.back = { en: "Good to see you again" }; }), L = look();
  assert.equal(olWelcome(L, m, "fr", { open: true, back: false }), "Bonjour"); assert.equal(olWelcome(L, m, "fr", { open: true, back: true }), "Good to see you again"); assert.equal(olWelcome(L, m, "en", { open: false, back: true }), "Closed now"); m.welcomes.closed = { fr: "Fermé" }; assert.equal(olWelcome(L, m, "en", { open: false, back: false }), "Fermé");
  m.footer = { preset: 24, contact: "+250 780 000 000", links: [], social: ["https://a.example"], legal: "" }; assert.deepEqual(olFooter("Hotel sea", m, "9 to 6").map((x) => x.part), ["name", "contact", "hours", "social"]);
});
test("every colour chosen can be read in light and dark", () => {
  for (const c of ["#FFF59D", "#000000", "#FFFFFF", "#7F7F7F", "#1D4ED8"]) for (const mode of ["light", "dark"] as const) { const x = olColours({ ...look(), colour: c }, with_((m) => { m.message = c; }), mode)!; for (const p of [x.main, x.message, x.button]) assert.ok(contrastX100(parseColour(p.fill)!, parseColour(p.on)!) >= 450, `${c} ${mode}`); }
});
test("undo, a planned day, a copy to another brand, and a lower plan that gives everything back", () => {
  const m = with_((x) => { x.second = "#1D4ED8"; x.letters = 4; x.sounds = 9; x.chat.shape = 7; x.chat.words = { en: "Ask us" }; x.rating.style = "thumbs"; }), B = new OwnLooks("max", [{ look: look("sea"), more: m }, { look: look("hill"), more: newOlMore() }]);
  assert.deepEqual(B.save({ look: { ...look("sea"), colour: "#B91C1C" }, more: m }), []); assert.equal(B.undo("sea"), true); assert.equal(B.now.get("sea")!.look.colour, "#0F766E"); assert.equal(B.undo("sea"), false);
  assert.equal(B.plan({ look: { ...look("sea"), colour: "#15803D" }, more: m }, 100, 200).why, "time"); assert.equal(B.plan({ look: { ...look("sea"), colour: "#15803D" }, more: m }, 500, 200).ok, true); assert.deepEqual(B.tick(499), []); assert.deepEqual(B.tick(500), ["sea"]); assert.equal(B.now.get("sea")!.look.colour, "#15803D");
  assert.equal(B.copy("sea", "hill"), true); const h = B.now.get("hill")!; assert.deepEqual([h.look.name, h.look.colour, h.more.letters, h.more.chat.words], ["Hotel hill", "#15803D", 4, {}]);
  const before = JSON.stringify(B.now.get("sea")); B.move("free", 1000); const f = B.now.get("sea")!; assert.deepEqual(olCheck("free", f.more), []); assert.deepEqual([f.more.second, f.more.letters, f.more.rating.style], ["", 0, "stars"]); B.move("max", 2000); assert.equal(JSON.stringify(B.now.get("sea")), before);
  B.move("free", 3000); B.move("max", 3000 + 12 * 30 * 1440 + 1); assert.notEqual(JSON.stringify(B.now.get("sea")), before); for (const t of T) assert.deepEqual(olCheck(t, olDown(t, m)), [], t);
});
