import { createHolder, createIssuer, REQUEST_MS, SESSION_MS } from './examples/study.mjs'
import { icon, finishForm, groupCode } from './kit.mjs'

// Browser model of two devices. The local records and the merchant fixtures only
// coexist to make the review self-contained. Nothing leaves this document.
const DAY = 86400000
const TODAY = Date.UTC(2026, 11, 20, 12)
const date = (t) =>
  new Date(t).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  })
const catalog = [
  ['orbit', 'Orbit CI', 'Pro build plan', 'orbit-ci', 30, 12, 'Pro builds enabled'],
  ['field', 'Peak Tools', 'Permanent license', 'peak-tools', 0, 22, 'License active'],
  ['folio', 'Forma', '30-day access', 'forma', 30, 22, 'Access active'],
  ['kiln', 'Kiln', 'Studio icon license', 'kiln', 0, 28, 'Icon library open', 'revoked'],
  ['wave', 'Wavecamp', 'Festival replay pass', 'wavecamp', 7, 35, 'Replays available', 'ended'],
  ['type', 'Form Type', 'Mono family', 'formtype', 0, 0, 'Font license active', 'new'],
]
function makeItems() {
  return catalog.map(([id, name, title, domain, length, age, opened, status = 'active']) => {
    const adapter = {
      origin: 'https://' + domain + '.example',
      title,
      sku: id + '-license',
      expiresAt: (t) => (length ? t + length * DAY : null),
      fulfill: () => ({ kind: 'license', resource: id }),
    }
    const item = {
      id,
      name,
      title,
      opened,
      status,
      domain: adapter.origin.slice(8),
      orderId: id + '-demo',
      holder: createHolder(),
      browser: {},
      phase: 'idle',
      length,
      paid: TODAY - age * DAY,
      offset: 0,
      request: null,
      first: false,
    }
    let live = false,
      start = Date.now()
    item.now = () => (live ? TODAY + (Date.now() - start) + item.offset : item.paid)
    const issuer = (item.issuer = createIssuer(adapter, item.now))
    if (status !== 'new') {
      issuer.enroll(item.orderId, item.holder.identity)
      item.ends = issuer.observe(item.orderId, id + '-matched').expiresAt
      if (status === 'revoked') issuer.setStatus(item.orderId, 'revoked')
    }
    live = true
    return item
  })
}
const svg = (path, size = 22) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`
const stamp = (id) =>
  '<span class="uw-logo uw-' +
  id +
  '" aria-hidden="true">' +
  {
    orbit: svg('M18 7a7.6 7.6 0 1 1-6-2.5 M7 10C-2 17-1 24 13 15S22 1 11 8 M18 4l1 1', 28),
    field: svg('m2 18 7-12 4 7 3-5 6 10H8l4-6'),
    folio: '<i>F</i>',
    kiln: svg('m12 2 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 15l9 5 9-5'),
    wave: icon('music', 23),
    type: '<i>Aa</i>',
  }[id] +
  '</span>'
const b = (act, label, cls = '', aria = '') =>
  `<button type="button" data-uw="${act}" class="uw-${cls}" ${aria ? 'aria-label="' + aria + '" title="' + aria + '"' : ''}>${label}</button>`
const row = (act, mark, title, sub = '', tail = icon('right', 17)) =>
  b(
    act,
    mark +
      `<span class="uw-copy"><strong>${title}</strong>${sub ? '<small>' + sub + '</small>' : ''}</span>${tail}`,
    'row',
  )
const table = (...pairs) =>
  '<div class="uw-data">' +
  pairs.map(([name, value]) => `<div><span>${name}</span><strong>${value}</strong></div>`).join('') +
  '</div>'
const info = (text) => '<p class="uw-note">' + text + '</p>'
const code = (c) => `<strong class="uw-code">${c}</strong>`
const badge = (i) => `<span class="uw-badge">${icon(i, 20)}</span>`
const paid = (x) => !['new', 'saved', 'pending'].includes(x.status)
const remaining = (x) =>
  x.ends ? Math.max(0, Math.ceil((x.ends - x.now()) / DAY)) + ' days left' : 'Permanent'
const term = (x) =>
  ({
    ended: 'Expired',
    revoked: 'Revoked',
    new: 'New order',
    saved: 'Awaiting payment',
    pending: 'Confirming payment',
  })[x.status] || remaining(x)
const active = (x) => x.issuer.read(x.browser).ok
const waiting = (x) => ['enroll', 'review'].includes(x.phase)
const finishing = (x) => ['finish', 'interrupted'].includes(x.phase)
const cause = {
  attemptsExceeded: [
    'Request closed',
    'Three incorrect codes. Start a new request on the laptop. The purchase is unchanged.',
  ],
  declined: ['Request declined', 'No access was shared. You can start again on the laptop.'],
  expired: ['Request expired', 'Start again for a fresh code. No purchase was changed.'],
  ended: ['Pass expired', 'The original pass ended. Restoring cannot extend the term.'],
  revoked: ['Access revoked', 'The seller disabled this license. Contact them if this was unexpected.'],
  offline: ['Seller offline', 'No request reached the wallet. Reconnect to the seller to try again.'],
  interrupted: [
    'Browser disconnected',
    'Approval received. Reconnect the laptop to finish without another approval.',
  ],
  sessionExpired: ['Session expired', 'The purchase is still saved. Restore again on the laptop.'],
  closed: [
    'Browser signed out',
    'The session ended. The saved purchase and its original terms have not changed.',
  ],
  granted: ['Access restored', 'The seller opened this purchase on your laptop. No ZEC was sent.'],
  purchased: [
    'Access granted',
    'The seller opened your new purchase. Keep this wallet to restore it later.',
  ],
}

export function mountWallet(root) {
  let items,
    current,
    detail,
    screen,
    previous,
    hidden,
    condition,
    section,
    trail,
    nextEnrollment = 0,
    notice = false
  function reset() {
    items = makeItems()
    notice = false
    current = detail = items[0]
    screen = 'balance'
    previous = 'balance'
    hidden = false
    section = 'all'
    condition = 'normal'
    trail = []
  }
  reset()
  const saved = () => items.filter((x) => x.status !== 'new').sort((a, b) => b.paid - a.paid)
  const balance = () => (items[5].status === 'pending' || paid(items[5]) ? '1.2249' : '1.2500')
  const open = (name) => {
    if (name !== screen) trail.push(screen)
    screen = name
  }
  const base = (name = 'balance') => {
    trail = name === 'balance' ? [] : ['balance']
    screen = name
  }
  const showOrder = (x) => {
    detail = x
    base('library')
    open('order')
  }
  function collect(input) {
    const x = current
    const r = x.issuer.claim(x.request.requestId, x.browser, input)
    if (r.code === 'invalidCode') {
      x.attempts = r.attemptsLeft
      return
    }
    x.finishCode = null
    x.phase = r.ok ? (x.first ? 'purchased' : 'granted') : r.code
    x.first = false
    base('result')
  }
  function request() {
    const x = current
    if (condition === 'offline') {
      x.phase = 'offline'
      base()
      condition = 'normal'
      return
    }
    x.fault = condition
    condition = 'normal'
    if (x.status === 'new') {
      const n = String(100000 + ((478312 + nextEnrollment++ * 52367) % 900000))
      x.request = { matchCode: n.slice(0, 3) + ' ' + n.slice(3), expiresAt: x.now() + REQUEST_MS }
      x.phase = 'enroll'
    } else {
      x.request = x.issuer.request(x.browser)
      x.phase = 'review'
    }
    previous = screen === 'library' ? 'library' : 'balance'
    base('inbox')
  }
  function cancel(x) {
    if (x.phase === 'review' || finishing(x)) x.issuer.cancel(x.request.requestId, x.browser)
    x.finishCode = null
    x.phase = 'declined'
  }
  function choose(x) {
    if ((waiting(current) || finishing(current)) && current !== x) cancel(current)
    current = x
    condition = 'normal'
    if (x.phase === 'idle' || x.phase === 'offline') base()
    else if (waiting(x)) base('inbox')
    else if (finishing(x)) base('finish')
    else if (['pending', 'saved'].includes(x.status)) base('saved')
    else base('result')
  }
  function signOut(x) {
    x.issuer.endSession(x.browser)
    x.phase = 'closed'
    x.browser = {}
    x.request = null
    current = x
    base('result')
  }
  function sync() {
    let changed = false
    for (const x of items) {
      if ((waiting(x) || finishing(x)) && x.now() >= x.request.expiresAt) {
        if (x.phase === 'review' || finishing(x)) x.issuer.cancel(x.request.requestId, x.browser)
        x.finishCode = null
        x.phase = 'expired'
        changed = true
        if (x === current && ['inbox', 'approval', 'finish', 'result'].includes(screen)) base('result')
      }
      if (['purchased', 'granted'].includes(x.phase) && !active(x)) {
        x.phase = x.issuer.read(x.browser).code
        changed = true
      }
    }
    return changed
  }

  const head = (name, action = '') =>
    `<div class="uw-head">${b('back', icon('back', 22), 'tool', 'Back')}<h2>${name}</h2>${action}</div>`
  const identity = (x) =>
    `<div class="uw-identity">${stamp(x.id)}<h3>${x.name}</h3><strong>${x.domain}</strong><p>${x.title}</p></div>`
  const itemRow = (x) =>
    row(
      'detail:' + x.id,
      stamp(x.id),
      x.name,
      x.title,
      `<span class="uw-term ${['revoked', 'ended'].includes(x.status) ? 'uw-dim' : ''}">${term(x)}</span>${icon('right', 15)}`,
    )
  const members = () =>
    saved().filter(
      (x) => section === 'all' || (section === 'active' ? x.status === 'active' : x.status !== 'active'),
    )
  const browserButton = (x) => b('visit:' + x.id, icon('window') + 'Show on laptop', 'main')
  const scanButton = () => b('scan', icon('scan') + 'Open request', 'main')
  function phone() {
    const x = current,
      y = detail
    switch (screen) {
      case 'balance':
        return `<div class="uw-head uw-primaryHead">
          <h2>Main Wallet</h2>
          ${b('scan', icon('scan', 23), 'tool', 'Scan a request')}
          ${b('history', icon('restore', 23), 'tool', 'Activity')}
          ${b('profile', icon('wallet', 23), 'tool', 'Wallet settings')}
        </div>
        <div class="uw-balance">
          <div>${hidden ? '••••••' : balance()} <span>ZEC</span> ${b('eye', icon('eye', 19), 'tool', hidden ? 'Show balance' : 'Hide balance')}</div>
          <small>Shielded balance · Simulation</small>
        </div>
        <div class="uw-pocket">
          ${row('library', '<span class="uw-stubs"><i></i><i></i><i>' + svg('M6 5h12M6 10h9M6 15h6', 22) + '</i></span>', 'Purchases', 'Saved in this wallet')}
        </div>
        ${waiting(x) ? scanButton() : ''}
        <div class="uw-sub"><h3>Recent purchases</h3>${b('library', 'View all', 'link')}</div>
        <div class="uw-list">${saved().slice(0, 3).map(itemRow).join('')}</div>
        ${b('new', icon('scan') + (items[5].status === 'new' ? 'Save a new purchase' : 'View Form Type order'), 'quiet')}
        `
      case 'library':
        return (
          head('Purchases', b('profile', icon('info', 22), 'tool', 'About stored purchases')) +
          '<div class="uw-segment">' +
          [
            ['all', 'All'],
            ['active', 'Active'],
            ['other', 'Inactive'],
          ]
            .map(([val, label]) => b('filter:' + val, label, section === val ? 'on' : 'off'))
            .join('') +
          '</div>' +
          '<div class="uw-list">' +
          members().map(itemRow).join('') +
          '</div>' +
          (waiting(x)
            ? scanButton()
            : b(
                'new',
                icon('scan') + (items[5].status === 'new' ? 'Save a new purchase' : 'View Form Type order'),
                'quiet',
              )) +
          info('Only this wallet holds your purchase keys. Sellers check access when you restore.')
        )
      case 'order':
        return (
          head('Purchase details') +
          identity(y) +
          table(
            ['Status', term(y)],
            [paid(y) ? 'Purchased' : 'Saved', date(y.paid)],
            ['Terms', y.length ? y.length + ' days · No renewal' : 'Permanent license'],
            ...(y.ends ? [['End date', date(y.ends)]] : []),
          ) +
          (y.status === 'revoked'
            ? info(cause.revoked[1])
            : y.status === 'ended'
              ? info(cause.ended[1])
              : '') +
          '<div class="uw-list">' +
          row(
            'manage',
            badge('window'),
            'Browser access',
            active(y) ? 'New laptop · Active' : 'No active session',
          ) +
          '</div>' +
          (y === x && waiting(y) ? scanButton() : browserButton(y))
        )
      case 'manage':
        return (
          head('Browser access') +
          identity(y) +
          (active(y)
            ? table(
                ['Device', 'New laptop'],
                ['Session', 'Up to 15 minutes'],
                ['Access', 'This purchase only'],
              )
            : info('No browser currently has access to this purchase.')) +
          (active(y) ? b('end', 'End session', 'warn') : browserButton(y)) +
          info(
            'Ending a session signs out this browser. It cannot recall downloaded files or cancel the purchase.',
          )
        )
      case 'end':
        return (
          head('End session?') +
          identity(y) +
          info('The seller will close access on this laptop. The purchase stays saved here.') +
          b('signout', 'End browser access', 'warn') +
          b('back', 'Keep session', 'quiet')
        )
      case 'profile':
        return (
          head('Wallet settings') +
          table(
            ['Wallet', 'Main Wallet · Demo'],
            ['Storage', 'This browser tab'],
            ['Saved purchases', saved().length],
          ) +
          info(
            'The wallet keeps a separate key for each order. The seller can recognize its own order. Other stores cannot browse this list.',
          ) +
          info(
            'Keep the original wallet. A seed, viewing key or payment receipt alone cannot restore these purchases on another phone.',
          ) +
          b('eye', icon('eye') + (hidden ? 'Show balance' : 'Hide balance'), 'quiet') +
          b('library', 'View purchases', 'main')
        )
      case 'history':
        return (
          head('Activity') +
          info('Purchase history in Main Wallet') +
          '<div class="uw-list">' +
          saved()
            .map((z) =>
              row(
                'detail:' + z.id,
                stamp(z.id),
                z.name,
                date(z.paid),
                '<span class="uw-term">' + (paid(z) ? 'Paid' : term(z)) + '</span>' + icon('right', 14),
              ),
            )
            .join('') +
          '</div>'
        )
      case 'scanner':
        return (
          head('Scan a request') +
          '<div class="uw-viewfinder">' +
          icon('scan', 84) +
          '</div>' +
          info(
            'Start a request on your own laptop. This simulation opens the matching request without using your camera.',
          ) +
          b('laptop', 'Go to laptop', 'main') +
          b('library', 'View purchases', 'quiet')
        )
      case 'inbox':
        return (
          head('Scan a request') +
          '<div class="uw-viewfinder">' +
          icon('scan', 84) +
          '</div><h3 class="uw-center">' +
          (x.phase === 'enroll' ? 'Save purchase' : 'Access request') +
          '</h3>' +
          info('Use the request on your own laptop. The scan is simulated here.') +
          scanButton() +
          b('decline', 'Decline', 'quiet')
        )
      case 'approval': {
        const save = x.phase === 'enroll'
        return (
          '<div class="uw-handle"></div>' +
          head(save ? 'Save purchase?' : x.first ? 'Open access?' : 'Restore access?') +
          identity(x) +
          code(x.request.matchCode) +
          '<p class="uw-check">Compare these six digits and the domain on your own laptop. Decline any request you didn’t start.</p>' +
          table(
            ['Access', save ? 'Permanent license' : term(x)],
            ...(save ? [['Price', '0.025 ZEC · Simulated']] : []),
          ) +
          info(
            save
              ? 'Save a key on this device and share its public half with Form Type. Payment is separate.'
              : x.name + ' receives proof for this purchase only. No ZEC will be sent.',
          ) +
          '<div class="uw-pair">' +
          b('decline', 'Decline', 'quiet') +
          b('approve', save ? 'Save purchase' : 'Approve', 'main') +
          '</div>'
        )
      }
      case 'finish':
        return (
          head('Finish on your laptop') +
          identity(x) +
          '<p class="uw-check">One-time finish code</p>' +
          code(groupCode(x.finishCode)) +
          info(
            'Type these eight digits only at ' +
              x.domain +
              ' on your own laptop. Never share them in a message or call.',
          ) +
          b('decline', 'Cancel request', 'quiet')
        )
      case 'saved':
        return (
          head(x.status === 'saved' ? 'Purchase saved' : 'Payment pending') +
          identity(x) +
          info(
            x.status === 'saved'
              ? 'The key is saved on this device. Form Type still needs a confirmed payment.'
              : 'The seller is checking the original payment. Avoid paying again.',
          ) +
          (x.status === 'saved'
            ? b('pay', 'Review test payment', 'main')
            : b('confirm', 'Simulate confirmation', 'main')) +
          b('library', 'View purchases', 'quiet')
        )
      case 'pay':
        return (
          head('Test payment') +
          identity(x) +
          table(['Amount', '0.025 ZEC'], ['Network fee', '0.0001 ZEC'], ['Total', '0.0251 ZEC']) +
          info('Simulated shielded transfer to Form Type. No real funds, wallet or network are used.') +
          b('send', 'Simulate payment', 'main') +
          b('back', 'Cancel', 'quiet')
        )
      case 'result': {
        const [title, msg] = cause[x.phase] ?? ['Access unavailable', 'Start over in the browser.']
        const success = active(x)
        return (
          head('Request details') +
          `<div class="uw-verdict ${success ? 'uw-success' : ''}">${icon(success ? 'check' : x.phase === 'declined' ? 'close' : 'info', 36)}</div><h3 class="uw-center">${title}</h3>` +
          info(msg) +
          table(['Seller', x.domain], ['Item', x.title], ...(paid(x) ? [['Purchase', term(x)]] : [])) +
          (success
            ? b('manageCurrent', 'Manage browser access', 'main')
            : ['revoked', 'ended'].includes(x.phase)
              ? b('library', 'Other purchases', 'main')
              : b('laptop', 'Go to laptop', 'main')) +
          b('balance', 'Back to balance', 'quiet')
        )
      }
    }
  }

  function laptop() {
    const x = current,
      p = x.phase,
      entered = waiting(x)
    let title = x.title,
      sub = paid(x)
        ? 'Already paid? Use the wallet that saved this purchase.'
        : 'Save this order in Unstoppable before paying.',
      act = ''
    if (entered) {
      title = x.title
      sub = 'Compare the six digits in Unstoppable'
      act = code(x.request.matchCode)
    } else if (p === 'finish') {
      title = x.title
      sub = 'Enter the eight digits from the wallet.'
      act = finishForm(x.attempts)
    } else if (p === 'saved' || p === 'pending') {
      title = p === 'saved' ? 'Purchase saved' : 'Payment pending'
      sub =
        p === 'saved'
          ? 'Review payment separately in your wallet.'
          : 'Waiting for confirmation from Form Type.'
      act = b('resume', 'Continue on phone', 'go')
    } else if (active(x)) {
      title = x.opened
      sub = x.title + ' · ' + remaining(x)
      act = b('fresh', 'Try a fresh browser', 'go')
    } else if (p === 'interrupted') {
      title = 'Connection lost'
      sub = 'Reconnect before entering the wallet finish code.'
      act = b('reconnect', 'Reconnect', 'go')
    } else if (['ended', 'revoked'].includes(p)) {
      title = 'Access unavailable'
      sub = 'See your wallet for details.'
      act = b('other', 'Choose another purchase', 'go')
    } else {
      if (cause[p]) {
        title = cause[p][0]
        sub = cause[p][1]
      }
      act = b(
        'request',
        icon(x.status === 'new' ? 'wallet' : 'restore') +
          (x.status === 'new'
            ? 'Save in wallet'
            : p === 'attemptsExceeded'
              ? 'New request'
              : p === 'expired'
                ? 'Get a new code'
                : p === 'offline'
                  ? 'Try again'
                  : x.first
                    ? 'Open purchase'
                    : 'Restore purchase'),
        'go',
      )
    }
    return `<div class="uw-laptop" tabindex="-1" role="region" aria-label="New laptop">
      <div class="uw-chrome">${icon('window', 17)}New laptop
      <label>${icon('lock', 14)}<select data-uw-select="seller" aria-label="Seller on laptop">${items.map((o) => `<option value="${o.id}" ${o === x ? 'selected' : ''}>${o.domain}</option>`).join('')}</select>${icon('down', 15)}</label></div>
      <div class="uw-website">
        <div class="uw-shop">${stamp(x.id)}${x.name}</div>
        <div><h2>${title}</h2><p>${sub}</p></div>
        ${act}
      </div>
    </div>
    <div class="uw-case">
      ${
        finishing(x)
          ? b('expire', 'Expire this request', 'text') + b('resume', 'View code on phone', 'text')
          : entered
            ? b('expire', 'Expire this request', 'text') + b('decline', 'Cancel request', 'text')
            : active(x)
              ? b('expire-session', 'Expire this session', 'text') +
                b('manageCurrent', 'Manage access', 'text')
              : ['saved', 'pending', 'interrupted'].includes(p)
                ? b('resume', 'View on phone', 'text')
                : `<label class="uw-select">${icon('tune', 17)}<select data-uw-select="case" aria-label="Simulation condition">
        ${[
          ['normal', 'Normal connection'],
          ['offline', 'Seller offline'],
          ['lost', 'Disconnect after approval'],
          ['timeout', 'Request timeout'],
        ]
          .map(([v, n]) => `<option value="${v}" ${condition === v ? 'selected' : ''}>${n}</option>`)
          .join('')}
      </select>${icon('down', 15)}</label>`
      }
      ${b('reset', icon('restore', 16) + 'Reset', 'text')}
    </div>`
  }
  function render(focus = '') {
    if (!root.isConnected) return
    const text =
      current.phase === 'finish'
        ? 'Enter the wallet’s eight digits on your own laptop to open access.'
        : current.phase === 'attemptsExceeded'
          ? 'Start a new request on the laptop. Your purchase is unchanged.'
          : focus === '.uw-laptop' && current.phase === 'idle' && paid(current)
            ? 'On the laptop, choose Restore purchase to open a new request.'
            : screen === 'approval'
              ? 'Check the domain, purchase and code on both devices.'
              : waiting(current)
                ? 'Open the request in the wallet and check both screens.'
                : current.phase === 'interrupted'
                  ? 'Reconnect on the laptop. The approval is still valid.'
                  : current.phase === 'declined'
                    ? 'The request was declined. You can start again on the laptop.'
                    : current.phase === 'expired'
                      ? 'That request expired. Get a new code on the laptop.'
                      : current.phase === 'offline'
                        ? 'The seller is offline. Try again on the laptop.'
                        : ['revoked', 'ended'].includes(current.phase)
                          ? 'That purchase is no longer active. Choose another seller.'
                          : active(current)
                            ? 'Access is open. End this browser session in Purchases.'
                            : ['saved', 'pending'].includes(current.status)
                              ? 'Finish checkout in the wallet. The seller confirms payment.'
                              : current.status === 'new'
                                ? 'Start checkout on the laptop to save an order before paying.'
                                : 'Explore saved purchases on the phone or restore one on a new laptop.'
    root.innerHTML = `<section class="uw ${waiting(current) ? 'uw-pending' : finishing(current) ? 'uw-finishing' : ''}" aria-label="Unstoppable wallet simulation">
      <div class="uw-intro"><h1>Inside Unstoppable</h1><p>${text}</p>${!waiting(current) ? b('laptop', icon('window') + 'Go to laptop', 'mobileJump') : ''}</div>
      <div class="uw-device">
        <div class="uw-phone" tabindex="-1" role="region" aria-label="Unstoppable Android simulation">
          <div class="uw-display">
            <div class="uw-status" aria-hidden="true">10:08<span>${svg('M4 20h16V4z', 14)}${svg('M2 8q10-8 20 0M6 12q6-5 12 0m-8 4q2-2 4 0m-2 3h.01', 17)}${svg('M7 5h10v16H7zm3-2h4m-5 9h6v7H9z', 16)}</span></div>
            <div class="uw-content uw-screen-${screen}">${phone()}</div>
            ${['balance', 'profile'].includes(screen) ? '<div class="uw-bottom">' + b('balance', icon('wallet', 21) + 'Balance', screen === 'balance' ? 'selected' : 'tab') + b('profile', svg('M5 5h14l3 7-4 7H6l-4-7zm10 7a3 3 0 1 0-6 0 3 3 0 1 0 6 0', 21) + 'Settings', screen === 'profile' ? 'selected' : 'tab') + '</div>' : ''}
            <div class="uw-home"></div>
          </div>
        </div>
      </div>
      <div class="uw-computer">${laptop()}</div>
      <div class="uw-foot">${b('about', icon('info', 17) + 'Browser simulation', 'text')} <a href="#android" style="color:inherit;text-decoration:underline;text-underline-offset:3px">Android APK</a></div>
      ${notice ? '<div class="uw-about" role="region" aria-label="About this simulation">' + b('about', icon('close'), 'tool', 'Close explanation') + '<h2>Browser simulation</h2><p>These sellers, balances and payments run in a simulation. See the <a href="#android">Android guide</a> for the native fork, build instructions and verification limits.</p><p>Restore needs your original wallet and a participating seller. Losing this phone can mean losing access.</p></div>' : ''}
      <span aria-live="polite" class="sr">${text}</span>
    </section>`
    // Give keyboard users a visible destination when both devices already fit.
    if (focus === '.uw-laptop') root.querySelector('.uw-laptop').classList.add('uw-point')
    const target = focus && root.querySelector(focus)
    if (target) {
      target.focus({ preventScroll: true })
      const r = target.getBoundingClientRect()
      if (
        (waiting(current) || finishing(current)) &&
        focus === '.uw-phone' &&
        matchMedia('(max-width:820px)').matches
      ) {
        const view = root.querySelector('.uw-website').getBoundingClientRect()
        const top = root.querySelector('.uw-content').getBoundingClientRect().top
        const offset = Math.min(50, (window.innerHeight - (view.bottom - top)) / 2)
        window.scrollBy({ top: top - offset, behavior: 'instant' })
      } else if (r.top < 0 || r.bottom > window.innerHeight)
        target.scrollIntoView({ block: 'center', behavior: 'instant' })
    }
  }
  function click(e) {
    const btn = e.target.closest('button[data-uw]')
    if (!btn || !root.contains(btn)) return
    if (sync()) {
      render('.uw-phone')
      return
    }
    const [a, v] = btn.dataset.uw.split(':')
    let focus = '.uw-phone'
    const x = current
    const by = (id) => items.find((t) => t.id === id)
    switch (a) {
      case 'back':
        if (screen === 'finish') {
          cancel(x)
          base('result')
        } else if (screen === 'inbox') {
          cancel(x)
          base(previous)
        } else screen = trail.pop() || 'balance'
        break
      case 'balance':
        if (waiting(x)) cancel(x)
        base()
        break
      case 'eye':
        hidden = !hidden
        focus = '[data-uw="eye"]'
        break
      case 'filter':
        section = v
        focus = '[data-uw="filter:' + v + '"]'
        break
      case 'library':
        section = 'all'
        base('library')
        break
      case 'detail':
        detail = by(v)
        open('order')
        break
      case 'manageCurrent':
        showOrder(x)
        open('manage')
        break
      case 'manage':
      case 'profile':
      case 'history':
      case 'end':
        open(a)
        break
      case 'scan':
        open(waiting(x) ? 'approval' : 'scanner')
        break
      case 'new':
        if (items[5].status !== 'new') {
          showOrder(items[5])
          break
        }
        choose(items[5])
        request()
        break
      case 'visit': {
        const viewed = by(v)
        choose(viewed)
        if (viewed.phase === 'idle') showOrder(viewed)
        focus = '.uw-laptop'
        break
      }
      case 'laptop':
        focus = '.uw-laptop'
        break
      case 'other':
        base('library')
        section = 'active'
        break
      case 'resume':
        base(finishing(x) ? 'finish' : ['pending', 'saved'].includes(x.status) ? 'saved' : 'result')
        break
      case 'request':
        request()
        focus = x.phase === 'offline' ? '.uw-laptop' : '.uw-phone'
        break
      case 'decline':
        cancel(x)
        base('result')
        break
      case 'approve':
        if (x.fault === 'timeout') {
          x.offset += REQUEST_MS
          sync()
          break
        }
        if (x.phase === 'enroll') {
          if (x.issuer.enroll(x.orderId, x.holder.identity).ok) {
            x.phase = x.status = 'saved'
            base('saved')
          }
        } else if (x.phase === 'review') {
          const verdict = x.issuer.accept(x.holder.prove(x.request, x.orderId))
          if (!verdict.ok) {
            x.phase = verdict.code
            base('result')
          } else {
            x.finishCode = verdict.finishCode
            x.attempts = 3
            x.phase = x.fault === 'lost' ? 'interrupted' : 'finish'
            base('finish')
          }
        }
        break
      case 'reconnect':
        if (x.phase === 'interrupted') {
          x.phase = 'finish'
          base('finish')
        }
        break
      case 'expire':
        x.offset += REQUEST_MS
        sync()
        break
      case 'expire-session':
        x.offset += SESSION_MS
        sync()
        base('result')
        break
      case 'pay':
        open('pay')
        break
      case 'send':
        x.status = x.phase = 'pending'
        base('saved')
        break
      case 'confirm': {
        const observed = x.issuer.observe(x.orderId, x.id + '-matched')
        if (observed.ok) {
          x.ends = observed.expiresAt
          x.status = 'active'
          x.first = true
          const fault = x.fault
          request()
          x.fault = fault
        }
        break
      }
      case 'signout':
        signOut(detail)
        break
      case 'fresh':
        x.issuer.endSession(x.browser)
        x.browser = {}
        x.phase = 'idle'
        x.request = null
        base()
        focus = '.uw-laptop'
        break
      case 'reset':
        reset()
        break
      case 'about':
        notice = !notice
        focus = notice ? '.uw-about button' : '.uw-foot button'
        break
    }
    render(focus)
  }
  function finish(e) {
    if (!e.target.matches('.finish-form')) return
    e.preventDefault()
    if (sync() || current.phase !== 'finish') {
      render('.uw-phone')
      return
    }
    collect(e.target.elements.finish.value)
    render(current.phase === 'finish' ? '.finish-form input' : '.uw-phone')
  }
  function change(e) {
    const t = e.target
    if (t.dataset.uwSelect === 'seller') choose(items.find((x) => x.id === t.value))
    else if (t.dataset.uwSelect === 'case') condition = t.value
    else return
    render('[data-uw-select="' + t.dataset.uwSelect + '"]')
  }
  function key(e) {
    if (e.key === 'Escape' && notice) {
      notice = false
      render('.uw-foot button')
    }
  }
  const resume = () => {
    if (sync()) render()
  }
  root.addEventListener('resume', resume)
  const tick = setInterval(() => {
    if (root.isConnected && root.querySelector('.uw') && sync()) render()
  }, 1000)
  root.addEventListener('click', click)
  root.addEventListener('submit', finish)
  root.addEventListener('change', change)
  root.addEventListener('keydown', key)
  render()
  return () => {
    clearInterval(tick)
    root.removeEventListener('resume', resume)
    root.removeEventListener('click', click)
    root.removeEventListener('submit', finish)
    root.removeEventListener('change', change)
    root.removeEventListener('keydown', key)
  }
}
