// Partner Hub Connect (PROVIDER DIRECTORY UPDATE, master blueprint 105; build table 105.7): the staff screen at
// staff.lynkomni.com/partner-hub/connect that connects a provider to a slot in a country. The steps are the same as
// services/partner_connections.py (the reference); contract/vectors/partnerhub.v1.json decides when they disagree
// (python3 tools/partnerhub_vectors.py). Keys go to the secret store at once: this part keeps only their references and
// never shows or returns a key. Only partner managers, security reviewers and the owner act; every step is audited.

export interface HubRules { steps: string[]; roles: string[]; routes: string[]; gap_reasons: string[]; sandbox: string[]; cost: string[]; codes: string[] }

/** One provider as the screen needs it (from providers/directory.v1.json through web/emulators/build_data.py). */
export interface HubProvider {
  id: string; name: string; slots: string[]; countries: number; route: string; sandbox: string; cost: string;
  signup: string | null; docs: string; connector: string | null; keys: string[]; ask: string[];
}
/** For one slot: which countries each ordered list of providers covers (positions in providers, widest coverage first, joined by
 *  "."), else "A<n>" (the country's authority n) or "G:<reason>" (a gap and its reason). Countries are two-letter codes run together. */
export interface HubSlot { id: string; name: string; who_pays: string; needs: string[]; cells: Record<string, string> }
export interface HubData { providers: HubProvider[]; slots: HubSlot[]; authorities: string[]; tally: Record<string, number> }

export type Found = { kind: "providers"; providers: HubProvider[] } | { kind: "authority"; name: string } | { kind: "gap"; reason: string } | { kind: "none" };

/** The value for one country in a slot's packed cells. */
function cellOf(s: HubSlot, country: string): string | null {
  const c = country.toUpperCase();
  for (const [v, codes] of Object.entries(s.cells)) for (let i = 0; i < codes.length; i += 2) if (codes.slice(i, i + 2) === c) return v;
  return null;
}
/** The countries a slot applies to, in code order. */
export function slotCountries(s: HubSlot): string[] {
  const out: string[] = [];
  for (const codes of Object.values(s.cells)) for (let i = 0; i < codes.length; i += 2) out.push(codes.slice(i, i + 2));
  return out.sort();
}

/** What the directory says for a slot in a country: providers widest coverage first, else the country's authority, else why. */
export function find(data: HubData, slot: string, country: string): Found {
  const s = data.slots.find((x) => x.id === slot);
  const cell = s ? cellOf(s, country) : null;
  if (cell === null) return { kind: "none" };                  // the slot does not apply in this country
  if (cell.startsWith("A")) return { kind: "authority", name: data.authorities[Number(cell.slice(1))] ?? "" };
  if (cell.startsWith("G:")) return { kind: "gap", reason: cell.slice(2) };
  return { kind: "providers", providers: cell.split(".").map((i) => data.providers[Number(i)]).filter((p): p is HubProvider => !!p) };
}

/** The ready request to send to a provider, the same words as providers/directory.py request_pack: in English, the language of
 *  business with providers; it never carries a key, a person's name or a price. */
/** Who asks: the registered company and its product (providers/directory.v1.json requester; owner, 2026-12-01). */
export const REQUESTER = { company: "CruxOmni Group", product: "LynkOmni" } as const;
export function requestMessage(p: HubProvider, s: HubSlot, country: string): { asks: string[]; message: string } {
  const asks = [...new Set([...p.ask, ...s.needs])];
  const c = country.toUpperCase(), { company, product } = REQUESTER;
  const message = [`Subject: ${company} integration request: ${product} with ${p.name} for ${s.name} (${c})`, "",
    `${company} would like to connect its product ${product} to ${p.name} for ${s.name} in ${c}.`, "Please share:", ...asks.map((a) => `- ${a}`), "",
    `${company} can provide its company registration, the licences held by its partners, a security questionnaire and its webhook addresses.`].join("\n");
  return { asks, message };
}

export type Env = "test" | "live";
export interface Conn {
  id: number; provider: string; slot: string; country: string; step: string; refs: Partial<Record<Env, Record<string, string>>>;
  testOk: boolean; liveOk: boolean; contractRef: string | null; approvals: string[];
}
export interface AuditLine { conn: number; staff: string; action: string; detail: string; at: number }
export type HubResult = Record<string, unknown>;

/** Where a key lives in the secret store (providers/connect.py secret_ref). Records keep this, never the key. */
export const secretRef = (provider: string, env: Env, name: string, country?: string): string =>
  `secret://providers/${country ? `${provider}/${country}` : provider}/${env}/${name}`;

/** The connection steps, the same as services/partner_connections.py. Refusals come back as { error: code }. */
export class HubConnections {
  conns: Conn[] = [];
  log: AuditLine[] = [];
  private next = 1;
  /** Is a needed paper of this connection still missing? The page sets it from ts/src/partnerwatch.ts. */
  lacking: ((id: number) => boolean) | null = null;
  constructor(readonly R: HubRules, readonly providers: (id: string) => HubProvider | undefined, readonly clock: () => number = () => Date.now()) {}

  private audit(conn: number, staff: string, action: string, detail = ""): void { this.log.push({ conn, staff, action, detail, at: this.clock() }); }
  private allowed(staff: string, role: string): boolean { return !!staff && this.R.roles.includes(role); }
  get(id: number): Conn | undefined { return this.conns.find((c) => c.id === id); }

  start(staff: string, role: string, provider: string, slot: string, country: string): HubResult {
    if (!this.allowed(staff, role)) return { error: "not_staff" };
    const p = this.providers(provider);
    if (!p || !p.slots.includes(slot)) return { error: "not_provided" };
    const c: Conn = { id: this.next++, provider, slot, country: country.toUpperCase(), step: "requested", refs: {}, testOk: false, liveOk: false, contractRef: null, approvals: [] };
    this.conns.push(c);
    this.audit(c.id, staff, "start", `${provider} ${slot} ${c.country}`);
    return { connection: c.id, step: "requested", keys_needed: p.connector ? [...p.keys] : [] };
  }

  /** Each value goes to the secret store at once (here: dropped on the spot); only its reference is kept. */
  addKeys(staff: string, role: string, id: number, env: Env, values: Record<string, string>): HubResult {
    if (!this.allowed(staff, role)) return { error: "not_staff" };
    const c = this.get(id); if (!c) return { error: "no_connection" };
    if (c.step === "unplugged") return { error: "unplugged" };
    const p = this.providers(c.provider);
    const allowed = p?.connector ? new Set(p.keys) : null;
    const refs = { ...(c.refs[env] ?? {}) };
    for (const [name, value] of Object.entries(values)) {
      if (allowed && !allowed.has(name)) return { error: "unknown_key" };
      if (!value) return { error: "empty_key" };
      refs[name] = secretRef(c.provider, env, name, c.country);
    }
    c.refs[env] = refs;
    c.liveOk = c.liveOk && env !== "live";
    if (c.step === "requested") c.step = "keys_added";
    this.audit(id, staff, "add_keys", `${env}: ${Object.keys(values).sort().join(", ")}`);
    return { step: c.step, keys: Object.keys(refs).sort() };
  }

  /** The ready-made connector's harmless test call; answer is what the provider's environment said. */
  test(staff: string, role: string, id: number, env: Env, answer: { ok: boolean; detail: string }): HubResult {
    if (!this.allowed(staff, role)) return { error: "not_staff" };
    const c = this.get(id); if (!c) return { error: "no_connection" };
    const p = this.providers(c.provider);
    if (!p?.connector) { this.audit(id, staff, "test", "no ready-made connector yet"); return { ok: false, detail: "needs_connector" }; }
    const refs = c.refs[env] ?? {};
    const missing = p.keys.filter((n) => !(n in refs));
    if (missing.length) return { ok: false, detail: "keys_missing", missing };
    if (env === "test" && answer.ok) { c.testOk = true; if (c.step === "requested" || c.step === "keys_added") c.step = "test_passed"; }
    if (env === "live") c.liveOk = answer.ok;
    this.audit(id, staff, "test", `${env}: ${answer.detail}`);
    return { ok: answer.ok, detail: answer.detail };
  }

  contract(staff: string, role: string, id: number, ref: string): HubResult {
    if (!this.allowed(staff, role)) return { error: "not_staff" };
    const c = this.get(id); if (!c) return { error: "no_connection" };
    if (!c.testOk) return { error: "test_first" };
    if (!ref) return { error: "contract_ref_missing" };
    c.contractRef = ref; c.step = "contract_signed"; c.approvals = [];
    this.audit(id, staff, "contract", ref);
    return { step: "contract_signed" };
  }

  /** Two different people approve going live; the live keys must have passed their own test. */
  approve(staff: string, role: string, id: number): HubResult {
    if (!this.allowed(staff, role)) return { error: "not_staff" };
    const c = this.get(id); if (!c) return { error: "no_connection" };
    if (c.step !== "contract_signed") return { error: "contract_first" };
    if (!c.liveOk) return { error: "live_test_first" };
    if (this.lacking?.(id)) return { error: "papers_first" };
    if (c.approvals.includes(staff)) return { error: "same_person" };
    c.approvals = [...c.approvals, staff];
    c.step = c.approvals.length >= 2 ? "live" : "contract_signed";
    this.audit(id, staff, "approve", c.step);
    return { step: c.step, approvals: c.approvals.length };
  }

  /** Revokes the keys and ends the connection; requests already sent are finished by the provider. */
  unplug(staff: string, role: string, id: number, reason: string): HubResult {
    if (!this.allowed(staff, role)) return { error: "not_staff" };
    if (!reason) return { error: "reason_missing" };
    const c = this.get(id); if (!c) return { error: "no_connection" };
    const revoked = Object.values(c.refs).reduce((n, r) => n + Object.keys(r ?? {}).length, 0);
    c.step = "unplugged"; c.liveOk = false; c.refs = {};
    this.audit(id, staff, "unplug", reason);
    return { step: "unplugged", revoked };
  }

  isLive(slot: string, country: string): boolean { return this.conns.some((c) => c.slot === slot && c.country === country && c.step === "live"); }

  /** What the screen shows: never a key, only which keys are added. */
  view(id: number) {
    const c = this.get(id); if (!c) return null;
    const keys: Record<string, string[]> = {};
    for (const [env, r] of Object.entries(c.refs)) keys[env] = Object.keys(r ?? {}).sort();
    return { step: c.step, keys, test_ok: c.testOk, live_ok: c.liveOk, contract: !!c.contractRef, approvals: c.approvals.length };
  }
  auditOf(id: number): AuditLine[] { return this.log.filter((l) => l.conn === id); }
}

/** Where each of the screen's seven parts stands for a connection: done, now (the next thing to do) or later. */
export type Part = "find" | "request" | "keys" | "test" | "contract" | "approve" | "live";
export const PARTS: readonly Part[] = ["find", "request", "keys", "test", "contract", "approve", "live"];
export function partsOf(c: Conn | undefined): Record<Part, "done" | "now" | "later"> {
  const out = Object.fromEntries(PARTS.map((p) => [p, "later"])) as Record<Part, "done" | "now" | "later">;
  if (!c) { out.find = "now"; return out; }
  out.find = "done"; out.request = "done";
  const testKeys = Object.keys(c.refs.test ?? {}).length > 0;
  out.keys = testKeys ? "done" : "now";
  out.test = c.testOk ? "done" : testKeys ? "now" : "later";
  out.contract = c.contractRef ? "done" : c.testOk ? "now" : "later";
  out.approve = c.step === "live" || c.step === "unplugged" ? "done" : c.contractRef ? "now" : "later";
  out.live = c.step === "live" ? "now" : c.step === "unplugged" ? "done" : "later";
  return out;
}
