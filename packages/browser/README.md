# First-party browser integration

This private ES module targets modern browsers. Serve `index.js` and `styles.css` on your own origin. Mount one client per SKU beside the protected offer. The issuer on that origin must implement the [pilot contract](../../docs/contract.md). An older purchase without wallet enrollment has no automatic recovery path.

```html
<link rel="stylesheet" href="/sdk/styles.css">
<div id="purchase"></div>
<script type="module" src="/purchase.js"></script>
```

```js
// purchase.js
import { mountPaidOnce } from '/sdk/index.js'

const purchase = mountPaidOnce(document.querySelector('#purchase'), {
  sku: 'desktop-license',
  title: 'Vector Pro',
  mode: 'sandbox',
  watchSession: true,
  onGranted(session) { showLinkToProtectedResource(session.sku) },
  onChange(state) { if (state.phase !== 'granted') hideProtectedResource() }
})
await purchase.resume()
```

Supply the host functions above. Use the issuer's session check on every protected response. A visible button, browser state or callback proves nothing to the server. The optional QR renderer loads the local ES module at `/vendor/qr.js` with a default `toCanvas` provider. See [the local build](../../tools/static.mjs). To supply another trusted local renderer pass `qr`. Keep the code on your own site.

## Headless usage

`createPaidOnce({sku, mode, onChange, onGranted, watchSession, signal})` shares the entire controller with the mounted component. It needs browser fetch, same-origin cookies, location and timers. Only optional `watchSession` listens to window and document events. See the [types](index.d.ts).

- Call `resume()` on page load. It resumes a pending exchange in the same tab when possible, otherwise checks the current session. Keep protected UI closed on idle, loading or error.
- `checkout()` creates a checkout and `restore()` starts a fresh request. Display the exact domain, title, match code and locally rendered locator from the challenge. Never request a seed, key or transaction ID. Both methods return the first snapshot. Later approvals arrive through `onChange`.
- `simulate()` is available only for a pending sandbox order. On testnet the merchant waits for its observer. Both paths need another approval for the first browser after confirmation.
- On a network error use `resume()` to reconcile the interrupted exchange. An expired or declined request needs fresh consent. `cancel()` stops waiting. It cannot reverse an enrolled order or recover money.
- `onGranted` runs on a new or resumed grant. Identical session refreshes do not fire it again. `watchSession` checks on focus, visibility and at most 30 seconds apart while visible. Call `resume()` on a protected resource refusal. `signOut()` asks the merchant to end the session. `destroy()` or the provided AbortSignal stops client work and removes mounted UI without signing out.
- Session cookies remain HTTP-only. For reloads, the tab temporarily keeps the public request locator and display fields in session storage. A server-side flow cookie is still required. Entries clear when the exchange completes, is denied or is cancelled. If a page closes unexpectedly the next resume checks expiry. Storage denial disables reload recovery only. Do not send state, locators or codes to telemetry.

The component accepts `title`, `description`, `checkoutLabel` and `restoreLabel`. Override `--po-bg`, `--po-ink`, `--po-accent` and `--po-button-ink` on the host. Keep the sandbox or testnet designation visible when replacing the default description.
