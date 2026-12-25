/** LynkQuery's automations: each speaks when it should, stays quiet when there is nothing to say, and only ever drafts. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { QY_AUTO } from "../src/queryauto.js";
import { LiveQuery } from "../src/querylive.js";
import { qyAllowed, qyRobots } from "../src/queryweb.js";

const root = new URL("../../../", import.meta.url), json = (p: string): any => JSON.parse(readFileSync(new URL(p, root), "utf8")), DAY = 86_400, T0 = Date.UTC(2026, 11, 1) / 1000;

test("the robots file is read the same here and in the cloud", () => {
  for (const c of json("contract/vectors/query.v1.json").robots) { const r = qyRobots(c.text); assert.equal(r.delay_s, c.delay); for (const p of c.open) assert.ok(qyAllowed(r, `https://a.example${p}`), `${c.text} ${p}`); for (const p of c.closed) assert.ok(!qyAllowed(r, `https://a.example${p}`), `${c.text} ${p}`); }
});
test("every registered automation has its code, and nothing else does", () => {
  const reg = json("catalog/query.v1.json").automations as { id: string; implemented_by: string }[], here = reg.filter((a) => a.implemented_by.startsWith("ts/src/queryauto.ts ")).map((a) => a.implemented_by.split(" ")[1]), cloud = readFileSync(new URL("services/query.py", root), "utf8");
  assert.deepEqual(Object.keys(QY_AUTO).sort(), here.sort()); for (const a of reg) if (a.implemented_by.startsWith("services/query.py ")) assert.ok(cloud.includes(`def ${a.implemented_by.split(" ")[1]}(s, subject`), a.id);
});
test("each speaks when it should and is quiet otherwise", () => {
  const side = (clicks: number) => ({ shows: 100, clicks, position_x10: 10, counted: null }), row = (a: number, b: number, status = 200) => ({ page: "/a", before: side(a), after: side(b), status, hidden: false });
  assert.equal(QY_AUTO.fall([row(100, 95)]), null); assert.equal(QY_AUTO.fall([row(100, 10, 404)])!.causes[0]!.cause, "page_broken");
  assert.equal(QY_AUTO.three_things([]), null); assert.equal(QY_AUTO.links_attack([]), null); assert.equal(QY_AUTO.links_attack(Array.from({ length: 600 }, (_, i) => ({ from: `https://b.example/${i}`, day: "2026-12-01", signs: ["same_words", "no_topic"] as const })).map((x) => ({ ...x, signs: [...x.signs] })))!.state, "draft");
  assert.equal(QY_AUTO.lost_links([{ address: "https://a.example/x", linking: 0, visits: 9 }], []), null); assert.deepEqual(QY_AUTO.lost_links([{ address: "https://a.example/old/rye", linking: 2, visits: 0 }], [{ address: "https://a.example/rye", title: "Rye" }])!.redirects.map((r) => r.to), ["https://a.example/rye"]);
  const bad = QY_AUTO.before_publish({ address: "https://a.example/", status: 200, hops: 0, html: "<p>x", headers: {}, ms: 1 })!; assert.ok(bad.length > 0 && bad.every((f) => f.level !== "low"));
  const q = new LiveQuery("own", "max", () => T0, { page: () => true }); q.addSite("own", "https://a.example"); const d = q.draftFix("LynkAssist", { site: "a.example", page: "https://a.example/a", check: "title", before: "a", after: "b" }); assert.ok(d.ok); q.approve("own", d.id); q.goLive("own", d.id); const f = q.fixes.get(d.id)!, p = (up: number) => Array.from({ length: 12 }, (_, i) => ({ before: 100, after: 100 + up + (i % 2) }));
  assert.equal(QY_AUTO.fix_proof(f, T0 + 27 * DAY, p(20), p(0)), null); assert.equal(QY_AUTO.fix_proof(f, T0 + 28 * DAY, p(20), p(0))!.answer, "worked");
  const w = { question: "q", assistant: "a", fact: "price", said: "1", right: "2", found_on: [], draft: "", state: "sent" as const, check_again: "2026-12-14" }, a = { question: "q", assistant: "a", time: 1, named: true, cited: [], says: { price: "2" }, paid_by: "customer" as const }; assert.equal(QY_AUTO.wrong_answer(w, "2026-12-13", a), null); assert.equal(QY_AUTO.wrong_answer(w, "2026-12-14", a)!.state, "right_now"); assert.equal(QY_AUTO.wrong_answer({ ...w, state: "draft" }, "2026-12-20", a), null);
  const months = Array.from({ length: 24 }, (_, i) => ({ month: `${2024 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`, n: i % 12 === 11 ? 500 : 100 })); assert.deepEqual(QY_AUTO.season([{ word: "gift", months }], 10), [{ word: "gift", peak: 12 }]); assert.equal(QY_AUTO.season([{ word: "gift", months }], 9), null);
  assert.deepEqual(QY_AUTO.free_and_paid([{ word: "a", spend: 500 }, { word: "b", spend: 900 }], [{ word: "a", position_x10: 11 }, { word: "b", position_x10: 40 }]), { state: "draft", words: [{ word: "a", spend: 500 }], spend: 500 }); assert.equal(QY_AUTO.free_and_paid([], []), null);
  q.addClient("own", "C", "l"); assert.equal(QY_AUTO.client_reports(q, "2026-12-02", () => ({})), null); assert.equal(QY_AUTO.client_reports(q, "2027-01-01", () => ({}))!.length, 1); assert.equal(QY_AUTO.client_reports(q, "2027-01-01", () => ({})), null);
  assert.deepEqual(QY_AUTO.source_stopped(q, { wikipedia: "2026-12-01", chrome_bands: "2026-12-19" }, "2026-12-20"), ["wikipedia"]); assert.equal(QY_AUTO.source_stopped(q, { wikipedia: "2026-12-01" }, "2026-12-21"), null);
});
