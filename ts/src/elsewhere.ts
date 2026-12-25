/** Continue with LynkOmni on a developer's page: what an app registers to sign people in (build section 11; the same rules as core/elsewhere.py and
 *  identity/elsewhere.py, shared cases in contract/vectors/elsewhere.v1.json). */
import { ELSEWHERE } from "./elsewhere.generated.js";
import { devEndpointProblem } from "./devrules.js";

export type ElFact = keyof typeof ELSEWHERE.facts;
export type ElWant = "needs" | "wants" | "off";
/** The facts an app may ask for beside its own number for the person. */
export const EL_FACTS = (Object.keys(ELSEWHERE.facts) as ElFact[]).filter((f) => f !== "openid");
export interface ElSetup { redirects: string[]; purpose: string; facts: Record<string, ElWant>; server: boolean; signOut: string; company: string; work: "person" | "either" | "work"; stay: boolean; /** The name of an older app that only knows SAML; empty for every other. */ entity?: string; /** Signed the older way for a library that only knows RS256 (identity/elsewhere.py set_alg). */ older?: boolean }

/** May an app be answered at this address? A developer's own computer only for the app's own team. */
export function elRedirectOk(url: string, team: boolean): boolean {
  if (url.length > 500 || !/^[!-~]+$/.test(url) || /[\\*]/.test(url)) return false;
  return (team && /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?(\/[^#]*)?$/.test(url)) || devEndpointProblem(url) === null;
}
/** What is wrong with a setup, or null: the addresses, the reason, or the address told of a sign-out. */
export function elProblem(s: ElSetup): "back" | "why" | "out" | "entity" | null {
  if (s.entity !== undefined && (!/^\S{4,1000}$/.test(s.entity) || s.redirects.length !== 1)) return "entity";
  if (!s.redirects.length || s.redirects.length > ELSEWHERE.limits.redirects || !s.redirects.every((u) => elRedirectOk(u, true))) return "back";
  const n = [...s.purpose.trim()].length; if (n < 10 || n > 200) return "why";
  return s.signOut && devEndpointProblem(s.signOut) !== null ? "out" : null;
}
/** The address the app sends the browser to. State and code_challenge are made new for each sign-in by the app's own library. */
export function elLink(app: string, s: ElSetup): string {
  const q = new URLSearchParams({ client_id: app, response_type: "code", redirect_uri: s.redirects[0] ?? "", scope: ["openid", ...EL_FACTS.filter((f) => s.facts[f] === "needs" || s.facts[f] === "wants"), ...(s.stay ? ["offline_access"] : [])].join(" "), code_challenge_method: "S256" });
  return `${ELSEWHERE.issuer}/authorize?${q.toString()}&state=NEW_EACH_TIME&code_challenge=NEW_EACH_TIME`;
}
/** What is still to do before everyone can sign in: each point, whether it is done and whether it must be (core/elsewhere.py check). */
export type ElCheck = keyof typeof ELSEWHERE.checks;
export const elCheck = (x: Partial<Record<ElCheck, boolean>>): { id: ElCheck; done: boolean; must: boolean }[] => (Object.keys(ELSEWHERE.checks) as ElCheck[]).map((id) => ({ id, done: !!x[id], must: ELSEWHERE.checks[id] }));
/** The made-up people of the practice place, and what each gives (core/elsewhere.py sample). */
export type ElSample = keyof typeof ELSEWHERE.practice.people;
export const EL_SAMPLES = Object.keys(ELSEWHERE.practice.people) as ElSample[];
export function elSample(who: ElSample, asked: readonly string[]): Record<string, unknown> {
  const p = ELSEWHERE.practice.people[who] as { email?: string }, v: Record<string, unknown> = { ...ELSEWHERE.practice.facts, ...(p.email ? { email: p.email } : {}) }, out: Record<string, unknown> = { sub: `practice-${who}` };
  for (const f of asked) { if (f !== "openid" && f in v) out[ELSEWHERE.facts[f as ElFact].claims[0]] = v[f]; if (f === "email") out["email_verified"] = true; }
  return out;
}
export const elAsked = (s: ElSetup): string[] => ["openid", ...EL_FACTS.filter((f) => s.facts[f] === "needs" || s.facts[f] === "wants")];
/** The hosts whose owner must be proved: every address but a developer's own computer. */
export const elHosts = (s: ElSetup): string[] => [...new Set(s.redirects.filter((u) => u.startsWith("https:")).map((u) => new URL(u).hostname))].sort();
/** One sign-in by a sample person, as the app reads it: the refusal, or what the signed answer says. */
export function elPractise(app: string, s: ElSetup, who: ElSample, at: number): Record<string, unknown> {
  if (ELSEWHERE.practice.people[who].does === "no") return { error: "access_denied", iss: ELSEWHERE.practice.issuer };
  return { iss: ELSEWHERE.practice.issuer, aud: app, iat: at, exp: at + ELSEWHERE.limits.id_token_s, ...elSample(who, elAsked(s)) };
}
/** What the app hears later from a sample person who stops it or locks the account, or null. */
export function elLater(app: string, who: ElSample, at: number): Record<string, unknown> | null {
  const does = ELSEWHERE.practice.people[who].does, kind = does === "stops" ? "sharing-stopped" : does === "locks" ? "session-revoked" : null; if (!kind) return null;
  return { iss: ELSEWHERE.practice.issuer, aud: app, iat: at, sub_id: { format: "iss_sub", iss: ELSEWHERE.practice.issuer, sub: `practice-${who}` }, events: { [["https:", "", ELSEWHERE.signals[kind]].join("/")]: { event_timestamp: at, ...(kind === "sharing-stopped" ? { delete_request: "sample" } : {}) } } };
}
