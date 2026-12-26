/** The monthly report, from the figures the cloud kept at the month's end to the file a client gets, in three languages. Figures by hand. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { SEND_FILES } from "../src/sendout.js";
import { outputFile, toPrintHtml } from "../src/outputs.js";
import { QueryView } from "../src/queryview.js";
import { qsWorld } from "../src/querysample.js";

const read = (p: string) => JSON.parse(readFileSync(new URL(`../../../web/${p}`, import.meta.url), "utf8"));
const open = (lang: string, at = Date.UTC(2027, 0, 5)) => {
  const en = Object.assign({}, ...["query", "querychecks", "emulators/query-app"].map((n) => read(`${n}/strings.en.json`))) as Record<string, string>, W = lang === "en" ? en : { ...en, ...Object.assign({}, ...["query", "querychecks"].map((n) => read(`${n}/i18n/${lang}.json`).texts)) } as Record<string, string>;
  const w = qsWorld(at / 1000), site = w.site, more = "hill.example"; w.live.addSite("Ama", more, null);
  w.drafts = [{ id: 7, kind: "client_report", site, name: "Hill Tea", month: "2026-12", rows: [], all: 0, figs: {
    [site]: { visits: 1600, sources: [["search", 1100], ["social", 500]], pages: [["/rye", 1100], ["/", 500]], places: [["rye bread", 31], ["bun", null]], health: 74 }, [more]: { visits: null, sources: [], pages: [], places: [["tea", 125]], health: null } } }];
  const num = (n: number) => new Intl.NumberFormat(lang).format(n), v = new QueryView({ t: (k, x = {}) => { assert.ok(k in W, k); return W[k]!.replace(/\{(\w+)\}/g, (_, n: string) => String(x[n])); }, num, money: (n) => `$${n}`, day: (d) => new Intl.DateTimeFormat(lang, { dateStyle: "long", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`)) }, w); v.who = "Ama";
  return { v, w, W, num };
};
/** The person chooses the parts, as on the screen. */
const show = (v: QueryView, ...parts: string[]): void => { (v as unknown as { parts: string[] }).parts = parts; };
const bare = (s: string) => s.replace(/[\u2066\u2069]/g, "");

test("a report opened in January tells of December only, and says so", () => {
  const { v, W } = open("en"); v.act("dropen:7"); show(v, "health", "visits", "places", "pages"); const d = v.doc("en", "ltr")!;
  assert.deepEqual([d.title, d.about, d.file], ["Hill Tea: Report", ["amas-bread.example", "December 1, 2026 – December 31, 2026"], "lynkquery-amas-bread.example-report-2026-12"]);
  assert.deepEqual(d.sections.map((s) => [s.heading, s.lines]), [
    [W["qy_health"], ["74/100"]], [W["qy_goal_visits"], ["1,600", ...d.sections[1]!.lines!.slice(1)]],
    [W["qy_places"], ["rye bread: 3.1", `bun: ${W["qy_no_data"]}`]], [W["qy_tp"], ["/rye: 1,100", "/: 500"]], ["hill.example", [`${W["qy_goal_visits"]}: ${W["qy_no_data"]}`, "tea: 12.5"]]]);
  assert.match(d.sections[1]!.lines![1]!, /^.+: 6[89](\.\d+)? ?% · 1,100$/); assert.match(d.sections[1]!.lines![2]!, /^.+: 31(\.\d+)? ?% · 500$/);
  assert.ok(v.draw().includes("December 1, 2026 – December 31, 2026")); v.act("go:home"); v.act("go:report"); assert.deepEqual(v.doc("en", "ltr")!.about, ["amas-bread.example", "December 9, 2026 – January 5, 2027"], "a report of now is of the last 28 days");
});
test("in a report of now the sources add up to the visits above them", () => {
  const { v, w } = open("en", Date.UTC(2026, 11, 25)); show(v, "visits"); v.act("go:report"); const [all, ...by] = v.doc("en", "ltr")!.sections[0]!.lines!, n = (s: string) => Number(s.split("·").at(-1)!.replace(/\D/g, ""));
  const month = Object.entries(w.live.visitsOf(w.site, "day", "2026-11-28")).reduce((s, [, x]) => s + x, 0); assert.ok(month > 0); assert.equal(n(all!), month); assert.equal(by.reduce((s, x) => s + n(x), 0), month);
});
for (const [lang, dir] of [["de", "ltr"], ["ar", "rtl"], ["he", "rtl"]] as const) test(`the client's files in ${lang}`, () => {
  const { v, W, num } = open(lang); v.act("dropen:7"); show(v, "visits", "places"); const d = v.doc(lang, dir)!, all = bare(JSON.stringify(d)); assert.deepEqual([d.lang, d.dir], [lang, dir]);
  assert.ok(all.includes(bare(num(1600))) && all.includes(bare(num(3.1))) && all.includes(W["qy_places"]!), all); assert.ok(!/undefined|\{\w+\}|qy_/.test(all)); const page = toPrintHtml(d); assert.ok(page.includes(`dir="${dir}"`) && page.includes(`lang="${lang}"`));
  for (const k of SEND_FILES) if (k !== "pdf") { const f = outputFile(d, k as "csv"); assert.ok(f.data.length > 200, k); assert.ok(f.name.startsWith("lynkquery-amas-bread-example-report-2026-12"), f.name); }
});
test("every card of visits covers the same 28 days, says so, and adds up", () => {
  const { v, w, W } = open("en", Date.UTC(2026, 11, 25)), days = W["qy_ls_got"]!, visits = (w.live as unknown as { visits: Map<string, number> }).visits, add = (o: Record<string, number>) => Object.values(o).reduce((n, x) => n + x, 0); visits.set([w.site, "2026-11-27", "/", "search", "phone"].join("\n"), 5000); visits.set([w.site, "2026-11-28", "/", "search", "phone"].join("\n"), 3);
  const of = (by: "source" | "device" | "page" | "day") => add(w.live.visitsOf(w.site, by, "2026-11-28")); assert.equal(new Set((["source", "device", "page", "day"] as const).map(of)).size, 1); v.act("go:visitors"); const h = v.draw(); assert.ok(h.split(days).length > 6, "sources, devices, words, pages and ways each name their days"); assert.ok(!h.includes("5,0") && !h.includes("6,2"), "a visit of 29 days ago is in no card");
  v.page = "shop"; assert.ok(v.draw().includes(`${days}: ${new Intl.NumberFormat("en").format(of("day"))}`)); 
});
