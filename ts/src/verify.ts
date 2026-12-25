/** Is it real? (CHECK UPDATE, build section 5): the port of core/verify.py for the free page lynkomni.com/verify. It runs on the
 *  visitor's own device: nothing pasted is kept or sent. Both must agree with contract/vectors/verify.v1.json
 *  (python3 tools/verify_vectors.py after a change). What an outcome means is asked of the one check engine (ts/src/checks.ts). */
import { checkResult, type CheckResult } from "./checks.js";
import { classifyLink } from "./outlink.js";
import { luhnOk } from "./idformat.js";
import { skeleton } from "./usernames.js";
import { VERIFY_REG } from "./verify.generated.js";

export interface VfFound { what: string; native: string; result: CheckResult }
const VF_ORDER: CheckResult[] = ["not_passed", "please_check", "waiting", "passed"], VF_BRAND = skeleton(VERIFY_REG.brand);
const VF_WEB = ["https:", "", ""].join("/");   // put in front of a bare host so it can be judged; nothing is ever loaded
const VF_EDGE = new Set("\"'“”‘’«»‹›()[]{}<>,;!?*_`|");
const VF_SPLIT = /[ \t\r\n\f\v\u00a0\u2028\u2029\u3000"“”«»<>()[\]{}、。，；！？।؟،؛]+/;
const vfTrim = (s: string): string => { const c = [...s]; while (c.length && VF_EDGE.has(c[0]!)) c.shift(); while (c.length && VF_EDGE.has(c[c.length - 1]!)) c.pop(); return c.join("").replace(/[.:,]+$/, ""); };

function vfEmail(address: string): string {
  const a = address.toLowerCase(), at = a.lastIndexOf("@");
  if ((VERIFY_REG.ours as readonly string[]).includes(a)) return "email_ours";
  for (const p of VERIFY_REG.reply) { const [b = "", e = ""] = p.split("{token}"); if (a.startsWith(b) && a.endsWith(e) && /^[a-z0-9_-]+$/.test(a.slice(b.length, a.length - e.length))) return "email_ours"; }
  const c = classifyLink(VF_WEB + a.slice(at + 1));
  return c.look_alike || (!c.inside && skeleton(a.slice(0, at).replace(/[.+_-]/g, "")).includes(VF_BRAND)) ? "email_look_alike" : "email_outside";
}
function vfLink(u: string): string { const c = classifyLink(u); return !c.ok ? "link_unsafe" : c.inside ? "link_ours" : c.look_alike ? "link_look_alike" : "link_outside"; }
function vfCode(s: string): string {
  const m = /^LO([A-Z]{2,4})-?([0-9]{4})-?([0-9]{4})-?([0-9]{4})$/.exec(s);
  return m && (VERIFY_REG.types as readonly string[]).includes(m[1]!) && luhnOk(`${m[2]}${m[3]}${m[4]}`) ? "code_written_right" : "code_mistyped";
}
/** Every link, email address and LynkOmni code in the text, each once, the worst first. Empty: nothing here can be checked. */
export function verifyText(text: string): VfFound[] {
  const out: VfFound[] = [], seen = new Set<string>();
  for (const part of [...text].slice(0, VERIFY_REG.max_text).join("").split(VF_SPLIT)) {
    let s = vfTrim(part), native: string;
    if (s.toLowerCase().startsWith("mailto:")) s = s.slice(7).split("?")[0]!;
    if (!s) continue;
    if (/^(javascript|data|vbscript|file|blob):/i.test(s) || /^[a-z][a-z0-9+.-]*:\/\//i.test(s)) native = vfLink(s);
    else if (/^[^@/\\:]+@[^@/\\:.]+(\.[^@/\\:.]+)+$/.test(s)) native = vfEmail(s);
    else if (/^LO[A-Z]{2,4}-?[0-9][0-9-]*$/.test(s.toUpperCase())) { s = s.toUpperCase(); native = vfCode(s); }
    else if (/^([^.\s/:?#@]+\.)+[^.\s/:?#@0-9]{2,}(:[0-9]+)?([/?#].*)?$/.test(s)) native = vfLink(VF_WEB + s);
    else continue;
    if (seen.has(s.toLowerCase())) continue;
    seen.add(s.toLowerCase()); out.push({ what: s, native, result: checkResult("message.origin", native) });
  }
  return out.map((f, i) => ({ f, i })).sort((a, b) => VF_ORDER.indexOf(a.f.result) - VF_ORDER.indexOf(b.f.result) || a.i - b.i).map((x) => x.f).slice(0, VERIFY_REG.max_found);
}
