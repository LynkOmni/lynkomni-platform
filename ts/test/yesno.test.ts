import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { YesAnswer, yesAnswerHtml, YesDesk, YN_MINUTES, YN_QUESTIONS, ynTidy } from "../src/yesno.js";

const W = Object.assign({}, ...["check", "office", "fields"].map((p) => JSON.parse(readFileSync(new URL(`../../../web/${p}/strings.en.json`, import.meta.url), "utf-8")))) as Record<string, string>;
const t = (k: string, v: Record<string, string | number> = {}): string => (W[k] ?? `MISSING:${k}`).replace(/\{(\w+)\}/g, (_m, x: string) => String(v[x] ?? ""));
const clean = (h: string): string => { assert.ok(!/MISSING:/.test(h), h.match(/MISSING:\w+/)?.[0]); return h; };

test("a code is read however it is typed, and one that cannot be a code is refused", () => {
  assert.equal(ynTidy(" ab23 cd45-ef67 "), "AB23-CD45-EF67"); assert.equal(ynTidy("ＡＢ２３ＣＤ４５ＥＦ６７"), "AB23-CD45-EF67"); for (const x of ["", "AB23-CD45", "AB23-CD45-EF60", "AB23-CD45-EF678"]) assert.equal(ynTidy(x), null);
});
test("the business sees a yes, a wait or that the time is over, and never a no", () => {
  let now = 1_800_000_000, on = true; const D = new YesDesk({ t, icon: () => "", now: () => now, lang: () => "en", online: () => on, country: () => "KE", redraw: () => undefined }, () => "AB23-CD45-EF67");
  assert.match(clean(D.html()), /No questions/); assert.equal(D.act("auditor", "ask"), null); assert.match(clean(D.html()), /Error/); on = false; assert.equal(D.act("staff", "ask"), null); on = true;
  D.input("q", "lives"); assert.equal(D.act("staff", "ask"), "AB23-CD45-EF67"); assert.match(clean(D.html()), /\(Kenya\)/); assert.match(D.html(), /Waiting for their yes/); now += YN_MINUTES * 60; D.yes("AB23-CD45-EF67"); assert.match(clean(D.html()), /says nothing about the person/); assert.ok(!D.html().includes("yn-code"));
  D.act("owner", "ask"); D.yes("AB23-CD45-EF67"); assert.match(clean(D.html()), /They said yes/);
});
test("the person sees who asks before saying anything, and may leave without a trace", () => {
  const said: string[] = [], Y = new YesAnswer((c) => (c === "AB23-CD45-EF67" ? { name: "Shop <b>", handle: "shop", question: "adult", country: "", can: true } : c === "ZZZZ-ZZZZ-ZZZZ" ? { name: "Shop", handle: "shop", question: "adult", country: "", can: false } : null), (c) => { said.push(c); return true; }), h = (): string => clean(yesAnswerHtml(Y, { t, icon: () => "", prefix: "mc:", lang: "en" }));
  Y.typed = "nope"; Y.act("ynlook", true); assert.match(h(), /wrong or its time is over/); Y.typed = "ab23cd45ef67"; Y.act("ynlook", false); assert.equal(Y.told, "mc_online"); Y.act("ynlook", true); assert.match(h(), /They see only your yes/); assert.ok(!h().includes("<b>")); Y.act("ynno", true); assert.deepEqual(said, []); assert.match(h(), /Nothing was sent/);
  Y.typed = "zzzzzzzzzzzz"; Y.act("ynlook", true); assert.match(h(), /They are not told/); assert.ok(!h().includes("mc:ynyes")); Y.act("ynyes", true); assert.deepEqual(said, []); Y.typed = "AB23-CD45-EF67"; Y.act("ynlook", true); Y.act("ynyes", true); assert.deepEqual(said, ["AB23-CD45-EF67"]); assert.match(h(), /told yes, and nothing else/);
  for (const q of YN_QUESTIONS) assert.ok(W[`yn_q_${q}`], q);
});
