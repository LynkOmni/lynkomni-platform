import test from "node:test";
import assert from "node:assert/strict";
import { ryClock, ryIs, ryPick, ryRead } from "../src/rianfilm.js";

/** The table of contents of a small film made for this test (four seconds of a test card, one whole picture a second, H.264). */
const FILM = "AAAAbG12aGQAAAAAAAAAAAAAAAAAAAPoAAAPoAABAAABAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAAAC73RyYWsAAABcdGtoZAAAAAMAAAAAAAAAAAAAAAEAAAAAAAAPoAAAAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAEAAAAAAJAAAAEAAAAAAACRlZHRzAAAAHGVsc3QAAAAAAAAAAQAAD6AAABAAAAEAAAAAAmdtZGlhAAAAIG1kaGQAAAAAAAAAAAAAAAAAACgAAACgAFXEAAAAAAAtaGRscgAAAAAAAAAAdmlkZQAAAAAAAAAAAAAAAFZpZGVvSGFuZGxlcgAAAAISbWluZgAAABR2bWhkAAAAAQAAAAAAAAAAAAAAJGRpbmYAAAAcZHJlZgAAAAAAAAABAAAADHVybCAAAAABAAAB0nN0YmwAAAC+c3RzZAAAAAAAAAABAAAArmF2YzEAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAAAJABAAEgAAABIAAAAAAAAAAEVTGF2YzYwLjMxLjEwMiBsaWJ4MjY0AAAAAAAAAAAAAAAY//8AAAA0YXZjQwFkAAr/4QAZZ2QACqzZTJ5/ARAAAAMAEAAAAwCg8SJZYAEABGjvvLD9+PgAAAAAEHBhc3AAAAABAAAAAQAAABRidHJ0AAAAAAAAJpAAACaQAAAAGHN0dHMAAAAAAAAAAQAAABQAAAgAAAAAIHN0c3MAAAAAAAAABAAAAAEAAAAGAAAACwAAABAAAABAY3R0cwAAAAAAAAAGAAAABgAAEAAAAAABAAAgAAAAAAIAAAgAAAAACAAAEAAAAAABAAAgAAAAAAIAAAgAAAAAHHN0c2MAAAAAAAAAAQAAAAEAAAAUAAAAAQAAAGRzdHN6AAAAAAAAAAAAAAAUAAAFMQAAAGgAAABiAAAAbgAAAGoAAAKsAAAApwAAACUAAAAWAAAAgQAAAsUAAABlAAAAewAAAHcAAABrAAACrAAAAFwAAACLAAAAMgAAABoAAAAUc3RjbwAAAAAAAAABAAAD9QAAAGJ1ZHRhAAAAWm1ldGEAAAAAAAAAIWhkbHIAAAAAAAAAAG1kaXJhcHBsAAAAAAAAAAAAAAAALWlsc3QAAAAlqXRvbwAAAB1kYXRhAAAAAQAAAABMYXZmNjAuMTYuMTAx";
test("the whole pictures of a film are found where they stand", () => {
  const f = ryRead(new Uint8Array(Buffer.from(FILM, "base64")))!; assert.equal(f.w, 36); assert.equal(f.h, 64); assert.equal(f.turn, 0); assert.match(f.codec, /^avc1\.[0-9a-f]{6}$/); assert.equal(f.seconds, 4); assert.ok(f.config!.length > 20);
  assert.deepEqual(f.at.map((x) => x.s), [0, 1, 2, 3]); assert.deepEqual(f.at, [{ from: 1013, size: 1329, s: 0 }, { from: 2760, size: 684, s: 1 }, { from: 3799, size: 709, s: 2 }, { from: 4958, size: 684, s: 3 }]);
});
test("moments are spread over the film, and what is no film is left alone", () => {
  const at = Array.from({ length: 100 }, (_, i) => ({ from: i, size: 1, s: i })); assert.deepEqual(ryPick(at, 9).map((x) => x.s), [0, 12, 25, 37, 50, 62, 74, 87, 99]); assert.equal(ryPick(at.slice(0, 4), 9).length, 4); assert.equal(ryClock(75.9), "1:15");
  assert.equal(ryRead(new Uint8Array(200)), null); assert.equal(ryRead(new Uint8Array(Buffer.from(FILM.slice(0, 400), "base64"))), null); assert.equal(ryIs(new Uint8Array(12)), false);
});
