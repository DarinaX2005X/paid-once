import { icon } from './kit.mjs'

const merchants = {
  fieldwork: { name: 'Fieldwork', product: 'Alpine Echoes', term: 'Permanent', symbol: 'music', key: 'A' },
  folio: { name: 'Folio', product: 'Reading pass', term: '30 days', symbol: 'book', key: 'B' },
}

function purchaseCard(id) {
  const { name, product, term, symbol, key } = merchants[id]
  return `<article class="compare-purchase" data-merchant="${id}">
    <div class="compare-purchase-name"><span class="compare-symbol">${icon(symbol, 24)}</span><div><h3>${name}</h3><p>${product}</p></div></div>
    <div class="compare-term"><span>${term}</span><small>Original term</small></div>
    <div class="compare-key">${icon('shield', 15)}<span>Purchase key ${key} · test wallet</span></div>
  </article>`
}

export function comparisonMarkup() {
  return `<section class="comparison" aria-labelledby="compare-title">
    <div class="compare-intro"><div><h2 id="compare-title">One wallet, two merchants</h2>
      <p>Return after 22 days. Does the reading pass start over? Can one store lock you out of the other?</p></div>
      <span class="compare-mode">${icon('code', 17)} Real issuer SDK · sandbox</span>
    </div>
    <div class="compare-purchases">${Object.keys(merchants).map(purchaseCard).join('')}</div>
    <form class="compare-controls">
      <fieldset>
        <legend>Which store should revoke access after recovery?</legend>
        <div class="compare-options">
          <label><input type="radio" name="target" value="fieldwork" checked><span>Fieldwork</span></label>
          <label><input type="radio" name="target" value="folio"><span>Folio</span></label>
        </div>
      </fieldset>
      <button type="submit" class="action">${icon('play', 16)} Run both stores</button>
    </form>
    <div class="compare-status" role="status">Each run creates two independent stores and a test wallet. Payments and elapsed time are simulated.</div>
    <div class="compare-results" hidden></div>
    <div class="compare-notes">
      <p>${icon('shield', 18)} <span>Each store verifies its own order without a shared customer ID. Network metadata can still link visits.</span></p>
      <p>${icon('info', 18)} <span>Recovery needs the original device key. If it is lost with the phone, a wallet seed alone cannot restore the purchase. The <a href="#android">Android pilot</a> uses two trusted local stores.</span></p>
    </div>
    <details class="compare-source"><summary>Run this comparison locally</summary>
      <p>Extract the <a href="/paid-once.zip" download>web SDK</a> and install dependencies. The script opens both issuers and discards their in-memory data on completion.</p>
      <pre>node lab/compare.mjs fieldwork\nnode lab/compare.mjs folio</pre>
      <a href="/lab/compare.mjs">View comparison source</a>
    </details>
  </section>`
}

function statusMark(status) {
  return `<span class="compare-mark ${status === 200 ? 'open' : 'closed'}">${icon(status === 200 ? 'check' : 'lock', 14)}<span>${status === 200 ? 'Open' : 'Locked'} <small>${status}</small></span></span>`
}

function renderResults(data) {
  const target = merchants[data.target].name
  const other = merchants[data.target === 'fieldwork' ? 'folio' : 'fieldwork'].name
  const stages = [
    ['purchase', 'Day 0 · original purchase'],
    ['newBrowser', 'Day 22 · clean browser'],
    ['declined', `Restore ${other}, decline ${target}`],
    ['wrongKey', 'Try the other purchase key'],
    ['restored', `Approve ${target} and enter code`],
    ['signedOut', `Sign out of ${target}`],
    ['signedIn', 'Restore again'],
    ['revoked', `${target} revokes purchase`],
    ['revokedRetry', 'Retry after revocation'],
  ]
  return `<div class="compare-result-head"><h3>Protected resource checks</h3><span>HTTP response</span></div>
    <table><thead><tr><th scope="col">Action</th><th scope="col">Fieldwork</th><th scope="col">Folio</th></tr></thead>
      <tbody>${stages.map(([stage, label]) => `<tr><th scope="row">${label}</th>${Object.keys(merchants)
        .map(id => `<td>${statusMark(data.checkpoints[stage][id])}</td>`).join('')}</tr>`).join('')}</tbody>
    </table>
    <div class="compare-verdict">${icon('check', 20)}<div><strong>Both stores used separate keys and preserved the original purchases.</strong>
      <p>Both protected routes stayed locked after wallet approval until the eight-digit finish code was entered. The test wallet entered the code automatically. The restored sandbox file and article matched the bytes from checkout.</p></div></div>`
}

function verified(data, target) {
  const other = target === 'fieldwork' ? 'folio' : 'fieldwork'
  if (!data?.ok || data.target !== target || data.returnDay !== 22 ||
      data.keysDistinct !== true || data.wrongKeyRejected !== true || data.revokedRetryRejected !== true)
    return false
  const policies = data.outcomes
  if (!policies || policies.fieldwork?.durationDays !== null || policies.fieldwork.daysLeft !== null ||
      policies.folio?.durationDays !== 30 || policies.folio.daysLeft !== 8)
    return false
  if (!Object.keys(merchants).every(id => policies[id].beforeFinish === 403 &&
      policies[id].sameResource === true && policies[id].deadlinePreserved === true)) return false
  const expected = {
    purchase: [200, 200], newBrowser: [403, 403], declined: [403, 200], wrongKey: [403, 200],
    restored: [200, 200], signedOut: [403, 200], signedIn: [200, 200], revoked: [403, 200],
    revokedRetry: [403, 200],
  }
  return Object.entries(expected).every(([stage, [selected, survivor]]) =>
    data.checkpoints?.[stage]?.[target] === selected && data.checkpoints[stage][other] === survivor)
}

export function mountComparison(root, signal) {
  const form = root.querySelector('.compare-controls')
  const fields = form.querySelector('fieldset')
  const button = form.querySelector('button')
  const status = root.querySelector('.compare-status')
  const results = root.querySelector('.compare-results')
  const cards = Object.fromEntries(Object.keys(merchants).map(id => [id, root.querySelector(`[data-merchant="${id}"]`)]))

  function reset() {
    results.hidden = true
    for (const [id, card] of Object.entries(cards)) {
      card.querySelector('.compare-term').innerHTML = `<span>${merchants[id].term}</span><small>Original term</small>`
      card.querySelector('.compare-key span').textContent = `Purchase key ${merchants[id].key} · test wallet`
      card.classList.remove('verified')
    }
  }
  form.onchange = () => {
    reset()
    status.textContent = 'Run the same two-store experiment with this merchant selected.'
    status.dataset.state = 'ready'
  }
  form.onsubmit = async event => {
    event.preventDefault()
    if (button.disabled) return
    const target = form.elements.target.value
    reset()
    button.disabled = fields.disabled = true
    status.dataset.state = 'running'
    status.textContent = 'Running both issuers through checkout, day-22 recovery and revocation…'
    try {
      const response = await fetch('/lab/compare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target }),
        signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
        mode: 'same-origin',
        redirect: 'error',
        cache: 'no-store',
      })
      const data = await response.json()
      if (!response.ok || !verified(data, target)) throw new Error()
      cards.fieldwork.querySelector('.compare-term').innerHTML =
        '<span>Permanent</span><small>Same file at restoration</small>'
      cards.folio.querySelector('.compare-term').innerHTML =
        '<span>8 <em>of 30 days left</em></span><div class="compare-progress" role="meter" aria-label="Days remaining at restoration" aria-valuemin="0" aria-valuemax="30" aria-valuenow="8"><i></i></div><small>Original deadline at restoration</small>'
      for (const [id, card] of Object.entries(cards)) {
        card.classList.add('verified')
        card.querySelector('.compare-key span').textContent = `Purchase key ${merchants[id].key} · separate key verified`
      }
      results.innerHTML = renderResults(data)
      results.hidden = false
      const other = target === 'fieldwork' ? 'folio' : 'fieldwork'
      status.dataset.state = 'passed'
      status.textContent = `Both purchases recovered. ${merchants[target].name} was later revoked, and ${merchants[other].name} stayed open.`
      button.innerHTML = icon('restore', 17) + ' Run again'
    } catch {
      if (!signal.aborted) {
        status.dataset.state = 'error'
        status.textContent = 'The SDK comparison could not be verified. Try again when the example server is available.'
      }
    } finally {
      button.disabled = fields.disabled = false
    }
  }
}
