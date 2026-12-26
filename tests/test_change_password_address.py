"""The address password managers open when a person wants to change a password (PASSWORD UPDATE, build table 107.6)."""
import unittest
from unittest import mock

from core import ways_in as W
from identity.elsewhere_web import Web


class ChangePassword(unittest.TestCase):
    def test_it_opens_the_accounts_own_security_page_in_one_step_and_nothing_else_does(self):
        web = Web(mock.Mock()); s, h, body = web.handle("GET", "https://account.lynkomni.com/.well-known/change-password")
        self.assertEqual((s, h["location"], h["cache-control"], body), (302, "https://account.lynkomni.com/security", "no-store", ""))
        self.assertIsNone(W.change_password_address("/security")); self.assertEqual(web.handle("POST", "https://account.lynkomni.com/.well-known/change-password")[0], 405)
        # a password manager first asks for an address that cannot exist: only a site that says "not found" there is believed
        self.assertEqual(web.handle("GET", "https://account.lynkomni.com/.well-known/resource-that-should-not-exist-whose-status-code-should-not-be-200")[0], 404)


if __name__ == "__main__": unittest.main()
