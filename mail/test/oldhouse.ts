/** An old mail service for the tests: it speaks the language of mail programs over a line that is only memory, writes down everything it was asked, and cuts its answers into odd pieces. */
import type { Dial, Line } from "../src/old.js";
import { fromLatin, join, latin } from "../src/bytes.js";

export interface OldFile { uid: number; flags?: string; labels?: string; raw: Uint8Array | string }
export interface OldRoom { name: string; marks?: string; valid?: number; mails: OldFile[] }
export interface OldHouse { dial: Dial; asked: string[]; calls: string[]; rooms: OldRoom[]; password: string; /** Hangs up after so many emails; counts down. */ cut: number; shut: boolean; /** Words that open it in place of a password. */ words?: Map<string, string> }
export function oldHouse(rooms: OldRoom[], o: { user?: string; password?: string; gmail?: boolean; words?: string; /** One door for many people: whose word it is decides. */ all?: Map<string, OldHouse> } = {}): OldHouse {
  const me: OldHouse = { asked: [], calls: [], rooms, password: o.password ?? "secret", cut: Infinity, shut: false, dial: async (host) => {
    me.calls.push(host); if (me.shut) throw new Error("not_found"); let out: Uint8Array[] = [], hears: (() => void) | null = null, over = false, in_ = "", open: OldRoom | null = null, wrong = "", mine = me;
    const say = (...l: (string | Uint8Array)[]): void => { const b = join(l.map((x) => typeof x === "string" ? fromLatin(x) : x)); for (let i = 0, k = 3; i < b.length; i += k, k = k * 7 % 1021 + 1) out.push(b.slice(i, i + k)); hears?.(); hears = null; }, end = (): void => { over = true; hears?.(); hears = null; };
    const bytes = (r: Uint8Array | string): Uint8Array => typeof r === "string" ? new TextEncoder().encode(r) : r, unq = (s: string): string => s.replace(/^"|"$/g, "").replace(/\\(.)/g, "$1");
    const one = (l: string): void => {
      if (wrong) { const t = wrong; wrong = ""; return say(`${t} NO [AUTHENTICATIONFAILED] Invalid credentials\r\n`); }
      me.asked.push(l.replace(/LOGIN .*/, "LOGIN")); const m = /^(\S+) (UID )?(\S+) ?(.*)$/.exec(l); if (!m) return; const [, tag, , verb, rest] = m, ok = (w = "done"): void => { say(`${tag} OK ${w}\r\n`); };
      switch (verb!.toUpperCase()) {
        case "CAPABILITY": say(`* CAPABILITY IMAP4rev1 ${o.words ?? ""}${o.gmail ? " X-GM-EXT-1" : ""}\r\n`); return ok();
        case "LOGIN": { const w = /^("(?:[^"\\]|\\.)*") ("(?:[^"\\]|\\.)*")$/.exec(rest!); return w && unq(w[1]!) === (o.user ?? "kofi@old.example") && unq(w[2]!) === me.password ? ok() : say(`${tag} NO [AUTHENTICATIONFAILED] Invalid credentials\r\n`); }
        case "AUTHENTICATE": { const w = /^XOAUTH2 (\S+)$/.exec(rest!), s = w ? atob(w[1]!) : "", u = /^user=([^\x01]*)\x01auth=Bearer ([^\x01]*)\x01\x01$/.exec(s); if (u && me.words?.get(u[2]!) === u[1] && (o.all ? o.all.has(u[1]!) : u[1] === (o.user ?? "kofi@old.example"))) { mine = o.all?.get(u[1]!) ?? me; return ok(); } wrong = tag!; return say(`+ ${btoa('{"status":"400"}')}\r\n`); }
        case "LIST": for (const r of mine.rooms) say(`* LIST (\\HasNoChildren${r.marks ? " " + r.marks : ""}) "/" ${/[{\\]/.test(r.name) ? `{${r.name.length}}\r\n${r.name}` : `"${r.name}"`}\r\n`); return ok();
        case "STATUS": { const n = /^"((?:[^"\\]|\\.)*)"/.exec(rest!)![1]!.replace(/\\(.)/g, "$1"), r = mine.rooms.find((x) => x.name === n); if (!r) return say(`${tag} NO\r\n`); say(`* STATUS "${n}" (MESSAGES ${r.mails.length})\r\n`); return ok(); }
        case "EXAMINE": { const n = unq(rest!); open = mine.rooms.find((x) => x.name === n) ?? null; if (!open) return say(`${tag} NO no such folder\r\n`); say(`* ${open.mails.length} EXISTS\r\n* OK [UIDVALIDITY ${open.valid ?? 1}] ok\r\n`); return ok("[READ-ONLY] done"); }
        case "SEARCH": { const from = Number(/UID (\d+):/.exec(rest!)![1]), l = open!.mails.map((x) => x.uid), hit = l.filter((u) => u >= from); say(`* SEARCH${(hit.length ? hit : l.slice(-1)).map((u) => ` ${u}`).join("")}\r\n`); return ok(); }
        case "FETCH": { const [set, ...what] = rest!.split(" "), body = what.join(" ").includes("BODY.PEEK"); for (const u of set!.split(",").map(Number)) { const x = open!.mails.find((y) => y.uid === u); if (!x) continue; if (body) { if (mine.cut-- <= 0) { end(); return; } const b = bytes(x.raw); say(`* 1 FETCH (UID ${u} BODY[] {${b.length}}\r\n`, b, ")\r\n"); } else say(`* 1 FETCH (UID ${u} FLAGS (${x.flags ?? ""}) RFC822.SIZE ${bytes(x.raw).length}${o.gmail ? ` X-GM-LABELS (${x.labels ?? ""})` : ""})\r\n`); } return ok(); }
        case "LOGOUT": say("* BYE\r\n"); return end();
        default: return say(`${tag} BAD unknown\r\n`);
      }
    };
    say("* OK ready\r\n"); const line: Line = { write: async (b) => { if (over) throw new Error("hung_up"); in_ += latin(b); for (let i; (i = in_.indexOf("\r\n")) >= 0;) { const l = in_.slice(0, i); in_ = in_.slice(i + 2); one(l); } }, read: async () => { for (;;) { const b = out.shift(); if (b) return b; if (over) return null; await new Promise<void>((r) => { hears = r; }); } }, end: () => { out = []; end(); } }; return line; } };
  return me;
}
