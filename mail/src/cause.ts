/** Why an email did not arrive, as one of a few reasons a person can do something about. What the other side wrote stays beside it. */
export type Why = "nobody" | /** The mailbox is there, but somebody closed it. */ "shut" | "full" | "large" | "blocked" | "late" | "rule" | "lock" | "other";
export function whyOf(t: { state: string; code?: number; words?: string }): Why | "" {
  if (t.state === "there" || t.state === "going") return ""; if ((t.words ?? "").startsWith("company_rule ")) return "rule"; if (t.words === "no_lock") return "lock"; const w = (t.words ?? "").toLowerCase(), x = /\b[45]\.(\d{1,3})\.(\d{1,3})\b/.exec(w), s = x ? `${x[1]}.${x[2]}` : ""; if (/^2\.2$|^4\.7$/.test(s) && s === "2.2" || t.code === 552 && !/size|large|big/.test(w) || /mailbox (is )?full|quota|over.?limit/.test(w)) return "full"; if (/^(3\.4|2\.3)$/.test(s) || /too (large|big)|message size|size limit/.test(w)) return "large";
  if (s === "2.1" && !/full|quota|try again|temporar/.test(w) || /(mailbox|account|user) (is |has been |was )?(closed|disabled|inactive|deactivated)/.test(w)) return "shut";
  if (/^1\.(1|2|3|6|10)$|^0\.0$/.test(s) && !/spam|block|polic/.test(w) || /no such|unknown (user|recipient|address)|user unknown|does(n't| not) exist|not found|invalid (recipient|mailbox|address)|no mailbox|recipient rejected/.test(w)) return "nobody"; if (/^7\./.test(s) || t.code === 554 || /spam|block|polic|reputation|denied|refused|reject|dmarc|spf|dkim|suppress/.test(w)) return "blocked"; return t.state === "late" || (t.code ?? 0) >= 400 && (t.code ?? 0) < 500 ? "late" : t.code === 550 && !w ? "nobody" : "other";
}
/** `proof`: they couldn't check that it is really from this domain. `spam`: it looks like spam to them. `fast`: too much at once. The others as in the way of an email. */
export type Cause = Why | "proof" | "spam" | "fast";
export function causeOf(t: { state: string; code?: number; words?: string }): Cause | "" {
  const why = whyOf(t), w = (t.words ?? "").toLowerCase(); if (!why || why === "rule") return why;
  if (/too many (messages|emails|mails|connections|recipients)|rate.?limit|unusual rate|throttl|slow down|\b4\.7\.28\b|temporarily deferred due to|exceeded.{0,40}(per|rate|hour|day)/.test(w)) return "fast"; if (why !== "blocked" && why !== "late" && why !== "other") return why;
  if (/dmarc|dkim|\bspf\b|unauthenticated|not authenticated|authentication (check|fail|required|information|level)|sender.{0,20}(not (authori[sz]ed|allowed|verified))|\b[45]\.7\.(2[0-9]|3[0-2])\b/.test(w)) return "proof"; if (/spam|reputation|black ?list|block ?list|denylist|listed (at|by|in|on)|unsolicited|bulk mail|junk|complaint/.test(w)) return "spam"; return why;
}
