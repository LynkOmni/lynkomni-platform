/** Find a chat on the inbox page (ts/src/ccview.ts): the result opens the chat at the message. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CcView } from "../src/ccview.js";

const EN: Record<string, string> = JSON.parse(readFileSync(new URL("../../../web/office/strings.en.json", import.meta.url), "utf8"));
test("a search shows each chat once with its words marked, and opens it at the message", () => {
  const v = new CcView({ t: (k, o) => { const s = EN[k]; if (s === undefined) return k; return s.replace(/\{(\w+)\}/g, (_m, n: string) => String(o?.[n] ?? "")); }, icon: () => "", today: "2027-01-12", lang: () => "en" });
  v.act("of:cc:sample"); const h0 = v.draw("cht_inbox"); assert.ok(h0.includes("ccFind") && !h0.includes("cc-found"));
  const m = v.X.messages.find((x) => x.fromCustomer && !x.text.includes("<"))!, word = m.text.split(" ").sort((a, b) => b.length - a.length)[0]!;
  v.input("of:cc:f:find", word); v.act("of:cc:find"); const h = v.draw("cht_inbox"); assert.ok(h.includes("cc-found") && h.includes("<mark>"), h.slice(0, 200));
  const act = /data-act="(of:cc:hit:[^"]+)"/.exec(h)![1]!; v.act(act); assert.equal(v.draw("cht_inbox").split("data-ch-here").length, 2); assert.ok(!v.draw("cht_inbox").includes("data-ch-here"), "only once, then the newest message again");
  v.input("of:cc:f:find", "<b>zz"); assert.ok(v.draw("cht_inbox").includes(EN["of_no_match"]!)); v.act("of:cc:findoff"); assert.ok(!v.draw("cht_inbox").includes(EN["of_no_match"]!));
});
