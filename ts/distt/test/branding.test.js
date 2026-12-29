import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { palette, contrastX100, parseColour, initials, pictureProblem, cropBox, safeArea, themed, visible } from "../src/branding.js";
const root = new URL("../../..", import.meta.url).pathname;
const V = JSON.parse(readFileSync(`${root}/contract/vectors/branding.v1.json`, "utf8"));
test("brand colours, initials and pictures agree with the Python reference (PROFILE AND BRAND UPDATE 106)", () => {
    for (const c of V.palette)
        assert.deepEqual(palette(c.a), c.expect, `palette ${c.a}`);
    for (const c of V.contrast_x100)
        assert.equal(contrastX100(parseColour(c.a[0]), parseColour(c.a[1])), c.expect);
    for (const c of V.initials)
        assert.equal(initials(c.a), c.expect, `initials ${c.a}`);
    for (const c of V.picture_problem)
        assert.equal(pictureProblem(c.a[0], c.a[1], c.a[2], c.a[3]), c.expect, JSON.stringify(c.a));
    for (const c of V.crop_box)
        assert.deepEqual(cropBox(c.a[0], c.a[1], c.a[2], c.a[3], c.a[4], c.a[5], c.a[6]), c.expect, JSON.stringify(c.a));
    for (const c of V.safe_area)
        assert.deepEqual(safeArea(c.a[0], c.a[1]), c.expect);
    for (const c of V.themed)
        assert.equal(themed(c.a), c.expect, c.a);
    for (const c of V.visible)
        assert.equal(visible(c.a[0], c.a[1]), c.expect, JSON.stringify(c.a));
});
