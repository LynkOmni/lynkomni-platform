/** The engine's side of the door (api.ts), made from the same world the post room works in, and the short warnings about signing in that go into a person's own mailboxes. */
import type { Places } from "./ownlook.js";
import { homeOf, linkTo } from "./place.js";
import { NotNow, type Dns } from "./dns.js";
import { NO_HOME, type Home } from "./domain.js";
import { buildMail } from "./build.js";
import { NO_PROOF, toParcel } from "./parcel.js";
import type { ApiWorld, Tier } from "./api.js";
import { PostRoom, type Far, type Outgoing, type World } from "./post.js";
import type { Fetcher, Poster } from "./outside.js";
import type { Notice, SignIn, Told } from "./signin.js";
import type { Shares } from "./share.js";
import { escapeText } from "./clean.js"; import type { Smart } from "./smart.js";

const WORDS: Record<Notice, [string, string]> = {
  new_device: ["New sign-in on {device}", "Somebody signed in to your mail on {device}. If this was you, there is nothing to do. If not, sign out everywhere and choose a new password."],
  password_changed: ["Your password was changed", "The password of your mail was changed on {device}. Every other device was signed out."],
  way_added: ["A new way to sign in was added", "A new way to sign in was added on {device}. If this wasn't you, remove it and sign out everywhere."],
  way_removed: ["A way to sign in was removed", "A way to sign in was removed on {device}."],
  recovery_asked: ["Somebody asked to get back into your mail", "Somebody asked for a way back into your mail ({device}). If this wasn't you, press Stop it in the security settings now. Until it opens, nothing changes."],
  recovery_stopped: ["The way back in was stopped", "The way back in was stopped on {device}. Nothing was changed."],
  recovery_done: ["Your mail was opened again", "Somebody got back into your mail on {device} and chose a new password. Every device was signed out."],
  signed_out_everywhere: ["Signed out everywhere", "Every device was signed out ({device})."],
  key_copied: ["A security key may have been copied", "A security key was used in a way that a real one can't be. It was refused. Please remove that key and add a new one."],
  backup_used: ["A backup code was used", "One of your backup codes was used on {device}. Each code works once."],
  password_known: ["Somebody knows your password", "Somebody typed the right password of your mail on {device}, but couldn't do the second step, so your mail stayed closed. If this was you, there is nothing to do. If not, choose a new password now in the security settings."],
  session_moved: ["Somebody used a sign-in of yours in another country", "An open sign-in of yours was used on {device} in another country, so we ended it at once. Sign in again on your own device, sign out everywhere, and choose a new password."],
  signed_in: ["You signed in on {device}", "Your mail is under Attack mode, so you hear of every sign-in. This one was on {device}. If it wasn't you, sign out everywhere now and tell the people who run your mail."],
  target_on: ["Your mail is under Attack mode now", "Your mail has extra protection now ({device}). Only a passkey opens it. If you have none yet, make one in the security settings: until then you sign in as before."],
  target_off: ["Attack mode is off", "The extra protection of your mail was switched off on {device}. If you didn't expect this, ask the people who run your mail."],
  backup_low: ["Few backup codes are left", "You have two backup codes or fewer. Make new ones in the security settings."],
};
export function noticeWords(t: Pick<Told, "what" | "device">): { subject: string; text: string } { const f = (s: string): string => s.replace("{device}", t.device.replace(/[\x00-\x1f]/g, " ") || "another device"); return { subject: f(WORDS[t.what][0]), text: f(WORDS[t.what][1]) }; }

/** The email that carries a way back in. It goes to the person's address outside and says when it opens. */
export function wayBackMail(x: { app: string; site: string }, to: string, code: string, opens: number, now: number): Outgoing {
  const host = new URL(x.site).hostname, link = linkTo(x.site, `back=${code}`), hours = Math.max(0, Math.round((opens - now) / 3_600_000)), say = [`Somebody asked for a way back into your ${x.app} account.`, `If this was you, open this link in ${hours} hours, on the device you use most:`, link, "The link alone opens nothing: you still need your passkey, your authenticator code or a backup code.", "If this wasn't you, do nothing. Your account stays closed to whoever asked."];
  return { key: `back:${code.slice(0, 12)}`, mailbox: "security", from: `security@${host}`, to: [to], raw: buildMail({ from: { name: x.app, address: `security@${host}` }, to: [{ name: "", address: to }], subject: `Your way back into ${x.app}`, text: say.join("\n\n"), html: say.map((l) => `<p>${l === link ? `<a href="${escapeText(link)}">${escapeText(link)}</a>` : escapeText(l)}</p>`).join(""), date: now, mid: `back.${code.slice(3, 15)}@${host}`, more: [["Auto-Submitted", "auto-generated"]] }) };
}
export interface Beside { own?: ApiWorld["own"]; /** The key of the desk that runs the sold app. */ deskKey?: string; house?: ApiWorld["house"]; planHouse?: ApiWorld["planHouse"]; /** The list of checked businesses. */ checks?: import("./checked.js").Checked; /** LynkCheck, for a business that wants the mark. */ markHouse?(company: string): Promise<import("./checked.js").MarkHouse | null>; /** What this server can promise about encryption. */ safe?: { lines: boolean; vault: boolean; /** Whether it can tell from which country somebody asks. */ country?: boolean }; app: string; site: string; signin(shard: string): Far<SignIn>; shares(company: string, mailbox: string): Far<Shares>; blob(key: string): Promise<Uint8Array | null>; /** The key a company's other services and its mail share. */ sideKey?(company: string): Promise<string>; /** Where companies get a web address of their own. */ places?: Places; /** Lists of dangerous places on the web that answer over the name service, as their names. */ linkLists?: string[]; fetcher?: Fetcher; /** Speaks with the page of a company's accounts. */ talk?: import("./sso.js").Talk; poster?: Poster; smart?: Smart; dns?: Dns; pushKey?(): Promise<string>; /** Where the mail of our own domains arrives; the running server is told when it is set up. */ home?(domain: string): Promise<Home>; tier(company: string): Promise<Tier>; wayBack(to: string, code: string, opens: number): Promise<void>; now?(): number; broke?(ref: string, e: unknown): void }
const never = async (n: string): Promise<never> => { throw new NotNow(n); };
export function apiWorld(w: World, x: Beside): ApiWorld {
  const host = new URL(x.site).hostname;
  return { ...(x.safe ? { safe: x.safe } : {}), site: homeOf(x.site), out: (c, m) => w.send(c, m), registry: () => w.registry(), blob: x.blob, ...(x.own ? { own: x.own } : {}), ...(x.talk ? { talk: x.talk } : {}), ...(w.regions ? { regions: w.regions } : {}), ...(x.house ? { house: x.house } : {}), ...(x.planHouse ? { planHouse: x.planHouse } : {}), ...(x.deskKey ? { deskKey: x.deskKey } : {}), ...(x.checks ? { checks: x.checks } : {}), ...(x.markHouse ? { markHouse: x.markHouse } : {}), fetcher: x.fetcher ?? (async () => { throw new Error("no_outside"); }), poster: x.poster ?? (async () => { throw new Error("no_outside"); }), dns: x.dns ?? { txt: never, a: never, aaaa: never, mx: never }, home: x.home ?? (async () => NO_HOME), signin: x.signin, shares: x.shares, tier: x.tier, wayBack: x.wayBack, ...(x.pushKey ? { pushKey: x.pushKey } : {}), ...(x.smart ? { smart: x.smart } : {}), ...(x.places ? { places: x.places } : {}), ...(x.linkLists?.length ? { linkLists: x.linkLists } : {}), ...(w.work ? { work: (c: string) => w.work!(c) } : {}), ...(w.alertsFrom?.length ? { alertsFrom: w.alertsFrom } : {}), company: (id) => w.company(id), mailbox: (c, id) => w.mailbox(c, id), ...(w.dial ? { dial: w.dial.bind(w) } : {}), ...(w.lanes ? { lanes: w.lanes } : {}), keeper: (c, b) => w.keeper(c, b), letIn: (m) => new PostRoom(w).receive(m), inName: (c, m, now, most) => new PostRoom(w).inName(c, m, now, most), ...(x.sideKey ? { sideKey: x.sideKey } : {}), wake: (c, id) => w.wake(c, id), now: x.now ?? Date.now, broke: x.broke ?? ((ref, e) => console.error("mail", ref, e)),
    warn: async (company, mailbox, key, t) => {
      const box = await w.company(company).mailbox(mailbox), s = "say" in t ? t.say : noticeWords(t), from = { name: x.app, address: `security@${host}` }, raw = buildMail({ from, to: [{ name: box.name, address: box.address }], subject: s.subject, text: s.text, html: s.text.split("\n\n").map((l) => `<p>${escapeText(l)}</p>`).join(""), date: t.at, mid: `warning.${key}@${host}`, more: [["Auto-Submitted", "auto-generated"]] });
      const { parcel } = await toParcel(raw, "", { ...NO_PROOF, spf: "pass", dkim: "pass", dmarc: "pass", seals: [host] }, t.at), k = w.keeper(company, box.branch), at = k.key(parcel.family); await k.hold(at, mailbox, t.at); await k.save(at, raw);
      const got = await w.mailbox(company, mailbox).deliver({ ...parcel, raw: at }, { place: "inbox", wroteTo: box.address, steps: [], path: [], up: "", answered: true, bill: false, mine: [box.address], now: t.at, warning: "say" in t ? "plain" : "loud" }); if (got.jobs) await w.wake(company, mailbox);          // a warning stays with the person: it never climbs and is never answered
    } };
}
