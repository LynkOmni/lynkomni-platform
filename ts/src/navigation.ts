/** Every menu in LynkOmni (INTERFACE UPDATE, master blueprint 73). Port of core/navigation.py; contract/vectors/navigation.v1.json
 *  proves both give the same groups, headers, bottom bars, quick-create lists, service menus and taps from Home. The register is
 *  carried offline in ts/src/navigation.generated.ts (python3 tools/navigation_vectors.py). No screen builds its own menu. */
import { COLLATION } from "./collation.generated.js";
export interface QuickItem { id: string; family: string; opens?: string; planned_section?: string; roles: readonly string[] }
export interface ServiceMenu { service: string; family: string | null; overview: string; lists: readonly string[]; reports: string | null; automations: string | null; emulators: string | null; settings: string | null; storefront?: readonly string[] }
export interface NavRegister {
  groups: readonly { id: string; label_key: string; families: readonly string[] }[];
  header: { app: readonly string[]; focus: readonly string[]; [more: string]: unknown };
  rail: { top: readonly string[]; bottom: readonly string[]; never_hidden: readonly string[]; service_menu_order: readonly string[]; max_page_tabs: number; [more: string]: unknown };
  bottom_bar: { max_tabs: number; small_phone_drops: number; person: { tabs: readonly string[]; centre: string; choosable: readonly number[]; [more: string]: unknown };
    business: { centre: Record<string, string>; choosable: readonly number[]; [more: string]: unknown }; soft_keys: readonly string[]; [more: string]: unknown };
  quick_create: readonly QuickItem[]; service_menus: readonly ServiceMenu[]; header_ways_in: Record<string, string>;
  children: Record<string, readonly { screen: string; via: "tap" | "flow" }[]>; three_taps: number; often: readonly string[];
  /** from catalog/business-app.v1.json and catalog/templates.v1.json */
  app_tabs: Record<string, readonly string[]>; screens: Record<string, { template: string; protected?: string; device?: boolean }>;
  /** MENU ORDER (owner 2026-12-18): the fixed-order list with reasons, the anchors and the long-list numbers */
  menu_order: { anchors: { first: readonly string[]; last: readonly string[] }; fixed: readonly { menu: string; reason: string; why: string }[]; sorted: readonly string[];
    find_over: number; headings_over: number; pinned_max: number; recent_max: number; jump_reset_ms: number; moved_dot_days: number; finds_min_group: number; [more: string]: unknown };
}

export const groupOf = (reg: NavRegister, family: string): string | null => reg.groups.find((g) => g.families.includes(family))?.id ?? null;
export const templateOf = (reg: NavRegister, screen: string): string | null => reg.screens[screen]?.template ?? null;
export const isFocus = (reg: NavRegister, screen: string | null | undefined): boolean => !!screen && templateOf(reg, screen) === "focus";

/** A focus screen (payment, cash count, void, signature, ballot, one-task device screens) shows only Back or Cancel and the connection chip. */
export const headerFor = (reg: NavRegister, screen: string): string[] => [...(isFocus(reg, screen) ? reg.header.focus : reg.header.app)];

/** The phone bottom bar: kind "person" or a business type; tabs 5, or 4 on a small phone; hidden on focus screens. */
export function bottomBar(reg: NavRegister, kind: string, tabs = 5, screen: string | null = null, chosen: Record<number, string> = {}): string[] {
  if (isFocus(reg, screen)) return [];
  const bb = reg.bottom_bar;
  const person = kind === "person";
  const bar = [...(person ? bb.person.tabs : reg.app_tabs[kind] ?? [])];
  const choosable = person ? bb.person.choosable : bb.business.choosable;
  for (const [pos, tab] of Object.entries(chosen)) if (choosable.includes(Number(pos)) && !bar.includes(tab)) bar[Number(pos)] = tab;
  if (tabs < bar.length) bar.splice(bb.small_phone_drops, 1);
  return bar.slice(0, bb.max_tabs);
}
export const centreOf = (reg: NavRegister, kind: string): string | null => (kind === "person" ? reg.bottom_bar.person.centre : reg.bottom_bar.business.centre[kind] ?? null);

/** What + offers a role; an item planned for a section not yet built is left out. */
export const quickCreate = (reg: NavRegister, role: string, built: readonly string[] | null = null): string[] =>
  reg.quick_create.filter((q) => q.roles.includes(role) && (q.planned_section === undefined || (built !== null && built.includes(q.planned_section)))).map((q) => q.id);

/** A service's menu in the fixed order (Overview, its lists, Reports, Automations, Emulators, Settings); the Storefront side its own items. */
export function serviceMenu(reg: NavRegister, service: string, side: "internal" | "external" = "internal"): [string, string][] {
  const m = reg.service_menus.find((x) => x.service === service);
  if (!m) return [];
  if (side === "external") return (m.storefront ?? []).map((s) => ["storefront", s]);
  const out: [string, string][] = [];
  for (const slot of reg.rail.service_menu_order) {
    if (slot === "lists") { for (const s of m.lists) out.push(["list", s]); continue; }
    const v = (m as unknown as Record<string, string | null>)[slot];
    if (v) out.push([slot, v]);
  }
  return out;
}

/** At most seven tabs in a page; the rest under More. */
export const pageTabs = (reg: NavRegister, tabs: readonly string[]): string[] =>
  tabs.length <= reg.rail.max_page_tabs ? [...tabs] : [...tabs.slice(0, reg.rail.max_page_tabs - 1), "more"];

/** The fewest taps from Home to every Business app screen on a phone of this business type. */
export function tapsFromHome(reg: NavRegister, kind = "shop"): Record<string, number> {
  const e = new Map<string, Set<string>>();
  const add = (a: string, b: string): void => { if (!e.has(a)) e.set(a, new Set()); e.get(a)!.add(b); };
  e.set("home", new Set());
  for (const t of reg.app_tabs[kind] ?? []) if (t in reg.screens) add("home", t);
  for (const target of Object.values(reg.header_ways_in)) add("home", target);
  add("home", "@launcher"); add("home", "@quick_create");
  for (const m of reg.service_menus) {
    add("@launcher", m.overview);
    for (const [, s] of [...serviceMenu(reg, m.service), ...serviceMenu(reg, m.service, "external")]) if (s !== m.overview) add(m.overview, s);
  }
  for (const q of reg.quick_create) if (q.opens) add("@quick_create", q.opens);
  for (const [p, kids] of Object.entries(reg.children)) for (const k of kids) add(p, k.screen);
  const dist: Record<string, number> = { home: 0 };
  let todo = ["home"];
  while (todo.length) {
    const next: string[] = [];
    for (const a of todo) for (const b of [...(e.get(a) ?? [])].sort()) if (!(b in dist)) { dist[b] = dist[a]! + 1; next.push(b); }
    todo = next;
  }
  const out: Record<string, number> = {};
  for (const k of Object.keys(dist).sort()) if (!k.startsWith("@")) out[k] = dist[k]!;
  return out;
}

// MENU ORDER (owner rule 2026-12-18, project doc claude/lynkomni-menu-order.md): every menu, drop-down and list of links is
// alphabetical in the reader's own language unless it is on the fixed-order list of catalog/navigation.v1.json menu_order (each
// with its reason). Port of core/navigation.py menu_key, menu_order and menu_letter on the same alphabets
// (ts/src/collation.generated.ts from catalog/collation.v1.json), so Lite and offline devices sort exactly the same;
// contract/vectors/menu-order.v1.json proves it.
export interface MenuItem { id: string; label: string; place?: "first" | "last" }
type MoKey = [number, number, number, number][];
const MO_SCRIPT_OF_LANG: Record<string, readonly string[]> = { vietnamese: ["latin"], "han-simplified": ["han"], "han-traditional": ["han"], japanese: ["kana", "han"], korean: ["hangul", "han"] };
const MO_RANGES: [string, [number, number][]][] = [
  ["latin", [[0x41, 0x5a], [0x61, 0x7a], [0xc0, 0x24f], [0x250, 0x2ff], [0x1e00, 0x1eff], [0x2c60, 0x2c7f], [0xa720, 0xa7ff]]],
  ["greek", [[0x370, 0x3ff], [0x1f00, 0x1fff]]], ["cyrillic", [[0x400, 0x52f]]], ["hebrew", [[0x590, 0x5ff], [0xfb1d, 0xfb4f]]],
  ["arabic", [[0x600, 0x6ff], [0x750, 0x77f], [0x8a0, 0x8ff], [0xfb50, 0xfdff], [0xfe70, 0xfeff]]], ["devanagari", [[0x900, 0x97f]]],
  ["bengali", [[0x980, 0x9ff]]], ["tamil", [[0xb80, 0xbff]]], ["thai", [[0xe00, 0xe7f]]], ["ethiopic", [[0x1200, 0x139f]]],
  ["hangul", [[0x1100, 0x11ff], [0x3130, 0x318f], [0xac00, 0xd7af]]], ["kana", [[0x3040, 0x30ff], [0x31f0, 0x31ff]]],
  ["han", [[0x3400, 0x4dbf], [0x4e00, 0x9fff], [0xf900, 0xfaff]]],
];
const MO_ZEROS = [0x30, 0x660, 0x6f0, 0x966, 0x9e6, 0xbe6, 0xe50, 0xff10];
const MO_TABLES = new Map<string, { rank: Map<string, number>; longest: number; own: readonly string[]; letters: readonly string[] }>();
const moScript = (c: string): string => {
  const cp = c.codePointAt(0) ?? 0;
  for (const [name, ranges] of MO_RANGES) for (const [a, b] of ranges) if (cp >= a && cp <= b) return name;
  return "other";
};
const moTable = (lang: string) => {
  let t = MO_TABLES.get(lang);
  if (!t) {
    const info = COLLATION.languages[lang] ?? COLLATION.languages["en"]!;
    const rank = new Map<string, number>(); let longest = 1;
    info.letters.forEach((cls, i) => { for (const m of cls.split(" ")) { if (!rank.has(m)) rank.set(m, i); longest = Math.max(longest, [...m].length); } });
    t = { rank, longest, own: MO_SCRIPT_OF_LANG[info.script] ?? [info.script], letters: info.letters };
    MO_TABLES.set(lang, t);
  }
  return t;
};
const moDigit = (c: string): number | null => { const cp = c.codePointAt(0) ?? 0; for (const z of MO_ZEROS) if (cp >= z && cp <= z + 9) return cp - z; return null; };
const moGroup = (sc: string, own: readonly string[], letterInTable: boolean): number =>
  own.includes(sc) || (letterInTable && sc === "other") ? 1 : 2 + Math.max(0, COLLATION.script_order.indexOf(sc));
/** The sort key of one label in the reader's language (see core/navigation.py menu_key). */
/** Keys already worked out, by language and label: a screen is drawn again many times with the same words, and the key of a
 *  label never changes, so it is worked out once (at most MO_KEYS_MAX kept; the oldest go first). */
const MO_KEYS = new Map<string, MoKey>(), MO_KEYS_MAX = 4000;
export function menuKey(label: string, lang: string): MoKey {
  const ck = lang + "\u0000" + label;
  const hit = MO_KEYS.get(ck);
  if (hit) return hit;
  const k = menuKeyOf(label, lang);
  if (MO_KEYS.size >= MO_KEYS_MAX) { const old = MO_KEYS.keys().next().value; if (old !== undefined) MO_KEYS.delete(old); }
  MO_KEYS.set(ck, k);
  return k;
}
function menuKeyOf(label: string, lang: string): MoKey {
  const { rank, longest, own } = moTable(lang);
  let s = String(label).normalize("NFC");
  if (lang === "tr" || lang === "az") s = s.replace(/I/g, "ı").replace(/İ/g, "i");
  s = s.toLowerCase();
  let chars = [...s];
  const pre = COLLATION.prevowels[lang];
  if (pre) {
    const out: string[] = [];
    for (let i = 0; i < chars.length; i++) {
      if (pre.includes(chars[i]!) && i + 1 < chars.length) { out.push(chars[i + 1]!, chars[i]!); i++; } else out.push(chars[i]!);
    }
    chars = out;
  }
  const key: MoKey = [];
  let i = 0;
  while (i < chars.length) {
    const c = chars[i]!;
    if (moDigit(c) !== null) {
      let digits = "";
      while (i < chars.length && moDigit(chars[i]!) !== null) { digits += String(moDigit(chars[i]!)); i++; }
      digits = digits.replace(/^0+/, "") || "0";
      key.push([0, 3, digits.length, Number(digits)]);
      continue;
    }
    if (/\s/u.test(c)) { const l = key[key.length - 1]; if (!l || l.join() !== "0,0,0,0") key.push([0, 0, 0, 0]); i++; continue; }
    let hit = 0;
    for (let n = Math.min(longest, chars.length - i); n > 0; n--) if (rank.has(chars.slice(i, i + n).join(""))) { hit = n; break; }
    if (hit) { key.push([moGroup(moScript(c), own, true), 0, rank.get(chars.slice(i, i + hit).join(""))!, 0]); i += hit; continue; }
    const cpc = c.codePointAt(0) ?? 0;
    const base = cpc >= 0xac00 && cpc <= 0xd7a3 ? c : (c.normalize("NFD")[0] ?? c);   // a Hangul syllable keeps its whole sound
    if (/\p{M}/u.test(c)) { i++; continue; }
    if (rank.has(base)) key.push([moGroup(moScript(base), own, true), 0, rank.get(base)!, 0]);
    else if (/\p{L}/u.test(c)) key.push([moGroup(moScript(c), own, false), 1, base.codePointAt(0) ?? 0, 0]);
    else key.push([0, 1, c.codePointAt(0) ?? 0, 0]);
    i++;
  }
  return key;
}
const moCompareKeys = (a: MoKey, b: MoKey): number => {
  for (let i = 0; i < Math.min(a.length, b.length); i++) for (let j = 0; j < 4; j++) { const d = a[i]![j]! - b[i]![j]!; if (d) return d < 0 ? -1 : 1; }
  return a.length - b.length;
};
/** Compares two labels in the reader's alphabet; equal labels fall back to their ids, so an order never jumps between visits. */
export const menuCompare = (lang: string) => (a: MenuItem, b: MenuItem): number =>
  moCompareKeys(menuKey(a.label, lang), menuKey(b.label, lang)) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
/** A menu in the reader's alphabetical order: anchors placed "first" (Home) and "last" (Settings, Help, Sign out, Lock) keep the
 *  order they are given in; fixed keeps the whole menu as given (a menu on the fixed-order list, with its reason). */
export function menuOrder<T extends MenuItem>(items: readonly T[], lang: string, fixed = false): T[] {
  if (fixed) return [...items];
  const first = items.filter((x) => x.place === "first"), last = items.filter((x) => x.place === "last");
  const mid = items.filter((x) => x.place !== "first" && x.place !== "last");
  const keys = new Map(mid.map((x) => [x, menuKey(x.label, lang)] as const));
  mid.sort((a, b) => moCompareKeys(keys.get(a)!, keys.get(b)!) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return [...first, ...mid, ...last];
}
/** The heading above the items of a long list that start with the same letter of the reader's alphabet ("#" for numbers). */
export function menuLetter(label: string, lang: string): string {
  const k = menuKey(label, lang)[0];
  if (!k || k[0] === 0) return "#";
  if (k[1] === 0) {
    const m = moTable(lang).letters[k[2]]!.split(" ")[0]!;
    const [h = "", ...rest] = [...m];
    return (h === "i" && (lang === "tr" || lang === "az") ? "\u0130" : h.toUpperCase()) + rest.join("");
  }
  return String.fromCodePoint(k[2]).toUpperCase();
}
