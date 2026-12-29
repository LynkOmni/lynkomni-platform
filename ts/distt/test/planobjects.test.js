/** The further things of a layout (catalog/layouts.v1.json objects): their own size and name, kept in a file, and walked round or over. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LAYOUTS } from "../src/layouts.generated.js";
import { plObject } from "../src/placekinds.js";
import { PlacePlan } from "../src/placeplan.js";
import { pdName } from "../src/plandraw.js";
import { plfRead } from "../src/planfile.js";
import { PlanWalk } from "../src/planwalk.js";
const put = (P, o, x, y) => { const [w, h] = plObject(o); return P.add("thing", x, y, { what: "object", obj: o, w, h }); };
test("every further thing has a size and a word, and no two share an id", () => {
    const l = LAYOUTS.objects.list;
    assert.equal(l.length, 44);
    assert.equal(new Set(l.map((o) => o.id)).size, 44);
    for (const o of l) {
        const [w, h] = plObject(o.id);
        assert.ok(w >= 20 && h >= 8, o.id);
    }
    assert.deepEqual(plObject("nothing"), [56, 56]);
});
test("it comes back from a file as it was, and one that is not on the list is refused", () => {
    const P = new PlacePlan();
    P.title_all("My hall");
    P.section("A", 0);
    const id = put(P, "piano", 40, 60), t = (k) => k;
    assert.equal(pdName(P, P.part(id), t), "pp_ob_piano");
    P.rename(id, "Grand piano");
    assert.equal(pdName(P, P.part(id), t), "Grand piano");
    const b = plfRead(P.book), p = b.parts.find((x) => x.id === id);
    assert.equal(p.obj, "piano");
    assert.equal(p.name, "Grand piano");
    assert.equal(plfRead(P.book.replace('"piano"', '"rocket"')), null);
    assert.equal(plfRead(P.book.replace('"obj":"piano",', "").replace(',"obj":"piano"', "")).parts.find((x) => x.id === id).obj, "other");
});
test("a walk goes over a red carpet and round a piano", () => {
    const P = new PlacePlan(), K = new PlanWalk(() => P);
    put(P, "red_carpet", 0, 0);
    put(P, "piano", 600, 0);
    assert.ok(K.free(0, 0));
    assert.ok(!K.free(600, 0));
});
