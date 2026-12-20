# Android and Zcash testnet trial

20 December 2026 · Astana time · Disposable testnet funds only

The first physical trial used a Samsung SM-S921B, Android 14, API 34, ARM64. The separately signed debug application is `dev.paidonce.wallet.testnet`. The app installed for the initial run had SHA-256 `a55c2475143ca5cd1074cd08ffa5740d816b4466cf87ef02dbd16a5fe2770b87`. This identifies local APK bytes. Different debug signing keys and subsequent changes produce different hashes.

The owner created a disposable wallet on the phone. A free testnet faucet supplied TAZ to its shielded testnet address. Two USB reverse mappings connected the app to local merchant origins. The laptop opened the merchant in Chromium. Requests went through the app's Enter request path, with the request text supplied through ADB. This tested the real wallet request parser and confirmation flow, not an optical scan. The owner completed device authentication on the handset.

## Permanent entitlement

- A Fieldwork checkout started in an empty browser. The Android screen showed Alpine Echoes, the exact local merchant origin, a code matching the website, the permanent term and 0.002 TAZ. The issuer accepted the enrollment. The wallet recorded the pending purchase.
- The owner completed the send on the device. The issuer worker decrypted a matching Ironwood payment of 200000 zatoshis at testnet block 4764373. The first recorded observation was pending. Activation occurred at observed tip 4764376, above the three-confirmation threshold. The order store showed one active entitlement and no end date.
- A separate approval opened the protected resource. Chromium read 15119599 bytes with status 200. Signing out returned the route to 403.
- A second isolated browser started locked. A different comparison code reached the original wallet. After approval, the protected route returned the same byte count and status 200. The merchant still recorded one matched output and one entitlement.

## Timed entitlement

- A separate Folio key was enrolled for a 30-day pass. Before confirming the test payment on the phone, we checked the complete shielded recipient against the independent merchant assignment. The amount was 0.00125 TAZ and the displayed fee was 0.0001 TAZ.
- Folio received one matching Ironwood output of 125000 zatoshis at block 4764392. It reached the three-confirmation threshold at tip 4764394. Its ledger stored activation at 2026-12-20 02:20:59 UTC and expiry at 2027-01-19 02:20:59 UTC. The first browser received 3382 bytes, then lost access on sign-out.
- The debug app was upgraded in place without clearing its data. The follow-up APK, SHA-256 `155647c4cd37797b85e63e1bbdfb70916681bbd0ec42fae65f13e92540108434`, found both purchase records. A fresh Chromium profile started at 403, obtained a new wallet approval and read 3382 bytes at 200. The Android screen and issuer kept the original expiry.
- A third clean profile requested the same right. Declining on the phone produced the refusal screen and left the browser at 403. The Android list still showed both orders active. Each merchant database held one confirmed receipt and one active order at the final check.

These were two actual testnet checkouts. No mainnet funds were used. The timed restore happened on purchase day. The 22-day return and eight-day remainder use a controlled clock in the HTTP tests and inline examples.

## Updated wallet and camera

On December 20 the same device received an in-place update with SHA-256 `ad73c6ab599a83a96f487eccfb85474fb43c339cee99b2c89f0e8aab36e1c532`. Both original test orders remained visible. Balance showed distinct local seller marks and current terms. Hiding the balance removed the recent purchase rows. Revealing it restored them. The Active and Inactive filters and a direct link from Balance to the corresponding purchase were exercised.

For this follow-up, the owner used the phone camera with one-time permission to scan a real Fieldwork restore challenge. A local browser enlarged the widget's QR display for the scan. The native app resolved the intended site, license and comparison code. Declining left the independent browser locked at HTTP 403. This trial made no new payment. The earlier successful grants used request text. The successful send and approval scenarios were not repeated on this visual revision.

## Encrypted store and final confirmation

On December 20 the same phone was upgraded in place to the finish-code build, SHA-256 `a46dc469bd0e975c8a629a40544db37adffa78fe95b2031bb62b939b88c40333`. The two orders and receiver assignments were compared with the encrypted stores before starting the new server. A fresh browser requested Fieldwork access using the original order. No further transfer was made.

The first enlarged review page was modified by the test harness and closed before completion. That approval never produced a session. The follow-up used the ordinary checkout page and a fresh QR. After the owner approved on Android, the browser still received HTTP 403. Only after the owner entered the separate eight digits into the merchant's page did the same browser read the 15119599-byte file with HTTP 200. The browser then ended access. An extra automation step incorrectly tried to focus a field that had disappeared on logout. The issuer was checked independently and showed zero live browser grants and one active order at each merchant.

The new final step was physically verified against Fieldwork. The two original payments and the Folio return predate this final step. Both issuers also ran through the current browser sandbox. The updated app passed 45 targeted JVM tests and 25 architecture checks along with Detekt.

## Verification boundary

The receiver ledger, per-order identifier, signatures, cookies, raw payment data and viewing material remain private. Neither a public transaction identifier nor these notes establish a shielded recipient for a third party. Repeat with your own disposable testnet profiles using [Android](../android/README-paid-once.md) and [the observer](../observer/README.md). The observer relies on a testnet lightwalletd server and does not verify proof of work. Delivery of HTTP bytes does not establish that the buyer retained the file. The pilot did not test loss of a phone, real-money value, production hosting or independent adoption.

## Separate build checks

The follow-up English-default build compiled on Windows with JDK 21 and Android SDK 37. The targeted Android JVM suites ran 42 cases, including the six purchase protocol cases, alongside 25 architecture and comment checks. Detekt completed without changing its baseline. These build results cover a different question from physical interaction.
