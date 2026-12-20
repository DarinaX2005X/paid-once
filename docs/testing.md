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

The result covers real HTTP handlers, signatures, SQLite persistence and protected delivery on one computer. It leaves physical Android approval, real shielded settlement, browser-enforced cookie and CORS behavior, abrupt process failure and human comprehension for separate checks. Do not infer lost-phone recovery from a second cookie jar.
