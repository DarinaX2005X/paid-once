# Run your own checkout

Give one product a local checkout and a protected license. Buy it twice and choose which license to reopen. The browser uses the same SDK as Fieldwork and Folio. The merchant runs its own issuer. The sandbox simulates payment confirmation. Wallet enrollment, signatures, browser sessions and license delivery run locally.

## Start from an offer

Use the downloaded `offer.json` or save this example as `offer.json` beside the root `package.json`.

```json
{
  "origin": "https://studio.example",
  "offer": {
    "sku": "desktop-license",
    "title": "Vector Pro",
    "amountZat": "125000",
    "durationDays": 30
  }
}
```

Use a positive integer string for zatoshis. Set `durationDays` to a positive integer or `null` for permanent access. [Validation](profile.mjs) rejects extra fields. The domain is a profile label only. The runner never contacts it, binds to it or adds it to wallet trust.

From the project root with Node 22.15 or later and dependencies installed via `npm ci`, run either command.

```sh
node lab/merchant.mjs offer.json
npm run merchant -- offer.json
```

Visit the [local checkout](http://127.0.0.4:4244/). It opens a [separate local wallet](http://127.0.0.5:4245/) for this sandbox. No other server is needed.

## Compare two orders for one SKU

1. Choose **Buy**, then **Open test wallet**. Check the site, product, term, price and code against the checkout. Choose **Save purchase** and note the short order suffix.
2. Return to the merchant tab. Choose **Simulate payment**, open the new wallet request, compare the six digits and select **Approve access**.
3. The license remains locked. Check the merchant address in the wallet. Type the **new eight-digit finish code** only on your own matching merchant screen. Never share it. Select **Confirm access**. Keep the resulting license for comparison.
4. Choose **End session**. Repeat the purchase, selecting the second order suffix in the wallet. Confirm that the license differs.
5. In a new browser profile, open the same checkout and select **Restore purchase**. Use **Copy request** and paste it into the test wallet in the original profile. Choose either saved order, compare the six digits and approve. Complete the eight-digit confirmation on your own merchant screen. The original license for that order returns. No new term starts.

Three incorrect codes close the request. If the code was hidden or timed out, cancel and restore again. If the reply was lost, reconnect in the same browser before starting another request.

Keep the wallet profile and its IndexedDB storage. A new profile has no saved private keys. The sandbox cannot recover a purchase after losing its original wallet. Ending access does not erase a license someone already copied.

## Inspect the boundaries

- [Checkout code](merchant-public/checkout.js) mounts `mountPaidOnce`, resumes the current session and fetches `/license` after a grant. It hides the old response when access closes.
- [Merchant code](merchant.mjs) calls `issuer.resolvePurchase(req, sku)` on every license read. An unauthorized request receives HTTP 403. The resolved order ID stays on the server. A separate SQLite table assigns one random license to each order on first delivery. The license is sample content and carries no authority to recover an order.
- The wallet reads its issuer allowlist from its own `/trusted-origins.json`. Only the local merchant origin is allowed. A checkout cannot choose a wallet callback. Both services bind exclusively to their assigned loopback addresses.
- The server defaults to `~/.paid-once/merchant-lab`. Use the same offer, ports, storage directory and wallet profile after a restart. Different profiles and port pairs select separate server records. If you change the offer often, use a separate wallet port for each to avoid mixing local histories.

Choose ports and storage only when launching the server. For example, `node lab/merchant.mjs offer.json --port 4544 --wallet-port 4545 --data-dir ./sandbox-data`. Keep databases outside your public files and version control. Stop with Ctrl+C.

For automated checks, import `startMerchant(profile, { dataDir, port, walletPort, now })`. The options are optional. Port zero selects a free local port and `now` is an optional function returning Unix milliseconds. Await the result for `{ origin, walletOrigin, issuer, close }`. Call `await close()` in a finally block. Only the calling process receives the issuer handle. There is no HTTP override for a failed purchase.

## Reproduce the browser proof

With Python, Playwright and its Chromium browser installed, run `python lab/merchant-smoke.py` from the root. It starts a disposable Node merchant with temporary storage and isolated Chromium profiles. It checks denial before the finish code, two purchases with distinct licenses, server restart and restoration of both originals using two clean profiles. One browser deliberately loses the successful finish reply and recovers through the original exchange. The script passes the on-screen locator to the wallet directly. The check does not exercise a camera, native Android or payment network.
