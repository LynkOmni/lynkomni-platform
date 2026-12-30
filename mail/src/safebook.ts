import { mustBe as need } from "./deeds.js"; import { one, shape, type Sql } from "./store.js";
/** What the company wants with doubtful files. `keep`: the original stays on the server, and people get the words and the clean copy; `who`: these people may still take it. */
export interface SafeRule { keep: boolean; who: string[] }
export class SafeBook {
  constructor(private s: Sql) { shape(s, "safe_files", [["CREATE TABLE safe_files (one INTEGER PRIMARY KEY CHECK (one = 1), data TEXT NOT NULL)"]]); }
  get(): SafeRule { const r = one<{ data: string }>(this.s, "SELECT data FROM safe_files"); return r ? JSON.parse(r.data) as SafeRule : { keep: false, who: [] }; }
  put(x: SafeRule): void { need(Array.isArray(x?.who) && x.who.length <= 1000 && x.who.every((w) => typeof w === "string"), "asked_wrong", "who"); this.s.run("INSERT INTO safe_files (one, data) VALUES (1, ?) ON CONFLICT (one) DO UPDATE SET data = excluded.data", JSON.stringify({ keep: x.keep === true, who: [...new Set(x.who)] })); }
}
