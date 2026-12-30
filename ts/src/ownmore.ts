/** What a person can do in their own chats beside writing, second part (CHAT; every option the leader has, on screen): send a message on to
 *  other chats, call a business, and ask everyone in a shared chat. The rules are catalog/chat-world.v1.json (deal.own.send_on, team, shared)
 *  with ts/src/chatcall.ts, ts/src/chatspeech.ts and ts/src/chatgroup.ts; ts/src/ownchatview.ts holds this part. A call is a practice call
 *  until the call partner is signed; nothing of a call is recorded and its captions are gone when it ends. */
import { CallDesk } from "./chatcall.js";
import type { ChatCall } from "./chatcall.js";
import { LiveShared } from "./chatgroup.js";
import type { ShAbout, ShVote } from "./chatgroup.js";
import { LiveCaptions } from "./chatspeech.js";
import type { ChatMsg } from "./chatview.js";
import { CHAT_WORLD } from "./chatworld.generated.js";
import { copyFieldHtml } from "./copyfield.js";
import { noticeHtml } from "./errorbox.js";

export const OM_ME = "me";
const OM_ABOUT: Readonly<Record<ShAbout, string>> = { order: "oc_ab_order", booking: "oc_ab_booking", trip: "oc_ab_trip", repair: "oc_ab_repair", school_trip: "oc_ab_school_trip", bill: "oc_ab_bill" };
const OM_ON = CHAT_WORLD.deal.own.send_on, OM_SHARED = CHAT_WORLD.shared, OM_MIN = 60_000, OM_THEM = "them", OM_BACK = [30, 60, 180] as const;
export interface OmPort {
  t: (k: string, v?: Record<string, string | number>) => string; icon: (id: string, cls?: string) => string; esc: (s: string) => string; lang: () => string; clock: (at: number) => string; now: () => number; chip: (s: "sent" | "queued") => string; online: () => boolean;
  /** The person's own chats that can be written to now, never a locked, blocked or left one. */
  chats: () => { id: string; name: string }[]; name: (conv: string) => string;
  /** Sample words the business says on the practice call, in another language, and LynkOmni's own translation of them. */
  said: () => { lang: string; text: string }; /** A code nobody can guess, for a link into a shared chat, and its whole address. */ code: () => string; link: (code: string) => string; money: (minor: number) => string; reads: (text: string, from: string, to: string) => string | null | undefined;
}
/** What the page does itself: sends a message on, or puts a card into the open chat. */
export interface OmDone { /** The person joined a shared chat through a link: its own id and what it is about. */ joined?: { id: string; about: ShAbout; from: string }; on?: { msg: string; to: string[] }; card?: { kind: string; label: string } }

/** A message may be sent on when it is words, a photo or a file, and still there. */
export function omMay(m: ChatMsg): boolean { return !m.removed && !m.line && !m.agentOnly && (m.card ? m.card.kind !== "text" && (OM_ON.kinds as readonly string[]).includes(m.card.kind) : !!m.text.trim()); }

export class OwnMore {
  /** The message being sent on, and the chats picked for it. */
  onMsg = ""; readonly onTo = new Set<string>(); /** The chats the last one went to, said until the next step. */ went: string[] = []; /** Messages that came from another chat, as both sides see it. */ readonly sentOn = new Set<string>();
  readonly desk = new CallDesk("max"); calling = false; private caps = new LiveCaptions((x, from, to) => this.p.reads(x, from, to) ?? null); private step = 0; private back: number = OM_BACK[0];
  readonly shared = new LiveShared("max", () => this.p.code()); /** The page's shared chats, by the chat's own id. */ readonly groups = new Map<string, string>();
  /** The code of a link somebody sent, while the person has not answered yet. */ opening = "";
  asking: { q: string; o: string[] } | null = null; leaving = false; /** The link shown to pass on. */ inviting = false; private bad = "";
  constructor(private p: OmPort) {}
  private t = (k: string, v?: Record<string, string | number>): string => this.p.t(k, v);
  private at = (): number => Math.floor(this.p.now() / OM_MIN);
  private btn(act: string, word: string, cls = "secondary", more = ""): string { return `<button type="button" class="${cls}" data-act="oc:${this.p.esc(act)}"${more}>${this.p.esc(word)}</button>`; }
  private minutes(n: number): string { return new Intl.NumberFormat(this.p.lang(), { style: "unit", unit: n < 60 ? "minute" : "hour", unitDisplay: "long" }).format(n < 60 ? n : n / 60); }
  /** Leaving a chat: what was half chosen goes. A call goes on. */
  leave(): void { this.onMsg = ""; this.onTo.clear(); this.calling = false; this.asking = null; this.leaving = false; this.inviting = false; this.bad = ""; this.went = []; }

  // ---- sending a message on ------------------------------------------------------------------------------------------------------
  onButton(m: ChatMsg): string { return omMay(m) ? this.btn(`on:${m.id}`, this.t("oc_on")) : ""; }
  onHtml(conv: string, words: string): string {
    const e = this.p.esc; if (!this.onMsg) return this.went.length ? `<p class="pc-note" role="status">${this.p.chip(this.p.online() ? "sent" : "queued")}<span data-names="off" dir="auto">${e(this.went.map((x) => this.p.name(x)).join(", "))}</span></p>` : "";
    const all = this.p.chats().filter((c) => c.id !== conv), full = this.onTo.size >= OM_ON.chats_max;
    return `<div class="oc-box" role="group" aria-labelledby="oc-on-h"><p id="oc-on-h"><strong>${e(this.t("oc_on_to", { n: OM_ON.chats_max }))}</strong></p><p class="oc-text" dir="auto">${e([...words].slice(0, 80).join(""))}</p><div class="pc-picks" data-order="alpha" data-menu="chats:send_on">${all.map((c) => { const on = this.onTo.has(c.id); return this.btn(`onto:${c.id}`, c.name, "secondary", ` data-names="off" data-label="${e(c.name)}" aria-pressed="${on}"${full && !on ? " disabled" : ""}`); }).join("")}</div><p class="pc-sub">${e(this.t("oc_on_sees"))}</p><div class="actions">${this.btn("onsend", this.t("oc_on"), "primary", this.onTo.size ? "" : " disabled")}${this.btn("onno", this.t("ch_cancel"))}</div></div>`;
  }
  onNote(m: ChatMsg): string { return this.sentOn.has(m.id) && !m.removed ? `<span class="oc-notes"><span class="oc-note">${this.p.esc(this.t("oc_on_note"))}</span></span>` : ""; }

  // ---- a call -------------------------------------------------------------------------------------------------------------------
  live(): ChatCall | undefined { return [...this.desk.calls.values()].find((c) => c.ended === null); }
  /** A call with this chat ends at once: the chat was ended or deleted, or the business blocked. */
  endHere(conv: string): void { const c = this.live(); if (c?.conv === conv) this.hang(c); this.desk.backs = this.desk.backs.filter((b) => b.conv !== conv); }
  private hang(c: ChatCall): void { this.desk.end(c.id, this.at()); this.caps.end(); }
  callButton(): string { return this.btn("call", this.t("oc_call"), "secondary", ` aria-expanded="${this.calling || !!this.live()}"`); }
  callHtml(conv: string): string {
    const c = this.live(); if (!c && (!this.calling || !this.p.chats().some((x) => x.id === conv))) return "";
    const e = this.p.esc, now = this.at(), soon = `<p class="pc-note">${this.p.icon("ui-info")}<span>${e(this.t("cw_cl_soon"))} ${e(this.t("oc_norec"))}</span></p>`;
    if (c) return `<div class="oc-box oc-call">${soon}${this.onCall(c, now)}</div>`;
    const off = this.p.online() ? "" : ` disabled data-why="${e(this.t("pn_needs_net"))}"`, wait = this.desk.backs.find((b) => b.conv === conv && !b.done && b.at > now), past = [...this.desk.calls.values()].filter((x) => x.conv === conv && x.ended !== null).slice(-3);
    return `<div class="oc-box oc-call">${soon}<div class="pc-picks" data-order="fixed" data-why="most_used">${this.btn("callnow", this.t("cw_cl_start"), "primary", off)}${this.btn("callvideo", this.t("cw_sp_video"), "secondary", off)}</div>${wait ? `<p role="status">${e(this.t("cw_cl_backs", { n: wait.at - now }))}</p><div class="actions">${this.btn("backno", this.t("ch_cancel"))}</div>`
      : `<p id="oc-back-h"><strong>${e(this.t("cw_cl_back"))}</strong></p><div class="pc-picks" role="group" aria-labelledby="oc-back-h" data-order="fixed" data-why="time_size">${OM_BACK.map((n) => this.btn(`backin:${n}`, this.minutes(n), "secondary", off)).join("")}</div>`}${past.length ? `<p class="pc-sub">${past.map((x) => `${e(this.t("oc_call"))}: ${e(this.p.clock(x.ended! * OM_MIN))} · ${e(this.minutes(Math.max(1, this.desk.minutes(x.id, now))))}`).join("<br>")}</p>` : ""}</div>`;
  }
  private onCall(c: ChatCall, now: number): string {
    const e = this.p.esc, gone = c.brokeAt !== null, on = this.caps.wants(OM_ME), who = this.p.name(c.conv);
    const lines = on ? this.caps.see(OM_ME, this.p.lang()).map((x) => `<p><strong data-names="off">${e(x.who === OM_ME ? this.t("oc_you") : who)}</strong>: <span dir="auto" lang="${e(x.lang)}">${e(x.text)}</span>${x.note === "live" ? `<br><span class="pc-sub">${e(this.t("cw_sp_live"))}</span>` : x.note === "original" ? `<br><span class="pc-sub">${e(this.t("cw_sp_orig"))}</span>` : ""}${x.original ? `<br><span class="pc-sub" dir="auto" lang="${e(x.from)}">${e(x.original)}</span>` : ""}</p>`).join("") : "";
    const state = gone ? this.t("cw_cl_dropped", { n: Math.max(0, CHAT_WORLD.team.call_break_minutes - (now - c.brokeAt!)) }) : this.t("cw_cl_now", { n: this.desk.minutes(c.id, now) });
    return `<p role="status"><strong data-names="off" dir="auto">${e(who)}</strong><br>${e(state)}</p>${gone ? "" : lines}<div class="pc-picks" data-order="fixed" data-why="most_used">${this.btn("callend", this.t("cw_cl_end"), "primary")}${gone ? this.btn("callon", this.t("cw_cl_on")) : `${this.btn("callcap", this.t(on ? "cw_sp_off" : "cw_sp_on"))}${on && this.step < 2 ? this.btn("callnext", this.t("cw_sp_next")) : ""}${this.btn("calldrop", this.t("cw_cl_drop"))}`}</div>`;
  }

  // ---- a shared chat: who is here, and asking everyone -----------------------------------------------------------------------------
  /** The page's sample shared chat: another customer opened it, asked a question, and somebody answered. */
  sample(conv: string, o: { record: string; opener: string; friend: string; staff: string; me: string; question: string; options: string[]; /** Who takes what, at which price in whole minor units, and the delivery all share. */ order: [string, string, number][]; shared: number }): string {
    const S = this.shared, at = this.at() - 40, id = S.open({ about: "order", record: o.record, by: "g1", name: o.opener }, at).id!; this.groups.set(conv, id);
    const code = S.invite(id, "g1", at).code!; for (const [who, name, staff] of [["g2", o.friend, false], ["g3", o.staff, true], [OM_ME, o.me, false]] as const) S.join(code, { id: who, name, staff }, true, at);
    const v = S.ask(id, "g1", o.question, o.options, at + 1).id!; S.vote(id, v, "g2", 0);
    for (const [who, sku, price] of o.order) S.order(id, who, sku, 1, price); S.agree(id, "g1", o.shared); S.paid(id, "g1", S.owe(id)[0]!.owes, "sample-g1"); return v;
  }
  /** A link to a shared chat was opened: what it is about and who sent it, and nothing else. Every link that does not work says the same. */
  joinHtml(): string {
    if (!this.opening) return ""; const e = this.p.esc, w = this.shared.peek(this.opening, this.at());
    if (!w) return noticeHtml(this.p.t, { level: "error", text: this.t("oc_j_bad"), how: this.t("oc_j_new"), also: [{ label: this.t("ch_cancel"), act: "oc:joinno" }] });
    return `<div class="oc-box oc-join" role="group" aria-labelledby="oc-j-h"><p id="oc-j-h"><strong>${e(this.t("oc_j_who", { name: w.from }))}</strong></p><p>${e(this.t(OM_ABOUT[w.about]))}</p><p class="pc-sub">${e(this.t("oc_j_see"))}</p><div class="actions">${this.btn("joinyes", this.t("oc_j_yes"), "primary", this.p.online() ? "" : ` disabled data-why="${e(this.t("pn_needs_net"))}"`)}${this.btn("joinno", this.t("ch_cancel"))}</div></div>`;
  }
  /** The page's sample link: somebody else's shared chat about a trip. */
  sampleLink(from: string, record: string): string { const S = this.shared, at = this.at(), id = S.open({ about: "trip", record, by: "g9", name: from }, at).id!; return S.invite(id, "g9", at).code!; }
  private find(vote: string): { chat: string; v: ShVote } | null { for (const c of this.shared.chats.values()) { const v = c.votes.find((x) => x.id === vote); if (v) return { chat: c.id, v }; } return null; }
  isIn(conv: string): boolean { const c = this.shared.chats.get(this.groups.get(conv) ?? ""); return !!c && c.ended === null && c.people.some((x) => x.id === OM_ME && x.left === null); }
  /** The others answer the question (the practice version's sample people). */
  others(vote: string): void { const f = this.find(vote); if (!f) return; for (const [i, who] of ["g1", "g2"].entries()) if (!f.v.votes.has(who)) this.shared.vote(f.chat, vote, who, i % f.v.options.length); }
  pollHtml(vote: string): string {
    const f = this.find(vote); if (!f) return ""; const e = this.p.esc, r = this.shared.result(f.chat, vote), all = r.counts.reduce((a, b) => a + b, 0), mine = f.v.votes.get(OM_ME), here = [...this.groups].some(([conv, id]) => id === f.chat && this.isIn(conv)), off = f.v.closed || !here || !this.p.online();
    const rows = f.v.options.map((o, i) => `<button type="button" class="secondary oc-opt" data-act="oc:vote:${e(vote)}:${i}" aria-pressed="${mine === i}"${off ? " disabled" : ""}><span dir="auto">${e(o)}</span><span class="oc-count">${e(this.t("pp_n_votes", { n: r.counts[i]! }))}</span><progress class="oc-bar" max="${Math.max(1, all)}" value="${r.counts[i]!}" aria-hidden="true"></progress></button>`).join("");
    return `<span class="pc-card oc-bill oc-poll"><strong dir="auto">${e(f.v.question)}</strong><span class="oc-opts" role="group" aria-label="${e(f.v.question)}" data-order="fixed" data-why="numbered">${rows}</span><span role="status">${f.v.closed ? `${e(this.t("oc_p_over"))} ` : ""}${all ? e(r.winner === null ? this.t("oc_p_tie") : this.t("oc_p_lead", { what: f.v.options[r.winner]! })) : ""}</span>${!off && f.v.by === OM_ME ? this.btn(`pollend:${vote}`, this.t("oc_p_end")) : ""}</span>`;
  }
  groupHead(conv: string): string {
    const c = this.shared.chats.get(this.groups.get(conv) ?? ""); if (!c) return ""; const e = this.p.esc, here = c.people.filter((x) => x.left === null);
    return `<header class="pc-head"><span class="pc-who"><span class="pc-name" data-names="off" dir="auto">${e(c.record)}</span><span class="pc-user">${e(this.t("oc_g_sub", { n: here.length }))}</span></span></header>${this.isIn(conv) ? `<p class="pc-note">${this.p.icon("ui-info")}<span>${e(this.t("oc_g_all"))} <span data-names="off" dir="auto">${e(here.map((x) => x.name).join(", "))}</span></span></p>` : ""}`;
  }
  /** Above the writing line of a shared chat: the question being written, or that the person left. */
  groupBefore(conv: string): string {
    const e = this.p.esc; if (!this.isIn(conv)) return `<p class="pc-note" role="status">${this.p.icon("ui-signout")}<span>${e(this.t("oc_g_left"))}</span></p>`;
    const a = this.asking; if (!a) return "";
    const f = (id: string, act: string, label: string, val: string, hint: string): string => `<label class="field" for="${id}"><span>${e(label)}</span><input id="${id}" data-in="oc:${act}" value="${e(val)}" placeholder="${e(hint)}" autocomplete="off" maxlength="80"></label>`;
    return `<div class="oc-box" role="group" aria-label="${e(this.t("oc_poll"))}">${f("oc-pq", "pq", this.t("pc_card_poll"), a.q, this.t("oc_g_s1"))}${a.o.map((o, i) => f(`oc-po${i}`, `po:${i}`, this.t("oc_p_o", { n: i + 1 }), o, this.t(`oc_g_o${(i % 3) + 1}`))).join("")}${this.bad ? noticeHtml(this.p.t, { level: "error", text: this.t("oc_p_why"), how: this.t("oc_p_why_how") }) : ""}<div class="pc-picks" data-order="fixed" data-why="steps">${this.btn("pollsend", this.t("oc_p_send"), "primary")}${a.o.length < OM_SHARED.options_max ? this.btn("pollmore", this.t("oc_p_more")) : ""}${this.btn("pollno", this.t("ch_cancel"))}</div></div>`;
  }
  groupChoices(conv: string): string {
    if (!this.isIn(conv)) return this.payHtml(conv);
    return `${this.payHtml(conv)}<div class="pc-picks" data-order="fixed" data-why="most_used">${this.btn("poll", this.t("oc_poll"))}${this.btn("ginvite", this.t("pp_invite"), "secondary", ` aria-expanded="${this.inviting}"${this.p.online() ? "" : ` disabled data-why="${this.p.esc(this.t("pn_needs_net"))}"`}`)}${this.btn("gleave", this.t("oc_g_leave"))}</div>${this.inviteHtml(conv)}${this.leaving ? noticeHtml(this.p.t, { level: "warning", text: this.t("oc_g_leave_ask"), fix: { label: this.t("oc_g_leave"), act: "oc:gleaveyes" }, also: [{ label: this.t("ch_cancel"), act: "oc:gleaveno" }] }) : ""}`;
  }
  /** Who pays what: each their own things and an equal part of what is shared. It stays the same whoever leaves; paid only when the payment provider says so. */
  mine(conv: string): number { return this.shared.stillOwed(this.groups.get(conv) ?? "").find((x) => x.person === OM_ME)?.owes ?? 0; }
  mePaid(conv: string, amount: number, ref: string): void { this.shared.paid(this.groups.get(conv) ?? "", OM_ME, amount, ref); }
  private payHtml(conv: string): string {
    const c = this.shared.chats.get(this.groups.get(conv) ?? ""), e = this.p.esc; if (!c?.frozen) return ""; const left = new Map(this.shared.stillOwed(c.id).map((x) => [x.person, x.owes])), due = left.get(OM_ME) ?? 0;
    const rows = c.frozen.map((x) => `<li><span data-names="off" dir="auto">${e(c.people.find((q) => q.id === x.person)?.name ?? "")}</span><strong>${e(this.p.money(x.owes))}</strong><span class="oc-note">${e(this.t(left.get(x.person) ? "ck_due" : "oc_paid"))}</span></li>`).join("");
    return `<p id="oc-owe-h"><strong>${e(this.t("oc_g_who"))}</strong></p><ul class="oc-owe" role="list" aria-labelledby="oc-owe-h" data-order="fixed" data-why="time_size">${rows}</ul>${due > 0 ? `<div class="actions">${this.btn(`pay:${conv}`, this.t("pn_pay_now", { amount: this.p.money(due) }), "primary", this.p.online() ? "" : ` disabled data-why="${e(this.t("pn_needs_net"))}"`)}</div>` : ""}`;
  }
  private inviteHtml(conv: string): string {
    const l = this.shared.chats.get(this.groups.get(conv) ?? "")?.link, e = this.p.esc; if (!this.inviting || !l || l.ends <= this.at()) return ""; const at = this.p.link(l.code);
    return `<div class="oc-box">${copyFieldHtml(this.p.t, { name: this.t("pp_invite"), value: at, shown: at.slice(8) })}<p class="pc-sub">${e(this.t("oc_g_link", { time: this.p.clock(l.ends * OM_MIN) }))}</p><div class="actions">${this.btn("gunlink", this.t("oc_g_unlink"))}</div></div>`;
  }
  /** Typing in the question's boxes; nothing is drawn again. */
  typed(k: string, value: string): void { if (!this.asking) return; if (k === "pq") this.asking.q = value; else if (k.startsWith("po:")) this.asking.o[Number(k.slice(3))] = value; }

  act(a: string, conv: string): OmDone {
    const [k = "", x = "", y = ""] = a.split(":"), now = this.at(), c = this.live(), g = this.groups.get(conv) ?? ""; this.bad = ""; this.went = [];
    switch (k) {
      case "on": this.onMsg = x; this.onTo.clear(); break; case "onno": this.onMsg = ""; this.onTo.clear(); break;
      case "onto": if (!this.onTo.delete(x) && this.onTo.size < OM_ON.chats_max && x !== conv && this.p.chats().some((q) => q.id === x)) this.onTo.add(x); break;
      case "onsend": { const open = new Set(this.p.chats().map((q) => q.id)), to = [...this.onTo].filter((q) => open.has(q)), msg = this.onMsg; if (!msg || !to.length) break; this.onMsg = ""; this.onTo.clear(); if (to.length > 1) this.went = to; return { on: { msg, to } }; }
      case "call": this.calling = !this.calling; break;
      case "callnow": case "callvideo": if (c || !this.p.online() || !this.p.chats().some((q) => q.id === conv)) break; this.caps = new LiveCaptions((s, from, to) => this.p.reads(s, from, to) ?? null); this.step = 0; this.desk.call(conv, k === "callnow" ? "call" : "video", [{ id: OM_ME, device: "phone", lang: this.p.lang() }, { id: OM_THEM, device: "computer", lang: "en" }], now); break;
      case "callend": if (c) { this.hang(c); this.calling = true; } break;
      case "calldrop": if (c) this.desk.broke(c.id, OM_ME, now); break;
      case "callon": if (c && !this.desk.back(c.id, OM_ME, now).ok) this.caps.end(); break;
      case "callcap": this.caps.want(OM_ME, !this.caps.wants(OM_ME)); break;
      case "callnext": { const s = this.p.said(), n = ++this.step; this.caps.heard({ who: OM_THEM, n: 1, rev: n, lang: s.lang, at: 1, sure: 9500, final: n > 1, text: n > 1 ? s.text : s.text.split(" ").slice(0, 3).join(" ") }); break; }
      case "backin": if (this.p.online() && (OM_BACK as readonly number[]).includes(Number(x))) { this.desk.backs = this.desk.backs.filter((b) => b.conv !== conv); this.desk.callBack(conv, now + Number(x), now); } break;
      case "backno": this.desk.backs = this.desk.backs.filter((b) => b.conv !== conv); break;
      case "vote": { const f = this.find(x); if (f && this.p.online()) this.shared.vote(f.chat, x, OM_ME, Number(y)); break; }
      case "pollend": { const f = this.find(x); if (f && this.p.online()) this.shared.closeVote(f.chat, x, OM_ME); break; }
      case "poll": this.asking = this.asking ? null : { q: "", o: ["", ""] }; break; case "pollno": this.asking = null; break;
      case "pollmore": if (this.asking && this.asking.o.length < OM_SHARED.options_max) this.asking.o.push(""); break;
      case "pollsend": { if (!this.asking) break; const r = this.shared.ask(g, OM_ME, this.asking.q, this.asking.o, now); if (!r.ok) { this.bad = r.why ?? "options"; break; } this.asking = null; return { card: { kind: "poll", label: r.id! } }; }
      case "ginvite": this.inviting = !this.inviting; if (this.inviting && !(this.shared.chats.get(g)?.link && this.shared.chats.get(g)!.link!.ends > now)) this.shared.invite(g, OM_ME, now); break; case "gunlink": this.shared.stopLink(g, OM_ME); this.inviting = false; break;
      case "joinno": this.opening = ""; break;
      case "joinyes": { const w = this.shared.peek(this.opening, now), r = this.p.online() && w ? this.shared.join(this.opening, { id: OM_ME, name: this.t("oc_you") }, true, now) : null; if (!r?.ok) break; const had = [...this.groups].find(([, id]) => id === r.id)?.[0], id = had ?? r.id!; this.groups.set(id, r.id!); this.opening = ""; return { joined: { id, about: w!.about, from: w!.from } }; }
      case "gleave": this.leaving = true; break; case "gleaveno": this.leaving = false; break;
      case "gleaveyes": this.shared.leave(g, OM_ME, now); this.leave(); break;
    }
    return {};
  }
}
