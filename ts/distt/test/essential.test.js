import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as E from "../src/essential.js";
const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/essential.v1.json", import.meta.url), "utf8"));
const PORT = { price: E.esPrice, best: E.esBestValue, detail: E.esDetailProblem, signs: E.esSigns, health: E.esHealth, next_day: E.esNextDay, regular: E.esRegularDue, budget: E.esBudget, habit: E.esHabit, bulk: E.esBulkCheck, report: E.esMayReport, age: E.esOffersAge, ask_again: E.esAskAgainAt };
for (const [name, f] of Object.entries(PORT))
    test(`Pay a provider agrees with the reference: ${name}`, () => { assert.ok(V[name].length > 5); for (const c of V[name])
        assert.deepEqual(f(...c.in), c.out, JSON.stringify(c.in)); });
