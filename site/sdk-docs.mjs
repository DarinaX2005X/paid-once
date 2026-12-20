import { icon } from './kit.mjs'

// Public interfaces of packages/browser and packages/issuer. The in-memory
// teaching model has its own reference and does not implement this API.
const methods = [
  [
    'Browser',
    'mountPaidOnce(root, options)',
    'Render a checkout and restore control.',
    'Import from /sdk/index.js and load /sdk/styles.css. Pass a dedicated DOM element, sku, title and mode (sandbox or testnet). Optional checkoutLabel and restoreLabel change the actions. The widget uses the local QR renderer at /vendor/qr.js unless you supply qr. Call resume() after mounting to check an existing session.',
  ],
  [
    'Browser',
    'createPaidOnce(options)',
    'Connect your own interface.',
    'Use the same sku and mode as the merchant. This headless client makes same-origin requests without rendering controls. Show the precise origin, title and matchCode on a challenge. Use challenge.locator for the wallet handoff. Never send it to a third-party QR service. Both factories return the control below.',
  ],
  [
    'Browser',
    'onChange(snapshot) · onGranted(session)',
    'React to state and session changes.',
    'Optional callbacks in options. Phases include idle, loading, challenge, pending, finishRequired, granted and error. A granted session includes sku, title, sessionEndsAt and entitlementEndsAt. Timestamps use Unix milliseconds. A null entitlement deadline means permanent access. Check the session again on the server every time you serve paid content.',
  ],
  [
    'Browser',
    'control.checkout()',
    'Enroll a new order before payment.',
    'Creates a browser-bound request. The buyer checks the offer and saves the order in the wallet. After payment confirmation, the client requests a separate approval for browser access. Starting checkout again creates a new attempt.',
  ],
  [
    'Browser',
    'control.restore()',
    'Request a session for an existing purchase.',
    'The browser sends the SKU. The wallet selects an enrolled order and approves a fresh challenge. The control polls for the result. Awaiting this method only waits for the initial request. Use onChange for the final decision.',
  ],
  [
    'Browser',
    'control.resume()',
    'Continue a request or check a session.',
    'Retry the exchange in the same browser. A pending request can survive a same-tab reload when session storage is enabled. Without one, check its session cookie. A missing session returns the client to idle. Enable watchSession to recheck access when the tab becomes active and while visible. Store no session credentials in scripts. Resume cannot recover cleared cookies.',
  ],
  [
    'Browser',
    'control.finish(code)',
    'Complete the approval on the browser that requested it.',
    'When the phase is finishRequired, collect eight digits from the buyer. The wallet alone displays this code. Never persist or log it. A third wrong entry closes this attempt. If the response is lost, call resume() before retrying.',
  ],
  [
    'Browser',
    'control.cancel() · control.signOut()',
    'Cancel an attempt or close a session.',
    'Use cancel before grant. It cannot reverse a payment. Use signOut after grant to end this browser session at the issuer. Check the outcome before leaving a shared device.',
  ],
  [
    'Browser',
    'control.snapshot() · control.destroy()',
    'Read state or dispose of the component.',
    'snapshot returns the current view state. destroy stops polling and removes a mounted widget. Removing the widget does not end a remote session. Supply an AbortSignal as signal for automatic cleanup.',
  ],
  [
    'Browser',
    'control.simulate()',
    'Supply a sandbox payment after enrollment.',
    'Available only during pending checkout in sandbox mode. The issuer creates its own synthetic receipt and the browser starts a fresh access request. No funds move.',
  ],
  [
    'Issuer',
    'createIssuer(options)',
    'Create a merchant-owned SQLite issuer.',
    'Import from packages/issuer/index.mjs. Supply dbPath, origin, network, offers and reserveReceiver. Persistent ledgers use encryption. Set independent dbKey and finishKey buffers for operator-managed keys. Use a separate database per origin and network. walletOrigin allows the designated sandbox wallet. The optional now function returns Unix milliseconds. Keep the database outside the web root.',
  ],
  [
    'Issuer',
    'offers · reserveReceiver({ orderId, sku })',
    'Assign a unique destination to the bound order.',
    'Each offer has sku, title, amountZat as a positive decimal string, and durationDays as a positive integer or null. Use 1–96 letters, digits, underscores or hyphens for a unique SKU. The allocator returns a fresh receiver string synchronously. Sandbox uses sim_ followed by 32 lowercase hex digits. Testnet requires an independently validated shielded receiver. Never recycle an address.',
  ],
  [
    'Issuer',
    'issuer.handle(req, res)',
    'Mount the HTTP protocol on the merchant origin.',
    'Await this before other Node HTTP handlers. A true result means the issuer handled the request. A false result leaves the response to your server. Pass the exact configured Host and preserve Origin. Use the wire contract for browser and wallet endpoint schemas.',
  ],
  [
    'Issuer',
    'issuer.read(req, sku)',
    'Authorize a protected resource.',
    'Returns a current session or null. Check the resource’s own SKU independently of browser input. Serve protected content only after this succeeds. Set Cache-Control to private, no-store. Recheck each article, file and range request.',
  ],
  [
    'Issuer',
    'issuer.resolvePurchase(req, sku)',
    'Recover a specific license for the same product.',
    'Returns null or a live session and its merchant-private orderId. Use that reference only inside your server to look up the original license. Never accept a customer-supplied order ID as authority or serialize this entire result. The merchant runner demonstrates two independent buyers of the same SKU.',
  ],
  [
    'Issuer',
    'issuer.observe(event)',
    'Record one payment observation from your own scanner.',
    'The trusted merchant event carries orderId, receiver, network, pool, txid, outputIndex, amountZat, blockHeight, blockHash, tipHeight, synced and removed. Use a decimal string for zatoshis and 64 lowercase hex digits for each hash. The issuer can return confirmed, pending, duplicate or suspended, or an error code. The pilot checks three confirmations. Never expose this method as a public receipt endpoint.',
  ],
  [
    'Issuer',
    'issuer.setStatus(orderId, status)',
    'Withdraw access for this order.',
    'Use refund or revoked through a privileged merchant operation. Check ok or code on the returned object. This invalidates associated sessions. It does not transfer funds or remove downloaded files.',
  ],
  [
    'Issuer',
    'issuer.close()',
    'Release the database when the server stops.',
    'Finish handling requests before closing. Keep the ledger and receiver assignments across restarts. Losing the merchant records can prevent future restoration.',
  ],
]

const errors = [
  ['Browser','invalidFormat · invalidCode · attemptsExceeded','The code did not finish the request.','Keep all eight digits including initial zeros. Never use the six-digit comparison. Three incorrect attempts require a new request.'],

  [
    'Browser',
    'offline',
    'The outcome is uncertain.',
    'Reconnect and resume the existing request. Retry a failed sign-out explicitly. Never pay again based on a lost response.',
  ],
  [
    'Browser',
    'expired · replay',
    'This request can no longer complete.',
    'A challenge lasts two minutes. A paid right can still be valid. Start a fresh restore and compare the new code. Check the original payment status before retrying a checkout.',
  ],
  [
    'Browser',
    'declined',
    'The buyer refused the request.',
    'Leave the purchase intact. Start again only when the buyer requests it.',
  ],
  [
    'Browser',
    'denied · locked',
    'No access in this browser.',
    'Keep private details in the verified wallet. Use Restore for a saved order. Resume returns to idle when the session is locked.',
  ],
  [
    'Browser',
    'mismatch · badRequest',
    'The response or request did not match the integration.',
    'Check the exact merchant origin, SKU, network, operation and field types. Stop the flow on a mismatch.',
  ],
  [
    'Wallet',
    'pending · suspended',
    'Settlement has not been established.',
    'Wait for independent confirmation or reconciliation. An interrupted scan or chain correction needs a merchant check. Never treat the wallet’s activity entry as a receipt.',
  ],
  [
    'Wallet',
    'ended · refund · revoked',
    'The verified order cannot open a session.',
    'Explain the specific reason in the wallet. A new request cannot renew a pass or undo a refund. Do not reveal this detail to a browser that has no authority.',
  ],
  [
    'Observer',
    'unsynced · invalidObservation · unmatched',
    'The event cannot establish payment.',
    'Check synchronization, network, identities, receiver and output fields. Retain evidence privately and reconcile the original order.',
  ],
  [
    'Observer',
    'wrongAmount · latePayment · alreadySettled · receiptUsed',
    'This receipt needs reconciliation.',
    'Keep the existing entitlement and its original deadline. Review receipt identity, amount, invoice window and other outputs. Never issue a second grant or automatic refund.',
  ],
  [
    'Observer',
    'blockConflict · unknownBlock',
    'The block record is inconsistent.',
    'Reconcile with a synchronized source. Submit removals against the original block before applying replacement evidence. Check for suspended access.',
  ],
]

export function mountSdkDocs(root, route) {
  const failure = route === 'errors'
  const data = failure ? errors : methods
  const groups = ['All', ...new Set(data.map((row) => row[0]))]
  root.innerHTML = `<section class="po-ref">
    <h1>${failure ? 'Errors and retries' : 'SDK reference'}</h1>
    <p class="rf-lead">${
      failure
        ? 'Check the response in the right place. Only the wallet with a proven order key can ask about private purchase status.'
        : 'Run the browser module on your checkout origin and the issuer on your own server. Use the quickstart for a complete sandbox.'
    }</p>
    <div class="rf-tip">${icon(failure ? 'restore' : 'code', 22)}<div>
      <strong>${failure ? 'Recover the original attempt' : 'Browser and issuer SDK'}</strong>
      <p>${
        failure
          ? 'The session lasts up to 15 minutes. Resuming a lost response cannot extend it. A purchase has its own deadline.'
          : 'See the <a href="#quickstart">setup</a> and <a href="/docs/contract.md">wire contract</a>. The interactive demo uses a separate <a href="#model">offline model</a>.'
      }</p>
    </div></div>
    <div class="rf-filter"><label><input type="search" aria-label="Search reference" placeholder="${failure ? 'Find an error or symptom' : 'Find a method or option'}"></label>
      <div role="group" aria-label="Filter by role">${groups.map((g) => `<button data-filter="${g}">${g}</button>`).join('')}</div>
    </div>
    <div class="rf-list">${data
      .map(
        ([, signature, summary, detail], i) => `
      <details class="rf-entry" ${i === 0 ? 'open' : ''}>
        <summary><span><code>${signature}</code><span>${summary}</span></span>${icon('down')}</summary>
        <div class="rf-detail"><p>${detail}</p></div>
      </details>`,
      )
      .join('')}</div>
    <div class="rf-none" hidden>No match. <button>Show all results</button></div>
    <div class="rf-links"><a href="#${failure ? 'api' : 'errors'}">${failure ? 'SDK reference' : 'Errors and retries'}</a>
      <a href="#boundaries">Trust boundaries</a><a href="#integration">Two integrations</a></div>
    </section>`
  const input = root.querySelector('input')
  const filters = [...root.querySelectorAll('button[data-filter]')]
  const entries = [...root.querySelectorAll('.rf-entry')]
  const empty = root.querySelector('.rf-none')
  let selected = 'All'
  function update() {
    const terms = input.value.toLowerCase().trim().split(/\s+/)
    for (const button of filters)
      button.setAttribute('aria-pressed', String(selected === button.dataset.filter))
    const visible = entries.filter((entry, i) => {
      const words = data[i].join(' ').toLowerCase()
      entry.hidden =
        (selected !== 'All' && data[i][0] !== selected) || terms.some((t) => !words.includes(t))
      return !entry.hidden
    })
    if (visible.length === 1) visible[0].open = true
    empty.hidden = visible.length !== 0
  }
  for (const button of filters)
    button.onclick = () => {
      selected = button.dataset.filter
      update()
    }
  input.oninput = update
  empty.querySelector('button').onclick = () => {
    selected = 'All'
    input.value = ''
    update()
    input.focus()
  }
  update()
}
