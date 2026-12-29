/** The recovery code of LynkCCTV's locked video agrees with core/camera_keys.py. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { cdLast, cdMake, cdRead } from "../src/camcode.js";
test("the code, its check and how people type it", () => {
    const c = cdMake(Uint8Array.from({ length: 35 }, (_, i) => i));
    assert.equal(c, "01234-56789-ABCDE-FGHJK-MNPQR-STVWX-YZ012-JVFW6"); // the same answer as the Python reference (tests/test_camera_cloud.py)
    assert.equal(cdRead(c.toLowerCase().replace(/-/g, " ").replace(/0/g, "o").replace(/1/g, "l")), c.replace(/-/g, ""));
    assert.equal(cdRead("2" + c.slice(1)), null);
    assert.equal(cdRead(c.slice(0, -1)), null);
    assert.ok(cdLast(c, c.slice(-5).toLowerCase()) && !cdLast(c, "00000") && !cdLast(c, ""));
});
