/** Where the app opens: alone on a web name, or below a path of a name it shares with others (https://app.example/e/mail). Everything a browser keeps for it, and every link to it, stays below that path. */
export const homeOf = (site: string): string => { const u = new URL(site); return u.origin + u.pathname.replace(/\/+$/, ""); };
/** "" when it has the web name to itself, otherwise the path without a slash at its end. */
export const pathOf = (site: string): string => new URL(site).pathname.replace(/\/+$/, "");
/** The names of what the browser holds. With a web name of its own the strictest kind, which nobody else can set. Below a path the kind that is sent there alone, so the other programs on that name never receive it. */
export const holds = (path: string): { token: string; device: string; path: string } => path ? { token: "__Secure-mail", device: "__Secure-mail-device", path } : { token: "__Host-mail", device: "__Host-mail-device", path: "/" };
/** What the browser sent under one name. Twice the same name means that another web name of the family tries to slip in its own: then neither counts. */
export function held(header: string | null, name: string): string { const l = (header ?? "").split(/;\s*/).filter((c) => c.startsWith(`${name}=`)); return l.length === 1 ? l[0]!.slice(name.length + 1) : ""; }
/** A link into the app: the page itself, then what it opens. */
export const linkTo = (site: string, what: string): string => `${homeOf(site)}${pathOf(site) ? "" : "/"}#${what}`;
