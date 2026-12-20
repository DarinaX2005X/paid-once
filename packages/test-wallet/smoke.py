"""Optional Chromium test against the running local sandbox only.

Run the repository server separately. This creates two persistent synthetic orders
and disposable browser profiles. It never reads the user's browser or a real wallet.
"""

from playwright.sync_api import expect, sync_playwright

WALLET = "http://127.0.0.2:4213"
STORES = ("http://127.0.0.1:4211", "http://localhost:4232")


def button(page, label):
    return page.get_by_role("button", name=label, exact=True)


def open_wallet(existing, shop):
    widget = shop.locator(".po-widget")
    link = widget.locator("a").get_attribute("href")
    assert link.startswith(WALLET + "/#paidonce%3Av1%3A")
    # Simulate a scan. The second site is in a separate browser profile.
    existing.goto(link)
    expect(existing.locator("#page b")).to_have_text(widget.locator(".po-code").inner_text())
    expect(existing.locator(".ticket span")).to_have_text(shop.url.split("/")[2])
    assert existing.url == WALLET + "/"


def finish(wallet, shop, origin, reload=False):
    expect(wallet.locator("h1")).to_have_text("Finish in your browser")
    expect(wallet.locator(".finish-warning")).to_contain_text(origin)
    widget = shop.locator(".po-widget")
    expect(widget).to_have_attribute("data-phase", "finishRequired")
    assert shop.context.request.get(origin + "/content").status == 403
    code = wallet.locator(".finish-code").inner_text().replace(" ", "")
    assert len(code) == 8 and code.isdigit()
    assert code not in shop.url and code not in wallet.url
    assert shop.evaluate("(code) => !JSON.stringify(sessionStorage).includes(code)", code)
    if reload:
        shop.reload()
        expect(widget).to_have_attribute("data-phase", "finishRequired")
    field = widget.get_by_label("8-digit finish code", exact=True)
    wrong = ("1" if code[0] == "0" else "0") + code[1:]
    field.fill(wrong)
    button(shop, "Confirm access").click()
    expect(widget.get_by_role("alert")).to_contain_text("Incorrect code")
    assert shop.context.request.get(origin + "/content").status == 403
    field.fill(code[:4] + " " + code[4:])
    field.press("Enter")
    expect(widget).to_have_attribute("data-phase", "granted")
    button(wallet, "Hide code").click()
    expect(wallet.locator(".finish-code")).to_have_count(0)


def exercise(browser, saved, origin):
    shop = saved.new_page()
    shop.set_viewport_size({"width": 390, "height": 844})
    config = saved.request.get(origin + "/config.json", max_redirects=0)
    assert config.ok and config.json()["mode"] == "sandbox", "Sandbox required"
    shop.goto(origin)
    widget = shop.locator(".po-widget")
    expect(widget).to_have_attribute("data-phase", "idle")
    widget.get_by_role("button", name="Buy").click()
    canvas = widget.locator("canvas")
    expect(canvas).to_be_visible()
    assert canvas.evaluate("""el => {
      const qr = el.getBoundingClientRect()
      const widget = el.closest('.po-widget').getBoundingClientRect()
      return qr.width >= 140 && qr.left >= widget.left && qr.right <= widget.right
    }"""), "The QR must fit within the mobile ticket"

    wallet = saved.new_page()
    open_wallet(wallet, shop)
    button(wallet, "Save purchase").click()
    expect(wallet.locator("h1")).to_have_text("Purchase saved")
    assert wallet.evaluate("""async () => {
      const { orders } = await import('/storage.js')
      const rows = await orders()
      return rows.length > 0 && rows.every(row =>
        row.key.type === 'private' && !row.key.extractable && row.key.algorithm.namedCurve === 'P-256')
    }""")

    # Reload the original browser while the invoice is pending.
    shop.reload()
    button(shop, "Simulate payment").click()
    open_wallet(wallet, shop)
    button(wallet, "Approve access").click()
    finish(wallet, shop, origin, reload=True)
    assert saved.request.get(origin + "/content").status == 200
    button(shop, "End session").click()
    expect(widget).to_have_attribute("data-phase", "idle")
    assert saved.request.get(origin + "/content").status == 403

    # No cookies or wallet storage in this buyer's replacement browser.
    fresh = browser.new_context()
    later = fresh.new_page()
    later.goto(origin)
    assert fresh.request.get(origin + "/content").status == 403
    button(later, "Restore purchase").click()
    open_wallet(wallet, later)
    button(wallet, "Decline").click()
    expect(later.locator(".po-widget")).to_have_attribute("data-phase", "error")
    assert fresh.request.get(origin + "/content").status == 403
    button(later, "Restore purchase").click()
    open_wallet(wallet, later)
    button(wallet, "Approve access").click()
    finish(wallet, later, origin)
    assert fresh.request.get(origin + "/content").status == 200

    button(wallet, "Saved purchases").click()
    wallet.locator(".entry").filter(has_text=origin.split("/")[2]).first.click()
    button(wallet, "Check status with merchant").click()
    expect(wallet.locator("#page")).to_contain_text("Status updated.")
    wallet.get_by_role("button", name="End session").first.click()
    expect(wallet.locator("#page")).to_contain_text("Browser access closed.")
    assert fresh.request.get(origin + "/content").status == 403
    fresh.close()
    wallet.close()
    shop.close()
    print(origin, "enrollment, finish code, fresh-profile restore, denial and remote close passed")


if __name__ == "__main__":
    expect.set_options(timeout=15000)
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(args=["--no-proxy-server"])
        saved = browser.new_context()
        for store in STORES:
            exercise(browser, saved, store)
        saved.close()
        browser.close()
