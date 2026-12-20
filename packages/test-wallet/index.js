import { orders, find, update, reserve, sign } from './storage.js'

let allowed = new Set()
async function trustedOrigins() {
  const response = await fetch('/trusted-origins.json', {
    mode:'same-origin', credentials:'omit', redirect:'error', cache:'no-store',
    referrerPolicy:'no-referrer', signal: AbortSignal.timeout(5000)
  })
  check(response.ok, 'trust')
  const { origins } = await response.json()
  check(Array.isArray(origins) && origins.length > 0 && origins.every(origin =>
    typeof origin === 'string' && /^http:\/\/(localhost|127\.0\.0\.(1|4)):[1-9]\d{0,4}$/.test(origin) &&
    new URL(origin).origin === origin), 'trust')
  return new Set(origins)
}
const page = document.querySelector('#page')
const errors = {
  unknown: 'This site is outside the local sandbox. No merchant request was sent.',
  trust: 'Unable to load the local merchant list. No merchant request was sent.',
  invalid: 'The request does not match the saved merchant or item. Do not continue.',
  invoice: 'The invoice could not be verified. Do not send money.',
  expired: 'Start a fresh request on the merchant site. The purchase itself has not changed.',
  replay: 'This request is closed. Start a new one on the merchant site.',
  pending: 'Payment has not been confirmed yet. Check the original checkout.',
  suspended: 'The merchant is reviewing this purchase.',
  ended: 'The original access period is over. Restoring will not renew it.',
  revoked: 'The merchant has revoked this purchase key.',
  refund: 'This order has been refunded.',
  denied: 'The merchant refused this request. Check the purchase before trying again.',
  missingKey: 'Use the browser profile that saved this order. A payment receipt cannot replace the key.',
  network: 'The merchant could not be reached. Check the browser before retrying. No payment was sent.',
  storage: 'Local key storage is unavailable. Use a secure browser with IndexedDB enabled.'
}
const statuses = {
  saving: 'Awaiting confirmation', pending: 'Payment pending', active: 'Active',
  ended: 'Ended', revoked: 'Revoked', refund: 'Refunded', suspended: 'Under review'
}
function check(value, code = 'invalid') {
  if (!value) throw new Error(code)
}
function element(parent, type, text, cls = '') {
  const el = document.createElement(type)
  el.className = cls
  if (text != null) el.textContent = text
  parent.append(el)
  return el
}
const message = text => element(page, 'p', text)
let hideTimer, finishDeadline
function eraseFinish() {
  clearTimeout(hideTimer)
  finishDeadline = null
  const field = page.querySelector('.finish-code')
  if (field) field.textContent = ''
}
function expireFinish() {
  if (!finishDeadline) return
  eraseFinish()
  show('Finish code hidden')
  message('If the site is still locked, request a new restore on your own screen.')
  homeButton()
}
function scheduleHide(expiresAt) {
  finishDeadline = expiresAt
  hideTimer = setTimeout(expireFinish, Math.max(0, expiresAt - Date.now()))
}
window.addEventListener('pagehide', expireFinish)
document.addEventListener('visibilitychange', () => {
  if (finishDeadline && Date.now() >= finishDeadline) expireFinish()
})
function show(text) {
  eraseFinish()
  const title = document.createElement('h1')
  title.textContent = text
  title.tabIndex = -1
  page.replaceChildren(title)
  title.focus({preventScroll:true})
}
function action(label, callback, cls = 'primary', parent = page) {
  const btn = element(parent, 'button', label, cls)
  btn.type = 'button'
  btn.onclick = () => run(callback)
  return btn
}
function homeButton() {
  action('Saved purchases', home, 'secondary')
}
let busy = false
async function run(work) {
  if (busy) return
  busy = true
  page.inert = true
  page.setAttribute('aria-busy', 'true')
  try {
    await work()
  } catch (e) {
    show(e.message === 'expired' ? 'Request expired' : 'Request stopped')
    message(Object.hasOwn(errors, e.message) ? errors[e.message] : errors.storage)
    homeButton()
  } finally {
    busy = false
    page.inert = false
    page.removeAttribute('aria-busy')
    page.querySelector('h1')?.focus({preventScroll:true})
  }
}

async function post(origin, endpoint, body) {
  check(allowed.has(origin), 'unknown')
  let result, response
  try {
    response = await fetch(origin + '/paid-once/v1/' + endpoint, {
      method: 'POST', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
      cache: 'no-store', headers: {'Content-Type':'application/json'},
      body: JSON.stringify(body), signal: AbortSignal.timeout(10000)
    })
    result = await response.json()
  } catch { throw new Error('network') }
  check(response.ok && result.ok === true, Object.hasOwn(errors, result.code) ? result.code : 'denied')
  return result
}

const validId = value => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,256}$/.test(value)
function validate(challenge, origin, purpose, extra) {
  const expected = ['v', 'purpose', 'origin', 'requestId', 'expiresAt', ...extra].sort()
  check(challenge && Object.keys(challenge).sort().join(',') === expected.join(','))
  check(challenge.v === 1 && challenge.purpose === purpose && challenge.origin === origin &&
    allowed.has(origin) && validId(challenge.requestId) && Number.isSafeInteger(challenge.expiresAt))
  check(challenge.expiresAt > Date.now(), 'expired')
}
const term = row => row.durationDays == null ? 'Permanent access' : row.durationDays + ' days'
const date = ms => new Date(ms).toLocaleString('en', {dateStyle:'medium', timeStyle:'short'})
function ticket(row, detail) {
  const box = element(page, 'div', null, 'ticket')
  element(box, 'strong', row.title)
  element(box, 'span', new URL(row.origin).host)
  element(box, 'div', detail, 'detail')
  return box
}

async function openRequest(value) {
  const match = /^paidonce:v1:(http:\/\/[a-z0-9.:]+)\/paid-once\/v1\/([A-Za-z0-9_-]{1,256})$/.exec(value)
  check(match && allowed.has(match[1]), 'unknown')
  const [, origin, requestId] = match
  const { challenge: c } = await post(origin, 'challenge', {requestId})
  const enroll = c?.purpose === 'enroll'
  validate(c, origin, enroll ? 'enroll' : 'restore', [
    'matchCode','sku','title','amountZat','durationDays','network', ...(enroll ? ['orderId'] : [])
  ])
  check(c.network === 'sandbox' && c.requestId === requestId && /^\d{3} \d{3}$/.test(c.matchCode) &&
    typeof c.sku === 'string' && typeof c.title === 'string' && typeof c.amountZat === 'string' &&
    /^\d+$/.test(c.amountZat) && (c.durationDays === null || Number.isSafeInteger(c.durationDays)))
  if (enroll) check(validId(c.orderId))
  const matches = enroll ? [] : (await orders()).filter(row => row.origin === origin && row.sku === c.sku &&
    row.title === c.title && row.durationDays === c.durationDays && row.network === 'sandbox')
    .sort((a, b) => b.savedAt - a.savedAt)
  show(enroll ? 'Save this purchase?' : 'Open in this browser?')
  const price = (Number(c.amountZat) / 1e8).toFixed(8).replace(/\.?0+$/, '')
  const box = ticket(c, term(c) + (enroll ? ' · ' + price + ' TAZ' : ''))
  element(box, 'b', c.matchCode)
  if (!enroll && !matches.length) {
    message(errors.missingKey)
  } else {
    message('Verify the site and code on a screen you control. Never approve a code sent to you by someone else.')
    message(enroll ? 'Store a new key for this order in this browser profile. Clearing wallet data removes the key. Payment is a separate step.' :
      'Share proof for this purchase only. You’ll get a separate finish code for your own browser. No payment or renewal.')
    let select
    if (matches.length > 1) {
      const label = element(page, 'label', 'Choose a saved order')
      select = element(label, 'select')
      matches.forEach((row, i) => {
        element(select, 'option', date(row.savedAt) + ' · ' + statuses[row.status] + ' · ' + row.orderId.slice(-6)).value = String(i)
      })
    }
    action(enroll ? 'Save purchase' : 'Approve access', () =>
      enroll ? bind(c) : approve(c, matches[Number(select?.value || 0)]))
  }
  action('Decline', async () => {
    await post(c.origin, 'decline', {requestId})
    show('Request declined')
    message('Your purchase is unchanged. Return to the merchant to start again.')
    homeButton()
  }, 'secondary')
}

async function bind(c) {
  check(c.expiresAt > Date.now(), 'expired')
  const { origin, sku, orderId, amountZat, network, durationDays, title } = c
  const row = await reserve({ origin, sku, orderId, amountZat, network, durationDays, title,
    savedAt: Date.now(), status: 'saving', sessions: [] })
  check(row.sku === sku && row.amountZat === amountZat && row.durationDays === durationDays && row.network === network)
  const proof = await sign(row.key, { ...c, publicKey: row.publicKey })
  const { invoice } = await post(origin, 'enroll', {proof})
  check(invoice && invoice.origin === origin && invoice.sku === sku && invoice.orderId === orderId &&
    invoice.amountZat === amountZat && invoice.network === 'sandbox' && /^sim_[0-9a-f]{32}$/.test(invoice.receiver) &&
    Number.isSafeInteger(invoice.expiresAt) && invoice.expiresAt > Date.now() &&
    Object.keys(row.publicKey).every(k => invoice.publicKey?.[k] === row.publicKey[k]), 'invoice')
  await update(row, saved => saved.status === 'saving' ? {...saved, status:'pending'} : saved)
  show('Purchase saved')
  ticket(row, 'Waiting for payment · Order ending ' + row.orderId.slice(-6))
  message('Return to the merchant tab and select Simulate payment. You’ll review a separate request to open access.')
  homeButton()
}

async function approve(c, selected) {
  check(c.expiresAt > Date.now(), 'expired')
  const row = await find(c.origin, selected.orderId)
  check(row && row.sku === c.sku && row.network === c.network, 'missingKey')
  const proof = await sign(row.key, { ...c, orderId: row.orderId })
  const { sessionId, entitlementEndsAt, finishCode } = await post(c.origin, 'approve', {proof})
  check(validId(sessionId) && (entitlementEndsAt === null || Number.isSafeInteger(entitlementEndsAt)) &&
    typeof finishCode === 'string' && /^\d{8}$/.test(finishCode))
  await update(row, saved => ({ ...saved, status:'active', entitlementEndsAt,
    sessions: [...saved.sessions, {id:sessionId, approvedAt:Date.now()}] }))
  check(c.expiresAt > Date.now(), 'expired')
  show('Finish in your browser')
  const box = ticket(row, '8-digit finish code')
  element(box, 'output', finishCode.slice(0,4) + ' ' + finishCode.slice(4), 'finish-code')
  element(page, 'p', 'Type this only on your own ' + row.origin + ' screen. Never share it.', 'finish-warning')
  message('The six digits you compared earlier cannot open access. If you leave this page, the finish code disappears.')
  scheduleHide(c.expiresAt)
  action('Hide code', expireFinish, 'primary')
  homeButton()
}

async function manage(row, purpose, sessionId) {
  const {origin, orderId} = row
  const body = sessionId ? {orderId, sessionId} : {orderId}
  const {challenge} = await post(origin, purpose + '-request', body)
  validate(challenge, origin, purpose, Object.keys(body))
  check(challenge.orderId === orderId && challenge.sessionId === sessionId)
  const proof = await sign(row.key, challenge)
  const result = await post(origin, purpose, {proof})
  if (purpose === 'status') check(Object.hasOwn(statuses, result.status))
  const latest = await update(row, saved => purpose === 'close'
    ? {...saved, sessions: saved.sessions.filter(s => s.id !== sessionId)}
    : {...saved, status:result.status, entitlementEndsAt:result.entitlementEndsAt})
  details(latest, purpose === 'close' ? 'Browser access closed.' : 'Status updated.')
}

function details(row, note) {
  show('Purchase details')
  ticket(row, term(row))
  if (note) message(note)
  message(statuses[row.status] + (row.entitlementEndsAt ? ' · Ends ' + date(row.entitlementEndsAt) : ''))
  action('Check status with merchant', () => manage(row, 'status'))
  if (row.sessions.length) {
    message('Recent approvals may already have expired or been closed on the merchant site.')
    for (const session of [...row.sessions].reverse()) {
      action('End session · ' + date(session.approvedAt), () => manage(row, 'close', session.id), 'secondary')
    }
  }
  homeButton()
}

async function home() {
  show('Saved purchases')
  const rows = (await orders()).filter(row => allowed.has(row.origin)).sort((a, b) => b.savedAt - a.savedAt)
  if (!rows.length) message('Use Buy on a connected sandbox site to save your first purchase.')
  for (const row of rows) {
    const entry = action('', () => details(row), 'entry')
    element(entry, 'strong', row.title)
    element(entry, 'span', new URL(row.origin).host + ' · ' + statuses[row.status] + ' · ' + row.orderId.slice(-6))
  }
  const form = element(page, 'form')
  const label = element(form, 'label', 'Paste a merchant request')
  const input = element(label, 'input')
  input.placeholder = 'paidonce:v1:…'
  input.autocomplete = 'off'
  input.spellcheck = false
  input.required = true
  input.maxLength = 640
  const submit = element(form, 'button', 'Review request', 'secondary')
  submit.type = 'submit'
  form.onsubmit = event => {
    event.preventDefault()
    const value = input.value.trim()
    input.value = ''
    run(() => openRequest(value))
  }
}

const launch = () => run(async () => {
  eraseFinish()
  const hash = location.hash.slice(1)
  history.replaceState(null, '', '/')
  check(/^http:\/\/127\.0\.0\.(2|5):\d+$/.test(location.origin) && window.isSecureContext && crypto.subtle, 'storage')
  allowed = new Set()
  try { allowed = await trustedOrigins() } catch { throw new Error('trust') }
  if (!hash) return home()
  let locator
  try { locator = decodeURIComponent(hash) } catch { throw new Error('unknown') }
  await openRequest(locator)
})
window.addEventListener('hashchange', launch)
launch()
