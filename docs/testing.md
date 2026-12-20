# Verify a return from a clean browser

Run the [HTTP suite](../tests/http.test.mjs) from the repository root with Node.js 22.15 or newer. After installing dependencies once, the suite runs entirely on loopback.

```sh
npm ci
node --test --test-reporter=spec tests/http.test.mjs
```

Leave ports 14210 through 14213 free. Only one copy of this suite should run at a time. It starts the [application servers](../tools/server.mjs) itself, creates fresh temporary SQLite stores and removes them after each case. It leaves running demonstrations and their data alone. Node 22 may print an experimental SQLite warning.

## Follow the evidence

The [independent client](../tests/http-client.mjs) uses Node HTTP, a separate cookie jar per browser and fresh P-256 keys. It builds compact ES256 proofs from the [pilot contract](contract.md) without importing the issuer's signature code. One additional case uses the [sandbox wallet signer](../packages/test-wallet/storage.js) with a non-exportable WebCrypto key in Node.

| What to look for | What the HTTP suite checks |
|---|---|
| First purchase and return | A simulated payment leaves the protected route closed. The original browser and a clean browser each require their own approval. Only the requesting browser can collect its grant. |
| Fieldwork | The ZIP matches the private asset byte for byte. A WAV range returns the requested 44 bytes. Closing the new session with a signed wallet request blocks the archive and further ranges while the first browser remains authorized. |
| Folio | A confirmed fixture survives closing and reopening the servers and database. After 22 days, eight of 30 remain. A duplicate receipt leaves the term unchanged. Removing the receipt suspends access. Reconfirmation preserves the original end time and requires fresh access. The protected article matches the source bytes. Reading stops at the exact deadline. |
| Wallet authority | Repeating enrollment with the same key returns the invoice. Another key cannot replace it. A copied order ID, unrelated order, changed signature, extra signed field or different issuer cannot establish a session. A signed status lookup works once. |
| Retry and refusal | Concurrent approvals produce one success. Repeating exchange with the original flow cookie after dropping the first response returns the same grant. Collection expires at two minutes. A session lasts at most 15 minutes. Cancellation, refusal, a stale request and logout leave the purchase active. |
| Current rights | Refund and revocation block both an approved but uncollected request and a previously granted session. The wallet can learn the reason after proving authority. The browser receives a generic denial. |
| Service boundaries | The other issuer's SKU, approval and session cookie cannot unlock content. The test checks browser origin restrictions, wallet preflight and host-only cookie attributes. |
| Network boundaries | With no observer the testnet configuration refuses to start. An inert local observer lets the test verify that simulation, sandbox orders and browser wallet calls stay unavailable. No real observer, wallet address or transaction is used. |

## Scope of this result

All cases passed on Windows with Node.js 22.23.5 on December 20, 2026. The suite uses a controlled issuer clock, fixture payments and a deliberate server restart. The duplicate and rollback cases deliver synthetic events directly to the merchant observer interface. The lost-response case repeats the exchange with the state the browser had before receiving its reply.

This suite covers HTTP handlers, signatures, SQLite persistence and protected delivery on one computer. It cannot establish physical Android approval, real shielded settlement, abrupt process failure or human comprehension. Do not infer lost-phone recovery from a second cookie jar.

## Browser and operator checks

On December 20 the browser smoke run used Chromium and the default loopback servers. A separate test wallet origin retained non-extractable WebCrypto credentials. Both sites asked for a new approval after a simulated payment. Reloading a pending checkout preserved the flow. Another browser profile declined once, retried successfully using the same wallet, and stopped receiving content after the wallet closed that specific session. The test uses real signatures and synthetic payment observations.

With Playwright for Python and its Chromium build installed, start the sandbox and run `python packages/test-wallet/smoke.py` from a second terminal. This creates two fictional orders and uses ephemeral browser profiles. It does not operate an Android phone. The merchant check also exercised ZIP delivery, audio playback and the full Folio article. A QR clipped at phone width was corrected and checked again at 390 px.

The testnet scanner separately queried the test chain and allocated distinct test receivers for each publisher. Synchronizing blocks is different from observing an incoming payment. The Rust unit cases use library-generated notes. The standalone web download excludes the scanner and its additional tests.

For the later physical trials, see [two merchant receipts, Android approval and a refusal](device-trial.md). These checks ran separately from the fixtures above.

## Checks after the integration review

- **Wallet-only finish step.** An approved browser remains locked until it presents a separate eight-digit code from the wallet within the original request window. Tests cover an unrelated browser, a wrong answer, leading zeroes, the attempt limit across a restart, forced expiry, logout, replacement, simultaneous completion and a lost response. A successful but interrupted response is collected through exchange without another code submission.
- **Database verification.** The storage suite checks a recognizable marker in the database and its WAL, a wrong key, a valid reopen, and migration of a plaintext fixture without overwriting it. It is an implementation check, not an independent assessment of the cipher.

- [Cancellation](../packages/issuer/test/issuer.test.mjs) covers cancellation immediately before collection and after the exchange has already committed. The original flow loses access in both cases, including after the database reopens. Another independently approved browser keeps its session.
- [Isolation](../tests/isolation.test.mjs) checks two publishers with separate synthetic markers. The positive controls deliberately add a marker to a sample and confirm the check detects it. A separate local Chromium run inspected merchant requests, headers, signed payloads and application console output during enrollment, refusal, restore and exit. No foreign order or holder marker reached the other publisher in these flows. These checks exclude production analytics, proxies, crash collection, Android backups, IP and timing correlation.
- [Custom checkout](../lab/merchant.md) starts a third issuer from a JSON offer. A browser run from a freshly extracted web project used an exported 19-day offer, bought two orders of one SKU, restarted the service and restored each buyer's own license in an empty profile. The installation used an existing npm cache. An [automated process test](../tests/merchant.test.mjs) also stops a disposable issuer abruptly after approval and resumes the pending exchange on its next launch.
- [Editable policy](../tests/lab.test.mjs) checks the real issuer with an accelerated clock. A 19-day offer restores with one day left on day 18. It is closed on day 19. The check also covers a timeout, missing enrollment, pending payment, withdrawal of access, refusal and concurrent examples. Payments are simulated in all four groups above.
- [Paired-store comparison](../lab/compare.mjs) uses two in-memory issuer stores, separate loopback origins and per-purchase keys. It opens both protected sample resources on day 0, restores both on day 22 and compares their content byte for byte. Each direction tests a refused request, a wrong key, browser logout, re-authorization, revocation and a failed restore after revocation while the other merchant keeps its session. Public results contain only aggregate outcomes and HTTP status codes.
