import { mountPaidOnce } from '/sdk/index.js'

const $ = selector => document.querySelector(selector)
const tracks = [
  ['summit-bells', 'Summit Bells', 34],
  ['glacial-stream', 'Glacial Stream', 28],
  ['snowline', 'Snowline', 32]
]
const audio = $('audio')
let index = 0
let full = false
let player
let waves
let transfer

function selectTrack() {
  audio.pause()
  const [slug, title] = tracks[index]
  audio.src = full ? '/content?track=' + slug : '/preview-' + slug + '.wav'
  $('#track').textContent = title
  $('#audio-error').textContent = ''
  const samples = waves?.[(full ? '' : 'preview-') + slug + '.wav'] ?? []
  $('.wave').replaceChildren(...samples.filter((_, i) => !(i % 2)).map(value => {
    const bar = document.createElement('i')
    bar.style.height = Math.max(2, Math.round(value * 23)) + 'px'
    return bar
  }))
  showProgress()
}
function showProgress() {
  const playing = !audio.paused && !audio.ended
  const duration = Number.isFinite(audio.duration) ? audio.duration : full ? tracks[index][2] : 4
  const seconds = Math.ceil(Math.max(0, duration - audio.currentTime))
  $('#remaining').textContent = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
  $('#play').ariaLabel = (playing ? 'Pause ' : 'Play ') + tracks[index][1]
  $('#transport').setAttribute('d', playing ? 'M5 3h5v18H5zM14 3h5v18h-5z' : 'M6 3v18l15-9z')
  $('.wave').querySelectorAll('i').forEach((bar, i, list) =>
    bar.classList.toggle('heard', i < list.length * audio.currentTime / duration))
}
async function play() {
  $('#audio-error').textContent = ''
  try {
    await audio.play()
  } catch (error) {
    if (error.name !== 'AbortError') {
      $('#audio-error').textContent = 'Audio unavailable. Try playing this track again.'
      if (full) await player.resume()
    }
  }
}
for (const event of ['timeupdate', 'pause', 'play', 'loadedmetadata', 'ended'])
  audio.addEventListener(event, showProgress)
$('#play').onclick = () => audio.paused ? play() : audio.pause()
$('#next').onclick = () => {
  index = (index + 1) % tracks.length
  selectTrack()
  play()
}
selectTrack()
fetch('/waveform.json').then(r => r.json()).then(data => {
  waves = data
  if (audio.paused && !audio.currentTime) selectTrack()
}).catch(() => { /* Playback remains available without artwork. */ })

// A grant changes the source, keeping the listener's chosen track.
function setAccess(active) {
  if (active === full) return
  full = active
  if (!active) transfer?.abort()
  $('#delivery').hidden = !active
  $('#caption').textContent = active ? 'Play the full soundscapes' : 'Preview the soundscapes'
  selectTrack()
}

$('#download').onclick = async () => {
  if (!full || transfer) return
  const job = transfer = new AbortController()
  $('#download').disabled = true
  $('#notice').textContent = 'Preparing the archive…'
  try {
    const response = await fetch('/content', {
      signal: job.signal, cache: 'no-store', mode: 'same-origin', redirect: 'error'
    })
    if (!response.ok) {
      if ([401, 403].includes(response.status)) {
        await player.resume()
        $('#notice').textContent = 'Access closed. Restore your purchase to download again.'
        return
      }
      throw new Error('unavailable')
    }
    const blob = await response.blob()
    if (job.signal.aborted || !full) return
    const link = document.createElement('a')
    link.download = 'alpine-echoes.zip'
    link.href = URL.createObjectURL(blob)
    document.body.append(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(link.href), 60000)
    $('#notice').textContent = 'Download started.'
  } catch (error) {
    if (error.name !== 'AbortError') $('#notice').textContent = 'Download interrupted. Try again.'
  } finally {
    transfer = null
    $('#download').disabled = false
  }
}

try {
  const response = await fetch('/config.json', { cache: 'no-store' })
  if (!response.ok) throw new Error()
  const { sku, title, amountZat, durationDays, mode, walletOrigin } = await response.json()
  if (sku !== 'alpine-echoes' || durationDays !== null ||
      !['sandbox', 'testnet'].includes(mode) || !/^[1-9]\d*$/.test(amountZat)) throw new Error()
  $('#network').textContent = mode === 'sandbox'
    ? 'Sandbox · Simulated payment only' : 'Zcash testnet · Test coins only'
  player = mountPaidOnce($('#checkout'), {
    sku, title, mode, walletOrigin, watchSession: true,
    checkoutLabel: 'Buy for ' + Number(amountZat) / 1e8 + ' TAZ',
    description: '3 stereo WAVs · Permanent access',
    onGranted() { setAccess(true) },
    onChange({ phase, operation }) {
      $('#notice').textContent = ''
      if (phase !== 'granted' && !(phase === 'loading' && operation === 'resume')) setAccess(false)
      if (phase === 'challenge') $('#checkout').scrollIntoView({ block: 'nearest' })
    }
  })
  await player.resume()
} catch {
  $('#checkout').textContent = 'Store unavailable. Reload to check access again.'
}
