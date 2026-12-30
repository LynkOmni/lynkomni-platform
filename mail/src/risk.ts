/** How far a file can be trusted, from its name, its kind and its first signs. */
import { latin } from "./bytes.js"; import { Packed } from "./see.js";
export const PROGRAM = /\.(ade|adp|apk|appx?|bat|chm|cmd|com|cpl|deb|dll|dmg|exe|gadget|hta|inf|ins|isp|jar|jnlp|jse?|lib|lnk|mde|msc|msi|msix|msp|mst|nsh|ps1|psm1|reg|rpm|scf|scr|sct|sh|sys|vb|vbe|vbs|vxd|wsc|wsf|wsh|xll)$/i;
/** Files that can hide a program or a false sign-in page: the email arrives, and the file opens only after a warning. */
const CAREFUL = /\.(cab|img|iso|vhdx?|docm|dotm|xlsm|xlam|xltm|pptm|potm|ppam|sldm|one|onepkg|svgz?|html?|xhtml|shtml|mht|mhtml)$/i;
export type Risk = "" | "careful" | "program" | "hidden_name";
export function riskOf(f: { name: string; type: string }, bytes?: Uint8Array): Risk {
  const name = f.name.trim().replace(/[.\s]+$/, "");
  if (/\.[a-z0-9]{2,4}\s{3,}\.?[a-z0-9]{2,4}$/i.test(name) || (PROGRAM.test(name) && /\.(pdf|docx?|xlsx?|jpe?g|png|txt|zip)\.[a-z0-9]+$/i.test(name))) return "hidden_name";   // invoice.pdf.exe
  if (PROGRAM.test(name) || /^(application\/(x-msdownload|x-dosexec|x-sh|java-archive|vnd\.android\.package-archive|x-msi)|text\/(javascript|vbscript))$/.test(f.type)) return "program";
  if (bytes && bytes.length >= 4 && ((bytes[0] === 0x4d && bytes[1] === 0x5a) || (bytes[0] === 0x7f && bytes[1] === 0x45 && bytes[2] === 0x4c && bytes[3] === 0x46) || (bytes[0] === 0x23 && bytes[1] === 0x21))) return "program";
  return CAREFUL.test(name) || (bytes && hides(bytes)) === "careful" ? "careful" : (bytes && hides(bytes)) || "";
}
/** Looks at what is packed inside: a program in a zip waits like a program, and a locked zip, a document with a small program of its own (a macro) or a PDF that wants to start something opens only after a warning, whatever its name says. */
function hides(b: Uint8Array): Risk {
  if (b[0] === 0x50 && b[1] === 0x4b && b[2] === 3 && b[3] === 4) { try { const z = new Packed(b), n = z.names(); return n.some((x) => PROGRAM.test(x.trim().replace(/[.\s]+$/, ""))) ? "program" : z.locked || n.some((x) => /(^|\/)vbaproject\.bin$|\/activex\/|(^|\/)xl\/macrosheets\//i.test(x)) ? "careful" : ""; } catch { return ""; } }
  if (b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0) return latin(b, 0, Math.min(b.length, 4_000_000)).includes("_\0V\0B\0A\0_\0P\0R\0O\0J\0E\0C\0T") ? "careful" : "";
  if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) return /\/(JavaScript|Launch|EmbeddedFile)\b/.test(latin(b, 0, Math.min(b.length, 4_000_000))) ? "careful" : ""; return "";
}
