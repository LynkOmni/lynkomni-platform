/** Fix this and Report a problem on every hardware warning (DRIVER UPDATE D25, D30, D76), with the answers worked by hand. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { fixSheetHtml, hardwareLineHtml, HwSim } from "../src/hardware.js";
const t = (k) => k;
test("a warning shows Fix this to signed-in staff only, never to a customer or on a locked screen", () => {
    const h = new HwSim(["receipt_printer"]);
    assert.equal(hardwareLineHtml(t, h), "");
    h.set("receipt_printer", "paper_out");
    assert.match(hardwareLineHtml(t, h), /emk:fix:receipt_printer/);
    assert.doesNotMatch(hardwareLineHtml(t, h, false), /emk:fix:/);
    assert.doesNotMatch(hardwareLineHtml(t, h, true, false), /emk:fix:/);
});
test("a broken scanner has five steps, ticked in any order and kept in the right order", () => {
    const h = new HwSim(["scanner"]);
    assert.equal(h.openFix("scanner"), false); // nothing is wrong yet
    h.set("scanner", "broken");
    assert.equal(h.openFix("scanner"), true);
    assert.deepEqual([...fixSheetHtml(t, h, "pos.terminal").matchAll(/fxtick:(\w+)/g)].map((m) => m[1]), ["power", "cable", "clean", "restart", "pair"]);
    h.tick("restart");
    h.tick("power");
    h.tick("cable");
    h.tick("cable");
    assert.deepEqual(h.fix?.tried, ["power", "restart"]);
});
test("ticking every step never says fixed: Check again reads the piece itself", () => {
    const h = new HwSim(["receipt_printer"]);
    h.set("receipt_printer", "paper_out");
    h.openFix("receipt_printer");
    h.tick("paper");
    assert.equal(h.recheck(), false);
    assert.match(fixSheetHtml(t, h, "x"), /emk_fx_still/);
    h.set("receipt_printer", "unplugged");
    assert.equal(h.recheck(), false); // another problem brings its own steps
    assert.deepEqual([h.fix?.condition, h.fix?.tried], ["unplugged", []]);
    h.set("receipt_printer", "connected");
    assert.equal(h.recheck(), true);
    assert.equal(h.fix, null);
});
test("the facts are shown before anything is sent; offline the report waits; it is never shown as accepted by the device", () => {
    const h = new HwSim(["scanner"]);
    h.set("scanner", "broken");
    h.openFix("scanner");
    h.tick("power");
    h.report(true);
    assert.equal(h.fix?.report, "shown");
    const shown = fixSheetHtml(t, h, "pos.terminal");
    for (const x of ["emk_hw_scanner", "emk_hwc_broken", "LynkDriver", "emk_em_pos_terminal", "emk_fx_s_power", "emk_fx_facts"])
        assert.ok(shown.includes(x), x);
    h.report(false);
    assert.equal(h.fix?.report, "queued");
    assert.match(fixSheetHtml(t, h, "x"), /st_queued/);
    h.report(true);
    assert.equal(h.fix?.report, "queued"); // a second tap sends nothing twice
    h.tick("cable");
    assert.deepEqual(h.fix?.tried, ["power"]); // what was sent does not change
    h.close();
    assert.equal(h.fix, null);
});
