"""A delivery partner that is checked in full, for tests that are about something else (services/deliverers.py, blueprint 104.8)."""
from services.deliverers import verify_in_sandbox


def ready(platform, partner_id, now=None):
    """Signs the partner up as a rider on their own, in a sample country whose law allows it, and passes every check."""
    platform.deliverers.countries = {"RW": {"individuals": True}}
    return verify_in_sandbox(platform.deliverers, partner_id, kind="rider", now=now)
