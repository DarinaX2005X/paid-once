import { mountPaidOnce } from '/sdk/index.js'

const $ = (id) => document.getElementById(id)
const startingHint = $('detail').textContent
let request

function locked() {
  request?.abort()
  $('license').hidden = true
  $('license').textContent = ''
  $('retry').hidden = true
  $('status').textContent = 'License locked'
  $('detail').textContent = startingHint
}

async function fetchLicense() {
  locked()
  const current = (request = new AbortController())
  $('status').textContent = 'Checking your license…'
  $('detail').textContent = ''
  try {
    const response = await fetch('/license', {
      mode: 'same-origin',
      credentials: 'same-origin',
      redirect: 'error',
      cache: 'no-store',
      signal: current.signal,
    })
    if (response.status === 403) {
      if (!current.signal.aborted) await client.resume()
      return
    }
    const data = await response.json()
    if (!response.ok || !data.ok || typeof data.license !== 'string') throw Error()
    if (current.signal.aborted) return
    $('status').textContent = 'Your license'
    $('license').textContent = data.license
    $('license').hidden = false
    $('detail').textContent =
      'Each order has its own license. Only a fresh wallet approval can open it in another browser.'
  } catch {
    if (current.signal.aborted) return
    $('status').textContent = 'License unavailable'
    $('detail').textContent = 'Check your connection and retry. No new purchase is needed.'
    $('retry').hidden = false
  }
}

let client
$('retry').onclick = fetchLicense
try {
  const response = await fetch('/config.json', {
    mode: 'same-origin',
    redirect: 'error',
    cache: 'no-store',
  })
  if (!response.ok) throw Error()
  const { sku, title, durationDays, amountZat, mode, walletOrigin } = await response.json()
  if (mode !== 'sandbox') throw Error()
  const term =
    durationDays === null ? 'Permanent access' : durationDays + (durationDays === 1 ? ' day' : ' days')
  $('product').textContent = title
  $('terms').textContent = sku + ' · ' + term
  client = mountPaidOnce($('checkout'), {
    sku,
    mode,
    walletOrigin,
    title,
    watchSession: true,
    description: 'Simulated Zcash checkout',
    checkoutLabel: 'Buy for ' + (Number(amountZat) / 1e8).toFixed(8).replace(/\.?0+$/, '') + ' TAZ',
    onChange(state) {
      if (state.phase !== 'granted') locked()
      if (state.phase === 'finishRequired')
        $('detail').textContent = 'Enter the one-time code from your wallet above to open your license.'
    },
    onGranted: fetchLicense,
  })
  await client.resume()
} catch {
  $('product').textContent = 'Offer unavailable'
  $('terms').textContent = 'Check that your local sandbox is running and reload this page.'
}
