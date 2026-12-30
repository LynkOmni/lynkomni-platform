import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as E from "../src/essential.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/essential.v1.json", import.meta.url), "utf8")) as Record<string, { in: unknown[]; out: unknown }[]>;
const PORT: Record<string, (...a: never[]) => unknown> = { price: E.esPrice, best: E.esBestValue, detail: E.esDetailProblem, signs: E.esSigns, health: E.esHealth, next_day: E.esNextDay, regular: E.esRegularDue, budget: E.esBudget, look_back: E.esLookBack, by_month: E.esByMonth, plans_end: E.esPlansEnd, remind_day: E.esRemindDay, plans: E.esPlans, more_now: E.esMoreNow, hide: E.esHide, link_problem: E.esLinkProblem, link_state: E.esLinkState, habit: E.esHabit, bulk: E.esBulkCheck, report: E.esMayReport, age: E.esOffersAge, ask_again: E.esAskAgainAt };
for (const [name, f] of Object.entries(PORT)) test(`Pay a provider agrees with the reference: ${name}`, () => { assert.ok(V[name]!.length > 5); for (const c of V[name]!) assert.deepEqual(f(...(c.in as never[])), c.out, JSON.stringify(c.in)); });
