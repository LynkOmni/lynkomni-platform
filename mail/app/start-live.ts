/** The real app: signs in, opens the connection and shows the mail. Nothing made up is in it. */
import { MailApp, type Bag, type Look } from "./app.js";
import type { Answer } from "./door.js";
import { Firm } from "./firm.js";
import { Gate } from "./gate.js";
import { NetDoor, webAsk, webPut } from "./net.js";
import { Stop } from "./stop.js"; import { Visit } from "./visit.js";
import { skeletonHtml } from "../../ts/src/placeholder.js";
import { EN, type Word } from "./words.js";

const KNOWN: Record<string, "string" | "number" | "boolean"> = { theme: "string", density: "string", pane: "string", undo: "number", pictures: "string", data: "string", text: "string", alerts: "string", quiet: "boolean", hold: "boolean", quiet_from: "number", quiet_to: "number" };
/** Only what this version knows is taken over from what was kept. */
export const lookOf = (kept: Record<string, unknown>): Partial<Look> => Object.fromEntries(Object.entries(kept).filter(([k, v]) => Object.prototype.hasOwnProperty.call(KNOWN, k) && typeof v === KNOWN[k])) as Partial<Look>;
export function go(bag: Bag, id = "app"): void {
  const ask = webAsk(), t = (w: Word): string => bag.words?.[w] ?? EN[w]; let door: NetDoor | null = null, app: MailApp | null = null;
  const fresh = (): HTMLElement => { const at = document.createElement("div"); at.id = id; document.getElementById(id)!.replaceWith(at); return at; };
  const gate = (link = ""): void => { door?.stop(); door = null; app = null; new Gate(fresh(), { ...bag, ask }, ask, () => void inside(), undefined, typeof link === "string" ? link : ""); };
  const wrong = (a: Answer): void => { if (a.error === "signed_out" || a.error === "second_step_first") gate(); else app?.trouble(a); };
  const inside = async (): Promise<void> => {
    const at = fresh(); at.innerHTML = `<div class="opening">${skeletonHtml("list", t("loading"), 6)}</div>`; const d = await NetDoor.open(ask, { changed: () => app?.refresh(), wrong, put: webPut() });
    if (!(d instanceof NetDoor)) { if (d.error === "signed_out" || d.error === "second_step_first") { gate(); return; } const w = `x_${d.error}` as Word; at.innerHTML = `<div class="opening"><p role="alert">${w in EN ? t(w) : t("x_our_side")}</p><button class="btn main">${t("again")}</button>${d.error === "no_box" && d.detail ? `<button class="btn firm">${t("fm_title")}</button>` : ""}</div>`; at.querySelector("button")!.addEventListener("click", () => void inside(), { once: true }); at.querySelector(".firm")?.addEventListener("click", () => { const on = fresh(), see = matchMedia("(prefers-color-scheme: dark)"); on.classList.add("mail", see.matches ? "dark" : "light"); on.innerHTML = `<div class="holds alone"></div>`; new Firm(on.querySelector<HTMLElement>(".holds")!, bag, ask, () => void inside(), () => undefined); }); return; }
    const at2 = fresh(); door = d; app = new MailApp(at2, d, { ...bag, ask, out: gate, live: true, keep: (look) => void ask("me.look", { look }).then((a) => { if (a.error) wrong(a); }) }, lookOf(d.look_)); addEventListener("online", () => void d.look()); const to = /^#mail=([a-z0-9-]{1,60}\/[0-9a-f]{32})$/.exec(location.hash); if (to) { history.replaceState(null, "", "/"); void app.goTo(to[1]!); }
  };
  const stop = /^#stop=([0-9a-f]{32})$/.exec(location.hash); if (stop) { new Stop(fresh(), { ...bag, live: true }, ask, stop[1]!); return; } const file = /^#file=([0-9a-f]{32}\.[0-9a-f]{48})$/.exec(location.hash); if (file) { new Visit(fresh(), { ...bag, live: true }, ask, webPut(), file[1]!); return; } if (/^#(first|back)=/.test(location.hash)) gate(location.hash.slice(1)); else void inside();
}
