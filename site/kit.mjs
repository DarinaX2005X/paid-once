const paths = {
  restore: 'M4 10a8.2 8.2 0 1 1 1.8 7.2M4 4v6h6M12 8v4l3 2',
  play: 'M7 4.7v14.6L19 12z',
  pause: 'M7 5h3v14H7z M14 5h3v14h-3z',
  check: 'm4 12 5 5L20 6',
  music: 'M3 10v4m4-9v14m5-17v20m5-15v10m4-7v4',
  book: 'M12 6c-3-2-6-2-10-2v15c4 0 7 0 10 2 3-2 6-2 10-2V4c-4 0-7 0-10 2v15',
  lock: 'M7 10V7a5 5 0 0 1 10 0v3M5 10h14v11H5zm7 4v3',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  down: 'm6 9 6 6 6-6',
  download: 'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
  window: 'M3 4h18v16H3zm0 5h18m-14-2.5h.5M10 6.5h.5',
  close: 'm6 6 12 12M6 18 18 6',
  code: 'M7 7 2 12l5 5m10-10 5 5-5 5m-3-14-4 18',
  scan: 'M3 8V4h5m8 0h5v4m0 8v4h-5M8 20H3v-4m0-4h18',
  shield: 'M12 2 4 5v6q0 7 8 11 8-4 8-11V5zM8.5 11.5l2.5 2.5 4.5-5',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2q-2 1-2 3m0 3h.01',
  info: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 7h.01M12 11v6',
  copy: 'M8 8h12v13H8zM4 16V3h11',
  tune: 'M3 7h5m4 0h9M3 17h10m4 0h4M12 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0m5 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  wallet: 'M19 8V4H5Q3 4 3 6v12q0 2 2 2h16V8H5a2 2 0 1 1 0-4m16 8h-6v4h6',
  eye: 'M2 12q10-16 20 0-10 16-20 0m13 0a3 3 0 1 0-6 0 3 3 0 1 0 6 0',
  next: 'M5 5v14l10-7zM18 5v14',
  right: 'm9 6 6 6-6 6',
  back: 'M20 12H4m6-6-6 6 6 6',
}
export const icon = (name, size = 19) =>
  `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" fill="${['play', 'pause', 'next'].includes(name) ? 'currentColor' : 'none'}"><path d="${paths[name]}"/></svg>`
export const btn = (act, text, ico = '', style = 'action', attrs = '') =>
  `<button data-do="${act}" class="${style}" ${attrs}>${ico ? icon(ico) : ''}${text}</button>`
export const codeTag = (code) => `<strong class="codeTag">${code}</strong>`
export const providers = { fieldwork: 'Permanent', folio: '30 days' }
export const labels = {
  ready: 'Returning buyer',
  purchase: 'First purchase',
  expired: 'Request timeout',
  interrupted: 'Connection lost',
  unavailable: 'Publisher offline',
  wrongIssuer: 'Unknown site',
  missingKey: 'Missing wallet key',
  pending: 'Payment pending',
  refund: 'Refunded order',
  revoked: 'Revoked access',
  ended: 'Pass ended',
}
export const issues = {
  attemptsExceeded: [
    'Request closed',
    'Three incorrect codes. Start a new request on your own screen. Your purchase is unchanged.',
    'Too many attempts',
    'New request',
    'retry',
  ],
  expired: [
    'Request expired',
    'The purchase stays in your wallet. Get a new code in the browser.',
    'Request expired',
    'Get a new code',
    'retry',
  ],
  interrupted: [
    'Request approved',
    'Reconnect the browser to finish opening access. You already approved this request.',
    'Connection lost',
    'Reconnect',
    'retry',
  ],
  unavailable: [
    'Publisher offline',
    'The site could not start a request. Try again when the publisher is back online.',
    'Publisher offline',
    'Try again',
    'retry',
  ],
  wrongIssuer: [
    'Unknown site',
    'This domain is outside your trusted publishers. The wallet stopped before looking up a purchase.',
    'Access unavailable',
    'Change scenario',
    'cases',
  ],
  missingKey: [
    'Wallet key missing',
    'Use the device that saved this purchase. A viewing key or a receipt alone cannot approve it.',
    'Access unavailable',
    'Change scenario',
    'cases',
  ],
  pending: [
    'Payment pending',
    'The publisher is waiting for confirmation. Keep the original order and avoid paying again.',
    'Waiting for confirmation',
    'Simulate confirmation',
    'confirmPayment',
  ],
  refund: [
    'Order refunded',
    'The publisher refunded this order. It can no longer open new sessions.',
    'Access unavailable',
    'Change scenario',
    'cases',
  ],
  revoked: [
    'Access revoked',
    'The publisher disabled this purchase key. Contact the publisher if this was unexpected.',
    'Access unavailable',
    'Change scenario',
    'cases',
  ],
  ended: [
    'Pass ended',
    'The original 30 days have passed. Restoring a pass never extends its end date.',
    'Access unavailable',
    'Change scenario',
    'cases',
  ],
  declined: [
    'Request declined',
    'Nothing was shared about your purchase. You can start again in the browser.',
    'Request declined',
    'Try again',
    'retry',
  ],
}
export const groupCode = (value) => value.slice(0, 4) + ' ' + value.slice(4)
export const finishForm = (attempts = 3) => `<form class="finish-form">
  <label>Wallet finish code<input name="finish" required inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="8 digits" maxlength="9" pattern="[0-9]{4} ?[0-9]{4}" title="Enter the eight digits shown in the wallet"></label>
  <button type="submit">Finish</button>
  ${attempts < 3 ? `<small role="alert">Incorrect code. ${attempts} ${attempts === 1 ? 'try' : 'tries'} left.</small>` : ''}
</form>`

export function strip(s) {
  if (s.phase === 'finish')
    return `<div class="ticket finish-ticket"><strong>${s.origin.slice(8)}</strong>${finishForm(s.attemptsLeft)}</div>`
  const f = s.service === 'fieldwork',
    review = ['review', 'enroll'].includes(s.phase)
  const item = f ? 'Permanent license' : '30-day access'
  let name = item,
    detail = f ? 'No expiry' : 'Fixed term',
    action = btn('start', 'Restore purchase', 'restore')
  if (review) {
    name = 'Compare 6 digits'
    detail = s.origin.slice(8)
    action = codeTag(s.matchCode)
  } else if (s.access) {
    name = `${icon('check')} Access ${s.phase === 'purchased' ? 'open' : 'restored'}`
    detail = f ? 'License active' : `${s.daysLeft} days left · Ends Dec 28`
    action = btn('freshBrowser', 'New browser', 'window')
  } else if (issues[s.phase]) {
    const [, , msg, cta, task] = issues[s.phase]
    name = msg
    detail =
      s.phase === 'pending'
        ? 'Simulated confirmation'
        : s.phase === 'expired'
          ? 'Your purchase is unchanged'
          : 'See wallet for details'
    action = btn(task, cta, task === 'cases' ? 'tune' : 'restore')
  }
  if (s.phase === 'pending' && s.scenario === 'purchase' && s.firstBrowser) {
    name = 'Order saved'
    detail = 'Test funds only'
    action = btn('pay', 'Review test payment', 'wallet')
  }
  if (s.phase === 'locked' && !s.enrolled) {
    name = 'New order'
    detail = 'Before payment'
    action = btn('start', 'Save purchase', 'wallet')
  }
  return `<div class="ticket"><div class="terms"><strong>${name}</strong><span>${detail}</span></div>${action}</div>`
}
export function receipt(s) {
  let f = s.service === 'fieldwork'
  return `<div class="receipt"><div class="stub"><strong>${s.title}</strong><span>${s.origin.slice(8)}</span></div><div class="perforation"></div><div class="stub-foot">${icon(s.access ? 'check' : f ? 'shield' : 'restore', 17)}${s.access ? 'Browser approved' : s.scenario === 'refund' ? 'Refunded · No access' : s.scenario === 'revoked' ? 'Revoked · No access' : f ? 'Permanent access' : s.daysLeft ? s.daysLeft + ' days left' : 'Pass ended'}</div></div>`
}
