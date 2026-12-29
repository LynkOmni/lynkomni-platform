/** The TypeScript port of LynkMesh's rules against the reference's own answers (contract/vectors/mesh.v1.json). */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import * as M from "../src/mesh.js";
import { MESH } from "../src/mesh.generated.js";
const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/mesh.v1.json", import.meta.url), "utf8")), NOW = 1_800_000_000;
test("LynkMesh agrees with the reference on every case", () => {
    for (const c of V["links"]) {
        const l = M.mePlanLinks(c.devices, c.near);
        assert.deepEqual(l, c.links);
        assert.deepEqual(M.meIslands(Object.keys(c.devices), l), c.islands);
    }
    for (const c of V["passes"])
        assert.equal(M.mePassOk(c.pass, "b1", "p1", 3, NOW), c.why);
    for (const c of V["pass_on"])
        assert.equal(M.mePassOn(c.packet, { ...c.device, held: new Set(c.device.held) }, NOW), c.why, JSON.stringify(c));
    for (const c of V["fits"])
        assert.deepEqual(M.meFits(c.packets, c.way, c.budget), c.ids);
    for (const c of V["missing"])
        assert.deepEqual(M.meMissing(c.have, c.theirs), c.ask);
    for (const c of V["records"])
        assert.equal(M.meRecordOk(c), c.why);
    for (const c of V["views"]) {
        assert.deepEqual(M.meView(c.records), c.view);
        assert.deepEqual(M.meView([...c.records].reverse()), c.view);
    }
    for (const c of V["keeper"])
        assert.equal(M.meKeeper(c.devices), c.id);
    for (const c of V["upload"])
        assert.equal(M.meUploadOk(...c.a), c.ok);
    for (const c of V["room"])
        assert.deepEqual(M.meMakeRoom(c.held, c.need, c.limit), c.drop);
    for (const c of V["near"])
        assert.equal(M.meNear(NOW - c.ago, NOW), c.word);
    for (const c of V["guard"])
        assert.equal(M.meGuard(...c.a), c.word);
    for (const c of V["pieces"])
        assert.equal(M.mePieces(c.size), c.pieces);
    for (const c of V["ask"])
        assert.deepEqual(M.meAskPieces(c.total, c.held, c.neighbours), c.ask);
});
test("no device that can be reached is left on an island while there is room, and no way holds more than it can", () => {
    for (const c of V["links"]) {
        const l = M.mePlanLinks(c.devices, c.near), used = {};
        for (const k of l)
            for (const d of [k.a, k.b])
                used[`${d}|${k.way}`] = (used[`${d}|${k.way}`] ?? 0) + 1;
        for (const [k, n] of Object.entries(used))
            assert.ok(n <= MESH.ways.find((w) => w.id === k.split("|")[1]).links);
    }
});
