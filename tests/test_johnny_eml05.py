"""EML-05, Two systems, one down: LynkOmni's side. The mail that businesses use is off for two hours, and receipts, orders and invoices still go out.

Worked out first: 40 businesses send their receipts and their documents (orders, invoices) in their own name. From 14:00 to 16:00 their mail is off. In that time 1,200 emails are due, one every six
seconds: all 1,200 leave at once from LynkOmni's own sender, each once. The 300 before and the 300 after go in the business's own name. 1,800 people, 1,800 emails, none twice.
"""
import unittest

from services.emails import EmailDesk, SandboxEmailDoor
from services.mail_name import MailNames
from services.messages import Notifier
from tests.test_mail_name import KEY, OwnMail, URL

DAY = 1_800_000_000


class TwoSystems(unittest.TestCase):
    def test_receipts_go_out_while_the_mail_is_off(self):
        mail, door, clock = OwnMail(), SandboxEmailDoor(), [DAY]
        names = MailNames(mail.post, lambda: clock[0])
        desk = EmailDesk(door, lambda p: {"to": f"{p}@far.example", "word": "Mango", "business": "Shop", "record": "LOORD-1024"}, own=names)
        n = Notifier(desk)
        for b in range(40):
            names.connect(f"b{b}", KEY, URL)
        ways = {"before": 0, "off": 0, "after": 0}
        for i in range(1800):
            clock[0] += 6
            when = "before" if i < 300 else "off" if i < 1500 else "after"
            mail.away = 10 ** 9 if when == "off" else 0
            own, ours = len(mail.got), len(door.sent)
            n.notify("receipt" if i % 2 else "document", f"p{i}", f"e{i}", clock[0], business=f"b{i % 40}", contacts=("email",))
            self.assertEqual((len(mail.got) - own, len(door.sent) - ours), (0, 1) if when == "off" else (1, 0), (i, when))
            ways[when] += 1
        self.assertEqual(ways, {"before": 300, "off": 1200, "after": 300})
        people = [q["to"]["address"] for q in mail.got.values()] + [m["to"] for _stream, m in door.sent]
        self.assertEqual((len(people), len(set(people))), (1800, 1800))


if __name__ == "__main__":
    unittest.main()
