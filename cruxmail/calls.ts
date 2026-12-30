/** What the group's own page asks for. Only an owner of the group's mail may ask any of it. */
import { shardOf, type Call, type Kit } from "../mail/src/api.js"; import { plain, domainOf } from "../mail/src/address.js"; import { buildMail } from "../mail/src/build.js"; import { randomName, sha256Hex, utf8 } from "../mail/src/bytes.js"; import type { Far } from "../mail/src/post.js"; import { MailError } from "../mail/src/wrong.js"; import type { MailboxInfo } from "../mail/src/company.js"; import type { Mailbox } from "../mail/src/mailbox.js";
import type { RescueState } from "./rescue.js"; import type { HouseState } from "../mail/src/removal.js"; import { DESK_KINDS, EVERY, type Desk, type GroupCompany, type Named, type RungDef } from "./group.js"; import { NAMES } from "./names.generated.js";

const need = (ok: unknown, code: string, x = ""): void => { if (!ok) throw new MailError(code, x); }, G = (k: Kit): Far<GroupCompany> => k.co as unknown as Far<GroupCompany>, box = (k: Kit, id: string): Far<Mailbox> => k.w.mailbox(k.who.company, id);
/** Twenty mailboxes at a time. One that can't be asked just now is left out and counted. */
async function over<T>(l: MailboxInfo[], f: (b: MailboxInfo) => Promise<T>): Promise<{ rows: T[]; away: number }> { const rows: T[] = []; let away = 0; for (let i = 0; i < l.length; i += 20) for (const r of await Promise.allSettled(l.slice(i, i + 20).map(f))) if (r.status === "fulfilled") rows.push(r.value); else away++; return { rows, away }; }
export interface MailLine { box: string; address: string; thread: number; at: number; from: string; subject: string; preview: string; unread: boolean; lies: string }
const lineOf = (b: MailboxInfo, r: { thread: number; at: number; people: string[]; subject: string; preview: string; unread: number }, lies: string): MailLine => ({ box: b.id, address: b.address, thread: r.thread, at: r.at, from: r.people.slice(0, 3).join(", "), subject: r.subject, preview: r.preview, unread: r.unread > 0, lies });
const names = (l: unknown): Named[] => { need(Array.isArray(l) && l.length <= 200, "asked_wrong", "names"); return (l as Partial<Named>[]).map((n) => { need(n && typeof n.local === "string" && n.local.length <= 64 && typeof n.name === "string" && n.name.length <= 200 && ["shared", "desk", "machine"].includes(String(n.kind)) && (n.team === undefined || Array.isArray(n.team) && n.team.length <= 500 && n.team.every((t) => typeof t === "string" && t.length <= 320)), "asked_wrong", "names"); return { local: n.local!, name: n.name!, kind: n.kind!, ...(n.team ? { team: n.team } : {}) }; }); };
const loginOf = async (k: Kit, person: string): Promise<{ id: string; shard: string } | null> => { const l = await k.co.loginOf(person); if (!l) return null; const shard = await shardOf(plain(l)); return { id: `${shard}-${k.who.company}-${person}`, shard }; };
/** Whose spam and doubtful mail the owner may look at here: every shared mailbox, and those they may read anyway. */
const lookable = async (k: Kit): Promise<MailboxInfo[]> => { const mine = new Set((await k.co.mailboxesOf(k.who.person)).map((b) => b.id)); return (await G(k).groupBoxes()).filter((b) => b.kind !== "person" || mine.has(b.id)); };
const own = (fn: string, run: Call["run"]): Call => ({ fn, may: "own", run });
/** A domain that waits is looked at again, and as soon as it is proven everything opens. */
async function goOn(k: Kit, id: string): Promise<{ made: number; steps: number; ready: boolean }> { const r = await G(k).productGo(id, k.now); return { made: r.made.length, steps: r.steps, ready: r.ready }; }

export const GROUP: Record<string, Call> = {
  // ---- the whole group on one page
  "group": own("whole_group_view", async (k) => {
    const [products, boxes, mine] = await Promise.all([G(k).products(), G(k).groupBoxes(), k.co.mailboxesOf(k.who.person)]), may = new Set(mine.map((b) => b.id)), r = await over(boxes, async (b) => { const x = box(k, b.id), [c, w] = await Promise.all([x.counts(), x.waitingList(k.now, 1)]); return { id: b.id, address: b.address, name: b.name, kind: b.kind, state: b.state, product: b.branch, mine: may.has(b.id), unread: c.unread["inbox"] ?? 0, held: c.unread["held"] ?? 0, waits: w.count, late: w.late, since: w.rows[0]?.since ?? 0 }; });
    return { products: products.map((p) => { const l = r.rows.filter((b) => b.product === p.id), sum = (f: (b: typeof l[number]) => number): number => l.reduce((n, b) => n + f(b), 0); return { id: p.id, name: p.name, top: p.top, domains: p.domains, waits: p.waits, boxes: l.length, unread: sum((b) => b.unread), held: sum((b) => b.held), waiting: sum((b) => b.waits), late: sum((b) => b.late) }; }), boxes: r.rows, away: r.away };
  }),
  /** The newest conversations of one product, or of the whole group, out of every mailbox this person may read. */
  "group.mail": own("whole_group_view", async (k, a) => { const p = a.so("product", 40), l = (await k.co.mailboxesOf(k.who.person)).filter((b) => b.state !== "closed" && (!p || b.branch === p)), r = await over(l, async (b) => (await box(k, b.id).list("inbox", { limit: 30, who: k.who.person })).rows.map((x) => lineOf(b, x, "inbox"))); return { rows: r.rows.flat().sort((x, y) => y.at - x.at).slice(0, 30), away: r.away, boxes: l.length }; }),
  "group.product.name": own("whole_group_view", (k, a) => G(k).productSet(a.s("id", 40), { ...(a.has("name") ? { name: a.s("name", 80) } : {}), ...(a.has("top") ? { top: a.b("top") } : {}) }, k.now)),
  // ---- a new product in one step
  "group.product.like": own("new_product_in_one_step", (k, a) => G(k).namesLike(a.s("like", 40), a.so("name", 80))),
  "group.product.plan": own("new_product_in_one_step", (k, a) => G(k).productPlan({ domain: a.s("domain", 253), names: names(a.o("names")) })),
  "group.product.new": own("new_product_in_one_step", async (k, a) => { const domain = a.s("domain", 253); need(!await k.w.registry().shared(domain), "domain_taken", domain); const r = await G(k).productNew({ name: a.s("name", 80), domain, like: a.so("like", 40), names: names(a.o("names")) }, randomName(16), k.now); return { ...r, ...(r.state === "on" ? await goOn(k, r.id) : { made: 0, steps: 0, ready: false }) }; }),
  "group.product.go": own("new_product_in_one_step", (k, a) => goOn(k, a.s("id", 40))),
  "group.product.drop": own("new_product_in_one_step", (k, a) => G(k).productDrop(a.s("id", 40))),
  // ---- the ladder
  "group.ladder": own("group_ladder", async (k) => ({ rungs: await G(k).rungs(), lines: await G(k).ladderLines(), boxes: (await G(k).groupBoxes()).map((b) => ({ id: b.id, address: b.address, name: b.name })) })),
  "group.ladder.save": own("group_ladder", (k, a) => G(k).rungSave({ id: a.so("id", 40), name: a.s("name", 80), first: a.l("first", 20, 64), to: a.l("to", 10, 320) } satisfies RungDef)),
  "group.ladder.drop": own("group_ladder", (k, a) => G(k).rungDrop(a.s("id", 40))),
  "group.ladder.put": own("group_ladder", (k) => G(k).ladderPut()),
  // ---- accounts with others
  "group.accounts": own("outside_accounts_book", async (k) => ({ rows: await G(k).accounts(k.now), people: (await k.co.people()).filter((p) => p.state === "on").map((p) => ({ id: p.id, name: p.name })), addresses: (await Promise.all((await G(k).groupBoxes()).map((b) => k.co.addressesOf(b.id)))).flat().sort() })),
  "group.accounts.save": own("outside_accounts_book", (k, a) => G(k).accountSave({ id: "", service: a.s("service", 120), site: a.so("site", 253), address: a.s("address", 320), person: a.s("person", 100), renews: a.so("renews", 10), every: a.one("every", EVERY), note: a.so("note", 2000), two: a.b("two") }, a.so("id", 40) || `a${randomName(8)}`)),
  "group.accounts.drop": own("outside_accounts_book", (k, a) => G(k).accountDrop(a.s("id", 40))),
  "group.accounts.renewed": own("outside_accounts_book", (k, a) => G(k).accountRenewed(a.s("id", 40), k.now)),
  // ---- addresses nobody outside may see
  "group.private": own("private_address_lock", async (k) => ({ rows: await G(k).privates(), addresses: (await Promise.all((await G(k).groupBoxes()).map((b) => k.co.addressesOf(b.id)))).flat().sort() })),
  "group.private.set": own("private_address_lock", (k, a) => G(k).privateSet(a.s("address", 320), a.has("knows") ? { instead: a.so("instead", 320), knows: a.l("knows", 500, 320) } : null)),
  // ---- our own desks
  "group.desks": own("our_own_desks", async (k) => {
    const [l, boxes, products] = await Promise.all([G(k).desks(), G(k).groupBoxes(), G(k).products()]), at = new Map(boxes.map((b) => [b.id, b])), r = await over([...new Set(l.map((d) => d.mailbox))].flatMap((id) => at.get(id) ?? []), async (b) => { const x = box(k, b.id), [w, c, who] = await Promise.all([x.waitingList(k.now, 1), x.clock(k.now), k.co.whoOpens(b.id)]); return { id: b.id, waits: w.count, late: w.late, since: w.rows[0]?.since ?? 0, on: c.clock.on, within: c.clock.within, duty: c.duty.length, people: who.length }; }), by = new Map(r.rows.map((x) => [x.id, x]));
    return { kinds: DESK_KINDS, products: products.map((p) => ({ id: p.id, name: p.name })), rows: l.map((d) => ({ ...d, address: at.get(d.mailbox)?.address ?? "", ...(({ id: _i, ...x }) => x)(by.get(d.mailbox) ?? { id: "", waits: 0, late: 0, since: 0, on: false, within: 0, duty: 0, people: 0 }) })), boxes: boxes.filter((b) => b.kind !== "person").map((b) => ({ id: b.id, address: b.address, name: b.name, product: b.branch })), away: r.away };
  }),
  /** The desk, its mailbox and its promise. The clock of the mailbox starts with it, so somebody hears when a customer waits too long. */
  "group.desks.set": own("our_own_desks", async (k, a) => { const id = a.so("mailbox", 100), hours = a.n("hours", 1, 24 * 60); await G(k).deskSet(a.s("product", 40), a.one<Desk>("kind", DESK_KINDS), id, hours); if (id) { const x = box(k, id), had = (await x.clock(k.now)).clock; if (!had.on || had.within !== hours * 60) { await x.setClock({ ...had, on: true, within: hours * 60 }, k.now); await k.w.wake(k.who.company, id); } } }),
  // ---- spam and abuse
  "group.spam": own("spam_and_abuse_desk", async (k) => { const l = await lookable(k), r = await over(l, async (b) => { const x = box(k, b.id), [h, s] = await Promise.all([x.list("held", { limit: 30 }), x.list("spam", { limit: 30 })]); return [...h.rows.map((y) => lineOf(b, y, "held")), ...s.rows.map((y) => lineOf(b, y, "spam"))]; }), h = await k.co.health(30, k.now); return { rows: r.rows.flat().sort((x, y) => Number(y.lies === "held") - Number(x.lies === "held") || y.at - x.at).slice(0, 200), boxes: l.length, away: r.away, complaints: h.complaints, moaned: h.moaned }; }),
  /** Fine: it goes to the inbox. Bad: it stays out, and its sender is stopped in every shared mailbox of the group. */
  "group.spam.say": own("spam_and_abuse_desk", async (k, a) => {
    const l = await lookable(k), b = l.find((x) => x.id === a.s("box", 100)), thread = a.n("thread"), fine = a.one("says", ["fine", "bad"]) === "fine"; need(b, "not_yours"); const x = box(k, b!.id), last = (await x.thread(thread)).filter((m) => !m.mine).at(-1); need(last, "message_unknown", String(thread)); const who = plain(last!.from.address);
    if (fine) { await x.person(who, ""); await x.act({ threads: [thread] }, "not_spam", { now: k.now, who: k.who.person }); await k.w.wake(k.who.company, b!.id); return { stopped: 0 }; }
    need(!(await k.co.domains()).some((d) => d.name === domainOf(who)), "spam_ours", who); await x.act({ threads: [thread] }, "spam", { now: k.now, who: k.who.person }); const all = l.filter((y) => y.kind !== "person" || y.id === b!.id), r = await over(all, async (y) => { await box(k, y.id).person(who, "blocked"); }); return { stopped: r.rows.length, who };
  }),
  // ---- first in line
  "group.share": own("first_in_line", (k) => G(k).share(k.now)),
  "group.share.set": own("first_in_line", (k, a) => G(k).shareSet(a.n("all", 0, 100_000_000), a.n("kept", 0, 100_000_000))),
  // ---- tried here first
  "group.tried": own("tried_here_first", async (k) => ({ rows: (await G(k).trials(k.now)).map((t) => ({ ...t, name: NAMES[t.fn] ?? t.fn })) })),
  "group.tried.set": own("tried_here_first", async (k, a) => { await G(k).trialSet(a.l("fns", 500, 80), a.one("state", ["", "trying", "good", "bad"]), { note: a.so("note", 1000).trim(), by: (await k.co.person(k.who.person))?.name ?? "" }, k.now); }),
  // ---- safety copies, and the practice that proves them
  /** Whoever looks at the page also starts the clock, once and for all. */
  "group.rescue": own("rescue_practice", async (k) => { const v = await k.w.own?.["rescue"]?.("start", k.who.company) as RescueState | null | undefined; return v ? { on: true, ...v } : { on: false }; }),
  "group.rescue.ask": own("rescue_practice", async (k, a) => { need(k.w.own?.["rescue"], "rescue_off"); const v = await k.w.own!["rescue"]!("ask", a.one("what", ["copy", "practice"])); need(v, "rescue_off"); return v; }),
  // ---- away to another provider
  "group.move": own("moving_tool", async (k) => { const v = await k.w.own?.["house"]?.("state") as HouseState | null | undefined; return v ? { on: true, ...v } : { on: false }; }),
  /** Everything comes to the house where this is pressed. */
  "group.move.start": { ...own("moving_tool", async (k) => { const v = await k.w.own?.["house"]?.("start"); need(v, "house_none"); return v; }), sure: "region" },
  // ---- the emergency way in
  "group.emergency": own("emergency_way_in", async (k) => {
    const people = (await k.co.people()).filter((p) => p.state === "on"), sure = await G(k).proven(), ours = new Set((await k.co.domains()).map((d) => d.name)); const owners = await Promise.all(people.filter((p) => p.admin === "owner").map(async (p) => { const l = await loginOf(k, p.id), w = l ? await k.w.signin(l.shard).ways(l.id) : null, back = w?.back ?? ""; return { id: p.id, name: p.name, me: p.id === k.who.person, second: !!w && (w.totp || w.keys.length > 0), codes: w?.backups ?? 0, /** Never the address itself, except one's own. */ back: p.id === k.who.person ? back : "", has: back !== "", inside: back !== "" && ours.has(domainOf(back)), proven: back && sure[p.id]?.address === back ? sure[p.id]!.at : 0 }; }));
    return { owners, others: people.filter((p) => p.admin !== "owner" && p.login).map((p) => ({ id: p.id, name: p.name })) };
  }),
  /** One's own address outside gets six digits, to see that it still reaches one. */
  "group.emergency.try": own("emergency_way_in", async (k) => {
    const l = await loginOf(k, k.who.person), to = l ? (await k.w.signin(l.shard).ways(l.id)).back : ""; need(to, "back_none"); need(!(await k.co.domains()).some((d) => d.name === domainOf(to)), "back_inside", to); const digits = String(crypto.getRandomValues(new Uint32Array(1))[0]! % 1_000_000).padStart(6, "0"), host = new URL(k.w.site).hostname, say = `Your code is ${digits}. It works for 15 minutes.\n\nSomebody who owns the group's mail pressed "Try it" to see whether this address still reaches them. If that wasn't you, do nothing.`;
    await G(k).proveAsk(k.who.person, to, await sha256Hex(utf8(`${k.who.person} ${digits}`)), k.now); await k.w.out(k.who.company, { key: `prove:${k.who.person}:${k.now}`, mailbox: "", from: `security@${host}`, to: [to], raw: buildMail({ from: { name: "", address: `security@${host}` }, to: [{ name: "", address: to }], subject: `${digits} is your code`, text: say, date: k.now, mid: `prove.${randomName(10)}@${host}`, more: [["Auto-Submitted", "auto-generated"]] }) }); return { to };
  }),
  "group.emergency.said": own("emergency_way_in", async (k, a) => G(k).proveSay(k.who.person, await sha256Hex(utf8(`${k.who.person} ${a.s("code", 12).replace(/\D/g, "")}`)), k.now)),
};
