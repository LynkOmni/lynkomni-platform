/** A business's own look on the devices its customers stand in front of: its self-service kiosk, the customer's screen at the till, the waiting
 *  room's wall screen and the screens above the counters (PROFILE AND BRAND UPDATE 106.9, build section 9). The rules and colours are those of its
 *  own pages (ts/src/ownlook.ts): text stays readable whatever colour it chose. LynkOmni's own parts of the device (its settings, a lock, a
 *  notice) and every payment, PIN and sign-in step never take it: those places are not in catalog/branding.v1.json themed_places. */
import { ownHeadHtml, ownLookVars, type OwnLook } from "./ownlook.js";
import type { Mode } from "./branding.js";

export type DlPlace = "kiosk" | "customer_display" | "queue_screen";
/** Which steps of a device are the business's own; anything not named here is not. */
export const DL_OWN: Readonly<Record<DlPlace, readonly string[]>> = { kiosk: ["home", "tickets", "answer", "near"], customer_display: ["welcome", "basket", "thanks"], queue_screen: ["queue", "poll"] };
export const dlOwn = (place: DlPlace, step: string, b: OwnLook | null): OwnLook | null => (b && DL_OWN[place].includes(step) ? b : null);
/** Dresses what the device has just drawn. Called before the device's own sheets are laid over it, so they keep LynkOmni's look. */
export function dressDevice(screen: { children: ArrayLike<Element> }, place: DlPlace, step: string, b: OwnLook | null, mode: Mode): void {
  const own = dlOwn(place, step, b), vars = own ? ownLookVars(place, own, mode) : "";
  for (const part of Array.from(screen.children)) if (vars) (part as HTMLElement).style.cssText += vars;
}
/** The business's logo and name on top of its own step, or "" when the step is not its own. */
export const dlHead = (place: DlPlace, step: string, b: OwnLook | null): string => { const own = dlOwn(place, step, b); return own ? `<div class="dl-head">${ownHeadHtml(own)}</div>` : ""; };
