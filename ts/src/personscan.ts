/** What the one Scan of the LynkOmni app opens, and the place of each page in the person's bottom bar (INTERFACE UPDATE, master
 *  blueprint 73; catalog/person-app.v1.json). Port of core/person_app.py; contract/vectors/person-app.v1.json proves the two
 *  agree (python3 tools/person_register.py after a change). Reading a code never does anything by itself. */
import { luhnOk } from "./idformat.js";
import { classifyLink } from "./outlink.js";
import { PERSON } from "./person.generated.js";
import { ALPHABET, CODE_LENGTH } from "./queue.js";
import { check } from "./usernames.js";

export type ScanKind = "pay" | "collect" | "join_queue" | "connect_emulator" | "open" | "outside" | "unknown";
export type PayStep = "review" | "waiting" | "done" | "failed";
export interface ScanCode { kind: string; host: string; path: string; query?: string; offline: boolean }
export interface PersonRegister {
  places: Record<string, readonly string[]>;
  scan: { rule: string; max_length: number; open_hosts: readonly string[]; codes: readonly ScanCode[]; planned: Record<string, string>; results: readonly string[] };
  pay: { rule: string; steps: readonly string[]; moves: Record<string, readonly string[]>; may_leave: Record<string, string> };
}
export interface CodeRead { kind: ScanKind; host: string; path: string; value: string; look_alike: boolean }

const NO: CodeRead = { kind: "unknown", host: "", path: "", value: "", look_alike: false };
const ADDRESS = /^(?:https:\/\/)?([a-z0-9.-]+)((?:\/[a-z0-9._-]*)*)(?:\?([a-z0-9=_-]+))?$/i;

/** The bottom-bar place a page belongs to, or null. */
export const personPlaceOf = (page: string): string | null => Object.entries(PERSON.places).find(([, pages]) => pages.includes(page))?.[0] ?? null;

function tokenOk(name: string, value: string): boolean {
  if (name === "username") { const c = check(value); return c.ok && c.username === value; }
  if (name === "lynk_code") return value.length === CODE_LENGTH && [...value].every((ch) => ALPHABET.includes(ch));
  const m = /^LO([A-Z]{2,4})-(\d{4})-(\d{4})-(\d{4})$/.exec(value);
  return !!m && `LO${m[1]}` === name && luhnOk(`${m[2]}${m[3]}${m[4]}`);
}
function matchShape(pattern: string, text: string): [string, string][] | null {
  const want = pattern.split(/([/=])/), got = text.split(/([/=])/);
  if (want.length !== got.length) return null;
  const out: [string, string][] = [];
  for (let i = 0; i < want.length; i++) {
    const w = want[i]!, g = got[i]!;
    if (w.startsWith("{")) out.push([w.slice(1, -1), g]); else if (w !== g) return null;
  }
  return out;
}

/** What a camera read or a person typed. The step it names is one the person still goes on with themselves. */
export function readCode(raw: string | null | undefined): CodeRead {
  const text = (raw ?? "").trim(), S = PERSON.scan;
  if (!text || text.length > S.max_length) return NO;
  const m = ADDRESS.exec(text), host = m?.[1]?.toLowerCase() ?? "";
  if (m && S.open_hosts.includes(host)) {
    const path = m[2] || "/", query = m[3] ?? "";
    if (path.includes("//") || path.split("/").some((seg) => seg === "." || seg === "..")) return NO;
    let damaged = false;
    for (const c of S.codes) {
      if (c.host !== host || !!c.query !== !!query) continue;
      const got = matchShape(c.path, path), more = c.query ? matchShape(c.query, query) : [];
      if (!got || !more) continue;
      const tokens = [...got, ...more];
      if (tokens.every(([n, v]) => tokenOk(n, v))) return { kind: c.kind as ScanKind, host, path, value: tokens[tokens.length - 1]?.[1] ?? "", look_alike: false };
      damaged = true;
    }
    return query || damaged ? NO : { ...NO, kind: "open", host, path };
  }
  const out = classifyLink(text);
  return out.ok && out.host && !out.inside ? { ...NO, kind: "outside", host: out.shown, look_alike: out.look_alike } : NO;
}

/** The pay frame's next step; the device may only send (review to waiting), the provider's answer does the rest. */
export const payMove = (from: PayStep, to: PayStep): PayStep => (PERSON.pay.moves[from]?.includes(to) ? to : from);
/** Leaving the pay frame: asked only while the person has not sent the payment yet. */
export const payLeaveAsks = (step: PayStep): boolean => PERSON.pay.may_leave[step] === "ask";
