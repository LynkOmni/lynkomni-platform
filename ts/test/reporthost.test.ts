/** The one report form where someone else's things are shown: an ad, a chat, a review (ts/src/reportform.ts ReportHost, adreport.ts). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ReportHost } from "../src/reportform.js";
import { AdReport, adReason } from "../src/adreport.js";
import { SAFETY_RULES } from "../src/safety.generated.js";
import type { SaReason } from "../src/safetylive.js";

const read = (p: string): Record<string, string> => JSON.parse(readFileSync(new URL(`../../../${p}/strings.en.json`, import.meta.url).pathname, "utf8")) as Record<string, string>, EN = Object.assign({}, read("web/fields"), read("web/alerts"), read("web/reportform"));
const t = (k: string, v: Record<string, string | number> = {}): string => { assert.ok(EN[k], k); return EN[k]!.replace(/\{(\w+)\}/g, (_: string, x: string) => String(v[x])); };
const look = () => ({ t, esc: (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;"), lang: "en", when: (m: number) => `m${m}` });
test("a report is told once, when it really goes, with the thing attached and never the words", () => {
  let online = true, n = 0; const sent: unknown[] = [], H = new ReportHost({ look, account: () => "me", online: () => online, mint: () => `LORPT-${++n}`, redraw: () => undefined, sent: (r) => sent.push(r) }), chat = { kind: "message" as const, ref: "coop", label: "Corner Coop", owner: "", lang: "en" };
  assert.equal(H.html(), ""); H.start(chat); assert.ok(H.html().includes("Corner Coop")); H.act("sfr:send"); assert.ok(H.html().includes(EN["sfr_reason_missing"]!)); assert.deepEqual(sent, []);
  H.st.form.reason = "scam"; H.st.form.text = "secret words"; online = false; H.act("sfr:send"); assert.ok(H.html().includes(EN["sfr_queued"]!)); assert.deepEqual(sent, []);
  online = true; assert.ok(H.html().includes("LORPT-1")); assert.equal(sent.length, 1); H.html(); assert.equal(sent.length, 1); assert.ok(!JSON.stringify(sent).includes("secret"));
  H.act("sfr:again"); assert.equal(H.st.form.attached!.ref, "coop"); assert.ok(H.isOpen("coop")); H.start(chat); assert.equal(H.html(), ""); assert.equal(H.act("pc:report"), false);
});
test("an ad's report carries a reason its desk knows, and danger to a person goes to LynkSafety as well", () => {
  const AD = JSON.parse(readFileSync(new URL("../../../catalog/ads.v1.json", import.meta.url).pathname, "utf8")).review.reasons as string[];
  for (const r of Object.keys(SAFETY_RULES.reasons) as SaReason[]) assert.ok(AD.includes(adReason(r)), r);
  assert.deepEqual([adReason("scam"), adReason("danger"), adReason("counterfeit"), adReason("spam")], ["scam", "harm", "untrue", "unsuitable"]);
  const log: [string, unknown][] = []; let n = 0; const go = (reason: SaReason): void => { const A = new AdReport({ look, online: () => true, redraw: () => undefined, mint: () => `LORPT-${++n}`, lang: () => "en", log: (k, v) => log.push([k, v]) }); assert.ok(A.act("ad:report:ad7", "Fresh bread")); assert.ok(A.html().includes("Fresh bread")); (A as unknown as { host: ReportHost }).host.st.form.reason = reason; assert.ok(A.act("sfr:send", "")); assert.equal(A.act("new", ""), false); };
  go("untrue"); assert.deepEqual(log, [["ad.reported", { campaign_id: "ad7", reason: "untrue" }]]); log.length = 0; go("child"); assert.deepEqual(log.map((x) => x[0]), ["ad.reported", "SafetyReportFiled"]);
});
