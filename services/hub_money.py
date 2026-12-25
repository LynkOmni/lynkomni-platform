"""Money for apps on LynkHub (build section 11): the licensed merchant of record sells the app, collects any tax, takes the payment and pays the
developer; LynkOmni holds nothing. A bill comes before its month or year begins, counts as paid only on the partner's answer, and waits where no
partner is signed for the country. Days not used are given back. What LynkOmni earns on it is the owner's decision (register money.share_bps)."""
import json, secrets, time
import providers
from core import hub as U

DAY, M = 86400, U.H["money"]


class Money:
    def __init__(s, hub, seller=None):
        from services.storefront_partners import SandboxMerchantOfRecord
        s.hub, s.db, s.seller = hub, hub.db, seller or SandboxMerchantOfRecord()
        s.open = lambda country: providers.ready("app_charges", country)[0]; s.country = lambda business: None      # where a business is; unknown means nothing is charged
        s.db.executescript("""create table if not exists hb_bills(bill text primary key, app text, business text, cents integer, starts real, ends real, state text, tries integer default 0, next_at real, told integer default 0, tax integer, back integer default 0, back_state text, at real, unique(app, business, starts));""")
    def bill(s, app, business, now):
        """One bill for each period, never two, and none during a trial, for a free app or where no partner is signed."""
        r = s.db.execute("select price,at,trial_ends from hb_joined where app=? and business=? and left is null", (app, business)).fetchone()
        if not r or not r[0] or r[2] is not None or not s.open(s.country(business)): return None
        price, last = json.loads(r[0]), s.db.execute("select max(ends) from hb_bills where app=? and business=? and starts>=?", (app, business, r[1])).fetchone()[0]
        if last is not None and last > now + M["bill_before_days"] * DAY: return None
        first = s.db.execute("select min(starts) from hb_bills where app=? and business=? and starts>=?", (app, business, r[1])).fetchone()[0]; starts = now if last is None else last; anchor = first if first is not None else starts
        n = s.db.execute("select count(*) from hb_bills where app=? and business=? and starts>=?", (app, business, r[1])).fetchone()[0]; b = "ab_" + secrets.token_hex(8)
        s.db.execute("insert into hb_bills(bill,app,business,cents,starts,ends,state,next_at,at) values(?,?,?,?,?,?,?,?,?)", (b, app, business, price["cents"], starts, U.period_end(anchor, price["period"], n + 1), "due", now, now)); s.db.commit(); return b
    def send(s, now):
        for b, business, cents, tries in s.db.execute("select bill,business,cents,tries from hb_bills where state in ('due','again') and next_at<=?", (now,)).fetchall():
            c = s.country(business)
            if s.open(c): s.db.execute("update hb_bills set state='sent', tries=tries+1 where bill=?", (b,)); s.db.commit(); s.seller.charge(f"{b}:{tries + 1}", c, cents, "USD")
    def answer(s, ref, paid, tax_cents=0, now=None):
        """Written by the cloud alone, from the partner's own notice. The same notice twice changes nothing."""
        b, _, n = ref.partition(":"); now = time.time() if now is None else now; r = s.db.execute("select state,tries,app,business,at from hb_bills where bill=?", (b,)).fetchone()
        if not r or not n.isdigit() or int(n) != r[1] or r[0] != "sent": return r[0] if r else None
        if paid: s.db.execute("update hb_bills set state='paid', tax=? where bill=?", (int(tax_cents), b)); s.db.commit(); s.hub.dev._fact("hub.app.paid", now, app_id=r[2], bill=b); return s._late(b, now)
        waits = M["try_again_days"]
        if r[1] <= len(waits): s.db.execute("update hb_bills set state='again', next_at=? where bill=?", (r[4] + waits[r[1] - 1] * DAY, b)); s.db.commit(); s.hub._say(r[3], "hub_pay_failed", r[2]); return "again"
        s.db.execute("update hb_bills set state='unpaid' where bill=?", (b,)); s.db.commit()
        if s.hub.in_(r[2], r[3]): s.hub._out(r[3], r[2], now); s.hub._say(r[3], "hub_ended_unpaid", r[2])
        return "unpaid"
    def _late(s, b, now):
        """Paid after the business had already left: all of it goes back."""
        app, business, starts = s.db.execute("select app,business,starts from hb_bills where bill=?", (b,)).fetchone(); r = s.db.execute("select left from hb_joined where app=? and business=?", (app, business)).fetchone()
        if r and r[0] is not None: s.give_back(app, business, max(r[0], starts) if r[0] >= starts else starts)
        return "paid"
    def give_back(s, app, business, t):
        """Whole days not used, rounded down to a day in the business's favour; bills not yet paid are simply cancelled."""
        s.db.execute("update hb_bills set state='cancelled' where app=? and business=? and state in ('due','again')", (app, business)); total = 0
        for b, cents, starts, ends in s.db.execute("select bill,cents,starts,ends from hb_bills where app=? and business=? and state='paid' and ends>? and back=0", (app, business, t)).fetchall():
            back = U.back(cents, starts, ends, t)
            if back: s.db.execute("update hb_bills set back=?, back_state='asked' where bill=?", (back, b)); s.seller.refund(f"{b}:back", back, "USD"); total += back
        s.db.commit(); return total
    def back_answer(s, ref, done): s.db.execute("update hb_bills set back_state=? where bill=? and back_state='asked'", ("done" if done else "refused", ref.partition(":")[0])); s.db.commit()
    def of(s, business): return [dict(zip(("bill", "app", "cents", "starts", "ends", "state", "tax", "back", "back_state"), r)) for r in s.db.execute("select bill,app,cents,starts,ends,state,tax,back,back_state from hb_bills where business=? order by starts, bill", (business,)).fetchall()]
    def earned(s, app, by, start, end):
        """What the partner took and gave back for one app. The part for LynkOmni, and so what is left, stays empty until the owner has decided it."""
        s.hub.dev._need(app, by, "team"); n, took, back = s.db.execute("select count(*),coalesce(sum(cents),0),coalesce(sum(case when back_state='refused' then 0 else back end),0) from hb_bills where app=? and state='paid' and starts>=? and starts<?", (app, start, end)).fetchone()
        share = None if M["share_bps"] is None else (took - back) * M["share_bps"] // 10000
        return {"bills": n, "took": took, "back": back, "share": share, "yours": None if share is None else took - back - share}
    def tick(s, now):
        for app, b in s.db.execute("select app,business from hb_joined where left is null and price is not null and trial_ends is null").fetchall(): s.bill(app, b, now)
        s.send(now)
