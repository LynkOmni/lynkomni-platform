/** The old mail of a whole company: its admin gives one key that opens every mailbox over there, so nobody has to type a password. Google gives a key for a service of its own (domain-wide delegation, RS256, RFC 7523),
 * Microsoft an app of the company's own (client credentials, RFC 6749, and Microsoft Graph). The key only ever reads: we ask for nothing that could change or delete. A word for the door lasts an hour and stays in this machine's memory. */
import { MailError } from "./wrong.js"; import { base64, unbase64, utf8 } from "./bytes.js"; import type { Talk } from "./sso.js";
import { BRING_MOST, folderMarks } from "./bring.js"; import { OldBox, OldError, type Dial, type OldFolder, type OldMail } from "./old.js";

export type OldFirm = { kind: "google"; /** The address of the service that has the key. */ mail: string; key: string } | { kind: "microsoft"; tenant: string; client: string; secret: string };
export type FirmKind = OldFirm["kind"];
/** What the admin has to allow over there, word for word. */
export const FIRM_SCOPES = { google: ["https://mail.google.com/", "https://www.googleapis.com/auth/contacts.readonly", "https://www.googleapis.com/auth/calendar.readonly"], microsoft: ["Mail.Read", "Contacts.Read", "Calendars.Read"] } as const;
type B = Uint8Array<ArrayBuffer>; type J = Record<string, unknown>;
export const str = (x: unknown): string => typeof x === "string" ? x : "", list = (x: unknown): J[] => Array.isArray(x) ? x.filter((y): y is J => !!y && typeof y === "object" && !Array.isArray(y)) : [], part = (x: unknown): J => x && typeof x === "object" && !Array.isArray(x) ? x as J : {};
const url64 = (b: Uint8Array): string => base64(b).replace(/\s/g, "").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** Reads the key file Google gives, as it was saved. */
export function googleKey(file: string): OldFirm { let j: J; try { j = part(JSON.parse(file)); } catch { throw new MailError("firm_key_wrong", ""); } const mail = str(j["client_email"]).trim(), key = str(j["private_key"]); if (str(j["type"]) !== "service_account" || !/^[^\s@]+@[^\s@]+\.gserviceaccount\.com$/.test(mail) || !/-----BEGIN[ ]PRIVATE KEY-----/.test(key) || key.length > 10_000) throw new MailError("firm_key_wrong", ""); return { kind: "google", mail, key }; }
/** The three words of an app at Microsoft. */
export function microsoftKey(tenant: string, client: string, secret: string): OldFirm { const t = tenant.trim().toLowerCase(), c = client.trim().toLowerCase(), s = secret.trim(); if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(t) && !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(t)) throw new MailError("firm_tenant_wrong", ""); if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(c)) throw new MailError("firm_client_wrong", ""); if (!s || s.length > 500 || /\s/.test(s)) throw new MailError("firm_secret_wrong", ""); return { kind: "microsoft", tenant: t, client: c, secret: s }; }

const words = new Map<string, { word: string; ends: number }>();
/** A word that opens the door for an hour: at Google for one person, at Microsoft for the whole company. */
export async function firmWord(f: OldFirm, user: string, talk: Talk, now: number): Promise<string> {
  const name = f.kind === "google" ? `g ${f.mail} ${user}` : `m ${f.tenant} ${f.client}`, had = words.get(name); if (had && had.ends > now) return had.word; let url: string, body: string;
  if (f.kind === "google") {
    url = "https://oauth2.googleapis.com/token"; const at = Math.floor(now / 1000), head = `${url64(utf8(JSON.stringify({ alg: "RS256", typ: "JWT" })))}.${url64(utf8(JSON.stringify({ iss: f.mail, scope: FIRM_SCOPES.google.join(" "), aud: url, sub: user, iat: at, exp: at + 3600 })))}`; let key: CryptoKey; try { key = await crypto.subtle.importKey("pkcs8", unbase64(utf8(f.key.replace(/-----[^-]+-----/g, "").replace(/\s/g, ""))) as B, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]); } catch { throw new OldError("login", "key"); }
    body = new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${head}.${url64(new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, utf8(head) as B)))}` }).toString();
  } else { url = `https://login.microsoftonline.com/${f.tenant}/oauth2/v2.0/token`; body = new URLSearchParams({ grant_type: "client_credentials", client_id: f.client, client_secret: f.secret, scope: "https://graph.microsoft.com/.default" }).toString(); }
  let r; try { r = await talk(url, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body }, 200_000); } catch { throw new OldError("line"); } let j: J = {}; try { j = part(JSON.parse(new TextDecoder().decode(r.bytes))); } catch { /* said below */ } const word = str(j["access_token"]);
  if (r.status === 429 || r.status >= 500) throw new OldError("line", String(r.status)); if (r.status !== 200 || !word || /[^\x21-\x7e]/.test(word)) throw new OldError("login", str(j["error"]).slice(0, 80)); if (words.size > 5000) for (const [k, x] of words) if (x.ends <= now || words.size > 5000) words.delete(k); words.set(name, { word, ends: now + Math.max(0, Math.min(Number(j["expires_in"]) || 0, 3600) - 300) * 1000 }); return word;
}
/** Forgets the words, when a key was taken back or changed. */
export const forgetWords = (): void => words.clear();

/** What reads an old mailbox: the language of mail programs, or Microsoft's own. */
export interface OldReader { folders(): Promise<OldFolder[]>; read(folder: FolderAt, from: number, same: number, on: (m: OldMail, valid: number) => Promise<boolean>): Promise<{ last: number; valid: number; over: boolean }>; end(): void }
export interface FolderAt { raw: string; way: string[]; use: string; /** The page over there on which reading goes on. */ next?: string; /** How many of that page are here. A new page begins at none, and that is written down with the page itself: a line that breaks right after would otherwise begin in the middle of it. */ last?: number }
export async function openFirm(f: OldFirm, user: string, x: { talk: Talk; dial: Dial; now: number }): Promise<OldReader> { const word = await firmWord(f, user, x.talk, x.now); return f.kind === "google" ? OldBox.open(x.dial, "imap.gmail.com", user, word, true) : new Graph(x.talk, user, word); }

const GRAPH = "https://graph.microsoft.com/v1.0", WAYS: [string, string][] = [["inbox", ""], ["sentitems", "\\Sent"], ["deleteditems", "\\Trash"], ["junkemail", "\\Junk"], ["archive", "\\Archive"], ["drafts", "\\Drafts"]], LEFT_OUT = ["outbox", "syncissues", "conversationhistory", "recoverableitemsdeletions"];
/** One mailbox at Microsoft. Every email comes whole, as it was sent. */
export class Graph implements OldReader {
  constructor(private talk: Talk, private user: string, private word: string) {}
  end(): void { /* nothing stays open */ }
  private get at(): string { return `${GRAPH}/users/${encodeURIComponent(this.user)}`; }
  /** Asks for one page. A place that isn't there is null. */
  async get(way: string, most = 8_000_000, prefer: string[] = []): Promise<Uint8Array | null> {
    const url = way.startsWith("https:") ? way : this.at + way; if (!url.startsWith(`${GRAPH}/`)) throw new OldError("words", "other_house"); let r; for (let again = 0; ; again++) try { r = await this.talk(url, { method: "GET", headers: { authorization: `Bearer ${this.word}`, prefer: [`IdType="ImmutableId"`, ...prefer].join(", ") }, long: true }, most); if (r.status < 500 || again) break; } catch (e) { if (e instanceof Error && e.message === "too_large") throw new OldError("words", "too_large"); if (again) throw new OldError("line"); }      /* a hiccup is asked once more on the spot; a line that is down waits for the next round */
    if (r.status === 200) return r.bytes; if (r.status === 404 || r.status === 410) return null; throw new OldError(r.status === 401 || r.status === 403 ? "login" : r.status === 429 || r.status >= 500 ? "line" : "server", String(r.status));
  }
  async page(way: string, prefer: string[] = []): Promise<J | null> { const b = await this.get(way, 8_000_000, prefer); if (!b) return null; try { return part(JSON.parse(new TextDecoder().decode(b))); } catch { throw new OldError("words"); } }
  /** All rows of a list, page after page. */
  async rows(way: string, most: number, prefer: string[] = []): Promise<J[]> { const l: J[] = []; for (let next = way, n = 0; next && l.length < most && n < 500; n++) { const p = await this.page(next, prefer); if (!p) break; l.push(...list(p["value"])); next = str(p["@odata.nextLink"]); } return l.slice(0, most); }
  async folders(): Promise<OldFolder[]> {
    const known = new Map<string, string>(), out: OldFolder[] = []; for (const [name, use] of WAYS) { const p = await this.page(`/mailFolders/${name}?$select=id`); if (p) known.set(str(p["id"]), name === "inbox" ? "INBOX" : use); } if (!known.size) throw new OldError("login", "no_mailbox"); for (const name of LEFT_OUT) { const p = await this.page(`/mailFolders/${name}?$select=id`); if (p) known.set(str(p["id"]), "-"); }
    const look = async (way: string, up: string[]): Promise<void> => { for (const f of await this.rows(`${way}?$top=100&$select=id,displayName,totalItemCount,childFolderCount`, 2000)) { const id = str(f["id"]), is = known.get(id) ?? ""; if (!id || is === "-" || out.length >= 2000) continue; const name = str(f["displayName"]).replace(/\//g, " ").trim() || "?", at = is === "INBOX" ? ["INBOX"] : [...up, name]; out.push({ raw: id, way: at, use: is === "INBOX" ? "" : is, count: Number(f["totalItemCount"]) || 0 }); if (Number(f["childFolderCount"]) > 0 && up.length < 20) await look(`/mailFolders/${encodeURIComponent(id)}/childFolders`, is === "INBOX" ? [] : at); } };
    await look("/mailFolders", []); return out;
  }
  /** The emails of one folder, page after page. `folder.next` says on which page it goes on, `from` how many of that page are here already. After the last page the same way tells what is new since. */
  async read(folder: FolderAt, from: number, _same: number, on: (m: OldMail, valid: number) => Promise<boolean>): Promise<{ last: number; valid: number; over: boolean }> {
    const first = `/mailFolders/${encodeURIComponent(folder.raw)}/messages/delta?changeType=created&$select=id,isRead,isDraft,flag`, marks = folderMarks(folder.way, folder.use); let last = from;
    for (let n = 0; n < 100_000; n++) {
      const p = await this.page(folder.next || first, ["odata.maxpagesize=50"]); if (!p) { if (!folder.next) throw new OldError("folder"); folder.next = ""; folder.last = last = 0; continue; } const l = list(p["value"]);
      for (let i = last; i < l.length; i++) { const m = l[i]!, id = str(m["id"]); last = i + 1; if (!id || m["@removed"]) continue; const read = m["isRead"] === true, star = str(part(m["flag"])["flagStatus"]) === "flagged"; let raw: Uint8Array | null; try { raw = await this.get(`/messages/${encodeURIComponent(id)}/$value`, BRING_MOST); if (!raw) continue; } catch (e) { if (!(e instanceof OldError) || e.said !== "too_large") throw e; raw = null; } if (!await on({ uid: last, size: raw?.length ?? 0, raw, marks: { ...marks, labels: [...marks.labels], read, star: star || marks.star } }, 1)) return { last, valid: 1, over: false }; }
      const next = str(p["@odata.nextLink"]), end = str(p["@odata.deltaLink"]); if (!next && !end) throw new OldError("words"); folder.next = next || end; folder.last = last = 0; if (!next) return { last: 0, valid: 1, over: true };
    } return { last, valid: 1, over: false };
  }
}
