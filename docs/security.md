# Access, payments and limits

A Paid Once restore opens one browser session for one enrolled order. It never proposes or broadcasts a payment. Keep the original authorized wallet. The merchant has to stay available and honor the original offer.

## Who learns what

| Party | Sees | Cannot use as authority |
|---|---|---|
| Merchant | Its assigned invoice, payment observation, public key for that order, approved returns, content requests and connection metadata | Public addresses, transaction IDs, screenshots, memos and unauthenticated order references |
| Wallet | Its own local purchase history, payment details and one selected request | A copied merchant link by itself |
| Browser | Current offer, pairing code and result, plus its own first-party cookies | Another browser's challenge or a forwarded receipt |
| Light wallet infrastructure | Connection time, scan ranges and transaction fetches | The merchant's login policy or device approval key |

A merchant can recognize the same order again. A publisher might correlate people across sites through timing, network addresses or browser characteristics. The protocol has no shared customer directory. Application privacy depends on both the host and its logging policy. The bundled demonstration has separate databases and origins on one computer under one operator. A malicious administrator on that computer is outside this boundary.

## Three decisions

**Enrollment** binds one fresh P-256 public key before the wallet sees a payable invoice. Verify the origin, product, exact terms, network and key on the wallet. An intercepted enrollment can force a restart. Never offer a replacement key based solely on a receipt. Pre-integration orders require separately trusted migration. There is no automatic lost-phone recovery.

**Payment** uses a separate confirmation. The sandbox is deliberately synthetic. Testnet requires the merchant's own scanner and a matching shielded output. Checkout activation depends on the observer and its chain source, including sync and rollback handling. A stale or compromised server may omit evidence. Three confirmations is a pilot rule. The observer is a receive-only experiment for disposable TAZ and cannot recover or spend received funds.

**Restore** displays the domain, purchase and comparison code. Check them on a laptop you control. A comparison code cannot prove proximity. After approval the issuer delivers a separate eight-digit finish code only to the wallet. The initiating browser must present it before the original two-minute deadline. Three wrong entries close the request. A forwarded QR and approval alone do not release access. If the buyer also sends the finish code to another person, that person could open the initiating session. Type the digits only on the original merchant screen you control. See [remote phishing in device authorization](https://www.rfc-editor.org/rfc/rfc8628.html#section-5.4). The merchant checks a fresh ES256 signature, correct purpose, time, exact request and current right. The initiating browser presents a separate HttpOnly cookie. Cookie theft, a compromised browser, shared device credentials and malicious scripts on an issuer origin remain risks. A decline or expiry keeps the order.

## Records and cleanup

- Two-minute requests can be collected only within their deadline. Pending invoices remain payable for 30 minutes. The issuer purges request rows on subsequent API activity after the retention window. Browser sessions last at most 15 minutes, capped by the original right. Ending a session does not refund the order. A device may only have a handle to its most recent approval.
- The issuer persists order keys, receipt identifiers, assignments and terms. The issuer, license and observer SQLite stores use [encrypted storage](storage.md). Protect the running account, viewing files and backups independently. Database keys and finish-verification keys have separate purposes. No automatic ledger deletion or key rotation is implemented. A production merchant must define retention, disputes, expiry and recovery policies.
- The Android fork uses protected local storage and a distinct application key per purchase. It pins two development origins and offers. Production discovery and origin enrollment are not implemented. Losing the phone or its private records can end access. Restoring Zcash funds with a seed cannot recreate the purchase key.
- The sandbox browser wallet stores non-extractable CryptoKeys in IndexedDB. Code running on that origin can still ask the key to sign. Never use the test holder as a real wallet. The separate website simulation is in memory only.
- The sandbox wallet fetches its own list of exact allowed local origins from its server. The optional custom merchant uses a separate local wallet. The domain in the exported JSON cannot grant trust or direct network activity. Use different local ports and browser profiles for unrelated operators. Stored data and browser keys do not become independent merely by editing an offer.
- Cancellation by the initiating browser also invalidates a grant if the exchange committed before the browser displayed the response. The cancellation targets only that request. A disconnected client cannot promise remote closure until it has a response.
- Revocation and refunds prevent subsequent protected reads. A file or page already saved cannot be recalled. The demo products are original example media included in the source archive, so anyone with source access can inspect them.

## Deployment boundary

These servers bind only to loopback. USB reverse forwarding trusts the connected development computer. Untrusted local processes could impersonate a local service. In production require distinct, authenticated HTTPS origins, a secure wallet trust policy, protected account storage, audited native builds, request throttling, database backup and recovery, appropriate CSP and redaction across proxies, telemetry and crash reporting. Do not log proofs, session secrets, addresses, private wallet data or request payloads. This code has not had an independent security audit. There is no mainnet mode.

[Flow contract](contract.md) · [Issuer implementation](../packages/issuer/README.md) · [Test plan](testing.md)
