# Protecting merchant records

Paid Once opens persistent issuer, license and observer SQLite stores with the [SQLite3 Multiple Ciphers binding](https://github.com/m4heshd/better-sqlite3-multiple-ciphers). The pilot pins the binding, checks the ChaCha20 cipher selection before opening data, uses a binary key, and keeps temporary tables in memory. SQLite WAL and journals belong to the database. Keep them with it. The inline example uses an in-memory database. No browser or request can choose a database file or supply its encryption key.

## Key ownership

- For your service, pass an independent 32-byte Buffer as `dbKey` and another as `finishKey` from your own secret manager. Do not hardcode either. Use a different pair for every issuer and environment. Keep them out of logs, web folders and database backups.
- The local launcher uses a randomly generated operator secret outside the project. Windows wraps it for the current account with [DPAPI](https://learn.microsoft.com/en-us/dotnet/api/system.security.cryptography.protecteddata). On POSIX the pilot uses an owner-only folder and file. The default directory is `~/.paid-once-keys`. An operator can set `PAID_ONCE_KEY_DIR` to a dedicated private local directory before the first run. Neither option is hardware attestation.
- Node's HKDF derives separate database and finish keys with distinct purposes and canonical absolute paths. Moving a managed ledger to a different path changes its derived keys. Restore to the original path under the same operator account with its original key store. With an explicit dbKey the issuer does not use this location-based database key. A missing finishKey in a custom setup makes pending approvals expire on process restart.
- Losing the operator secret or DPAPI account can make a database unrecoverable. Retain an independently protected, tested recovery method. A compromised running process or an administrator with access to both the account and ledger is outside this protection. Encryption does not conceal filenames, sizes, timing, or content returned to an authorized browser. The original light-client viewing store under Linux has separate file permissions. This SQLite feature does not encrypt that store.

## Upgrade the development pilot

Only relevant to earlier builds with plaintext records. Stop all writers. The operator must control the sources and destination. Do not import an unknown database. A new encrypted store refuses an old plaintext file or the wrong key. There is no silent fallback.

The original testnet layout kept two merchant folders under `~/.paid-once`. With the full repository, before launching testnet for the first time under the new layout, run

```sh
node tools/upgrade-ledgers.mjs --copy-testnet
```

This copies known order, receipt, assignment, payment, block and outbox tables into new stores under `~/.paid-once/vault`. Browser sessions, requests and unfinished approvals deliberately stay behind. Copies are checked for matching row counts and SQLite integrity. The command refuses to overwrite existing targets. If interrupted, keep the originals, inspect the partial destination and recover privately. Check row content and perform an authorized restore before retiring the old files. The command never deletes the originals. The encryption of existing files cannot retract prior copies from backups or guarantee secure erasure.

The sample web server starts in a fresh `.runtime/vault/sandbox`. For an old trusted sandbox, an operator may call the exported `upgrade(sourceDir, targetDir, merchant, 'issuer')` with an empty destination before launch. The disposable license example separately uses `'licenses'` for its private fulfillment store. Keep the correct per-profile data and issuer together. Production migration, key rotation and retention must follow the merchant’s backup and recovery policy.
