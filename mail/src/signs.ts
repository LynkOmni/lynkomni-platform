/** Another company signature for a domain, a team, a country or a language. The rules are tried from the top, and the first that fits counts. */
import { MailError } from "./wrong.js"; import type { Sql } from "./store.js"; import { TOLD } from "./language.js";
export const SIGN_STEP = ["CREATE TABLE sign_rules (place INTEGER PRIMARY KEY, master TEXT NOT NULL, domain TEXT NOT NULL, team TEXT NOT NULL, land TEXT NOT NULL, language TEXT NOT NULL)", "ALTER TABLE people ADD COLUMN land TEXT NOT NULL DEFAULT ''"];
/** An empty part fits everybody. */
export interface SignRule { master: string; /** The domain the email goes out from. */ domain: string; /** Whoever is in this group address. */ team: string; /** Where the sender works: two letters. */ land: string; /** What the email is written in. */ language: string }
export interface Signing { domain: string; teams: string[]; land: string; language: string }
const PARTS = ["domain", "team", "land", "language"] as const;
export const landOk = (x: string): boolean => /^[A-Z]{2}$/.test(x);
export class SignRules {
  constructor(private s: Sql) {}
  all(): SignRule[] { return this.s.all<SignRule>("SELECT master, domain, team, land, language FROM sign_rules ORDER BY place").map((r) => ({ ...r })); }
  /** The whole list at once, in its order. `there` knows the masters, domains and groups of the company. */
  set(l: SignRule[], there: { masters: string[]; domains: string[]; teams: string[] }): void {
    const need = (ok: unknown, code: string, x = ""): void => { if (!ok) throw new MailError(code, x); }; need(Array.isArray(l) && l.length <= 200, "sign_rules_full", "200"); const seen = new Set<string>(), rows = l.map((r) => {
      const o: SignRule = { master: String(r?.master ?? ""), domain: String(r?.domain ?? "").toLowerCase(), team: String(r?.team ?? ""), land: String(r?.land ?? "").toUpperCase(), language: String(r?.language ?? "").toLowerCase() };
      need(there.masters.includes(o.master), "master_unknown", o.master); need(PARTS.some((k) => o[k]), "sign_rule_empty"); need(!o.domain || there.domains.includes(o.domain), "domain_unknown", o.domain); need(!o.team || there.teams.includes(o.team), "team_unknown", o.team); need(!o.land || landOk(o.land), "land_unknown", o.land); need(!o.language || TOLD.includes(o.language), "language_unknown", o.language);
      const key = PARTS.map((k) => o[k]).join("|"); need(!seen.has(key), "sign_rule_twice"); seen.add(key); return o; });
    this.s.tx(() => { this.s.run("DELETE FROM sign_rules"); rows.forEach((o, i) => this.s.run("INSERT INTO sign_rules (place, master, domain, team, land, language) VALUES (?, ?, ?, ?, ?, ?)", i, o.master, o.domain, o.team, o.land, o.language)); });
  }
  /** Something the rules name is gone, and with it the rules that name it: a rule must never widen by itself. */
  gone(what: "master" | "domain" | "team", id: string): void { this.s.run(`DELETE FROM sign_rules WHERE ${what} = ?`, id); }
  fits(x: Signing): string | null { return this.all().find((r) => (!r.domain || r.domain === x.domain) && (!r.team || x.teams.includes(r.team)) && (!r.land || r.land === x.land) && (!r.language || r.language === x.language))?.master ?? null; }
}
