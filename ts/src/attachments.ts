/** The attachment engine (ATTACH UPDATE, master blueprint 94; build section 6): the TypeScript port of core/attachments.py, checked
 *  against contract/vectors/attachments.v1.json. The register travels in ts/src/attachments.generated.ts (python3
 *  tools/attachment_vectors.py). Pure rules: the + menu a person sees, what a file is by its bytes, whether it may go, how it travels in
 *  pieces, its badges, whether it was sent before, its versions, and when a request for files is done. */

export type AtPolicyStep = "allow" | "warn" | "hold" | "refuse";
export type AtResult = "safe" | "warned" | "held" | "refused";
export type AtPlace = "business" | "storefront" | "support";
export type AtRole = "person" | "staff";
export interface AtItem { id: string; group: string; icon: string; sends: string; places: AtPlace[]; roles: AtRole[]; build_section: string; offline: "queued" | "works" | "waits" | "not_offered"; needs?: string; many?: boolean; consent?: boolean; partner?: boolean }
export interface AttachmentRegister {
  bar: { left: string[]; right: string[]; small: string[] }; groups: string[]; places: Record<AtPlace, string>; roles: AtRole[]; items: AtItem[];
  families: { id: string; band: string; ext: string[] }[]; signatures: [string, string, number][]; programs: string[]; holds: Record<string, string[]>;
  risky: { macros: string[]; active: string[]; archive: string[] }; policy: { macros: AtPolicyStep; active: AtPolicyStep; archive: AtPolicyStep; rule: string };
  limits_mb: { person: number; staff: Record<string, number> }; upload: { piece_kb: number; parallel: number; tries: number; wait_s: number[]; quality: string[]; wifi_only_over_mb: number };
  album_max: number; badges: Record<string, string>; ends_soon_days: number; requests: { max_items: number; remind_days: number[]; templates: Record<string, string[]>; link_days: number };
  context: { device_details: string[]; this_screen: string[]; pick_payment: string[]; max_letters: number; max_errors: number }; secrets: { refuse: string[]; ask: string[]; read_mb: number };
}
const AT_STRICT: readonly AtPolicyStep[] = ["allow", "warn", "hold", "refuse"];
const AT_JUDGED: Readonly<Record<AtPolicyStep, AtResult>> = { allow: "safe", warn: "warned", hold: "held", refuse: "refused" };
const AT_MB = 1024 * 1024;
const AT_ANY = ["raw", "ai", "stl", "tar", "mobi", "aac"];      // kinds with no signature of their own

/** The + menu for a place and a role, in the register's group order; the view sorts each group A to Z in the reader's language. */
export function attachMenu(R: AttachmentRegister, o: { place: AtPlace; role: AtRole; online: boolean; built: readonly string[]; has: readonly string[] }): { id: string; group: string; state: "ready" | "waits" }[] {
  return R.groups.flatMap((g) => R.items.filter((i) => i.group === g && i.places.includes(o.place) && i.roles.includes(o.role) && o.built.includes(i.build_section)
    && (!i.needs || o.has.includes(i.needs)) && (o.online || i.offline !== "not_offered"))
    .map((i) => ({ id: i.id, group: g, state: o.online || i.offline === "queued" || i.offline === "works" ? "ready" as const : "waits" as const })));
}
/** The last ending of a name in small letters, or "". */
export function fileExt(name: string): string {
  const base = (name.replace(/\\/g, "/").split("/").pop() ?? "").replace(/[. ]+$/, ""), i = base.lastIndexOf(".");
  return i > 0 ? base.slice(i + 1).toLowerCase() : "";
}
export const fileFamily = (R: AttachmentRegister, name: string): string => R.families.find((f) => f.ext.includes(fileExt(name)))?.id ?? "unknown";
/** What a file's picture shows: its family, its band and the short name printed on it. */
export function fileTile(R: AttachmentRegister, name: string): { family: string; band: string; short: string } {
  const family = fileFamily(R, name);
  return { family, band: R.families.find((f) => f.id === family)!.band, short: family === "unknown" ? "FILE" : fileExt(name).toUpperCase().slice(0, 5) };
}
/** What the first bytes say: "program", a kind of the register, "text", or null. */
export function kindOfBytes(R: AttachmentRegister, head: Uint8Array): string | null {
  const h = head.subarray(0, 64), x = Array.from(h, (b) => b.toString(16).padStart(2, "0")).join("");
  const hit = R.signatures.find(([, sig, at]) => x.slice(at * 2, at * 2 + sig.length) === sig);
  if (hit) return hit[0];
  if (R.programs.some((p) => x.startsWith(p))) return "program";
  if (!h.length) return null;
  if (x.startsWith("fffe") || x.startsWith("feff")) return "text";
  return h.some((b) => (b < 32 && b !== 9 && b !== 10 && b !== 13) || b === 127) ? null : "text";
}
/** The rules in force: LynkOmni's own, or the business's where it is stricter. */
export function attachPolicy(R: AttachmentRegister, own: Partial<Record<"macros" | "active" | "archive", string>> | null = null): Record<"macros" | "active" | "archive", AtPolicyStep> {
  const base = { macros: R.policy.macros, active: R.policy.active, archive: R.policy.archive };
  for (const k of ["macros", "active", "archive"] as const) { const v = AT_STRICT.indexOf((own?.[k] ?? "") as AtPolicyStep); if (v > AT_STRICT.indexOf(base[k])) base[k] = AT_STRICT[v]!; }
  return base;
}
export const attachLimitMb = (R: AttachmentRegister, role: AtRole, tier: string | null = null): number => (role === "staff" ? R.limits_mb.staff[tier ?? "free"]! : R.limits_mb.person);
/** Whether a file may go, with the first reason that applies, strictest first (core/checks.py attachment.scan says what it means). */
export function judgeFile(R: AttachmentRegister, name: string, head: Uint8Array, size: number, limitMb: number, own: Partial<Record<"macros" | "active" | "archive", string>> | null = null): { result: AtResult; why: string | null } {
  const by = (step: AtPolicyStep, why: string): { result: AtResult; why: string | null } => ({ result: AT_JUDGED[step], why: step === "allow" ? null : why });
  if (size <= 0) return { result: "refused", why: "empty" };
  const k = kindOfBytes(R, head), e = fileExt(name), p = attachPolicy(R, own), known = Object.values(R.holds).some((v) => v.includes(e));
  if (k === "program" && !(R.risky.active.includes(e) && head[0] === 0x23 && head[1] === 0x21)) return { result: "refused", why: "program" };
  if (fileFamily(R, name) === "app") return { result: "refused", why: "program" };
  if (known && k !== null && R.holds[k] && !R.holds[k]!.includes(e)) return { result: "held", why: "mismatch" };
  if (known && k === null && !AT_ANY.includes(e)) return { result: "held", why: "mismatch" };
  if (R.risky.macros.includes(e)) return by(p.macros, "macros");
  if (size > limitMb * AT_MB) return { result: "refused", why: "too_big" };
  if (R.risky.active.includes(e)) return by(p.active, "active");
  if (R.risky.archive.includes(e)) return by(p.archive, "archive");
  return { result: "safe", why: null };
}
export const attachPieces = (R: AttachmentRegister, size: number): number => Math.max(1, Math.ceil(size / (R.upload.piece_kb * 1024)));
/** Where an upload stands: the next pieces, the whole percent, done, and the wait after failed tries (null: a person taps Retry). */
export function uploadState(R: AttachmentRegister, size: number, got: readonly number[], failed = 0): { pieces: number; next: number[]; percent: number; done: boolean; wait_s: number | null } {
  const n = attachPieces(R, size), have = new Set(got.filter((g) => g >= 0 && g < n)), next: number[] = [];
  for (let i = 0; i < n && next.length < R.upload.parallel; i++) if (!have.has(i)) next.push(i);
  const stop = failed >= R.upload.tries;
  return { pieces: n, next: stop ? [] : next, percent: Math.floor((have.size * 100) / n), done: next.length === 0, wait_s: stop ? null : failed ? R.upload.wait_s[failed - 1]! : 0 };
}
export const asksWifi = (R: AttachmentRegister, size: number, wifi: boolean, chosen: boolean): boolean => chosen && !wifi && size > R.upload.wifi_only_over_mb * AT_MB;
export interface AtFile { uploading?: boolean; result?: AtResult; scan?: string; view_only?: boolean; no_download?: boolean; until?: number; signed?: boolean; sealed?: boolean; kept_offline?: boolean; version?: number; replaced?: boolean }
/** The badges a file carries, in the register's order. today and until are whole days since 1970. */
export function fileBadges(R: AttachmentRegister, f: AtFile, today: number): string[] {
  const on: Record<string, boolean | undefined> = { uploading: f.uploading, held: f.result === "held", safe: (f.result === "safe" || f.result === "warned") && !f.uploading && f.scan !== "not_scanned", view_only: f.view_only, no_download: f.no_download,
    ends_soon: f.until !== undefined && f.until - today >= 0 && f.until - today <= R.ends_soon_days, signed: f.signed, sealed: f.sealed, kept_offline: f.kept_offline, new_version: (f.version ?? 1) > 1 && !f.replaced, replaced: f.replaced };
  return Object.keys(R.badges).filter((b) => on[b]);
}
/** The newest earlier sending of the very same file in this conversation, or null. */
export function sentBefore(sha256: string, sent: readonly { sha256: string; at: number }[]): number | null {
  const hits = sent.filter((s) => s.sha256 === sha256).map((s) => s.at); return hits.length ? Math.max(...hits) : null;
}
/** Files of one conversation with new versions in their place; a file is replaced once, and a chain never goes round. */
export function fileVersions(files: readonly { id: string; replaces?: string }[]): { id: string; version: number; replaced: boolean }[] {
  const by = new Map(files.map((f) => [f.id, f])), nxt = new Set<string>();
  for (const f of files) if (f.replaces !== undefined) { if (!by.has(f.replaces) || nxt.has(f.replaces) || f.replaces === f.id) throw new Error("a new version replaces one file of this conversation, once"); nxt.add(f.replaces); }
  return files.map((f) => {
    let n = 1, cur = f; const seen = new Set([f.id]);
    while (cur.replaces !== undefined) { cur = by.get(cur.replaces)!; if (seen.has(cur.id)) throw new Error("versions never go round"); seen.add(cur.id); n += 1; }
    return { id: f.id, version: n, replaced: nxt.has(f.id) };
  });
}
export interface AtRequest { needs: readonly string[]; got: Readonly<Record<string, AtResult>>; asked: number; today: number; until?: number | null; cancelled?: boolean }
/** Where a request for files stands: a thing counts only when its file passed its check; a refused one is asked for again. */
export function fileRequestState(R: AttachmentRegister, r: AtRequest): { state: "asked" | "partly" | "looking" | "done" | "ended" | "cancelled"; left: string[]; again: string[]; remind: boolean } {
  if (!r.needs.length || r.needs.length > R.requests.max_items || new Set(r.needs).size !== r.needs.length) throw new Error("a request names one to ten different things");
  const left = r.needs.filter((n) => !["safe", "warned", "held"].includes(r.got[n] ?? "")), again = left.filter((n) => r.got[n] === "refused");
  const state = r.cancelled ? "cancelled" : !left.length ? (r.needs.some((n) => r.got[n] === "held") ? "looking" : "done") : r.until !== undefined && r.until !== null && r.today >= r.until ? "ended" : left.length < r.needs.length ? "partly" : "asked";
  return { state, left, again, remind: (state === "asked" || state === "partly") && R.requests.remind_days.includes(r.today - r.asked) };
}
/** Why these facts may not go with a request to LynkSupport, or an empty list. */
export function contextProblems(R: AttachmentRegister, kind: string, facts: Readonly<Record<string, unknown>>, consent = false): string[] {
  if (kind !== "device_details" && kind !== "this_screen" && kind !== "pick_payment") return ["kind"];
  const out: string[] = [], keys = Object.keys(facts).sort();
  if (!keys.length) out.push("empty");
  if (R.items.find((i) => i.id === kind)!.consent && !consent) out.push("consent");
  for (const k of keys) {
    const v = facts[k];
    if (!R.context[kind].includes(k)) { out.push(k); continue; }
    if (k === "errors") { if (!Array.isArray(v) || v.length > R.context.max_errors || !v.every((x) => typeof x === "string" && /^[A-Z0-9_-]{1,24}$/.test(x))) out.push(k); }
    else if (typeof v !== "string" || !v.length || [...v].length > R.context.max_letters || !/^[^<>{}\\?&=]+$/.test(v) || (v.replace(/[^0-9]/g, "").length >= 13 && k !== "record" && k !== "payment") || (k === "address" && !/^[a-z0-9./_-]{1,80}$/.test(v))) out.push(k);
  }
  return out;
}
/** What a card number found in this file means: refuse it, ask the sender, or null when the file is not read as text. */
export const secretRule = (R: AttachmentRegister, name: string): "refuse" | "ask" | null => { const e = fileExt(name); return R.secrets.refuse.includes(e) ? "refuse" : R.secrets.ask.includes(e) ? "ask" : null; };
