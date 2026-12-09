"""One source of truth for service names, short names and URLs. Corrections applied: LynkDoc (not LynkDocs) at lynkomni.com/developers/docs (doc.lynkomni.com retired 9 December 2026, ADDRESS SYSTEM);
the documents and e-signature service is LynkFiles (owner 2026-11-19) at app.lynkomni.com/files with no subdomain of its own;
support lives at lynkomni.com/support; LynkOmni AI and LynkOmni Assistant are one entity with the short name LynkAssist at lynkomni.com/assistant (was /ai)."""
SERVICES = {
 "chat": ("LynkOmni Chat", "LynkChat", "lynkomni.com/chat"), "support": ("LynkOmni Support", "LynkSupport", "lynkomni.com/support"),
 "faq": ("LynkOmni FAQ", "LynkFAQ", "lynkomni.com/faq"), "ai": ("LynkOmni AI", "LynkAssist", "lynkomni.com/assistant"),
 "status": ("LynkOmni Status", "LynkStatus", "status.lynkomni.com"), "feedback": ("LynkOmni Feedback", "LynkFeedback", "lynkomni.com/feedback"),
 "safety": ("LynkOmni Safety", "LynkSafety", "lynkomni.com/safety"),
 "booking": ("LynkOmni Booking", "LynkBooking", "lynkomni.com/booking"), "essential": ("LynkOmni Essential", "LynkEssential", "lynkomni.com/essential"),
 "exchange": ("LynkOmni Exchange", "LynkExchange", "lynkomni.com/exchange"), "vcard": ("LynkOmni Virtual Card", "LynkVCard", "lynkomni.com/cards"),
 "vcrbox": ("LynkOmni Virtual Card Risk Box", "LynkVCRBox", None), "sdk": ("LynkOmni SDK", "LynkSDK", "lynkomni.com/developers/sdks"),
 "hub": ("LynkHub", "LynkHub", "app.lynkomni.com/developers"), "doc": ("LynkDoc", "LynkDoc", "lynkomni.com/developers/docs"), "api": ("LynkAPI", "LynkAPI", "api.lynkomni.com"),
 "files": ("LynkOmni Files", "LynkFiles", "app.lynkomni.com/files"),
 "flow": ("LynkFlow", "LynkFlow", None)}                       # LynkFlow is internal: no public domain
ALIASES = {"LynkOmni Assistant": "LynkAssist", "LynkOmni AI": "LynkAssist"}   # the merchant add-on and the platform-wide AI are the same entity
BANNED = ("bookings.lynkomni.com", "essentials.lynkomni.com", "LynkBookings", "LynkEssentials", "lynkbookings", "lynkessentials", "LynkAI", "LynkDocs", "support.lynkomni.com", "docs.lynkomni.com", "flow.lynkomni.com", "LynkHub Plus", "LynkOmni AI Assistant", "portal.lynkomni.com")
