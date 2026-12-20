// A local stage for both sample merchants. Each instance has its own issuer,
// browser, holder and clock. The snapshot is an omniscient study view.
import { createHolder, createIssuer, REQUEST_MS } from './study.mjs'
import { fieldwork } from './fieldwork.mjs'
import { folio } from './folio.mjs'

const DAY = 86_400_000
const PAID = Date.UTC(2026, 10, 28, 12)
let enrollmentSerial = 0
const enrollmentCode = () =>
  String(100000 + ((482603 + 63809 * enrollmentSerial++) % 900000)).replace(/^(...)/, '$1 ')
const scenarios = [
  'ready',
  'purchase',
  'expired',
  'interrupted',
  'unavailable',
  'wrongIssuer',
  'missingKey',
  'pending',
  'refund',
  'revoked',
  'ended',
]

export function createDemo(service) {
  const adapter = service === 'fieldwork' ? fieldwork : service === 'folio' ? folio : null
  if (!adapter) throw new RangeError('Unknown publisher')
  const orderId = service === 'fieldwork' ? 'FW-271' : 'FO-584'
  const { origin, sku, title } = adapter
  let issuer, wallet, browser, now, end, confirmed, request, phase, scenario, events
  let finishCode, attemptsLeft, fault, firstBrowser, enrolled, enrollmentMatch, linked
  const log = (actor, action) => events.push({ actor, action })

  function fixture(name) {
    if (!scenarios.includes(name) || (name === 'ended' && service !== 'folio'))
      throw new RangeError('Unsupported scenario for this publisher')
    scenario = name
    now = PAID
    issuer = createIssuer(adapter, () => now)
    wallet = createHolder()
    browser = {}
    events = []
    linked = false
    request = null
    end = null
    confirmed = false
    firstBrowser = name === 'purchase'
    enrolled = !firstBrowser
    fault = name
    finishCode = null
    attemptsLeft = 3
    phase = 'locked'
    if (firstBrowser) return
    issuer.enroll(orderId, wallet.identity)
    if (name !== 'pending') {
      end = issuer.observe(orderId, 'matched-output').expiresAt
      confirmed = true
      now += (name === 'ended' ? 30 : 22) * DAY
      if (name === 'refund' || name === 'revoked') issuer.setStatus(orderId, name)
    }
    if (name === 'missingKey') wallet = null
  }

  function snapshot() {
    const access = ['restored', 'purchased'].includes(phase) ? (issuer.read(browser).access ?? null) : null
    return {
      service,
      phase,
      scenario,
      walletCode: ['finish', 'interrupted'].includes(phase) ? finishCode : null,
      attemptsLeft,
      origin,
      sku,
      title,
      orderId,
      access,
      firstBrowser,
      enrolled,
      confirmed,
      linked,
      hasKey: wallet !== null && enrolled,
      requestId: request?.requestId ?? null,
      matchCode: request?.matchCode ?? (phase === 'enroll' ? enrollmentMatch : null),
      expiresAt: end === null ? null : new Date(end).toISOString(),
      daysLeft: end === null ? null : Math.max(0, Math.ceil((end - now) / DAY)),
      events: events.map((item) => ({ ...item })),
    }
  }

  function review() {
    if (fault === 'wrongIssuer') {
      phase = 'wrongIssuer'
      log('Wallet', 'Blocked an unfamiliar site before lookup')
      return snapshot()
    }
    if (fault === 'unavailable') {
      phase = 'unavailable'
      log('Browser', 'Could not reach the publisher')
      return snapshot()
    }
    request = issuer.request(browser)
    log('Publisher', 'Opened a request for this browser')
    if (!wallet) {
      phase = 'missingKey'
      log('Wallet', 'No matching private key')
    } else {
      phase = 'review'
      log('Wallet', 'Waiting for your approval')
    }
    return snapshot()
  }

  function collect(input) {
    if (phase !== 'finish') return snapshot()
    const result = issuer.claim(request.requestId, browser, input)
    if (result.code === 'invalidCode') {
      attemptsLeft = result.attemptsLeft
      return snapshot()
    }
    if (result.code === 'finishRequired') return snapshot()
    finishCode = null
    phase = result.ok ? (firstBrowser ? 'purchased' : 'restored') : result.code
    if (result.ok) log('Publisher', 'Opened access for this browser')
    return snapshot()
  }

  fixture('ready')
  return {
    snapshot,
    finish: collect,

    start(name) {
      if (name !== undefined && (name !== scenario || name === 'purchase')) fixture(name)
      if (phase !== 'locked') browser = {}
      request = null
      if (name !== undefined) fault = name
      if (!enrolled) {
        phase = 'enroll'
        enrollmentMatch = enrollmentCode()
        log('Wallet', 'Review the publisher before binding this order')
        return snapshot()
      }
      return review()
    },

    enroll() {
      if (phase !== 'enroll') return snapshot()
      issuer.enroll(orderId, wallet.identity)
      enrolled = true
      phase = 'pending'
      log('Wallet', 'Bound a new key to this order')
      log('Publisher', 'Waiting for payment confirmation')
      return snapshot()
    },

    confirmPayment() {
      if (phase !== 'pending' || confirmed) return snapshot()
      end = issuer.observe(orderId, 'matched-output').expiresAt
      confirmed = true
      log('Publisher', 'Matched a simulated confirmed payment')
      return review()
    },

    approve() {
      if (phase !== 'review') return snapshot()
      if (fault === 'expired') now += REQUEST_MS
      const result = issuer.accept(wallet.prove(request, orderId))
      linked = true
      log('Wallet', 'Approved this request')
      if (!result.ok) {
        phase = result.code
        log('Publisher', 'Denied access')
        return snapshot()
      }
      finishCode = result.finishCode
      attemptsLeft = 3
      log('Publisher', 'Checked the existing purchase')
      if (fault === 'interrupted') {
        phase = 'interrupted'
        log('Browser', 'Disconnected before collecting access')
        return snapshot()
      }
      phase = 'finish'
      return snapshot()
    },

    decline() {
      if (phase === 'review') issuer.cancel(request.requestId, browser)
      else if (phase !== 'enroll') return snapshot()
      phase = 'declined'
      log('Wallet', 'Declined this request')
      return snapshot()
    },

    retry() {
      if (phase === 'interrupted') {
        phase = 'finish'
        return snapshot()
      }
      if (!['declined', 'expired', 'unavailable', 'attemptsExceeded'].includes(phase)) return snapshot()
      fault = null
      if (!enrolled) {
        phase = 'enroll'
        enrollmentMatch = enrollmentCode()
        return snapshot()
      }
      return review()
    },

    freshBrowser() {
      issuer.endSession(browser)
      linked = false
      browser = {}
      if (firstBrowser && confirmed) now = Math.max(now, PAID + 22 * DAY)
      firstBrowser = !enrolled
      if (['unavailable', 'expired', 'interrupted', 'wrongIssuer'].includes(fault)) fault = null
      if (
        (scenario === 'purchase' && confirmed) ||
        ['unavailable', 'expired', 'interrupted', 'wrongIssuer'].includes(scenario)
      )
        scenario = 'ready'
      finishCode = null
      attemptsLeft = 3
      phase = 'locked'
      request = null
      log('Browser', 'Opened a new browser without a session')
      return snapshot()
    },
  }
}
