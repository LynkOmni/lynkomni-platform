/** A made-up group for the tests: a company with two products, each with its own domain, and a ladder that ends with one person. */
import type { Company, Registry, When } from "../src/company.js";
export const GROUP = "group";
export const PARTS = [
  { branch: "group", domain: "group.example", names: ["owner", "finance", "billing", "legal", "accounts", "security", "hello"] },
  { branch: "alpha", domain: "alpha.example", names: ["billing", "accounts", "support", "security", "partners", "hello"] },
  { branch: "beta", domain: "beta.example", names: ["billing", "accounts", "support", "security", "partners", "hello"] },
];
export const LADDER: { from: string; to: string; when: When }[] = [
  ...["finance", "security", "accounts", "legal"].map((n) => ({ from: `${n}@group.example`, to: "owner@group.example", when: "all" as const })), { from: "billing@group.example", to: "finance@group.example", when: "all" },
  ...["alpha.example", "beta.example"].flatMap((d) => [{ from: `billing@${d}`, to: "billing@group.example", when: "bills" as const }, { from: `accounts@${d}`, to: "accounts@group.example", when: "all" as const }, { from: `security@${d}`, to: "security@group.example", when: "all" as const }, { from: `partners@${d}`, to: "legal@group.example", when: "person" as const }]),
];
export const idOf = (address: string): string => { const [n, d] = address.split("@") as [string, string]; return `${d.split(".")[0]}-${n}`; };
export function setUp(reg: Registry, co: Company): void {
  for (const p of PARTS) { reg.take(p.domain, GROUP); co.addDomain(p.domain, p.branch); for (const n of p.names) co.addMailbox(idOf(`${n}@${p.domain}`), `${n}@${p.domain}`, `${p.branch} ${n}`, { kind: n === "owner" ? "person" : n === "support" ? "desk" : "shared", secret: n === "finance" }); }
  for (const s of LADDER) co.addStep(idOf(s.from), s.to, s.when);
}
