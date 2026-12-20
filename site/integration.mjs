import { icon } from './kit.mjs'
import { comparisonMarkup, mountComparison } from './comparison.mjs'
const offers = {
  fieldwork: {
    sku: 'permanent-license',
    title: 'Permanent license',
    amountZat: '200000',
    durationDays: null,
  },
  folio: { sku: 'timed-access', title: '30-day access', amountZat: '125000', durationDays: 30 },
}

export function offerCode(id) {
  const { sku, title, amountZat, durationDays } = offers[id]
  return `const offer = {
  sku: '${sku}',
  title: '${title}',
  amountZat: '${amountZat}',
  durationDays: ${durationDays}
}`
}

export function widgetCode(id) {
  const { sku, title } = offers[id]
  return `import { mountPaidOnce } from '/sdk/index.js'

const access = document.querySelector('#access')
const content = document.querySelector('#content')
const control = mountPaidOnce(access, {
  sku: '${sku}',
  title: '${title}',
  mode: 'sandbox',
  walletOrigin: 'http://127.0.0.5:4245',
  watchSession: true,
  onChange(state) {
    content.hidden = state.phase !== 'granted'
  }
})
await control.resume()`
}

export const widgetHTML = `<link rel="stylesheet" href="/sdk/styles.css">
<div id="access"></div>
<a id="content" hidden href="/content">Open purchase</a>
<script type="module" src="/access.js"></script>`

export const guardCode = `if (await issuer.handle(req, res)) return

if (req.method === 'GET' && req.url === '/content') {
  res.setHeader('Cache-Control', 'private, no-store')
  if (!issuer.read(req, offer.sku)) {
    res.writeHead(403)
    res.end('Restore access first')
    return
  }
  // Serve only the resource assigned to this offer.
  return servePurchase(req, res)
}`

function exampleCard(id) {
  const { sku, title, durationDays, amountZat } = offers[id]
  return `<article class="lab-example" aria-label="${title}" data-example="${id}">
    <h2>${icon(durationDays ? 'restore' : 'shield', 26)}${title}</h2>
    <p>${durationDays ? 'A new session must keep the original end date.' : 'A new browser can open the same license again.'}</p>
    <pre><code><span>const</span> offer = {
  sku: <em>'${sku}'</em>,
  title: <em>'${title}'</em>,
  amountZat: <em>'${amountZat}'</em>, durationDays: <strong>${durationDays}</strong>
}

<span>const</span> session = issuer.read(req, offer.sku)</code></pre>
    <form>
      <fieldset><legend>Wallet decision</legend>
        <label><input type="radio" value="approve" name="decision" checked><span>Approve</span></label>
        <label><input type="radio" value="decline" name="decision"><span>Decline</span></label>
      </fieldset>
      <button class="action" type="submit">${icon('play', 15)} Run example</button>
    </form>
    <output aria-live="polite"></output>
    <details><summary>View full example</summary><div class="lab-source"></div></details>
  </article>`
}

export function mountExamples(root) {
  root.innerHTML = `<section class="examples">
    <div class="heading">
      <h1>SDK examples</h1>
      <p>Recover two purchases in a new browser with the original wallet. No email or second payment required.</p>
    </div>
    ${comparisonMarkup()}
    <h2 class="compare-secondary-heading">Individual offer examples</h2>
    <p class="compare-secondary-copy">Test either access policy on its own, or inspect the integration code.</p>
    <div class="lab-grid">${Object.keys(offers).map(exampleCard).join('')}</div>
    <div class="lab-notes">${icon('info', 19)}
      <p>Each run checks a protected resource on a fresh local server with a simulated clock. <a href="#quickstart">Run locally</a> · <a href="#integration">Merchant code</a></p>
    </div>
  </section>`
  const controller = new AbortController()
  mountComparison(root, controller.signal)
  for (const card of root.querySelectorAll('[data-example]')) {
    const id = card.dataset.example
    const form = card.querySelector('form')
    const out = card.querySelector('output')
    const button = form.querySelector('button')
    const fields = form.querySelector('fieldset')
    const details = card.querySelector('details')
    const preview = card.querySelector('.lab-source')
    const setOutput = (kind, title, text) => {
      out.dataset.state = kind
      const heading = document.createElement('strong')
      heading.textContent = title
      const desc = document.createElement('span')
      desc.textContent = text
      out.replaceChildren(heading, desc)
    }
    function ready() {
      setOutput('ready', 'New browser', 'Run to check access with this wallet decision.')
    }
    form.onchange = ready
    form.onsubmit = async (event) => {
      event.preventDefault()
      if (button.disabled) return
      const decision = form.elements.decision.value
      button.disabled = fields.disabled = true
      setOutput('running', 'Checking access', 'Waiting for the local issuer.')
      try {
        const r = await fetch('/lab/run', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ service: id, decision }),
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
          mode: 'same-origin',
          referrerPolicy: 'origin',
          redirect: 'error',
          cache: 'no-store',
        })
        const data = await r.json()
        if (!r.ok || !data.ok || data.service !== id || data.decision !== decision) throw Error()
        if (data.before !== 'locked' || !data.deadlinePreserved) {
          setOutput(
            'error',
            'Unexpected result',
            'The initial lock or original deadline could not be verified.',
          )
        } else if (decision === 'decline' && data.status === 'declined' && data.resourceStatus === 403) {
          setOutput(
            'closed',
            'Declined · Browser stays locked',
            'HTTP 403 · The original purchase is unchanged.',
          )
        } else if (decision === 'approve' && data.status === 'granted' && data.resourceStatus === 200) {
          if (data.access === 'timed' && id === 'folio' && data.daysLeft === 8) {
            setOutput(
              'granted',
              `Granted · ${data.daysLeft} days left`,
              'HTTP 200 · Original deadline preserved.',
            )
          } else if (data.access === 'permanent' && id === 'fieldwork') {
            setOutput('granted', 'Granted · Permanent license', 'HTTP 200 · The purchase has no expiry.')
          } else throw Error()
        } else {
          setOutput('error', 'Unexpected result', 'The protected resource did not match the decision.')
        }
      } catch {
        if (!controller.signal.aborted)
          setOutput('error', 'Run unavailable', 'Check that the local SDK server is running and try again.')
      } finally {
        button.disabled = fields.disabled = false
      }
    }
    details.ontoggle = async () => {
      if (!details.open || preview.querySelector('pre')) return
      preview.textContent = 'Loading the example…'
      try {
        const r = await fetch(`/lab/${id}.mjs`, { signal: controller.signal })
        if (!r.ok) throw Error()
        const script = await r.text()
        const text = document.createElement('p')
        text.textContent = `In the web SDK folder, run node lab/${id}.mjs. Append decline to test refusal.`
        const pre = document.createElement('pre')
        pre.tabIndex = 0
        pre.textContent = script
        const copy = document.createElement('button')
        copy.type = 'button'
        copy.className = 'soft'
        copy.textContent = 'Copy script'
        copy.onclick = async () => {
          try {
            await navigator.clipboard.writeText(script)
            copy.textContent = 'Copied'
          } catch {
            getSelection()?.selectAllChildren(pre)
            copy.textContent = 'Select and copy the script'
          }
        }
        preview.replaceChildren(text, pre, copy)
      } catch {
        preview.textContent = 'Unable to load the script. Reopen this section to try again.'
      }
    }
    ready()
  }
  return () => controller.abort()
}
