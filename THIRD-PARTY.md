# Origin and reuse

Paid Once was built during Zcash Build Weekend on 20 December 2026. The product-specific issuer, HTTP protocol, widget, sample merchants, browser test wallet, observer integration, purchase UI, order storage and testnet adaptation are work for this project. AI assistance covered implementation, tests, copy, diagrams, illustrations and audio synthesis. The merchants and orders are fictional.

## Wallet

This is an independent source fork of [Horizontal Systems Unstoppable Wallet for Android](https://github.com/horizontalsystems/unstoppable-wallet-android/tree/90e096fce21d539ee3d87d2e041afb3b9957df81), based on commit `90e096fce21d539ee3d87d2e041afb3b9957df81`. The Android directory contains an attributed, reduced import. It retains upstream branding references for identification. The test build has a separate application ID and icon. There is no upstream endorsement. See the [native change map](android/README-paid-once.md) and [MIT notice](android/LICENSE).

The Horizontal Systems fork of the Zodl Android SDK at `c611f907007804cfc772972994bf398e64ab3fa9` declares AGPL-3.0-only. See the included [SDK license and notices](android/notices/zodl-android-wallet-sdk/) and the pinned Android dependency catalog. Audit transitive notices, corresponding source obligations, branding and signing before distribution. A private development build does not confer a license to use other parties' brands.

## Check the Android source against upstream

Download the [pinned upstream archive](https://codeload.github.com/horizontalsystems/unstoppable-wallet-android/tar.gz/90e096fce21d539ee3d87d2e041afb3b9957df81) outside this repository. From the full checkout, use Python 3.10 or newer with Git on PATH.

```sh
python tools/compare-upstream.py /path/to/upstream.tar.gz
```

The check verifies the archive SHA-256 and lists changed and added Android files. It compares the working-tree bytes of tracked files. Use a clean checkout with line-ending conversion disabled to reproduce byte identities. A changed upstream archive stops the check for review. Commit 85d5196 records the initial reduced fork.

## Other dependencies

The disk ledger uses [better-sqlite3-multiple-ciphers](https://github.com/m4heshd/better-sqlite3-multiple-ciphers) 13.2.0, distributed under MIT with its own upstream notices. The dependency is installed separately with npm. See [the local key and backup model](docs/storage.md).

The original first-party browser widget and issuer package each carry an MIT license. See [browser terms](packages/browser/LICENSE) and [issuer terms](packages/issuer/LICENSE). That grant does not change the wallet, observer dependencies, fonts or other third-party terms.

Node.js provides HTTP, SQLite and cryptographic primitives. The web workspace uses qrcode for local QR rendering, esbuild for bundling it, and fflate for the downloadable source project. Versions are locked in package-lock.json. [Rust dependencies](observer/Cargo.lock) include the Zcash and Orchard libraries, tonic and their dependencies. The observer relies on the public testnet service hosted at testnet.zec.rocks. That service does not receive customer order keys.

[DM Sans](site/assets/dm-sans-LICENSE.txt), [Fraunces](merchants/folio/public/fraunces-LICENSE.txt) and [Manrope](site/assets/manrope-LICENSE.txt) are bundled with their SIL Open Font License notices. The illustrative scenes, ticket art, merchant icons, fiction and synthesized audio were created for the demos. The developer website uses compact code examples. The distinct media assets belong to the separate end-to-end merchant fixtures.
