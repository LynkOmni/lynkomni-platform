/** LynkCCTV's shared rules agree with core/cctv.py on every shared case (contract/vectors/cctv.v1.json). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cvBytesADay, cvChainBreak, cvCrossed, cvDaysOnDisk, cvGaps, cvInside, cvKeepDays, cvKeeperHealth, cvLivePlan, cvScore, cvShapeProblem } from "../src/cctv.js";
const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/cctv.v1.json", import.meta.url).pathname, "utf8"));
test("areas, lines, storage, seals, gaps and scores agree with the reference", () => {
    for (const c of V.shapes)
        assert.equal(cvShapeProblem(c.points), c.why);
    for (const c of V.inside)
        assert.equal(cvInside(c.points, c.p), c.inside, JSON.stringify(c));
    for (const c of V.crossed)
        assert.equal(cvCrossed(V.line[0], V.line[1], c.before, c.after), c.way, JSON.stringify(c));
    for (const c of V.bytes)
        assert.equal(cvBytesADay(c.kbps, c.minutes, c.share_bp), c.out);
    for (const c of V.days)
        assert.equal(cvDaysOnDisk(c.disk, c.daily), c.days);
    for (const c of V.keep)
        assert.equal(cvKeepDays(c.site, c.country), c.days);
    for (const c of V.chains)
        assert.equal(cvChainBreak(V.key, c.pieces), c.at);
    for (const c of V.gaps)
        assert.deepEqual(cvGaps(c.pieces, c.start, c.end), c.out);
    for (const c of V.scores)
        assert.equal(cvScore(c.problems, c.cameras), c.score);
    for (const c of V.keeper)
        assert.deepEqual(cvKeeperHealth(c.f), c.out);
    for (const c of V.live)
        assert.deepEqual(cvLivePlan(c.line, c.tiles), c.out, `${c.line}`);
    assert.ok(V.live.length === 24 && V.inside.length > 90 && V.crossed.length > 40);
});
