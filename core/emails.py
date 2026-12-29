"""The one email template (CONNECT UPDATE, blueprint 71.7). Every email LynkOmni sends is made here from catalog/emails.v1.json,
the message register (catalog/messages.v1.json) and the words of web/email, in the reader's language and direction.

compose() gives a complete message: HTML in light and dark, a plain-text copy, the logo inside the email itself, no tracking and
no web loads. It holds the person's secret word, says why the person got it, and never asks for a password, a code or a card.
proof() says whether a domain may send; watch() says when a stream must pause. Nothing here sends: services/emails.py does."""
import html
import json
import mimetypes
import os
import re
from email.message import EmailMessage
from email.utils import formataddr

import brand
from services.translation import languages

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def _load(*p):
    with open(os.path.join(ROOT, *p), encoding="utf-8") as f:
        return json.load(f)


REG = _load("catalog", "emails.v1.json")
KINDS = {k["id"]: k for k in _load("catalog", "messages.v1.json")["kinds"]}
_ADDR = _load("catalog", "addresses.v1.json")
_SENDERS = {s["address"]: s for s in _load("catalog", "contacts.v1.json")["senders"]}
_SCRIPTS = _load("design", "fonts", "scripts.v1.json")
_THEMES = _load("design", "tokens.v1.json")["themes"]
_SHAPE = _load("design", "tokens.v1.json")["shape"]
_OPEN_HOSTS = {h["host"] for h in _ADDR["hosts"] if not h.get("retired")}
_FOLDERS = ("email", "shell")
_words = {}


class NoWords(LookupError):
    """This kind has no email words yet, so no email of it is ever sent."""


def words(lang):
    if lang not in _words:
        got = {}
        for d in _FOLDERS:
            got.update(_load("web", d, "strings.en.json") if lang == "en" else _load("web", d, "i18n", f"{lang}.json")["texts"])
        _words[lang] = got
    return _words[lang]


def has_words(kind):
    return f"em_{kind}" in words("en")


def due():
    """The email kinds with no words yet, by the build section of their service."""
    out = {}
    for k in KINDS.values():
        if "email" in k["channels"] and not has_words(k["id"]):
            out.setdefault(str(k["build_section"]), []).append(k["id"])
    return out


def direction(lang):
    for s in (_SCRIPTS["languages"], _SCRIPTS):
        v = s.get(lang) if isinstance(s, dict) else None
        if isinstance(v, dict):
            v = v.get("script", v)
            sc = _SCRIPTS["scripts"].get(v) if isinstance(v, str) else v
            if sc:
                return sc.get("dir", sc.get("direction", "ltr"))
    return "ltr"


def stream_of(sender):
    return next(s for s in REG["streams"] if sender in s["senders"])


def inside(url):
    """Only an address on LynkOmni's own hosts, over https, is ever a button or a stop link."""
    m = re.fullmatch(r"https://([a-z0-9.-]+)(/[^\s\"'<>]*)?", url or "")
    return bool(m) and m.group(1) in _OPEN_HOSTS


def _c(theme, name):
    return _THEMES[theme][name][0]


def _style():
    d = {n: _c("dark", n) for n in ("bg-base", "bg-surface", "bg-subtle", "border-subtle", "text-primary", "text-secondary")}
    return (":root{color-scheme:light dark;supported-color-schemes:light dark}"
            ".only-dark{display:none}"
            "@media (prefers-color-scheme:dark){"
            f".bg{{background:{d['bg-base']}!important}}.card{{background:{d['bg-surface']}!important;border-color:{d['border-subtle']}!important}}"
            f".word{{background:{d['bg-subtle']}!important;color:{d['text-primary']}!important}}.t1{{color:{d['text-primary']}!important}}.t2{{color:{d['text-secondary']}!important}}"
            ".only-light{display:none!important}.only-dark{display:inline-block!important}}")


FONT = "Inter,'Segoe UI',Roboto,'Noto Sans',Arial,sans-serif"      # fonts already on the reader's device; an email never loads one


def _logo(place, height):
    name = html.escape(brand.manifest()["assets"][brand.choose_asset(place)]["accessibleName"], quote=True)
    cid = "logo" if place == "email-header" else "mark"
    return "".join(f'<img class="only-{t}" src="cid:{cid}-{t}" alt="{name}" height="{height}" style="height:{height}px;width:auto;border:0;{"display:none;" if t == "dark" else ""}">' for t in ("light", "dark"))


def _own_head(look, side):
    """The head of a business's own email: its logo and name on its colour (Plus and up), or its name alone."""
    e, c, h = (lambda x: html.escape(str(x), quote=True)), look["colours"], look["head"]
    if not c:
        return f'<tr><td align="{side}" style="padding:0 8px 16px"><span class="t1" dir="auto" style="font:700 20px/1.3 Montserrat,{FONT};color:{_c("light", "text-primary")}">{e(look["name"])}</span></td></tr>'
    at, pad = ("center" if h == "centre" else side), ("48px 24px 20px" if h == "tall" else "16px 24px")
    pic = f'<img src="cid:own-logo" alt="" height="40" style="height:40px;width:auto;border:0;vertical-align:middle;{"display:block;margin:0 auto 8px" if h == "centre" else "margin-inline-end:12px"}">' if look["logo"] else ""
    r = _SHAPE["radius_card_px"]
    return f'<tr><td class="own" align="{at}" style="padding:{pad};background:{c["light"]["fill"]};border-radius:{r}px"><span class="own-t" dir="auto" style="font:700 20px/1.3 Montserrat,{FONT};color:{c["light"]["on"]}">{pic}{e(look["name"])}</span></td></tr><tr><td style="height:12px;line-height:12px">&nbsp;</td></tr>'


def _own_style(look):
    c = look["colours"]
    return f"@media (prefers-color-scheme:dark){{.own{{background:{c['dark']['fill']}!important}}.own-t{{color:{c['dark']['on']}!important}}}}" if c else ""


def compose(kind, lang, year, to=None, lines=(), record=None, path=None, word=None, business=None, reply_to=None, stop_url=None, link=None, look=None, files=()):
    """One complete email of a kind. lines are short facts already in the reader's language (a device, a place, a time); path opens
    the signed-in account; link is the private LynkOmni link of someone who may have no account (a signer, a voter); word is the person's own secret word; stop_url is the one-tap stop of an optional email.
    look dresses the email as the business's own (SUPPORT, services/own_look.py letter): its name, logo, readable colours, head and foot; what LynkOmni always says stays.
    files: [(name, bytes)] that passed the check, for someone who can open nothing on LynkOmni because they wrote by email."""
    k, T = KINDS[kind], REG["template"]
    if "email" not in k["channels"]:
        raise ValueError(f"{kind} does not go by email")
    if not has_words(kind):
        raise NoWords(kind)
    lang = lang if lang in languages() else "en"
    w, sender = words(lang), k["sender"]
    stream, title = stream_of(sender), w[f"em_{kind}"]
    if "{name}" in title:                                             # who answered: the business that sends it, cut short so the subject always fits
        who = business or "LynkOmni"
        title = title.replace("{name}", who if len(who) <= 30 else who[:29].rstrip() + "…")
    if stream["optional"] or k["basis"] == "opt_in":
        if not inside(stop_url):
            raise ValueError("an optional email always carries its one-tap stop")
    if stream["optional"] and not REG["postal_address"]:
        raise ValueError("an optional email waits for the company's postal address")
    act = next((a for a in k["actions"] if a in REG["buttons"]), None)
    button = None
    at = path or REG["open_at"].get(kind) or (REG["buttons"][act][1] if act else None)
    if link or at:
        button = (w[REG["buttons"][act][0] if act else "ntf_act_open"], link or (at if at.startswith("https:") else "https://account.lynkomni.com" + at))
    if button and not inside(button[1]):
        raise ValueError("a button opens only LynkOmni")
    body = [str(x) for x in lines] + [w[f"em_{s}"] for s in REG["signs"].get(act, [])]
    if len(body) > T["max_lines"]:
        raise ValueError("too many lines for one email")
    secret = w["em_word"].replace("{word}", word) if word else None
    why, never = w[f"ntf_basis_{k['basis']}"], w["msg_never_ask"]
    rights = f"© {int(year)} CruxOmni Group. All rights reserved. LynkOmni is a product of CruxOmni Group."
    if word and word in title:
        raise ValueError("the secret word is never in the subject")
    if len(title) > T["max_subject"]:
        raise ValueError("the subject is too long")

    m = EmailMessage()
    own_sender = look.get("sender") if look else None                 # its own address, once its records were found (services/own_look.py)
    m["From"] = formataddr((business, own_sender)) if own_sender and business else formataddr((f"{business} via LynkOmni" if business else "LynkOmni", sender))
    if to:
        m["To"] = to
    m["Subject"] = title
    back = reply_to or own_sender or next(iter(re.findall(r"[\w.+-]+@[\w.-]+", _SENDERS[sender]["replies_to"])), None)
    if back:
        m["Reply-To"] = back
    m["Auto-Submitted"] = "auto-generated"
    if stop_url:
        m["List-Unsubscribe"] = f"<{stop_url}>"
        m["List-Unsubscribe-Post"] = "List-Unsubscribe=One-Click"

    rec = f"{w['msg_record']} {record}" if record else None
    text = [title, "", *body, *([rec] if rec else []), *(["", f"{button[0]}: {button[1]}"] if button else []), *(["", secret] if secret else []), "", why, never, *([f"{w['msg_stop']}: {stop_url}"] if stop_url else []), "", *([REG["postal_address"]] if stream["optional"] else []), *(look["foot"] if look else []), *([rights] if not look or look["powered"] else [])]
    m.set_content("\n".join(text) + "\n")

    e, rtl = (lambda x: html.escape(str(x), quote=True)), direction(lang) == "rtl"
    side, L = ("right" if rtl else "left"), (lambda n: _c("light", n))
    p = lambda x, cls="t1", size=16, col="text-primary", extra="": f'<p class="{cls}" style="margin:0 0 12px;font:400 {size}px/1.55 {FONT};color:{L(col)};{extra}">{x}</p>'      # noqa: E731
    pre = (body[0] if body else why)[:T["max_preheader"]]
    inner = f'<h1 class="t1" style="margin:0 0 16px;font:700 22px/1.3 Montserrat,{FONT};color:{L("text-primary")}">{e(title)}</h1>' + "".join(p(e(x)) for x in body)
    if rec:
        inner += p(f'{e(w["msg_record"])} <span dir="ltr">{e(record)}</span>')
    own = look["colours"]["light"] if look and look["colours"] else None      # the button wears the business's readable colour too
    mine = (' class="own"', ' class="own-t"') if own else ("", "")
    if button:
        inner += (f'<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 20px"><tr><td{mine[0]} style="border-radius:{_SHAPE["radius_control_px"]}px;background:{own["fill"] if own else L("brand-ink")}">'
                  f'<a href="{e(button[1])}"{mine[1]} style="display:inline-block;padding:14px 24px;font:600 16px/20px {FONT};color:{own["on"] if own else L("on-brand-hover")};text-decoration:none">{e(button[0])}</a></td></tr></table>')
    if secret:
        a, _, z = w["em_word"].partition("{word}")
        inner += p(f'{e(a)}<strong dir="auto">{e(word)}</strong>{e(z)}', "word", 15, "text-primary", f'padding:12px 16px;border-radius:{_SHAPE["radius_small_px"]}px;background:{L("bg-subtle")};')
    foot = "".join(p(e(x), "t2", 13, "text-secondary", "margin:0 0 6px;") for x in (why, never))
    if stop_url:
        foot += p(f'<a class="t2" href="{e(stop_url)}" style="color:{L("text-secondary")}">{e(w["msg_stop"])}</a>', "t2", 13, "text-secondary")
    if stream["optional"]:
        foot += p(e(REG["postal_address"]), "t2", 13, "text-secondary")
    foot += f'<p style="margin:16px 0 8px">{_logo("email-footer", T["mark_height_px"])}</p>' + p(f'<span dir="ltr">{e(rights)}</span>', "t2", 12, "text-secondary")
    head = f'<tr><td align="{side}" style="padding:0 8px 16px">{_logo("email-header", T["logo_height_px"])}</td></tr>'
    if look:
        head = _own_head(look, side)
        own = "".join(p(f'<span dir="auto">{e(x)}</span>', "t2", 13, "text-secondary", "margin:0 0 6px;") for x in look["foot"])
        foot = own + (foot if look["powered"] else foot[:foot.index('<p style="margin:16px 0 8px">')])
    doc = (f'<!doctype html><html lang="{e(lang)}" dir="{"rtl" if rtl else "ltr"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
           f'<meta name="color-scheme" content="light dark"><title>{e(title)}</title><style>{_style()}{_own_style(look) if look else ""}</style></head>'
           f'<body class="bg" style="margin:0;padding:0;background:{L("bg-base")}"><div style="display:none;max-height:0;overflow:hidden">{e(pre)}</div>'
           f'<table role="presentation" class="bg" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:{L("bg-base")}"><tr><td align="center" style="padding:24px 12px">'
           f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:{T["width_px"]}px">{head}'
           f'<tr><td class="card" align="{side}" dir="{"rtl" if rtl else "ltr"}" style="padding:28px 24px;background:{L("bg-surface")};border:1px solid {L("border-subtle")};border-radius:{_SHAPE["radius_card_px"]}px">{inner}</td></tr>'
           f'<tr><td align="{side}" dir="{"rtl" if rtl else "ltr"}" style="padding:20px 8px 0">{foot}</td></tr></table></td></tr></table></body></html>')
    if len(doc.encode()) > T["max_html_kb"] * 1024:
        raise ValueError("the email is too big")
    m.add_alternative(doc, subtype="html")
    page = m.get_payload()[1]
    if look and look["logo"]:
        page.add_related(look["logo"], "image", "png", cid="<own-logo>", filename="logo.png", disposition="inline")
    for place, cid in (("email-header", "logo"), ("email-footer", "mark")):
        if look and (cid == "logo" or not look["powered"]):
            continue
        for t in ("light", "dark"):
            with open(brand.raster(f"email/{brand.choose_asset(place)}-{t}.png"), "rb") as f:
                page.add_related(f.read(), "image", "png", cid=f"<{cid}-{t}>", filename=f"{cid}-{t}.png", disposition="inline")
    for name, data in files:
        kind_ = (mimetypes.guess_type(name)[0] or "application/octet-stream").split("/", 1)
        m.add_attachment(data, kind_[0], kind_[1], filename=name)
    m["Content-Language"] = lang
    return m


def proof(domain, found, own=False):
    """May this domain send? own: it belongs to a business that sends its own ticket emails from it. found is what was read from the domain's own records: spf (bool), dkim_bits, dmarc (its policy)."""
    P = REG["proof"]
    if not own and domain not in P["domains"]:
        return ["domain"]
    out = [] if found.get("spf") is True else ["spf"]
    if int(found.get("dkim_bits") or 0) < P["dkim_min_bits"]:
        out.append("dkim")
    if found.get("dmarc") not in P["dmarc_policies"]:
        out.append("dmarc")
    return out


def watch(stream_id, sent, bounced, complained):
    """ok, tell (the staff look) or pause (only the news stream): from totals, in whole basis points."""
    W, s = REG["watch"], next(x for x in REG["streams"] if x["id"] == stream_id)
    if sent < W["min_sent"]:
        return "ok"
    bad = complained * 10000 > W["complaint_max_bp"] * sent or bounced * 10000 > W["bounce_max_bp"] * sent
    return ("pause" if s["may_pause"] else "tell") if bad else "ok"


def problems():
    """What is wrong in the register, in plain words."""
    out, seen = [], [a for s in REG["streams"] for a in s["senders"]]
    out += [f"{a}: in no stream" for a in _SENDERS if a not in seen] + [f"{a}: not a sender" for a in seen if a not in _SENDERS or seen.count(a) > 1]
    out += [f"{k['id']}: its sender is in no stream" for k in KINDS.values() if "email" in k["channels"] and k["sender"] not in seen]
    for s in REG["streams"]:
        for a in s["senders"]:
            if a.split("@")[1] not in REG["proof"]["domains"]:
                out.append(f"{a}: its domain has no sender proof")
            if s["optional"] != (a.split("@")[1] == "news.lynkomni.com"):
                out.append(f"{a}: optional emails have their own domain")
    for k in KINDS.values():
        if k["basis"] in ("security", "safety") and "email" in k["channels"] and stream_of(k["sender"])["optional"]:
            out.append(f"{k['id']}: a safety message never shares the news stream")
    known = {"account": _ADDR["account_paths"], "app": _ADDR["app_paths"], "staff": _ADDR["staff_paths"], "": _ADDR["website_paths"]}
    for p in [b[1] for b in REG["buttons"].values()] + list(REG["open_at"].values()):
        m = re.fullmatch(r"https://(?:(app|staff)\.)?lynkomni\.com(/.*)", p)
        if (m.group(2) if m else p) not in known[(m.group(1) or "") if m else "account"]:
            out.append(f"{p}: no such page")
    out += [f"{k}: no such message" for k in REG["open_at"] if k not in KINDS]
    out += [f"{b[0]}: no such word" for b in REG["buttons"].values() if b[0] not in words("en")]
    out += [f"em_{x}: no such message" for x in (w[3:] for w in _load("web", "email", "strings.en.json")) if x not in KINDS and x not in ("word", "support_sign_in", *[s for v in REG["signs"].values() for s in v])]
    return out
