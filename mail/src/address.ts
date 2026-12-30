/** Email addresses: reading them from a header, writing them, and comparing them. The reader walks once over the text, so a list of
 * a million names costs no more than its length. */
export interface Person { name: string; address: string }
export const MAX_PEOPLE = 1000;                                       // kept from one header; more are counted, never read into memory

/** The address in the one form every comparison uses: small letters, and the domain in its internet spelling (xn--). */
export function plain(address: string): string {
  const a = address.trim().normalize("NFC"), at = a.lastIndexOf("@");
  if (at < 1 || at === a.length - 1) return "";
  const d = domainOf(a);
  return d ? a.slice(0, at).toLowerCase() + "@" + d : "";
}
const cache = new Map<string, string>();
export function asciiDomain(domain: string): string {
  const d = domain.trim().toLowerCase().replace(/\.$/, "");
  if (/^[a-z0-9.-]+$/.test(d)) return /^(?!-)[a-z0-9-]{1,63}(?<!-)(\.(?!-)[a-z0-9-]{1,63}(?<!-))*$/.test(d) && d.length <= 253 ? d : "";
  if (/[\s\x00-\x20/?#@:\\[\]<>^|%]/.test(d)) return "";
  const got = cache.get(d); if (got !== undefined) return got;
  let out = ""; try { out = new URL("http://" + d + "/").hostname; } catch { out = ""; }
  if (cache.size > 5000) cache.clear();
  cache.set(d, out); return out;
}
export const domainOf = (address: string): string => asciiDomain(address.slice(address.lastIndexOf("@") + 1));
export const localOf = (address: string): string => address.slice(0, address.lastIndexOf("@"));
/** name+shop@domain is name@domain: the word after the plus only says who was given the address. */
export function withoutPlus(address: string): { address: string; tag: string } {
  const at = address.lastIndexOf("@"), plus = address.indexOf("+");
  return plus < 1 || plus > at ? { address, tag: "" } : { address: address.slice(0, plus) + address.slice(at), tag: address.slice(plus + 1, at) };
}
/** An address that can be written to. Quoted local parts are allowed by the standard but used by no real service, so they are refused. */
export function isAddress(a: string): boolean {
  const at = a.lastIndexOf("@"); if (at < 1 || at > 64) return false;
  const local = a.slice(0, at);
  return !/[\s\x00-\x1f"(),:;<>@[\\\]\x7f]/.test(local) && !/^\.|\.\.|\.$/.test(local) && domainOf(a).includes(".") && a.length <= 254;
}

/** Reads a To, Cc or From line: names, quotes, comments and groups. `total` counts every person, also those past MAX_PEOPLE. */
export function readPeople(line: string): { people: Person[]; total: number } {
  const people: Person[] = []; let total = 0;
  let name = "", addr = "", inAngle = false, comment = 0, quoted = false, note = "";
  const push = (): void => {
    let a = addr.trim(), n = name.replace(/\s+/g, " ").trim();
    if (!a && n.includes("@")) { const m = /(\S+@\S+)/.exec(n); a = m ? m[1]! : ""; n = m ? n.replace(m[1]!, "").trim() : n; }
    if (!n && note) n = note.trim();
    a = a.replace(/^mailto:/i, "").replace(/^<|>$/g, "").trim();
    if (a.includes("@") || n) {
      total++;
      if (people.length < MAX_PEOPLE) people.push({ name: n.slice(0, n.includes("=?") ? 4000 : 200), address: (plain(a) || a).slice(0, 320) });
    }
    name = ""; addr = ""; note = ""; inAngle = false;
  };
  for (let i = 0; i < line.length; i++) {
    const c = line[i]!;
    if (comment) { if (c === "\\") { i++; continue; } if (c === "(") comment++; else if (c === ")") comment--; else if (note.length < 200) note += c; continue; }
    if (quoted) { if (c === "\\" && i + 1 < line.length) { const x = line[++i]!; if (inAngle) addr += x; else if (name.length < 2000) name += x; } else if (c === '"') quoted = false; else if (inAngle) addr += c; else if (name.length < 2000) name += c; continue; }
    if (c === '"') quoted = true;
    else if (c === "(") comment = 1;
    else if (c === "<") { inAngle = true; addr = ""; }
    else if (c === ">") inAngle = false;
    else if ((c === "," || c === ";") && !inAngle) push();
    else if (c === ":" && !inAngle && !name.includes("@")) name = "";         // the name of a group: its members follow
    else if (inAngle) { if (addr.length < 1000) addr += c; }
    else if (name.length < 2000) name += c;
  }
  push();
  return { people, total };
}
export const show = (p: Person): string => p.name ? `${p.name} <${p.address}>` : p.address;
/** Where letters on paper come from: a place that can never get an email. */
export const NOWHERE = "paper.invalid", onPaper = (address: string): boolean => plain(address).endsWith(`@${NOWHERE}`);
/** Signs that people set beside a name to look checked. They are taken out of a sender's name before it is shown. */
export const bareName = (name: string): string => name.replace(/[\u2713\u2714\u2705\u2611\u{1F5F8}\u{1F5F9}\u{1F6E1}\u{1F535}\u{1F539}\u{1F537}\u{1F396}\u{1F197}]\uFE0F?/gu, " ").replace(/\s+/g, " ").trim();
