# Paid Once issuer

A merchant installs this package at the same origin as its checkout and protected resources. A returning customer approves one new browser with the enrolled wallet and enters a one-time code on that browser. Each merchant keeps its own records and decides which rights remain active.

This private workspace package uses Node 22.15+ with ES modules and SQLite. Install the [package dependencies](package.json) from the workspace root. See the [type declarations](index.d.ts), [HTTP contract](../../docs/contract.md), [merchant servers](../../tools/server.mjs) and [package tests](test/issuer.test.mjs).

## Mount a merchant

The following sandbox adapter belongs in a server module inside a workspace that depends on `@paid-once/issuer`. Create a restricted data directory outside the public file tree first. The server must route requests through the issuer **before** another handler reads the body. Match the exact host and port served to the browser.

```js
import { randomBytes } from 'node:crypto'
import { createIssuer } from '@paid-once/issuer'

const sku = 'atlas-pro'
const issuer = createIssuer({
  origin: 'http://127.0.0.1:4211',
  network: 'sandbox',
  walletOrigin: 'http://127.0.0.2:4213',
  dbPath: './private/atlas.sqlite',
  offers: [{ sku, title: 'Atlas Pro', amountZat: '100000', durationDays: 30 }],
  reserveReceiver: () => 'sim_' + randomBytes(16).toString('hex')
})

export async function route(req, res) {
  if (await issuer.handle(req, res)) return
  if (req.method === 'GET' && req.url === '/pro') {
    res.setHeader('Cache-Control', 'private, no-store')
    const session = issuer.read(req, sku)
    if (!session) return res.writeHead(403).end()
    return res.end('Atlas Pro is open')
  }
  res.writeHead(404).end()
}

export const close = () => issuer.close()
```

The example replaces the Fieldwork slot. Keep the test wallet's URL allowlist and the browser client aligned with the actual merchant. Choose a stable SKU for each distinct right and never reuse it for another product. Use `durationDays: null` for a permanent entitlement. Positive whole-day terms start at first confirmed observation. During restore, show the original terms saved with the order. Existing rights keep their deadline even if the offer price changes.

Call `issuer.read(req, sku)` before **each** protected read, including range requests. Serve the file or API response from private storage only after this check. A grant contains the SKU, title, session end and entitlement end in Unix milliseconds. Keep the order ID and approval proof out of browser sessions. The merchant still handles delivery failures, accounting and support.

## Deliver a different result for each order

Two buyers can purchase the same license SKU and receive different license files. Use `issuer.resolvePurchase(req, sku)` inside the protected server handler to find the approved order. The result is `{ orderId, session }` or `null`. Only the merchant sees this lookup. Keep the order reference out of responses, URLs, cookies, filenames, analytics and logs.

```js
function deliverLicense(req, res, licensesByOrder) {
  res.setHeader('Cache-Control', 'private, no-store')
  const purchase = issuer.resolvePurchase(req, 'atlas-pro')
  if (!purchase) return res.writeHead(403).end()
  const bytes = licensesByOrder.get(purchase.orderId)
  if (!bytes) return res.writeHead(404).end()
  res.setHeader('Content-Type', 'application/octet-stream')
  res.end(bytes)
}
```

Build the private mapping from the issuer's order ID during fulfillment. Never let a client choose the order or fall back to the latest purchase for a SKU. Both server methods check the host, session, current grant and original deadline on every call. Revoking one order leaves other orders for that SKU intact. An expired browser session needs fresh approval. An expired entitlement stays expired.

## Bring an observer

Sandbox enrollment accepts only `sim_` followed by 32 lowercase hex characters. The sandbox-only `/simulate` route generates a matching fixture inside the server for an enrolled checkout bound to that browser. It never accepts an externally supplied payment report.

For an authorized testnet deployment set `network: 'testnet'` and use a **separate** database. The issuer rejects database reuse across origins or networks. The synchronous `reserveReceiver({ orderId, sku })` adapter must return a fresh, durably reserved shielded testnet Unified Address, or throw. Reserve from a local pool if generating an address requires a slow operation. Never contact a remote service while the SQLite write lock is held. The issuer checks the testnet prefix and uniqueness. The trusted wallet adapter must perform actual address decoding, network and receiver validation. A crash before mapping may retire an unused receiver. Never reassign it.

Call `issuer.observe(event)` from a trusted merchant process only. Connect it to the merchant's own synchronized wallet scanner. An observation requires an assigned order and receiver, the separately observed amount, network, pool, transaction ID, output index, block height, block hash, tip height and synchronization state. See [Observation](index.d.ts) for the exact object. Hashes are lowercase hex, amounts are positive decimal zatoshi strings. The merchant adapter must verify the output belongs to its wallet and deliver canonical events in order. The issuer cannot establish chain truth from a JavaScript object. Never expose this API, `setStatus` or a key replacement endpoint to customers.

| Observation | Decision |
|---|---|
| Correct Orchard or Ironwood output below three confirmations | Keep pending. Repeat the same observation as depth increases. |
| Correct output at three or more confirmations | Activate once, using the current issuer time. Repeated confirmed observations return `duplicate`. |
| First observation after the 30-minute invoice deadline, wrong amount or extra payment | Save an exception for reconciliation. Never extend the term, aggregate split payments or automatically send a refund. |
| `removed: true` for the selected mined output, or loss of sufficient depth | Suspend affected access and close its sessions. Reconfirmation preserves the original activation and end. Send a removal for the old block before its replacement. |
| Unsupported pool, network, assignment or unsynced observer | Reject the event. Preserve the source record in the merchant's own observer for investigation. |

Use `issuer.setStatus(orderId, 'refund')` or `issuer.setStatus(orderId, 'revoked')` for a trusted merchant decision. Both close outstanding access for that order. Neither action moves funds or recalls saved content. The issuer cannot discover a reversal while its observer is disconnected. Pause delivery separately if your risk policy requires continuous chain freshness.

## Consent and failures

**Compare first.** The six-digit comparison code is visible on both screens. Check the product and exact merchant origin on a request you initiated. Approval requires a purpose-specific ES256 compact signature against the exact stored challenge. Only enrollment accepts a proposed public key. Other signed operations use the previously bound key.

**Finish on your own browser.** The wallet receives a separate eight-digit `finishCode` in the successful `/approve` response. Never forward it, read it to support or enter it through a link someone else sent. A forwarded QR and wallet approval alone cannot open access. A live phishing page could still trick someone into relaying the final code too.

| Browser action | Expected result |
|---|---|
| Poll `/exchange` with the original flow cookie | `waiting` before approval, then `finishRequired`. No code, token or private order details are returned at this stage. |
| POST `/finish` with `{ requestId, finishCode }` | Pass all eight digits as a string, including leading zeros. The issuer checks the exact browser flow, original deadline, current right and code in one transaction. A successful result has `status: "granted"`, session metadata and an HttpOnly cookie. |
| Enter a wrong code | The first two attempts return `invalidCode`. A third returns `attemptsExceeded` and closes the request. Start a fresh restore. Attempts from another browser cannot consume the original browser's tries. |
| Lose the response after a successful finish | Retry `/exchange` with the original flow cookie before request expiry. The same session and deadline are returned. A second `/finish` is denied. |
| Lose the wallet's code before finishing, cancel or time out | Start a fresh restore. Neither the order nor the term changes. |

Requests last two minutes from creation. Approval and retries never extend that window. An enrolled invoice has a separate 30-minute payment window. A browser session lasts up to 15 minutes and ends earlier at the original entitlement deadline. The browser gets a generic denial for a private failure. Order-specific status requires a valid wallet signature. End the session on shared machines. A copied cookie or compromised browser can expose active access. Seed recovery cannot recreate the independent order key.

**Key management.** The issuer persists a request-bound HMAC verifier and remaining attempts. It never persists the raw code. Supply a dedicated random 32-byte `finishKey` Buffer from your merchant's secret store to preserve unfinished approvals across restarts. Keep it separate from the database key and wallet keys. Without it the issuer generates a new key each time it opens, so an unfinished approval needs a fresh request after restart. Already issued sessions and lost-response retries still work within their deadlines. The finish step is mandatory. A configuration that tries to disable it is rejected. See [key storage and migration](../../docs/storage.md) before moving any ledger.

## Operate and test

Your own fulfillment table also needs protection. The local pilot offers a server-only helper for this purpose. Keep both the database path and key derivation path stable through restarts.

```js
import { openVault, localKey } from '@paid-once/issuer/vault'

const licenses = openVault('./private/licenses.sqlite')
const finishKey = localKey('./private/atlas.sqlite', 'finish')
// Pass finishKey to createIssuer. Never return it in an HTTP response.
// Call licenses.close() during shutdown.
```

For a custom checkout the merchant must set walletOrigin, the browser must send the buyer to that wallet origin, and the sandbox wallet must list the issuer on its own origin. See [the wallet setup](../test-wallet/README.md). Using a new website name alone cannot establish trust.

Run `node --test test/issuer.test.mjs` from this package. Tests use ephemeral keys, SQLite files, a controlled clock and synthetic receipt data. No live chain or hardware is exercised.

Use a dedicated, access-controlled database per merchant. Disk ledgers are encrypted and contain amounts, order public keys and receipt identifiers. Restrict the database directory, keys and backups. The pilot removes expired sessions and stale requests on later API activity. It keeps order and receipt records for reconciliation. Define retention, encrypted storage, backup, deletion and dispute policies before deployment.

The handler enforces exact origin and Host checks, host-only HttpOnly SameSite=Strict cookies, Secure on HTTPS, bounded JSON and a sandbox-only wallet CORS allowlist. Use trusted HTTPS and dedicated hostnames outside the loopback trial. Other ports on the same hostname may receive that host's cookies. Disable proxy logging of headers, bodies and sensitive query parameters. Put request, connection and checkout rate limits at the edge. The synchronous database design is for a single merchant pilot. Load testing, security review, production deployment, mainnet and lost-device recovery are outside this package's evidence.
