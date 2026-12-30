import { test } from "node:test";
import assert from "node:assert/strict";
import { chatRatings } from "../src/chatfigures.js";

test("what customers said of the help: only from five answers up, and never who", () => {
  assert.deepEqual(chatRatings([5, null, 4, 5, null, 1]), { asked: 6, answered: 4, scores: null }); assert.deepEqual(chatRatings([5, 4, 5, 1, null, 5]), { asked: 6, answered: 5, scores: [1, 0, 0, 1, 3] }); assert.deepEqual(chatRatings([]), { asked: 0, answered: 0, scores: null });
});
