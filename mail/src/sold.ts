/** What only the sold app has. The group's own app is built without these calls, and refuses to start when somebody hands them to it. */
import { type Call, type Kit } from "./api.js"; import { MailError } from "./wrong.js";
import { LOGO, lookAgain, type Mode } from "./ownlook.js"; import { readPicture } from "./picture.js";
const need = (ok: unknown, code: string, detail = ""): void => { if (!ok) throw new MailError(code, detail); };

const seen = async (k: Kit): Promise<unknown> => { const l = await k.co.logo(), h = await k.co.webHost(); return { name: await k.co.named(), logo: l, rules: LOGO, host: h, target: k.w.places?.target ?? "", domains: (await k.co.domains()).filter((d) => d.state === "on").map((d) => d.name) }; };
export const SOLD: Record<string, Call> = {
  "run.look": { fn: "company_look", may: "run", run: seen },
  "run.look.logo": { fn: "company_look", may: "run", run: async (k, a) => { const mode = a.s("mode", 5); need(mode === "light" || mode === "dark", "asked_wrong", "mode"); if (a.has("name")) await k.co.setNamed(a.s("name", 200)); if (a.has("picture")) { let b: Uint8Array; try { b = Uint8Array.from(atob(a.s("picture", 4_000_000)), (c) => c.charCodeAt(0)); } catch { throw new MailError("picture_kind"); } await k.co.setLogo(mode as Mode, readPicture(b, 3_000_000)); } return seen(k); } },
  "run.look.logo.drop": { fn: "company_look", may: "run", run: async (k, a) => { const mode = a.s("mode", 5); need(mode === "light" || mode === "dark", "asked_wrong", "mode"); await k.co.setLogo(mode as Mode, null); return seen(k); } },
  "run.look.host": { fn: "company_look", may: "run", run: async (k, a) => { need(k.w.places, "host_later"); const had = await k.co.webHost(), h = await k.co.askHost(a.s("host", 300), k.now), taken = await k.w.registry().hostOf(h); need(!taken || taken === k.who.company, "host_taken", h); if (had && had.host !== h) { await k.w.registry().dropHost(had.host); await k.w.places!.gone(had.host); } await lookAgain(k, k.who.company); return seen(k); } },
  "run.look.host.look": { fn: "company_look", may: "run", run: async (k) => { await lookAgain(k, k.who.company); return seen(k); } },
  "run.look.host.drop": { fn: "company_look", may: "run", run: async (k) => { const h = await k.co.dropHost(); if (h) { await k.w.registry().dropHost(h); await k.w.places?.gone(h); } return seen(k); } },
};
