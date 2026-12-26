"""Search words before they cost anything (LynkAds, ADS-07; build section 12): doubles out, words that only cost out, the business's own name kept
apart and safe. The words come from LynkQuery or a pasted list; nothing is searched here and nobody is followed."""
import re
import unicodedata


def plain(text):
    """One form for everything that a search treats the same: capitals, accents written in two ways, signs and spaces."""
    t = unicodedata.normalize("NFKC", text).casefold(); return " ".join(re.sub(r"[^\w\s]+", " ", t, flags=re.UNICODE).replace("_", " ").split())


def has(words, name):
    """Is this name in the words as whole words, in order? Never a part of another word."""
    n = len(name); return n > 0 and any(words[i:i + n] == name for i in range(len(words) - n + 1))


def clean(rows, brand=(), never=(), most=None):
    """rows: [{text, searches, spent, sales}], spent in cents and sales as far as known. brand: the business's own names, kept apart and never thrown
    out. never: words an ad is never bought for ("free", "job"). most: cents a word may cost without one sale. Returns {keep, brand, out:
    [[text, why, kept instead or ""]]}: every word given is in exactly one place, and of doubles the one searched most stays, with the sums of all."""
    own, no = [plain(b).split() for b in brand], [plain(b).split() for b in never]; groups, out = {}, []
    for r in rows:
        w = plain(r["text"]).split()
        if not w: out.append([r["text"], "empty", ""]); continue
        groups.setdefault(tuple(sorted(w)), []).append((r, w))                          # the same words in another order are one search
    keep, mine = [], []
    for g in groups.values():
        g.sort(key=lambda x: (-x[0].get("searches", 0), x[0]["text"])); (r, w), rest = g[0], g[1:]
        out += [[x["text"], "double", r["text"]] for x, _ in rest]; total = {k: sum(x.get(k, 0) for x, _ in g) for k in ("searches", "spent", "sales")}; row = {"text": r["text"], **total}
        if any(has(v, b) for _, v in g for b in own): mine.append(row)
        elif any(has(v, b) for _, v in g for b in no): out.append([r["text"], "never", ""])
        elif most is not None and total["spent"] >= most and not total["sales"]: out.append([r["text"], "only_cost", ""])
        else: keep.append(row)
    return {"keep": keep, "brand": mine, "out": out}
