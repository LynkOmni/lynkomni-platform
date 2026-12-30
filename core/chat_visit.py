"""What a visitor finds in a business's chat besides writing (catalog/chat-world.v1.json reach.site.visit): a notice for everybody until its day, the
place in line with an honest estimate, the business's approved answers to search in, first words that wait in the box, and whether they came from one
of the business's own websites. ts/src/chatvisit.ts gives the same answers. Nothing here keeps anything about a visitor."""
import datetime, json, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "chat-world.v1.json"), encoding="utf-8") as _f: SITE = json.load(_f)["reach"]["site"]
RULE = SITE["visit"]
_HOST = re.compile(r"^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}$")
_PAGE = re.compile(r"^/[A-Za-z0-9._~%/-]*$")


def day_no(day):
    try: return datetime.date.fromisoformat(day).toordinal() if re.fullmatch(r"\d{4}-\d{2}-\d{2}", day or "") else None
    except ValueError: return None
def notice_why(text, ends, today):
    """What is wrong with a notice, or "". An empty one takes it away."""
    if not text.strip(): return ""
    if len(text.strip()) > RULE["notice_chars"]: return "notice"
    d, t = day_no(ends), day_no(today); return "" if d is not None and 0 <= d - t <= RULE["notice_days_max"] else "day"
def notice(n, today):
    """The words every visitor reads today, or ""."""
    d = day_no(n["ends"]) if n else None; return n["text"] if d is not None and d >= day_no(today) else ""


def host(typed):
    """A website's address as typed, only its name kept: "https://www.Shop.com/page" is "shop.com". "" when it is no website."""
    h = re.sub(r"[/?#].*$", "", re.sub(r"^[a-z][a-z0-9+.-]*://", "", typed.strip().lower())); h = re.sub(r":\d+$", "", h); h = h[4:] if h.startswith("www.") else h
    return h if len(h) <= 253 and _HOST.match(h) else ""
def page(typed):
    """The beginning of a page's path, such as /contact; "" when it is none."""
    p = typed.strip(); return p if len(p) <= RULE["page_chars"] and _PAGE.match(p) else ""
def own(hosts, came_from):
    """Did the visitor come from one of the business's own websites? Yes too when it named none, or when the browser does not say."""
    h = host(came_from) if came_from else ""; return not hosts or not h or any(h == x or h.endswith("." + x) for x in hosts)


def greet_why(g):
    """What is wrong with a first message, or "". One without words takes it away."""
    R = RULE["greet"]
    if not g["text"].strip(): return ""
    if len(g["text"].strip()) > R["chars"]: return "greet"
    return "greet_page" if not page(g["page"]) else "" if g["after"] in R["after"] else "choice"
def greets(g, at_page, seconds, is_open):
    """The words that show on this page now, or "": the same for everybody."""
    return g["text"] if g and is_open and seconds >= g["after"] and at_page.startswith(g["page"]) else ""


def line(ahead, waits, waited, had):
    """The place in line and about how many minutes. waits: how long the last chats waited; had: the place shown before, never gone back behind."""
    place = ahead + 1 if had is None else min(ahead + 1, had); last = sorted(waits[-RULE["line_last"]:]); left = 0
    if len(last) >= RULE["line_min"]: left = last[(len(last) - 1) // 2] - waited
    return {"place": place, "minutes": None if left <= 0 else left if left <= 10 else -(-left // 5) * 5}


def find(cards, text, lang):
    """The approved answers that fit what a visitor looks for, best first; nothing when nothing fits well enough."""
    from core.chat_answers import match, tokens                       # the inbox uses this file too, and the answers use the inbox
    asked = tokens(text, lang)
    if not asked: return []
    def fit(c): x = c["texts"][lang]; return max([max(match(a, asked, lang), match(text, tokens(a, lang), lang)) for a in (c["title"], *x["ask"])])
    hits = sorted(((-fit(c), c["id"], c) for c in cards if lang in c["texts"]), key=lambda x: x[:2])
    return [{"id": i, "title": c["title"], "answer": c["texts"][lang]["answer"]} for s, i, c in hits if -s >= RULE["found_bp"]][:RULE["found_max"]]
