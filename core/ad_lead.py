"""What people meet after an ad (LynkAds, EVERY OPTION piece 1), on catalog/ad-lead.v1.json: the page with the business's own marks, the word on the
button, the number to call, the form, the first words of a conversation, who the ad is for and who pays. The page's twin is ts/src/adlead.ts
(contract/vectors/ad-lead.v1.json). No page and no service holds such a list itself."""
import json, os, re, unicodedata
from urllib.parse import quote

from core.ad_extras import host

with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "ad-lead.v1.json"), encoding="utf-8") as _f: R = json.load(_f)
FORM, CHAT, TAGS, BY = R["form"], R["chat"], R["tags"], R["by"]


def _long(s): return len(unicodedata.normalize("NFC", s or "").strip())
def _same(rows): return len({unicodedata.normalize("NFC", x).strip().lower() for x in rows}) < len(rows)
def private(value):
    """A mark that looks like somebody's email address or number never goes into a link."""
    return "@" in value or bool(re.search(r"(?:[0-9][ .()/-]?){9,}", value))


def needs(opens, platforms, lands):
    """What an ad cannot go without. opens: what its kinds of ad open; platforms: where it goes; lands: its countries."""
    out = [k for k in ("call", "form") if k in opens]
    return out + (["by"] if set(platforms) & set(BY["on"]) and set(lands) & set(BY["lands"]) else [])


def wrong(v, need=()):
    """What is wrong, [part, why], each once, in the order of the page. need: from needs()."""
    out, tags, f, c, by = [], v.get("tags") or [], v.get("form") or {}, v.get("chat") or {}, v.get("by") or {}
    if v.get("page") and (not host(v["page"]) or len(v["page"].strip()) > R["page"]["letters"]): out.append(["page", "page"])
    names = [a.strip() for a, _ in tags]
    if len(tags) > TAGS["most"] or _same(names): out.append(["tags", "many"])
    if any(not re.fullmatch(r"[A-Za-z][A-Za-z0-9_-]*", a) or len(a) > TAGS["name"] or a.lower() in TAGS["own"] for a in names) or any(not 1 <= _long(b) <= TAGS["value"] for _, b in tags): out.append(["tags", "shape"])
    if any(private(b) for _, b in tags): out.append(["tags", "private"])
    if v.get("button") and v["button"] not in R["buttons"]["words"]: out.append(["button", "word"])
    if ("call" in need or v.get("call")) and not re.fullmatch(r"\+[1-9][0-9]{6,14}", v.get("call") or ""): out.append(["call", "number"])
    if "form" in need or f:
        own = f.get("own") or []
        if _long(f.get("greet")) > FORM["greet"]: out.append(["greet", "long"])
        if (not f.get("asks") and not own) or set(f.get("asks") or []) - set(FORM["asks"]): out.append(["asks", "none"])
        if len(own) > FORM["own"] or _same([q for q, _ in own]): out.append(["own", "many"])
        if any(not 1 <= _long(q) <= FORM["question"] for q, _ in own): out.append(["own", "long"])
        if any(a and (not FORM["answers"][0] <= len(a) <= FORM["answers"][1] or _same(a) or any(not 1 <= _long(x) <= FORM["answer"] for x in a)) for _, a in own): out.append(["own", "answers"])
        if not host(f.get("privacy") or ""): out.append(["privacy", "page"])
        if _long(f.get("end")) > FORM["end"]: out.append(["end", "long"])
    if _long(c.get("hello")) > CHAT["hello"]: out.append(["hello", "long"])
    if len(r := c.get("ready") or []) > CHAT["ready"] or _same(r) or any(not 1 <= _long(q) <= CHAT["question"] for q in r): out.append(["ready", "many"])
    if v.get("counts") and v["counts"] not in R["counts"]["what"]: out.append(["counts", "word"])
    if set(v.get("closed") or []) - set(R["closed"]["what"]): out.append(["closed", "word"])
    out += [["by", k] for k in ("good", "pays") if ("by" in need or by) and not 1 <= _long(by.get(k)) <= BY["name"]]
    return out


def link(page, tags, code=""):
    """The address an ad opens: the page, LynkOmni's own code that counts its orders, then the business's marks; what stands after # stays last."""
    if not page: return ""
    head, _, after = page.strip().partition("#"); rows = ([["ad", code]] if code else []) + [[a.strip(), unicodedata.normalize("NFC", b).strip()] for a, b in tags or []]
    more = "&".join(f"{quote(a, safe='')}={quote(b, safe='')}" for a, b in rows)
    return head + (("&" if "?" in head and not head.endswith(("?", "&")) else "" if head.endswith(("?", "&")) else "?") + more if more else "") + (f"#{after}" if after else "")


def sent(v, platform, opens, lands):
    """What goes with one kind of ad at one platform. The page and its marks are in its link."""
    out = {}
    if v.get("button") and platform in R["buttons"]["on"] and not {"call", "form"} & set(opens): out["button"] = v["button"]
    if "call" in opens: out["call"] = v["call"]
    if "form" in opens: out["form"] = {k: x for k, x in v["form"].items() if x}
    if "chat" in opens and platform in CHAT["on"] and any((c := v.get("chat") or {}).values()): out["chat"] = {k: x for k, x in c.items() if x}
    if v.get("closed") and platform in R["closed"]["on"]: out["closed"] = [k for k in R["closed"]["what"] if k in v["closed"]]
    if v.get("counts") and platform in R["counts"]["on"]: out["counts"] = v["counts"]
    if v.get("live") and platform in R["place"]["on"]: out["live"] = True
    if v.get("mine") and platform in R["mine"]["on"]: out["mine"] = True
    if v.get("by") and platform in BY["on"] and set(lands) & set(BY["lands"]): out["by"] = {k: v["by"][k].strip() for k in ("good", "pays")}
    return out


def misses(v, platforms):
    """The platforms that keep their own way: {choice: [platform]}; the ad runs there without the choice."""
    has = {"button": R["buttons"]["on"], "counts": R["counts"]["on"], "closed": R["closed"]["on"], "live": R["place"]["on"], "mine": R["mine"]["on"]}
    return {k: [p for p in platforms if p not in on] for k, on in has.items() if v.get(k) and any(p not in on for p in platforms)}


def problems():
    """What is wrong with the register itself."""
    b = R["buttons"]; on = [*b["on"], *CHAT["on"], *R["closed"]["on"], *R["place"]["on"], *R["counts"]["on"], *R["mine"]["on"], *BY["on"]]
    from core import ad_formats as F
    return [["button", g] for g, w in b["first"].items() if w not in b["words"] or g not in F.R["goals"]] + [["platform", p] for p in on if p not in F.PLATFORM]
