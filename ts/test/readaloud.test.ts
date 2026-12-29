/** Read this aloud, and Staying safe on the safety page (build section 6). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { ReadAloud, readAloudHtml, readAloudNote } from "../src/readaloud.js";
import { LiveSafety } from "../src/safetylive.js";
import { newSfForm } from "../src/reportform.js";
import { safetyAct, safetyArticleText, safetyPageHtml } from "../src/safetyview.js";
import type { SfLook } from "../src/reportform.js";
import type { SfState } from "../src/safetyview.js";
import { HELP_RULES } from "../src/help.generated.js";

const t = (k: string): string => k, esc = (s: string): string => s;
function voice(langs: string[]) { const log: string[] = []; let end: (() => void) | null = null; return { log, finish: () => end?.(), v: { speak: (x: string, l: string, done: () => void) => { if (!langs.includes(l)) return false; log.push(`say ${x}`); end = done; return true; }, stop: () => { log.push("stop"); } } }; }

test("the same button starts and stops; another text takes over; the end puts the button back", () => {
  const w = voice(["en"]); let drawn = 0; const R = new ReadAloud(() => { drawn += 1; }, w.v);
  R.press("a", "First", "en"); assert.equal(R.reading, "a"); assert.ok(readAloudHtml(t, esc, R, "a").includes("ra_stop") && readAloudHtml(t, esc, R, "b").includes("ra_read"));
  R.press("b", "Second", "en"); assert.deepEqual(w.log, ["say First", "stop", "say Second"]); R.press("b", "Second", "en"); assert.equal(R.reading, "");
  R.press("a", "First", "en"); w.finish(); assert.equal(R.reading, ""); assert.equal(drawn, 5); // four presses and the end of the reading
});
test("no voice for the language is said plainly, and nothing is read in another one", () => {
  const w = voice(["en"]), R = new ReadAloud(() => undefined, w.v); R.press("a", "Mwaramutse", "rw"); assert.deepEqual([R.reading, R.none, w.log.length], ["", "a", 0]); assert.ok(readAloudNote(t, R, "a").includes("ra_none")); assert.equal(readAloudNote(t, R, "b"), ""); R.press("a", "Hello", "en"); assert.equal(R.none, "");
});
test("Staying safe shows LynkFAQ's own safety articles, opened in place, for everyone", () => {
  const H = new LiveSafety([], () => "X", () => "LOLST-"), L: SfLook = { t, esc, lang: "en", when: String }, w = voice(["en"]);
  const st: SfState = { account: "", now: 1, online: true, form: newSfForm(), appeal: "", why: "", missing: false, waiting: [], check: "", checked: "", helpOpen: "", aloud: new ReadAloud(() => undefined, w.v) };
  const ids = HELP_RULES.articles.filter((a) => a.topic === "safety").map((a) => a.id as string); assert.deepEqual(ids.sort(), ["fake_email", "fake_job", "health_emergency", "identity_stolen", "location_private", "meet_buyer", "rent_home", "report", "safer_betting", "vote_secret"]);
  let html = safetyPageHtml(H, L, st); for (const i of ids) assert.ok(html.includes(`sfr:help:${i}`)); assert.ok(!html.includes("hp_a_meet_buyer_b1"));
  safetyAct(H, st, "sfr:help:meet_buyer"); html = safetyPageHtml(H, L, st); assert.ok(html.includes("hp_a_meet_buyer_b1") && html.includes("ra:meet_buyer"));
  assert.equal(safetyArticleText(t, "meet_buyer"), "hp_a_meet_buyer_t\nhp_a_meet_buyer_s\nhp_a_meet_buyer_b1"); assert.equal(safetyArticleText(t, "staff_pin"), "");
  st.aloud!.press("meet_buyer", "x", "en"); safetyAct(H, st, "sfr:help:meet_buyer"); assert.equal(st.aloud!.reading, ""); assert.equal(st.helpOpen, "", "closing it stops the voice");
});
