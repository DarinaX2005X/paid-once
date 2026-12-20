import { createHolder, createIssuer, REQUEST_MS } from './examples/study.mjs'
import { restore } from './examples/restore.mjs'
import { icon } from './kit.mjs'

// Also exported verbatim to the downloaded example. No network or real payment.
export function runTrial(offer) {
  const day = 86_400_000
  let now = Date.UTC(2026, 10, 28, 12)
  const issuer = createIssuer(
    {
      ...offer,
      expiresAt: (paidAt) => (offer.days ? paidAt + offer.days * day : null),
      fulfill: () => ({ kind: 'access', resource: offer.sku }),
    },
    () => now,
  )

  const wallet = createHolder()
  const order = 'sample-order'
  if (offer.state === 'legacy') return { ok: false, code: 'notEnrolled' }
  issuer.enroll(order, wallet.identity)
  if (offer.state !== 'pending') {
    // The merchant independently confirms a payment in the real integration.
    issuer.observe(order, 'simulated-receipt')
    if (offer.state !== 'active') issuer.setStatus(order, offer.state)
  }

  now += offer.returnDay * day
  const freshBrowser = {}
  const result = restore(issuer, freshBrowser, (request) => {
    if (offer.response === 'decline') return null
    if (offer.response === 'timeout') now += REQUEST_MS
    return wallet.prove(request, order)
  })
  return result
}

export function trialSource(offer) {
  return `// Offline model. Run in site/ beside examples/.
import { createHolder, createIssuer, REQUEST_MS } from './examples/study.mjs'
import { restore } from './examples/restore.mjs'

const offer = ${JSON.stringify(offer, null, 2)}

console.log(runTrial(offer))

${runTrial.toString()}
`
}

const escape = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const highlight = (text) =>
  escape(text).replace(
    /\/\/[^\n]*|"(?:\\.|[^"\\])*"|'[^']*'|\b(?:import|from|let|return|if|const|function|null|false)\b/g,
    (token) =>
      `<span class="t-${token.startsWith('/') ? 'comment' : /^["']/.test(token) ? 'value' : 'key'}">${token}</span>`,
  )
const report = {
  notEnrolled: [
    'No saved purchase',
    'An older order has no key from checkout. A receipt alone cannot open it.',
  ],
  pending: [
    'Payment pending',
    'The issuer has no confirmed payment. Wait for confirmation before trying again.',
  ],
  refund: [
    'Refunded',
    'The publisher refunded this purchase. A valid wallet approval cannot reopen it.',
  ],
  revoked: ['Key revoked', 'The publisher withdrew access for this purchase key.'],
  ended: ['Access ended', 'The original term has elapsed. Restoring cannot start a new term.'],
  expired: [
    'Request expired',
    'The approval arrived after two minutes. Try again with a fresh request.',
  ],
  declined: ['Buyer declined', 'The wallet withheld approval. A new request requires a new decision.'],
}
const days = (n) => n + (n === 1 ? ' day' : ' days')

// An original folded ribbon on the publisher's ticket. No external preview service.
const fold = `<svg class="t-fold" viewBox="0 0 124 100" aria-hidden="true">
<defs>
<linearGradient id="trial-coral" x1="0" y1="0" x2=".6" y2="1"><stop stop-color="#ffec8c"/><stop offset="1" stop-color="#ff6d42"/></linearGradient>
<linearGradient id="trial-ink" x1=".2" y1=".15" x2=".8" y2=".9"><stop stop-color="#521fed"/><stop offset="1" stop-color="#c0a9ff"/></linearGradient>
</defs>
<path d="M4 10h40l39 79H43z" fill="url(#trial-coral)"/>
<path d="m44 10 39 79-14-28-26 28-7-14z" fill="#e94452"/>
<path d="M43 89 82 10h39L83 89Z" fill="url(#trial-ink)"/>
<path d="M82 10h39L68 39Z" fill="#8760ff"/>
<path d="M43 89 68 39l15 50Z" fill="#442ad4"/>
</svg>`

export function mountTrial(root) {
  root.innerHTML = `<section class="trial">
    <div class="heading">
      <h1>Try your own product</h1>
      <p>Run your rules through the issuer SDK. Each test uses fresh browser sessions, a test wallet, a simulated payment and automatic code entry. We never contact the domain you enter.</p>
    </div>
    <div class="t-lab">
      <form class="t-form" novalidate autocomplete="off">
        <h2>Your offer</h2>
        <div class="t-pair">
          <label>Product name<input name="title" value="Vector Pro" required maxlength="60"></label>
          <label>Product ID (SKU)<input name="sku" value="desktop-license" required maxlength="48" spellcheck="false"></label>
        </div>
        <label>Merchant domain<span class="t-domain"><span>https://</span><input name="domain" required maxlength="96" value="studio.example" autocapitalize="none" spellcheck="false"></span></label>
        <div class="t-pair">
          <label>Access<select name="rule"><option value="fixed">Fixed term</option><option value="forever">Permanent</option></select></label>
          <label data-term>Term in days<input name="days" type="number" min="1" max="36500" value="30" required></label>
        </div>
        <div class="t-pair">
          <label>Order at return<select name="state"><option value="active">Paid</option><option value="pending">Payment pending</option><option value="refund">Refunded</option><option value="revoked">Key revoked</option><option value="legacy">Before integration</option></select></label>
          <label>Days since checkout<input name="returnDay" type="number" min="0" max="36500" value="22" required></label>
        </div>
        <p class="t-guide" data-guide>Enroll a unique key in the wallet before payment. The merchant confirms the payment before granting access.</p>
      </form>
      <div class="t-preview">
        <div class="t-panel">
          <div class="t-header">${icon('window')}<span data-host></span></div>
          <div class="t-item">${fold}<div><h2 data-product></h2><p data-terms></p></div></div>
          <div class="ticket">
            <div class="terms"><strong data-state></strong><span data-substate></span></div>
            <button type="button" class="action" data-run></button>
          </div>
        </div>
        <div class="t-settings">
          <label>Wallet response
            <select name="decision"><option value="approve">Approve</option><option value="decline">Decline</option><option value="timeout">Time out</option></select>
          </label>
          <div class="t-result" role="status" aria-atomic="true"><strong data-outcome></strong><p data-detail></p></div>
        </div>
      </div>
    </div>
    <div class="t-export">
      <div>
        <h2>Run your own checkout</h2>
        <p>Save the offer next to package.json in the extracted <a href="/paid-once.zip" download>web SDK</a>. Use Node.js 22.15 or newer. One zatoshi is one hundred-millionth of a ZEC.</p>
        <label class="t-price">Price in zatoshis<input data-price type="text" value="125000" inputmode="numeric" maxlength="16" required></label>
        <p data-price-error role="status"></p>
        <button class="action" data-profile>${icon('download')}Save offer.json</button>
        <pre class="t-command">npm ci
npm run merchant -- offer.json</pre>
        <p>This starts an isolated checkout and browser test wallet on your computer. Each paid order gets its own license. The Android pilot trusts only its two configured issuers.</p>
      </div>
      <div class="t-source">
        <div><strong>offer.mjs</strong><button data-config>${icon('download', 16)}Save module</button></div>
        <pre tabindex="0" aria-label="SDK offer"><code data-sdk></code></pre>
      </div>
    </div>
    <div class="t-export">
      <div>
        <h2>Run your offline example</h2>
        <p>Download and extract the <a download href="/paid-once.zip">web SDK</a>. Save your file in <code>site/</code> alongside <code>examples/</code>. Run it from that folder with Node.js 22.15 or newer.</p>
        <code class="t-command">node my-offer.mjs</code>
        <button class="soft" data-save>${icon('download')}Save my-offer.mjs</button>
        <p>This local model uses synthetic approvals. Your service still needs a payment observer, storage and a protected resource handler.</p>
        <a href="#quickstart">Quickstart</a> · <a href="#model">Model methods</a>
      </div>
      <div class="t-source">
        <div><strong>my-offer.mjs</strong><button data-copy>${icon('copy', 16)}Copy code</button></div>
        <pre tabindex="0" aria-label="Runnable JavaScript"><code data-source></code></pre>
      </div>
    </div>
    <div class="t-links"><a href="#examples">Run SDK examples ${icon('arrow')}</a><a href="#wallet">Try the wallet ${icon('arrow')}</a></div>
  </section>`

  const $ = (selector) => root.querySelector(selector)
  const get = (key) => $('[data-' + key + ']')
  const form = $('.t-form')
  const fields = form.elements
  const decision = $('[name="decision"]')
  const text = (key, value) => {
    get(key).textContent = value
  }
  let offer,
    code,
    sdkCode,
    profile,
    runNumber = 0

  function configure() {
    const amountZat = get('price').value.trim()
    const validPrice = /^[1-9][0-9]{0,15}$/.test(amountZat) && BigInt(amountZat) <= 2100000000000000n
    const valid = validPrice && Boolean(code)
    get('price').setAttribute('aria-invalid', String(!validPrice))
    text(
      'price-error',
      validPrice ? '' : 'Enter a positive whole amount up to 2,100,000,000,000,000 zatoshis.',
    )
    get('config').disabled = get('profile').disabled = !valid
    if (!valid) {
      sdkCode = ''
      profile = null
      text('sdk', '// Complete the offer and price to export.')
      return
    }
    const { origin, title, sku, days: durationDays } = offer
    const config = { sku, title, amountZat, durationDays }
    profile = { origin, offer: config }
    sdkCode = `// Import from your server entry point.
// Supply dbPath, network and reserveReceiver separately.
export const origin = ${JSON.stringify(origin)}
export const offer = ${JSON.stringify(config, null, 2)}

// createIssuer({ ...options, origin, offers: [offer] })
// Use the same SKU with mountPaidOnce in the browser.
`
    get('sdk').innerHTML = highlight(sdkCode)
  }

  function refresh(result = null) {
    const fixed = fields.rule.value === 'fixed'
    get('term').hidden = !fixed
    fields.days.disabled = !fixed
    const host = fields.domain.value.trim().toLowerCase()
    const validHost = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host)
    const title = fields.title.value.trim()
    const sku = fields.sku.value.trim()
    fields.domain.setCustomValidity(
      validHost ? '' : 'Enter a hostname like studio.example without a protocol or path.',
    )
    fields.title.setCustomValidity(
      title && !/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/u.test(title)
        ? ''
        : 'Add a product name without control characters.',
    )
    fields.sku.setCustomValidity(
      /^[a-zA-Z0-9_-]+$/.test(sku)
        ? ''
        : 'Use letters, digits, hyphens or underscores for the product ID.',
    )
    const state = fields.state.value
    const legacy = state === 'legacy'
    decision.disabled = legacy
    const error = Array.from(fields).find((el) => !el.disabled && !el.validity.valid)
    const valid = !error
    for (const field of fields) field.setAttribute('aria-invalid', String(!field.validity.valid))
    offer = {
      origin: 'https://' + host,
      title,
      sku,
      days: fixed ? fields.days.valueAsNumber : null,
      state,
      returnDay: fields.returnDay.valueAsNumber,
      response: legacy ? null : decision.value,
    }
    code = valid ? trialSource(offer) : ''
    configure()
    text('host', validHost ? host : 'Merchant site')
    text('product', title || 'Your product')
    text(
      'terms',
      !fixed
        ? 'Permanent access'
        : fields.days.validity.valid
          ? days(offer.days) + ' of access'
          : 'Fixed term',
    )
    text(
      'guide',
      legacy
        ? 'This order predates the integration. The wallet never saved a key for it.'
        : 'Enroll a unique key in the wallet before payment. The merchant confirms the payment before granting access.',
    )
    text(
      'state',
      result?.status === 'granted' ? 'Access restored' : result ? 'Access unavailable' : 'New browser',
    )
    const remaining = result?.daysLeft == null ? 'Permanent access' : days(result.daysLeft) + ' left'
    text(
      'substate',
      result?.status === 'granted'
        ? remaining
        : result
          ? 'No session opened'
          : fields.returnDay.validity.valid
            ? offer.returnDay
              ? days(offer.returnDay) + ' later'
              : 'Checkout day'
            : 'No session',
    )
    get('run').innerHTML = icon('restore') + (result ? 'Run again' : 'Restore purchase')
    get('source').innerHTML = code ? highlight(code) : '// Complete the offer to generate your example.'
    get('save').disabled = get('copy').disabled = !valid
    get('run').disabled = !profile
    let summary = [
      'Ready to test',
      'Select Restore purchase to run this offer against the simulated wallet.',
    ]
    if (!valid)
      summary = [
        'Check your offer',
        {
          days: 'Set the term to a whole number from 1 to 36,500 days.',
          returnDay: 'Enter a whole number from 0 to 36,500 days since checkout.',
        }[error.name] ?? error.validationMessage,
      ]
    if (valid && !profile) summary = ['Check the price', 'Enter a valid number of zatoshis below.']
    if (result) {
      const granted = result.status === 'granted'
      if (granted && result.resourceStatus === 200 && result.deadlinePreserved) {
        summary = [
          'HTTP 200 · Session granted',
          'The issuer opened access for this browser. The original terms stayed unchanged.',
        ]
      } else if (!granted && result.resourceStatus === 403 && report[result.status]) {
        const [title, detail] = report[result.status]
        summary = ['HTTP 403 · ' + title, detail]
      } else summary = ['Check unavailable', 'Retry the local issuer or restart the SDK server.']
    }
    text('outcome', summary[0])
    text('detail', summary[1])
    $('.t-result').dataset.verdict =
      !profile || (result && result.status !== 'granted') ? 'closed' : result ? 'open' : 'ready'
    $('[data-state]').parentElement.classList.toggle('t-granted', result?.status === 'granted')
    get('copy').innerHTML = icon('copy', 16) + 'Copy code'
  }

  form.oninput =
    decision.onchange =
    get('price').oninput =
      () => {
        runNumber++
        refresh()
      }
  form.onsubmit = (e) => {
    e.preventDefault()
    get('run').click()
  }
  get('run').onclick = async () => {
    if (!profile || get('run').disabled) return
    const version = ++runNumber
    get('run').disabled = true
    text('outcome', 'Checking the merchant')
    text('detail', 'Waiting for a protected response.')
    try {
      const response = await fetch('/lab/verify', {
        method: 'POST',
        mode: 'same-origin',
        cache: 'no-store',
        redirect: 'error',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profile,
          state: offer.state,
          decision: offer.response ?? 'approve',
          returnDay: offer.returnDay,
        }),
        signal: AbortSignal.timeout(12000),
      })
      if (!response.ok) throw Error('Issuer unavailable')
      const result = await response.json()
      if (version === runNumber) refresh(result)
    } catch {
      if (version === runNumber) refresh({ status: 'unavailable' })
    }
  }
  function saveFile(code, name) {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))
    link.download = name
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 2000)
  }
  get('save').onclick = () => saveFile(code, 'my-offer.mjs')
  get('config').onclick = () => saveFile(sdkCode, 'offer.mjs')
  get('profile').onclick = () => saveFile(JSON.stringify(profile, null, 2) + '\n', 'offer.json')
  get('copy').onclick = async () => {
    const button = get('copy')
    const source = code
    try {
      await navigator.clipboard.writeText(source)
      if (source === code) button.innerHTML = icon('check', 16) + 'Copied'
    } catch {
      document.getSelection()?.selectAllChildren(get('source'))
      button.textContent = 'Copy selection manually'
    }
  }
  refresh()
}
