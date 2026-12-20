<p align="center"><a href="https://www.youtube.com/watch?v=olzL3l1l0HE"><strong>Watch the full demo on YouTube · 1080p</strong></a></p>

<p align="center">
  <a href="https://paid-once-zec.vercel.app/"><img src="docs/screens/banner.png" width="100%" alt="Paid Once — permanent licenses and time-limited access"></a>
</p>

<h1 align="center">Restore Zcash purchases without an account</h1>

<p align="center">
  Add a <strong>Restore purchase</strong> button to your checkout.<br>
  Customers can approve a new browser in their original wallet without paying again.
</p>

<p align="center">
  <a href="https://paid-once-zec.vercel.app/"><strong>Open live demo</strong></a> ·
  <a href="https://paid-once-zec.vercel.app/#examples"><strong>Run both stores</strong></a> ·
  <a href="https://github.com/DarinaX2005X/paid-once/releases/download/v0.2.0-testnet/Paid-Once-Testnet.apk"><strong>Download Android APK</strong></a>
</p>

**New browser, same wallet.** Recover a download and the eight days left on a reading pass without giving either store an email. Shielded Zcash hides the buyer, destination and amount from a public observer. At the next visit, a separate key for each purchase lets the store recognize its own order without a shared customer ID. The merchant can still link visits to that order.

In the online [two-store comparison](https://paid-once-zec.vercel.app/#examples), select which purchase to decline, sign out of and revoke. Run the real issuer SDK through both purchases and a clean browser 22 days later. The other store stays open. The comparison uses disposable orders, simulated payments, independently generated test keys and automatic entry of the wallet's finish code. The Android pilot needs the original phone that saved the purchases and supports two local test merchants.

[![Paid Once developer site with an interactive license and restore button](docs/screens/home.png)](https://paid-once-zec.vercel.app/)

**Try it without installing anything.** Open [the wallet simulation](https://paid-once-zec.vercel.app/#wallet). Select **Restore purchase** on the laptop. Compare the site and digits on the phone, approve access, then enter the wallet's finish code on that laptop. Decline a second request to see why the new browser stays locked.

| For a reviewer | For a developer | For an Android tester |
|---|---|---|
| [Compare both merchants](https://paid-once-zec.vercel.app/#examples) | [Build your own offer](https://paid-once-zec.vercel.app/#trial) | [Testnet APK and checksum](https://github.com/DarinaX2005X/paid-once/releases/tag/v0.2.0-testnet) |
| [Physical device evidence](docs/device-trial.md) | [Download the web SDK kit](https://paid-once-zec.vercel.app/paid-once.zip) | [Connect the phone to local merchants](android/README-paid-once.md) |

## 1. Team

[Darina](https://github.com/DarinaX2005X) led product direction, design, integration and testing. **Developer Tools & Infrastructure** · **Unstoppable Open-Source Challenge**.

The team built the purchase protocol, SDKs, merchant examples, developer site, wallet extension and testnet observer during Build Weekend. The native app extends [Horizontal Systems' Unstoppable Wallet](https://github.com/horizontalsystems/unstoppable-wallet-android/tree/90e096fce21d539ee3d87d2e041afb3b9957df81). Its [upstream history](https://github.com/DarinaX2005X/paid-once/commit/af6ce5d38) is preserved. AI tools assisted with research, implementation, visual and sound assets, testing and documentation. [Credits and licenses](THIRD-PARTY.md).

## 2. Project description

An accountless checkout can leave a buyer dependent on a single link. If the tab closes, a merchant needs a way to tell the buyer from someone who copied a receipt.

Paid Once lets each merchant remember **one purchase**. The wallet keeps a separate key for it. When the buyer returns, the merchant checks the original terms and opens only the requesting browser. The customer can keep using the order without creating a shared identity across stores.

[![Paid Once inside the Unstoppable wallet simulation, beside a new laptop](docs/screens/native.png)](https://paid-once-zec.vercel.app/#wallet)

The examples demonstrate two different policies. Each store owns its product, price and fulfillment.

| A permanent download | A 30-day reading pass |
|---|---|
| Fieldwork lets the buyer download the exact licensed audio pack again. A second order for the same product has its own license. | Folio keeps the original expiry. Returning after 22 days leaves eight days. Reopening a tab cannot renew the pass. |
| [Permanent example](lab/fieldwork.mjs) | [Timed example](lab/folio.mjs) |

## 3. Zcash integration

1. **Enroll before payment.** Unstoppable creates an order-specific application key in Android Keystore. The merchant binds its public key to the offer before giving the buyer a shielded destination.
2. **Observe the payment.** The merchant checks network, receiver, amount, unique output and confirmation depth. A payment redirect or copied transaction ID cannot activate access.
3. **Restore in a fresh browser.** The owner checks the merchant and comparison digits on both devices. The wallet approves one order. A separate finish code entered in the initiating browser completes the handoff.
4. **Check current rights.** The issuer rechecks expiration, refunds and revocation before serving the resource. Restoration never sends ZEC.

**What was verified on a physical phone.** The Fieldwork and Folio issuers observed distinct shielded testnet payments of 0.002 and 0.00125 TAZ. Both purchases were restored in fresh browser profiles. A refusal left the browser locked. The updated finish-code flow was tested on Fieldwork. The eight-day example uses a simulated clock. [Device trial and exact limits](docs/device-trial.md).

[Browser SDK](packages/browser/README.md) · [Issuer SDK](packages/issuer/README.md) · [Android changes](android/walletkit/src/main/java/io/horizontalsystems/walletkit/modules/paidonce/) · [Observer](observer/README.md) · [Protocol](docs/contract.md)

## 4. Installation

**Browser** · The [hosted demo](https://paid-once-zec.vercel.app/) needs no account, device or funds. For the full local sandbox use Node.js 22.15+ with npm.

```sh
npm ci
npm start
```

**Android** · [Download Paid Once Testnet](https://github.com/DarinaX2005X/paid-once/releases/download/v0.2.0-testnet/Paid-Once-Testnet.apk) for an ARM Android 9+ phone with a screen lock. This is a debug-signed test build with its own application ID. Create a disposable test wallet. Never import a personal seed or send real funds. The native demo needs the two local merchants and USB forwarding, even if the hosted simulation is open. [Step-by-step setup](android/README-paid-once.md) · [SHA-256](https://github.com/DarinaX2005X/paid-once/releases/download/v0.2.0-testnet/SHA256SUMS.txt).

## 5. Running

| [Run the SDK lab](https://paid-once-zec.vercel.app/#examples) | [Try your own product](https://paid-once-zec.vercel.app/#trial) |
|---|---|
| [![Example runs for permanent and timed access](docs/screens/lab.png)](https://paid-once-zec.vercel.app/#examples) | [![Configure a custom offer and return date](docs/screens/trial.png)](https://paid-once-zec.vercel.app/#trial) |

The Vercel lab runs real issuer code with a disposable in-memory store, test signatures, simulated payments and a controlled clock. The illustrated phone is a separate simulation. Use fictional examples only.

The combined comparison runs both issuers in one experiment, using the same two purchase keys throughout. The new browser starts locked at both origins. Declining the selected request and trying the other key leave that resource locked while the neighboring store stays open. Retrying with the correct key restores the original sandbox file and article samples, verified byte for byte. Signing out affects one session, and revoking the same purchase blocks future grants. The original Folio deadline remains eight days away. The results show HTTP status codes and aggregate checks without exposing public keys, purchase IDs, proof data or codes.

Run either direction of the comparison from the SDK folder.

```sh
node lab/compare.mjs fieldwork
node lab/compare.mjs folio
```

[Comparison script](lab/compare.mjs) · [Isolation tests](tests/isolation.test.mjs) · [Live policy checks](https://paid-once-zec.vercel.app/#trial)

Locally, open [the developer site](http://127.0.0.3:4210/), [Fieldwork](http://127.0.0.1:4211/), [Folio](http://localhost:4232/) and the [browser test wallet](http://127.0.0.2:4213/). These exact hostnames keep their sessions separate. [Full walkthrough and troubleshooting](docs/setup.md).

For another product, export `offer.json` from **Try SDK**, put it beside `package.json` and run `npm run merchant -- offer.json` in another terminal. [Try restoring two orders of the same item](lab/merchant.md).

## 6. Testing

```sh
npm test
npm run pack:examples
```

With the local sandbox running and Playwright installed, run `python packages/test-wallet/smoke.py`. Expect a protected request to return **403** before authorization and **200** after the final code. Decline, a refund or an expired pass should leave the resource locked.

A separate AI agent integrated the SDK into a map publisher. Two orders restored different original files. Revoking one did not affect the other. [Repeat the test](tests/shoal/README.md) · [Clean builds and checksums](verification/README.md) · [Test notes](docs/testing.md).

## 7. Project limitations

The buyer needs the enrolled phone and a participating merchant. A wallet seed alone cannot restore the application key. A merchant can recognize its own returning orders, observe network metadata, refuse service or close down. It does not need the buyer's seed, viewing key or list of other purchases. A copied file cannot be recalled.

The Android pilot trusts two fixed local merchant origins. Never relay a finish code to another person. This build has not been audited for real funds. [Security boundaries](docs/security.md) · [Encrypted local storage](docs/storage.md).

## 8. Demo

[Watch the full demo on YouTube in 1080p](https://www.youtube.com/watch?v=olzL3l1l0HE) · [Open Paid Once](https://paid-once-zec.vercel.app/) · [Android walkthrough](https://paid-once-zec.vercel.app/#wallet) · [Testnet build](https://github.com/DarinaX2005X/paid-once/releases/tag/v0.2.0-testnet)
