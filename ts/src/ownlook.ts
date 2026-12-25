/** A business's own look on the pages its customers see (PROFILE AND BRAND UPDATE 106.9, build section 7): its logo and name on top
 *  and its one colour, made readable by ts/src/branding.ts, on buttons, links and tints. Only the places of catalog/branding.v1.json
 *  themed_places take it; a payment, PIN, sign-in or security step never does, so the host asks for "" there. Without a colour the page
 *  keeps LynkOmni's designed default. */
import { avatarHtml } from "./avatar.js";
import { palette, paletteVars, themed, type Mode } from "./branding.js";

export interface OwnLook { name: string; handle?: string; colour?: string | null; logo?: string | null }
/** The variables for the page's own part: the shared tokens for buttons, links and tints point at the business's palette. */
export function ownLookVars(place: string, b: OwnLook, mode: Mode): string {
  const v = place && themed(place) && b.colour ? paletteVars(palette(b.colour), mode) : "";
  return v ? `${v}--brand-primary:var(--brand-fill);--on-brand:var(--brand-on-fill);` : "";
}
const olkEsc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** The business on top of its own page: its logo, or the designed placeholder, always with its name. */
export const ownHeadHtml = (b: OwnLook): string => `<div class="own-head">${avatarHtml({ name: b.name, ...(b.logo ? { src: b.logo } : {}), shape: "square", size: "m" })}<span class="own-name"><strong dir="auto">${olkEsc(b.name)}</strong>${b.handle ? `<span class="note" dir="ltr">@${olkEsc(b.handle)}</span>` : ""}</span></div>`;
