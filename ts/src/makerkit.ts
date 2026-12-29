/** Device profiles from makers and developers (DRIVER UPDATE D32 and D57): the port of core/maker_profiles.py on catalog/hardware.v1.json makers,
 *  and the developer's own list of them. A profile only describes a device: no program, no command, no address. The self-test is free and
 *  works without internet; LynkOmni looks at a profile and signs it before any business gets it. */
import { HARDWARE_REG } from "./hwrules.generated.js";
import { hwSignature } from "./hwrules.js";
import type { HwAbilities, HwProfile } from "./hwrules.js";

export const MK = HARDWARE_REG.makers;
export type MkUnit = keyof typeof MK.units;
export type MkCheck = (typeof MK.checks)[number];
export interface MkRead { from: number; length: number; decimals: number; unit: MkUnit }
export interface MkProfile { maker: string; model: string; kind: string; ways: string[]; standard: string; width_mm?: number; cut?: boolean; read?: MkRead; samples?: { line: string; grams: number }[] }
export const mkKindOf = (id: string): { id: string; connections: readonly string[]; standards: readonly string[] } | undefined => (id in MK.kinds ? { id, ...MK.about[id as keyof typeof MK.about] } : undefined);
const mkInt = (v: unknown, r: readonly [number, number] | readonly number[]): boolean => typeof v === "number" && Number.isInteger(v) && v >= r[0]! && v <= r[1]!;
const mkPlainText = (s: string): boolean => !/[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Cn}\p{Zl}\p{Zp}]/u.test(s) && ![...s].some((c) => c !== " " && /\p{Zs}/u.test(c));
const mkFilled = (v: unknown, most: number): boolean => typeof v === "string" && v.trim().length > 0 && [...v].length <= most && mkPlainText(v);

/** The weight a scale means, in whole grams, or null when the line does not say one. Worked out exactly and rounded once, half up. */
export function mkReadLine(rule: MkRead, line: string): number | null {
  const l = [...line]; if (l.length < rule.from - 1 + rule.length) return null; const m = /^([0-9]+)(?:[.,]([0-9]+))?$/.exec(l.slice(rule.from - 1, rule.from - 1 + rule.length).join("").trim()); if (!m) return null;
  const [n, by] = MK.units[rule.unit], low = BigInt(by!) * 10n ** BigInt(m[2] ? m[2].length : rule.decimals), g = (2n * BigInt(m[1]! + (m[2] ?? "")) * BigInt(n!) + low) / (2n * low); return g <= BigInt(MK.most_grams) ? Number(g) : null;
}
export const mkNameOf = (p: { maker: string; model: string }): string => JSON.stringify([p.maker.trim().toLowerCase(), p.model.trim().toLowerCase()]);
const MK_FIELDS = ["maker", "model", "kind", "ways", "standard", "width_mm", "cut", "read", "samples"];
/** Every check with yes or no. taken: the maker and model of the profiles already there. */
export function mkSelfTest(p: MkProfile, taken: readonly { maker: string; model: string }[] = []): Record<MkCheck, boolean> {
  const k = mkKindOf(p.kind), r = p.read, sm = p.samples ?? [], ways = p.ways ?? [];
  let form = mkFilled(p.maker, MK.name_letters) && mkFilled(p.model, MK.name_letters) && !!k && ways.length > 0, good = true; if (k && (k.id === "receipt_printer" || k.id === "label_printer")) form &&= mkInt(p.width_mm, MK.width_mm);
  if (k?.id === "scale") { form &&= !!r && mkInt(r.from, [1, MK.line_letters]) && mkInt(r.length, MK.digits) && mkInt(r.decimals, MK.decimals) && r.unit in MK.units; good = form && mkInt(sm.length, MK.samples) && new Set(sm.map((s) => s.line)).size === sm.length && sm.every((s) => mkInt(s.grams, [0, MK.most_grams]) && mkReadLine(r!, s.line) === s.grams); }
  const safe = Object.keys(p).every((f) => MK_FIELDS.includes(f)) && [p.maker ?? "", p.model ?? "", ...sm.map((s) => s.line)].every((s) => mkPlainText(s) && !s.includes("://") && [...s].length <= MK.line_letters) && p.kind in MK.kinds;
  return { form, standard: !!k && ways.length > 0 && k.standards.includes(p.standard) && ways.every((w) => k.connections.includes(w)), samples: good, safe, free: !taken.some((t) => mkNameOf(t) === mkNameOf(p)) };
}
export const mkPassed = (r: Record<MkCheck, boolean>): boolean => MK.checks.every((c) => r[c]);
export const mkMark = (p: MkProfile): string => hwSignature(p as unknown as HwAbilities);
/** What a device of this model can do, signed, as every business's Hardware page keeps it. */
export function mkSettings(p: MkProfile): HwProfile { const settings = Object.fromEntries((["width_mm", "cut", "read"] as const).flatMap((k) => (p[k] === undefined ? [] : [[k, p[k]]]))) as unknown as HwAbilities; return { settings, signature: hwSignature(settings) }; }

export interface MkItem { id: string; p: MkProfile; state: (typeof MK.states)[number]; result: Record<MkCheck, boolean> | null; tested: string; used: number }
/** The developer's own profiles in practice. Only LynkOmni's answer lists one; a change starts again as a draft. */
export class MakerKit {
  items: MkItem[] = []; private n = 0;
  save(p: MkProfile, id = ""): MkItem | null { const old = this.items.find((x) => x.id === id); if (old) { if (mkMark(old.p) !== mkMark(p)) Object.assign(old, { p, state: "draft", result: null, tested: "" }); return old; } if (this.items.length >= MK.per_app) return null; const x: MkItem = { id: `mk${++this.n}`, p, state: "draft", result: null, tested: "", used: 0 }; this.items.push(x); return x; }
  test(id: string, others: readonly { maker: string; model: string }[] = []): boolean { const x = this.items.find((y) => y.id === id); if (!x) return false; x.result = mkSelfTest(x.p, [...others, ...this.items.filter((y) => y.id !== id).map((y) => y.p)]); x.tested = mkMark(x.p); return mkPassed(x.result); }
  send(id: string): boolean { const x = this.items.find((y) => y.id === id); if (!x || !["draft", "returned"].includes(x.state) || !x.result || !mkPassed(x.result) || x.tested !== mkMark(x.p)) return false; x.state = "sent"; return true; }
  remove(id: string): boolean { const x = this.items.find((y) => y.id === id); if (!x || !["draft", "returned"].includes(x.state)) return false; this.items = this.items.filter((y) => y !== x); return true; }
}
