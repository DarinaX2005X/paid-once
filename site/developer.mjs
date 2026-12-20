import { icon } from './kit.mjs'
import { attachPreview } from './preview.mjs'
import { widgetHTML, widgetCode, guardCode, offerCode, mountExamples } from './integration.mjs'
import { source, sources } from './pages.mjs'
const steps = [
  [
    'Enroll at checkout',
    'Your service creates an order. With the buyer’s permission, the wallet saves a separate key for that purchase before any payment.',
    `// Merchant browser
await control.checkout()`,
    'The same order cannot be rebound to another key.',
  ],
  [
    'Confirm the payment',
    'Your server matches a confirmed shielded payment to that order. Set the terms once, whether you sell a lifetime license, a workshop or a month of service.',
    `// Trusted observer on the server
const receipt = issuer.observe(event)`,
    'Only a merchant-side observation can activate the purchase.',
  ],
  [
    'Restore access',
    'The buyer approves one order and types the wallet’s one-time code into the original browser. Your server checks the current terms before opening access.',
    `// Merchant browser
await control.restore()

// Server, on each protected read
const session = issuer.read(req, sku)`,
    'A repeat visit preserves the original expiry.',
  ],
]
const link = (where, title, style = 'go', ico = 'arrow') =>
  `<a class="${style}" href="#${where}">${title} ${icon(ico, 18)}</a>`
const cardText = `<h2>What counts as a purchase?</h2><p>You decide what a payment unlocks. A software license, a data export or a training course can each use a different delivery rule. Only orders enrolled through a participating checkout are eligible.</p>`
const benefits = `<div class="po-bottom"><div>${cardText}${link('trial', 'Test your own product')}</div>
<div><h2>What does the wallet share?</h2><p>Proof for a single purchase at your site. Your service can recognize that order again. Other services and wallet keys stay out of the request. The buyer needs the original authorized wallet.</p>${link('wallet', 'Open Unstoppable simulation')}</div></div>`
function home(root) {
  root.innerHTML = `<div class="po-site">
 <section class="po-hero">
 <div class="po-copy"><h1>Add a <span>restore <br>button</span> to your <br>Zcash checkout</h1>
 <p>Restore access in a new browser with the original wallet. No email or account required.</p>
 <div class="po-ctas">${link('examples', 'Run both stores', 'action', 'play')}${link('quickstart', 'SDK quickstart', 'file', 'code')}</div>
 <div class="po-limit">${icon('info', 17)} <span>Only purchases saved at checkout can be restored.</span></div>

 </div>
 <div class="po-try" aria-label="Interactive software license example"></div>
 </section>
 <section class="po-path"><h2>How the integration works</h2>
 <div class="po-steps"><div class="po-choices" role="group" aria-label="Integration steps">${steps.map(([name, detail], i) => `<button data-step="${i}"><span>${icon(['wallet', 'check', 'restore'][i], 22)}</span><div><strong>${name}</strong><p>${detail}</p></div>${icon('right', 18)}</button>`).join('')}</div>
 <div class="po-chosen"></div></div></section>${benefits}
 <div class="po-faq"><h2>Before you integrate</h2>
 ${[
   [
     'Can I add this to a live checkout today?',
     'Start with the SDK and its two sandbox examples. Payments are simulated. Before live use, review the issuer, wallet, chain observation, backup handling and deployment security. This pilot is for development only.',
   ],
   [
     'What does my service have to run?',
     'You own the catalog, checkout, payment observer, grant policy and protected route. The SDK handles purchase binding, requests, retries and session checks. The wallet holds the approval key for each purchase.',
   ],
   [
     'Can a customer recover an older order?',
     'Only if a key was saved for it at checkout. Existing orders would need a separate migration process. A copied receipt or transaction ID cannot open them.',
   ],
   [
     'What happens if the phone is lost?',
     'This design handles a lost browser session while the original authorized wallet survives. It cannot recreate a missing device key from a seed. Any exception depends on your service’s support policy.',
   ],
 ]
   .map(([q, a]) => `<details><summary>${q}${icon('down', 18)}</summary><p>${a}</p></details>`)
   .join('')}</div>
 <div class="po-end">${link('api', 'API reference')}${link('android', 'Android testnet APK')}${link('boundaries', 'Architecture')}${link('examples', 'Run examples')}</div></div>`
  function focusStep(i) {
    const [name, , line, point] = steps[i]
    root.querySelectorAll('[data-step]').forEach((b, n) => b.setAttribute('aria-pressed', String(i === n)))
    root.querySelector('.po-chosen').innerHTML =
      `<div><span>${icon('code', 18)} SDK usage</span><pre><code>${line}</code></pre></div><div><p>${point}</p>${link(i === 2 ? 'errors' : 'api', i === 2 ? 'Explore errors' : 'Read the API')}</div>`
  }
  root.querySelectorAll('[data-step]').forEach((b) => (b.onclick = () => focusStep(Number(b.dataset.step))))
  focusStep(0)
  return attachPreview(root.querySelector('.po-try'))
}
function quickstart(root) {
  sources.commands = 'npm ci\nnpm start'
  sources.runLab = 'node lab/compare.mjs fieldwork\nnode lab/compare.mjs folio\nnode lab/fieldwork.mjs\nnode lab/folio.mjs'
  sources.offer = offerCode('fieldwork')
  sources.browser = widgetCode('fieldwork')
  sources.html = widgetHTML
  sources.guard = guardCode
  sources.custom = 'npm run merchant -- offer.json'
  sources.issuer = `import { createIssuer } from './packages/issuer/index.mjs'
import { randomBytes } from 'node:crypto'

${sources.offer}

const issuer = createIssuer({
  origin: 'http://127.0.0.4:4244',
  walletOrigin: 'http://127.0.0.5:4245',
  dbPath: './orders.sqlite',
  network: 'sandbox',
  offers: [offer],
  // Sandbox labels only. Never use these for payments.
  reserveReceiver: () => 'sim_' + randomBytes(16).toString('hex')
})`
  root.innerHTML = `<section class="quick">
 <h1>SDK quickstart</h1>
 <p class="po-lead">Run a purchase and restore on your own machine, then adapt the offer to your service.</p>
 <div class="quick-links"><a class="action" href="/paid-once.zip" download>${icon('download')} Download web SDK</a>${link('examples', 'Run examples', 'file', 'code')}</div>
 <p>The web project includes the browser component, Node issuer, test wallet and runnable examples. The <a href="#android">Android fork</a> has its own build. No registry package or funds are required.</p>
 <h2>Start the sandbox</h2>
 <p>Use Node.js 22.15 or newer. Extract the archive and run these commands from its root. Installation needs network access. If the local services are already running, skip this step.</p>
 ${source('commands', 'Terminal')}
 <p>Run <b>npm test</b> in the project root to check the SDK. See <a href="/docs/setup.md">setup</a> and <a href="/docs/testing.md">test coverage</a> for details.</p>
 <h2>Check both access rules</h2>
 <p>Open <a href="#examples">Examples</a> or run the commands below in another terminal. The comparison preserves both purchases and their separate test keys across a 22-day return. The selected merchant refuses a browser, lets it retry, then revokes the purchase while the other store stays open. Individual examples run separately.</p>
 ${source('runLab', 'Terminal')}
 <p>The license stays permanent. The timed offer keeps eight days. Declining leaves the resource locked. These examples use the actual SDK with a test holder and simulated settlement. No funds move.</p>
 <h2>Try your own checkout</h2>
 <p>Choose <a href="#trial">Try SDK</a>. Enter your product and save <b>offer.json</b> next to package.json in the extracted SDK. Run this in a second terminal.</p>
 ${source('custom', 'Terminal')}
 <p>Open the local checkout address printed by the command. Save the purchase in the browser wallet, simulate payment and approve access. Type the new eight-digit code on your original merchant tab. End the session, then restore. You should see the same license. Another buyer of that product gets a different one.</p>
 <p>The sandbox binds a dedicated pair of loopback origins. It never contacts your domain. The Android test build has its own narrower trust list.</p>
 <h2>Define a merchant offer</h2>
 <p>The excerpts below use the runner’s default origins. Use a dedicated database outside the public directory and a unique receiver per order.</p>
 ${source('issuer', 'Merchant server · sandbox')}
 <p>The amount is a string in zatoshis. A null duration means permanent access. Restrict <b>observe()</b> to a trusted merchant process. A browser callback or a transaction ID cannot confirm payment.</p>
 <h2>Protect the resource</h2>
 <p>In your asynchronous Node request handler, let the issuer handle its own routes first. Supply your own <b>servePurchase</b> function. Keep private files outside any public static folder. For an individual license, use <b>issuer.resolvePurchase(req, offer.sku)</b> to look up the original order on your server. Send only the requested license to its owner.</p>
 ${source('guard', 'Merchant request handler')}
 <h2>Add the browser component</h2>
 <p>Serve the browser package at <b>/sdk/</b> on the merchant origin. Provide the local QR renderer at <b>/vendor/qr.js</b>. The sample server wires both. Put this markup in the checkout page.</p>
 ${source('html', 'Checkout page')}
 ${source('browser', 'access.js')}
 <p>The widget starts checkout or restoration, displays the code and polls your issuer. Call <b>resume()</b> after mounting. The server decides on every protected read, including after the session expires. The browser and issuer package folders each contain TypeScript declarations and integration notes.</p>
 <h2>Before using testnet</h2>
 <p>Read the <a href="#boundaries">trust boundaries</a>, <a href="/docs/contract.md">wire contract</a> and <a href="/docs/security.md">security notes</a>. A testnet issuer needs a separate database, a compatible wallet, a shielded receiver per order and independent confirmation. The sandbox test wallet cannot authorize testnet payments.</p>
 <div class="po-end">${link('api', 'API reference')}${link('errors', 'Errors and retries')}${link('examples', 'Compare examples')}${link('kit', 'Components')}</div>
 </section>`
}

function android(root) {
  root.innerHTML = `<section class="quick"><h1>Unstoppable on Android</h1>
  <p class="po-lead">The wallet saves a separate key for each purchase. On a new computer, only the original wallet can approve a return.</p>
  <div class="quick-links"><a class="action" href="https://github.com/DarinaX2005X/paid-once/releases/download/v0.2.0-testnet/Paid-Once-Testnet.apk">Download testnet APK ${icon('arrow')}</a>${link('wallet', 'Try in browser', 'file')}</div>
  <p>For ARM Android 9+ with a screen lock. This is a debug-signed testnet fork. Create a disposable test wallet and never import a personal seed. Native checkout needs the two local merchants and USB forwarding. To try the flow immediately, choose the browser simulation.</p>
  <p><a href="https://github.com/DarinaX2005X/paid-once/releases/tag/v0.2.0-testnet">Release and checksum</a> · <a href="/docs/android.md">Device setup</a></p>
  <h2>What ran on the phone</h2>
  <p>On December 20, two merchants independently matched shielded testnet payments. A fresh browser opened each purchase after approval on a Samsung phone running Android 14. The timed pass kept its original expiry. Declining another request left the browser locked.</p>
  <p>The updated Android build also scanned a fresh recovery request with the camera. The phone matched the browser code. A refusal kept the protected resource at HTTP 403. A later upgrade required the wallet’s separate eight-digit code even after approval.</p>
  <p><a href="/docs/device-trial.md">Read the device and payment evidence</a></p>
  <h2>Choose the right wallet</h2>
  <p>Use the browser test wallet for the merchant sandbox. The phone shown on this site is a separate interactive simulation with fictional purchases. Neither one proves that a native payment took place.</p>
  <p>For the Android fork, use the source repository and the <a href="/docs/android.md">native setup instructions</a>. Check the required build, supported device, network and recorded verification before attempting a test. Never import a personal seed into a development wallet.</p>
  <h2>What a restore asks for</h2>
  <p>Start on your own laptop. Open the request in the wallet. Check the exact merchant, product and both groups of digits. Decline a forwarded request even when the code matches. Someone else could have started it.</p>
  <p>The six digits on both screens are for comparison. After approving, enter the new eight digits from the wallet on your own original merchant page. Never share this code. Approval shares proof for one enrolled order. It cannot pay an invoice or extend a pass. The merchant checks refunds and expiry before opening a browser session.</p>
  <h2>What stays on the phone</h2>
  <p>The purchase record and approval key belong to this wallet. A receipt, viewing key or wallet seed alone cannot recreate a lost order key. A lost device needs separate support from the merchant.</p>
  <div class="po-end">${link('boundaries', 'Trust boundaries')}${link('quickstart', 'Run the sandbox')}</div></section>`
}
export function mountDeveloper(root, route) {
  if (route === 'home') return home(root)
  if (route === 'examples') return mountExamples(root)
  if (route === 'android') return android(root)
  return quickstart(root)
}
