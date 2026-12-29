/** What only the sold app has. The group's own app is built without these calls, and refuses to start when somebody hands them to it. */
import { type Call, type Kit } from "./api.js"; import { MailError } from "./wrong.js";
import { LOGO, lookAgain, type Mode } from "./ownlook.js"; import type { Level, Period } from "./plans.js"; import { planNow } from "./signup.js"; import { readPicture } from "./picture.js"; import { looked, spanOf, staffLooked } from "./linked.js";
const need = (ok: unknown, code: string, detail = ""): void => { if (!ok) throw new MailError(code, detail); };

const asked = <T>(p: Promise<T>): Promise<T> => p.catch((e: unknown) => { throw e instanceof MailError ? e : new MailError("plan_away"); });
const seen = async (k: Kit): Promise<unknown> => { const l = await k.co.logo(), h = await k.co.webHost(); return { name: await k.co.named(), logo: l, rules: LOGO, host: h, target: k.w.places?.target ?? "", domains: (await k.co.domains()).filter((d) => d.state === "on").map((d) => d.name) }; };
const planSeen = async (k: Kit): Promise<unknown> => ({ ...await k.co.planSaid(k.now), grow: await k.co.growSays(k.now), here: !!await k.w.planHouse?.(k.who.company), names: await k.co.domains().then((l) => l.map((d) => d.name)) });
export const SOLD: Record<string, Call> = {
  // ---- the other services of the business, beside the mail
  /** Their days for the calendar: asked each time, never kept here. One of them being away never empties the calendar. */
  "cal.days": { fn: "lynkomni_links", may: "read", run: async (k, a) => {
    const { from, to } = spanOf(a.n("from", -4e12), a.n("to", -4e12)), h = await k.w.work?.(k.who.company) ?? null; if (!h?.days) return { on: [], days: [], away: false }; const money = await k.co.linkedMoney() === "all" || (await k.co.duty(k.who.person)).kind !== "";
    let away = false; const got = await h.days(k.who.company, from, to).catch(() => { away = true; return { on: [], days: [] }; }); const l = looked(got, money), who = l.days.some((d) => d.kind === "leave") ? new Map(await k.co.staffTies()) : null, names = new Map<string, string>(); if (who) for (const p of await k.co.people()) names.set(p.id, p.name);
    /** Who is away: the name this mail knows that person by, and never the number of the staff record. */ return { ...l, days: l.days.map((d) => d.kind === "leave" ? { ...d, title: names.get(who!.get(d.number) ?? "") ?? "", number: "" } : d), away };
  } },
  /** Who works here, beside who has a mailbox: whoever joined can get one, whoever left can hand over. Nothing of it happens by itself. */
  "run.staff": { fn: "lynkomni_links", may: "run", run: async (k) => {
    const h = await k.w.work?.(k.who.company) ?? null; if (!h?.people) return { here: false, on: false, away: false, rows: [] }; let away = false; const said = await h.people(k.who.company).then(staffLooked, () => { away = true; return { on: false, rows: [] }; }), ties = new Map(await k.co.staffTies()), people = (await k.co.people()).filter((p) => p.state === "on"), taken = new Set(ties.values());
    const plain = (s: string): string => s.normalize("NFKD").replace(/\p{M}+/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim(), byName = new Map<string, string[]>(); for (const p of people) if (!taken.has(p.id)) byName.set(plain(p.name), [...(byName.get(plain(p.name)) ?? []), p.id]); const on = new Set(people.map((p) => p.id));
    return { here: true, on: said.on, away, rows: said.rows.map((r) => { const at = ties.get(r.number) ?? "", same = at || r.left || !r.name ? [] : byName.get(plain(r.name)) ?? []; return { ...r, person: on.has(at) ? at : "", /** Somebody here has the same name: likely the same person, and a person says so. */ like: same.length === 1 ? same[0]! : "" }; }).filter((r) => r.person || !r.left) };
  } },
  "run.staff.is": { fn: "lynkomni_links", may: "run", run: async (k, a) => { await k.co.staffTie(a.s("number", 80), a.so("person", 60)); return null; } },
  "run.links": { fn: "lynkomni_links", may: "run", run: async (k) => { const h = await k.w.work?.(k.who.company) ?? null, today = new Date(k.now).toISOString().slice(0, 10); let away = false; const on = h?.days ? looked(await h.days(k.who.company, today, today).catch(() => { away = true; return { on: [], days: [] }; }), true).on : []; return { here: !!h?.days, on, away, money: await k.co.linkedMoney() }; } },
  "run.links.set": { fn: "lynkomni_links", may: "run", run: async (k, a) => { await k.co.setLinkedMoney(a.one("money", ["run", "all"])); return null; } },
  // ---- the plan. Everybody's own company has one, also on the free plan, so these ask for no function of a bigger one.
  "plan": { fn: "many_mailboxes", may: "own", run: async (k) => { await planNow(k.w, k.who.company, k.now, true); return planSeen(k); } },
  "plan.try": { fn: "many_mailboxes", may: "own", run: async (k) => { const h = await k.w.planHouse?.(k.who.company); need(h, "plan_none"); await k.co.planKeep(await asked(h!.try(k.who.company)), null, k.now); return planSeen(k); } },
  "plan.change": { fn: "many_mailboxes", may: "own", run: async (k, a) => { const h = await k.w.planHouse?.(k.who.company); need(h, "plan_none"); const w = { tier: a.n("tier", 0, 3) as Level, period: a.one<Period>("period", ["month", "year"]), boxes: a.n("boxes", 1, 100_000), domains: a.n("domains", 0, 100_000) }, r = await asked(h!.change(k.who.company, w)); if (r.state !== "pay") await k.co.planKeep(r.plan, null, k.now); return r.state === "pay" ? { pay: r.link, cents: r.cents } : { ...(r.state === "later" ? { later: r.from } : {}), ...await planSeen(k) as object }; } },
  "plan.choose": { fn: "many_mailboxes", may: "own", run: async (k, a) => { await k.co.planChoose(a.l("boxes", 1000, 100), k.now); return planSeen(k); } },
  "run.look": { fn: "company_look", may: "run", run: seen },
  "run.look.logo": { fn: "company_look", may: "run", run: async (k, a) => { const mode = a.s("mode", 5); need(mode === "light" || mode === "dark", "asked_wrong", "mode"); if (a.has("name")) await k.co.setNamed(a.s("name", 200)); if (a.has("picture")) { let b: Uint8Array; try { b = Uint8Array.from(atob(a.s("picture", 4_000_000)), (c) => c.charCodeAt(0)); } catch { throw new MailError("picture_kind"); } await k.co.setLogo(mode as Mode, readPicture(b, 3_000_000)); } return seen(k); } },
  "run.look.logo.drop": { fn: "company_look", may: "run", run: async (k, a) => { const mode = a.s("mode", 5); need(mode === "light" || mode === "dark", "asked_wrong", "mode"); await k.co.setLogo(mode as Mode, null); return seen(k); } },
  "run.look.host": { fn: "company_look", may: "run", run: async (k, a) => { need(k.w.places, "host_later"); const had = await k.co.webHost(), h = await k.co.askHost(a.s("host", 300), k.now), taken = await k.w.registry().hostOf(h); need(!taken || taken === k.who.company, "host_taken", h); if (had && had.host !== h) { await k.w.registry().dropHost(had.host); await k.w.places!.gone(had.host); } await lookAgain(k, k.who.company); return seen(k); } },
  "run.look.host.look": { fn: "company_look", may: "run", run: async (k) => { await lookAgain(k, k.who.company); return seen(k); } },
  "run.look.host.drop": { fn: "company_look", may: "run", run: async (k) => { const h = await k.co.dropHost(); if (h) { await k.w.registry().dropHost(h); await k.w.places?.gone(h); } return seen(k); } },
};
