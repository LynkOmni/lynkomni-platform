import assert from "node:assert/strict";
import { test } from "node:test";
import { oatAdd, oatHtml } from "../src/ownarticle.js";
import { OwnHelpDesk } from "../src/ownhelp.js";
import { newOhvState, ownDeskAct, ownDeskHtml, ownDeskInput } from "../src/ownhelpview.js";
import type { OhvLook } from "../src/ownhelpview.js";
import { CHAT } from "../src/chat.generated.js";
import type { ChatRegister } from "../src/chat.js";

const t = (k: string, v: Record<string, string | number> = {}): string => [k, ...Object.values(v)].join(" "), esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;"), S = { t, esc };
test("an article's signs become headings, lists, links and pictures, and nothing typed becomes code", () => {
  const h = oatHtml(S, "## Send it back\n1. Pack it\n2. Call us\n\nSee [our page](https://example.com) or **write**.\n[[1]]\n[[9]]\n<script>x</script>\n[bad](javascript:alert(1))", [{ n: 1, src: "data:image/webp;base64,AA", shows: "The \"label\"" }]);
  assert.ok(h.includes("<h4 dir=\"auto\">Send it back</h4>")); assert.equal((h.match(/<li /g) ?? []).length, 2); assert.ok(h.includes("<strong>write</strong>")); assert.ok(h.includes("data-outlink")); assert.equal((h.match(/<figure/g) ?? []).length, 1);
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
