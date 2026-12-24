"""Provider directory: who can provide each slot of the provider ledger in each country, and how to connect them.

The ledger (providers/registry.v1.json) says what waits on a provider. The directory (providers/directory.v1.json) says which
real providers can fill each slot in each country, how they connect, where to request access and exactly what to ask for.
Providers covering many countries come first (owner rule 2026-11-06). A country's own authority (tax office, company register,
national ID) is listed under "authorities". Nothing here switches anything on: a connection goes live only through
services/partner_connections.py (sandbox test, signed contract, two staff approvals), and the ledger's own gate still applies.

    directory.candidates("momo_mtn", "RW")   -> providers in order, multi-country first
    directory.authority("e_invoice_network", "MX")
    directory.coverage()                      -> every slot and inhabited country: provider, authority or a written gap
    directory.request_pack("pawapay", "momo_mtn", "RW")  -> what to ask for, where, and a ready request message
"""
import json, os

HERE = os.path.dirname(os.path.abspath(__file__))
DIRECTORY = os.path.join(HERE, "directory.v1.json")
_CACHE = {}


def directory():
    if "d" not in _CACHE:
        with open(DIRECTORY, encoding="utf-8") as f:
            _CACHE["d"] = json.load(f)
    return _CACHE["d"]


def _expand(codes):
    g, out = directory()["groups"], set()
    for c in codes or []:
        out |= set(g[c[1:]]) if c.startswith("@") else {c}
    return out


def countries_of(provider):
    """The pack countries a provider covers, after its exceptions."""
    return _expand(provider["covers"]) - _expand(provider.get("except_", []))


def provider(pid):
    for p in directory()["providers"]:
        if p["id"] == pid:
            return p
    raise KeyError(pid)


def slots():
    """Every slot of the ledger, including the generated catalog slots."""
    import providers
    return {i["id"]: i for i in providers.items()}


def candidates(slot, country):
    """Providers that cover this slot in this country: the widest coverage first, then by name."""
    c = (country or "").upper()
    found = [p for p in directory()["providers"] if slot in p["slots"] and c in countries_of(p)]
    return sorted(found, key=lambda p: (-len(countries_of(p)), p["name"].lower()))


def authority(slot, country):
    """The country's own body for this slot, if one is listed (a group key such as @EEA covers its countries)."""
    table, c = directory()["authorities"].get(slot, {}), (country or "").upper()
    if c in table:
        return table[c]
    for key, entry in table.items():
        if key.startswith("@") and c in _expand([key]):
            return entry
    return None


def _inhabited():
    g = directory()["groups"]
    return set(g["ALL"])


def gap_reason(slot, country):
    """Why no provider is named yet: one of directory gap_reasons, never left blank."""
    d = directory()
    g = d["groups"]
    if country in g["NO_RESIDENTS"]:
        return "no_residents"
    if country in g["SANCTIONED"]:
        return "sanctions"
    if country in g["RESTRICTED"]:
        return "restricted_market"
    if slot in d["authority_slots"]:
        return "authority_not_named_yet"
    return "local_partner_to_find"


def coverage():
    """For every slot and every country it applies to: 'provider' (a named provider covers it), 'authority' (only the
    country's own body), or a gap with its reason. Countries without residents and fully sanctioned countries are gaps by rule."""
    import providers
    out = {}
    packs = set(directory()["groups"]["ALL"]) | set(directory()["groups"]["NO_RESIDENTS"])
    for sid, item in slots().items():
        rows = {}
        for c in sorted(packs):
            if not providers.applies(item, c):
                continue
            if candidates(sid, c):
                rows[c] = "provider"
            elif authority(sid, c):
                rows[c] = "authority"
            else:
                rows[c] = "gap:" + gap_reason(sid, c)
        out[sid] = rows
    return out


def tally():
    """Totals for the coverage report: how many slot and country pairs have a named provider, only an authority, or a gap."""
    t = {"provider": 0, "authority": 0, **{"gap:" + r: 0 for r in directory()["gap_reasons"]}}
    for rows in coverage().values():
        for v in rows.values():
            t[v] = t.get(v, 0) + 1
    return t


def gaps(reason="local_partner_to_find"):
    return {sid: sorted(c for c, v in rows.items() if v == "gap:" + reason) for sid, rows in coverage().items() if any(v == "gap:" + reason for v in rows.values())}


def _message(name, slot_name, c, asks):
    who = directory()["requester"]
    return "\n".join([
        f"Subject: {who['company']} integration request: {who['product']} with {name} for {slot_name} ({c})",
        "",
        f"{who['company']} would like to connect its product {who['product']} to {name} for {slot_name} in {c}.",
        "Please share:",
        *[f"- {a}" for a in asks],
        "",
        f"{who['company']} can provide its company registration, the licences held by its partners, a security questionnaire and its webhook addresses.",
    ])


def own_pack(pid, name, docs, slot, country):
    """The same pack for a provider staff added themselves: it asks for what the slot needs."""
    item, c = slots()[slot], (country or "").upper()
    asks = list(item.get("needed_from_provider", []))
    return {"provider": pid, "slot": slot, "country": c, "route": "apply", "route_words": directory()["routes"]["apply"], "signup": None, "docs": docs,
            "sandbox": "on_request", "ask_for": asks, "who_pays": item.get("who_pays"), "cost": "paid", "connector": None, "message": _message(name, item["name"], c, asks)}


def request_pack(pid, slot, country):
    """Everything staff need to ask a provider for access: the route, where to go, what to ask for, what we hand over, and a
    ready request message in plain words. The message never carries a key, a name of a person or a price."""
    p, item = provider(pid), slots()[slot]
    if slot not in p["slots"]:
        raise ValueError(f"{pid} does not provide {slot}")
    c = (country or "").upper()
    if c not in countries_of(p):
        raise ValueError(f"{pid} does not cover {c}")
    route = directory()["routes"][p["route"]]
    asks = list(dict.fromkeys(p["ask_for"] + item.get("needed_from_provider", [])))
    message = _message(p["name"], item["name"], c, asks)
    return {"provider": pid, "slot": slot, "country": c, "route": p["route"], "route_words": route, "signup": p.get("signup"),
            "docs": p["docs"], "sandbox": p["sandbox"], "ask_for": asks, "who_pays": item.get("who_pays"), "cost": p["cost"], "connector": p.get("connect"),
            "message": message}
