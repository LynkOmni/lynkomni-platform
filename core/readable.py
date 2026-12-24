"""Readable names in addresses (blueprint 110, build table 110.9): a name in any script in plain Latin letters, at most 60 characters. It is
only for people to read; the public id after it decides, so an old or wrong name still finds the item and is sent on to today's address."""
import functools, json, os, re, unicodedata

MOST = 60
_FILE = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "readable-letters.v1.json")


@functools.lru_cache(1)
def _letters():
    with open(_FILE, encoding="utf-8") as f: runs = json.load(f)["letters"]
    return {chr(a + i): t for a, b in runs for i, t in enumerate(b.split(" ")) if t}


def readable(name):
    """"Crème brûlée, 2 kg" gives creme-brulee-2-kg; "" when nothing can be read."""
    table, out = _letters(), []
    for ch in unicodedata.normalize("NFC", str(name or "")):
        if "\uac00" <= ch <= "\ud7a3": out += [table.get(x, "") for x in unicodedata.normalize("NFD", ch)]
        elif ch.isascii(): out.append(ch.lower() if ch.isalnum() else "" if ch == "'" else "-")
        elif ch in table: out.append(table[ch])
        elif unicodedata.category(ch)[0] not in "LM" and ch not in "\u2019\u02bb\u02bc\u05f3\u05f4\u200c\u200d": out.append("-")
    text = re.sub(r"-+", "-", "".join(out)).strip("-")
    if len(text) > MOST: text = text[:MOST + 1].rsplit("-", 1)[0][:MOST] if "-" in text[:MOST + 1] else text[:MOST]          # never half a word where there is a whole one
    return text.strip("-")


def item_part(name, id_):
    """The last part of an item's address: its readable name, then its id."""
    r = readable(name)
    return f"{r}-{id_}" if r else id_


_ITEM = re.compile(r"^(?:[a-z0-9]+(?:-[a-z0-9]+)*-)?(LOLST-\d{4}-\d{4}-\d{4})$", re.I)


def item_id(part):
    """The id in the last part of an address, read in any case, or None."""
    m = _ITEM.match(str(part or ""))
    return m.group(1).upper() if m else None
