"""LynkQuery joined to the platform in one step. The platform says, after LynkAPI's routes are registered:

    from services.query_join import join
    s.query_join = join(s)

Nothing happens before the registers carry LynkQuery: without its plans join() gives None, and an automation or an API permission runs only
once its own register holds it. So the line may stand before the name is cleared.

Who somebody is comes only from the platform's own role map (services/shared.py) and the signed-in session, never from the device."""
import json
import os
import socket
import types

from services import query as Q
from services.switches import HOME

ROLES = {"owner": "owner", "manager": "manager", "staff": "staff", "accountant": "viewer", "auditor": "viewer"}        # an accountant and an auditor read, and change nothing


def _names():
    """{language: its English name}, from the one list of languages."""
    with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "design", "fonts", "scripts.v1.json"), encoding="utf-8") as f: return {k: v["name"] for k, v in json.load(f)["languages"].items()}


class QueryJoin:
    def __init__(s, platform, visit=Q.fetch):
        from services import query_api, query_market, query_near, query_partners
        s.p = platform; s.q = platform.query = Q.QueryCloud(platform, visit)
        s.q.rest.page = s._switch                         # SWITCHES (services/switches.py): LynkQuery's own switch or the master, as every server meets it
        s.q.rest.country = platform.developers._land      # the same country the front door of every API goes by
        s.q.alike.resolve = socket.gethostbyname          # the public address book of the internet; a name only, no page is opened
        s.q.near.places = query_near.MapDoor(platform.map_cloud)
        if getattr(platform, "rian_model", None): s.q.write.writer = query_partners.RianWriter(platform.rian_model, _names())          # LynkRian on LynkOmni's own server, once it runs
        s.q.shop.shop = query_market.MarketDoor(platform.market)
        s.q.site.others = lambda owner, me: any(r in ("owner", "manager") and s.q.site.whose(owner, n) != s.q.site.whose(owner, me) for n, r in s.team(owner))
        s.automations = Q.register(platform.flow, platform, s.q)
        s.permissions = query_api.register(platform)

    def _switch(s, country, minute):
        l = s.p.switches.public(country, minute * 60); return l.get(HOME.get("lynkquery", "")) or l.get("everything")

    # ---- people
    def _name(s, person):
        n = s.p.account.display_name(person); u = s.p.account.db.execute("select username from acct_people where person=?", (person,)).fetchone()
        u = f"@{u[0]}" if u and u[0] else ""; return n["name"] if n else u or person, u

    def _people(s, business):
        """{person: (name, role)}, each name one person's only."""
        l = {k.split("|", 1)[1]: ROLES[v["role"]] for k, v in s.p.shared.roles.items() if k.split("|", 1)[0] == business and v["role"] in ROLES}
        return {x: (s.q.site.named(business, x, *s._name(x)), r) for x, r in l.items()}

    def team(s, business): return sorted(s._people(business).values())

    # ---- a person's page: the one public address the screens use
    def call(s, person, business, device, body, now=None):
        """person, business and device come from the signed-in session. Somebody without a role there gets a closed door and learns nothing."""
        l = s._people(business); name, role = l.get(person, ("", "")); client = None if role else s.q.guests.client_of(business, person)
        if client: name, role = s.q.site.named(business, person, *s._name(person)), "client"
        return s.q.door.call(types.SimpleNamespace(owner=business, name=name, role=role, device=device, team=sorted(l.values()) if role and not client else [], client=client), body, now)

    # ---- a client's own person: the page of an invitation, open to any signed-in person who holds its code
    def invited(s, code, now=None):
        """{business, client}: what the person reads before accepting; None once the code has ended."""
        x = s.q.guests.look(code, now); return x and {"business": s.p.market.shop_name(x["owner"]), "client": x["client"]}

    def accept(s, person, code, now=None):
        """The business the person may open now, or None. Somebody of the business itself keeps the own role."""
        x = s.q.guests.look(code, now)
        if not x or person in s._people(x["owner"]): return None
        return s.q.guests.accept(code, person, s.q.site.named(x["owner"], person, *s._name(person)), now)

    def businesses(s, person): return [{"business": o, "name": s.p.market.shop_name(o)} for o in s.q.guests.where(person)]

    def google(s, person, business, site, consent, ref):
        """After Google's own page: ref is where the platform's secret store keeps the key. Only the owner; raises with the reason."""
        s.q.google.connect(business, s._people(business).get(person, ("", ""))[1], site, consent, ref)

    # ---- without signing in
    def report(s, code, now=None, word=None):
        """The page of a link that shows the newest report (services/query_show.py); None once it has ended."""
        return s.q.show.page(code, now, word)

    def passed(s, code, now=None):
        """The page of a text that waits for comments (services/query_share.py); None once the link has ended."""
        return s.q.share.page(code, now)

    def remark(s, code, part, text, now=None, wording=False): return s.q.share.remark(code, part, text, now, wording)

    def public(s, method, path, headers, body=b"", now=None):
        """The one public route for customers' websites and servers (services/query_public.py): status, headers, body."""
        from services import query_public
        return query_public.answer(s.q, method, path, headers, body, now)

    def file(s, code, out, now=None):
        """The one-time download of a website's record: writes it to out and gives its name, or None when the code opens nothing."""
        return s.q.leave.take(code, out, now)

    # ---- leaving
    def gone(s, business): s.q.forget(business)
    def person_gone(s, person): s.q.guests.left(person); s.q.db.execute("delete from qy_home where person=?", (person,)); s.q.db.execute("delete from qy_pin where person=?", (person,)); s.q.db.commit()


def join(platform, visit=Q.fetch):
    from services import billing
    return QueryJoin(platform, visit) if "lynkquery" in billing.FAMILIES else None
