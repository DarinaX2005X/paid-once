# Paid Once for Unstoppable Android

This testnet fork adds a local **Purchases** list and a request review flow to the wallet. A publisher has to support Paid Once at checkout. An enrolled wallet can approve access in a fresh browser. The app cannot infer old purchases from transaction history, a seed or a viewing key.

## Try the native flow

Use a dedicated ARM64 Android device with a screen lock and a new disposable wallet. Do not import a personal recovery phrase. Wallet screens default to English, independent of the device language. System authentication dialogs use Android settings. The test build has application ID `dev.paidonce.wallet.testnet`. It uses separate local app data and Android debug signing. Do not uninstall it between enrollment and recovery.

1. Build the APK, install it on the authorized test device and open **Paid Once Testnet**. Choose **Create test wallet**, leave advanced options alone and choose **Create**. The standard wallet flow generates the profile locally. No words are needed for this study. Use **Balance → Purchases** to open the library, or use the scanner on Balance. A sandbox enrollment can run with no funds or synced chain.
2. Start the two issuers per the repository instructions. With a single authorized USB device, forward the issuer ports from the phone to the host.

   ```sh
   adb reverse tcp:4211 tcp:4211
   adb reverse tcp:4232 tcp:4232
   ```

3. Open the merchant on the laptop. Start a checkout. Scan the request in the wallet or paste the request text. Verify the host, product and code on your own browser. Approve saving the purchase and complete local authentication. The order gets its own key. Saving neither transfers funds nor activates the purchase.
4. In the **sandbox**, select the merchant's simulated payment action. No blockchain evidence results. In **testnet** mode use only authorized disposable TAZ. Wait for synchronization, select the verified invoice and check the address, amount and fee in the ordinary send flow before confirming. If the send result is uncertain, reconcile the existing order with the merchant. Do not repeat the payment. The merchant observes and confirms its own receipt.
5. On the first visit, approve a separate access request. Compare the six digits and the merchant domain on both devices. After approval, the wallet displays a **new eight-digit code** in two groups of four. Enter it in the same browser that started the request before the original deadline. Only that browser can collect the session. Never send this code to another person or type it into a page someone sent you. Leaving the code screen or putting the wallet in the background clears the code. If it disappears or expires, start a fresh request.
6. Open a clean browser, visit the same publisher and choose **Restore purchases**. Repeat the comparison. Choose **Decline** to stop, or approve and complete the eight-digit step on your own screen. The original right and end date are unchanged. A restore never opens the send flow.
7. In **Purchases**, check this publisher's status or end access for the selected browser. An end request requires issuer acknowledgement. Open the other publisher separately. Expiry, a refund and revocation remain enforceable by the issuer. Files already saved cannot be withdrawn.

Use the debug loopback bridge only for local review. It assumes the test computer and USB connection are trusted. The two issuer origins are fixed in [PaidOnceProtocol.kt](walletkit/src/main/java/io/horizontalsystems/walletkit/modules/paidonce/PaidOnceProtocol.kt). They are intentionally different hosts. No public service needs to receive the wallet's seed, keys or cross-store history. For deployment, replace the local transport with independently configured HTTPS issuers and review the entire distribution and threat model. A forwarded QR alone cannot complete the updated flow. An attacker can still ask the user to relay the final code.

## Build

Run in this directory using JDK 21, Android SDK platform 37, build tools 37.0.0 and the supplied Gradle 9.6.0 wrapper. The source targets JVM 17, minimum Android API 28 and target 37. The native library in the pinned SDK ships ARM64 and ARMv7. The x86_64 emulator path has not been established.

```sh
./gradlew :app:assembleBaseDebug
./gradlew :walletkit:testDebugUnitTest --tests '*PurchaseEntryTest' --tests '*PaidOnce*' --tests '*FinishCodeTest'
./gradlew :walletkit-chain-zcash:testDebugUnitTest --tests '*PaidOnceIsolationTest' --tests '*ZcashEndpointPingerTest' --tests '*ZcashSendFlowTest' --tests '*ZcashSubmissionTest'
./gradlew :architecture-tests:test detekt
```

On Windows, use `gradlew.bat` with a short working path. The following example assumes an unused drive letter, that the current directory is this folder, and that `JAVA_HOME` points to JDK 21 and `ANDROID_HOME` to the Android SDK.

```powershell
subst P: "$((Get-Location).Path)"
Set-Location P:\
.\gradlew.bat --max-workers=2 :app:assembleBaseDebug
```

The output is `app/build/outputs/apk/base/debug/app-base-debug.apk`. Use `--offline` only if all Gradle plugins and dependencies are cached. A compiled APK does not establish hardware operation, settlement or successful restoration. Record the APK hash, device, environment and independent issuer outcome separately.

The inherited bootstrap JAR matches the Gradle 7.3.3 wrapper in [Gradle's checksum list](https://gradle.org/release-checksums/). Its old companion checksum referred to a different wrapper. This fork corrects the checksum file and pins the Gradle 9.6.0 binary distribution SHA-256 separately in `gradle-wrapper.properties`.

## What changed

| Area | Review point |
|---|---|
| Wallet | [Balance scanner](walletkit/src/main/java/io/horizontalsystems/walletkit/modules/balance/ui/BalanceForAccount.kt), [Purchases row](walletkit/src/main/java/io/horizontalsystems/walletkit/modules/balance/ui/BalanceItems.kt), [navigation and handoff](walletkit/src/main/java/io/horizontalsystems/walletkit/modules/balance/PurchaseNavigation.kt) |
| New native feature | [Compose screens, order key, encrypted records and strict issuer protocol](walletkit/src/main/java/io/horizontalsystems/walletkit/modules/paidonce) implement the [pilot contract](../docs/contract.md). Wallet profile and purchase key must survive. |
| Payment | [Testnet Zcash adapter](walletkit-chain-zcash/src/main/java/io/horizontalsystems/walletkit/core/adapters/zcash/ZcashAdapter.kt) validates a single Orchard-only Unified Address via the pinned SDK. The wallet opens the standard recipient review. A transfer edited by the user may fail to match the invoice. Only exact confirmed receipts at the issuer count. |
| Isolation | [App composition](app/src/main/java/io/horizontalsystems/bankwallet/MainApp.kt) registers only Zcash. [Endpoint manager](walletkit/src/main/java/io/horizontalsystems/walletkit/core/managers/ZcashLightWalletEndpointManager.kt) limits selection to `testnet.zec.rocks:443`. The fork switches adapter creation, validation, upgrade selection, birthday handling and erase to testnet. The old mainnet resolver is disconnected. The debug network policy permits HTTP only on localhost and 127.0.0.1. |

## Source and notices

The imported Android source is a reduced snapshot of [Horizontal Systems Unstoppable Android at 90e096fce21d539ee3d87d2e041afb3b9957df81](https://github.com/horizontalsystems/unstoppable-wallet-android/tree/90e096fce21d539ee3d87d2e041afb3b9957df81). The downloaded [source archive](https://codeload.github.com/horizontalsystems/unstoppable-wallet-android/tar.gz/90e096fce21d539ee3d87d2e041afb3b9957df81) had SHA-256 `1ade6251066a41d237841287e1dfd0da235ae2c4d25358c4ec3486927e140a22`. There is no nested repository. The [wallet MIT notice](LICENSE) is preserved. The fork omits unrelated chain plugins, the WalletConnect implementation, Google Play billing, upstream signing material, instrumented test trees and unrelated project metadata. Upstream build credentials are cleared. Shared wallet code still contains general-purpose modules and transitively uses libraries for other chains. The launcher, test profile entry, request UI, issuer protocol, testnet configuration and build changes belong to Paid Once. Development used AI assistance.

The [SDK and backend](https://github.com/horizontalsystems/zodl-android-wallet-sdk/tree/c611f907007804cfc772972994bf398e64ab3fa9) are pinned at `c611f90700`. Their [AGPL-3.0-only license](notices/zodl-android-wallet-sdk/LICENSE), [original MIT notice](notices/zodl-android-wallet-sdk/LICENSE-MIT), [exceptions](notices/zodl-android-wallet-sdk/LICENSE-EXCEPTIONS.md) and [commercial licensing information](notices/zodl-android-wallet-sdk/COMMERCIAL-LICENSE.md) are included. The MIT notice for the upstream wallet alone does not cover the combined application. Review corresponding source, all dependency notices and distribution terms before releasing any build. This private fork has no official endorsement.
