# Observe a shielded test payment

This optional observer lets each merchant recognize payment to its own newly assigned receiver. The browser does not submit a receipt. The wallet sends no viewing key to the issuer. The default sandbox runs without Rust or any network access.

**Testnet only.** Use disposable TAZ. This receiving experiment intentionally discards its spending seed at initialization and retains only an external incoming viewing key. Its received test notes cannot be spent or recovered from this tool. Never send real funds, reuse a personal wallet, or modify this worker to target mainnet.

## Build and run

Run from the repository root with Node 22.15 or newer, a Linux environment with Rust stable, a C compiler, linker and normal build prerequisites. Tested with Ubuntu under WSL 2, rustc 1.100.1 and GCC 15.2. On Windows, perform the Cargo steps inside the Ubuntu distribution. Keep the target directory inside the Linux filesystem.

```sh
export CARGO_TARGET_DIR="$HOME/.local/share/paid-once/target"
cargo build --locked --manifest-path observer/Cargo.toml
cargo test --locked --manifest-path observer/Cargo.toml
```

The Node wrapper defaults to that debug executable. An operator can set `PAID_ONCE_OBSERVER_BIN` to an absolute Linux executable path. On Windows, the wrapper runs the binary through `wsl.exe -d Ubuntu`. On Linux it invokes it directly.

Run the following in the environment where you run the Node server. Initialization needs testnet connectivity and creates a new observer identity per merchant. Repeating it reopens the existing store. The checks read compact blocks and print counts without advancing the issuer cursor.

```sh
node observer/index.mjs init fieldwork
node observer/index.mjs init folio
node observer/index.mjs check fieldwork
node observer/index.mjs check folio
node --test observer/test/ledger.test.mjs
```

Each check should show `network: 'testnet'`, the stored birthday, the synchronized tip and the number of scanned blocks. A newly created identity should have zero matching notes. No observer command initiates a transfer or calls a faucet.

After installing the root Node dependencies, select testnet explicitly for the server. Use `PAID_ONCE_MODE=testnet npm start` in a POSIX shell, or in PowerShell use

```powershell
$env:PAID_ONCE_MODE = "testnet"
npm start
```

Use the compatible isolated testnet wallet for enrollment. Review the invoice and perform any authorized send in the wallet separately. The server polls the observer. The issuer requires three confirmations before the enrolled buyer can request a browser session. If confirmation stalls, inspect the connection, original invoice and payment status before considering any retry. A missing response is insufficient reason to pay twice.

## What is verified

1. Each issuer receives a separate, random external Orchard incoming viewing key via the [Orchard SDK](https://docs.rs/orchard/0.17.0/orchard/keys/struct.IncomingViewingKey.html). Before payment the Node adapter chooses an 11-byte diversifier index. The worker encodes an Orchard-only testnet Unified Address with [zcash_keys](https://docs.rs/zcash_keys/0.18.1/zcash_keys/address/struct.UnifiedAddress.html). A SQLite uniqueness constraint prevents reassigning a destination. Retrying the order returns its saved address.
2. The worker reads [compact blocks](https://docs.rs/zcash_client_backend/0.26.0/zcash_client_backend/proto/compact_formats/struct.CompactBlock.html) over TLS from `testnet.zec.rocks:443`. It requires the test chain, an estimated height within three blocks, a complete linked range, a tip timestamp within thirty minutes and a consistent final tip. It starts ten blocks before initialization. If the tip changes during a scan, a subsequent poll retries.
3. The Orchard and Ironwood SDK domains handle their respective action fields. For each compact match the worker fetches the full transaction, recomputes its ID, checks the mined height, decrypts the exact action again and compares note and recipient. It never emits a memo. The external incoming key excludes the internal change scope. A matching receiver alone gives no access.
4. The [Node ledger](ledger.mjs) associates each positive note with the exact assigned order and emits its received amount as a decimal zatoshi string. The [issuer](../packages/issuer/payments.mjs) checks the immutable quote, network, output identity, timing and depth. A split payment is never summed. Wrong amounts, late receipts and additional payments require reconciliation.
5. Each successful scan journals changed receipts and a checkpoint together before calling the issuer. Acknowledged events leave the queue. Failed calls retry with the same output identity. The next scan rechecks the last nine heights, falls back to the birthday on an earlier link mismatch and withdraws displaced receipts before replaying replacements. A rollback can suspend access. It cannot retract delivered files.

## Private state and trust limits

- Linux stores `testnet.ivk` and `birthday` under `~/.local/share/paid-once/receivers/<merchant>` in a private directory. Node stores the matching ledger under `~/.paid-once/vault/<merchant>/observer.sqlite` by default. Keep that ledger, the viewing store, the same issuer database and their SQLite journals together. Protect all with restrictive filesystem permissions. Do not export raw worker output, backups, receipts, order IDs or receiver maps into public evidence.
- The Node adapter trusts the local worker and database. Run one server writer per issuer. The gRPC provider is trusted for chain inclusion, completeness and reported height. The worker does not validate consensus or independently verify inclusion against a full node. The provider can observe client traffic and full transaction lookups. Separate merchant stores on one machine are logical boundaries, not OS-level isolation.
- This bounded pilot reads up to 10,001 blocks per scan with a 100-second worker deadline and a 16 MiB process-output limit. There is no historical wallet import. If a node lags beyond the scan window, storage is lost, or the endpoint cannot serve an appropriate branch, stop and reconcile privately. An unavailable observer cannot establish a new payment. The existing issuer policy determines the availability of previously granted rights.
- Rust tests exercise SDK-generated Orchard and Ironwood test notes against distinct viewing keys. Node fixtures exercise distinct outputs in a transaction, duplicate callbacks, persistence, delivery interruption, shallow and deep reorganizations and malformed records. These checks do not establish a real network payment. Record that result separately after an authorized end-to-end run.

