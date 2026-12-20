# Local test wallet

This sandbox-only browser client runs on http://127.0.0.2:4213. Start it with the repository server. Use a current browser in a local test profile. Open the wallet from either sandbox checkout, compare the domain, product and code, and save the order. Return to the merchant to simulate payment. Open the next request in the wallet and approve the first session separately.

After approval the wallet displays a new **eight-digit finish code**. Verify the exact merchant address and type it only on your own merchant screen. Never share it. Select **Confirm access**. The six digits beside the QR are for comparison only. The merchant cannot serve the purchase until the bound browser finishes the exchange. The wallet clears the finish code on navigation, when you choose **Hide code** or at the request deadline. Start a fresh restore if you lose it.

For a stronger return test keep the original wallet profile. Open a merchant from a fresh profile, choose Restore purchase and copy the request to the original test wallet. A different profile has no access to those keys. Repeat the comparison, approval and finish steps. Manage recent sessions from Saved purchases. Closing a session blocks future protected reads. It cannot recall files.

## Trust boundary

The wallet loads its exact loopback merchant allowlist from its own server at `/trusted-origins.json`. A missing, invalid or redirected response prevents merchant requests. The default server accepts the two bundled publishers. The [single-offer runner](../../lab/merchant.md) uses a separate wallet origin, database and allowlist. A supplied offer domain never expands trust. The wallet sends cookie-free requests, uses one WebCrypto P-256 key per order and signs compact ES256 proofs. IndexedDB holds non-extractable private CryptoKeys and local records. The merchant receives the selected proof only. Requests in the launch fragment are removed after parsing. No redirect or user-supplied callback is supported.

This client has no OS-level biometric gate or hardware guarantee. Any person or script controlling this browser profile can attempt to use the stored keys. Clearing wallet-origin data loses them. The extra finish step stops a forwarded QR alone from completing the exchange. Someone who tricks the buyer into sharing the finish code might still redeem a live request in the initiating browser. Open only a request you started on your own screen. The local merchant and wallet are separate origins on one machine. They cannot establish independent device security or a chain payment.

## Optional browser proof

Use a running sandbox on the default ports and a Python environment with Playwright and its Chromium browser installed. From the repository root run `python packages/test-wallet/smoke.py`. This test creates a synthetic order at each issuer and discards its isolated browser profiles at the end. It checks enrollment, wallet storage flags, the mobile QR bounds, a pending-checkout reload, access approval, a finish-page reload, denial before and after an incorrect code, successful confirmation, logout, a fresh profile, refusal, another approval and a wallet-initiated session close. The issuer retains the two sandbox orders. The script transfers the request locator directly to the test wallet, so it does not test a camera or optical scanning.
