/** The two pictures of who speaks, on a page (CHAT IDENTITY, blueprint 119): set once from the page's own build, then shown in chats,
 *  notifications and emails alike. This is page code: it stays out of ts/src/index.ts, and a picture is taken only when it is a plain
 *  drawing, so nothing that could run ever reaches a page this way. */
import { identityPictureSvg, type IdentityPictures } from "./brand.js";

let PAGE_PICS: IdentityPictures | null = null;
/** A drawing and nothing else: one svg element with no script, no event handler, no link and nothing from the web. */
export const plainDrawing = (x: unknown): boolean => typeof x === "string" && /^<svg[\s>]/.test(x) && x.trimEnd().endsWith("</svg>") && !/<(?:script|foreignObject|iframe|image|a|use|style)[\s>/]|\son[a-z]+\s*=|(?:href|src)\s*=|javascript:|url\((?!#)/i.test(x);
const drawings = (p: IdentityPictures): string[] => [p.assistant, p.support.light, p.support.dark].flatMap((x) => [x.full, x.small]);
export function setIdentityPictures(p: IdentityPictures | null | undefined): void {
  if (p && !drawings(p).every(plainDrawing)) throw new Error("a profile picture must be a plain drawing from the brand module");
  PAGE_PICS = p ?? null;
}
/** One of the two pictures in both themes, for the page's theme to show its own; empty when the page was built without them. */
export function identityMark(who: "assistant" | "support", sizePx: number): string {
  if (!PAGE_PICS) return "";
  const p = PAGE_PICS, one = (dark: boolean): string => identityPictureSvg(p, who, sizePx, dark);
  return `<span class="idpic" data-who="${who}" data-brand-place="${who}-profile-picture" data-size="${sizePx}" aria-hidden="true">${who === "assistant" ? one(false) : `<span class="on-light">${one(false)}</span><span class="on-dark">${one(true)}</span>`}</span>`;
}
