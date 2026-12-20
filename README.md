# Paid Once

**Give your customers a Restore purchases button for Zcash.** A buyer on a fresh laptop approves the purchase in the wallet that saved it at checkout. The merchant checks the existing right and opens only that browser.

Developer Tools & Infrastructure · Unstoppable Open-Source Challenge

## Run the local demo

With Node.js 22.15+ and npm, run from this folder

```sh
npm ci
npm test
npm start
```

Open [Paid Once for developers](http://127.0.0.3:4210/) or go straight to [Fieldwork](http://127.0.0.1:4211/) and [Folio](http://localhost:4232/). The default flow works without a phone or funds. Node 22 may warn that SQLite is experimental.

1. Choose **Buy** at a merchant, open the test wallet and compare the domain and code. Save the order.
2. Back at the merchant, simulate the payment. Approve the new access request separately. Download the sound pack or read the story.
3. End access and choose **Restore purchase**. Decline once. Try again, approve and check that you get the original purchase without paying again.

| What to inspect | Where |
|---|---|
| Use the integration on another product | [SDK guide](http://127.0.0.3:4210/#quickstart) · [Browser controls](packages/browser/README.md) · [Issuer library](packages/issuer/README.md) |
| See a real merchant session and protected route | [Server](tools/server.mjs) · [HTTP tests](tests/http.test.mjs) |
| See the proposed phone experience without installing | [Wallet simulation](http://127.0.0.3:4210/#wallet) |
| Review the native wallet contribution | [Unstoppable Android fork](android/README-paid-once.md) · [Purchase screens and protocol](android/walletkit/src/main/java/io/horizontalsystems/walletkit/modules/paidonce/) |
| Review shielded payment observation | [Testnet observer](observer/README.md) · [Matching rules](packages/issuer/payments.mjs) |

## 1. Team

Darina leads the product, integration and testing. AI assistants contributed to research, design, implementation, media generation, testing and documentation. See [origin and reuse](THIRD-PARTY.md).

## 2. Project description

Merchants choose their own products, terms and delivery. An enrolled Fieldwork order can download its WAV archive again. Folio stores the end of a 30-day reading pass once. Returning after 22 days leaves eight days. A fresh approval cannot extend it. A merchant already using a suitable passkey or emailed receipt may prefer that alternative.

## 3. Zcash integration

The wallet enrolls a separate application key **before** payment. A merchant uses a unique shielded receiver for the order and independently observes the note. It checks the receiver, network, amount, output identity and confirmation depth. The payment activates an entitlement. A fresh, explicit approval opens a session. Restore never sends ZEC.

The [wire contract](docs/contract.md) explains challenge validation. Each issuer runs its own ledger. No site needs the customer's seed, viewing key or list of other purchases. A merchant can link its own repeat visits and observe network metadata. See [security and limits](docs/security.md).

## 4. Installation

For the web path use the commands above. For Android, the full repository includes a separate debug app, JDK 21 build instructions and pinned upstream sources. The independent scanner requires Rust on Linux or WSL. Use only authorized disposable testnet profiles. No mainnet mode.

## 5. Running

[Setup and troubleshooting](docs/setup.md) lists exact hosts and storage. The browser SDK communicates with the durable issuer over HTTP on loopback. The separate browser test wallet signs using WebCrypto. Its payment is synthetic. Developer-site illustrations and the Playground have their own in-memory fixtures. Native and testnet instructions are separate. Run `npm run pack:examples` to produce a downloadable web project.

## 6. Testing

Run `npm test` for SDK and server coverage. With Playwright installed and the sandbox running, `python packages/test-wallet/smoke.py` exercises a second browser profile. Check the [test record](docs/testing.md) for evidence, expected denials and outstanding limits.

## 7. Project limitations

Only enrolled orders at participating sites are eligible. Browser loss is different from phone loss. Losing the application key can prevent recovery even after restoring wallet funds. A merchant can refuse service. Copied files cannot be recalled. A relayed genuine request can fool a buyer into approving the wrong browser. This is a private experimental build using development origins and disposable test assets. It is not audited for use with money.

## 8. Demo

[Interactive developer demo](http://127.0.0.3:4210/) after starting the local server. No public deployment or submission video is attached to this development revision.
