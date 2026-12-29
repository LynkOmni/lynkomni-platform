"""The team's search over all of a business's chats (catalog/chat-world.v1.json team.find). The TypeScript side is ts/src/chatfind.ts; the shared
cases are in contract/vectors/chat-world.v1.json. It takes no message from anywhere and keeps nothing: the caller hands in only what the
person may see."""
import datetime
from core import chat_world as W
from core.chat_answers import PAIRS, tokens
RULE = W.RULES["team"]["find"]
_DAY0 = datetime.date(1970, 1, 1)

def fits(asked, word, pairs):
    """A whole word, the start of one, or a shorter form of what was typed ("shoes" finds "shoe")."""
    if asked == word: return True
    if len(asked) < RULE["begin"]: return pairs and asked in word
    return not pairs and (word.startswith(asked) or (len(word) >= W.RULES["deal"]["own"]["same_start"] and asked.startswith(word)))

def find(rows, ask):
    """rows: conv, msg, at (minutes on the business's own clock), text, who, channel, state. ask: words (list), month, year, channel, state,
    lang. One hit for each chat: conv, msg, at, n (messages that fit), inside (how many of the words are in the message itself)."""
    if not (ask["words"] or ask["month"] or ask["year"] or ask["channel"] or ask["state"]): return []
    pairs, best = ask["lang"].startswith(PAIRS), {}
    for r in rows:
        if (ask["channel"] and r["channel"] != ask["channel"]) or (ask["state"] and r["state"] != ask["state"]): continue
        if ask["month"] or ask["year"]:
            d = _DAY0 + datetime.timedelta(days=r["at"] // 1440)
            if (ask["month"] and d.month != ask["month"]) or (ask["year"] and d.year != ask["year"]): continue
        text = tokens(r["text"], ask["lang"]) if ask["words"] else set()
        inside = [any(fits(w, x, pairs) for x in text) for w in ask["words"]]
        if not all(inside):
            who = tokens(r["who"], ask["lang"])
            if not all(i or any(fits(w, x, pairs) for x in who) for w, i in zip(ask["words"], inside)): continue
        hit, had = {"conv": r["conv"], "msg": r["msg"], "at": r["at"], "n": 1, "inside": sum(inside)}, best.get(r["conv"])
        if had:
            hit["n"] = had["n"] + 1
            if (had["inside"], had["at"]) > (hit["inside"], hit["at"]): hit = {**had, "n": hit["n"]}
        best[r["conv"]] = hit
    return sorted(best.values(), key=lambda h: (-h["inside"], -h["at"], h["conv"]))
