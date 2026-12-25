/** Your look: what each plan holds, what is refused and why, and nothing of a business's words lost on the way down. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { SUPPORT_PLANS } from "../src/supportplans.generated.js";
import { newOlMore, olAnswers, olAsk, olBetter, olGreet, olCheck, olColours, olDown, olFooter, olLink, olLogoColour, olMany, olMarkStars, olMarks, olNearest, olReady, olWelcome, OwnLooks } from "../src/ownlook.js";
import type { OlGreet, OlMore, OlNow } from "../src/ownlook.js";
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
const greet = (id: string, x: Partial<OlGreet>): OlGreet => ({ id, page: "", who: "", lang: "", open: "", days: [], words: { en: id }, second: {}, ...x });
test("a welcome for each page: the closest match, only when it fits, and never an open-hours one while closed", () => {
  const m = with_((x) => { x.welcomes.closed = { en: "Closed" }; x.greets = [greet("shop", { page: "/shop*" }), greet("shoes", { page: "/Shop/shoes" }), greet("back", { page: "/shop*", who: "back" }), greet("prices", { page: "/prices" }), greet("night", { page: "/prices", open: "closed" }), greet("sunday", { days: [7] }), greet("french", { page: "/prices", lang: "fr", words: { fr: "Nos prix" } })]; });
  const at = (page: string, now: Partial<OlNow> = {}, lang = "en"): string => olWelcome(look(), m, lang, { open: true, back: false, page, ...now });
  assert.deepEqual([at("/shop/shoes?x=1"), at("https://kivu.example/Shop/hats/"), at("/shop"), at("/shop/hats", { back: true }), at("/shop/shoes", { back: true }), at("/prices#top"), at("/prices", {}, "fr-CA"), at("/about"), at("/about", { day: 7 }), at("/about", { day: 1 })], ["shoes", "shop", "shop", "back", "shoes", "prices", "Nos prix", "Hello", "sunday", "Hello"]);
  assert.deepEqual([at("/prices", { open: false }), at("/shop", { open: false }), at("/prices", { open: false }, "fr")], ["night", "Closed", "night"]);
});
test("a welcome is checked: its page, its words, at least one condition, and its plan", () => {
  const w = (tier: SpTier, x: Partial<OlGreet>): string => why(tier, with_((m) => { m.greets = [greet("a", x)]; })); assert.deepEqual([w("pro", { page: "/a" }), w("plus", { page: "/a" }), w("pro", { who: "new" }), w("pro", { page: "/a", days: [1] }), w("max", { page: "/a", days: [1], second: { en: "b" } })], ["", "gwords0:plan", "", "gwords0:plan", ""]);
  for (const page of ["prices", "//evil.example", "https://a.example/x", "/a b", "/a*b", "/a?x"]) assert.equal(w("max", { page }), "gpage0:page", page); assert.equal(w("max", {}), "gpage0:when"); assert.equal(w("max", { page: "/a", words: { en: " " } }), "gwords0:empty");
  const m = with_((x) => { x.greets = [greet("a", { page: "/a", second: { en: "b" } }), greet("c", { days: [2] })]; }); assert.deepEqual(olDown("pro", m).greets.map((g) => [g.id, g.second]), [["a", {}]]); assert.deepEqual(olDown("plus", m).greets, []);
});
test("two versions: a visitor always meets the same one and counts once, and better is said only when it is", () => {
  const m = with_((x) => { x.greets = [greet("a", { page: "/a", words: { en: "One" }, second: { en: "Two" } })]; }), v = (visitor?: string): string => olGreet(m, "en", { open: true, back: false, page: "/a", ...(visitor ? { visitor } : {}) })!.version; const all = Array.from({ length: 1000 }, (_, i) => v(`p${i}`)); assert.deepEqual(all, Array.from({ length: 1000 }, (_, i) => v(`p${i}`))); const b = all.filter((x) => x === "b").length; assert.ok(b > 430 && b < 570, String(b)); assert.equal(v(), "a");
  const t = (a: number, x: number, c: number, y: number): string => olBetter({ a: { saw: a, asked: x }, b: { saw: c, asked: y } }); assert.deepEqual([t(200, 20, 99, 40), t(200, 20, 200, 40), t(200, 40, 200, 20), t(200, 20, 200, 35), t(200, 0, 200, 0), t(150, 150, 150, 150)], ["early", "b", "a", "same", "same", "same"]);     // 20 of 200 against 40 of 200 gives 7.84, above 6.63; against 35 it gives 4.74
  const L = new OwnLooks("max", [{ look: look(), more: m }]), g = { id: "a", version: "b" as const }; L.asked("sea", g, "ann"); L.saw("sea", g, "ann"); L.saw("sea", g, "ann"); L.asked("sea", g, "ann"); L.asked("sea", g, "ann"); assert.deepEqual(L.trial("sea", "a"), { a: { saw: 0, asked: 0 }, b: { saw: 1, asked: 1 } });
  assert.equal(L.keepVersion("sea", "a", "b"), true); assert.deepEqual(L.now.get("sea")!.more.greets[0], greet("a", { page: "/a", words: { en: "Two" } })); assert.deepEqual(L.trial("sea", "a").b, { saw: 0, asked: 0 }); assert.equal(L.keepVersion("sea", "a", "a"), false); assert.equal(L.undo("sea"), true);
});
test("the main colour comes from the logo: never white, grey or what cannot be seen", () => {
  const px = (...rows: [number, number, number, number, number][]): number[] => rows.flatMap(([n, ...c]) => Array.from({ length: n }, () => c).flat());
  assert.equal(olLogoColour(px([90, 255, 255, 255, 255], [40, 120, 120, 122, 255], [50, 255, 0, 0, 10], [20, 0, 128, 0, 255], [5, 200, 20, 20, 255])), "#008000"); assert.equal(olLogoColour(px([9, 0, 0, 0, 255])), null);
  assert.ok((SUPPORT_PLANS.look.ready_colours as readonly string[]).includes(olNearest("#008000"))); assert.equal(olNearest("#0F766E"), "#0F766E");
});
test("own signs for the rating: two to five, worst first, from Max; pictures in the foot from Pro", () => {
  assert.deepEqual(olMarks(" Bad \n\nGood\nGood\n"), ["Bad", "Good"]); assert.deepEqual([2, 3, 4, 5].map(olMarkStars), [[1, 5], [1, 3, 5], [1, 2, 4, 5], [1, 2, 3, 4, 5]]);
  const own = (en: string): OlMore => with_((m) => { m.rating = { style: "own", ask: {}, marks: { en } }; });
  assert.deepEqual(T.map((t) => why(t, own("Bad\nGood"))), ["style:plan", "style:plan", "style:plan", ""]); for (const x of ["", "Good", "a\nb\nc\nd\ne\nf"]) assert.equal(why("max", own(x)), "marks:marks", x);
  const d = olDown("pro", own("Bad\nGood")).rating; assert.equal(d.style, "stars"); assert.deepEqual(d.marks, {});
  const pics = with_((m) => { m.footer.shows = ["", "A badge"]; }); assert.deepEqual(T.map((t) => why(t, pics)), ["shows0:plan", "shows0:plan", "", ""]); assert.deepEqual(olDown("plus", pics).footer.shows, []);
});
