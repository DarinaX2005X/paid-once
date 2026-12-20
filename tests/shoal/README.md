# An independent map publisher integration

Can a developer return one buyer's particular copy of a paid file after the browser disappears? Shoal Press is a fictional merchant used only for this acceptance test. It creates a differently licensed SVG for each enrollment of a single SKU, gates delivery on an active order and enforces a fourteen-day term.

A separate AI agent received the downloadable web project and its public-facing instructions without the project development conversation. It built a new merchant using the supplied issuer, widget and sandbox wallet. It did not change those packages or use the sample checkout runner. A second pass updated that integration for wallet finish codes and encrypted records. This is an independent agent exercise. It is not a human adoption study or evidence of a production merchant.

## Reproduce

Install the project dependencies and Python Playwright with Chromium. Leave the isolated loopback ports 17461 and 17462 free. From the project root run

```sh
npm ci
python tests/shoal/trial.py
```

The retained copy uses workspace package exports for the issuer, local assets and a disposable private directory. The original exercise used paths to the separately extracted archive. Its need to import the vault helper by source path prompted a documented package export. The local trial needs no network payments, user accounts or camera.

| Action | Required observation |
|---|---|
| Pay for the map twice | Each simulated payment gets a distinct file. Both are initially unavailable before consent and browser completion. |
| Return with an empty wallet | No approval is offered. The original resource stays locked. |
| Approve with the original wallet and restart the server before entering the code | The browser remains at 403 across a reload. Finishing in the original flow restores the selected file. |
| Compare both orders | Each restored file must match its original SHA-256 and absolute deadline. The two files must differ. |
| Revoke only the first order | Both an existing session and a new restore for that order are refused. The other order remains usable. |
| Advance the simulated clock | The second order still works on day 13 and closes on day 14. |

## Findings

The exercise passed on Windows in Chromium. Both orders kept their own bytes and timestamps. The runner also checked the closed database files for recognizable plaintext markers. Those observations do not establish general cryptographic security.

The first integration needed to inspect host and wallet settings in source. The current guides document the corresponding server and wallet trust endpoints. A Windows dependency install unexpectedly attempted a native rebuild in a fresh folder. The archive now uses the bundled platform binaries. Same-minute orders are distinguishable by their wallet suffix, although the issuer’s printed license has a different identifier. There is no measured advantage over passkeys or stored recovery codes.
