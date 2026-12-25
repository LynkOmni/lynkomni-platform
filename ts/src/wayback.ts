/** The way back (NAVIGATION UPDATE 102.10, build section 7): the on-screen Back arrow that names where it goes, for a phone app or a
 *  page without a browser bar, and Recent, the last places this person opened. Both read the one trail of ts/src/history.ts and keep
 *  nothing of their own: Recent lives in memory on this device only, never on a shared one, is cleared at sign-out and Lock
 *  everything, and follows the person's own switch for Recent (MENU ORDER). A place without a name is never shown. */
import { menuRecentOn } from "./menuorder.js";

const wbEsc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export interface WayLook { t: (k: string) => string; /** The place's own name in the reader's language; "" where it has none. */ name: (address: string) => string }

/** "‹ Orders": one press goes to the place it names. Nothing where nothing named is behind. */
export function wayBackHtml(look: WayLook, to: string | null, act = "way:back"): string {
  const name = to === null ? "" : look.name(to);
  return name ? `<nav class="crumbs compact way-back" aria-label="${wbEsc(look.t("key_back"))}" data-order="fixed" data-why="steps"><button type="button" data-act="${wbEsc(act)}" aria-label="${wbEsc(`${look.t("key_back")}: ${name}`)}"><span aria-hidden="true">‹</span> ${wbEsc(name)}</button></nav>` : "";
}
/** The last places, newest first, without the one on screen; each place once, however its name was reached. */
export function wayRecent(look: WayLook, recent: readonly string[], here: string): { address: string; name: string }[] {
  if (!menuRecentOn()) return [];
  const seen = new Set([look.name(here)]), out: { address: string; name: string }[] = [];
  for (const address of recent) { const name = look.name(address); if (address === here || !name || seen.has(name)) continue; seen.add(name); out.push({ address, name }); }
  return out;
}
export const wayRecentHtml = (look: WayLook, recent: readonly string[], here: string, act = "way:to"): string => {
  const list = wayRecent(look, recent, here);
  return list.length ? `<section class="card wide way-recent"><h2>${wbEsc(look.t("mo_recent"))}</h2><div class="actions" data-order="fixed" data-why="most_used">${list.map((r) => `<button type="button" class="secondary" data-act="${wbEsc(`${act}:${r.address}`)}"><span>${wbEsc(r.name)}</span></button>`).join("")}</div></section>` : "";
};
