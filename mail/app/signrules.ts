/** Rules for the company's signatures: another design for a domain, a group, a country or a language. What they say and the lists to choose from. */
import { esc } from "./app.js"; import type { Word } from "./words.js"; import type { SignRule } from "../src/signs.js"; import { TOLD } from "../src/language.js";
type T = (w: Word, x?: Record<string, string | number>) => string;
const lang = (): string => document.documentElement.lang || "en";
const named = (kind: "region" | "language", code: string): string => { try { return new Intl.DisplayNames([lang(), "en"], { type: kind }).of(code) ?? code; } catch { return code; } };
export const landName = (code: string): string => named("region", code); export const languageName = (code: string): string => { const n = named("language", code); return n.charAt(0).toLocaleUpperCase(lang()) + n.slice(1); };
/** Two letters that name no country of today: groups of countries, places that are gone, and codes for tests. */
const NONE = new Set(["AC", "AN", "BU", "CP", "CQ", "CS", "CT", "DD", "DG", "DY", "EA", "EU", "EZ", "FQ", "FX", "HV", "IC", "JT", "MI", "NH", "NQ", "NT", "PC", "PU", "PZ", "QO", "QU", "RH", "SU", "TA", "TP", "UK", "UN", "VD", "WK", "XA", "XB", "YD", "YU", "ZR", "ZZ"]); let lands: [string, string][] = [];
export function landList(): [string, string][] { if (!lands.length) { const l: [string, string][] = []; for (let a = 65; a < 91; a++) for (let b = 65; b < 91; b++) { const c = String.fromCharCode(a, b); if (NONE.has(c)) continue; const n = landName(c); if (n !== c) l.push([c, n]); } lands = l.sort((x, y) => x[1].localeCompare(y[1])); } return lands; }
export const languageList = (): [string, string][] => TOLD.map((c): [string, string] => [c, languageName(c)]).sort((a, b) => a[1].localeCompare(b[1]));
/** What a rule asks for, in one line. */
export const ruleSays = (t: T, r: SignRule, team: string): string => [r.domain && t("sr_from", { x: esc(r.domain) }), r.team && t("sr_in", { x: esc(team) }), r.land && t("sr_works", { x: esc(landName(r.land)) }), r.language && t("sr_written", { x: esc(languageName(r.language)) })].filter(Boolean).join(", ");
export type { SignRule };
