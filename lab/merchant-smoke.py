"""Exercise two distinct licenses for one offer with a disposable local merchant."""
from contextlib import contextmanager
import json
from pathlib import Path
import subprocess
import tempfile
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
PROFILE = {
    "origin": "https://studio.example",
    "offer": {"title": "Vector Pro", "sku": "desktop-license", "amountZat": "125000", "durationDays": 30},
}


@contextmanager
def server(directory, ports):
    script = """
      import {startMerchant} from './lab/merchant.mjs'
      const operator = {dataDir:process.argv[1],port:Number(process.argv[2]),walletPort:Number(process.argv[3])}
      const app = await startMerchant(JSON.parse(process.argv[4]), operator)
      console.log(JSON.stringify([app.origin,app.walletOrigin]))
      process.stdin.once('data', async () => { await app.close();process.exit(0) })
    """
    with subprocess.Popen(
        ["node", "--input-type=module", "-e", script, directory, *ports, json.dumps(PROFILE)],
        cwd=ROOT, stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True
    ) as process:
        try:
            yield json.loads(process.stdout.readline())
        finally:
            if process.poll() is None:
                process.communicate("stop\n", timeout=15)
            assert process.returncode == 0


def click(page, name):
    page.get_by_role("button", name=name, exact=True).click()


def authorize(store, phone, wallet_origin, order=None, enroll=False, lose_reply=False):
    widget = store.locator(".po-widget")
    link = widget.locator("a").get_attribute("href")
    assert link.startswith(wallet_origin + "/#paidonce%3Av1%3A")
    expect(widget.locator("canvas")).to_be_visible()
    assert store.evaluate("document.body.scrollWidth <= innerWidth")
    phone.goto(link)
    expect(phone.locator(".ticket b")).to_have_text(widget.locator(".po-code").inner_text())
    if enroll:
        click(phone, "Save purchase")
        expect(phone.locator("h1")).to_have_text("Purchase saved")
        return phone.locator(".detail").inner_text().split()[-1]
    if phone.locator("select").count():
        select = phone.locator("select")
        label = next(name for name in select.locator("option").all_inner_texts() if name.endswith(order))
        select.select_option(label=label)
    click(phone, "Approve access")
    expect(phone.locator("h1")).to_have_text("Finish in your browser")
    expect(widget).to_have_attribute("data-phase", "finishRequired")
    assert store.context.request.get(store.url + "license").status == 403
    assert store.evaluate("document.body.scrollWidth <= innerWidth")
    code = phone.locator(".finish-code").inner_text()
    widget.get_by_label("8-digit finish code", exact=True).fill(code)
    if lose_reply:
        # The issuer commits the grant, then the browser loses the response.
        # Reconnection must exchange the original request without resending digits.
        def disconnect(route):
            assert route.fetch().ok
            route.abort()
        store.route("**/paid-once/v1/finish", disconnect)
    click(store, "Confirm access")
    click(phone, "Hide code")
    expect(phone.locator(".finish-code")).to_have_count(0)
    if lose_reply:
        click(store, "Reconnect")
    expect(store.locator("#license")).to_be_visible()
    assert store.evaluate("document.body.scrollWidth <= innerWidth")
    return store.locator("#license").inner_text()


def exercise(browser, directory):
    saved = browser.new_context(viewport={"width": 390, "height": 844})
    phone = saved.new_page()
    shop = saved.new_page()
    licenses = {}
    with server(directory, ("0", "0")) as (origin, wallet):
        assert saved.request.get(wallet + "/trusted-origins.json").json() == {"origins": [origin]}
        assert saved.request.get(origin + "/license").status == 403
        assert saved.request.get(origin + "/license?orderId=anything").status == 404
        assert saved.request.get(origin + "/licenses.sqlite").status == 404
        shop.goto(origin)
        for _ in range(2):
            shop.get_by_role("button", name="Buy").click()
            order = authorize(shop, phone, wallet, enroll=True)
            click(shop, "Simulate payment")
            licenses[order] = authorize(shop, phone, wallet, order)
            click(shop, "End session")
            expect(shop.locator(".po-widget")).to_have_attribute("data-phase", "idle")
            assert saved.request.get(origin + "/license").status == 403
        assert len(set(licenses.values())) == 2
        shop.close()

    # Reuse the issuer and license databases across a process restart. The
    # replacement site profile has neither merchant cookies nor private keys.
    ports = tuple(url.rsplit(":", 1)[-1] for url in (origin, wallet))
    with server(directory, ports) as restarted:
        assert restarted == [origin, wallet]
        for index, (order, issued) in enumerate(licenses.items()):
            clean = browser.new_context(viewport={"width": 390, "height": 844})
            assert clean.request.get(origin + "/license").status == 403
            visitor = clean.new_page()
            visitor.goto(origin)
            click(visitor, "Restore purchase")
            assert authorize(visitor, phone, wallet, order, lose_reply=index == 0) == issued
            assert clean.request.get(origin + "/license").json() == {"ok": True, "license": issued}
            clean.close()
    saved.close()


if __name__ == "__main__":
    expect.set_options(timeout=12000)
    with tempfile.TemporaryDirectory() as directory, sync_playwright() as playwright:
        browser = playwright.chromium.launch(args=["--no-proxy-server"])
        exercise(browser, directory)
        browser.close()
    print("Distinct orders for one SKU restored their own licenses after restart.")
