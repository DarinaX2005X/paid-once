import { icon } from './kit.mjs'

// These two origins are independent sandbox services. The visual examples in
// site/examples use isolated, in-memory fixtures and never contact the issuers.
export const shops = {
  fieldwork: {
    name: 'Fieldwork',
    sku: 'alpine-echoes',
    title: 'Alpine Echoes',
    origin: 'http://127.0.0.1:4211',
    amountZat: '200000',
    durationDays: null,
  },
  folio: {
    name: 'Folio',
    sku: 'reading-pass',
    title: '30-day reading pass',
    origin: 'http://localhost:4232',
    amountZat: '125000',
    durationDays: 30,
  },
}

export function shopLink(id) {
  const shop = shops[id]
  return `<a class="merchant-link" target="_blank" rel="noopener noreferrer" href="${shop.origin}/">
    ${icon(id === 'fieldwork' ? 'music' : 'book', 18)} ${shop.name} ${icon('arrow', 16)}</a>`
}

export function shopLinks() {
  return `<div class="merchant-links">${shopLink('fieldwork')}${shopLink('folio')}</div>`
}

export function offerCode(id) {
  const { sku, title, amountZat, durationDays } = shops[id]
  return `const offer = {
  sku: '${sku}',
  title: '${title}',
  amountZat: '${amountZat}',
  durationDays: ${durationDays}
}`
}

export function widgetCode(id) {
  const { sku, title } = shops[id]
  return `import { mountPaidOnce } from '/sdk/index.js'

const access = document.querySelector('#access')
const content = document.querySelector('#content')
const control = mountPaidOnce(access, {
  sku: '${sku}',
  title: '${title}',
  mode: 'sandbox',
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

export const walkthrough = `<ol class="sandbox-steps">
  <li>Open one service. Choose <b>Buy</b> and <b>Open test wallet</b>. Compare the site and code on your own screens. Save the order in the wallet tab.</li>
  <li>Return to the service and choose <b>Simulate payment</b>. Open the test wallet again to approve access. The merchant checks the session before serving the purchase.</li>
  <li>End the session. Select <b>Restore purchase</b> and approve the new code in the original test wallet. The same purchase opens with its original terms.</li>
  <li>Repeat with the other service. Each merchant keeps separate orders. Decline once to check that the browser stays locked.</li>
</ol>`
