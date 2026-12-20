// First-party client. Only an issuer on this browser's own origin can set access.
const prefix = '/paid-once/v1'
// Sandbox targets are supplied by the site operator, never by request data.
function testWalletOrigin(value = 'http://127.0.0.2:4213') {
  if (typeof value !== 'string' || !/^http:\/\/127\.0\.0\.(2|5):[1-9]\d{0,4}$/.test(value) ||
      new URL(value).origin !== value || value === location.origin)
    throw new TypeError('Invalid local wallet origin')
  return value
}
const id = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,256}$/.test(value)
const fail = code => { throw new Error(code) }
const known = new Set(['expired', 'denied', 'declined', 'replay', 'locked', 'badRequest', 'offline', 'mismatch', 'invalidCode', 'attemptsExceeded'])
const digits = value => typeof value === 'string' ? value.normalize('NFKC').replace(/[\s-]/g, '') : ''

function challengeView(raw, options, operation) {
  const { requestId, matchCode, origin, sku, purpose, network, expiresAt, title, amountZat, durationDays } = raw || {}
  if (!id(requestId) || !/^\d{3} \d{3}$/.test(matchCode) || origin !== location.origin ||
      network !== options.mode || sku !== options.sku || purpose !== (operation === 'checkout' ? 'enroll' : 'restore') ||
      !Number.isSafeInteger(expiresAt) || typeof title !== 'string' || !/^\d+$/.test(amountZat) ||
      !(durationDays === null || Number.isSafeInteger(durationDays))) fail('mismatch')
  // Strip enrollment-only orderId before exposing data to the presentation layer.
  const locator = 'paidonce:v1:' + origin + prefix + '/' + requestId
  return Object.freeze({ requestId, matchCode, origin, sku, purpose, network, expiresAt, title,
    amountZat, durationDays, locator })
}

export function createPaidOnce(options) {
  const settings = { mode: 'sandbox', ...options }
  const { sku, mode, signal } = settings
  if (typeof sku !== 'string' || !sku.trim() || !['sandbox', 'testnet'].includes(mode))
    throw new TypeError('Provide a product SKU and a supported mode')

  let current = Object.freeze({ phase: 'idle' })
  let timer, controller, active, operation, disposed = false, epoch = 0
  let pendingInvoice = false
  const key = 'paid-once:v1:' + mode + ':' + sku
  function remember() {
    try {
      if (active) sessionStorage.setItem(key, JSON.stringify({operation, active, pendingInvoice}))
      else sessionStorage.removeItem(key)
    } catch { /* A privacy setting may disable same-tab recovery. */ }
  }
  function recall() {
    try {
      const cached = JSON.parse(sessionStorage.getItem(key))
      if (!cached || !['checkout', 'restore'].includes(cached.operation)) return
      const previous = challengeView(cached.active, settings, cached.operation)
      if (previous.expiresAt + (cached.operation === 'checkout' ? 1_800_000 : 0) <= Date.now()) {
        sessionStorage.removeItem(key)
        return
      }
      active = previous
      operation = cached.operation
      pendingInvoice = cached.pendingInvoice === true
    } catch { /* Treat untrusted, invalid or unavailable storage as empty. */ }
  }
  const snapshot = () => current
  function publish(phase, data = {}) {
    if (disposed) return
    current = Object.freeze({ phase, ...data })
    settings.onChange?.(current)
  }
  function stop() {
    ++epoch
    clearTimeout(timer)
    controller?.abort()
    return epoch
  }
  async function post(path, body, task) {
    if (disposed || task !== epoch) fail('cancelled')
    const pending = controller = new AbortController()
    const timeout = setTimeout(() => pending.abort(), 10000)
    try {
      const r = await fetch(prefix + path, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body), credentials: 'same-origin', mode: 'same-origin',
        cache: 'no-store', redirect: 'error', referrerPolicy: 'origin', signal: pending.signal
      })
      const result = await r.json()
      if (r.status >= 500 || r.status === 429) fail('offline')
      if (!r.ok || result.ok !== true) fail(known.has(result.code) ? result.code : 'denied')
      return result
    } finally {
      clearTimeout(timeout)
    }
  }
  function error(e, task) {
    if (disposed || task !== epoch) return
    const code = known.has(e.message) ? e.message : 'offline'
    if (code !== 'offline') active = null
    remember()
    publish('error', { code, operation, resumable: !!active })
  }
  function grant(session) {
    if (!session || session.sku !== sku || !Number.isSafeInteger(session.sessionEndsAt) ||
        !(session.entitlementEndsAt === null || Number.isSafeInteger(session.entitlementEndsAt))) fail('mismatch')
    active = null
    remember()
    const granted = Object.freeze({ ...session })
    const previous = current.session
    const same = previous?.sessionEndsAt === session.sessionEndsAt &&
      previous?.entitlementEndsAt === session.entitlementEndsAt
    if (settings.watchSession) {
      const remaining = granted.sessionEndsAt - Date.now()
      timer = setTimeout(refresh, Math.min(30000, Math.max(remaining, 1000)))
    }
    if (same) return
    publish('granted', { session: granted })
    if (!disposed && current.phase === 'granted') settings.onGranted?.(granted)
  }
  function wait(task, delay) {
    if (!disposed && task === epoch) timer = setTimeout(() => exchange(task), delay)
  }
  function requestFinish(task, code) {
    if (operation !== 'restore' || active?.origin !== location.origin) fail('mismatch')
    if (current.phase !== 'finishRequired' || code) {
      publish('finishRequired', { operation, origin:active.origin, expiresAt:active.expiresAt, code })
    }
    // Let the issuer decide expiry. Keep the same input during rechecks.
    wait(task, Math.min(10000, Math.max(1000, active.expiresAt - Date.now())))
  }
  async function finish(value) {
    if (disposed || !active || current.phase !== 'finishRequired') return current
    const task = stop()
    try {
      if (operation !== 'restore' || active.origin !== location.origin) fail('mismatch')
      const finishCode = digits(value)
      if (!/^\d{8}$/.test(finishCode)) {
        requestFinish(task, 'invalidFormat')
        return current
      }
      publish('loading', {operation})
      // Never put the code into a snapshot, URL, storage, retry or log.
      const result = await post('/finish', {requestId:active.requestId, finishCode}, task)
      if (task !== epoch) return current
      if (result.status !== 'granted') fail('mismatch')
      grant(result.session)
    } catch (e) {
      if (task !== epoch) return current
      if (e.message === 'invalidCode') requestFinish(task, 'invalidCode')
      else error(e, task)
    }
    return current
  }
  async function exchange(task, simulate = false) {
    if (!active || task !== epoch || disposed) return
    try {
      const result = await post(simulate ? '/simulate' : '/exchange', {requestId: active.requestId}, task)
      if (task !== epoch) return
      switch (result.status) {
        case 'waiting':
          if (current.phase !== 'challenge') publish('challenge', { operation, challenge: active })
          wait(task, 1050)
          break
        case 'pending':
          if (operation !== 'checkout') fail('mismatch')
          pendingInvoice = true
          remember()
          if (current.phase !== 'pending') publish('pending', { operation, mode })
          wait(task, mode === 'sandbox' ? 2500 : 5000)
          break
        case 'paid':
          if (operation !== 'checkout') fail('mismatch')
          // Payment grants a right, never a session. Ask for fresh approval.
          await start('restore', true)
          break
        case 'finishRequired':
          requestFinish(task)
          break
        case 'granted':
          if (operation !== 'restore') fail('mismatch')
          grant(result.session)
          break
        default: fail('mismatch')
      }
    } catch (e) { error(e, task) }
  }
  async function start(kind, afterPayment = false) {
    if (disposed || (!afterPayment && ['loading', 'pending', 'challenge', 'finishRequired'].includes(current.phase))) return current
    const task = stop()
    operation = kind
    active = null
    pendingInvoice = false
    remember()
    publish('loading', { operation })
    try {
      const result = await post(kind === 'checkout' ? '/checkout' : '/requests', {sku}, task)
      if (task !== epoch) return current
      active = challengeView(result.challenge, settings, kind)
      remember()
      publish('challenge', { operation, challenge: active, afterPayment })
      wait(task, 500)
    } catch (e) { error(e, task) }
    return current
  }
  async function simulate() {
    if (disposed || mode !== 'sandbox' || current.phase !== 'pending' || !active) return current
    const task = stop()
    publish('loading', { operation })
    await exchange(task, true)
    return current
  }
  async function resume() {
    if (disposed || current.phase === 'loading') return current
    const task = stop()
    if (!active && current.phase === 'idle') recall()
    if (active) {
      await exchange(task)
    } else {
      operation = 'resume'
      if (current.phase !== 'granted') publish('loading', { operation })
      try {
        const result = await post('/session', {sku}, task)
        if (task === epoch) grant(result.session)
      } catch (e) {
        if (task === epoch && e.message === 'locked') publish('idle')
        else error(e, task)
      }
    }
    return current
  }
  async function cancel() {
    if (disposed || current.phase === 'granted') return current
    const task = stop()
    const requestId = pendingInvoice ? null : active?.requestId
    active = null
    remember()
    operation = 'cancel'
    try {
      if (requestId) {
        publish('loading', { operation })
        await post('/cancel', {requestId}, task)
      }
      if (task === epoch) publish('idle')
    } catch (e) { error(e, task) }
    return current
  }
  async function signOut() {
    if (disposed) return current
    const task = stop()
    operation = 'signOut'
    active = null
    remember()
    publish('loading', {operation})
    try {
      await post('/logout', {sku}, task)
      if (task === epoch) publish('idle')
    } catch (e) { error(e, task) }
    return current
  }
  function destroy() {
    disposed = true
    active = null
    stop()
    signal?.removeEventListener('abort', destroy)
    if (settings.watchSession) {
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }
  function refresh() {
    if (!document.hidden && current.phase === 'granted') void resume()
  }
  if (settings.watchSession) {
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
  }
  if (signal?.aborted) destroy()
  else signal?.addEventListener('abort', destroy, {once:true})
  return { checkout: () => start('checkout'), restore: () => start('restore'), simulate,
    resume, finish, cancel, signOut, destroy, snapshot }
}

const errors = {
  attemptsExceeded: 'Three incorrect codes closed this request. Start a new restore from your own screen.',
  expired: 'This request expired. Start a new one from this browser.',
  declined: 'The wallet declined. Your purchase is unchanged.',
  offline: 'Connection interrupted. Reconnect to check the result before trying again.',
  replay: 'This request is no longer active.',
  mismatch: 'The merchant response did not match the offer. Check the service settings.',
  denied: 'Access unavailable. Check the saved purchase in your wallet.',
  badRequest: 'The merchant could not open this offer. Check its settings.',
  locked: 'Access is closed in this browser.'
}

export function mountPaidOnce(root, options) {
  const walletOrigin = options.mode === 'testnet' ? null : testWalletOrigin(options.walletOrigin)
  const ui = document.createElement('section')
  ui.className = 'po-widget'
  ui.setAttribute('aria-label', 'Purchase access')
  root.replaceChildren(ui)
  const client = createPaidOnce({ ...options, onChange(state) {
    render(state)
    options.onChange?.(state)
  } })
  function node(parent, tag, text, cls) {
    const el = document.createElement(tag)
    if (text != null) el.textContent = text
    if (cls) el.className = cls
    parent.append(el)
    return el
  }
  function button(parent, text, action, primary = false) {
    const b = node(parent, 'button', text, primary ? 'po-primary' : 'po-plain')
    b.type = 'button'
    b.onclick = action
    return b
  }
  async function qr(box, challenge) {
    try {
      const QR = options.qr ?? (await import('/vendor/qr.js')).default
      const canvas = document.createElement('canvas')
      canvas.setAttribute('aria-label', 'Scan this request with your wallet')
      canvas.setAttribute('role', 'img')
      await QR.toCanvas(canvas, challenge.locator, { width: 324, margin: 4, errorCorrectionLevel: 'M' })
      // Renderer sets a fixed inline size. Preserve bitmap resolution and let
      // the ticket fit it into the available column even on narrow screens.
      canvas.style.width = '100%'
      canvas.style.height = 'auto'
      box.replaceChildren(canvas)
    } catch {
      box.textContent = 'QR unavailable. Copy the request instead.'
    }
  }
  let retainFocus = false
  function clearEntry() {
    const entry = ui.querySelector('.po-finish')
    if (entry) entry.value = ''
  }
  window.addEventListener('pagehide', clearEntry)
  function render(state) {
    const { phase, challenge: c } = state
    retainFocus ||= ui.contains(document.activeElement)
    ui.dataset.phase = phase
    clearEntry()
    ui.replaceChildren()
    const body = node(ui, 'div', null, 'po-body')
    const heading = node(body, 'strong')
    heading.setAttribute('role', 'status')
    const info = text => node(body, 'p', text)
    const actions = node(ui, 'div', null, 'po-actions')
    if (phase === 'idle') {
      heading.textContent = options.title || options.sku
      info(options.description || (options.mode === 'testnet' ? 'Zcash testnet' : 'Sandbox · No real payment'))
      button(actions, options.checkoutLabel || 'Buy', client.checkout)
      button(actions, options.restoreLabel || 'Restore purchase', client.restore, true)
    } else if (phase === 'challenge') {
      heading.textContent = c.purpose === 'enroll' ? 'Save before paying' :
        state.afterPayment ? 'Payment confirmed. Approve access' : 'Approve in your wallet'
      info(c.title + ' · ' + location.host)
      node(body, 'span', c.matchCode, 'po-code')
      info('Match the site and code on your own screens.')
      const box = node(ui, 'div', '', 'po-qr')
      qr(box, c)
      if (c.network === 'sandbox') {
        const link = node(actions, 'a', 'Open test wallet', 'po-primary')
        link.href = walletOrigin + '/#' + encodeURIComponent(c.locator)
        link.target = '_blank'
        link.rel = 'noopener noreferrer'
        link.setAttribute('aria-label', 'Open test wallet in a new tab')
      }
      const copy = button(actions, 'Copy request', async () => {
        try {
          await navigator.clipboard.writeText(c.locator)
          copy.textContent = 'Copied'
        } catch {
          const field = node(body, 'input')
          field.readOnly = true
          field.value = c.locator
          field.setAttribute('aria-label', 'Wallet request')
          field.select()
          copy.remove()
        }
      })
      button(actions, 'Cancel', client.cancel)
    } else if (phase === 'finishRequired') {
      heading.textContent = 'Finish on this screen'
      info('Check that your wallet shows ' + state.origin + '. Enter the new code only here. Never share it.')
      const label = node(body, 'label', '8-digit finish code', 'po-finish-label')
      const entry = node(label, 'input', null, 'po-finish')
      entry.type = 'text'
      entry.autocomplete = 'off'
      entry.inputMode = 'numeric'
      entry.autocapitalize = 'off'
      entry.spellcheck = false
      entry.placeholder = '0000 0000'
      entry.oninput = () => { entry.value = digits(entry.value) }
      if (state.code) {
        const warning = node(body, 'p', state.code === 'invalidCode'
          ? 'Incorrect code. Check the eight digits in your wallet. Three wrong attempts close this request.'
          : 'Enter eight digits from your wallet, including leading zeros.')
        warning.setAttribute('role', 'alert')
        entry.setAttribute('aria-invalid', 'true')
      }
      const send = () => {
        const value = entry.value
        entry.value = ''
        void client.finish(value)
      }
      entry.onkeydown = e => {
        if (e.key === 'Enter') {
          e.preventDefault()
          send()
        }
      }
      button(actions, 'Confirm access', send, true)
      button(actions, 'Cancel', client.cancel)
    } else if (phase === 'loading') {
      heading.textContent = 'Checking with the merchant…'
    } else if (phase === 'pending') {
      heading.textContent = 'Waiting for payment confirmation'
      if (state.mode === 'sandbox') {
        info('The order is saved. No funds will be sent.')
        button(actions, 'Simulate payment', client.simulate, true)
      } else info('Follow the testnet instructions in your wallet. If you already sent a payment, wait for confirmation.')
      button(actions, 'Stop waiting', client.cancel)
    } else if (phase === 'granted') {
      heading.textContent = 'Access granted'
      info(options.title || options.sku)
      button(actions, 'End session', client.signOut)
    } else {
      heading.textContent = state.code === 'offline' ? 'Connection lost' : 'Access unavailable'
      info(errors[state.code] || errors.denied)
      if (state.code === 'offline')
        button(actions, state.operation === 'signOut' ? 'Retry sign out' : 'Reconnect',
          state.operation === 'signOut' ? client.signOut : client.resume, true)
      else button(actions, 'Restore purchase', client.restore, true)
      button(actions, 'Back', client.cancel)
    }
    if (retainFocus && phase !== 'loading') {
      ui.querySelector('.po-finish, .po-primary, button')?.focus({preventScroll:true})
      retainFocus = false
    }
  }
  render(client.snapshot())
  const destroy = () => {
    clearEntry()
    window.removeEventListener('pagehide', clearEntry)
    client.destroy()
    ui.remove()
    options.signal?.removeEventListener('abort', destroy)
  }
  if (options.signal?.aborted) destroy()
  else options.signal?.addEventListener('abort', destroy, {once:true})
  return { ...client, destroy }
}
