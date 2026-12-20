import { offerCode, widgetCode, widgetHTML, guardCode } from './integration.mjs'
import { icon, btn, labels, strip } from './kit.mjs'
export const sources = {}
const esc = (t) => t.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const highlight = (t) =>
  esc(t).replace(
    /(\/\/[^\n]*)|('[^']*')|\b(import|from|export|function|const|return|if|let|for|null|of|new)\b/g,
    (v, c, s) => `<span class="src-${c ? 'comment' : s ? 'str' : 'key'}">${v}</span>`,
  )
export const source = (id, name = id + '.mjs') =>
  `<div class="source"><div class="sourceTitle"><b>${name}</b>${btn('copy-' + id, 'Copy', 'copy', '')}</div><pre tabindex="0"><code>${highlight(sources[id])}</code></pre></div>`
const intro = (title, desc) => `<div class="heading"><h1>${title}</h1><p>${desc}</p></div>`
const links = (items) =>
  `<div class="links">${items.map(([name, link]) => `<a class="file" href="${link}">${name} ${icon('arrow', 16)}</a>`).join('')}</div>`
export function guide(s, sw) {
  sources.serviceOffer = offerCode(s.service)
  sources.serviceWidget = widgetCode(s.service)
  sources.serviceGuard = guardCode
  return `<section class="documentation prose docs-examples">
  <h1>Merchant code</h1>
  <p>Your server defines the offer and enforces the current terms. The browser uses the same widget for both policies. <a href="#playground">Run both examples</a> to compare decisions.</p>
  ${sw}
  <h2>Define the offer</h2>
  <p>${s.service === 'fieldwork' ? 'A null duration keeps the original license active until a refund or revocation. Each session still expires.' : 'The merchant fixes the end date at the first confirmed payment. Returning after 22 days leaves eight days.'}</p>
  ${source('serviceOffer', 'Offer configuration')}
  <h2>Wire the checkout</h2>
  <p>Use the <a href="#quickstart">checkout markup</a> and supply the matching SKU. The browser checks for an existing session when the page opens.</p>
  ${source('serviceWidget', 'Browser example')}
  <h2>Protect the resource</h2>
  <p>Verify the merchant session on every request. Supply your own <b>servePurchase</b> function for this offer.</p>
  ${source('serviceGuard', 'HTTP handler excerpt')}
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
 <div class="columns bench"><section><div class="demoStage ${initial ? variant + '-sample' : ''} ${s.access ? 'issued' : ''}">${widget}</div>
 <div class="states">${Object.entries(labels)
   .filter(([id]) => id !== 'ended' || s.service === 'folio')
   .map(([id, name]) => btn('case-' + id, name, '', 'soft', `aria-pressed="${s.scenario === id}"`))
   .join('')}</div>
 ${s.access ? '' : btn('freshBrowser', 'New browser', 'window', 'soft')}
 <h2>Use the component</h2>
 <p>Select a style for a new browser. Once a request starts, every style shows the origin and a matching code. The wallet alone can approve it.</p>
 <details class="spec"><summary>View current markup</summary><p>Static HTML for this state. Styles are in <a href="kit.css">kit.css</a>. The sample controller handles clicks.</p>${source('markup', 'HTML')}</details>
 <details class="spec"><summary>Connect a restore button</summary><p>The kit shows visual variants. Use the SDK widget below for the merchant checkout. The server must protect the content.</p>${source('elements', 'HTML')}${source('usage', 'Browser module')}<a href="#quickstart">Complete the integration</a></details>
 ${links([
   ['SDK reference', '#api'],
   ['Component source', 'kit.mjs'],
 ])}</section>
 <section><div class="samples"><div class="walletBody">${body}</div></div>
 <p><a href="#wallet">Try the full wallet simulation</a></p><h2>Type and color</h2><p>DM Sans for the browser, Manrope for wallet decisions.</p>
 <div class="swatches">${[
   ['Ink', '#191828', 'white'],
   ['Restore', '#513bee', 'white'],
   ['Wallet', '#ffb700', 'black'],
   ['Ticket', '#fffcf5', 'black'],
 ]
   .map(([n, c, t]) => `<div style="background:${c};color:${t}"><strong>${n}</strong>${c}</div>`)
   .join('')}</div></section></div></section>`
}
