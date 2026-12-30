/** The parts of a stay a guest may give stars are the register's (ts/src/bookcust.ts keeps its own short list, so that the first screen does not carry the register). */
import test from "node:test";
import assert from "node:assert/strict";
import { BC_CAME, BC_PARTS } from "../src/bookcust.js";
import { STAYS } from "../src/stays.generated.js";

test("the parts and the company of a review are the register's", () => { assert.deepEqual(Object.keys(BC_PARTS), [...STAYS.scores]); assert.deepEqual(Object.keys(BC_CAME), [...STAYS.said_as]); });
