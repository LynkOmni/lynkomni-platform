"""Hurtful messages are covered for the team until the reader opens them (catalog/chat-world.v1.json team.cover). The TypeScript side is
ts/src/chatcover.ts; the shared cases are in contract/vectors/chat-world.v1.json. The word lists are LynkOmni's own first check
(catalog/agents.v1.json harmful), one short list for each language, and the words a business adds. Nothing is deleted. Below: the polite
reminders to the customer, the short pause, and taking a wrong reminder back (team.cover.manners)."""
from core import chat_world as W
from core.chat_answers import AGENTS, PAIRS, plain
RULE = W.RULES["team"]["cover"]
_TERMS = {k: [w for w in AGENTS["harmful"]["terms"][k] if w not in RULE["leave_out"]] for k in RULE["kinds"]}
_TERMS["abuse"] = _TERMS["abuse"] + [w for ws in RULE["words"].values() for w in ws]
_JOINED = [plain(w).replace(" ", "") for l, ws in RULE["words"].items() if l.startswith(PAIRS) for w in ws]        # written without spaces: looked for anywhere
_LISTS = {k: [plain(w) for w in ws] for k, ws in _TERMS.items()}

def _has(p, words): return any(f" {w} " in f" {p} " for w in words)

def cover(text, own=()):
    """The kind of hurtful words a customer's message may hold, or "". Whole words only."""
    p = plain(text)
    if _has(p, [plain(w) for w in AGENTS["harmful"]["terms"][RULE["not_covered"]]]): return ""
    for k in RULE["kinds"]:
        if _has(p, _LISTS[k]): return k
    tight = p.replace(" ", "")
    return "abuse" if any(w in tight for w in _JOINED) or _has(p, own_words(own)["words"]) else ""

def own_words(words):
    """The business's own list: each once, as it is compared. {"words", "why"}: why is "" when it can be kept."""
    out = []
    for w in words:
        p = plain(w)
        if p and p not in out: out.append(p)
    low, high = RULE["own_chars"]
    return {"words": out, "why": "many" if len(out) > RULE["own_max"] else "length" if any(not low <= len(w) <= high for w in out) else ""}

# ---- reminders to the customer, and the pause -----------------------------------------------------------------------------------------
MN = RULE["manners"]

def cry(text): return _has(plain(text), [plain(w) for w in AGENTS["harmful"]["terms"][RULE["not_covered"]]])

def new(): return {"hits": [], "until": 0, "ended": False, "asked": False}

def step(st, msg, at, warnings, pause, may_pause=True):
    """A hurtful message was written at `at` (whole minutes). What the customer is told: remind, last, pause, polite or lead (where a chat
    cannot be paused), or "" when nothing new is said. Written before the last reminder, it never counts twice."""
    if st["ended"] or any(h["msg"] == msg for h in st["hits"]): return ""
    st["hits"] = [h for h in st["hits"] if at - h["at"] <= MN["clean_days"] * W.DAY]
    if st["hits"] and at <= st["hits"][-1]["at"]: return ""
    st["hits"].append({"msg": msg, "at": at}); n = len(st["hits"])
    if not may_pause: return "polite" if n <= warnings else "lead"
    if n > warnings: st["until"] = at + pause; return "pause"
    return "last" if n == warnings > 1 else "remind"

def may_write(st, at, text=""):
    """"" when the customer may write; else paused or ended. A cry for help is always let through."""
    return "" if cry(text) else "ended" if st["ended"] else "paused" if at < st["until"] else ""

def mistake(st, msg):
    """A person says the message was not hurtful: its reminder is taken back and the chat is open. True when there was one."""
    n = len(st["hits"]); st["hits"] = [h for h in st["hits"] if h["msg"] != msg]
    if len(st["hits"]) == n: return False
    st["until"], st["asked"] = 0, False; return True
