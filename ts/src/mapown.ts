/** An organisation's own colour for its pins and areas, and its map on its own website (the Pro plan of LynkMap). Rules: catalog/map.v1.json own; the cloud side is
 *  services/map_cloud.py own_look, own_sites and embed_headers. */
import { MAP_REG } from "./map.generated.js";
import { MAP_STYLES } from "./mapstyle.generated.js";
import { mix, parseColour, passes, hexOf } from "./branding.js";
import type { Rgb } from "./branding.js";

const OWR = MAP_REG.own;
export type OwStyle = keyof typeof MAP_STYLES;
export interface OwColour { colour: string; on: Record<OwStyle, string>; /** Moved on at least one style, so that it can be seen there. */ moved: boolean }
/** The colour as it is drawn on each of the five styles, or null when this is no colour. */
export function owColour(text: string): OwColour | null {
  const c = parseColour(text); if (!c) return null; const on = {} as Record<OwStyle, string>; let moved = false;
  for (const k of Object.keys(MAP_STYLES) as OwStyle[]) {
    const s = MAP_STYLES[k] as unknown as Record<string, string>, ground = OWR.against.map((x) => parseColour(s[x])!), to: Rgb = s["theme"] === "dark" ? [255, 255, 255] : [0, 0, 0]; let at = c;
    for (let p = 0; p <= 100; p += OWR.step_pct) { at = mix(c, to, p); if (ground.every((g) => passes(at, g, OWR.seen_x10))) { if (p) moved = true; break; } } on[k] = hexOf(at);
  }
  return { colour: hexOf(c), on, moved };
}
/** "https://www.Safi.co.ke/shop" is www.safi.co.ke; null when it is not the name of a public site. The same rule as core/map_rules.py site_host. */
export function owSite(text: string): string | null {
  const m = /^(?:https?:\/\/)?([^/?#:@\\\s]+)(?:[/?#].*)?$/.exec(text.trim().toLowerCase()); if (!m) return null; let h: string; try { h = new URL("https:" + "//" + m[1]!.replace(/\.+$/, "")).hostname; } catch { return null; }
  const l = h.split("."), last = l.at(-1)!; return h.length > 253 || l.length < 2 || !l.every((x) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(x)) || !/[a-z]/.test(last) || ["localhost", "local", "internal", "test", "example", "invalid", "onion"].includes(last) ? null : h;
}
/** The code an organisation pastes into its page: a frame that asks for nothing, says nothing about the page and loads only when it is looked at. */
export function owCode(username: string, title: string): string {
  const safe = (x: string): string => x.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return `<iframe src="${safe(OWR.host + OWR.path.replace("{username}", encodeURIComponent(username)))}" title="${safe(title)}" loading="lazy" referrerpolicy="no-referrer" sandbox="allow-scripts allow-same-origin allow-popups" style="border:0;width:100%;height:${OWR.height_px}px"></iframe>`;
}
export class LiveOwn {
  colour: OwColour | null = null; sites: string[] = [];
  constructor(private role: (who: string) => string, private has: (what: "map_pin_colour" | "map_on_website") => boolean) {}
  private may(who: string): boolean { return (OWR.who as readonly string[]).includes(this.role(who)); }
  paint(text: string | null, by: string): { ok: boolean; why?: "not_allowed" | "plan" | "colour" } { if (!this.may(by)) return { ok: false, why: "not_allowed" }; if (text === null) { this.colour = null; return { ok: true }; } if (!this.has("map_pin_colour")) return { ok: false, why: "plan" }; const c = owColour(text); if (!c) return { ok: false, why: "colour" }; this.colour = c; return { ok: true }; }
  /** The colour on a style now, or nothing: the plan is asked each time. */
  on(style: OwStyle): string | undefined { return this.colour && this.has("map_pin_colour") ? this.colour.on[style] : undefined; }
  add(text: string, by: string): { ok: boolean; why?: "not_allowed" | "plan" | "site" | "many" } { if (!this.may(by)) return { ok: false, why: "not_allowed" }; if (!this.has("map_on_website")) return { ok: false, why: "plan" }; const h = owSite(text); if (!h) return { ok: false, why: "site" }; if (!this.sites.includes(h)) { if (this.sites.length >= OWR.sites_most) return { ok: false, why: "many" }; this.sites = [...this.sites, h].sort(); } return { ok: true }; }
  drop(site: string, by: string): boolean { if (!this.may(by)) return false; this.sites = this.sites.filter((x) => x !== site); return true; }
}
