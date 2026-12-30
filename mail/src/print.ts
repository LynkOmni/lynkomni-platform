/** The print of an email, worked out the same way on the server and in the browser of whoever checks a copy. */
import { sha256Hex, utf8 } from "./bytes.js";
import type { Mail } from "./mime.js";
const even = (s: string): string => s.replace(/\r\n?/g, "\n").replace(/[ \t\u00a0]+$/gm, "").replace(/\n+$/, "").trim();
/** The print of an email: the same for the sender's own copy and for the copy that arrived, because it leaves out what is added on the way. */
export async function printOf(m: Mail): Promise<string> {
  const files = await Promise.all(m.files.map(async (f) => [f.name, await sha256Hex(f.bytes)]));
  return sha256Hex(utf8(JSON.stringify(["mail-print-1", m.mid, m.from[0]?.address.toLowerCase() ?? "", m.date, m.subject.trim(), even(m.text), even(m.html), files])));
}
