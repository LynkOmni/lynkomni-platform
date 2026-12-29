import { test } from "node:test";
import assert from "node:assert/strict";
import { trackNumber } from "../src/site.js";
// LOORD-4821-0937-7150: the check digit by hand. From the right, every second digit is doubled (9 taken off above 9):
// 0,5x2=10->1,1,7x2=14->5,7,3x2=6,9,0x2=0,1,2x2=4,8,4x2=8 -> 0+1+1+5+7+6+9+0+1+4+8+8 = 50, a multiple of 10, so it is right.
const KINDS = ["LODLV", "LOORD", "LOSHP", "LOTKT"], ID = "LOORD-4821-0937-7150";
test("a right number is found however it is typed", () => {
    for (const typed of [ID, ID.toLowerCase(), "loord482109377150", "LOORD 4821 0937 7150", `  ${ID} `, `https://shop.lynkomni.com/track/${ID}`, `shop.lynkomni.com/track/${ID}?x=1#a`,
        "LOORD\u20134821\u20130937\u20137150", "LOORD-\u0664\u0668\u0662\u0661-\u0660\u0669\u0663\u0667-\u0667\u0661\u0665\u0660", "LOORD-\u096a\u096e\u0968\u0967-\u0966\u096f\u0969\u096d-\u096d\u0967\u096b\u0966"])
        assert.equal(trackNumber(KINDS, typed), ID, typed);
});
test("a wrong digit, another kind of number, words and nothing are refused", () => {
    for (const typed of ["LOORD-4821-0937-7151", "LOORD-4821-0937-715", "LOINV-4821-0937-7150", "4821-0937-7150", "hello", "", "https://example.com/track/x"])
        assert.equal(trackNumber(KINDS, typed), null, typed);
});
