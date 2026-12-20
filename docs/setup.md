# Run Paid Once

Use Node.js 22.15 or newer, npm and a recent browser. Node 22 may warn that its built-in SQLite API is experimental. The sandbox needs no personal wallet, credentials, Android device or funds.

From the project root run

```sh
npm ci
npm test
npm start
```

Open [the developer site](http://127.0.0.3:4210/). These addresses intentionally use different hosts to keep browser cookies separate. Use them exactly as printed.

The project includes a local .npmrc disabling dependency install scripts. Use the bundled native binaries for Node 22 and the supported platform. If your archive utility hides or drops dotfiles, run `npm ci --ignore-scripts` explicitly. This avoids an unnecessary node-gyp rebuild on Windows. Keep optional dependencies enabled for esbuild. An unsupported OS or CPU requires a separately reviewed toolchain.

| Address | Purpose |
|---|---|
| [127.0.0.3:4210](http://127.0.0.3:4210/) | Quickstart, configuration generator, reference, standalone UI examples |
| [127.0.0.1:4211](http://127.0.0.1:4211/) | Fieldwork, a permanent WAV download |
| [localhost:4232](http://localhost:4232/) | Folio, a 30-day pass |
| [127.0.0.2:4213](http://127.0.0.2:4213/) | Separate browser test wallet, sandbox only |

## Two policies without leaving the site

[SDK examples](http://127.0.0.3:4210/#examples) runs a permanent license and timed access in the same page. Each run creates a new local HTTP issuer, signs with a disposable test holder and simulates an observed payment. The clock advances 22 days. The separate, real testnet evidence is in [the device trial](device-trial.md).

Run the same examples from the project root with `node lab/fieldwork.mjs`, `node lab/folio.mjs` or `node lab/folio.mjs decline`.

## Separate merchant hosts for end-to-end verification

To try your own offer, use [Try SDK](http://127.0.0.3:4210/#trial). The form runs the issuer on this computer and uses signed test requests with a simulated clock. Save offer.json to the project root. Run `npm run merchant -- offer.json` and open the printed checkout. This sandbox allocates a local merchant and a test wallet with a dedicated trust list. The uploaded site name is a label. The runner never connects to it. See [the third merchant guide](../lab/merchant.md) for the two-license test.

The following steps use the two built-in hosts and their own separate wallet.

1. Open Fieldwork and choose Buy. Open the test wallet. Compare both codes and the exact origin. Save the purchase.
2. On the store tab choose Simulate payment. Open the fresh request in the wallet and approve browser access. Compare the six digits on both screens, then enter the separate eight-digit code from the wallet only in the merchant tab that started the request. Download the audio pack.
3. End the session on the site. Choose Restore purchase. Decline once and verify the file stays locked. Start another request and approve. No new checkout is required.
4. For an independent browser, keep the original wallet profile. Open the merchant in a clean profile and transfer only its new request to the original wallet. Do not move the wallet database. The optional [browser test](../packages/test-wallet/smoke.py) demonstrates this using isolated profiles.
5. Repeat at Folio. The original expiry remains fixed. The [HTTP tests](testing.md) advance a test clock by 22 days and check the eight-day remainder.

The web playground and phone illustration have isolated fixtures. Their arbitrary offers do not enroll products in the running merchants. To integrate another offer, see [browser controls](../packages/browser/README.md), [merchant SDK](../packages/issuer/README.md) and [the runnable server](../tools/server.mjs).

## Troubleshooting

Use a direct browser connection to loopback. If a port is busy, stop your own earlier Paid Once process or free that port without disturbing other applications. The URL is part of the trust boundary. A replacement host will require issuer configuration and updated trust settings in the wallet. Sandbox order data lives in the ignored .runtime/vault directory. Read [storage and upgrade instructions](storage.md) before moving data or upgrading an earlier installation. Test keys live in the test wallet's own browser profile. Deleting either can interrupt a purchase.

Run `npm run pack:examples` to generate the local download in dist. The web archive has no Android source or Rust toolchain. For the native build use [the Android instructions](../android/README-paid-once.md) in the full repository. For a separately configured testnet trial follow [the observer instructions](../observer/README.md) with a fresh test wallet. Stop the sandbox before switching network. Never use mainnet funds or personal recovery words.
