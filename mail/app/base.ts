/** Where this page lives: "" when the app has the web name to itself, or the path it opens at (/e/mail). The real app sets it once, from its own address; everything it asks for and keeps goes below it. */
let base = "";
export const setBase = (pathname: string): string => (base = pathname.replace(/\/+$/, ""));
export const under = (path: string): string => base + path;
/** The start of every link into the app. */
export const own = (origin: string): string => `${origin}${base || "/"}#`;
