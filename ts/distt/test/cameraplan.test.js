import test from "node:test";
import assert from "node:assert/strict";
import { cameraPlan, cameraTier } from "../src/freetools.js";
const none = { doors: 0, tills: 0, rooms: 0, sides: 0, parking: 0, hours: 24, days: 30 };
const TIERS = [{ cents: 0, cameras: 4, extra: null }, { cents: 1900, cameras: 16, extra: 100 }, { cents: 5900, cameras: 64, extra: 100 }, { cents: 14900, cameras: 256, extra: 100 }];
test("camera planner: figures worked by hand", () => {
    // One camera, all day, 30 days: 86,400 s x 30 = 2,592,000 s. x 2 Mb = 5,184,000 Mb = 648,000 MB = 648 GB; at 8 Mb: 2,592 GB.
    assert.deepEqual(cameraPlan({ ...none, doors: 1 }), { cameras: 1, hdGb: 648, uhdGb: 2592, upMbps: 2 });
    // 2 + 1 + 3 + 0 + 2 x 1 = 8 cameras, 10 h, 7 days: 8 x 2 x 3,600 x 10 x 7 / 8,000 = 504 GB; at 8 Mb: 2,016 GB; 16 Mb a second.
    assert.deepEqual(cameraPlan({ doors: 2, tills: 1, rooms: 3, sides: 0, parking: 1, hours: 10, days: 7 }), { cameras: 8, hdGb: 504, uhdGb: 2016, upMbps: 16 });
    // 1 camera, 1 h, 1 day: 0.9 GB is rounded up to 1.
    assert.equal(cameraPlan({ ...none, doors: 1, hours: 1, days: 1 }).hdGb, 1);
    assert.equal(cameraPlan(none), null);
});
test("camera planner: the lowest price that holds them", () => {
    assert.deepEqual([4, 5, 17, 56, 57, 154, 155, 300].map((n) => cameraTier(n, TIERS)), [
        { tier: 0, cents: 0 }, { tier: 1, cents: 1900 }, { tier: 1, cents: 2000 }, { tier: 2, cents: 5900 }, // 56: Plus 1,900 + 40 x 100 = 5,900, a tie
        { tier: 2, cents: 5900 }, { tier: 3, cents: 14900 }, { tier: 3, cents: 14900 }, { tier: 3, cents: 19300 }
    ]); // 154: Pro 5,900 + 90 x 100 = 14,900, a tie
});
