/** The internet's address book, behind a small door. An empty list means there is nothing under that name; a question that got no answer
 * throws NotNow, because "I could not ask" must never be read as "there is nothing". */
export interface Dns { txt(name: string): Promise<string[]>; a(name: string): Promise<string[]>; aaaa(name: string): Promise<string[]>; mx(name: string): Promise<{ host: string; order: number }[]>; /** Where a name points on to. */ cname?(name: string): Promise<string[]>; /** Which machines answer for a name: none means that nobody has registered it. */ ns?(name: string): Promise<string[]> }
/** The same questions over an ordinary web address, for a host that has no resolver of its own. */
export const webDns = (get: (url: string) => Promise<string>, at = "https://cloudflare-dns.com/dns-query"): Dns => {
  const ask = async (name: string, type: string, n: number): Promise<string[]> => { let r: { Status?: number; Answer?: { type: number; data: string }[] }; try { r = JSON.parse(await get(`${at}?name=${encodeURIComponent(name)}&type=${type}`)) as typeof r; } catch { throw new NotNow(name); } if (r.Status !== 0 && r.Status !== 3) throw new NotNow(name); return (r.Answer ?? []).filter((x) => x.type === n).map((x) => x.data); };
  return { ns: (n) => ask(n, "NS", 2), cname: (n) => ask(n, "CNAME", 5), txt: async (n) => (await ask(n, "TXT", 16)).map((x) => [...x.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]!.replace(/\\(.)/g, "$1")).join("") || x), a: (n) => ask(n, "A", 1), aaaa: (n) => ask(n, "AAAA", 28), mx: async (n) => (await ask(n, "MX", 15)).map((x) => { const [o, h] = x.split(/\s+/) as [string, string]; return { host: h.replace(/\.$/, ""), order: Number(o) }; }).sort((a, b) => a.order - b.order) };
};
export class NotNow extends Error { constructor(name: string) { super(`no_answer: ${name}`); this.name = "NotNow"; } }

/** An internet address in bytes: 4 for the old kind, 16 for the new one, null for anything else. An old address written as a new one is the old one. */
export function ipBytes(ip: string): number[] | null {
  const four = (s: string): number[] | null => { const p = s.split("."); return p.length === 4 && p.every((x) => /^\d{1,3}$/.test(x) && Number(x) < 256) ? p.map(Number) : null; };
  if (!ip.includes(":")) return four(ip);
  let s = ip.replace(/%.*$/, ""); const last = s.slice(s.lastIndexOf(":") + 1);
  if (last.includes(".")) { const f = four(last); if (!f) return null; s = s.slice(0, s.lastIndexOf(":") + 1) + [(f[0]! << 8) | f[1]!, (f[2]! << 8) | f[3]!].map((n) => n.toString(16)).join(":"); }
  const [l = "", r, more] = s.split("::"); if (more !== undefined) return null; const w = (x: string): string[] => x ? x.split(":") : [], a = w(l), b = r === undefined ? [] : w(r), gap = 8 - a.length - b.length;
  if (r === undefined ? gap !== 0 : gap < 1) return null; const all = [...a, ...Array<string>(r === undefined ? 0 : gap).fill("0"), ...b]; if (!all.every((x) => /^[0-9a-f]{1,4}$/i.test(x))) return null;
  const out = all.flatMap((x) => { const n = parseInt(x, 16); return [n >> 8, n & 255]; });
  return out.slice(0, 10).every((x) => x === 0) && out[10] === 255 && out[11] === 255 ? out.slice(12) : out;
}
export function inRange(ip: number[], range: string, bits: number): boolean {
  const r = ipBytes(range); if (!r || r.length !== ip.length || bits < 0 || bits > ip.length * 8) return false;
  for (let i = 0; i < ip.length; i++) { const left = bits - i * 8; if (left <= 0) return true; const m = left >= 8 ? 255 : (255 << (8 - left)) & 255; if ((ip[i]! & m) !== (r[i]! & m)) return false; }
  return true;
}
const HOME: [string, number][] = [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 3], ["::", 127], ["64:ff9b::", 96], ["100::", 64], ["2001:db8::", 32], ["fc00::", 7], ["fe80::", 10], ["ff00::", 8]];
/** An address that is not out in the world: our own machines and networks. A stranger's records must never lead us there. */
export const inside = (ip: string): boolean => { const b = ipBytes(ip); return !b || HOME.some(([r, n]) => inRange(b, r, n)); };
