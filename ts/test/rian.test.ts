import { test } from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs"; import { fileURLToPath } from "node:url";
import * as R from "../src/rian.js";
const V = JSON.parse(readFileSync(fileURLToPath(new URL("../../../contract/vectors/rian.v1.json", import.meta.url)), "utf8"));
const f = (v: R.RiFrac | null): string | null => (v ? `${v.n}/${v.d}` : null), plain = (x: unknown): unknown => JSON.parse(JSON.stringify(x));
test("numbers, sums and rounding agree with the Python reference", () => {
  for (const [t, d, want] of V.numbers) assert.equal(f(R.riNumber(t, d)), want, `${t} ${d}`);
  for (const [t, d, want] of V.texts) assert.deepEqual(R.riNumbersIn(t, d).map(f), want, t);
  for (const [q, t, want] of V.day_gaps) assert.deepEqual(R.riDayGaps(q, t), want, q + t);
  for (const [t, want] of V.clock) assert.deepEqual(R.riClockSpans(t).map(([s, x, y, h]) => [s, x, y, `${h.n}/${h.d}`]), want, t);
  for (const [t, want] of V.months) assert.deepEqual(R.riMonthsBetween(t), want, t);
  for (const [t, want] of V.minutes) assert.deepEqual(Object.fromEntries(R.riMinutesBeside(t)), want, t);
  for (const [lang, country, home, alone, shows] of V.home) assert.deepEqual([R.riHomeDecimal(lang, country), R.riOwnDecimal(["2.900"], home), R.riOwnDecimal(["2.900 and 3.75"], home)], [home, alone, shows], lang + country);
  for (const [texts, want] of V.decimals) assert.equal(R.riOwnDecimal(texts), want, texts.join());
  const known = Object.fromEntries(Object.entries(V.known as Record<string, string>).map(([k, v]) => [k, R.riParse(v)]));
  for (const [s, want] of V.sums) assert.equal(f(R.riWorkOut(s, known, [R.riParse("5")])), want, s);
  for (const [s, text, rounded] of V.shown) assert.deepEqual(R.riShown(R.riParse(s)), { text, rounded }, s);
  for (const [p, want] of V.earns) assert.deepEqual(R.riEarns(p), want);
});
test("whole jobs agree step by step", () => {
  for (const c of V.jobs) {
    const pack = c.pack ? R.riNewPack(c.pack) : null, j = R.riStart(c.question, c.docs, c.place, { pack });
    assert.deepEqual(plain(j), c.started, c.question); if (!j.ok) continue;
    for (const s of c.steps) { assert.deepEqual(plain(R.riAskModel(j)), s.prompt); R.riTake(j, s.reply, s.ms); }
    if (c.stop) R.riStop(j);
    assert.deepEqual(plain(j), c.job); assert.deepEqual(plain(R.riAnswer(j)), c.answer);
    if (pack) { assert.equal(R.riSettlePack(pack, j), c.counts); assert.deepEqual(plain(pack), c.pack_after); }
  }
});
test("the preview counts nothing", () => {
  const docs = V.jobs[0].docs;
  for (const [q, place, id, want] of V.previews) { const pack = id ? R.riNewPack(id) : null; assert.deepEqual(R.riPreview(q, docs, place, pack), want); if (pack) assert.equal(R.riLeft(pack), pack.questions); }
});
test("read once: kept figures are used, and read again only when they are not enough", () => {
  for (const n of V.kept.next) { const j = R.riStart("Another question?", n.docs, "business_computer", { kept: V.kept.kept }); assert.ok(j.ok); for (const r of n.replies) R.riTake(j, r); assert.deepEqual(plain(j), n.job); assert.deepEqual(plain(R.riKeep(j, V.kept.kept)), n.keep); }
});
