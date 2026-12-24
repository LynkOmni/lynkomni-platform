/** LynkDriver rules in TypeScript (port of core/drivers.py, proved by contract/vectors/drivers.v1.json): one pack for every kind of
 *  hardware, strongly enforced updates (security now, required in 3 days, normal in 7), and past the deadline the hardware pauses
 *  and its virtual device takes over, so a sale is never blocked. */
export interface DriverRelease { version: string; kind: "security" | "required" | "normal"; released_at: number }
export interface DriverKind { id: string; connections: string[]; virtual: string | null; certified_by?: string; no_stand_in?: string; standards?: string[]; file_instead: string | null }
export type DriverHwState = "connected" | "not_connected" | "needs_update" | "overdue" | "not_working";
export interface DriverIntakeRules { came_in: string[]; ladder_came_in: Record<string, string>; by_hand: { reasons: string[]; pin_kinds: string[]; pin_roles: string[]; never: string[] }; no_shortcut: Record<string, string>; touches: Record<string, string[] | string>; files: { max_bytes: number; types: Record<string, string[]>; photo_types: string[]; refused: string[]; states: string[] }; paper_forms: Record<string, string[] | string>; memory: { kinds: string[] }; fix: { steps: Record<string, string[]>; extra: Record<string, { after: string; conditions: string[]; kinds: string[] }> } }
export interface DriverRegister extends Partial<DriverIntakeRules> { pack: DriverRelease & { name: string; signed: string }; previous: DriverRelease[]; update_days: Record<string, number>; where: { online: string; offline: string }; kinds: DriverKind[]; roles: Record<string, { kind: string; ways: string[]; stand_in?: string }>; states: DriverHwState[]; ladder: string[]; speed_targets_ms: Record<string, number>; conditions: Record<string, { state: DriverHwState; warning: string | null; kinds?: string[]; connections?: string[] }>; stand_in_states: DriverHwState[]; future: { interface_version: number; retire_notice_months: number; never_dropped_while_used: boolean; new_kinds_by_register_only: boolean } }
export interface DriverState { state: "not_installed" | "current" | "available" | "overdue"; latest: string; deadline: number | null; kind?: string; hardware: "on" | "virtual" }
const DAY = 86400;
const ver = (s: string): number[] => s.split(".").map(Number);
const newer = (a: string, b: string): boolean => { const x = ver(a), y = ver(b); for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] ?? 0) - (y[i] ?? 0); if (d) return d > 0; } return false; };

export function driverReleases(r: DriverRegister): DriverRelease[] {
  return [...r.previous, { version: r.pack.version, kind: r.pack.kind, released_at: r.pack.released_at }].sort((a, b) => (newer(a.version, b.version) ? 1 : newer(b.version, a.version) ? -1 : 0));
}
export function driverState(r: DriverRegister, installed: string | null, now: number): DriverState {
  if (installed === null) return { state: "not_installed", latest: r.pack.version, deadline: null, hardware: "virtual" };
  const missing = driverReleases(r).filter((x) => newer(x.version, installed));
  if (!missing.length) return { state: "current", latest: r.pack.version, deadline: null, hardware: "on" };
  const due = (x: DriverRelease): number => x.released_at + (r.update_days[x.kind] ?? 0) * DAY;
  const first = missing.reduce((a, b) => (due(b) < due(a) ? b : a));
  const deadline = due(first);
  return now >= deadline ? { state: "overdue", latest: r.pack.version, deadline, kind: first.kind, hardware: "virtual" } : { state: "available", latest: r.pack.version, deadline, kind: first.kind, hardware: "on" };
}
export const needsInstall = (r: DriverRegister, kinds: string[], installed: string | null): string[] => (installed !== null ? [] : kinds.filter((k) => r.kinds.some((x) => x.id === k)));
export const driverFallback = (r: DriverRegister, kind: string): string | null => r.kinds.find((x) => x.id === kind)?.virtual ?? null;
/** The hardware kind that fills a role (DRIVER UPDATE D43: screens ask for a role, never a device). */
export const roleKind = (r: DriverRegister, role: string): string | null => r.roles[role]?.kind ?? null;
/** The next way in when a step of the ladder fails (D18); null after the last. */
export function ladderNext(r: DriverRegister, step: string): string | null { const i = r.ladder.indexOf(step); return i >= 0 && i + 1 < r.ladder.length ? (r.ladder[i + 1] ?? null) : null; }
export interface RoleStatus { role: string; kind: string; state: DriverHwState; warning: string | null; stand_in: string | null; next: string | null }
/** What a device shows for one piece of hardware in one condition (DRIVER UPDATE D12, D13, D18): its state, any warning and the
 *  stand-in that takes over, or by hand when none can. A sale is never blocked by any of them. */
export function roleStatus(r: DriverRegister, role: string, condition: string): RoleStatus {
  const kind = roleKind(r, role) ?? role;
  const c = r.conditions[condition] ?? { state: "connected" as DriverHwState, warning: null };
  const down = r.stand_in_states.includes(c.state);
  const v = r.roles[role]?.stand_in ?? r.kinds.find((x) => x.id === kind)?.virtual ?? null;
  return { role, kind, state: c.state, warning: c.warning, stand_in: down ? v : null, next: down ? (v ? "stand_in" : "by_hand") : null };
}
/** The conditions a tester can give this piece: paper only runs out in printers, a battery only runs low in wireless ones. */
export function conditionsFor(r: DriverRegister, role: string): string[] {
  const k = r.kinds.find((x) => x.id === (roleKind(r, role) ?? role));
  if (!k) return [];
  return Object.entries(r.conditions).filter(([, v]) => (!v.kinds || v.kinds.includes(k.id)) && (!v.connections || v.connections.some((c) => k.connections.includes(c)))).map(([c]) => c);
}

// ---- DRIVER UPDATE part C: the ladder moving work, files, paper forms and memory (D18 to D24, D59); port of core/drivers.py ------------------
export interface LadderStep { role: string; kind: string; step: string | null; came_in: string | null; needs: string[]; stand_in: string | null; rule: string | null; file?: string | null; paper?: string | null }
export interface IntakeError { code: string; type?: string; row?: number; field?: string }
export interface IntakeReport { kind: string; came_in: string; type: string; errors: IntakeError[]; rows: number; accepted: number; needs_second: boolean; touches: string[] }
export type IntakeRow = Record<string, number | string>;
const ir = (r: DriverRegister): DriverIntakeRules => r as DriverRegister & DriverIntakeRules;
const touchesOf = (r: DriverRegister, kind: string): string[] => { const v = ir(r).touches[kind]; return Array.isArray(v) ? v : []; };

/** The paper form LynkFiles prints for this kind in a long outage (D21), or null. */
export function paperForm(r: DriverRegister, kind: string): string | null {
  for (const [form, kinds] of Object.entries(ir(r).paper_forms)) if (form !== "rule" && Array.isArray(kinds) && kinds.includes(kind)) return form;
  return null;
}
/** The first step of the ladder that can take the work now (D18), how the record will say it came in (D59), what a person must add,
 *  and where nothing may stand in, the rule that applies instead (D24). */
export function ladderWalk(r: DriverRegister, role: string, have: Record<string, boolean>): LadderStep {
  const R = ir(r), kind = roleKind(r, role) ?? role, k = r.kinds.find((x) => x.id === kind);
  const standIn = r.roles[role]?.stand_in ?? k?.virtual ?? null, rule = R.no_shortcut[kind] ?? null;
  const fi = k && k.file_instead !== null && k.file_instead !== "never" ? k.file_instead : null;
  for (const step of r.ladder) {
    const ok = step === "hardware" || step === "same_kind" || step === "nearby_device" ? Boolean(have[step])
      : step === "stand_in" ? Boolean(standIn) && have["stand_in"] !== false
      : step === "by_hand" ? !R.by_hand.never.includes(kind) && have["by_hand"] !== false
      : fi !== null || paperForm(r, kind) !== null;
    if (!ok) continue;
    const needs: string[] = [];
    if (step === "by_hand") { needs.push("reason"); if (touchesOf(r, kind).length) needs.push("second_person"); if (R.by_hand.pin_kinds.includes(kind)) needs.push("manager_pin"); }
    const out: LadderStep = { role, kind, step, came_in: R.ladder_came_in[step] ?? null, needs, stand_in: step === "stand_in" ? standIn : null, rule };
    if (step === "file_or_paper") { out.file = fi; out.paper = paperForm(r, kind); }
    return out;
  }
  return { role, kind, step: null, came_in: null, needs: [], stand_in: null, rule };
}
/** What still stops a typed entry from joining (D18 step 5, D24); empty when it may join. */
export function byHandProblems(r: DriverRegister, kind: string, e: { reason?: string; by?: string; checked_by?: string; pin_role?: string }): string[] {
  const R = ir(r), out: string[] = [];
  if (R.by_hand.never.includes(kind)) return ["never_by_hand"];
  if (!e.reason || !R.by_hand.reasons.includes(e.reason)) out.push("reason_missing");
  if (touchesOf(r, kind).length) { if (!e.checked_by) out.push("second_person_missing"); else if (e.checked_by === e.by) out.push("second_person_is_same"); }
  if (R.by_hand.pin_kinds.includes(kind) && !R.by_hand.pin_roles.includes(e.pin_role ?? "")) out.push("manager_pin_missing");
  return out;
}
const starts = (b: Uint8Array, sig: number[], at = 0): boolean => sig.every((x, i) => b[at + i] === x);
const drvAscii = (s: string): number[] => [...s].map((c) => c.charCodeAt(0));
/** A file's type from its bytes, never its name (D20). */
export function sniffType(b: Uint8Array): string {
  if (starts(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "png";
  if (starts(b, [0xff, 0xd8, 0xff])) return "jpeg";
  if (starts(b, drvAscii("RIFF")) && starts(b, drvAscii("WEBP"), 8)) return "webp";
  if (starts(b, drvAscii("%PDF-"))) return "pdf";
  if (starts(b, drvAscii("ftyp"), 4)) return "mp4";
  if (starts(b, drvAscii("MZ")) || starts(b, [0x7f, 0x45, 0x4c, 0x46]) || starts(b, drvAscii("#!")) || [[0xcf, 0xfa, 0xed, 0xfe], [0xce, 0xfa, 0xed, 0xfe], [0xca, 0xfe, 0xba, 0xbe]].some((s) => starts(b, s))) return "program";
  if (starts(b, [0x50, 0x4b, 0x03, 0x04]) || starts(b, [0x1f, 0x8b, 0x08]) || starts(b, [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c]) || starts(b, drvAscii("Rar!"))) return "archive";
  if (!b.length || b.includes(0)) return "unknown";
  let text: string;
  try { text = new TextDecoder("utf-8", { fatal: true }).decode(b); } catch { return "unknown"; }
  const s = text.replace(/^[\ufeff \t\r\n]+/, "");
  if (s.startsWith("{") || s.startsWith("[")) return "json";
  const head = s.slice(0, 200);
  if (head.includes("<") && head.includes(">")) return "unknown";
  return s ? "csv" : "unknown";
}
const drvWhole = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v);
/** The check report of one file, photo or paper form (D20, D21): nothing joins while errors is not empty; floats are refused (D69). */
export function checkIntake(r: DriverRegister, kind: string, cameIn: string, data: Uint8Array, rows: IntakeRow[]): IntakeReport {
  const R = ir(r), k = r.kinds.find((x) => x.id === kind), t = sniffType(data), errors: IntakeError[] = [];
  let allowed: string[] = [];
  if (cameIn === "paper") { if (paperForm(r, kind) === null) errors.push({ code: "no_paper_form" }); allowed = R.files.photo_types; }
  else if (cameIn === "file") {
    const fi = k?.file_instead ?? null;
    if (fi === "never") errors.push({ code: "never_by_file" }); else if (fi === null) errors.push({ code: "no_file_for_kind" }); else allowed = R.files.types[fi] ?? [];
  } else errors.push({ code: "not_an_intake" });
  if (R.files.refused.includes(t)) errors.push({ code: "type_refused", type: t });
  else if (allowed.length && !allowed.includes(t)) errors.push({ code: "type_not_allowed", type: t });
  if (data.length > R.files.max_bytes) errors.push({ code: "too_big" });
  if (!rows.length) errors.push({ code: "no_rows" });
  const seen = new Set<string>();
  rows.forEach((row, i) => {
    const at = row["at"];
    if (!drvWhole(at) || at < 0) errors.push({ code: "row_time", row: i + 1 });
    if ("seq" in row) {
      const q = row["seq"], key = `${String(row["device"] ?? "")}|${String(q)}`;
      if (!drvWhole(q) || q < 0) errors.push({ code: "row_seq", row: i + 1 });
      else if (seen.has(key)) errors.push({ code: "row_repeated", row: i + 1 });
      else seen.add(key);
    }
    for (const [f, v] of Object.entries(row)) { if (["at", "seq", "device", "what"].includes(f)) continue; if (!(typeof v === "string" || drvWhole(v))) { errors.push({ code: "row_not_whole", row: i + 1, field: f }); break; } }
  });
  const touches = touchesOf(r, kind);
  return { kind, came_in: cameIn, type: t, errors, rows: rows.length, accepted: errors.length ? 0 : rows.length, needs_second: touches.length > 0, touches };
}
/** True once a checked file may join: no errors, and a second person who is not the sender checked money and stock rows. */
export const mayJoin = (rep: IntakeReport, sentBy: string, checkedBy?: string | null): boolean => !rep.errors.length && (!rep.needs_second || (Boolean(checkedBy) && checkedBy !== sentBy));
/** D22: records kept while cut off join once by device and sequence number. */
export function joinMemory(seen: [string, number][], records: { device: string; seq: number }[]): { joined: { device: string; seq: number }[]; duplicates: number } {
  const have = new Set(seen.map(([d, s]) => `${d}|${s}`)), joined: { device: string; seq: number }[] = [];
  let duplicates = 0;
  for (const rec of [...records].sort((a, b) => (a.device < b.device ? -1 : a.device > b.device ? 1 : a.seq - b.seq))) {
    const key = `${rec.device}|${rec.seq}`;
    if (have.has(key)) { duplicates++; continue; }
    have.add(key); joined.push(rec);
  }
  return { joined, duplicates };
}
/** The plain steps behind Fix this for one piece in one condition (D30, D76), in order. */
export function fixSteps(r: DriverRegister, role: string, condition: string): string[] {
  const kind = roleKind(r, role) ?? "", extra = Object.entries(r.fix?.extra ?? {});
  return (r.fix?.steps[condition] ?? []).flatMap((s) => [s, ...extra.filter(([, e]) => e.after === s && e.conditions.includes(condition) && e.kinds.includes(kind)).map(([x]) => x)]);
}
