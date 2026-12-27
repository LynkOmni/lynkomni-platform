/** The engine's side of the door (api.ts), made from the same world the post room works in, and the short warnings about signing in that go into a person's own mailboxes. */
import { buildMail } from "./build.js";
import { NO_PROOF, toParcel } from "./parcel.js";
import type { ApiWorld, Tier } from "./api.js";
import type { Far, World } from "./post.js";
import type { Notice, SignIn, Told } from "./signin.js";
import type { Shares } from "./share.js";
import { escapeText } from "./clean.js";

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
  backup_low: ["Few backup codes are left", "You have two backup codes or fewer. Make new ones in the security settings."],
};
export function noticeWords(t: Pick<Told, "what" | "device">): { subject: string; text: string } { const f = (s: string): string => s.replace("{device}", t.device.replace(/[\x00-\x1f]/g, " ") || "another device"); return { subject: f(WORDS[t.what][0]), text: f(WORDS[t.what][1]) }; }

export interface Beside { app: string; site: string; signin(shard: string): Far<SignIn>; shares(company: string, mailbox: string): Far<Shares>; tier(company: string): Promise<Tier>; wayBack(to: string, code: string, opens: number): Promise<void>; now?(): number; broke?(ref: string, e: unknown): void }
export function apiWorld(w: World, x: Beside): ApiWorld {
  const host = new URL(x.site).hostname;
  return { signin: x.signin, shares: x.shares, tier: x.tier, wayBack: x.wayBack, company: (id) => w.company(id), mailbox: (c, id) => w.mailbox(c, id), keeper: (c, b) => w.keeper(c, b), wake: (c, id) => w.wake(c, id), now: x.now ?? Date.now, broke: x.broke ?? ((ref, e) => console.error("mail", ref, e)),
    warn: async (company, mailbox, key, t) => {
      const box = await w.company(company).mailbox(mailbox), s = noticeWords(t), from = { name: x.app, address: `security@${host}` }, raw = buildMail({ from, to: [{ name: box.name, address: box.address }], subject: s.subject, text: s.text, html: `<p>${escapeText(s.text)}</p>`, date: t.at, mid: `warning.${key}@${host}`, more: [["Auto-Submitted", "auto-generated"]] });
      const { parcel } = await toParcel(raw, "", { ...NO_PROOF, spf: "pass", dkim: "pass", dmarc: "pass", seals: [host] }, t.at), k = w.keeper(company, box.branch), at = k.key(parcel.family); await k.hold(at, mailbox, t.at); await k.save(at, raw);
      const got = await w.mailbox(company, mailbox).deliver({ ...parcel, raw: at }, { place: "inbox", wroteTo: box.address, steps: [], path: [], up: "", answered: true, bill: false, mine: [box.address], now: t.at }); if (got.jobs) await w.wake(company, mailbox);          // a warning stays with the person: it never climbs and is never answered
    } };
}
