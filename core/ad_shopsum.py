"""Three figures for the same shop on a platform (LynkAds, ADS piece 9; improvement 192, task ADS-48): what the shop there says it sold, what the ad says it
brought in, and what is really left in the books. Each differs by rule, not by mistake, so every step between them is shown to the cent and the steps add up.
The page's twin is ts/src/adshopsum.ts (contract/vectors/ad-shopsum.v1.json). Whole cents of one currency; nothing missing is made up."""
COSTS = ("creator", "fees", "goods", "delivery")


def three(shop, ads, spent, orders):
    """shop: the platform shop's own total of what customers paid. ads: the ad's own total: what customers paid, less sales tax, with the discounts the
    platform itself gave added, also for orders that came without the ad. orders: [{paid, tax, help: the platform's own discount, back: given back to
    the customer without its tax, coupon: the shop's own, creator, fees, goods, delivery, own: true when it came without the ad}]; a cost nobody
    knows yet is None. Returns {"shop", "ads", "books": what is left or None, "a": the steps from shop to ads, "b": those from ads to books, "unknown":
    how many orders miss a cost, "own": what came without the ad, "back": [what the ad says each 100 brought, the same with the creators', coupons
    and fees, what each 100 really left with the ad's cost given back], None where nothing was spent}. A step is [name, cents]; "rest" is what no order explains."""
    s = lambda k, some=orders: sum(o.get(k) or 0 for o in some); paid = s("paid"); by_orders = paid - s("tax") + s("help")  # noqa: E731
    a = [["rest", paid - shop], ["tax", -s("tax")], ["help", s("help")], ["rest_ads", ads - by_orders]]
    unknown = sum(any(o.get(k) is None for k in COSTS) for o in orders); left = by_orders - s("back") - sum(s(k) for k in COSTS) - spent
    b = [["rest_ads", by_orders - ads], ["back", -s("back")], *([k, -s(k)] for k in COSTS), ["spent", -spent]]
    each = lambda x, y: None if y <= 0 else (200 * x + y) // (2 * y)  # noqa: E731
    more = spent + s("creator") + s("coupon") + s("fees"); own = [o for o in orders if o.get("own")]
    return {"shop": shop, "ads": ads, "books": None if unknown else left, "a": [x for x in a if x[1]], "b": [x for x in b if x[1]], "unknown": unknown, "own": s("paid", own) - s("tax", own) + s("help", own),
            "back": [each(ads, spent), None if unknown or not spent else each(ads, more), None if unknown else each(left + spent, spent)]}
