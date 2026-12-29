/** A typed question about the map, in several languages and writings (MAP; catalog/assist.v1.json map_ask, map_area_draft). */
import test from "node:test";
import assert from "node:assert/strict";
import { mqRead } from "../src/mapask.js";
const KNOWN = ["Nairobi", "Kigali", "Upper Hill", "Man", "Nice", "Douala", "نيروبي", "ナイロビ", "Найроби", "内罗毕", "ไนโรบี"];
const how = (locale, modes = [["bus", "Bus"], ["walk", "Walk"], ["car", "Car"]]) => ({ locale, modes, name: (x) => KNOWN.find((k) => k.toLowerCase() === x.toLowerCase()) ?? null });
test("two places in the order they were written, a way and a clock time", () => {
    const r = mqRead("From Nairobi to Kigali by bus, to be there at 16:30?", how("en"));
    assert.deepEqual(r.places, ["Nairobi", "Kigali"]);
    assert.equal(r.mode, "bus");
    assert.equal(r.clock_min, 990);
    assert.deepEqual(r.numbers, []);
});
test("half past four in the afternoon, with its sign", () => {
    assert.equal(mqRead("Kigali at 4:30 pm", how("en")).clock_min, 990);
    assert.equal(mqRead("Kigali at 12:15 am", how("en")).clock_min, 15);
    assert.equal(mqRead("Kigali", how("en")).clock_min, null);
});
test("everyday words are not towns, and a name of two words wins", () => {
    assert.deepEqual(mqRead("Is it nice, man, in Upper Hill", how("en")).places, ["Upper Hill"]);
    assert.equal(mqRead("where am I", how("en")).places.length, 0);
});
test("a distance, a time and a price apart from each other", () => {
    let r = mqRead("Upper Hill, 2 km, 300", how("en"));
    assert.equal(r.m, 2_000);
    assert.deepEqual(r.numbers, [300]);
    assert.equal(r.s, null);
    r = mqRead("Upper Hill 1 h 30 min", how("en"));
    assert.equal(r.s, 5_400);
    assert.equal(r.m, null);
    r = mqRead("Upper Hill 1.5 miles", how("en"));
    assert.equal(r.m, 2_414);
    r = mqRead("Upper Hill, 2,5 km, 300", how("fr"));
    assert.equal(r.m, 2_500);
    assert.deepEqual(r.numbers, [300]);
});
test("other languages, writings and digits", () => {
    let r = mqRead("Найроби, 3 км, 500", how("ru"));
    assert.deepEqual([r.places[0], r.m, r.numbers[0]], ["Найроби", 3_000, 500]);
    r = mqRead("نيروبي ٢ كم ٣٠٠", how("ar"));
    assert.deepEqual([r.places[0], r.m, r.numbers[0]], ["نيروبي", 2_000, 300]);
    r = mqRead("ナイロビまでバスで何分ですか", how("ja", [["bus", "バス"]]));
    assert.deepEqual([r.places[0], r.mode], ["ナイロビ", "bus"]);
    r = mqRead("到内罗毕要多久 5公里", how("zh-Hans"));
    assert.deepEqual([r.places[0], r.m], ["内罗毕", 5_000]);
    r = mqRead("ไปไนโรบี 10 นาที", how("th"));
    assert.deepEqual([r.places[0], r.s], ["ไนโรบี", 600]);
});
