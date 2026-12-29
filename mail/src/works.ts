/** What the emails of a company became in its other services. */
import { one, type Sql } from "./store.js"; import type { WorkMade } from "./work.js";
export const WORK_STEP = ["CREATE TABLE works (family TEXT NOT NULL, kind TEXT NOT NULL, number TEXT NOT NULL, link TEXT NOT NULL, at INTEGER NOT NULL, who TEXT NOT NULL, PRIMARY KEY (family, kind)) WITHOUT ROWID"];
/** Kept by the company and not by a mailbox, so two people who got the same email don't both make it. */
export class Works {
  constructor(private s: Sql) {}
  of(family: string): WorkMade[] { return this.s.all<WorkMade & { family?: string }>("SELECT kind, number, link, at, who FROM works WHERE family = ? ORDER BY at", family).map((r) => ({ ...r })); }
  /** The first one counts; whoever comes later gets that one. */
  keep(family: string, m: WorkMade): WorkMade { this.s.run("INSERT OR IGNORE INTO works (family, kind, number, link, at, who) VALUES (?, ?, ?, ?, ?, ?)", family, m.kind, m.number, m.link, m.at, m.who); return { ...one<WorkMade>(this.s, "SELECT kind, number, link, at, who FROM works WHERE family = ? AND kind = ?", family, m.kind)! }; }
}
