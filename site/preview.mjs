import { checkout } from './examples/quickstart.mjs'
import { icon, codeTag, finishForm, groupCode } from './kit.mjs'

const cuts = `<svg aria-hidden="true" width="44" height="44" viewBox="0 0 44 44" fill="none" stroke="currentColor" stroke-width="3"><rect x="5" y="6" width="34" height="32" rx="8"/><path d="m10 17 6 5-6 5M20 27h11"/></svg>`
const markup = `<div class="po-machine"><div class="po-stack">
 <div class="po-back"></div><div class="po-middle"></div>
 <div class="po-ticket">
 <div class="po-crown"><div class="po-etch"></div><div class="po-crown-row">${cuts}<strong>Atlas Pro</strong></div><span>Software license</span>
 <svg class="po-emblem" viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="9" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M19 43a32 32 0 1 1 4 26M19 19v24h24"/><path d="m39 53 9 9 16-19"/></svg>
 </div>
 <div class="po-output" aria-live="polite"></div>
 </div></div>
 <div class="po-ops"><span>${icon('window', 16)} Local simulation</span><button type="button" data-preview="view">${icon('code', 17)} View code</button></div></div>`
export function attachPreview(host) {
  const { issuer, wallet, order } = checkout()
  host.innerHTML = markup
  let browser = {},
    request,
    finishCode,
    attempts = 3,
    timer,
    code = false,
    p = 'locked'
  const out = host.querySelector('.po-output')
  const doAction = (id, label, glyph = '') =>
    `<button class="po-test-${id}" data-preview="${id}">${glyph ? icon(glyph) : ''}${label}</button>`
  const sample = `<pre><code>// In-memory model only\n<em>const</em> request = issuer.request(browser)
// After explicit wallet approval\n<em>const</em> proof = wallet.prove(request, order)
<em>const</em> result = issuer.accept(proof)
<em>if</em> (result.ok) {
  // Buyer types the eight digits from the wallet
  issuer.claim(request.requestId, browser, enteredCode)
}</code></pre>`
  function show() {
    host.querySelector('.po-machine').dataset.mode = p
    if (code)
      out.innerHTML = `<div class="po-demo-code">${sample}<a href="#model">Explore the model ${icon('arrow', 16)}</a></div>`
    else if (p === 'review')
      out.innerHTML = `<div class="po-match"><div><strong>New browser</strong><span>atlas.example</span></div>${codeTag(request.matchCode)}</div><div class="po-confirm"><strong>Wallet · Atlas Pro</strong>${codeTag(request.matchCode)}<p>Check atlas.example and the six digits on your own screen. Share proof for this license only? No payment.</p><div>${doAction('decline', 'Decline')}${doAction('approve', 'Approve')}</div></div>`
    else if (p === 'finish')
      out.innerHTML = `<div class="preview-finish"><div class="po-confirm"><strong>Wallet</strong>${codeTag(groupCode(finishCode))}<p>Type these eight digits only at atlas.example on your own laptop. Never share them.</p></div><strong>Browser · atlas.example</strong>${finishForm(attempts)}</div>`
    else if (p === 'attemptsExceeded')
      out.innerHTML = `<div class="po-outcome"><h3>Request closed</h3><p>Three incorrect codes. Your purchase is unchanged.</p>${doAction('start', 'New request', 'restore')}</div>`
    else if (p === 'expired')
      out.innerHTML = `<div class="po-outcome"><h3>Request expired</h3><p>Start a fresh request. The license is unchanged.</p>${doAction('start', 'Get a new code', 'restore')}</div>`
    else if (p === 'granted')
      out.innerHTML = `<div class="po-outcome"><h3>${icon('check', 25)} License restored</h3><p>The same license is active in this browser. No new charge.</p>${doAction('reset', 'Open a new browser', 'window')}</div>`
    else
      out.innerHTML = `<div class="po-outcome"><h3>${p === 'declined' ? 'Request declined' : 'Returning on a new laptop?'}</h3><p>${p === 'declined' ? 'This browser is still locked. The purchase is safe in your wallet.' : 'Use the wallet that saved your purchase at checkout.'}</p>${doAction('start', p === 'declined' ? 'Try again' : 'Restore purchases', 'restore')}</div>`
    host.querySelector('[data-preview="view"]').innerHTML =
      icon(code ? 'window' : 'code', 17) + (code ? ' Button preview' : ' View code')
  }
  host.onsubmit = (e) => {
    if (!e.target.matches('.finish-form')) return
    e.preventDefault()
    if (p !== 'finish') return
    const result = issuer.claim(request.requestId, browser, e.target.elements.finish.value)
    if (result.code === 'invalidCode') attempts = result.attemptsLeft
    else {
      p = result.code
      finishCode = null
      clearTimeout(timer)
    }
    show()
    out.querySelector('input,button')?.focus({ preventScroll: true })
  }
  host.onclick = (e) => {
    const target = e.target.closest('[data-preview]')
    if (!target) return
    const action = target.dataset.preview
    if (action === 'view') code = !code
    else if (action === 'start') {
      clearTimeout(timer)
      request = issuer.request(browser)
      attempts = 3
      timer = setTimeout(
        () => {
          if (!['review', 'finish'].includes(p)) return
          p = 'expired'
          finishCode = null
          show()
        },
        Math.max(0, request.expiresAt - Date.now()),
      )
      p = 'review'
    } else if (action === 'approve') {
      const result = issuer.accept(wallet.prove(request, order))
      p = result.ok ? 'finish' : result.code
      finishCode = result.finishCode
    } else if (action === 'decline') p = issuer.cancel(request.requestId, browser).code
    else if (action === 'reset') {
      issuer.endSession(browser)
      browser = {}
      p = issuer.read(browser).code
    }
    show()
    if (action !== 'view') {
      const focus = out.querySelector('input,button')
      focus?.focus({ preventScroll: true })
      if (focus?.getBoundingClientRect().bottom > innerHeight) focus.scrollIntoView({ block: 'nearest' })
    }
  }
  show()
  return () => {
    clearTimeout(timer)
    host.onsubmit = null
    host.onclick = null
  }
}
