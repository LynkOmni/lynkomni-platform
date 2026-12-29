import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { assistHowHtml } from "../src/assisthow.js";
const at = (p) => readFileSync(fileURLToPath(new URL("../../../" + p, import.meta.url)), "utf8"), words = JSON.parse(at("web/emulators/help-center/strings.en.json"));
const L = { t: (k, v = {}) => (words[k] ?? k).replace(/\{(\w+)\}/g, (_, x) => String(v[x])), esc: (s) => s, lang: "en", date: (d) => d };
test("LynkRian's part of the page is hidden until it is switched on, and shows weak scores too", () => {
    assert.equal(JSON.parse(at("catalog/rian-release.v1.json")).public.on_page, false);
    assert.ok(!assistHowHtml(L).includes("LynkRian"));
    assert.ok(!at("web/emulators/help-center/app.ts").includes("rian:"));
    const h = assistHowHtml({ ...L, rian: { version: "1.0", day: "2027-03-01", rows: [{ lang: "en", enough: true, asked: 1200, right: 1100, unsure: 90, wrong: 10 }, { lang: "rw", enough: true, asked: 100, right: 20, unsure: 60, wrong: 20 }, { lang: "sm", enough: false, asked: 10 }] } });
    for (const x of ["LynkRian is LynkOmni's own AI, built on open models.", "Version 1.0, tested 2027-03-01", "English: 1,100 of 1,200 test questions right, 90 not sure, 10 wrong", "Kinyarwanda: 20 of 100 test questions right, 60 not sure, 20 wrong", "Samoan: not enough test questions yet"])
        assert.ok(h.includes(x), x);
});
