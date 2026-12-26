"""LynkQuery joined to the platform in one step. The platform says, after LynkAPI's routes are registered:

    from services.query_join import join
    s.query_join = join(s)

Nothing happens before the registers carry LynkQuery: without its plans join() gives None, and an automation or an API permission runs only
once its own register holds it. So the line may stand before the name is cleared.

Who somebody is comes only from the platform's own role map (services/shared.py) and the signed-in session, never from the device."""
import types

from services import query as Q

ROLES = {"owner": "owner", "manager": "manager", "staff": "staff", "accountant": "viewer", "auditor": "viewer"}        # an accountant and an auditor read, and change nothing


class QueryJoin:
    def __init__(s, platform, visit=Q.fetch):
        from services import query_api, query_market, query_near
        s.p = platform; s.q = platform.query = Q.QueryCloud(platform, visit)
        s.q.near.places = query_near.MapDoor(platform.map_cloud)
        s.q.shop.shop = query_market.MarketDoor(platform.market)
        s.q.site.others = lambda owner, me: any(r in ("owner", "manager") and s.q.site.whose(owner, n) != s.q.site.whose(owner, me) for n, r in s.team(owner))
        s.automations = Q.register(platform.flow, platform, s.q)
        s.permissions = query_api.register(platform)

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
        l = s._people(business); name, role = l.get(person, ("", ""))
        return s.q.door.call(types.SimpleNamespace(owner=business, name=name, role=role, device=device, team=sorted(l.values()) if role else [], client=None), body, now)

    # ---- leaving
    def gone(s, business): s.q.forget(business)


def join(platform, visit=Q.fetch):
    from services import billing
    return QueryJoin(platform, visit) if "lynkquery" in billing.FAMILIES else None
