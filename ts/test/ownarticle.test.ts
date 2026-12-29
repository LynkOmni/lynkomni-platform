import assert from "node:assert/strict";
import { test } from "node:test";
import { oatAdd, oatHtml } from "../src/ownarticle.js";
import { OwnHelpDesk } from "../src/ownhelp.js";
import { newOhvState, ownDeskAct, ownDeskHtml, ownDeskInput, ownDeskKey } from "../src/ownhelpview.js";
import type { OhvLook } from "../src/ownhelpview.js";
import { CHAT } from "../src/chat.generated.js";
import type { ChatRegister } from "../src/chat.js";

const t = (k: string, v: Record<string, string | number> = {}): string => [k, ...Object.values(v)].join(" "), esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;"), S = { t, esc };
test("an article's signs become headings, lists, links and pictures, and nothing typed becomes code", () => {
  const h = oatHtml(S, "## Send it back\n1. Pack it\n2. Call us\n\nSee [our page](https://example.com) or **write**.\n[[1]]\n[[9]]\n<script>x</script>\n[bad](javascript:alert(1))", [{ n: 1, src: "data:image/webp;base64,AA", shows: "The \"label\"" }]);
  assert.ok(h.includes("<h4 dir=\"auto\">Send it back</h4>")); assert.equal((h.match(/<li>/g) ?? []).length, 2); assert.ok(h.includes("<strong>write</strong>")); assert.ok(h.includes("data-outlink")); assert.equal((h.match(/<figure/g) ?? []).length, 1);
  assert.equal(h.includes("<script>"), false); assert.equal(/href="javascript/.test(h), false); assert.ok(h.includes("[bad](javascript"));
  assert.equal(oatAdd("One", "heading", "Two"), "One\n## Two"); assert.equal(oatAdd("", "picture", "", 3), "[[3]]");
});
const AT = Date.UTC(2027, 0, 4, 9) / 60_000;
const L = { t, esc, lang: "en", dir: "ltr", rtl: false, num: String, when: String, day: String, dayAt: String, reg: CHAT as unknown as ChatRegister, chat: { t, icon: () => "", chip: () => "", clock: String, reducedMotion: true } } as unknown as OhvLook;
test("labels, own fields and an article from a solved ticket on the business's desk", () => {
  const D = new OwnHelpDesk("pro", { id: "ama", name: "Ama", langs: ["en"] }, { team: "Help", hours: "Shop", offset: 0 }), st = newOhvState(D, "ama", AT), press = (a: string): boolean => ownDeskAct(L, st, a), type = (k: string, v: string): void => { ownDeskInput(L, st, `ohv:${k}`, v); };
  st.tab = "setup"; type("part", "labels"); press("ohv:add"); st.f["name"] = "Late"; press("ohv:save"); assert.equal(D.labels.length, 1);
  type("part", "fields"); press("ohv:add"); Object.assign(st.f, { name: "Order", fkind: "number", must: "1" }); press("ohv:save"); const f = D.fields[0]!; assert.deepEqual([f.kind, f.must], ["number", true]);
  D.setOnline("ama", true, AT); const id = D.open({ customer: "jean", name: "Jean", way: "chat", text: "My parcel is late", lang: "en", at: AT }).id!; D.assign(AT); press(`ohv:open:${id}`); press(`ohv:label:${D.labels[0]!.id}`); assert.deepEqual(D.find(id)!.labels, [D.labels[0]!.id]);
  D.say("ama", id, "Jean, it comes on Monday", AT + 1, D.find(id)!.messages.length); press("ohv:solve"); assert.notEqual(D.find(id)!.step, "solved"); assert.ok(ownDeskHtml(L, st, "work").includes("ohd_need")); type(`fill_${f.id}`, "abc"); assert.ok(ownDeskHtml(L, st, "work").includes("ohd_e_number"));
  type(`fill_${f.id}`, "12,5"); assert.equal(D.find(id)!.fields?.[f.id], "12.5"); press("ohv:solve"); assert.equal(D.find(id)!.step, "solved"); press(`ohv:open:${id}`); press("ohv:fromticket"); st.f["name"] = "A late parcel"; assert.equal(st.f["text"]!.includes("Jean"), false); assert.equal(D.articles.length, 0); press("ohv:save"); assert.equal(D.articles.length, 1); assert.equal(D.articles[0]!.live, false);
});
test("automatic work with conditions: only its tickets, a label, a note, once for each silence, and never a message after a rating", () => {
  const D = new OwnHelpDesk("pro", { id: "ama", name: "Ama", langs: ["en"] }, { team: "Help", hours: "Shop", offset: 0 }), l = D.setLabel("ama", "", "Chat", AT).id!, ask = (way: "chat" | "help_page", at: number): string => { const id = D.open({ customer: `c${at}`, name: "Jean", way, text: "My parcel is late", lang: "en", at }).id!; D.assign(at); return id; };
  D.setOnline("ama", true, AT); D.addRule("ama", { when: "opened", words: [], then: "label", value: l, only: { way: "chat", time: "open" } }, AT); D.addRule("ama", { when: "quiet", words: [], then: "note", value: "Call them", only: { hours: 24 } }, AT); D.addRule("ama", { when: "rated", words: [], then: "tell_lead", value: "", only: { stars: 2 } }, AT);
  assert.equal(D.addRule("ama", { when: "rated", words: [], then: "ready_answer", value: "a1" }, AT).ok, false); assert.equal(D.addRule("ama", { when: "quiet", words: [], then: "note", value: "x" }, AT).ok, false); assert.equal(D.removeLabel("ama", l, AT).why, "in_use");
  const a = ask("chat", AT), b = ask("help_page", AT + 1), night = ask("chat", AT + 14 * 60); assert.deepEqual([D.find(a)!.labels, D.find(b)!.labels, D.find(night)!.labels], [[l], undefined, undefined]);
  D.say("ama", a, "Which order?", AT + 2, D.find(a)!.messages.length); D.waitFor("ama", a, AT + 3); D.tick(AT + 600); const notes = (): number => D.find(a)!.messages.filter((m) => m.from === "note").length; assert.equal(notes(), 0); D.tick(AT + 3 + 1440); D.tick(AT + 1500); assert.equal(notes(), 1);
  D.write(D.find(a)!.customer, a, "2101", AT + 1600); D.say("ama", a, "Thank you", AT + 1601, D.find(a)!.messages.length); D.solve("ama", a, AT + 1602); const told = D.told.length; D.rate(D.find(a)!.customer, a, 5); assert.equal(D.told.length, told); D.rate(D.find(a)!.customer, a, 1); assert.equal(D.told.length, told + 1);
  assert.equal(D.tryRule(["parcel"], { way: "help_page" }).met, 1); const live = D.live("ama", AT + 1603)!; assert.equal(live.here.length, 1); const days = D.byDay("ama", 2, AT + 1603)!; assert.deepEqual([days.days.length, days.days[0]!.asked, days.days[1]!.solved, days.hours.reduce((x, n) => x + n, 0)], [2, 3, 1, 3]);
  const st = newOhvState(D, "ama", AT + 1603), h = ownDeskHtml(L, st, "report"); assert.ok(h.includes("ohe_longest")); assert.equal((h.match(/class="ov-chart"/g) ?? []).length, 4); D.addPerson("ama", { id: "ben", name: "Ben", role: "helper", teams: ["t1"], langs: ["en"] }, AT); assert.equal(D.live("ben", AT), null);
});
test("a break, a colleague told, words taken out, the order of the list and the reason after a low rating", () => {
  const D = new OwnHelpDesk("pro", { id: "ama", name: "Ama", langs: ["en"] }, { team: "Help", hours: "Shop", offset: 0 }), st = newOhvState(D, "ama", AT), press = (a: string): boolean => ownDeskAct(L, st, a), type = (k: string, v: string): void => { ownDeskInput(L, st, `ohv:${k}`, v); }, html = (): string => ownDeskHtml(L, st, "work");
  D.addPerson("ama", { id: "ben", name: "Ben", role: "helper", teams: ["t1"], langs: ["en"] }, AT); D.setOnline("ama", true, AT); D.setBreak("ama", "", "Lunch", AT); const b = D.breaks[0]!.id, id = D.open({ customer: "jean", name: "Jean", way: "chat", text: "My card is 4111 and late", lang: "en", at: AT }).id!; D.open({ customer: "kofi", name: "Kofi", way: "chat", text: "Hello", lang: "en", at: AT + 5 }); D.assign(AT + 6);
  assert.ok(html().includes("Lunch")); press(`ohv:break:${b}`); assert.deepEqual([D.person("ama")!.online, D.live("ama", AT + 6)!.away], [false, [{ id: "ama", break: b }]]); press("ohv:here:1"); assert.equal(D.person("ama")!.break, undefined);
  press(`ohv:open:${id}`); press("ohv:name:ben"); type("note", "Can you look?"); press("ohv:note"); assert.deepEqual(D.namedOn("ben"), [id]); const his = newOhvState(D, "ben", AT + 7); assert.ok(ownDeskHtml(L, his, "work").includes("ohf_named")); ownDeskAct(L, his, `ohv:open:${id}`); assert.deepEqual(D.namedOn("ben"), []);
  press("ohv:tool:hide"); type("why", "9999"); press("ohv:hide"); assert.ok(html().includes("owp_nomatch")); type("why", "4111"); press("ohv:hide"); assert.equal(D.find(id)!.text, "My card is ••• and late"); assert.equal(JSON.stringify(D.find(id)).includes("4111"), false);
  assert.deepEqual(D.matches("ama", { sort: "new" }, AT + 9).map((x) => D.find(x)!.name), ["Kofi", "Jean"]); assert.deepEqual(D.matches("ama", { sort: "name" }, AT + 9).map((x) => D.find(x)!.name), ["Jean", "Kofi"]);
  D.setWhy("ama", "", "Too slow", AT); const w = D.whys[0]!.id; D.say("ama", id, "Done", AT + 9, D.find(id)!.messages.length); D.solve("ama", id, AT + 10); D.rate("jean", id, 5, "", w); assert.equal(D.find(id)!.why, undefined); D.rate("jean", id, 1, "", w); assert.equal(D.find(id)!.why, w); const r = D.report("ama", AT - 60, AT + 60); assert.ok("whys" in r && r.whys[0]!.n === 1);
});
test("an answer with signs is shown with them, a picture opens large, and one key presses what is done often", () => {
  const D = new OwnHelpDesk("pro", { id: "ama", name: "Ama", langs: ["en"] }, { team: "Help", hours: "Shop", offset: 0 }), st = newOhvState(D, "ama", AT), press = (a: string): boolean => ownDeskAct(L, st, a), html = (): string => ownDeskHtml(L, st, "work"); D.setOnline("ama", true, AT);
  const id = D.open({ customer: "jean", name: "Jean", way: "chat", text: "Late", lang: "en", at: AT }).id!; D.assign(AT); press(`ohv:open:${id}`); st.draft = "**Do this**\n1. Pack it"; press("ohv:put:list"); assert.ok(st.draft.startsWith("**Do this**\n1. Pack it\n- ")); assert.ok(html().includes("<textarea id=\"chIn\""));
  D.say("ama", id, "**Do this**\n1. Pack it <b>", AT + 1, D.find(id)!.messages.length); assert.ok(html().includes("<strong>Do this</strong>")); assert.ok(html().includes("Pack it &lt;b>")); D.attach("jean", id, { id: "f1", name: "box.png", size: 10 }, AT + 2); D.checked(id, "f1", "safe", AT + 2); assert.ok(html().includes("ohv:see:f1")); st.see = { id: "f1", src: "data:image/png;base64,AA" }; assert.ok(html().includes("ohi-large")); press("ohv:unsee"); assert.equal(html().includes("ohi-large"), false);
  assert.equal(ownDeskKey(st, "S"), "ohv:solve"); press("ohv:keys"); assert.equal(ownDeskKey(st, "s"), "");
});
test("the search form opens on every plan and offers every part a row can show", () => {
  for (const tier of ["free", "plus", "pro", "max"] as const) { const D = new OwnHelpDesk(tier, { id: "ama", name: "Ama", langs: ["en"] }, { team: "Help", hours: "Shop", offset: 0 }), st = newOhvState(D, "ama", AT); D.open({ customer: "jean", name: "Jean", way: "chat", text: "Late", lang: "en", at: AT, country: "RW" }); ownDeskAct(L, st, "ohv:view:find"); const h = ownDeskHtml(L, st, "work"); assert.ok(h.includes("ohf_sort")); assert.equal(h.includes("ohf_asked"), tier === "pro" || tier === "max"); }
});
