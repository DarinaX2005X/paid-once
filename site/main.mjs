import { site, routeId } from './site.mjs'
import { createDemo } from './examples/demo.mjs'
import { btn, icon, strip, receipt, labels, providers, issues, codeTag } from './kit.mjs'
import { guide, kit, loadCode, sources, help, story, scope } from './pages.mjs'
const $ = (s) => document.querySelector(s)
const main = $('main'),
  dialog = $('dialog')

const saved = { fieldwork: createDemo('fieldwork'), folio: createDemo('folio') }
let service = 'fieldwork',
  route,
  lab = createDemo(service),
  track = 0,
  variant = 'ticket'
const audio = new Audio()
const tracks = [
  ['Summit Bells', 'summit-bells.wav', 12],
  ['Glacial Stream', 'glacial-stream.wav', 10],
  ['Snowline', 'snowline.wav', 11],
]
let waves
const selected = () => (route === 'kit' ? lab : saved[service])
const snap = () => selected().snapshot()
const notify = (msg) => ($('#say').textContent = msg)
const small = () => matchMedia('(max-width:960px)').matches
const word = (f) =>
  f
    ? `<span class="word"><svg viewBox="0 0 36 30" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m2 23 10-17 5 8m-7 9L22 3l12 20H18l6-10"/></svg>Fieldwork</span>`
    : '<span class="word">Folio</span>'
const row = (text, cls = '') => `<div class="row ${cls}">${text}</div>`
function switcher() {
  return `<div class="switch" role="group" aria-label="Publisher">${Object.entries(providers)
    .map(([id, n]) =>
      btn(
        'service-' + id,
        n,
        id === 'fieldwork' ? 'music' : 'book',
        '',
        `aria-pressed="${service === id}"`,
      ),
    )
    .join('')}</div>`
}
function sample() {
  const [name, file, seconds] = tracks[track]
  return snap().access ? [name, file, seconds] : [name, 'preview-' + file, 4]
}
function player() {
  let [name, file, sec] = sample()
  return `<div class="player">${btn('play', '', audio.paused ? 'play' : 'pause', '', `aria-label="${audio.paused ? 'Play' : 'Pause'} ${name}"`)}
 <div><strong>${name}</strong><div class="wave" aria-hidden="true">${waves[file]
   .filter((_, i) => i % 2 === 0)
   .map((n) => `<i style="height:${Math.max(2, Math.round(n * 22))}px"></i>`)
   .join('')}</div></div>
 <span class="timer">0:${String(sec).padStart(2, '0')}</span>${btn('next', '', 'next', 'next', 'aria-label="Next track"')}</div>`
}
function walletContent(s) {
  const name = providers[s.service],
    f = s.service === 'fieldwork',
    p = s.phase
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
 <p>Only approve a request you started on your own screen. Check the site and code.</p>
 <p>${enroll ? 'Save a key for this order on this phone. Payment is a separate step.' : name + ' gets proof for this purchase only. No ZEC will be sent.'}</p>
 ${btn(enroll ? 'enroll' : 'approve', enroll ? 'Save on this phone' : initial ? 'Approve access' : 'Approve restore', '', 'phoneAction')}${btn('decline', 'Decline', '', 'decline')}</div>`
  }
  const [title, msg] = issues[p]
  return `<div class="sheet"><div class="handle"></div><h3>${title}</h3>
 <div class="walletOrder"><b>${p === 'wrongIssuer' ? 'Unrecognized request' : s.title}</b><span>${p === 'wrongIssuer' ? 'lookalike.example' : s.origin.slice(8)}</span></div>
 <p>${msg}</p>${p === 'pending' && s.scenario === 'purchase' ? '<p>The transfer was simulated. The publisher still needs to confirm it.</p>' : ''}
 ${btn('cases', 'Choose another scenario', '', 'decline')}</div>`
}
function phone(s) {
  return `<section class="phone ${['review', 'enroll'].includes(s.phase) ? 'approve' : ''}" aria-label="Simulated Unstoppable wallet"><div class="screen">
 <div class="meta" aria-hidden="true">9:41 <svg width="51" height="13" viewBox="0 0 51 13" fill="currentColor"><path d="M0 11 11 1v10zm15-7q6-5 13 0l-6.6 8z"/><rect x="32" y="1.5" width="16" height="10" rx="2" stroke="currentColor" fill="none"/><rect x="34" y="3.5" width="12" height="6" rx="1"/><path d="M49 4h2v5h-2z"/></svg></div>
 <div class="phonehead">${row(`<svg class="u" width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M2 4h5v9a4 4 0 0 0 8 0V4h5v9a9 9 0 1 1-18 0z"/><path d="M10 4h2v9h-2z"/></svg>Unstoppable`)}<span class="sim">Simulation</span></div>
 <div class="walletBody">${walletContent(s)}</div></div></section>`
}
function playground(s) {
  const f = service === 'fieldwork',
    buyer = s.phase === 'purchased' && s.daysLeft === 30
  const label = labels[s.scenario]
  const title = f ? 'Alpine Echoes' : 'The Last Keeper'
  return `<div class="heading"><h1>Playground</h1><p>Simulate a download or reading pass. <a class="inline" href="#integration">Run the merchant services</a> ${btn('help', 'How it works', '', 'inline')}</p></div>
 <div class="stage"><div class="desktop">
 <div class="controls">${switcher()}${btn('cases', label + icon('down', 16), 'tune', 'soft', 'aria-haspopup="dialog"')}</div>
 <section class="browser" aria-label="${providers[service]} browser">
 <div class="bar"><span class="site">${icon('lock', 15)} ${s.phase === 'wrongIssuer' ? 'lookalike.example' : s.origin.slice(8)}</span>
 ${btn('freshBrowser', buyer ? 'Return in 22 days' : 'New browser', 'window', '', 'title="Drop the simulated site session and keep the wallet"')}</div>
 <div class="poster ${service}"><div class="hero">${word(f)}
 <h2>${title}</h2><p class="byline">${f ? (s.access ? 'Full collection' : 'Preview the soundscapes') : 'A winter at the edge of the sea'}</p>
 ${f ? player() : `<p class="lede">On the last morning of October, the relief boat brought a box of light bulbs and a pianist.</p>`}</div><div class="dock ${s.access ? 'issued' : ''}">${strip(s)}</div></div></section>
 <div class="tools">${btn('inspect', 'What the publisher sees', 'eye', '')}${btn('trace', 'View model activity', 'code', '')}</div>
 </div>${phone(s)}</div>
 <footer>${icon('info', 17)}<span>Local simulation · No real wallet or funds are used.</span></footer>`
}
function paint() {
  const s = snap()
  site(main, route, () =>
    route === 'integration'
      ? guide(s, switcher())
      : route === 'kit'
        ? kit(s, switcher(), walletContent(s), variant)
        : playground(s),
  )
  updateTime()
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
function act(task) {
  const s = snap()
  if (task === 'close') return dialog.close()
  if (task === 'cases') return cases(s)
  if (task === 'pay')
    return openDialog(
      'Simulate a shielded payment',
      `<p>Send <b>${service === 'fieldwork' ? '0.002' : '0.00125'} TAZ</b> to ${s.origin.slice(8)} for ${s.title} in this example.</p><p>This step models a separate send confirmation and a matched receipt at the publisher. No wallet is connected. No funds move.</p>${btn('confirmPayment', 'Simulate payment', 'check')}`,
    )
  if (task === 'help') return openDialog('How Paid Once works', help)
  if (task === 'read' && s.access?.kind === 'read')
    return openDialog('The Last Keeper', story, 'article')
  if (task === 'inspect' && s.phase === 'wrongIssuer')
    return openDialog(
      'What the unknown site sees',
      '<p>The wallet rejected lookalike.example before lookup. It sent no proof, order number or list of saved purchases.</p>',
    )
  if (task === 'inspect') return openDialog('What ' + providers[service] + ' sees', scope(s))
  if (task === 'trace')
    return openDialog(
      'Model activity',
      `<p>${providers[service]} · Local example</p>${s.events.length ? `<div class="events">${s.events.map((e) => `<div><b>${e.actor}</b><span>${e.action}</span></div>`).join('')}</div>` : '<p>This browser has no session. Restore the purchase to start a request.</p>'}<div class="links"><a href="#integration" class="action" data-do="close">View integration ${icon('arrow')}</a></div>`,
    )
  if (task === 'play' || task === 'next') return playback(task)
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
    stopAudio()
    service = task.slice(8)
    lab = createDemo(service)
  } else if (task.startsWith('case-')) {
    const id = task.slice(5),
      d = createDemo(service)
    if (route === 'kit') lab = d
    else saved[service] = d
    if (id !== 'ready') d.start(id)
  } else if (
    ['start', 'approve', 'decline', 'freshBrowser', 'retry', 'confirmPayment', 'enroll'].includes(task)
  ) {
    selected()[task]()
  } else return
  if (Boolean(s.access) !== Boolean(snap().access)) stopAudio()
  paint()
  const next = snap()
  if (task === 'freshBrowser') {
    const bar = $('.bar button')
    if (bar) {
      bar.innerHTML = icon('check') + ' Fresh browser'
      setTimeout(() => {
        if (bar.isConnected) bar.innerHTML = icon('window') + ' New browser'
      }, 1650)
    }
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
  if (route === 'playground' && small()) {
    if (reviewing || issues[next.phase])
      $('.dock').scrollIntoView({ block: 'start', behavior: 'instant' })
    else $('.browser').scrollIntoView({ block: 'center', behavior: 'instant' })
  } else if (route === 'kit' && small()) {
    if (reviewing) $('.demoStage .ticket').scrollIntoView({ block: 'start', behavior: 'instant' })
    else $('.demoStage').scrollIntoView({ block: 'center', behavior: 'instant' })
  } else if (focus && focus.getBoundingClientRect().bottom > innerHeight)
    focus.scrollIntoView({ block: 'nearest' })
}
document.addEventListener('click', (e) => {
  const target = e.target.closest('[data-do]')
  if (target) act(target.dataset.do)
})
document.addEventListener('keydown', (e) => {
  if (
    ['playground', 'kit'].includes(route) &&
    e.key === 'Escape' &&
    !dialog.open &&
    ['review', 'enroll'].includes(snap().phase)
  )
    act('decline')
})
function updateTime() {
  if (!$('.player')) return
  const current = audio.currentTime,
    max = sample()[2],
    playing = !audio.paused
  $('.timer').textContent = '0:' + String(Math.ceil(max - current)).padStart(2, '0')
  document
    .querySelectorAll('.wave i')
    .forEach((el, i) => el.classList.toggle('heard', i < (40 * current) / max))
  const b = $('.player button')
  b.innerHTML = icon(playing ? 'pause' : 'play')
  b.setAttribute('aria-label', (playing ? 'Pause ' : 'Play ') + tracks[track][0])
}
function stopAudio() {
  audio.pause()
  audio.currentTime = 0
}
async function playback(task) {
  if (task === 'next') {
    stopAudio()
    track = (track + 1) % tracks.length
    $('.player').outerHTML = player()
    $('.next').focus({ preventScroll: true })
  } else if (!audio.paused) return audio.pause()
  const url = new URL('audio/' + sample()[1], location.href).href
  if (audio.src !== url) audio.src = url
  try {
    await audio.play()
  } catch (e) {
    if (e.name !== 'AbortError')
      openDialog('Playback unavailable', '<p>Try reopening the playground in another browser.</p>')
  }
}
for (const e of ['pause', 'play', 'timeupdate', 'ended']) audio.addEventListener(e, updateTime)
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
let navigation = 0
async function navigate() {
  const revision = ++navigation
  if (dialog.open) dialog.close()
  stopAudio()
  route = routeId()
  main.removeAttribute('aria-busy')
  // Keep merchant demos optional. Missing audio or source assets must never
  // prevent entry to the SDK, trial, or independent wallet simulation.
  if ((route === 'playground' && !waves) || (route === 'integration' && !sources.try)) {
    main.replaceChildren()
    main.setAttribute('aria-busy', 'true')
    try {
      if (route === 'playground') waves = await fetch('./audio/waveform.json').then(r => r.json())
      else await loadCode()
    } catch {
      if (revision === navigation) {
        main.innerHTML = '<section class="heading"><h1>Sample unavailable</h1><p>Reload to try again or open the <a href="#quickstart">SDK guide</a>.</p></section>'
      }
      return
    } finally {
      if (revision === navigation) main.removeAttribute('aria-busy')
    }
  }
  if (revision !== navigation) return
  paint()
  window.scrollTo(0, 0)
}
window.addEventListener('hashchange', navigate)
navigate()
