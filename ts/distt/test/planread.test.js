/** A draft from a drawing (ts/src/planread.ts), on drawings that are made here point by point; each figure is counted beside it. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { prDraft, prShapes } from "../src/planread.js";
const W = 640, H = 480;
function sheet(paper = 240, ink = 20) {
    const g = new Uint8Array(W * H).fill(paper), put = (x, y) => { if (x >= 0 && y >= 0 && x < W && y < H)
        g[Math.round(y) * W + Math.round(x)] = ink; };
    return { g, ring: (cx, cy, r, t = 2) => { for (let y = -r; y <= r; y++)
            for (let x = -r; x <= r; x++) {
                const d = Math.hypot(x, y);
                if (d <= r && d > r - t)
                    put(cx + x, cy + y);
            } }, disc: (cx, cy, r) => { for (let y = -r; y <= r; y++)
            for (let x = -r; x <= r; x++)
                if (Math.hypot(x, y) <= r)
                    put(cx + x, cy + y); },
        box: (cx, cy, w, h, t = 2) => { for (let y = 0; y < h; y++)
            for (let x = 0; x < w; x++)
                if (x < t || y < t || x >= w - t || y >= h - t)
                    put(cx - w / 2 + x, cy - h / 2 + y); } };
}
test("a party: six round tables with eight chairs each, a long table with six, a stage and the walls around it", () => {
    const s = sheet();
    s.box(320, 240, 620, 460);
    s.box(320, 45, 260, 40);
    for (let r = 0; r < 2; r++)
        for (let c = 0; c < 3; c++) {
            const x = 130 + c * 190, y = 150 + r * 130;
            s.ring(x, y, 28);
            for (let i = 0; i < 8; i++)
                s.disc(x + Math.round(40 * Math.cos((i * Math.PI) / 4)), y + Math.round(40 * Math.sin((i * Math.PI) / 4)), 6);
        }
    s.box(320, 400, 130, 36);
    for (let i = 0; i < 3; i++) {
        s.disc(280 + i * 40, 372, 6);
        s.disc(280 + i * 40, 428, 6);
    }
    const d = prDraft(prShapes(s.g, W, H));
    assert.equal(d.tables.length, 7);
    assert.equal(d.tables.filter((t) => t.round).length, 6);
    assert.deepEqual(d.tables.map((t) => t.chairs), [8, 8, 8, 8, 8, 8, 6]);
    assert.ok(d.stage && d.stage.w > d.stage.h && Math.abs(d.stage.x) <= 2);
    assert.equal(d.chairs, 54);
    assert.equal(d.rows.length, 0); // 6 x 8 and 6
});
test("a cinema: two blocks of rows and a screen, and white lines on a dark sheet read the same", () => {
    for (const [paper, ink] of [[240, 20], [30, 230]]) {
        const s = sheet(paper, ink);
        s.box(320, 40, 300, 24);
        for (let r = 0; r < 4; r++) {
            for (let c = 0; c < 6; c++)
                s.box(80 + c * 26, 140 + r * 32, 18, 18);
            for (let c = 0; c < 5; c++)
                s.box(400 + c * 26, 140 + r * 32, 18, 18);
        }
        const d = prDraft(prShapes(s.g, W, H));
        assert.deepEqual(d.rows.map((r) => r.seats), [[6, 6, 6, 6], [5, 5, 5, 5]]);
        assert.ok(d.stage);
        assert.equal(d.tables.length, 0);
        assert.equal(d.chairs, 44);
        assert.ok(d.rows[0].x < 0 && d.rows[1].x > 0); // 24 and 20
    }
});
test("tables without chairs keep their places, a number in a table is not a chair, and an empty sheet gives nothing", () => {
    const s = sheet();
    for (let i = 0; i < 5; i++) {
        s.ring(90 + i * 110, 200, 34);
        s.ring(90 + i * 110, 200, 7);
    }
    const d = prDraft(prShapes(s.g, W, H));
    assert.equal(d.tables.length, 5);
    assert.equal(d.chairs, 0);
    assert.ok(d.tables.every((t) => t.round && t.y === d.tables[0].y));
    assert.equal(prDraft(prShapes(sheet().g, W, H)), null);
});
test("the draft is a layout that nobody has confirmed, with what was read in it", async () => {
    const { PlanView } = await import("../src/planview.js"), t = (k, v = {}) => `${k}(${Object.values(v).join()})`, v = new PlanView({ t, esc: (s) => s, num: String, lang: () => "en", money: String, minor: () => null, by: () => "me", now: () => 1769817600, act: "x" });
    v.act("kind:wedding");
    const s = sheet();
    s.box(320, 45, 260, 40);
    for (let c = 0; c < 4; c++) {
        const x = 100 + c * 140;
        s.ring(x, 200, 28);
        for (let i = 0; i < 6; i++)
            s.disc(x + Math.round(40 * Math.cos((i * Math.PI) / 3)), 200 + Math.round(40 * Math.sin((i * Math.PI) / 3)), 6);
    }
    v.drafted(prDraft(prShapes(s.g, W, H)));
    assert.equal(v.P.ok, false);
    assert.equal(v.step, 5);
    assert.deepEqual([v.P.totals().tables, v.P.totals().places], [4, 24]);
    assert.ok(v.P.parts.some((p) => p.what === "stage"));
    assert.equal(v.note.text, "pp_rd_ok(4,24)");
    assert.deepEqual(v.P.checks().filter((x) => x.why === "overlap"), []);
    v.drafted(null);
    assert.equal(v.P.totals().tables, 4);
    assert.equal(v.note.text, "pp_rd_none()");
});
