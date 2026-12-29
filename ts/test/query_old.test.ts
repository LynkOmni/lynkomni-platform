import { test } from "node:test";
import assert from "node:assert/strict";
import { qyReadHistory, qyTrails } from "../src/queryhist.js";
import { qeStart } from "../src/queryembed.js";
import { qsWorld } from "../src/querysample.js";
import { QueryView } from "../src/queryview.js";
import { readFileSync } from "node:fs";
const read = (n: string): Record<string, string> => JSON.parse(readFileSync(new URL(`../../../web/${n}/strings.en.json`, import.meta.url), "utf8")) as Record<string, string>, W = { ...read("fields"), ...read("query") };
const make = (): { v: QueryView; w: ReturnType<typeof qsWorld> } => { const w = qsWorld(1_798_200_000); return { w, v: new QueryView({ t: (k, g) => Object.entries(g ?? {}).reduce((s, [a, b]) => s.split(`{${a}}`).join(String(b)), W[k] ?? `MISSING:${k}`), num: (n) => n.toLocaleString("en"), money: (n) => `$${n / 100}`, day: (d) => d, month: (m) => `M${m}`, land: (x) => x, tongue: (x) => x }, w) }; };

test("old visits: a page keeps its capitals, two lines of one day are added, a row about no page is said", () => {
  const r = qyReadHistory("# Property\nDate,Page path,Sessions,Views\n20250331,/Rye?x=1,40,70\n20250331,/Rye,2,3\n20250401,/Rye,30,50\n20250401,/,100,200\n20250401,(not set),5,5\n20250401,https://a.example/cakes,7,9\n", "visits")!;
  assert.deepEqual(r.rows.map((x) => [x.word, x.day, x.value]), [["/Rye", "2025-03-31", 42], ["/Rye", "2025-04-01", 30], ["/", "2025-04-01", 100], ["/cakes", "2025-04-01", 7]]); assert.equal(r.out.length, 1);
  // all pages together: 42 on the first day, 30 + 100 + 7 = 137 on the second
  assert.deepEqual(qyTrails([{ tool: "G", kind: "visits", rows: r.rows }], "", "visits").trails[0]!.points.map((p) => p.value), [42, 137]);
  assert.equal(qyTrails([{ tool: "G", kind: "visits", rows: r.rows }], "/Rye", "visits").trails[0]!.best, 42);
});

test("the website script counts an action by the name the business gave, never the visitor", () => {
  const sent: [string, Record<string, unknown>][] = [], on = new Map<string, ((e: unknown) => void)[]>(), add = (k: string, f: (e: unknown) => void): void => { on.set(k, [...(on.get(k) ?? []), f]); };
  const me = { dataset: { to: "https://q.example/k", count: "" } }, d = { currentScript: me, referrer: "", visibilityState: "visible", addEventListener: add };
  const w = { document: d, location: { pathname: "/rye", search: "", hostname: "a.example", href: "https://a.example/rye" }, innerWidth: 400, addEventListener: add, navigator: { language: "en", maxTouchPoints: 1, sendBeacon: (a: string, b: string) => { sent.push([a.split("/").pop()!, JSON.parse(b)]); return true; } } };
  qeStart(w as never); const el = (tag: string, name: string): unknown => ({ closest: (q: string) => (q === "[data-lynk]" ? { tagName: tag, dataset: { lynk: name } } : null) }), fire = (k: string, x: unknown): void => { for (const f of on.get(k) ?? []) f({ composedPath: () => [x], target: { getAttribute: () => "search", querySelector: () => null } }); };
  fire("click", el("BUTTON", "Tour  Booked")); fire("click", el("BUTTON", "Tour Booked")); fire("click", el("FORM", "Asked us")); fire("submit", el("FORM", "Asked us")); fire("click", el("A", "ama@b.example"));
  assert.deepEqual(sent.filter((x) => x[0] === "done").map((x) => x[1]), [{ page: "/rye", kind: "own", name: "tour booked" }, { page: "/rye", kind: "own", name: "asked us" }]);
});

test("on the screens: one source alone, questions by word, a line to copy, ideas as a tree, bars in a report", () => {
  const { v } = make(); v.page = "visitors"; v.f["vosrc"] = "assistant"; const some = v.draw(); assert.match(some, /One source or one device alone/);
  v.f["onname"] = "Tour Booked"; v.act("onact"); assert.match(v.draw(), /data-lynk=(&quot;|")tour booked(&quot;|")/); v.f["onname"] = "0788 000 000"; v.act("onact"); assert.doesNotMatch(v.draw(), /data-lynk=/);
  v.page = "answers"; assert.match(v.draw(), /Your questions by word/);
  v.page = "words"; v.f["idseed"] = "bread"; v.act("ideas"); assert.match(v.draw(), /class="qv-tree"/);
});
