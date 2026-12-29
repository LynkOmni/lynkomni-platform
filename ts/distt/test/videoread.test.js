/** The video reader agrees with core/video_read.py, also on files that are cut short or changed. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { inflateSync } from "node:zlib";
import { readVideo } from "../src/videoread.js";
const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/video-read.v1.json", import.meta.url), "utf8"));
test("every sample video, whole and broken", () => {
    const all = new Map(V.videos.map((v) => [v.name, new Uint8Array(inflateSync(Buffer.from(v.z, "base64")))]));
    for (const v of V.videos)
        assert.deepEqual(readVideo(all.get(v.name)), v.out, v.name);
    for (const x of V.broken) {
        const b = x.of ? all.get(x.of).slice(0, x.cut) : new Uint8Array(Buffer.from(x.raw, "base64"));
        for (const [i, v] of x.set ?? [])
            if (i < b.length)
                b[i] = v;
        assert.deepEqual(readVideo(b), x.out, JSON.stringify([x.of, x.cut, x.set]));
    }
});
