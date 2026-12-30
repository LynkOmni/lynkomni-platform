/** Where the records of a domain are kept, and how that place writes them. Read on 29 December 2026 from each one's own help pages; the words in `path` and `labels` are the ones on their screens, so they are never translated.
 *  A place that isn't in the list gets the general words, and nothing is guessed. */
import type { Dns } from "./dns.js";
export interface Keeper { id: string; name: string; /** The way to the page, word for word. */ path: string[]; /** Another way for the records that say where mail goes. */ mx?: string[]; /** How the domain itself is written in the field for the name; null where their page does not say. A label they do not name is empty. */ root: "@" | "" | null; labels: { name: string; value: string; mx: string; order: string }; /** The number and the machine stand in one field, and texts stand between quotes. */ joined?: true }
const LIST: (Keeper & { ns: RegExp })[] = [
  { id: "cloudflare", name: "Cloudflare", ns: /\.ns\.cloudflare\.com$/, path: ["DNS", "Records", "Add record"], root: "@", labels: { name: "Name", value: "", mx: "Mail server", order: "Priority" } },
  { id: "godaddy", name: "GoDaddy", ns: /\.domaincontrol\.com$/, path: ["Domain Portfolio", "", "DNS", "Add New Record"], root: "@", labels: { name: "Name", value: "Value", mx: "Value", order: "Priority" } },
  { id: "hostinger", name: "Hostinger", ns: /\.(dns-parking|hostinger)\.com$/, path: ["Domains", "Manage", "DNS / Nameservers", "Manage DNS records"], root: "@", labels: { name: "Name", value: "", mx: "Mail server", order: "Priority" } },
  { id: "ionos", name: "IONOS", ns: /\.ui-dns\.(com|org|biz|de)$/, path: ["Domains & SSL", "Actions", "DNS", "ADD RECORD"], root: "@", labels: { name: "Host name", value: "", mx: "Points to", order: "Priority" } },
  { id: "namecheap", name: "Namecheap", ns: /\.registrar-servers\.com$/, path: ["Domain List", "Manage", "Advanced DNS", "Add new record"], mx: ["Domain List", "Manage", "Advanced DNS", "Mail Settings", "Custom MX"], root: "@", labels: { name: "Host", value: "Value", mx: "Value", order: "Priority" } },
  { id: "ovh", name: "OVHcloud", ns: /(\.ovh\.(net|ca)|\.anycast\.me)$/, path: ["Web Cloud", "Domains & DNS", "Portfolio", "", "DNS zone", "Create a record"], root: "@", labels: { name: "Subdomain", value: "", mx: "Target (mail server)", order: "Priority" } },
  { id: "porkbun", name: "Porkbun", ns: /\.porkbun\.com$/, path: ["Domain Management", "DNS", "Add Record"], root: "", labels: { name: "Host", value: "Answer", mx: "Answer", order: "Priority" } },
  { id: "route53", name: "Amazon Route 53", ns: /\.awsdns-\d+\.(com|net|org|co\.uk)$/, path: ["Hosted zones", "", "Create record"], root: "", labels: { name: "Record name", value: "Value", mx: "Value", order: "" }, joined: true },
  { id: "squarespace", name: "Squarespace", ns: /\.squarespacedns\.com$/, path: ["Domains", "", "DNS", "DNS Settings", "Add record"], root: "@", labels: { name: "Name", value: "Text", mx: "Mail Server", order: "Priority" } },
  { id: "bluehost", name: "Bluehost", ns: /\.bluehost\.com$/, path: ["Hosting", "My Plans", "cPanel", "Zone Editor", "+ Add Record"], root: null, labels: { name: "Host/Name", value: "Value", mx: "", order: "" } },
  { id: "gandi", name: "Gandi", ns: /\.gandi\.net$/, path: ["DOMAIN NAME", "", "DNS records", "Add record"], root: null, labels: { name: "", value: "", mx: "", order: "" } },
  { id: "wix", name: "Wix", ns: /\.wixdns\.net$/, path: ["Domains", "Domain Actions", "Manage DNS Records", "+ Add Record"], mx: ["Domains", "Domain Actions", "Edit MX Records"], root: null, labels: { name: "", value: "", mx: "Points to", order: "" } },
];
export function keeperOf(ns: string[]): Keeper | null { const names = ns.map((n) => `.${n.toLowerCase().replace(/\.$/, "")}`), k = names.length ? LIST.find((x) => names.every((n) => x.ns.test(n))) : undefined; if (!k) return null; const { ns: _, ...rest } = k; return rest; }
/** The domain whose records these are: the name itself, or the one above it that has machines of its own. */
export async function zoneOf(dns: Dns, domain: string): Promise<{ zone: string; ns: string[] }> { if (dns.ns) for (let d = domain; d.includes("."); d = d.slice(d.indexOf(".") + 1)) { const ns = await dns.ns(d).catch(() => []); if (ns.length) return { zone: d, ns }; } return { zone: domain, ns: [] }; }
/** A text as it is typed between quotes: at most 255 signs in one piece. */
export const quoted = (v: string): string => (v.match(/.{1,255}/gs) ?? [""]).map((x) => `"${x}"`).join(" ");
/** The name as it is typed there: without the domain, because every one of these places adds it by itself. */
export const shortOf = (full: string, zone: string, root: "@" | "" | null = null): string => full === zone ? root ?? "@" : full.endsWith(`.${zone}`) ? full.slice(0, -zone.length - 1) : full;
