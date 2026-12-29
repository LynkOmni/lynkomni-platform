/** The two sides of every service (BIZZ & DEVICE, owner approved 2026-11-09). Port of core/sides.py; the shared vectors in
 *  contract/vectors/sides.v1.json prove both agree. internal = the workspace (a person, company or organisation using a service
 *  for its own affairs); external = the Storefront (offering to others and earning). The side is read from the address alone,
 *  so billing, records, support channels, automations and reports switch by themselves. */
export type Side = "internal" | "external";
export type PathKind = "mirrored" | "storefront_only" | "shared" | "workspace_only";
export interface SideRule { prefix: string; retired_prefixes: readonly string[]; moves: Readonly<Record<string, string>>; mirrors: readonly string[]; storefront_only: readonly string[]; shared: readonly string[]; workspace_only: readonly string[]; lists: readonly string[] }

/** The path, and what follows it (the ? part and the # part). */
const cut = (a: string): [string, string] => { const i = a.search(/[?#]/); return i < 0 ? [a, ""] : [a.slice(0, i), a.slice(i)]; };
/** The prefix itself and everything below it, whole words only (/e and /e/pos, never /events). */
const under = (prefix: string, path: string): boolean => path === prefix || path.startsWith(prefix + "/");

/** An app address under a retired side prefix as it is written now (/external/pos and /ext/pos are /e/pos); every other address unchanged. */
export function currentPath(rule: SideRule, appPath: string): string {
  const [path, rest] = cut(appPath), old = rule.retired_prefixes.find((p) => under(p, path));
  return old === undefined ? appPath : rule.prefix + path.slice(old.length).replace(/\/+$/, "") + rest;
}

/** Where an old app address lives now, in one step, or null when it never moved: the side prefix and the page's own word move
 *  together, with everything below them, and the ? and # parts go along (core/addresses.py redirect). */
export function appRedirect(rule: SideRule, appPath: string): string | null {
  const now = currentPath(rule, appPath), [bare, tail] = cut(now), side = under(rule.prefix, bare) ? rule.prefix : "", rest = bare.slice(side.length);
  const old = Object.keys(rule.moves).filter((o) => under(o, rest)).sort((a, b) => b.length - a.length)[0];
  if (old !== undefined) return side + rule.moves[old]! + rest.slice(old.length) + tail;
  return now === appPath ? null : now;
}

/** The side of an address (a path in the app, or host + path). An old address under a retired prefix is still external, so a
 *  saved link never lands a person on the workspace side by mistake. */
export function sideOf(rule: SideRule, address: string): Side {
  let host = "", path = address;
  if (!address.startsWith("/")) { const i = address.indexOf("/"); host = i < 0 ? address : address.slice(0, i); path = i < 0 ? "/" : address.slice(i); }
  path = cut(path)[0] || "/";
  if (host === "" || host === "app.lynkomni.com") return under(rule.prefix, currentPath(rule, path)) ? "external" : "internal";
  if (host === "pay.lynkomni.com") { const s = path.replace(/^\/+|\/+$/g, "").split("/"); return s.length === 2 && s[0] === "listings" ? "external" : "internal"; }
  if (host === "shop.lynkomni.com") {
    const t = path.replace(/^\/+|\/+$/g, ""), s = t ? t.split("/") : [];
    if (s.length === 2 && s[0] === "explore") return rule.lists.includes(s[1]!) ? "external" : "internal";
    if (s.length === 1 && s[0] !== "explore" && s[0] !== "track") return "external";      // a seller's Storefront page
    if (s.length === 3 && rule.lists.includes(s[1]!)) return "external";                    // one offer
    return "internal";                                                                       // tables, reviews, following a purchase
  }
  return "internal";
}

/** The Storefront twin of a mirrored workspace path (/e + the path). */
export function storefrontPath(rule: SideRule, workspacePath: string): string {
  if (!rule.mirrors.includes(workspacePath)) throw new Error(`${workspacePath} has no Storefront side`);
  return rule.prefix + workspacePath;
}

export function pathKind(rule: SideRule, appPath: string): PathKind {
  if (rule.storefront_only.includes(appPath)) return "storefront_only";
  if (under(rule.prefix, appPath) && rule.mirrors.includes(appPath.slice(rule.prefix.length))) return "mirrored";
  if (rule.mirrors.includes(appPath)) return "mirrored";
  if (rule.shared.includes(appPath)) return "shared";
  if (rule.workspace_only.includes(appPath)) return "workspace_only";
  throw new Error(`${appPath} is not classified`);
}
