/** Web addresses typed in a chat (EXTERNAL LINKS 108.6): on a person's own phone or browser each becomes a link that always goes
 *  through the leaving notice (ts/src/outlink.ts) and is never opened by itself. A shared device never uses this part. What follows
 *  an address in the sentence (a full stop, a closing bracket) is never part of it. */
import { outLinkHtml } from "./outlink.js";

const clEsc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export function chatWords(text: string, newTab = "", link = (href: string): string => outLinkHtml({ href, label: href, newTab })): string {
  let html = "", from = 0;
  for (const m of text.matchAll(/https?:\/\/[^\s<>"]+/giu)) {
    let href = m[0].replace(/[.,;:!?'’”»。、，！？؟،؛]+$/u, ""); if (/\)$/.test(href) && !href.includes("(")) href = href.replace(/[).,;:!?]+$/, "");
    html += clEsc(text.slice(from, m.index)) + link(href); from = m.index + href.length;
  }
  return html + clEsc(text.slice(from));
}
