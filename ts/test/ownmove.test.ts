/** Bringing articles, people and old tickets over from another help desk: step by step the same as core/own_move.py. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { OldTickets, omCheck, omMatch, omMoment, omRows, omSigns } from "../src/ownmove.js";
import { OwnHelpDesk } from "../src/ownhelp.js";
import { newOmvState, omvAct, omvFile, omvHtml, omvInput, omvPast } from "../src/ownmoveview.js";
import type { OmKind, OmTicket } from "../src/ownmove.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/own-move.v1.json", import.meta.url).pathname, "utf8"));
test("words of a page and written moments", () => {
  for (const [x, y] of V.signs) assert.equal(omSigns(x), y, x); for (const [x, a, b] of V.moments) { assert.equal(omMoment(x), a, x); assert.equal(omMoment(x, true), b, `${x} day first`); }
});
test("files: rows, columns and the report before anything joins", () => {
  for (const f of V.files) { const t = omRows(f.raw); assert.deepEqual(t, f.rows); assert.deepEqual(omMatch(f.kind as OmKind, t[0] ?? []), f.cols); assert.deepEqual(omCheck(f.kind as OmKind, t, f.cols, f.day_first, f.known, V.now, f.keep), f.report); }
  assert.equal(JSON.stringify(V.files.filter((f: { kind: string }) => f.kind !== "articles").map((f: { report: unknown }) => f.report)).includes("@"), false);
});
test("old tickets: found, removed, and gone when their time is over", () => {
  const o = new OldTickets(); for (const [what, a, b] of V.old.walk) assert.deepEqual(what === "bring" ? o.bring(V.old.good as OmTicket[]) : what === "known" ? o.known() : what === "search" ? o.search(a) : what === "clear" ? o.clear(V.now, a) : o.drop(a), b ?? a, what); assert.deepEqual(o.list, V.old.end);
});
test("on screen: a file is read, its faults are said by row, a column is chosen by hand, and only then it joins", () => {
  const D = new OwnHelpDesk("max", { id: "ama", name: "Ama", langs: ["en"] }, { team: "Help", hours: "Shop", offset: 0 }), m = newOmvState(), L = { t: (k: string, v: Record<string, string | number> = {}): string => [k, ...Object.values(v)].join(" "), esc: (s: string): string => s.replace(/</g, "&lt;"), lang: "en", num: String, when: String }, go = (w: string, a = ""): boolean => omvAct(L, D, m, "ama", 0, w, a), page = (): string => omvHtml(L, D, m, "ama", 0);
  omvFile(m, "book.xlsx", "PK\u0003\u0004x"); assert.ok(page().includes("ohk_e_file")); omvFile(m, "a.csv", "Kop,Words\nReturns,<b>x</b>\nReturns,again\n"); assert.ok(page().includes("ohk_ready 0 2")); assert.ok(page().includes("ohk_e_column")); assert.equal(omvInput(m, "mvcol_title", "0"), true); assert.equal(omvInput(m, "mvcol_text", "1"), true); assert.ok(page().includes("ohk_ready 1 2")); assert.equal(D.articles.length, 0);
  go("mvgo"); assert.equal(D.articles.length, 1); assert.equal(D.articles[0]!.live, false); assert.equal(D.articles[0]!.text["en"], "**x**"); assert.equal(m.rows.length, 0);
  go("mvkind", "tickets"); omvFile(m, "t.csv", "id,description,requester\n7,2 < 3 chair,Jean\n"); go("mvgo"); assert.equal(D.tickets.length, 0); assert.ok(omvPast(L, m, "chair", true).includes("2 &lt; 3 chair")); assert.equal(omvPast(L, m, "chair", false), ""); D.addPerson("ama", { id: "ben", name: "Ben", role: "helper", teams: ["t1"], langs: ["en"] }, 0); omvFile(m, "t.csv", "id,text\n8,x\n"); assert.equal(omvAct(L, D, m, "ben", 0, "mvgo", ""), false); assert.equal(m.past.list.length, 1);
});
