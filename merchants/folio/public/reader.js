import { mountPaidOnce } from '/sdk/index.js'

const $ = selector => document.querySelector(selector)
const reader = $('dialog')
const notice = $('#notice')
const formatEnd = new Intl.DateTimeFormat('en', {
  dateStyle: 'medium', timeStyle: 'short'
})
let access
let request
let deadline

function clearPages() {
  request?.abort()
  if (reader.open) reader.close()
  $('#pages').replaceChildren()
}
reader.addEventListener('close', clearPages)

function updateTerm() {
  clearTimeout(deadline)
  const end = access.snapshot().session?.entitlementEndsAt
  if (!end) return
  const remaining = end - Date.now()
  if (remaining <= 0) {
    clearPages()
    $('#delivery').hidden = true
    notice.textContent = 'The reading period has ended.'
    return
  }
  const days = Math.ceil(remaining / 86400000)
  $('#term').textContent = days === 1 ? 'Last day of reading' : days + ' days left'
  $('#deadline').textContent = 'Pass ends ' + formatEnd.format(end)
  $('#delivery').hidden = false
  deadline = setTimeout(updateTerm, Math.min(60000, remaining))
}

// Each open makes a fresh, protected read. Do not put a reusable URL in storage.
$('#read').onclick = async () => {
  if (access.snapshot().phase !== 'granted' || request) return
  const job = request = new AbortController()
  $('#read').disabled = true
  notice.textContent = 'Opening Soundings…'
  try {
    const response = await fetch('/content', {
      cache: 'no-store', redirect: 'error', mode: 'same-origin', signal: job.signal
    })
    if ([401, 403].includes(response.status)) {
      await access.resume()
      notice.textContent = 'Access closed. Restore your pass to read again.'
      return
    }
    if (!response.ok) throw new Error()
    const page = new DOMParser().parseFromString(await response.text(), 'text/html')
    const story = page.querySelector('article')
    if (!story) throw new Error()
    if (job.signal.aborted || access.snapshot().phase !== 'granted') return
    $('#pages').replaceChildren(story)
    notice.textContent = ''
    reader.showModal()
    reader.scrollTop = 0
  } catch (error) {
    if (error.name !== 'AbortError') notice.textContent = 'Story unavailable. Try again.'
  } finally {
    request = null
    $('#read').disabled = false
  }
}

try {
  const response = await fetch('/config.json', { cache: 'no-store' })
  if (!response.ok) throw new Error()
  const { sku, title, mode, amountZat, durationDays, walletOrigin } = await response.json()
  if (sku !== 'reading-pass' || !Number.isInteger(durationDays) || durationDays < 1 ||
      !['sandbox', 'testnet'].includes(mode) || !/^[1-9]\d*$/.test(amountZat)) throw new Error()
  $('#network').textContent = mode === 'sandbox'
    ? 'Sandbox · Simulated payment only' : 'Zcash testnet · Test coins only'
  access = mountPaidOnce($('#checkout'), {
    sku, title, mode, walletOrigin, watchSession: true,
    description: 'One payment · No automatic renewal',
    checkoutLabel: 'Buy for ' + Number(amountZat) / 1e8 + ' TAZ',
    onGranted: updateTerm,
    onChange({ phase, operation }) {
      notice.textContent = ''
      if (phase !== 'granted' && !(phase === 'loading' && operation === 'resume')) {
        clearTimeout(deadline)
        clearPages()
        $('#delivery').hidden = true
      }
      if (phase === 'challenge') $('#checkout').scrollIntoView({ block: 'nearest' })
    }
  })
  await access.resume()
} catch {
  $('#checkout').textContent = 'Folio is unavailable. Reload to check access again.'
}
