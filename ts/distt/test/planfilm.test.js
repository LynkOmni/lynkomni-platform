/** The short films (ts/src/planfilm.ts): one for each line of words, with its own name, and never past its end. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { PF_FILMS, PF_MS, pfFilm } from "../src/planfilm.js";
test("there is a film for every line, each with a name and a hand", () => {
    for (let i = 1; i <= PF_FILMS; i++) {
        const x = pfFilm(i, 0, `Film ${i} "a"`, (s) => s.replace(/"/g, "&quot;"));
        assert.ok(x.includes(`aria-label="Film ${i} &quot;a&quot;"`) && x.includes("pf-h") && !x.includes("NaN") && !x.includes("href"));
    }
    assert.equal(pfFilm(0, 0, "", String), "");
    assert.equal(pfFilm(PF_FILMS + 1, 0, "", String), "");
});
test("a page drawn again goes on where the film was, and stays at its end", () => { assert.ok(pfFilm(1, 1500, "", String).includes("--pf-at:-1500ms")); assert.ok(pfFilm(1, 9e9, "", String).includes(`--pf-at:-${PF_MS}ms`)); });
