# Reproduce Paid Once 0.2.0

**Engineering record · 20 December 2026**
The checks below distinguish fresh-source builds, test fixtures and runs with an authorized physical device. They do not constitute a third-party security audit.

## Web package

Source [9f18c09ac](https://github.com/DarinaX2005X/paid-once/commit/9f18c09acd5cfb12c56b7eb3ec683a484c532022). Use Node.js 22.23.5 and npm 10.9.9 for a direct comparison. Check out the exact Git bytes without automatic line-ending conversion. Run from the repository root.

```sh
npm ci
npm test
npm run pack:examples
```

- The full suite passed 46 tests, including the observer's five JavaScript ledger tests. The standalone web project omits the Rust backend and those five tests.
- The same web ZIP was extracted separately on Windows and Ubuntu x86-64 under WSL. Both npm caches started empty. Each installation resolved 37 packages. All 41 web tests passed in both environments. Rebuilding the archive on both systems produced SHA-256 `b7afe4bb33ea3a3a9a1a2d1b09b4e2987ca723c5c52563aedf991a3529184628`.
- The archive builder takes only [explicitly listed files](../tools/web-files.json), includes a fixed install policy instead of copying local registry settings, and normalizes ZIP timestamps. The digest compares these bytes. It is not a publisher signature.
- The Windows download also passed `python lab/merchant-smoke.py` with Python Playwright and Chromium. Two licenses with the same SKU were recovered from clean profiles after the merchant process restarted.

## Integration by a separate implementer

A separate AI agent received the web download and developer site without the implementation conversation or working repository. It wrote its own issuer adapter and protected map route. In a second pass it adopted the encrypted ledger and finish step. No changes to the merchant's HTML, JavaScript storefront or map template were needed for the update. Its server used a distinct finish verifier key and encrypted fulfillment table.

The two maps were different. The original and restored bytes of each matched. The wallet could select each original order independently. The merchant rebooted between approval and code entry without opening access early. One order was then revoked. The other still worked on simulated day 13 and stopped on day 14. See the [retained acceptance test](../tests/shoal/README.md) and [merchant implementation](../tests/shoal/server.mjs).

This was a local agent-run exercise. It makes no claim about human adoption, integration speed, customer support savings or superiority to an existing passkey system. The integration initially needed a source lookup for wallet trust settings and a Windows install workaround. The packaged instructions and install configuration were corrected before the clean web runs.

## Real payments and deliberate failures

See the [physical device record](../docs/device-trial.md) for the two observed shielded testnet payments, initial recovery, subsequent visual build and the later finish-code trial. In that last trial the browser was locked after wallet approval. The owner entered the separate code on the original merchant screen and the resource became available. No new transfer was needed.

[The automated checks](../docs/testing.md) cover additional failure cases under controlled conditions. The sensor, phone, merchant and testnet results come from different runs. No code, cookie, signature, user record or application secret is needed to read the evidence.

## Rust observer

From an empty Linux target and a Git export of `17edd9979`, the Rust worker built successfully using the locked graph and a pre-populated Cargo registry, without incremental compilation. Both Rust tests passed. WSL Ubuntu 26.04.1, Rust and Cargo 1.100.1 and GCC 15.2 were used. The build took 159 seconds under shared load. The Rust source and Cargo inputs are unchanged in the web release revision. The Node adapter and operator instructions changed for encrypted storage.

To repeat with a provisioned Rust environment, follow [the observer guide](../observer/README.md). Its network checks are separate from compilation. A fresh target directory does not establish a cold registry download.

## Android

The [fork](../android/README-paid-once.md) uses JDK 21, Android platform 37 and build tools 37.0.0. The separately installed Android SDK and JDK are prerequisites.

For the first rebuild, the private GitHub source archive for `17edd9979a3d6f9a5b19140d123b774df352d593` was downloaded into an isolated workspace. All 1,876 Android blobs matched their Git identities both before and after assembly. The build used a fresh Gradle home, empty Maven local and a separate Android user directory. An initial test runner setting two conflicting Android user directory variables was discarded. The verified attempt used only ANDROID_USER_HOME.

```sh
./gradlew --no-daemon --no-build-cache --max-workers=2 :app:assembleBaseDebug
```

The clean online build downloaded Gradle 9.6.0, its dependencies and all four pinned Zcash SDK artifacts. It completed all 198 actions in 22 minutes and 16 seconds. The resulting APK was accepted by the Android signature verifier. This was the preceding release, before the final confirmation step. The local debug APK SHA-256 was `d49aab622f95073743e7159616fe49c904f7a23e41016c64fd7194f7d573b1bc`. A signing identity and build path may change APK bytes.

For the second rebuild, the source was fetched again at `0af7447e9e724715041c0b224937567f0fac8b6b`. Its Android tree `2b0469d79c66197c0583ea85c41f9f7017a2aa3f` matches the release source at `9f18c09ac`. A new extraction had no generated project directories or build outputs. All 1,879 source blobs matched before and after the run. This time the only dependency cache was the one populated by the first run. The build used the command above with `--offline` added. It completed all 198 actions in 11 minutes.

The second APK was 101096793 bytes with SHA-256 `6974fe6b431fd39848fe90f1baef7dee7f9d035d3f6573b90f060f28207ad82e`. Signature verification passed. The final confirmation screen, testnet endpoint and both configured merchant origins were present. This APK was not installed over the phone's existing test profile. The [separate handset run](../docs/device-trial.md) identifies the debug APK used on the device.

Both builds ran on the same Windows host with separate source trees. This is evidence of source reproducibility under the documented conditions. It does not establish identical APKs, arbitrary Android hardware support or an independent human security review.
