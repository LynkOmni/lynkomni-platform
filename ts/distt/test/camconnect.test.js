/** Connecting a camera on the recorder's screen: one try for one press, and a fix for every trouble. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { ccAddress, CC_SOFT_WORDS, CC_WORDS, LiveConnect, SandboxCameraDoor } from "../src/camconnect.js";
import { CCTV_RULES } from "../src/cctv.generated.js";
test("a camera is looked for, chosen and connected, and a password is tried once for each press", () => {
    const door = new SandboxCameraDoor(), L = new LiveConnect(door);
    let tries = 0;
    const real = door.connect.bind(door);
    door.connect = () => { tries += 1; return real(); };
    assert.equal(L.go("admin", "x"), false);
    assert.equal(tries, 0);
    L.look();
    L.choose("f1");
    assert.equal(L.go("admin", ""), false);
    assert.deepEqual([L.said, tries], [{ ok: false, why: "no_password" }, 0]); // an empty password never reaches the camera
    door.why = "wrong_password";
    assert.equal(L.go("admin", "one"), false);
    assert.equal(tries, 1);
    door.why = null;
    assert.equal(L.go("admin", "two"), true);
    assert.ok(L.ready);
    assert.equal(tries, 2);
    assert.ok(!JSON.stringify(L).includes("two"));
    L.choose("f2");
    assert.equal(L.ready, false);
});
test("every trouble of the register has its words", () => { assert.deepEqual(Object.keys(CC_WORDS).sort(), [...CCTV_RULES.connect.fixes].sort()); });
test("new software goes to a camera only when the maker's file matches the code beside it", () => {
    const D = new SandboxCameraDoor(), L = new LiveConnect(D);
    let asked = 0;
    const real = D.newSoftware.bind(D);
    D.newSoftware = () => { asked += 1; return real(); };
    const good = "0f".repeat(32), file = { name: "dome4.bin", bytes: 1000, print: good };
    assert.equal(L.software(good), null);
    L.begin("c1");
    assert.deepEqual(L.software(good), { ok: false, why: "wrong_file" }); // no file yet
    L.soft.file = file;
    for (const c of ["", "0f0f", "1f" + good.slice(2), `${good}0`])
        assert.deepEqual(L.software(c), { ok: false, why: "wrong_file" });
    assert.equal(asked, 0);
    L.soft.file = { ...file, bytes: 536_870_913 };
    assert.deepEqual(L.software(good), { ok: false, why: "too_big" });
    assert.equal(asked, 0); // one byte over half a gigabyte
    L.soft.file = file;
    assert.deepEqual(L.software(` ${good.slice(0, 32).toUpperCase()} ${good.slice(32)}\n`), { ok: true, after: "2.4" });
    assert.equal(asked, 1); // as people copy it
    for (const why of Object.keys(CC_SOFT_WORDS)) {
        D.soft = why;
        assert.deepEqual(L.software(good), { ok: false, why });
    }
    L.clear();
    assert.equal(L.soft, null);
});
test("an address a person types is on the site's own network or it is refused, and a password in it is left out", () => {
    const is = (a) => ccAddress(a);
    assert.deepEqual(["192.168.1.21", " 10.0.0.4:8080 ", "http://172.16.0.9/onvif", "RTSP://admin:secret@192.168.1.40:554/stream1?ch=1"].map(is), ["192.168.1.21", "10.0.0.4:8080", "http://172.16.0.9/onvif", "rtsp://192.168.1.40:554/stream1?ch=1"]);
    assert.deepEqual(["", "camera", "203.0.113.9", "192.168.1.4:99999", "192.168.1.4:0", "ftp://192.168.1.4", "rtsp://192.168.1.4@203.0.113.9/x", "169.254.169.254"].map(is), Array(8).fill(null));
    const L = new LiveConnect(new SandboxCameraDoor());
    assert.equal(L.typed("203.0.113.9"), false);
    assert.equal(L.chosen, null);
    L.look();
    assert.ok(L.typed("rtsp://192.168.1.40/stream1"));
    assert.equal(L.found.length, 3);
    L.typed("192.168.1.41");
    assert.equal(L.found.length, 3);
    assert.equal(L.chosen.address, "192.168.1.41");
    assert.ok(L.go("admin", "x"));
});
