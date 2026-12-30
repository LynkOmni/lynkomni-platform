"""An email that arrives at a business's help desk (SUPPORT, ways in; catalog/support-plans.v1.json desk.mail): what is a person's own question, what is an
automatic reply, and which words are new. Nothing here knows a customer or keeps anything; services/own_help_mail.py does.

A mail is {to, from, name, subject, text, id, headers {name: value}, proven}: proven is the delivery partner's own finding that the sender's domain really
sent it (SPF or DKIM in line with DMARC)."""
import json
import os
import re

with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "support-plans.v1.json"), encoding="utf-8") as _f:
    R = json.load(_f)["desk"]["mail"]
TICKET = re.compile(r"\bLOCASE-[0-9]{4}-[0-9]{4}-[0-9]{4}\b")
ADDRESS = re.compile(r"^[^\s@<>,;:\"()\[\]\\]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)+$")
_CUT = re.compile(r"^\s*(-{2,}\s*\S.*\S\s*-{2,}|_{10,})\s*$")           # "----- Original message -----" in any language, and the line some programs draw
_AGAIN = re.compile(r"^\s*((re|fw|fwd|tr|aw|wg|sv|vs|rv|enc|res|antw|r|i|odp|pd|ynt|ilt|回复|转发|回覆|轉寄|返信|転送)\s*(\[\d+\])?\s*[:：]\s*)+", re.I)

_ON = re.compile(r"^\s*(fw|fwd|tr|wg|vs|rv|enc|doorst|i|vl|pd|ilt|转发|轉寄|転送)\s*[:：]", re.I)      # sent on, in the words other mail programs put before a subject
_LINE = re.compile(r"^[>\s*]*[^\s:：][^:：]{0,24}[:：]\**\s*(\S.*)$")


def address(text):
    """The address alone, in small letters, or None when it is not one."""
    a = str(text or "").strip(); a = (a[a.rfind("<") + 1:a.rfind(">")] if a.endswith(">") and "<" in a else a).strip().lower()
    return a if len(a) <= 254 and ADDRESS.match(a) else None


def automatic(mail):
    """Why no person wrote this now, or None. Such a mail is never answered, so two machines can never write to each other without end."""
    h = {str(k).lower(): str(v).strip().lower() for k, v in (mail.get("headers") or {}).items()}
    a = address(mail.get("from"))
    if a is None or h.get("return-path") == "<>" or a.split("@")[0] in R["no_person"]: return "no_person"
    if a.split("@")[1].endswith("lynkomni.com"): return "ours"
    if h.get("auto-submitted", "no").split(";")[0].strip() != "no" or "x-autoreply" in h or "x-autorespond" in h or h.get("precedence") == "auto_reply": return "automatic"
    if "list-id" in h or "list-unsubscribe" in h or h.get("precedence") in ("bulk", "list", "junk"): return "list"
    return None


def own_words(text):
    """What the person wrote now: without the earlier emails quoted under it and without the signature."""
    lines = str(text or "").replace("\r\n", "\n").replace("\r", "\n").split("\n"); out, cut = [], False
    for x in lines:
        if x.startswith(">") or x == "-- " or (out and _CUT.match(x)): cut = True; break
        out.append(x.rstrip())
    while out and not out[-1]: out.pop()
    if cut and lines[len(out):] and any(x.startswith(">") for x in lines) and len(out) > 1 and out[-1].endswith((":", "：")):      # "On Monday Ama wrote:" goes with the quote, also when it is broken in two
        while out and out[-1]: out.pop()
        while out and not out[-1]: out.pop()
    return re.sub(r"\n{3,}", "\n\n", "\n".join(out)).strip()[:R["letters"]]


def sent_on(text):
    """Who wrote an email that somebody sent on: the first "From: Name <address>" line in it, in any language, as {name, address}; None when there is none."""
    for x in str(text or "").split("\n"):
        m = _LINE.match(x)
        if m and "@" in m[1]:
            w = m[1].strip(); i = w.rfind("<"); a = address(w if i >= 0 else w.split()[-1])
            if a: return {"name": " ".join(w[:i].replace('"', " ").split())[:80] if i > 0 else "", "address": a}
    return None


def question(mail):
    """The words of a new ticket: the subject first when it says more than the text does. An email somebody sent on keeps all its words."""
    whole = str(mail.get("text") or "").replace("\r\n", "\n").strip()[:R["letters"]]
    said, about = whole if _ON.match(str(mail.get("subject") or "")) and sent_on(whole) else own_words(mail.get("text")), " ".join(_AGAIN.sub("", str(mail.get("subject") or "")).split())[:200]
    return said if not about or about.lower() in said.lower() else f"{about}\n{said}".strip()


def ticket_of(mail):
    """The ticket number a person left in the subject, or None."""
    m = TICKET.search(str(mail.get("subject") or "")); return m[0] if m else None


def box(to, pattern):
    """(business's handle, brand) of an address of the pattern, or None."""
    a = address(to)
    if a is None: return None
    head, _, tail = pattern.partition("{username}"); at = tail.rfind("@"); name, host = tail[:at], tail[at:]
    m = re.fullmatch(re.escape(head) + r"([a-z0-9._]{3,30})" + re.escape(name) + r"(?:-([a-z0-9-]{1,40}))?" + re.escape(host), a)
    return (m[1], m[2] or "main") if m else None
