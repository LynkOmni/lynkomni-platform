/** A text others read and comment on, the own text of a page, what a word is worth, and the note of a planned page. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { QUERY_REG } from "../src/query.generated.js";
import { LiveQuery } from "../src/querylive.js";
import { qsWorld } from "../src/querysample.js";
import { qyRemarkWhy } from "../src/queryshare.js";
import { qyOrder, qyWordWorth } from "../src/querysift.js";
import { QueryView } from "../src/queryview.js";

const W = Object.assign({}, ...["query", "fields"].map((p) => JSON.parse(readFileSync(new URL(`../../../web/${p}/strings.en.json`, import.meta.url), "utf8")))) as Record<string, string>;
const make = (more = {}): { v: QueryView; w: ReturnType<typeof qsWorld> } => { const w = qsWorld(1_798_200_000); return { w, v: new QueryView({ t: (k: string, g?: Record<string, string | number>) => Object.entries(g ?? {}).reduce((s, [a, b]) => s.split(`{${a}}`).join(String(b)), W[k] ?? k), num: (n: number) => String(n), day: (d: string) => d, money: (n: number) => String(n), ...more } as unknown as ConstructorParameters<typeof QueryView>[0], w) }; };

test("a comment is refused on the device already when it is empty, too long, private or one too many", () => {
  assert.deepEqual(["", " ", "x".repeat(1001), "a@b.example", "+250 788 000 000", "٠٧٨٨٠٠٠٠٠٠", "In 2026 we sold 12 000"].map((x) => qyRemarkWhy(x, 0)), ["fields", "fields", "too_long", "private", "private", "private", null]); assert.equal(qyRemarkWhy("ok", QUERY_REG.passing.remarks_most), "full");
});
test("whoever opens the link reads, comments on one part, and finds no way into the business", () => {
  const { v, w } = make(); v.page = "reading"; let h = v.draw(); assert.ok(h.includes("Please name the mill") && !h.includes("data-qy=\"go:")); v.act("remarkon:1"); v.f["rmtext"] = "write a@b.example"; v.act("remark"); assert.equal(v.note?.text, W["qy_why_private"]); assert.equal(w.reading!.remarks.length, 3);
  v.f["rmtext"] = " Nice  title "; v.act("remark"); assert.deepEqual(w.reading!.remarks.at(-1), [1, "Nice title", w.today, 4, ""]); h = v.draw(); assert.ok(h.includes("Nice title") && !h.includes("qin-rmtext"));
  w.reading = null; assert.ok(v.draw().includes(W["qy_gs_end"]!)); const sent: unknown[] = [], o = make({ remark: (p: number, x: string) => { sent.push([p, x]); return "wait"; } }); o.v.page = "reading"; o.v.act("remarkon:0"); o.v.f["rmtext"] = "ok"; o.v.act("remark"); assert.deepEqual(sent, [[0, "ok"]]); assert.equal(o.v.note?.text, W["qy_why_wait"]);
});
test("a link is made by who may, only online, shows once, and is ended", () => {
  const { v, w } = make(), q = w.live; v.act("go:words"); v.act("pagetext"); assert.ok(v.f["mytext"]); v.f["txname"] = ""; v.act("passnew"); assert.equal(v.note?.ok, false); v.f["txname"] = "Rye"; v.act("passnew"); assert.ok(v.draw().includes(`https://shop.amas-bread.example/${QUERY_REG.passing.address.replace(/^[^/]+\//, "")}sample-code`)); assert.equal(w.passed!.length, 2);
  v.act("go:home"); v.act("go:words"); assert.ok(!v.draw().includes("sample-code")); const id = w.passed![1]!.id; v.act(`passend:${id}`); assert.equal(w.passed!.length, 1); assert.equal(q.changes.at(-1)!.kind, "pass_out");
  q.online = false; assert.deepEqual(q.passOn("Ama", w.site, { title: "a", text: "b", lang: "en" }), { ok: false, why: "offline" }); q.online = true; assert.equal(new LiveQuery("Ama", "max", () => 1, { pass: () => null }).passOn("Ama", "a.example", { title: "a", text: "b", lang: "en" }).ok, false);
});
test("what a word is worth: many searches and easy to reach, never a guess", () => {
  const r = (word: string, n: number | null, s: number | null): Parameters<typeof qyOrder>[0][number] => ({ word, low: n, high: n, hard: s === null ? null : { score: s, level: "easy" }, want: null, price: 0, tags: [] });
  assert.deepEqual([r("a", 999, 40), r("b", 99_999, 0), r("c", null, 10), r("d", 10, null), r("e", 0, 99)].map(qyWordWorth), [36, 100, null, null, 1]); assert.deepEqual(qyOrder([r("a", 999, 40), r("c", null, 1), r("b", 9_999, 20)], "worth").map((x) => x.word), ["b", "a", "c"]);
});
test("a planned page keeps a note for whoever writes it, and a planned word can be changed", () => {
  const { v, w } = make(), q = w.live; v.act("go:words"); v.f["wpword"] = "birthday cake kigali"; v.f["wpnote"] = " By  Friday "; v.act("planit"); const x = q.writing(w.site).find((y) => y.word === "birthday cake kigali")!; assert.equal(x.note, "By Friday"); assert.ok(v.draw().includes("By Friday"));
  assert.equal(q.toWrite("Ama", w.site, x.word, x.month, "", "x".repeat(301)).ok, false); q.toWrite("Ama", w.site, x.word, x.month, "/cake"); assert.equal(q.writing(w.site).find((y) => y.word === x.word)!.note, "By Friday", "kept when the page is finished");
});
