# Hosted SDK playground

After `npm ci`, run `node hosting/prepare.mjs` from the project root to stage the Vercel project under `dist/vercel`. Pass another empty output folder as the first argument when rebuilding. The site also hosts the separately produced demo film at `public/demo.mp4`.

The public deployment contains the developer site, documented SDK download and a bounded Node.js function for the two SDK examples and custom offer test. Each call uses the issuer code with an isolated in-memory SQLite store. Only fixture inputs are accepted. A supplied merchant domain is a label. The function does not visit it. The deployed simulation has no access to merchant databases, testnet observers, wallets, device secrets or local merchant sessions.

The Android application uses local authorized merchants. See [device instructions](../android/README-paid-once.md).
