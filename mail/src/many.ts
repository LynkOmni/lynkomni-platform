/** People from a list: what stands in each column is worked out from its heading, or from what is in it, so a list made for something else works too. */
export interface Newcomer { name: string; address: string; role: string; phone: string; /** Why this line can't be used as it is. */ wrong: "" | "name_missing" | "address_wrong" | "domain_unknown" | "address_taken" | "twice"; /** The address was made from the name, because the list has none. */ made: boolean }
type Col = "name" | "first" | "last" | "address" | "role" | "phone";
const HEAD: [Col, RegExp][] = [
  ["first", /^(first|given|fore) ?name$|^pr[eé]nom$|^vorname$|^primer nombre$|^имя$|^الاسم الأول$|^名$/], ["last", /^(last|family|sur) ?name$|^nom de famille$|^nachname$|^apellidos?$|^sobrenome$|^фамилия$|^اسم العائلة$|^姓$/],
  ["address", /e-?mail|^mail$|courriel|correo|^address$|^adresse$|почта|البريد|邮箱|郵箱|メール/], ["phone", /phone|mobile|^tel|t[eé]l[eé]|m[oó]vil|handy|телефон|هاتف|电话|電話/],
  ["role", /^(role|work|job|title|job title|position|post|function|department)$|^poste$|^fonction$|^cargo$|^puesto$|^beruf$|^rolle$|должность|الوظيفة|职位|職位/], ["name", /(^|full |display |staff |employee |person |contact )name$|^nom$|^nombre$|^nome$|^naam$|^фио$|^الاسم$|姓名|名前/],
];
const MAIL = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[^\s@<>()",;:]+$/, PHONE = /^\+?[\d\s().\/-]{7,20}$/;
/** "Kofi Boateng" becomes kofi.boateng: the letters every mail program can write. */
export const nameToAddress = (s: string): string => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/ß/g, "ss").replace(/[øœ]/g, "o").replace(/æ/g, "ae").replace(/ł/g, "l").replace(/đ/g, "d").replace(/['’ʻ]/g, "").replace(/[^a-z0-9]+/g, ".").replace(/^\.+|\.+$/g, "").slice(0, 60);
export const columnsOf = (rows: string[][]): { at: Map<Col, number>; from: number } => {
  const at = new Map<Col, number>(), first = rows[0] ?? []; if (!first.some((c) => c.includes("@"))) first.forEach((c, i) => { const h = c.trim().toLowerCase().replace(/[_*:]+/g, " ").trim(), k = HEAD.find(([, r]) => r.test(h))?.[0]; if (h && k && !at.has(k)) at.set(k, i); });
  if (at.has("name") || at.has("first") || at.has("address")) return { at, from: 1 }; at.clear();
  const wide = Math.max(0, ...rows.map((r) => r.length)), best = (ok: (s: string) => boolean): number => { let top = -1, most = 0; for (let i = 0; i < wide; i++) { if ([...at.values()].includes(i)) continue; const n = rows.filter((r) => ok((r[i] ?? "").trim())).length; if (n > most) { most = n; top = i; } } return top; }, put = (k: Col, i: number): void => { if (i >= 0) at.set(k, i); };
  put("address", best((s) => MAIL.test(s))); put("phone", best((s) => PHONE.test(s))); put("name", best((s) => /\p{L}{2}/u.test(s) && !/\d/.test(s))); put("role", best((s) => /\p{L}{2}/u.test(s))); return { at, from: 0 };
};
export function newcomers(rows: string[][], domains: string[], taken: (address: string) => boolean): Newcomer[] {
  const { at, from } = columnsOf(rows), out: Newcomer[] = [], here = new Set<string>(), cell = (r: string[], k: Col): string => (r[at.get(k) ?? -1] ?? "").trim();
  for (const r of rows.slice(from)) {
    if (!r.some((c) => c.trim())) continue; const name = (cell(r, "name") || [cell(r, "first"), cell(r, "last")].filter(Boolean).join(" ")).replace(/\s+/g, " ").slice(0, 200), said = cell(r, "address").replace(/^mailto:/i, "").toLowerCase(), part = said || nameToAddress(name), address = !part ? "" : part.includes("@") ? part : `${part}@${domains[0] ?? ""}`;
    const wrong: Newcomer["wrong"] = !name ? "name_missing" : !MAIL.test(address) ? "address_wrong" : !domains.includes(address.split("@")[1]!) ? "domain_unknown" : here.has(address) ? "twice" : taken(address) ? "address_taken" : ""; here.add(address);
    out.push({ name, address, role: cell(r, "role").slice(0, 200), phone: cell(r, "phone").slice(0, 60), wrong, made: !said && !!part });
  }
  return out;
}
