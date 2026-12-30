"""What LynkLayout works with, each to be switched off (LL piece 11; owner locked 26 December 2026; section 8; blueprint 64.12.12). The list is catalog/layout-money.v1.json
links. A layout always works alone: making, saving, the shopping list, the set-up sheet, the return list and printing ask nothing of any other service."""
from core import layout_money as LM
from services.improvements import Table

LINKS = {x["id"]: tuple(x["earnings"]) for x in LM.LM["links"]["list"]}
OF = {e: i for i, l in LINKS.items() for e in l}


class LayoutLinks:
    def __init__(s, platform): s.p, s.t = platform, Table(platform.c.store.db, "ll_links")

    def set(s, m, by, link, on):
        if link not in LINKS: raise ValueError("unknown link")
        s.p.layout_money._may(m, by); r = s.t.get(m) or {"off": []}; s.t.put(m, {"off": sorted(set(r["off"]) - {link} | (set() if on else {link}))}); return s.shown(m)

    def on(s, m, link): return link not in (s.t.get(m) or {"off": []})["off"]
    def may(s, m, earning): return m is None or earning not in OF or s.on(m, OF[earning])
    def shown(s, m): return {i: s.on(m, i) for i in LINKS}

    def ask(s, ref, i, who):
        """The host asks a seller in LynkChat about one part of the order. The seller sees the request it already has, and nobody's name."""
        O = s.p.layout_orders; r = O._host(ref, who); p = next((x for x in r["order"]["parts"] if x["id"] == i), None); m = r["layout"][0] if r["layout"] else None
        if p is None or p["state"] == "chosen" or not s.on(p["seller"], "chat") or (m and not s.on(m, "chat")): return None                 # before Send a seller hears of nothing
        k = f"{ref}|{i}"; x = s.t.get(f"chat|{k}")
        if x is None: x = {"conversation": s.p.office_chat.open(p["seller"], side="external")}; s.t.put(f"chat|{k}", x)
        return x["conversation"]
