"""Names a voter writes and comments for the organiser (LynkVote, every option on screen, piece 4; catalog/vote.v1.json written). Pure, so
the voter's device, the free check tool (ts/src/votewritten.ts) and the cloud (services/vote.py) read the same words the same way; shared
cases in contract/vectors/vote-written.v1.json. Words are only ever plain text: nothing here opens, runs or follows them."""
import re
import unicodedata

from core import vote_crypto as V

W = V.VOTE["written"]
C = W["comment"]
_BUILT_IN = {"constructor", "tostring", "valueof", "hasownproperty", "isprototypeof", "propertyisenumerable", "tolocalestring", "__proto__",
             "__definegetter__", "__definesetter__", "__lookupgetter__", "__lookupsetter__"}


def _clean(text):
    """No control signs and no signs that turn the direction of writing; the two joiners some scripts need stay."""
    out = []
    for ch in unicodedata.normalize("NFC", str(text or "")):
        cat = unicodedata.category(ch)
        out.append(" " if cat == "Cc" else "" if cat == "Cf" and ch not in "\u200c\u200d" else ch)
    return "".join(out)


def tidy(text): return " ".join(re.split(r"[ \u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]+", _clean(text))).strip()
def key(text): return tidy(unicodedata.normalize("NFKC", tidy(text)).replace("\u200c", "").replace("\u200d", "")).lower()
def _letters(text): return sum(1 for ch in text if unicodedata.category(ch).startswith("L"))


def allowed(q):
    """How many names a voter may write on this question."""
    n = q.get("written") or 0
    return n if q["method"] in W["methods"] and not q.get("weights") else 0


def allowed_problem(q):
    """Why written names cannot be on this question, or None."""
    n = q.get("written") or 0
    if not n: return None
    if q["method"] not in W["methods"]: return "kind"
    if q.get("weights"): return "weight"                                              # the size of a vote beside a written name could tell who wrote it
    if isinstance(n, bool) or not isinstance(n, int) or not 1 <= n <= (1 if V.VOTE["methods"][q["method"]]["ballot"] == "choose" else W["most_names"]): return "number"
    return None


def name_problem(text, listed, others=()):
    """For the voter's page: "empty", "long", "listed" (choose it on the ballot instead) or "twice"."""
    t = tidy(text)
    if _letters(t) < W["least_letters"]: return "empty"
    if len(t) > W["name_longest"] or len(t.encode()) > W["block_bytes"]: return "long"
    if key(t) in {key(x) for x in listed}: return "listed"
    return "twice" if key(t) in {key(x) for x in others} else None


def comment_tidy(text):
    """A comment keeps its lines, never more than one empty line together."""
    return re.sub(r"\n{3,}", "\n\n", "\n".join(tidy(x) for x in str(text or "").replace("\r\n", "\n").replace("\r", "\n").split("\n"))).strip("\n")
def comment_problem(text):
    t = comment_tidy(text)
    return "long" if len(t) > C["longest"] or len(t.encode()) > C["blocks"] * W["block_bytes"] else None


def name_block(text): return tidy(text).encode()
def comment_blocks(text):
    raw, n = comment_tidy(text).encode(), W["block_bytes"]
    return [raw[i * n:(i + 1) * n] for i in range(C["blocks"])]


def _text(raw):
    try: return raw.decode("utf-8")
    except UnicodeDecodeError: return None


def read_name(opened):
    """The name in one opened block, or "" where it holds none a voter's page would have sent."""
    raw = V.text_bytes(opened); t = tidy(_text(raw)) if raw else ""
    if not t or len(t) > W["name_longest"] or _letters(t) < W["least_letters"]: return ""
    return t + "." if key(t) in _BUILT_IN else t                                        # words a computer language keeps for itself


def read_comment(opened):
    raws = [V.text_bytes(x) for x in opened]
    if any(r is None for r in raws): return ""
    return comment_tidy(_text(b"".join(raws)) or "")[:C["longest"]]


# ---- counting them ---------------------------------------------------------------------------------------------------------------------
def spellings(names):
    """Every written name under its shortest form for comparing: {key: (the spelling used most, how many)}."""
    seen = {}
    for t in names:
        if t: seen.setdefault(key(t), {}); seen[key(t)][t] = seen[key(t)].get(t, 0) + 1
    return {k: (min(x, key=lambda t: (-x[t], [ord(c) for c in t])), sum(x.values())) for k, x in seen.items()}


def joined(k, joins):
    """Where a spelling ends up after the organiser's joins; a circle is never followed."""
    to = {key(a): key(b) for a, b in joins or []}; been = set()
    while k in to and k not in been: been.add(k); k = to[k]
    return k


def join_problem(pairs, a, b, names, listed):
    """Why spelling a cannot be joined to b, or None. b may be a name on the ballot, or nothing: that person does not stand, so the name is
    set aside like one that stepped back."""
    have = {key(x) for x in names}; ka, kb = key(a), key(b)
    if ka not in have: return "unknown"
    if kb and kb not in have and kb not in {key(x) for x in listed}: return "unknown"
    if ka == kb or ka in {key(x) for x in listed}: return "same"
    if any(key(x) == ka for x, _ in pairs or []): return "again"
    return "circle" if joined(kb, [*(pairs or []), [a, b]]) == ka or ka == joined(kb, pairs) else None


def with_names(q, ballot, listed_values, rows, joins=()):
    """The question as if the written names had stood on the ballot: its names, its opened values in the same shape, and what was written.
    ballot "choose" or "approve": listed_values are the totals, rows [[mark for each place], [name for each place]].
    ballot "rank": listed_values is empty, rows [[every place on the ballot, listed first], [name for each written place]].
    A name counts once for each ballot. A written name that stands on the ballot counts for it where a voter could not have chosen both;
    on a ballot with several choices it is only told apart (on_ballot), because nobody can see whether that voter had chosen it already."""
    listed = list(q["candidates"]); n = len(listed); at = {key(c): i for i, c in enumerate(listed)}
    show = spellings([t for _, names in rows for t in names]); keys = sorted({joined(k, joins) for k in show} - {*at, ""}, key=lambda k: [ord(c) for c in k])
    label = {k: show[k][0] if k in show else next(b for _, b in joins if key(b) == k) for k in keys}
    names = listed + [label[k] for k in keys]; place = {**at, **{k: n + i for i, k in enumerate(keys)}, "": None}
    unnamed = on_ballot = 0; votes = [0] * len(names)
    if ballot != "rank":
        votes[:n] = listed_values
        for marks, texts in rows:
            had = set()
            for mark, t in zip(marks, texts):
                if not mark: continue
                i = place[joined(key(t), joins)] if t else None
                if i is None: unnamed += 1
                elif i < n and ballot == "approve": on_ballot += 1
                elif i not in had: had.add(i); votes[i] += 1
        values = votes
    else:
        values = []
        for marks, texts in rows:
            order = sorted(x for x in marks if x); out = [0] * len(names)
            if order != list(range(1, len(order) + 1)): values += [2 if i == 0 else 0 for i in range(len(names))]; continue      # an order that skips or repeats stays wrong
            rank = 0
            for i in sorted((i for i, x in enumerate(marks) if x), key=lambda i: marks[i]):
                t = texts[i - n] if i >= n else None; j = i if i < n else place[joined(key(t), joins)] if t else None
                if j is None: unnamed += 1; continue
                if j < n and i >= n and marks[j]: on_ballot += 1; continue                    # the voter had put that name in order already
                if out[j]: continue
                rank += 1; out[j] = rank
            for i in range(n, len(names)): votes[i] += int(out[i] == 1)
            values += out
    return {"names": names, "values": values, "written": {names[i]: votes[i] for i in range(n, len(names))}, "unnamed": unnamed, "on_ballot": on_ballot}


def for_everybody(result, least=None):
    """One question's result as the page for everybody shows it: a written name with fewer than five votes that did not win stands nowhere,
    not in the totals and not in the rounds; its votes are only counted under other_names. The joined spellings stay with the record."""
    least = V.VOTE["small_group_min"] if least is None else least
    if "questions" in result: return {**result, "questions": [for_everybody(q, least) for q in result["questions"]]}
    if "written" not in result: return result
    won = set(result.get("winners") or []) | {result.get("winner")}
    hide = {n for n, v in result["written"].items() if v < least and n not in won}
    def out(x):
        if isinstance(x, dict): return {k: out(v) for k, v in x.items() if k not in hide}
        if isinstance(x, list): return [out(v) for v in x if not (isinstance(v, str) and v in hide)]
        return x
    kept = out({k: v for k, v in result.items() if k not in ("joined", "unnamed", "on_ballot")})
    return {**kept, "other_names": sum(v for n, v in result["written"].items() if n in hide) + result.get("unnamed", 0) + result.get("on_ballot", 0)}
