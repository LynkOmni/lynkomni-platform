"""One helper for tests that need a finished sign-up (section 4C point 3): the legal name, then the email and the phone number,
each confirmed with its own code."""


def confirm_contacts(account, person, now, legal_name="Grace Uwase", legal_ref="pii_legal"):
    start = account.set_legal_name(person, legal_name, legal_ref)["start"]
    if not account.display_name(person): account.set_display_name(person, start, now=now)
    for kind in ("email", "phone"):
        account.confirm_contact(person, account.send_contact_code(person, now, kind=kind), now, kind=kind)
