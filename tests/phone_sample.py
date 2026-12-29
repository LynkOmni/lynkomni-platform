"""Type a phone number the way a person would: the country's own sample number, shown as the field's placeholder
(ts/src/fields.ts phoneFieldHtml). The sample country follows the browser's region, so a fixed number only fits some
machines (found 2026-11-26: "0788123456" never completed a +237 number)."""


def fill_phone(pg, selector, fallback="0788123456"):
    sample = pg.get_attribute(selector, "placeholder") or ""
    digits = "".join(c for c in sample if c.isdigit()) or fallback
    pg.fill(selector, digits)
    return digits


def sign_in_business(pg, who="grace@example.com", check=None):
    """Sign in to the Business app like a person: choose how (email, username or phone, in that order; owner 2026-11-26),
    type it in that field, then a way (here the passkey)."""
    via = "email" if "@" in who else "phone" if who.replace(" ", "").lstrip("+").isdigit() else "username"
    pg.click(f'[data-act="wy:si:via:{via}"]')
    if check:
        check(f"sign in with {via}")
    if via == "email":
        pg.locator("#wyWhoEmail").click(); pg.keyboard.type(who)
    elif via == "phone":
        fill_phone(pg, "#wyWhoPhone")
    else:
        pg.locator("#wyWho").click(); pg.keyboard.type(who)
    pg.click('[data-act="wy:si:who"]')
    if check:
        check("ways to sign in")
    pg.click('[data-act="wy:si:way:passkey"]')


def choose_and_type_who(pg, who="grace.k"):
    """On a sign-in screen: Continue with username, then type it (the ways to sign in come next)."""
    pg.click('[data-act="wy:si:via:username"]')
    pg.locator("#wyWho").click(); pg.keyboard.type(who)


def pass_age(pg, year="1990", month="5", day="14", root=""):
    """The neutral age gate (owner 2026-11-26): types a sample adult birth date into the three boxes, presses Next and confirms.
    The age needed is never on the screen and the date is forgotten as soon as Next is pressed."""
    for k, v in (("y", year), ("m", month), ("d", day)):
        box = pg.locator(f'{root} [data-in="wy:birth_{k}"]'.strip())
        box.click(); box.press_sequentially(v)
    pg.click(f'{root} [data-act="wy:su:next:age"]'.strip())
    pg.click(f'{root} [data-act="wy:su:age:yes"]'.strip())   # Is this right? once; then the answer is locked


def seller_desk(pg, check):
    """Every view of the seller's desk (LynkMarket orders in the Business app's Storefront, ts/src/marketdesk.ts)."""
    tap = lambda act: pg.click(f'[data-act="ms:{act}"]')
    choose = lambda act: pg.click(f'[data-act="toggle:ms:{act}"]')
    down = lambda: (pg.wait_for_timeout(300), pg.evaluate("""() => document.querySelector('#display .lkb [data-kbx="done"]')?.click()"""), pg.wait_for_selector("#display .lkb-k", state="hidden"))      # what is missing got the cursor, so the keyboard came up: the person puts it away
    pg.evaluate("__go('storefront_orders')"); pg.wait_for_selector(".ms")
    tap("open:o1"); check("seller desk, an order"); tap("ask"); tap("do:refused"); check("seller desk, a reason is needed")
    choose("why:closed"); tap("do:refused"); check("seller desk, refused"); tap("tab:orders")
    tap("open:o4"); tap("do:hand_over"); check("seller desk, the code is short")
    tap("tab:orders"); tap("open:o5"); check("seller desk, money to give back"); tap("refund:o5"); check("seller desk, waiting for the partner")
    tap("tab:problems"); tap("take:p1"); tap("answer:p1"); choose("out:part"); tap("answer:p1"); check("seller desk, answering a problem")
    tap("tab:returns"); check("seller desk, items coming back"); tap("retask:r1"); check("seller desk, why not take it back")
    tap("tab:reviews"); tap("take:v2"); tap("say:v2"); down(); check("seller desk, answering a review"); tap("tab:figures"); check("seller desk, figures")
    tap("tab:brands"); check("seller desk, brands"); tap("b:take:bq1"); tap("b:answer:bq1"); down(); check("seller desk, a question about a brand"); tap("b:never")
    tap("b:open:new"); tap("b:add:1"); down(); check("seller desk, a new brand"); tap("b:never"); tap("b:open:report"); tap("b:report:1"); down(); check("seller desk, reporting an item")


def cart_desk(pg, check):
    """Every view of LynkCart for the seller (payment links, codes, subscriptions, figures, web address; ts/src/cartdesk.ts)."""
    tap = lambda act: pg.click(f'[data-act="cd:{act}"]')
    pg.select_option("#cTier", "max"); pg.evaluate("__go('storefront_pay_links')"); pg.wait_for_selector('[data-item="cart_desk"]'); check("cart desk, links")
    tap("new"); tap("make"); check("cart desk, a link needs its words"); pg.fill("#cd_about", "Cake"); pg.fill("#cd_amount", "25"); tap("make"); check("cart desk, the link is ready")
    tap("tab:codes"); check("cart desk, codes"); tap("new"); tap("code"); check("cart desk, a code needs its letters")
    tap("tab:plans"); check("cart desk, subscriptions"); tap("new"); pg.fill("#cd_about", "Box"); pg.fill("#cd_amount", "10"); pg.fill("#cd_most", "5"); tap("plan"); check("cart desk, the highest price is too low")
    tap("tab:figures"); tap("test"); check("cart desk, figures and the test")
    tap("tab:address"); pg.fill("#cd_host", "pay.mamas.example"); tap("domain"); tap("check"); check("cart desk, the record is not there yet"); tap("check"); check("cart desk, the address is on")
    pg.select_option("#cTier", "free"); tap("tab:codes"); check("cart desk, a higher plan")


def public_page(pg, check):
    """Every view of the Storefront's public page (ts/src/marketpublic.ts): its address, who may read it, items that could say more, deleting."""
    tap = lambda act: pg.click(f'[data-act="{act}"]'); go = lambda: (pg.evaluate("__go('storefront_public_page')"), pg.wait_for_selector('[data-item="public_page"]'))
    pg.select_option("#cTier", "max"); go()
    if pg.locator('[data-act="hub:online_shop"]').count():
        check("public page, no handle yet"); tap("hub:online_shop"); pg.fill("#userIn", "mamas.kitchen"); tap("takeusername"); go()
    check("public page, all off"); [tap(f"toggle:pb:{x}") for x in ("search", "feed", "ai")]; check("public page, all on")
    pg.fill("#pb_lname", "Shop talk"); pg.fill("#pb_laddress", "http://a.example"); pg.wait_for_selector("#display .lkb-k"); tap("pb:link"); pg.click('[data-item="public_address"] p.sub'); pg.wait_for_selector("#display .lkb-k", state="hidden"); check("public page, a link that cannot be used")
    host = lambda x: (pg.fill("#pb_host", x), pg.wait_for_selector("#display .lkb-k"), tap("pb:domain"))   # the keyboard has opened before the tap, so nothing moves under it
    host("lynkomni.com"); pg.click('[data-item="public_address"] p.sub'); pg.wait_for_selector("#display .lkb-k", state="hidden"); check("public page, not a web address"); host("www.mamas.example"); tap("pb:check"); check("public page, the record is not there yet"); tap("pb:check"); check("public page, own address")
    tap("pb:delete"); check("public page, delete asks again"); pg.select_option("#cTier", "free"); check("public page, a higher plan")
