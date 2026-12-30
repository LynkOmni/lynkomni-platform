import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sendListHtml, sendMissing, type SfField } from "../src/sendcheck.js";
const W = JSON.parse(readFileSync(new URL("../../../web/fields/strings.en.json", import.meta.url), "utf8")) as Record<string, string>;
const t = (k: string, v: Record<string, string | number> = {}): string => { assert.ok(k in W, k); return W[k]!.replace(/\{(\w+)\}/g, (_, x: string) => String(v[x])); };
const f = (id: string, kind: SfField["kind"], empty: boolean, applies = true, say?: string): SfField => ({ id, label: id.toUpperCase(), kind, empty, applies, ...(say ? { say } : {}) });
test("every missing condition is named at once, in the form's order, with what to do; what does not apply is not asked", () => {
  const form = [f("name", "type", true), f("country", "choose", true), f("rules", "tick", true), f("paper", "file", false), f("vat", "type", true, false), f("reason", "type", true, true, "Say why, so people understand")];
  const m = sendMissing(t, form); assert.deepEqual(m.map((x) => x.id), ["name", "country", "rules", "reason"]);
  assert.deepEqual(m.map((x) => x.text), [t("fd_must_type"), t("fd_must_choose"), t("fd_must_tick"), "Say why, so people understand"]);
  const h = sendListHtml(t, m); assert.match(h, /4 things to fix/); for (const x of m) assert.ok(h.includes(`data-ebx-focus="${x.id}"`) && h.includes(`${x.label}: `)); assert.match(h, /role="alert"/);
  assert.equal(sendListHtml(t, sendMissing(t, [f("paper", "file", false)])), "");
});
