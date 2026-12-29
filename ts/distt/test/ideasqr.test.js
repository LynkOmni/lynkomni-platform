import test from "node:test";
import assert from "node:assert/strict";
import { IDEAS_QR } from "../src/ideasqr.generated.js";
import { ideasQrHtml } from "../src/ideasqr.js";
import { readQr } from "../src/qrread.js";
import { ideasQrCode } from "./ideasqrcode.js";
test("the code is fresh, and our own reader reads the suggestion page's address from it", () => {
    assert.deepEqual({ ...IDEAS_QR }, ideasQrCode());
    const n = IDEAS_QR.size, k = 4, data = new Uint8Array(n * k * n * k * 4).fill(255);
    for (const m of IDEAS_QR.path.matchAll(/M(\d+) (\d+)h(\d+)/g))
        for (let y = +m[2] * k; y < (+m[2] + 1) * k; y++)
            for (let x = +m[1] * k; x < (+m[1] + +m[3]) * k; x++)
                data.fill(0, (y * n * k + x) * 4, (y * n * k + x) * 4 + 3);
    assert.equal(readQr({ data, width: n * k, height: n * k }), "https://lynkomni.com/feedback");
    assert.match(ideasQrHtml((x) => x), /fk_qr/);
});
