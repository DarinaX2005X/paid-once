import { icon } from './kit.mjs'
const docs = {
  quickstart: 'Quickstart',
  integration: 'Examples',
  api: 'API reference',
  errors: 'Errors & retries',
  boundaries: 'Architecture',
  android: 'Android',
  model: 'Model methods',
  'model-errors': 'Model outcomes',
}
const titles = {
  home: 'Restore Zcash purchases',
  wallet: 'Unstoppable Wallet',
  trial: 'Try the SDK',
  playground: 'Playground',
  kit: 'Design kit',
  ...docs,
}
const nav = document.querySelector('.mast')
const menu = nav.querySelector('.mobile-nav')
const links = nav.querySelector('.destinations')
links.id = 'links'
nav.querySelector('.wallet-entry').insertAdjacentHTML('afterbegin', icon('wallet'))
function fold(open) {
  nav.classList.toggle('menu', open)
  menu.setAttribute('aria-expanded', open)
}
menu.onclick = () => fold(!nav.classList.contains('menu'))
document.addEventListener('click', (e) => {
  if (!e.target.closest('.mobile-nav')) fold(false)
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && nav.classList.contains('menu')) {
    fold(false)
    menu.focus()
  }
})
export const routeId = () =>
  Object.hasOwn(titles, location.hash.slice(1)) ? location.hash.slice(1) : 'home'
const docNav = (route) =>
  `<div class="doc-grid"><nav class="doc-index" aria-label="Developer documentation">${Object.entries(
    docs,
  )
    .map(
      ([id, name], i) =>
        `<a href="#${id}" ${id === route ? 'aria-current="page"' : ''}>${icon(['play', 'window', 'code', 'restore', 'shield', 'wallet', 'play', 'tune'][i], 17)}${name}</a>`,
    )
    .join('')}</nav><article class="doc-content"></article></div>`
// Keep authored offers and the simulated phone in this tab only.
const retained = new Map()
let cleanup,
  epoch = 0
function css(name) {
  if (!document.querySelector('link[href="' + name + '.css"]')) {
    const l = document.createElement('link')
    l.rel = 'stylesheet'
    l.href = name + '.css'
    document.head.append(l)
  }
}
export async function site(main, route, legacy) {
  const stamp = ++epoch
  if (typeof cleanup === 'function') cleanup()
  cleanup = null
  document.body.dataset.route = route
  document.title = 'Paid Once · ' + titles[route]
  for (const a of nav.querySelectorAll('a:not(.brand)')) {
    if (a.hash === '#' + (Object.hasOwn(docs, route) ? 'quickstart' : route))
      a.setAttribute('aria-current', 'page')
    else a.removeAttribute('aria-current')
  }
  let dest = main
  if (Object.hasOwn(docs, route)) {
    main.innerHTML = docNav(route)
    dest = main.querySelector('.doc-content')
  } else main.replaceChildren()
  if (['playground', 'kit', 'integration'].includes(route)) {
    dest.innerHTML = legacy()
    return
  }
  if (retained.has(route)) {
    const live = retained.get(route)
    main.append(live)
    live.dispatchEvent(new Event('resume'))
    return
  }
  const name =
    route === 'wallet'
      ? 'wallet'
      : route === 'trial'
        ? 'trial'
        : ['model', 'model-errors', 'boundaries', 'api', 'errors'].includes(route)
          ? 'reference'
          : 'developer'
  try {
    css(name)
    const mod = await import('./' + name + '.mjs')
    if (stamp !== epoch) return
    const keep = route === 'wallet' || route === 'trial'
    if (keep) {
      dest = document.createElement('div')
      main.replaceChildren(dest)
    }
    const dispose = mod['mount' + name[0].toUpperCase() + name.slice(1)](dest, route)
    if (keep) retained.set(route, dest)
    else cleanup = dispose
  } catch (e) {
    console.error(e)
    if (stamp === epoch)
      dest.innerHTML =
        '<div class="heading"><h1>Page unavailable</h1><p>Reload the developer site or <a href="#playground">try the two service examples</a>.</p></div>'
  }
}
