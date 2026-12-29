"""LynkRian: compare two documents (owner, 25 December 2026; improvement 29). LynkOmni finds every difference exactly, with no model and on
the person's own device: the rows rebuild both documents, so nothing can be missing from the list. Only spacing is not compared.

The Python reference; ts/src/riancompare.ts must agree on every case of contract/vectors/rian-compare.v1.json (python3 tools/rian_compare_vectors.py)."""
from bisect import bisect_left
from collections import Counter

from core import rian

SPACES, ENDS, UNSPACED_ENDS, MARKS = " \t\r\u00a0\u202f\u3000", ".!?\u061f\u0964\u06d4\u1362", "\u3002\uff01\uff1f", ".,;:!?()[]\"\u201c\u201d\u00ab\u00bb\u060c\u061b\u061f\u06d4\u0964\u1361\u1362\u1363"
UNSPACED = ((0x0E00, 0x0EFF), (0x1000, 0x109F), (0x1780, 0x17FF), (0x3001, 0x30FF), (0x3400, 0x9FFF), (0xFF01, 0xFF5E))
UNITS_MAX, WORK_MAX = 20000, 4_000_000


def units(text):
    """The sentences and lines of a text, each with single spaces."""
    out, cur, chars = [], [], text.replace("\r\n", "\n").replace("\r", "\n")
    def end():
        if cur and cur[-1] == " ":
            cur.pop()
        if cur:
            out.append("".join(cur))
        cur.clear()
    for i, c in enumerate(chars):
        if c == "\n":
            end()
        elif c in SPACES:
            if cur and cur[-1] in ENDS:
                end()
            elif cur and cur[-1] != " ":
                cur.append(" ")
        else:
            cur.append(c)
            if c in UNSPACED_ENDS:
                end()
    end()
    return out


def words(unit):
    """The words and marks of a sentence, in order, each with whether a space stands before it."""
    out, space, chars = [], False, unit
    fresh = True
    for i, c in enumerate(chars):
        if c == " ":
            space, fresh = True, True
            continue
        alone = any(a <= ord(c) <= b for a, b in UNSPACED)
        # a mark inside a number or a word (9.50, 3:20) stays with it; at either end it stands by itself
        if c in MARKS:
            before, after = chars[i - 1] if i else " ", chars[i + 1] if i + 1 < len(chars) else " "
            alone = alone or before == " " or after == " " or before in MARKS or after in MARKS
        if alone or fresh:
            out.append([c, space])
        else:
            out[-1][0] += c
        space, fresh = False, alone
    return [(w, s) for w, s in out]


def _lcs(a, b):
    """The pairs of places that stay the same, as many as possible; None when that is too much work."""
    n, m = len(a), len(b)
    if n * m > WORK_MAX:
        return None
    row, table = [0] * (m + 1), []
    for i in range(n - 1, -1, -1):
        new = [0] * (m + 1)
        for j in range(m - 1, -1, -1):
            new[j] = row[j + 1] + 1 if a[i] == b[j] else max(row[j], new[j + 1])
        table.append(new)
        row = new
    table.reverse()
    table.append([0] * (m + 1))
    out, i, j = [], 0, 0
    while i < n and j < m:
        if a[i] == b[j]:
            out.append((i, j)); i += 1; j += 1
        elif table[i + 1][j] >= table[i][j + 1]:
            i += 1
        else:
            j += 1
    return out


def _same(a, b):
    """The sentences that stay in place: first those standing once in each document, in the longest common order, then the best between them."""
    ca, cb, at = Counter(a), Counter(b), {u: j for j, u in enumerate(b)}
    once = [(i, at[u]) for i, u in enumerate(a) if ca[u] == 1 and cb.get(u) == 1]
    ends, last, back = [], [], []
    for k, (_, j) in enumerate(once):
        p = bisect_left(ends, j)
        ends[p:p + 1], last[p:p + 1] = [j], [k]
        back.append(last[p - 1] if p else None)
    chain, k = [], last[-1] if last else None
    while k is not None:
        chain.append(once[k])
        k = back[k]
    out, i, j = [], 0, 0
    for x, y in chain[::-1] + [(len(a), len(b))]:
        part = _lcs(a[i:x], b[j:y])
        if part is None:
            return None
        out += [(i + p, j + q) for p, q in part] + ([(x, y)] if x < len(a) else [])
        i, j = x + 1, y + 1
    return out


def _parts(was, now):
    """The words of a changed sentence: [0, text] in both, [-1, text] only before, [1, text] only after."""
    a, b = words(was), words(now)
    pairs = _lcs([w for w, _ in a], [w for w, _ in b])
    out, i, j = [], 0, 0
    def add(kind, ws):
        for w, s in ws:
            if out and out[-1][0] == kind:
                out[-1][1] += (" " if s else "") + w
            else:
                out.append([kind, w])
    for x, y in (pairs or []) + [(len(a), len(b))]:
        add(-1, a[i:x]); add(1, b[j:y])
        if x < len(a):
            add(0, a[x:x + 1])
        i, j = x + 1, y + 1
    return out, len(pairs or []), len(a), len(b)


def compare(first, second):
    """{"ok", "same", "rows"}: every row is changed (was, now, parts), removed (was), added (now) or moved (was). a and b are the places of the
    sentence in each document, counted from 0; figure says whether a number is part of the difference."""
    a, b = units(first), units(second)
    if max(len(a), len(b)) > UNITS_MAX:
        return {"ok": False, "why": "too_long"}
    same = _same(a, b)
    if same is None:
        return {"ok": False, "why": "too_long"}
    da, db = rian.own_decimal([first]), rian.own_decimal([second])
    figures = lambda t, d: [*sorted(rian.numbers_in(t, d)), *sorted(rian.unsure(t, d))]  # noqa: E731
    left, right = set(range(len(a))) - {i for i, _ in same}, set(range(len(b))) - {j for _, j in same}
    moved, spare = {}, {}
    for i in sorted(left):
        spare.setdefault(a[i], []).append(i)
    for j in sorted(right):
        if spare.get(b[j]):
            moved[j] = spare[b[j]].pop(0)
    left -= set(moved.values())
    rows, i, j = [], 0, 0
    for x, y in same + [(len(a), len(b))]:
        olds, news, at = [k for k in range(i, x) if k in left], [k for k in range(j, y)], 0
        fresh = [k for k in news if k not in moved]
        for o in olds:
            best, found = 0, None
            for n in range(at, len(fresh)):
                p, kept, la, lb = _parts(a[o], b[fresh[n]])
                if 4 * kept >= la + lb and kept * 1000 // (la + lb) > best:
                    best, found = kept * 1000 // (la + lb), (n, p)
            if found:
                for n in range(at, found[0]):
                    rows.append({"kind": "added", "b": fresh[n], "now": b[fresh[n]], "figure": bool(figures(b[fresh[n]], db))})
                n = fresh[found[0]]
                rows.append({"kind": "changed", "a": o, "b": n, "was": a[o], "now": b[n], "parts": found[1], "figure": figures(a[o], da) != figures(b[n], db)})
                at = found[0] + 1
            else:
                rows.append({"kind": "removed", "a": o, "was": a[o], "figure": bool(figures(a[o], da))})
        for n in fresh[at:]:
            rows.append({"kind": "added", "b": n, "now": b[n], "figure": bool(figures(b[n], db))})
        for n in news:
            if n in moved:
                rows.append({"kind": "moved", "a": moved[n], "b": n, "was": b[n], "figure": False})
        i, j = x + 1, y + 1
    return {"ok": True, "same": not rows, "rows": rows}
