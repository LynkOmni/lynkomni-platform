/** Between the app and the server: while the company's limits keep the mail closed, questions wait. */
import type { Answer, Ask } from "./door.js"; import type { FenceWhy, Hours } from "../src/fences.js";
export interface Shut { why: FenceWhy; name: string; device?: string; hours?: Hours | null; asked?: "" | "asked" | "on" | "no" }
/** A question that the limits turned away waits, and is asked again once the mail opens: nothing that was typed or pressed is lost. The same question asked twice waits once, however long the night is. */
export function guarded(net: Ask, show: (o: Shut, back: () => void, out: () => void) => void): Ask {
  let shut: Promise<boolean> | null = null; const held = new Map<string, Promise<Answer>>();
  const wait = (a: Answer): Promise<boolean> => shut ??= new Promise<boolean>((done) => show({ why: a.error!.slice(5) as FenceWhy, name: a.detail ?? "" }, () => done(true), () => done(false))).finally(() => { shut = null; held.clear(); });
  const ask: Ask = async (name, args) => { if (name === "here" || name === "here.ask" || name === "me.out") return net(name, args); if (shut) { const k = `${name} ${JSON.stringify(args ?? {})}`; let p = held.get(k); if (!p) held.set(k, p = shut.then((open) => open ? ask(name, args) : { error: "signed_out" })); return p; } const a = await net(name, args); if (!a.error?.startsWith("here_")) return a; return await wait(a) ? ask(name, args) : { error: "signed_out" }; }; return ask;
}
