"""EML-28, Every bill to the cent, LynkOmni's half: 1,000 customers buy, add and take away mailboxes and domains for a month, and pay the next one.

The prices are made up (the real ones are not in this repository). The hand rule, kept apart from the service: a bill counts up one by one
from what the plan holds; more in the middle of a month pays only for the days that are left (February 2027 has 28), each side rounded down
once; less begins with the next month and gives nothing back. Every cent the provider was asked for must be in that sum, and not one more."""
import datetime as dt, random, unittest

from services.mail_plans import DAY, MailPlans, bill
from tests.test_mail_plans import P

T = int(dt.datetime(2027, 2, 1, 9, tzinfo=dt.timezone.utc).timestamp())


def by_hand(tier, boxes, domains):
    """Counting up one at a time. None where the plan does not go that far."""
    cents = (0, 700, 2300, 9100)[tier]
    for n in range((1, 2, 4, 6)[tier] + 1, boxes + 1):
        if tier == 0 or (tier == 1 and n > 8): return None
        cents += (0, 310, 640, 1700)[tier]
    for n in range((0, 1, 2, 9)[tier] + 1, domains + 1):
        if tier == 0 or (tier == 1 and n > 4): return None
        cents += (0, 230, 170, 110)[tier]
    return cents


class EveryBill(unittest.TestCase):
    def test_the_three_worked_out_first(self):
        for tier, boxes, domains, month in ((1, 4, 3, 1780), (2, 10, 5, 6650), (3, 8, 12, 12830)):
            self.assertEqual((by_hand(tier, boxes, domains), bill(P, tier, boxes, domains)["cents"], bill(P, tier, boxes, domains, "year")["cents"]), (month, month, month * 10))

    def test_a_thousand_customers_for_a_month(self):
        r, now, asked = random.Random(28), [T], []
        m = MailPlans(P, lambda b, order, cents, standing: asked.append((b, order, cents)) or "x", lambda: now[0])
        hand, has, wants, refused, ups, downs = {}, {}, {}, 0, 0, 0

        def pays(b, want, cents):
            before = m.plan(b)["tier"], m.plan(b)["boxes"]; got = m.change(b, want[0], "month", want[1], want[2])
            if cents == 0: self.assertEqual(got["state"], "done"); return
            self.assertEqual((got["state"], got["cents"]), ("pay", cents), (b, want)); self.assertEqual((m.plan(b)["tier"], m.plan(b)["boxes"]), before, "nothing opens before the money is there")
            self.assertEqual(m.answered(got["order"], True), "paid"); hand[b] += cents

        for i in range(1000):
            b, want = f"b{i}", (i % 4, 1, 0)
            m.connect(b, "k" * 40); hand[b] = 0
            if want[0]:
                want = (want[0], r.randint(1, 12), r.randint(0, 11))
                while by_hand(*want) is None:
                    with self.assertRaises(ValueError): m.change(b, want[0], "month", want[1], want[2])
                    refused += 1; want = (want[0], r.randint(1, 12), r.randint(0, 11))
                pays(b, want, by_hand(*want))
            has[b] = want; wants[b] = None
        for left in (21, 14, 7):                                                       # after one, two and three weeks
            now[0] = T + (28 - left) * DAY
            for i in range(1000):
                b = f"b{i}"
                if not has[b][0]: continue
                old, new = has[b], (max(has[b][0], r.choice((1, 2, 3))) if r.random() < .3 else has[b][0], max(1, has[b][1] + r.randint(-3, 3)), max(0, has[b][2] + r.randint(-2, 2)))
                if by_hand(*new) is None:
                    with self.assertRaises(ValueError): m.change(b, new[0], "month", new[1], new[2])
                    refused += 1; continue
                a, z = by_hand(*old), by_hand(*new)
                if new == old: m.change(b, new[0], "month", new[1], new[2]); wants[b] = None
                elif z <= a:
                    self.assertEqual(m.change(b, new[0], "month", new[1], new[2])["state"], "later"); wants[b] = new; downs += 1; p = m.plan(b); self.assertEqual((p["tier"], p["boxes"], p["domains"]), old, "what was paid for stays until the month ends")
                else: pays(b, new, z * left // 28 - a * left // 28); has[b], wants[b] = new, None; ups += 1
        now[0] = T + 28 * DAY; n = len(asked); again = m.tick(); self.assertEqual(sum(w == "again" for _, w in again), 750); self.assertEqual(len(asked) - n, 750)
        for b, order, cents in asked[n:]:
            want = wants[b] or has[b]; self.assertEqual(cents, by_hand(*want), b); self.assertEqual(m.answered(order, True), "paid"); hand[b] += cents; p = m.plan(b); self.assertEqual((p["tier"], p["boxes"], p["domains"]), want)
        self.assertEqual(m.tick(), []); self.assertEqual(sum(o["due"] for o in m.orders.values() if o["state"] == "paid"), sum(hand.values())); self.assertEqual(sum(c for _, _, c in asked), sum(hand.values()))
        self.assertTrue(all(hand[f"b{i}"] == 0 for i in range(0, 1000, 4)), "the free ones never pay"); self.assertGreater(ups, 500); self.assertGreater(downs, 500); self.assertGreater(refused, 100)


if __name__ == "__main__":
    unittest.main()
