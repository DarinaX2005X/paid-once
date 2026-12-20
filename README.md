# Paid Once

**Give your customers a Restore purchases button for Zcash.** A buyer on a fresh laptop approves the purchase in the wallet that saved it at checkout. The merchant checks the existing right and opens only that browser.

Developer Tools & Infrastructure · Unstoppable Open-Source Challenge

**Verified on Android and Zcash testnet.** Two merchants independently recognized shielded test payments. Fresh browser profiles recovered both purchases through the original phone. A declined request stayed locked. [Device and receipt evidence](docs/device-trial.md) · [Independent integration and clean builds](https://github.com/DarinaX2005X/paid-once/blob/main/verification/README.md)

## Run the local demo

With Node.js 22.15+ and npm, run from this folder

```sh
npm ci
npm test
npm start
```

Open [Paid Once for developers](http://127.0.0.3:4210/). The default flow works without a phone or funds. Read [storage setup](docs/storage.md) before moving or upgrading a database. Node 22 may warn that SQLite is experimental.

1. In [Examples](http://127.0.0.3:4210/#examples), run the permanent license and 30-day access examples side by side. Both use the actual issuer package, a temporary SQLite ledger and signed test requests. The payment and elapsed time are simulated.
2. Choose **Decline** and run either example again. The inline lab automates correct final code entry for approvals. The protected route returns HTTP 403. With approval it returns 200. The 30-day grant has eight days left after 22 days.
3. Open [Try SDK](http://127.0.0.3:4210/#trial) to change the offer and return date. Save **offer.json** next to package.json. Run `npm run merchant -- offer.json` in another terminal. This starts a new local checkout with its own test wallet. No edits to the SDK or existing merchants are needed.

## Recover the right license

Buy the same product twice in that checkout. Each completed order gets a different license. Restart the merchant and open a clean browser. Choose either saved order in the original wallet. The checkout returns that order’s license. The server uses `issuer.resolvePurchase` to select the exact order. A matching product name alone is insufficient. [Walkthrough and automated proof](lab/merchant.md)

The [browser SDK](packages/browser/LICENSE) and [issuer SDK](packages/issuer/LICENSE) are available under MIT. The native fork, dependencies and other materials have separate terms.

**Independent integration check.** A separate AI agent built a map publisher using the downloadable SDK. Two orders of one product restored different individually licensed files, each byte-identical to its original. One was revoked while the other stayed accessible. [Repeat the test](tests/shoal/README.md).

| What to inspect | Where |
|---|---|
| Use the integration on another product | [SDK guide](http://127.0.0.3:4210/#quickstart) · [Browser controls](packages/browser/README.md) · [Issuer library](packages/issuer/README.md) |
| Compare two access policies | [Permanent](lab/fieldwork.mjs) · [Fixed term](lab/folio.mjs) · [Signed HTTP flow](lab/run.mjs) |
| Verify separate origins and real merchant sessions | [Integration setup](docs/setup.md) · [Server](tools/server.mjs) · [HTTP tests](tests/http.test.mjs) |
| See the proposed phone experience without installing | [Wallet simulation](http://127.0.0.3:4210/#wallet) |
| Review the native wallet contribution | [Unstoppable Android fork](android/README-paid-once.md) · [Purchase screens and protocol](android/walletkit/src/main/java/io/horizontalsystems/walletkit/modules/paidonce/) |
| Review shielded payment observation | [Testnet observer](observer/README.md) · [Matching rules](packages/issuer/payments.mjs) |

## 1. Team

Darina leads the product, integration and testing. AI assistants contributed to research, design, implementation, media generation, testing and documentation. The native client extends [Horizontal Systems’ Unstoppable Wallet](https://github.com/horizontalsystems/unstoppable-wallet-android/tree/90e096fce21d539ee3d87d2e041afb3b9957df81). Its history is preserved as a parent of [the source-history merge](https://github.com/DarinaX2005X/paid-once/commit/af6ce5d38). See [origin and reuse](THIRD-PARTY.md).

## 2. Project description

Merchants choose their own products, terms and delivery. An enrolled Fieldwork order can download its WAV archive again. Folio stores the end of a 30-day reading pass once. Returning after 22 days leaves eight days. A fresh approval cannot extend it. A merchant already using a suitable passkey or emailed receipt may prefer that alternative.

## 3. Zcash integration

The wallet enrolls a separate application key **before** payment. A merchant uses a unique shielded receiver for the order and independently observes the note. It checks the receiver, network, amount, output identity and confirmation depth. The payment activates an entitlement. The original wallet approves the request. The buyer enters a second, wallet-only code in the initiating browser before it gets a session. Restore never sends ZEC.

The [wire contract](docs/contract.md) explains challenge validation. Each issuer runs its own ledger. No site needs the customer's seed, viewing key or list of other purchases. A merchant can link its own repeat visits and observe network metadata. See [security and limits](docs/security.md).

## 4. Installation

For the web path use the commands above. For Android, the full repository includes a separate debug app, JDK 21 build instructions and pinned upstream sources. The independent scanner requires Rust on Linux or WSL. Use only authorized disposable testnet profiles. No mainnet mode.

## 5. Running

[Setup and troubleshooting](docs/setup.md) lists exact hosts and storage. The browser SDK communicates with the durable issuer over HTTP on loopback. The separate browser test wallet signs using WebCrypto. Its payment is synthetic. The site’s illustrated wallet and offer editor have separate fixtures. Native and testnet instructions are separate. Starting the project packages the web download. Use `npm run pack:examples` to rebuild it.

## 6. Testing

Run `npm test` for SDK and server coverage. With Playwright installed and the sandbox running, `python packages/test-wallet/smoke.py` exercises a second browser profile. Check the [test record](docs/testing.md) for evidence, expected denials and outstanding limits.

## 7. Project limitations

Only enrolled orders at participating sites are eligible. The Android test build trusts two fixed merchant origins and offers. Custom checkouts use their own local browser test wallet. Losing the original application key can prevent recovery even after restoring wallet funds. A merchant can refuse service. Copied files cannot be recalled. A forwarded QR and approval alone cannot open the browser. An attacker who also convinces the buyer to relay the finish code may still succeed. This is an experimental build using development origins and disposable test assets. It has not been audited for use with money.

## 8. Demo

[Interactive developer demo](http://127.0.0.3:4210/) after starting the local server. No public deployment or submission video is attached to this development revision.
