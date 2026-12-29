/** Attack mode: extra protection for the people attackers look for first, such as owners and those who pay. They come in with a passkey alone, sessions are short, a doubtful file never leaves the server, and what a stranger sends to trick them waits apart. */
import { mustBe as need } from "./deeds.js"; import { one, shape, type Sql } from "./store.js";
export interface Target { person: string; /** Who chose it: somebody who runs the mail, or the person. */ by: string; at: number }
export const TARGET_MOST = 500;
/** Why an email of a stranger waits apart for a person under Attack mode. */
export type Trap = "trap_near" | "trap_money" | "trap_file" | "trap_proof";
/** What a stranger's email is stopped for. The first that holds is said. */
export function trapIn(x: { /** The name or address looks like somebody they know. */ near: boolean; /** It asks for money or names an account. */ pays: boolean; files: { risk: string; inline?: boolean }[]; proof: { spf: string; dkim: string; dmarc: string } }): Trap | "" {
  if (x.near) return "trap_near"; if (x.pays) return "trap_money"; if (x.files.some((f) => f.risk !== "")) return "trap_file"; return x.proof.dmarc !== "pass" && x.proof.spf !== "pass" && x.proof.dkim !== "pass" ? "trap_proof" : "";
}
export class TargetBook {
  private held: Map<string, Target> | null = null;
  constructor(private s: Sql) { shape(s, "targets", [["CREATE TABLE targets (person TEXT PRIMARY KEY, by TEXT NOT NULL, at INTEGER NOT NULL) WITHOUT ROWID"]]); }
  private all(): Map<string, Target> { return this.held ??= new Map(this.s.all<{ person: string; by: string; at: number }>("SELECT person, by, at FROM targets").map((r) => [r.person, { ...r }])); }
  list(): Target[] { return [...this.all().values()]; }
  of(person: string): Target | null { return this.all().get(person) ?? null; }
  on(person: string, by: string, now: number): void { need(this.of(person) || this.all().size < TARGET_MOST, "target_many"); this.s.run("INSERT INTO targets (person, by, at) VALUES (?, ?, ?) ON CONFLICT (person) DO UPDATE SET by = excluded.by", person, by, now); this.held = null; }
  off(person: string): boolean { const n = this.s.run("DELETE FROM targets WHERE person = ?", person); this.held = null; return n > 0; }
  size(): number { return one<{ n: number }>(this.s, "SELECT count(*) n FROM targets")!.n; }
}
