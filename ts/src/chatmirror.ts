/** What a customer's screen shows while the counter has a help chat open for them (CHAT IDENTITY, blueprint 119; build table 119.10, section 9):
 *  who is helping, with their picture, and the newest line and answer. Read only: the customer types nothing here, what was typed at the
 *  counter is never repeated on a screen others can see, and the host never shows it during a payment. Drawn by the shared chat part. */
import type { ChatRegister } from "./chat.js";
import { chatHeaderHtml, messageHtml, type ChatLook, type ChatMsg, type ThreadView } from "./chatview.js";

export function chatMirrorHtml(reg: ChatRegister, look: ChatLook, identity: NonNullable<ThreadView["identity"]>, msgs: readonly ChatMsg[]): string {
  const back = [...msgs].reverse(), line = back.find((m) => m.line), says = back.find((m) => !m.out && !m.line && !m.agentOnly && (m.author === "assistant" || m.author === "support"));
  const v: ThreadView = { id: "mirror", kind: "support", title: "", side: "internal", msgs: [], online: true, local: true, draft: "", draftHint: "" };
  const shown = msgs.filter((m) => m === line || m === says).map((m) => { const { choices: _c, form: _f, ...plain } = m; return messageHtml(reg, look, plain, v); }).join("");   // in the order they happened, with nothing to press
  return `<div class="ch-mirror" data-wait-area data-shape="chat">${chatHeaderHtml(reg, look, identity)}<div class="ch-msgs" role="log">${shown}</div></div>`;
}
