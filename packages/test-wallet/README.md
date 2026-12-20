# Local test wallet

This sandbox-only browser client runs on http://127.0.0.2:4213. Start it with the repository server. Use a current browser in a local test profile. Open the wallet from either sandbox checkout, compare the domain, product and code, and save the order. Return to the merchant to simulate payment. Open the next request in the wallet and approve the first session separately.

For a stronger return test keep the original wallet profile. Open a merchant from a fresh profile, choose Restore purchase and copy the request to the original test wallet. A different profile has no access to those keys. Manage recent sessions from Saved purchases. Closing a session blocks future protected reads. It cannot recall files.

## Trust boundary

Only the two configured loopback origins are accepted. The wallet sends cookie-free requests, uses one WebCrypto P-256 key per order and signs compact ES256 proofs. IndexedDB holds non-extractable private CryptoKeys and local records. The merchant receives the selected proof only. Requests in the launch fragment are removed after parsing. No redirect or user-supplied callback is supported.

This client has no OS-level biometric gate or hardware guarantee. Any person or script controlling this browser profile can attempt to use the stored keys. Clearing wallet-origin data loses them. The code comparison does not prevent relaying someone else's live request. Open only a request you started on your own screen. The local merchant and wallet are separate origins on one machine. They cannot establish independent device security or a chain payment.
