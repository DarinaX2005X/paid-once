import { mountSdkDocs } from './sdk-docs.mjs'
import { icon } from './kit.mjs'
import { createHolder, createIssuer, REQUEST_MS, SESSION_MS } from './examples/study.mjs'
import { restore } from './examples/restore.mjs'
import { folio } from './examples/folio.mjs'
import { fieldwork } from './examples/fieldwork.mjs'

// Each example runs in a fresh issuer. Its source also powers the downloadable-kit snippets.
function setup() {
  const clock = { now: Date.UTC(2026, 10, 28, 12) }
  const issuer = createIssuer(folio, () => clock.now)
  const wallet = createHolder()
  const browser = {}
  const order = 'order-47'
  const approve = request => wallet.prove(request, order)
  issuer.enroll(order, wallet.identity)
  issuer.observe(order, 'matched-output')
  clock.now += 22 * 86_400_000
  return { issuer, wallet, browser, order, approve, clock }
}

const methods = [
  ['Restore', 'restore(issuer, browser, askWallet)', 'Run the flow with simulated code entry.',
    'Import this helper from restore.mjs. It asks for a proof, cancels on a falsy answer and simulates typing the wallet’s eight-digit finish code in the original browser. In this example, approve stands in for a buyer who said yes.',
    'granted with access, expiresAt and sessionUntil, or the failure from cancel, accept or claim.',
    ({ issuer, browser, approve }) => {
      return restore(issuer, browser, approve)
    }],
  ['Setup', 'createIssuer(adapter, now = Date.now)', 'Create a merchant with one offer.',
    'Supply an adapter with origin, sku, title, expiresAt(paidAt) and fulfill({ expiresAt, now }). Return null for a permanent right or an absolute deadline in milliseconds. Keep fulfill safe to repeat. The optional clock returns Unix milliseconds.',
    'An issuer with its own order, request and session records. This example lists its methods.',
    () => {
      const publisher = createIssuer(folio)
      return Object.keys(publisher)
    }],
  ['Setup', 'createHolder()', 'Create one local wallet credential.',
    'Use a separate holder per order. Object identity represents a key in this model. It cannot be restored from JSON or moved between processes.',
    'A holder with an opaque identity and a prove function. This example lists its members.',
    () => {
      const holder = createHolder()
      return Object.keys(holder)
    }],
  ['Checkout', 'issuer.enroll(orderId, identity)', 'Bind a wallet before collecting payment.',
    'Provide a new merchant order ID and the holder’s identity. Retrying the same binding is safe. A second holder cannot replace the first one.',
    'enrolled on success. A missing identity or order returns missingKey. A conflicting identity returns alreadyBound.',
    ({ issuer }) => {
      const holder = createHolder()
      return issuer.enroll('new-order', holder.identity)
    }],
  ['Checkout', 'issuer.observe(orderId, receiptId)', 'Activate the original terms once.',
    'Use a unique label for an independently matched output in this fixture. This call trusts its input completely. A real merchant would restrict it to its own payment observer.',
    'confirmed or duplicate, both with expiresAt. Other outcomes are unmatched, receiptUsed and alreadySettled.',
    ({ issuer }) => {
      issuer.enroll('new-order', createHolder().identity)
      return issuer.observe('new-order', 'new-output')
    }],
  ['Restore', 'issuer.request(browser)', 'Ask for one offer in this browser.',
    'Pass an object representing the browser. A new request replaces the prior attempt in that browser. Reuse this exact request object in the wallet. Passing a missing or non-object browser throws TypeError.',
    'A frozen request containing origin, sku, requestId, matchCode and expiresAt. This deadline is two minutes from issue.',
    ({ issuer, browser }) => {
      return issuer.request(browser)
    }],
  ['Restore', 'wallet.prove(request, orderId)', 'Represent consent for one saved order.',
    'Call only after the buyer checks the domain, product and matching code. The wallet selects its own order locally. The proof here is an object used for testing. The issuer checks it on accept.',
    'A frozen proof that refers to this exact request and order. Keep it on the wallet-to-issuer path.',
    ({ issuer, browser, wallet, order }) => {
      const request = issuer.request(browser)
      return wallet.prove(request, order)
    }],
  ['Restore', 'issuer.accept(proof)', 'Verify approval and current purchase terms.',
    'Use the wallet proof once. This closes the request to further approvals. The original browser still needs to claim access. A late reply or a proof from a different merchant cannot open a session.',
    'approved with a private finishCode for the wallet, or a failure. The visible example omits that code. Only the verified wallet should see private order details.',
    ({ issuer, browser, approve }) => {
      const request = issuer.request(browser)
      const { finishCode, ...result } = issuer.accept(approve(request))
      return result
    }],
  ['Restore', 'issuer.cancel(requestId, browser)', 'Decline without changing the purchase.',
    'Use the initiating browser and an open request. A refusal returns a negative result by design. Leave the purchase available for a future attempt.',
    'declined with ok set to false. A mismatched browser returns wrongBrowser. A closed request returns replay.',
    ({ issuer, browser }) => {
      const { requestId } = issuer.request(browser)
      return issuer.cancel(requestId, browser)
    }],
  ['Session', 'issuer.claim(requestId, browser, finishCode)', 'Open or resume the approved session.',
    'Enter the eight digits shown only in the wallet on your own original browser. Three incorrect attempts close the request. If the reply is lost, retry the same claim before the two-minute request deadline. The original session end stays fixed. Access lasts up to 15 minutes and cannot outlive the purchase.',
    'granted with access, expiresAt and sessionUntil. Otherwise expect wrongBrowser, locked, expired, replay or a current rights failure.',
    ({ issuer, browser, approve }) => {
      const request = issuer.request(browser)
      const walletReply = issuer.accept(approve(request))
      // Simulate the user entering the finish code.
      return issuer.claim(request.requestId, browser, walletReply.finishCode)
    }],
  ['Session', 'issuer.read(browser)', 'Check access before serving each resource.',
    'Use the browser object that claimed access. The issuer rechecks the original grant and session before calling the adapter. Serve protected bytes only after a successful result.',
    'granted with the adapter’s access descriptor and deadlines, or locked, sessionExpired, ended, refund or revoked.',
    ({ issuer, browser, approve }) => {
      restore(issuer, browser, approve)
      return issuer.read(browser)
    }],
  ['Session', 'issuer.endSession(browser)', 'Sign out on this browser only.',
    'Closes the latest attempt and clears the active session for this browser. Other browsers and the underlying entitlement remain unchanged.',
    'signedOut. A new read in this browser returns locked.',
    ({ issuer, browser, approve }) => {
      restore(issuer, browser, approve)
      return issuer.endSession(browser)
    }],
  ['Session', 'issuer.setStatus(orderId, status)', 'Withdraw access at the issuer.',
    'Use refund or revoked on an active order. Both stop later reads, even in open sessions. This is a merchant policy change in the fixture. It moves no money and cannot recall a saved file.',
    'refund or revoked with ok set to true for a successful change. A later read returns the same code with ok set to false. An unsupported change returns invalidChange.',
    ({ issuer, order }) => {
      return issuer.setStatus(order, 'revoked')
    }]
]

const failures = [
  ['Retry', 'finishRequired', 'The wallet approved, but access is still locked.', 'Enter the eight-digit finish code from the wallet at the exact merchant domain on your own screen.', 'claim',
    ({ issuer, browser, approve }) => {
      const request = issuer.request(browser)
      issuer.accept(approve(request))
      return issuer.claim(request.requestId, browser)
    }],
  ['Retry', 'invalidCode', 'The finish code did not match.', 'Check the eight digits on the wallet. The six comparison digits cannot open the purchase.', 'claim',
    ({ issuer, browser, approve }) => {
      const request = issuer.request(browser)
      const walletReply = issuer.accept(approve(request))
      const mistyped = walletReply.finishCode === '00000000' ? '11111111' : '00000000'
      return issuer.claim(request.requestId, browser, mistyped)
    }],
  ['Retry', 'attemptsExceeded', 'Three incorrect codes closed the request.', 'Start again in the original service. The purchase is unchanged.', 'claim',
    ({ issuer, browser, approve }) => {
      const request = issuer.request(browser)
      const walletReply = issuer.accept(approve(request))
      const mistyped = walletReply.finishCode === '00000000' ? '11111111' : '00000000'
      issuer.claim(request.requestId, browser, mistyped)
      issuer.claim(request.requestId, browser, mistyped)
      return issuer.claim(request.requestId, browser, mistyped)
    }],
  ['Retry', 'expired', 'The two-minute request window closed.', 'Start a new request and ask for approval again. Keep the existing order and end date.', 'accept, claim',
    ({ issuer, browser, clock, approve }) => {
      const request = issuer.request(browser)
      clock.now += REQUEST_MS
      const { finishCode, ...result } = issuer.accept(approve(request))
      return result
    }],
  ['Retry', 'locked', 'The browser has no usable session.', 'If approval is pending, wait for it before claiming. After sign-out or cancellation, start a fresh restore.', 'read, claim',
    ({ issuer, browser }) => {
      return issuer.read(browser)
    }],
  ['Retry', 'sessionExpired', 'The session ended while the purchase is still active.', 'Ask for a fresh approval. The buyer owes nothing for restoring a valid purchase.', 'read',
    ({ issuer, browser, clock, approve }) => {
      restore(issuer, browser, approve)
      clock.now += SESSION_MS
      return issuer.read(browser)
    }],
  ['Retry', 'pending', 'The order is waiting for payment confirmation.', 'Wait for the merchant observer to reconcile the first payment. Then ask for fresh approval. Never send another payment automatically.', 'accept',
    ({ issuer, browser }) => {
      const other = createHolder()
      issuer.enroll('waiting', other.identity)
      return issuer.accept(other.prove(issuer.request(browser), 'waiting'))
    }],
  ['Stop', 'declined', 'The buyer declined this request.', 'Close the prompt and leave the purchase intact. Let the buyer decide when to start another request.', 'cancel, restore',
    ({ issuer, browser }) => {
      return restore(issuer, browser, () => null)
    }],
  ['Stop', 'ended', 'The original purchase term has elapsed.', 'Show the original end date in the wallet. Keep any new purchase flow separate.', 'accept, claim, read',
    ({ issuer, browser, clock, approve }) => {
      clock.now += 8 * 86_400_000
      return restore(issuer, browser, approve)
    }],
  ['Stop', 'refund', 'The merchant recorded a refund.', 'Deny further reads. In a verified wallet explain the refund. Keep the unverified browser message generic.', 'accept, claim, read',
    ({ issuer, browser, order, approve }) => {
      issuer.setStatus(order, 'refund')
      return restore(issuer, browser, approve)
    }],
  ['Stop', 'revoked', 'The merchant withdrew access.', 'Stop claims and future reads. Route a disputed revocation to the merchant. Do not silently enroll a replacement key.', 'accept, claim, read',
    ({ issuer, browser, order, approve }) => {
      restore(issuer, browser, approve)
      issuer.setStatus(order, 'revoked')
      return issuer.read(browser)
    }],
  ['Verify', 'wrongIssuer', 'The request belongs to another merchant.', 'Stop. Check the exact origin against the wallet’s local trust configuration before making any network call. This example tests the issuer’s independent check.', 'accept',
    ({ issuer, browser, approve }) => {
      const foreign = createIssuer(fieldwork)
      return issuer.accept(approve(foreign.request(browser)))
    }],
  ['Verify', 'wrongBrowser', 'The browser or request ID does not match.', 'Resume on the original browser. If that browser is gone, initiate a new request from the new one.', 'claim, cancel',
    ({ issuer, browser, approve }) => {
      const request = issuer.request(browser)
      issuer.accept(approve(request))
      return issuer.claim(request.requestId, {})
    }],
  ['Verify', 'missingKey', 'The correct order or holder is unavailable.', 'Check the order ID and original wallet profile. A copied receipt, seed or viewing key cannot substitute for the enrolled authority.', 'enroll, accept',
    ({ issuer, browser, order }) => {
      const other = createHolder()
      return issuer.accept(other.prove(issuer.request(browser), order))
    }],
  ['Verify', 'invalidProof', 'The proof or request object is unrecognized.', 'Reject it. Preserve exact object identity in the local model. A real wallet would sign a fresh challenge.', 'accept',
    ({ issuer }) => {
      return issuer.accept({})
    }],
  ['Verify', 'replay', 'This approval has already been used or closed.', 'Discard the repeated approval. If the browser missed a successful response, retry the original claim while valid.', 'accept, cancel, claim',
    ({ issuer, browser, approve }) => {
      const proof = approve(issuer.request(browser))
      issuer.accept(proof)
      return issuer.accept(proof)
    }],
  ['Reconcile', 'duplicate', 'The same receipt reached the same order again.', 'Treat this as success with ok set to true. Reuse the original term. Do not issue another credit.', 'observe',
    ({ issuer, order }) => {
      return issuer.observe(order, 'matched-output')
    }],
  ['Reconcile', 'alreadyBound', 'A different holder already owns this binding.', 'Stop before payment. Verify the original binding or restart checkout with a fresh unpaid order.', 'enroll',
    ({ issuer, order }) => {
      return issuer.enroll(order, createHolder().identity)
    }],
  ['Reconcile', 'unmatched', 'The order or receipt label is missing.', 'Check the merchant’s order mapping and observer evidence before activation.', 'observe',
    ({ issuer }) => {
      return issuer.observe('unknown', 'other-output')
    }],
  ['Reconcile', 'receiptUsed', 'Another order already used this receipt.', 'Quarantine the mismatched event. Reconcile it against the original order without granting a second right.', 'observe',
    ({ issuer }) => {
      issuer.enroll('different', createHolder().identity)
      return issuer.observe('different', 'matched-output')
    }],
  ['Reconcile', 'alreadySettled', 'A new receipt arrived for a settled order.', 'Preserve evidence of the additional payment and review it separately. Avoid overwriting the original term.', 'observe',
    ({ issuer, order }) => {
      return issuer.observe(order, 'extra-output')
    }],
  ['Reconcile', 'invalidChange', 'The order or requested status change is invalid.', 'Check that the stored order is active and that the requested status is refund or revoked.', 'setStatus',
    ({ issuer, order }) => {
      return issuer.setStatus(order, 'pending')
    }]
]

const escape = text => text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const syntax = text => escape(text).replace(/('[^'\n]*'|"[^"\n]*")|(\b(?:return|const|let|import|from|function|true|false|null)\b)|(\b[\w]+)(?=\()|(\b[\d_]+\b)/g,
  (s, quote, word, method) => `<span class="rf-${quote ? 'string' : word ? 'keyword' : method ? 'method' : 'number'}">${s}</span>`)

const imports = `import { createHolder, createIssuer, REQUEST_MS, SESSION_MS } from './examples/study.mjs'
import { restore } from './examples/restore.mjs'
import { folio } from './examples/folio.mjs'
import { fieldwork } from './examples/fieldwork.mjs'`
const script = example => `${imports}

${setup}

const example = ${example}
console.log(example(setup()))`

const lens = '<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>'
const linkIcon = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m9 15 6-6M8 10l-3 3a4.2 4.2 0 0 0 6 6l3-3m-4-8 3-3a4.2 4.2 0 0 1 6 6l-3 3"/></svg>'
const next = (ref, text) => `<a class="rf-next" href="#${ref}">${text}${icon('arrow',17)}</a>`
const idOf = row => row[1].split('(')[0].split('.').at(-1)
const refURL = (type, id) => `?ref=${id}#${type}`
function bodyOf(example) {
  const lines = example.toString().split('\n').slice(1,-1)
  const indent = Math.min(...lines.filter(l => l.trim()).map(l => l.search(/\S/)))
  return lines.map(l => l.slice(indent)).join('\n')
}

function entry(data, route, open) {
  const [group, signature, summary, description, result, example] = data
  const id = idOf(data)
  const errors = route === 'model-errors'
  const other = errors
    ? result.split(', ').map(m => `<a href="${refURL('model', m)}">${m}()</a>`).join(' · ')
    : result
  return `<details class="rf-entry" id="ref-${id}" ${open ? 'open' : ''}>
    <summary><span><code>${escape(signature)}</code><span>${summary}</span></span>${icon('down')}</summary>
    <div class="rf-detail">
      <p>${description}</p>
      <p><strong>${errors ? 'Reported by' : 'Returns'}</strong> ${other}</p>
      <div class="rf-source">
        <div class="rf-tools">
          <button class="rf-run" data-ref="run">${icon('play',15)}Run example</button>
          <button data-ref="expand" aria-pressed="false">Show setup</button>
          <button data-ref="copy" aria-label="Copy complete example for ${id}">${icon('copy',16)}Copy</button>
        </div>
        <pre><code>${syntax(bodyOf(example))}</code></pre>
        <div class="rf-result" aria-live="polite"></div>
      </div>
      <div class="rf-caption">
        <a href="examples/${id === 'restore' ? 'restore' : 'study'}.mjs" download>Download ${id === 'restore' ? 'restore' : 'study'}.mjs</a>
        <button data-ref="link">${linkIcon}Copy link</button>
      </div>
    </div>
  </details>`
}

function reference(root, route) {
  const errors = route === 'model-errors'
  const rows = errors ? failures : methods
  const groupNames = ['All', ...new Set(rows.map(([group]) => group))]
  const url = new URL(location.href)
  const focus = rows.find(row => url.searchParams.get('ref') === idOf(row))
  if (url.searchParams.has('ref')) {
    url.searchParams.delete('ref')
    history.replaceState(history.state, '', url)
  }
  const heading = errors ? 'Model outcomes' : 'Model methods'
  const lead = errors
    ? 'Match a result to the next safe action. Check both <code>ok</code> and <code>code</code>. Some repeat events succeed without changing the purchase.'
    : 'These functions power the interactive demo and offline trials. For an integrated service use the <a href="#api">SDK reference</a>.'
  root.innerHTML = `<div class="po-ref">
    <h1>${heading}</h1><p class="rf-lead">${lead}</p>
    <div class="rf-tip">${icon(errors ? 'restore' : 'code',23)}<div>
      ${errors
        ? '<strong>Connection lost after approval?</strong><p>Reconnect in the same browser before the request expires. If <a href="?ref=claim#model">claim()</a> returns finishRequired, enter the wallet code there. If the publisher is offline, wait. Neither case calls for another payment.</p>'
        : '<strong>Local JavaScript only</strong><p>Save a full example as a .mjs file inside <code>site/</code> in the <a href="/paid-once.zip" download>web SDK archive</a>. Run it with Node.js 22.15 or newer. No wallet is connected.</p>'}
    </div></div>
    <div class="rf-filter">
      <label>${lens}<input type="search" autocomplete="off" aria-label="Search ${errors ? 'results' : 'methods'}" placeholder="${errors ? 'Find a code or symptom' : 'Find a method or parameter'}"></label>
      <div role="group" aria-label="Filter by ${errors ? 'response' : 'stage'}">
        ${groupNames.map((g,i) => `<button data-filter="${g}" aria-pressed="${!i}">${g}</button>`).join('')}
      </div>
    </div>
    <div class="rf-list">${rows.map((item,i)=>entry(item, route, focus ? item===focus : i===0)).join('')}</div>
    <div class="rf-none" hidden>No match in this filter. <button data-ref="reset">Show all</button></div>
    <span class="sr" role="status"></span>
    <p class="rf-foot">${errors
      ? 'These outcomes belong to the local model. In a deployed service, show order details only to a verified wallet. Keep the unauthenticated browser response generic.'
      : 'Times are UTC milliseconds. The sample starts 22 days into a 30-day pass. Each run gets an isolated merchant, browser and wallet. The object references in this model stay in memory.'}</p>
    <div class="rf-links">${next(errors ? 'boundaries' : 'model-errors', errors ? 'Integration boundaries' : 'Model outcomes')}${next('trial','Try your own offer')}</div>
  </div>`

  const wrap = root.querySelector('.po-ref')
  const filter = wrap.querySelector('input')
  const buttons = [...wrap.querySelectorAll('[data-filter]')]
  const entries = [...wrap.querySelectorAll('details')]
  const status = wrap.querySelector('[role="status"]')
  let selected = 'All'
  function update() {
    const search = filter.value.trim().toLowerCase().split(/\s+/)
    let matches = 0
    for (const b of buttons) b.setAttribute('aria-pressed', b.dataset.filter === selected)
    entries.forEach((el,i) => {
      const row = rows[i]
      const text = row.slice(0,5).join(' ').toLowerCase()
      el.hidden = !(selected === 'All' || selected === row[0]) || !search.every(term => text.includes(term))
      if (!el.hidden) matches++
    })
    if (matches === 1) entries.find(el=>!el.hidden).open = true
    wrap.querySelector('.rf-none').hidden = matches > 0
    status.textContent = matches + (matches === 1 ? ' match' : ' matches')
  }
  filter.addEventListener('input', update)
  wrap.addEventListener('click', async event => {
    const b = event.target.closest('button')
    if (!b) return
    if (b.dataset.filter) {
      selected = b.dataset.filter
      update()
      return
    }
    const action = b.dataset.ref
    if (action === 'reset') {
      filter.value = ''
      selected = 'All'
      update()
      filter.focus()
      return
    }
    const el = b.closest('details')
    const row = rows[entries.indexOf(el)]
    if (!row) return
    const example = row[5]
    const code = el.querySelector('pre code')
    if (action === 'run') {
      const outcome = example(setup())
      el.querySelector('.rf-result').innerHTML = `<strong>Local result</strong><pre><code>${syntax(JSON.stringify(outcome, null, 2))}</code></pre>`
      b.innerHTML = icon('restore',15) + 'Run again'
    }
    if (action === 'expand') {
      const expand = b.getAttribute('aria-pressed') === 'false'
      b.setAttribute('aria-pressed', expand)
      b.textContent = expand ? 'Hide setup' : 'Show setup'
      code.innerHTML = syntax(expand ? script(example) : bodyOf(example))
    }
    if (action === 'copy' || action === 'link') {
      const old = b.innerHTML
      const source = action === 'link' ? new URL(refURL(route, idOf(row)), location.href).href : script(example)
      b.disabled = true
      try {
        await navigator.clipboard.writeText(source)
        b.innerHTML = icon('check',16) + 'Copied'
        status.textContent = action === 'link' ? 'Link copied' : 'Complete example copied'
      } catch {
        const field = document.createElement('textarea')
        field.value = source
        field.setAttribute('aria-label','Copy manually')
        field.readOnly = true
        el.querySelector('textarea')?.remove()
        el.querySelector('.rf-caption').after(field)
        field.select()
        status.textContent = 'Select and copy the text below'
      }
      setTimeout(() => { b.innerHTML = old; b.disabled = false }, 1500)
    }
  })
  if (focus) requestAnimationFrame(()=>wrap.querySelector('#ref-'+idOf(focus))?.scrollIntoView({ block:'start' }))
}

const roles = {
  Merchant: ['window','Your service controls access',
    'Define the offer, original term and resource. Supply a confirmed payment event and check the result before each protected read.',
    'Run an independent receiving wallet or trusted observer. Verify network, receiver, shielded output, amount and confirmations. Keep an order ledger, reconcile duplicates and chain corrections, and enforce expiry or revocation at delivery.',
    'Its own order, receipt, approved return and session. The merchant can recognize repeat visits, observe connection timing and deny access.'],
  Wallet: ['wallet','The buyer chooses one purchase',
    'A holder object represents the enrolled key. The trial simulates saving an order and approving or declining a specific browser request.',
    'Bind a fresh Android Keystore key to each order before payment. Verify the saved binding, network and destination before the normal send. For restore, check the exact origin locally and approve only the chosen order with fresh authentication.',
    'The buyer’s local purchase list, key references and the temporary finish code after approval. Only the selected order goes to its merchant. Losing the enrolled phone or key can prevent recovery.'],
  SDK: ['code','The same contract connects each service',
    'The issuer checks object identity, expiry, current terms and the initiating browser. Each call runs in one process with a synthetic clock in the examples.',
    'The Node issuer stores orders in SQLite, verifies signed approvals and binds a session to the requesting browser. Each merchant has its own database and origin. There is no shared purchase directory.',
    'Only the records available to the merchant running the library. A shared library must never require a shared customer identifier.'],
  Browser: ['scan','A session belongs to one browser',
    'A fresh object starts without access. A request has a comparison code and a two-minute deadline. Type the eight-digit wallet code on your own screen. A successful claim opens up to 15 minutes of access within the original term.',
    'The SDK talks only to the merchant origin. The issuer checks cookies and current rights on every protected read. Use HTTPS outside loopback. Remote sign-out requires a signed wallet request and an issuer response.',
    'The requested product, comparison code and authorized resource. The buyer enters a finish code. No private wallet key, proof or order history. A shared browser profile can still expose an active session.']
}

function boundaries(root) {
  root.innerHTML = `<div class="po-ref">
    <h1>Integration boundaries</h1>
    <p class="rf-lead">Restore works for purchases enrolled at checkout by a participating service. The buyer needs the saved wallet key and the merchant needs to be available.</p>
    <div class="rf-role-switch" role="group" aria-label="Choose a participant">
      ${Object.entries(roles).map(([name,[symbol]]) => `<button data-role="${name}" aria-pressed="false">${icon(symbol,19)}${name}</button>`).join('')}
    </div>
    <section class="rf-role" aria-live="polite"></section>
    <h2>Before you ship</h2>
    <div class="rf-notes">
      <section><h3>Bind before payment</h3><p>Reserve a unique shielded destination for the enrolled order. A copied transaction ID, address or memo cannot establish ownership. The normal send still needs separate approval.</p></section>
      <section><h3>Check the initiating screen</h3><p>Compare the exact domain, product and code on a request you started. Someone can forward a genuine live code. Never share your finish code or type it into a relayed page. A phisher can forward both steps.</p></section>
      <section><h3>Protect the original term</h3><p>Store the deadline once. Recheck refunds, revocation and expiry at claim and on each read. You can stop future downloads. You cannot recall copies already saved.</p></section>
      <section><h3>Explain what can be lost</h3><p>Replacing a browser is in scope. Losing the wallet is different. A seed or viewing key cannot recreate this separate application key. Plan a merchant support policy before launch.</p></section>
    </div>
    <h2>Implementation notes</h2>
    <p class="rf-foot">Compare the merchant protocol, Android setup and security limits. The bundled sandbox simulates settlement.</p>
    <div class="rf-files">${[['contract','Wire format and payment matching'],['android','Android wallet'],['security','Security and privacy'],['testing','Tests and evidence']].map(([file,title])=>`<a href="/docs/${file}.md">${title}${icon('right',16)}</a>`).join('')}</div>
    <div class="rf-links">${next('wallet','Explore the wallet') }${next('integration','Compare the two services')}</div>
  </div>`
  const controls = root.querySelectorAll('[data-role]')
  function show(role) {
    for (const control of controls) control.setAttribute('aria-pressed',control.dataset.role===role)
    const [,title,today,planned,visible] = roles[role]
    root.querySelector('.rf-role').innerHTML = `<h2>${title}</h2>
      <dl><dt>Local model</dt><dd>${today}</dd><dt>Merchant integration</dt><dd>${planned}</dd><dt>What it sees</dt><dd>${visible}</dd></dl>`
  }
  for (const control of controls) control.addEventListener('click',()=>show(control.dataset.role))
  show('Merchant')
}

export function mountReference(root, route) {
  if (route === 'api' || route === 'errors') mountSdkDocs(root, route)
  else if (route === 'boundaries') boundaries(root)
  else reference(root, route)
}
