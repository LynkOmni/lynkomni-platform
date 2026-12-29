/** Who may run which part of a company's mail. The owner may do everything, an admin everything but naming admins. A role is one part of
 * it: only passwords, only signatures, or everything for one office. Running mail never opens anybody's email. */
import { asciiDomain, domainOf, plain } from "./address.js";
import { mustBe as need } from "./deeds.js";
import { one, shape, type Sql } from "./store.js";

/** people: who works here; doors: passwords and devices; boxes: mailboxes, who opens them, groups; ways: domains, forwarding, mail flow; look: signatures and
 * ready answers; safety: following an email, pulling back bad mail, who asked for no more offers; reports; record: who did what; law: how long mail is kept. */
export const AREAS = ["people", "doors", "boxes", "ways", "look", "safety", "reports", "record", "law"] as const;
export type Area = (typeof AREAS)[number];
export interface Role { id: string; name: string; areas: Area[]; ready: boolean }
/** Ready to give to somebody. Their names are said by the screens, in the reader's language. */
export const READY: { id: string; areas: Area[] }[] = [
  { id: "ready-doors", areas: ["doors"] }, { id: "ready-people", areas: ["people", "doors", "boxes"] }, { id: "ready-ways", areas: ["ways", "safety"] }, { id: "ready-look", areas: ["look"] }, { id: "ready-safety", areas: ["safety", "doors", "reports", "record"] }, { id: "ready-reports", areas: ["reports", "record"] }];
/** What each call that runs a company belongs to. `look`: it only shows. `far`: it touches no single person, mailbox or domain. A call that is missing here can't be used by anybody but the owner. */
export const RUNS: Record<string, { area: Area | ""; look?: true; far?: true }> = {
  "run": { area: "", look: true, far: true }, "run.people.read": { area: "people", look: true, far: true }, "run.person.new": { area: "people" }, "run.person.add": { area: "people" }, "run.person.left": { area: "people" }, "run.details": { area: "people", look: true }, "run.details.set": { area: "people" },
  "run.person.reopen": { area: "doors" }, "run.devices": { area: "doors", look: true }, "run.device.out": { area: "doors" },
  "run.box.new": { area: "boxes" }, "run.box.add": { area: "boxes" }, "run.box.state": { area: "boxes" }, "run.alias.add": { area: "boxes" }, "run.alias.drop": { area: "boxes" }, "run.team.add": { area: "boxes" }, "run.team.members": { area: "boxes" }, "run.team.drop": { area: "boxes" }, "run.rooms": { area: "boxes", look: true, far: true }, "run.rooms.save": { area: "boxes" }, "run.rooms.drop": { area: "boxes" }, "run.rooms.free": { area: "boxes" }, "run.access.give": { area: "boxes" }, "run.access.take": { area: "boxes" },
  "run.domain.add": { area: "ways" }, "run.domain.look": { area: "ways" }, "run.domain.drop": { area: "ways" }, "run.shield": { area: "ways", look: true }, "run.auto": { area: "ways", look: true }, "run.auto.set": { area: "ways" }, "run.auto.try": { area: "ways" }, "run.doctor": { area: "ways", look: true }, "run.shield.say": { area: "ways" }, "run.mark": { area: "ways", look: true }, "run.mark.logo": { area: "ways" }, "run.mark.paper": { area: "ways" }, "run.mark.drop": { area: "ways" }, "run.catch_all": { area: "ways" }, "run.step.add": { area: "ways" }, "run.ladder": { area: "ways", look: true }, "run.step.drop": { area: "ways" }, "run.turns": { area: "ways", look: true }, "run.turns.set": { area: "ways" }, "run.flows": { area: "ways", look: true }, "run.flows.save": { area: "ways" }, "run.flows.drop": { area: "ways" },
  "run.look": { area: "look", look: true, far: true }, "run.look.logo": { area: "look", far: true }, "run.look.logo.drop": { area: "look", far: true }, "run.look.host": { area: "ways", far: true }, "run.look.host.look": { area: "ways", look: true, far: true }, "run.look.host.drop": { area: "ways", far: true },
  "run.master.save": { area: "look" }, "run.sign_rules": { area: "look" }, "run.person.land": { area: "people" }, "run.master.look": { area: "look", look: true, far: true }, "run.master.show": { area: "look", look: true, far: true }, "run.master.picture": { area: "look", look: true, far: true }, "run.master.drop": { area: "look" }, "run.master.give": { area: "look" },
  "run.follow": { area: "safety" }, "run.pull.look": { area: "safety", look: true }, "run.pull": { area: "safety" }, "run.pull.back": { area: "safety" }, "run.places": { area: "safety", look: true }, "run.places.set": { area: "safety" }, "run.stops": { area: "safety", look: true }, "run.stops.set": { area: "safety" },
  "run.report": { area: "reports", look: true, far: true }, "run.record": { area: "record", look: true }, "run.record.check": { area: "record", look: true }, "run.record.file": { area: "record" }, "run.record.onward": { area: "record", look: true }, "run.record.onward.set": { area: "record" },
  "run.cases": { area: "law", look: true }, "run.cases.look": { area: "law", look: true }, "run.cases.save": { area: "law" }, "run.cases.people": { area: "law" }, "run.cases.end": { area: "law" }, "run.cases.back": { area: "law" }, "run.keeping": { area: "law", look: true }, "run.keeping.save": { area: "law" }, "run.keeping.drop": { area: "law" }, "run.must": { area: "people", look: true }, "run.must.one": { area: "people", look: true }, "run.must.send": { area: "people" }, "run.must.remind": { area: "people" }, "run.must.over": { area: "people" }, "run.must.file": { area: "people" }, "run.admin": { area: "people" }, "run.smart": { area: "safety", look: true, far: true }, "run.smart.set": { area: "safety" }, "run.roles.save": { area: "people" }, "run.roles.drop": { area: "people" }, "run.roles.give": { area: "people" },
};
/** What a call is about, read from what was sent with it. */
export interface Touch { people: string[]; boxes: string[]; teams: string[]; addresses: string[]; domains: string[] }
export function touchOf(call: string, args: Record<string, unknown>): Touch {
  const s = (k: string): string[] => typeof args[k] === "string" && args[k] ? [args[k] as string] : [], team = call.startsWith("run.team.") && call !== "run.team.add";
  return { people: [...s("person"), ...(call === "run.person.left" ? s("to") : [])], boxes: [...s("mailbox"), ...(call.startsWith("run.step.") ? s("from") : [])], teams: team ? s("id") : [], addresses: [...s("address"), ...(call === "run.person.add" ? s("login") : [])].map(plain), domains: [...s("domain"), ...(call === "run.domain.add" ? s("name") : [])].map(asciiDomain) };
}
export interface Duty { kind: "owner" | "admin" | "role" | ""; areas: Area[]; /** The domains it is limited to; empty: all. */ only: string[]; role: string }

export class Roles {
  constructor(private s: Sql) { shape(s, "roles", [["CREATE TABLE roles (id TEXT PRIMARY KEY, name TEXT NOT NULL, areas TEXT NOT NULL)", "CREATE TABLE role_of (person TEXT PRIMARY KEY, role TEXT NOT NULL, only_at TEXT NOT NULL DEFAULT '[]')"]]); }
  all(): Role[] { return [...READY.map((r) => ({ id: r.id, name: "", areas: [...r.areas], ready: true })), ...this.s.all<{ id: string; name: string; areas: string }>("SELECT id, name, areas FROM roles ORDER BY name, id").map((r) => ({ id: r.id, name: r.name, areas: JSON.parse(r.areas) as Area[], ready: false }))]; }
  save(id: string, name: string, areas: string[]): void { const l = AREAS.filter((a) => areas.includes(a)); need(/^[a-z0-9]{4,40}$/.test(id), "id_wrong", id); need(name.trim(), "name_missing"); need(l.length, "role_empty"); this.s.run("INSERT INTO roles (id, name, areas) VALUES (?, ?, ?) ON CONFLICT (id) DO UPDATE SET name = excluded.name, areas = excluded.areas", id, name.trim().slice(0, 80), JSON.stringify(l)); }
  drop(id: string): void { need(!one(this.s, "SELECT 1 FROM role_of WHERE role = ?", id), "role_used", id); this.s.run("DELETE FROM roles WHERE id = ?", id); }
  give(person: string, role: string, only: string[]): void { if (!role) { this.s.run("DELETE FROM role_of WHERE person = ?", person); return; } need(this.all().some((r) => r.id === role), "role_unknown", role); this.s.run("INSERT INTO role_of (person, role, only_at) VALUES (?, ?, ?) ON CONFLICT (person) DO UPDATE SET role = excluded.role, only_at = excluded.only_at", person, role, JSON.stringify([...new Set(only.map(asciiDomain))])); }
  given(): { person: string; role: string; only: string[] }[] { return this.s.all<{ person: string; role: string; only_at: string }>("SELECT person, role, only_at FROM role_of ORDER BY person").map((r) => ({ person: r.person, role: r.role, only: JSON.parse(r.only_at) as string[] })); }
  of(person: string): { role: Role; only: string[] } | null { const g = one<{ role: string; only_at: string }>(this.s, "SELECT role, only_at FROM role_of WHERE person = ?", person), role = g && this.all().find((r) => r.id === g.role); return g && role ? { role, only: JSON.parse(g.only_at) as string[] } : null; }
}
/** Whether everything a call touches lies in the offices a role is limited to. */
export const inside = (only: string[], domains: string[]): boolean => only.length === 0 || domains.length > 0 && domains.every((d) => only.includes(d));
export const domainIn = (a: string): string => a.includes("@") ? domainOf(a) : asciiDomain(a);
