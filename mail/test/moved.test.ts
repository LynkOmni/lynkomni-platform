import { test } from "node:test";
import assert from "node:assert/strict";
import worker, { moved } from "../hosts/cloudflare/moved.js";
const S = { OLD_NAMES: "old.example, older.example", NEW_HOME: "https://mail.new.example" }, to = (u: string): string => moved(u, S).to;
test("A name that moved: every kind of link opens the same place at the new home", () => {
  for (const start of ["http://old.example", "https://old.example", "http://www.old.example", "https://WWW.Old.Example", "https://older.example", "https://old.example:8443"]) assert.equal(to(`${start}/join/plus?from=card&x=%2F%C3%A9#top`), "https://mail.new.example/join/plus?from=card&x=%2F%C3%A9", start);
  assert.equal(to("http://old.example"), "https://mail.new.example/"); assert.equal(to("https://old.example."), "https://mail.new.example/");
});
test("It never leads to a stranger, never in a circle, and answers nothing for names that aren't ours", () => {
  for (const u of ["https://old.example//evil.example/x", "https://old.example/\\evil.example", "https://old.example/%2F%2Fevil.example", "https://evil.example@old.example/x", "https://old.example/.//evil.example"]) assert.equal(new URL(to(u)).hostname, "mail.new.example", u);
  for (const u of ["https://notold.example/", "https://old.example.evil.example/", "https://a.old.example/", "nonsense"]) assert.deepEqual(moved(u, S), { status: 404, to: "" }); assert.equal(moved("https://mail.new.example/", { ...S, OLD_NAMES: "mail.new.example" }).status, 404); assert.equal(moved("https://old.example/", { ...S, NEW_HOME: "http://mail.new.example" }).status, 404); assert.equal(moved("https://old.example/", { ...S, NEW_HOME: "" }).status, 404);
});
test("The stand-in answers as the real one will: a lasting move that keeps how the page was asked for", async () => {
  const r = worker.fetch(new Request("https://www.old.example/a?b=1", { method: "POST", body: "x" }), S); assert.deepEqual([r.status, r.headers.get("location")], [308, "https://mail.new.example/a?b=1"]); assert.equal((await r.text()).length, 0); assert.equal(worker.fetch(new Request("https://other.example/"), S).status, 404);
});
