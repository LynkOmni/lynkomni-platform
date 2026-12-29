import test from "node:test";
import assert from "node:assert/strict";
import { ownHeadHtml, ownLookVars } from "../src/ownhead.js";
import { contrastX100, parseColour } from "../src/branding.js";
test("a business's colour is used only where it may be, and stays readable whatever it chose", () => {
    const b = { name: "Corner <Shop>", colour: "#FFEE00" };
    for (const place of ["payment", "pin", "sign_in", "security", "app_chrome", ""])
        assert.equal(ownLookVars(place, b, "light"), "");
    for (const place of ["tracking_page", "queue_page", "survey_page", "storefront", "product_page"])
        for (const mode of ["light", "dark"]) {
            const v = ownLookVars(place, b, mode), at = (k) => parseColour(new RegExp(`--${k}:(#[0-9A-F]{6})`).exec(v)[1]);
            assert.ok(contrastX100(at("brand-fill"), at("brand-on-fill")) >= 450, place);
            assert.match(v, /--brand-primary:var\(--brand-fill\)/);
        }
    assert.equal(ownLookVars("storefront", { name: "x" }, "light"), "");
    assert.match(ownHeadHtml(b), /Corner &lt;Shop&gt;/);
});
