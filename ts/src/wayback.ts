/** The way back (NAVIGATION UPDATE 102.10, build section 7): the on-screen Back arrow that names where it goes, for a phone app or a
 *  page without a browser bar, and Recent, the last places this person opened. Both read the one trail of ts/src/history.ts and keep
 *  nothing of their own: Recent lives in memory on this device only, never on a shared one, is cleared at sign-out and Lock
 *  everything, and follows the person's own switch for Recent (MENU ORDER). A place without a name is never shown. */
import { addressProblems, type ScreenTrail, type Trail } from "./history.js";
import { menuRecentOn } from "./menuorder.js";

const wbEsc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export interface WayLook { t: (k: string) => string; /** The page's own word for Back; key_back where it has none of its own. */ word?: string; /** The place's own name in the reader's language; "" where it has none. */ name: (address: string) => string }

/** "‹ Orders": one press goes to the place it names. Nothing where nothing named is behind. */
export function wayBackHtml(look: WayLook, to: string | null, act = "way:back"): string {
  const name = to === null ? "" : look.name(to), back = look.t(look.word ?? "key_back");
  return name ? `<nav class="crumbs compact way-back" aria-label="${wbEsc(back)}" data-order="fixed" data-why="steps"><button type="button" data-act="${wbEsc(act)}" aria-label="${wbEsc(`${back}: ${name}`)}"><span aria-hidden="true">‹</span> ${wbEsc(name)}</button></nav>` : "";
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

/** The address Back goes to, so the arrow can name it; null while a pop-up is open or nothing is behind (core/history.py back_to). */
export const trailBackTo = (h: Trail): string | null => (h.popups.length ? null : h.index > 0 ? h.entries[h.index - 1]!.address : h.outside ? h.parent : null);
/** Where Back will go from the place being drawn. Asked while drawing, before seen(): a place not yet in the trail has the current one
 *  behind it, and a finished flow has what came before the flow. */
export function wayBackTo<T>(S: ScreenTrail<T> | null, address = S?.host.address() ?? ""): string | null {
  if (!S || S.blank || !address) return null;
  const h = S.nav.trail, flow = h.here.flow; if (address === h.here.address) return trailBackTo(h);
  const ends = flow !== null && (S.host.flowOf?.(address) ?? null) !== flow && h.R.done_replaces.includes(flow) && S.isEnd(address);
  return ends ? (h.entries[h.flowStart(flow) - 1]?.address ?? null) : h.here.address;
}
/** Opened from a link, an email, a notification, a QR code or a search result: the places above this one, the start first, are built
 *  behind it (core/history.py arrive), so Back walks up inside LynkOmni. False when an address would hold a secret. */
export function wayArrive<T>(S: ScreenTrail<T>, behind: readonly { address: string; copy: T }[]): boolean {
  const here = S.host.address() || "/", up = behind.filter((b) => b.address !== here); if (up.some((b) => addressProblems(S.R, b.address).length)) return false;
  S.guard?.clear(); S.copies.set(here, S.host.snapshot()); for (const b of up) S.copies.set(b.address, structuredClone(b.copy));
  const [first, ...rest] = [...up.map((b) => b.address), here]; S.blank = false; S.nav.clear("next_pin", first!); for (const a of rest) S.nav.go("step", a);   // a step is not a place the person opened, so Recent stays true
  return true;
}
