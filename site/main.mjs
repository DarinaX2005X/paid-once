import { site, routeId } from './site.mjs'
import { createDemo } from './examples/demo.mjs'
import { btn, icon, strip, receipt, labels, providers, issues, codeTag, groupCode } from './kit.mjs'
import { guide, kit, sources } from './pages.mjs'
const $ = (s) => document.querySelector(s)
const main = $('main'),
  dialog = $('dialog')

let service = 'fieldwork',
  route,
  lab = createDemo(service),
  variant = 'ticket'
const snap = () => lab.snapshot()
const notify = (msg) => ($('#say').textContent = msg)
const small = () => matchMedia('(max-width:960px)').matches
function switcher() {
  return `<div class="switch" role="group" aria-label="Offer policy">${Object.entries(providers)
    .map(([id, n]) =>
      btn(
        'service-' + id,
        n,
        id === 'fieldwork' ? 'shield' : 'restore',
        '',
        `aria-pressed="${service === id}"`,
      ),
    )
    .join('')}</div>`
}
function walletContent(s) {
  const name = 'The merchant',
    f = s.service === 'fieldwork',
    p = s.phase
  if (p === 'finish' || p === 'interrupted')
    return `<h3>Wallet finish code</h3><div class="walletOrder"><b>${s.title}</b><span>${s.origin.slice(8)}</span>${codeTag(groupCode(s.walletCode))}</div><p>${p === 'interrupted' ? 'Reconnect the browser. ' : ''}Type these eight digits only on your own screen at this exact domain. Never send the code to anyone.</p>`
  if (p === 'locked' && !s.enrolled)
    return '<h3>Purchase not saved</h3><p>Start checkout again in this browser to save the purchase before paying.</p>'
  if (p === 'locked' && (!s.hasKey || !s.confirmed))
    return (
      '<h3>' +
      (s.hasKey ? 'Payment pending' : 'No purchase key') +
      '</h3><p>' +
      (s.hasKey
        ? 'Wait for confirmation before opening access.'
        : 'The original device must have saved a key for this order.') +
      '</p>'
    )
  if (p === 'locked' || s.access)
    return `<h3>${s.access ? 'Access granted' : 'Saved purchase'}</h3>
 <p>${s.access ? 'You approved this browser. Your other purchases stay in the wallet.' : 'This phone kept your purchase record. The publisher checks access when you return.'}</p>
 ${receipt(s)}<p class="quiet">${icon('shield', 20)}${s.access ? 'No extra payment' : 'Stored on this device'}</p>`
  if (p === 'review' || p === 'enroll') {
    const enroll = p === 'enroll',
      initial = s.firstBrowser
    return `<div class="sheet"><div class="handle"></div><h3>${enroll ? 'Save this purchase?' : initial ? 'Open in this browser?' : 'Restore access?'}</h3>
 <div class="walletOrder"><b>${s.title}</b><span>${s.origin.slice(8)}</span>${enroll ? `<span>${f ? 'Permanent · 0.002' : '30 days · 0.00125'} TAZ</span>` : ''}${codeTag(s.matchCode)}</div>
 <p>Check the domain and six digits on your own screen. Decline requests you did not start.</p>
 <p>${enroll ? 'Save a key for this order on this phone. Payment is a separate step.' : name + ' gets proof for this purchase only. No ZEC will be sent.'}</p>
 ${btn(enroll ? 'enroll' : 'approve', enroll ? 'Save on this phone' : initial ? 'Approve access' : 'Approve restore', '', 'phoneAction')}${btn('decline', 'Decline', '', 'decline')}</div>`
  }
  const [title, msg] = issues[p]
  return `<div class="sheet"><div class="handle"></div><h3>${title}</h3>
 <div class="walletOrder"><b>${p === 'wrongIssuer' ? 'Unrecognized request' : s.title}</b><span>${p === 'wrongIssuer' ? 'lookalike.example' : s.origin.slice(8)}</span></div>
 <p>${msg}</p>${p === 'pending' && s.scenario === 'purchase' ? '<p>The transfer was simulated. The publisher still needs to confirm it.</p>' : ''}
 ${btn('cases', 'Choose another scenario', '', 'decline')}</div>`
}
function paint() {
  const s = snap()
  site(main, route, () =>
    route === 'integration' ? guide(s, switcher()) : kit(s, switcher(), walletContent(s), variant),
  )
}
function openDialog(title, body, cls = '') {
  dialog.className = cls
  dialog.innerHTML =
    btn('close', '', 'close', 'x', 'aria-label="Close"') + `<h2 id="dialog-title">${title}</h2>${body}`
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop = 0
}
dialog.addEventListener('click', (e) => {
  if (e.target === dialog) {
    const b = dialog.getBoundingClientRect()
    if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom)
      dialog.close()
  }
})
const hints = {
  ready: 'Use a saved purchase in a clean browser',
  purchase: 'Save an order before the simulated payment',
  expired: 'The code times out before approval arrives',
  interrupted: 'Lose the connection after approval',
  unavailable: 'Retry when the publisher returns',
  wrongIssuer: 'Stop a request from a lookalike domain',
  missingKey: 'Try to restore with a receipt alone',
  pending: 'Wait for the merchant to confirm receipt',
  refund: 'Check a previously refunded purchase',
  revoked: 'Check a disabled purchase key',
  ended: 'Try to reopen after day 30',
}
function cases(s) {
  openDialog(
    'Choose a scenario',
    `<div class="dialogList">${Object.entries(labels)
      .filter(([id]) => id !== 'ended' || service === 'folio')
      .map(([id, n]) =>
        btn(
          'case-' + id,
          `<span>${n}<small>${hints[id]}</small></span>${icon('right', 16)}`,
          '',
          'choice',
          `aria-pressed="${s.scenario === id}"`,
        ),
      )
      .join('')}</div>`,
  )
}
function act(task, input) {
  const s = snap()
  if (task === 'close') return dialog.close()
  if (task === 'cases') return cases(s)
  if (task === 'pay')
    return openDialog(
      'Simulate a shielded payment',
      `<p>Send <b>${service === 'fieldwork' ? '0.002' : '0.00125'} TAZ</b> to ${s.origin.slice(8)} for ${s.title} in this example.</p><p>This step models a separate send confirmation and a matched receipt at the publisher. No wallet is connected. No funds move.</p>${btn('confirmPayment', 'Simulate payment', 'check')}`,
    )
  if (task.startsWith('copy-')) return copyCode(task.slice(5))
  if (dialog.open) dialog.close()
  if (task.startsWith('variant-')) {
    variant = task.slice(8)
    lab = createDemo(service)
    paint()
    document.querySelector('[data-do="' + task + '"]').focus({ preventScroll: true })
    return
  }
  if (task.startsWith('service-')) {
    if (service === task.slice(8)) return
    service = task.slice(8)
    lab = createDemo(service)
  } else if (task.startsWith('case-')) {
    const id = task.slice(5),
      d = createDemo(service)
    lab = d
    if (id !== 'ready') d.start(id)
  } else if (
    ['finish', 'start', 'approve', 'decline', 'freshBrowser', 'retry', 'confirmPayment', 'enroll'].includes(
      task,
    )
  ) {
    lab[task](input)
  } else return
  paint()
  const next = snap()
  if (next.phase === 'finish') {
    const field = $('.demoStage input')
    if (small()) $('.demoStage').scrollIntoView({ block: 'start', behavior: 'instant' })
    else field.focus({ preventScroll: true })
    notify('Enter the eight digits from the wallet.')
    return
  }
  let msg = next.access
    ? 'Access granted'
    : issues[next.phase]?.[0] ||
      (['review', 'enroll'].includes(next.phase) ? 'Check your wallet' : 'New browser')
  notify(msg)
  if (task.startsWith('service-')) {
    $('[data-do="' + task + '"]')?.focus({ preventScroll: true })
    return
  }
  const reviewing = ['review', 'enroll'].includes(next.phase)
  const focus = reviewing ? $('.phoneAction') : $('.ticket .action,.demoStage > button')
  if (task === 'freshBrowser') notify('New browser. The previous site session has ended.')
  focus?.focus({ preventScroll: true })
  if (route === 'kit' && small()) {
    if (reviewing) $('.demoStage .ticket').scrollIntoView({ block: 'start', behavior: 'instant' })
    else $('.demoStage').scrollIntoView({ block: 'center', behavior: 'instant' })
  } else if (focus && focus.getBoundingClientRect().bottom > innerHeight)
    focus.scrollIntoView({ block: 'nearest' })
}
document.addEventListener('submit', (e) => {
  if (route !== 'kit' || !e.target.matches('.finish-form')) return
  e.preventDefault()
  act('finish', e.target.elements.finish.value)
})
document.addEventListener('click', (e) => {
  const target = e.target.closest('[data-do]')
  if (target) act(target.dataset.do)
})
document.addEventListener('keydown', (e) => {
  if (route === 'kit' && e.key === 'Escape' && !dialog.open && ['review', 'enroll'].includes(snap().phase))
    act('decline')
})
async function copyCode(id) {
  const b = $('[data-do="copy-' + id + '"]')
  try {
    await navigator.clipboard.writeText(sources[id])
    b.textContent = 'Copied'
    setTimeout(() => (b.innerHTML = icon('copy') + ' Copy'), 1500)
  } catch {
    const r = document.createRange()
    r.selectNodeContents(b.closest('.source').querySelector('pre'))
    getSelection().removeAllRanges()
    getSelection().addRange(r)
    b.textContent = 'Select and copy'
  }
}
function navigate() {
  if (dialog.open) dialog.close()
  route = routeId()
  paint()
  window.scrollTo(0, 0)
}
window.addEventListener('hashchange', navigate)
navigate()
