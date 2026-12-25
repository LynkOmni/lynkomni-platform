import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ckPageHtml, KtDesk, ktIssuersHtml, type KtLook } from "../src/checkpage.js";
import { CkScan } from "../src/scanview.js";
import { KT_KINDS, KT_SHOW, ktFind, LiveCheckTrust } from "../src/checktrustlive.js";

const W = Object.assign({}, ...["web/check", "web/office", "web/fields", "web/work"].map((p) => JSON.parse(readFileSync(new URL(`../../../${p}/strings.en.json`, import.meta.url), "utf-8")))) as Record<string, string>;
const t = (k: string, v: Record<string, string | number> = {}): string => (W[k] ?? `MISSING:${k}`).replace(/\{(\w+)\}/g, (_m, x: string) => String(v[x] ?? ""));
const l: KtLook = { t, icon: () => "", date: (d) => d, prefix: "ck:", btn: { primary: "primary", secondary: "secondary" } };
const own = [{ what: "registry", checked: "2026-01-01", until: "2027-01-01" }, { what: "insurance", checked: "2026-01-01", until: "2026-12-24" }, { what: "owners", checked: "2026-01-01", until: "2028-01-01" }];
const pdf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37, 0x0a]);

test("a page shows only what passed, is still good and was chosen by an owner or a manager", () => {
  let day = "2026-12-24"; const T = new LiveCheckTrust("Shop <b>", "shop", own, () => day);
  assert.deepEqual(T.mine().map((m) => m.what), ["registry"]);                                    // the insurance ends today; who owns the business never shows
  assert.equal(T.show("staff", "registry").ok, false); assert.equal(T.show("owner", "owners").ok, false); assert.equal(T.page().marks.length, 0);
  assert.equal(T.show("manager", "registry").ok, true); assert.equal(T.page().marks.length, 1); day = "2027-01-01"; assert.equal(T.page().marks.length, 0); assert.ok(!KT_SHOW.includes("screening"));
});
test("joining the list needs the business's own registry check and a real proof, and waits for LynkOmni", () => {
  const D = new KtDesk(new LiveCheckTrust("Shop", "shop", own, () => "2026-12-24")), says = (): string => D.html(l, "owner");
  D.act("staff", "join"); assert.equal(D.note?.ok, false); D.act("owner", "join"); assert.match(says(), /Choose what you issue/);
  D.file("run.pdf", new Uint8Array([0x4d, 0x5a, 1, 2])); assert.equal(D.note?.ok, false); D.act("owner", "join"); assert.equal(D.T.issuer, null);      // a program is refused by its own bytes
  D.file("licence.pdf", pdf); D.input("kind", "exam_board"); D.act("owner", "join"); assert.equal((D.T.issuer as { state: string } | null)?.state, "asked"); assert.equal(D.T.page().issuer, null); assert.ok(!/MISSING:/.test(says()), says().match(/MISSING:\w+/)?.[0]);
  const none = new LiveCheckTrust("New", "new", [], () => "2026-12-24"); assert.deepEqual(none.ask("owner", "school", true), { ok: false, why: "kt_err_registry" });
});
test("the public pages escape names, find whatever the case or accent, and say plainly when nothing is there", () => {
  const rows = [{ business: "École Bleue", kind: "school", since: "2026-01-01" }, { business: "Hill <b>", kind: "university", since: "2026-01-01" }];
  assert.equal(ktFind(rows, "ecole b").length, 1); assert.equal(ktFind(rows, "", "university").length, 1);
  const list = ktIssuersHtml(l, rows, "", ""), no = ktIssuersHtml(l, rows, "zzz", ""); assert.ok(!list.includes("<b>")); assert.match(no, /says nothing bad/); assert.ok(!/MISSING:/.test(list + no));
  const scan = new CkScan({ t, icon: () => "", now: () => 1_800_000_000, day: () => "", online: () => true, lang: () => "en", redraw: () => undefined }, undefined, "ck:scan:", false);
  for (const marks of [[], own.slice(0, 1)]) { const h = ckPageHtml(l, { business: "Shop <b>", handle: "shop", marks, issuer: marks.length ? { kind: KT_KINDS[0]!, since: "2026-01-01" } : null }, scan); assert.ok(!h.includes("<b>")); assert.ok(!/MISSING:/.test(h), h.match(/MISSING:\w+/)?.[0]); }
});
