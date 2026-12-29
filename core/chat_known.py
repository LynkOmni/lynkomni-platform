"""One answer for a problem many customers write about (catalog/chat-world.v1.json team.known). The TypeScript side is ts/src/chatknown.ts;
the shared cases are in contract/vectors/chat-world.v1.json. Texts are the business's own; nothing here writes one."""
from core import chat_world as W
from core.chat_answers import harm, match, plain, tokens
RULE = W.RULES["team"]["known"]

def language(texts, lang):
    """The customer's own language, or the same one without its region; "" when nothing was written for it."""
    base = lang.split("-")[0]; return lang if lang in texts else base if base in texts else ""

def fits(notices, text, lang, at):
    """The id of the first notice that is on and whose words are all in the message, or ""."""
    for n in notices:
        k = language(n["texts"], lang)
        if n["until"] > at and k and any(match(a, tokens(text, k), k) == 10000 for a in n["texts"][k]["ask"]): return n["id"]
    return ""

def problem(title, texts):
    """Why it cannot be kept, or ""."""
    if not title.strip() or not texts or any(not [a for a in x["ask"] if plain(a)] or not x["say"].strip() or not x["done"].strip() for x in texts.values()): return "empty"
    if any(len(x["ask"]) > RULE["asks_max"] or len(x["say"]) > RULE["text_max"] or len(x["done"]) > RULE["text_max"] for x in texts.values()): return "long"
    if any("{" in x[k] for x in texts.values() for k in ("say", "done")): return "placeholder"
    return "harmful" if any(harm(x[k]) for x in texts.values() for k in ("say", "done")) else ""

def may_start(role, me, by, leads):
    """A lead starts it, and someone else than its writer whenever there is another lead."""
    return "role" if role not in ("lead", "admin", "owner", "manager") else "own" if by == me and any(x != me for x in leads) else ""

def rush(rows, at):
    """rows: person, at (whole minutes), text, lang. Words that many more customers use in the last hour than in the week before: word and
    how many customers. Nothing without a week of enough messages. The board shows it; it answers nobody."""
    frm = at - RULE["minutes"]; now, before = [r for r in rows if frm < r["at"] <= at], [r for r in rows if at - 7 * W.DAY < r["at"] <= frm]
    if len(before) < RULE["history_min"] or not now: return []
    def people(rs):
        out = {}
        for r in rs:
            for w in tokens(r["text"], r["lang"]):
                if len(w) > 1: out.setdefault(w, set()).add(r["person"])
        return {w: len(p) for w, p in out.items()}
    a, b, na, nb = people(now), people(before), len({r["person"] for r in now}), len({r["person"] for r in before})
    hits = [(w, n) for w, n in a.items() if n >= RULE["customers_min"] and n * nb > RULE["times_usual"] * b.get(w, 0) * na]
    return [{"word": w, "customers": n} for w, n in sorted(hits, key=lambda x: (-x[1], [ord(c) for c in x[0]]))[:RULE["rush_max"]]]
