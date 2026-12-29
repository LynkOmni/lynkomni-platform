/** The word to a colleague that somebody wants to write an email together with them. */
import type { Person } from "./address.js"; import { buildMail } from "./build.js"; import { escapeText } from "./clean.js";
export function withMail(x: { from: Person; to: Person; subject: string; link: string; note?: string }, mid: string, now: number): Uint8Array {
  const who = x.from.name || x.from.address, about = x.subject.trim(), l = [about ? `${who} asks you to write the email “${about}” together.` : `${who} asks you to write an email together.`, "Open this link to write along. You both see every word as it is typed. The link works for you alone, until the email is sent."];
  return buildMail({ from: x.from, to: [x.to], subject: about ? `Write with me: ${about}` : "Write with me", text: [...l, x.link].join("\n\n"), html: `${l.map((s) => `<p>${escapeText(s)}</p>`).join("")}<p><a href="${escapeText(x.link)}">Write along</a></p>`, date: now, mid });
}
