import { shops, shopLink, offerCode, widgetCode, widgetHTML, guardCode } from './integration.mjs'
import { icon, btn, labels, strip, providers } from './kit.mjs'
export const sources = {}
export async function loadCode() {
  const loaded = await Promise.all(
    ['restore', 'fieldwork', 'folio', 'try'].map(async (id) => {
      const r = await fetch('./examples/' + id + '.mjs')
      if (!r.ok) throw Error('Example missing')
      return [id, (await r.text()).trim()]
    }),
  )
  Object.assign(sources, Object.fromEntries(loaded))
}
const esc = (t) => t.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const highlight = (t) =>
  esc(t).replace(
    /(\/\/[^\n]*)|('[^']*')|\b(import|from|export|function|const|return|if|let|for|null|of|new)\b/g,
    (v, c, s) => `<span class="src-${c ? 'comment' : s ? 'str' : 'key'}">${v}</span>`,
  )
export const source = (id, name = id + '.mjs') =>
  `<div class="source"><div class="sourceTitle"><b>${name}</b>${btn('copy-' + id, 'Copy', 'copy', '')}</div><pre tabindex="0"><code>${highlight(sources[id])}</code></pre></div>`
export const help = `<p>A customer bought a sound pack or reading pass with Zcash. Their browser is new. Their original phone still holds the key for that purchase.</p>
 <p><b>On the site</b> choose Restore purchase. In the Android flow, scan the request with Unstoppable. This simulation passes it to the phone for you.</p>
 <p><b>In the wallet</b> compare the domain and code with your own browser. Approve only a request you started. A forwarded code could open someone else’s browser.</p>
 <p><b>The publisher</b> checks the original order and grants this browser access. Refunded orders and expired passes stay closed.</p>
 <p>Choose First purchase to see how the key was saved. All approvals and payments here are simulated.</p>`
export const story = `<p>On the last morning of October, the relief boat brought a box of light bulbs and a pianist. The bulbs were for the tower. The pianist was for the house on the next island, but nobody had thought to tell him there were two.</p>
 <p>“You can wait here,” I said. “She’ll be back on Thursday.”</p>
 <p>He took this rather well. By lunchtime he had fixed the loose latch on the pantry door. By supper he knew the names of the six boats that still worked the western bank. We ate potatoes at the kitchen table and listened to the weather roll a handful of gravel against the glass.</p>
 <p>At midnight I took him up to the lantern room. He stood for a long time with his hand on the brass rail. A beam swept across the water, turning the white tops of the waves into a line of notes on a black page.</p>
 <p>“Twenty seconds,” he said.</p>
 <p>“Between flashes?”</p>
 <p>“Between the end of one phrase and the start of the next.”</p>
 <p>When the supply boat came back he left me his tuning fork. In December the engineers put the light on a clock and sent me home. I still have the fork. Some evenings I tap it against the kitchen table and count to twenty before I lift it to my ear.</p>`
export function scope(s) {
  let sent = s.linked
  const blocked = ['wrongIssuer', 'unavailable'].includes(s.phase)
  return `<p>${sent ? 'This publisher can link an approved return to its original order.' : blocked ? 'No purchase proof reached this publisher.' : 'This browser has no previous order reference. The publisher knows its own checkout records.'}</p>
 <div class="events"><b>Site</b><span>${s.origin.slice(8)}</span><b>Offer</b><span>${s.sku}</span>
 <b>Order</b><span>${sent ? s.orderId + ' · shared on approval' : 'No order disclosed by this browser'}</span>
 <b>Access</b><span>${s.access ? (s.daysLeft === null ? 'Download available' : s.daysLeft + ' days left') : 'No browser session'}</span></div>
 <p><b>Stays in the wallet</b> · The private key and the list of purchases from other publishers.</p>
 <p>Real publishers could still correlate network addresses and timing. These examples run together on one page. This view illustrates the intended boundary.</p>
 <a class="file" target="_blank" href="/docs/security.md">Privacy review ${icon('arrow')}</a>`
}
const intro = (title, desc) => `<div class="heading"><h1>${title}</h1><p>${desc}</p></div>`
const links = (items) =>
  `<div class="links">${items.map(([name, link]) => `<a class="file" href="${link}" target="_blank" rel="noopener">${name} ${icon('arrow', 16)}</a>`).join('')}</div>`
export function guide(s, sw) {
  const f = s.service === 'fieldwork'
  const { origin, name } = shops[s.service]
  sources.serviceOffer = offerCode(s.service)
  sources.serviceWidget = widgetCode(s.service)
  sources.serviceGuard = guardCode
  return `<section class="documentation prose docs-examples">
 <h1>Two integrations</h1><p>The same browser SDK and issuer protect a download and a reading pass. Each service owns its database and delivery route.</p>
 ${sw}<h2>${name}’s delivery rule</h2>
 <p>${f ? 'Fieldwork serves the archive while the purchase stays active. A refund blocks future downloads but cannot recall saved files.' : 'Folio grants 30 days from payment. A reader who returns after 22 days gets eight more days. The offline playground can simulate that time jump.'}</p>
 <div class="merchant-links">${shopLink(s.service)}<code>${origin}</code></div>
 <p>Start the <a href="#quickstart">local services</a> first. See <b>merchants/${s.service}/public/</b> for the storefront and <b>tools/server.mjs</b> for the HTTP handlers.</p>
 ${source('serviceOffer', 'Offer configuration')}
 <h2>Wire the checkout</h2>
 <p>Use the <a href="#quickstart">checkout markup</a> and supply the matching SKU. The browser checks for an existing session when the page opens.</p>
 ${source('serviceWidget', 'Browser example')}
 <h2>Guard the content</h2>
 <p>Check the merchant session each time. The excerpt below assumes your application implements <b>servePurchase</b> for this offer.</p>
 ${source('serviceGuard', 'HTTP handler excerpt')}
 <details><summary>Compare the offline model</summary>
 <p>The <a href="#playground">Playground</a> uses separate in-memory examples. Inside <b>site/</b> in the <a href="/paid-once.zip" download>web SDK archive</a>, run <b>node examples/try.mjs</b>. These helper functions deliberately simulate the wallet.</p>
 ${source(s.service)}${source('restore')}${source('try')}</details>
 <div class="po-end"><a href="#trial">Try your own product</a><a href="#api">SDK reference</a></div>
 </section>`
}
export function kit(s, sw, body, variant) {
  const modes = { ticket: 'Ticket', button: 'Button', text: 'Text link' }
  const initial = s.phase === 'locked'
  const widget =
    initial && variant !== 'ticket'
      ? btn('start', 'Restore purchases', 'restore', variant === 'text' ? 'inline' : 'action')
      : strip(s)
  sources.markup = widget.replace('data-do="start"', 'data-do="start" type="button"')
  sources.usage = widgetCode(s.service)
  sources.elements = widgetHTML
  return `<section class="documentation prose">${intro('Restore components', 'Try the button, receipt and wallet sheet together. Each scenario starts a new simulation.')}
 <div class="bench-tools">${sw}<div class="switch variant" role="group" aria-label="Restore component">${Object.entries(
   modes,
 )
   .map(([id, name]) => btn('variant-' + id, name, '', '', `aria-pressed="${variant === id}"`))
   .join('')}</div></div>
 <div class="columns bench"><section><div class="demoStage ${s.service} ${initial ? variant + '-sample' : ''} ${s.access ? 'issued' : ''}">${widget}</div>
 <div class="states">${Object.entries(labels)
   .filter(([id]) => id !== 'ended' || s.service === 'folio')
   .map(([id, name]) => btn('case-' + id, name, '', 'soft', `aria-pressed="${s.scenario === id}"`))
   .join('')}</div>
 ${btn('freshBrowser', 'New browser', 'window', 'soft')}
 <h2>Use the component</h2>
 <p>Select a style for a new browser. Once a request starts, every style shows the origin and a matching code. The wallet alone can approve it.</p>
 <details class="spec"><summary>View current markup</summary><p>Static HTML for this state. Styles are in <a href="kit.css">kit.css</a>. The sample controller handles clicks.</p>${source('markup', 'HTML')}</details>
 <details class="spec"><summary>Connect a restore button</summary><p>The kit shows visual variants. Use the SDK widget below for the merchant checkout. The server must protect the content.</p>${source('elements', 'HTML')}${source('usage', 'Browser module')}<a href="#quickstart">Complete the integration</a></details>
 ${links([
   ['SDK reference', '#api'],
   ['Component source', 'kit.mjs'],
 ])}</section>
 <section><div class="samples"><div class="walletBody">${body}</div></div>
 <p><a href="#wallet">Try the full wallet simulation</a></p><h2>Type and color</h2><p>DM Sans for the browser, Manrope for wallet decisions and <span style="font-family:Fraunces">Fraunces for Folio</span>.</p>
 <div class="swatches">${[
   ['Ink', '#191828', 'white'],
   ['Restore', '#513bee', 'white'],
   ['Wallet', '#ffb700', 'black'],
   ['Ticket', '#fffcf5', 'black'],
 ]
   .map(([n, c, t]) => `<div style="background:${c};color:${t}"><strong>${n}</strong>${c}</div>`)
   .join('')}</div></section></div></section>`
}
