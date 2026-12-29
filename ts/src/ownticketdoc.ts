/** A ticket of a business's own help desk on paper or as a file (SUPPORT): the same for the helper and for the customer, who gets only what
 *  they see on their page. Printed and kept through the shared outputs (ts/src/outputs.ts). */
import { outputsHtml } from "./outputs.js";
import type { OutDoc } from "./outputs.js";
import { ohSeen } from "./ownhelp.js";
import type { OhMessage, OhTicket, OwnHelpDesk } from "./ownhelp.js";

interface OtdLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; lang: string; dir: "ltr" | "rtl"; when: (at: number) => string; business: string }
/** A ticket on paper or as a file, the same words the screen shows. `customer`: only what the customer sees. */
export function ohhDoc(L: OtdLook, D: OwnHelpDesk, t: OhTicket, customer: boolean, business = L.business): OutDoc {
  const w = L.t, name = (id: string): string => D.person(id)?.name ?? D.left.get(id) ?? "", who = (m: OhMessage): string => (m.from === "customer" ? t.name : m.from === "assistant" ? w("ohv_by_assistant") : m.who === "page" ? t.name : name(m.who)), rows = t.messages.filter((m) => !customer || (m.from !== "note" && (!m.file || m.from === "customer" || ohSeen(m.file)))), title = `${business} · ${t.ref}`;
  return { title, about: [t.name, w(({ waiting: "sud_waiting", with_helper: "sup_s_with", for_customer: "ohw_customer", solved: "sup_s_resolved", closed: "sup_s_resolved" } as const)[t.step])], sections: [{ heading: t.text.slice(0, 120), table: { head: [w("ohc_at"), w("ohv_name"), w("ohv_text")], rows: rows.map((m) => [L.when(m.at), who(m), `${m.from === "note" ? `${w("sud_note")}: ` : ""}${m.file ? m.file.name : m.text}`]) } }], lang: L.lang, dir: L.dir, file: title };
}
export const ohhOut = (L: OtdLook, act: string): string => outputsHtml(L.t, L.esc, act, "");
