import { pathToFileURL } from 'node:url'
import { client, newHolder, ok, denied } from '../tests/http-client.mjs'
import { openLabMerchant } from './fixture.mjs'
import { offer as license } from './fieldwork.mjs'
import { offer as pass } from './folio.mjs'

const DAY = 86_400_000
const offers = { fieldwork: license, folio: pass }
const resources = {
  fieldwork: {
    filename: 'alpine-echoes-sandbox.txt',
    body: 'Fieldwork — Alpine Echoes\nPermanent audio pack · sandbox manifest\nSummit Bells\nGlacial Stream\nSnowline\n',
  },
  folio: {
    type: 'text/html; charset=utf-8',
    body: '<article><h1>Folio — Reading room</h1><p>A field note from the sandbox reading pass.</p></article>',
  },
}

// One execution keeps the same two orders and wallet keys from checkout to revocation.
// All actors are disposable and all payment observations are synthetic.
export async function compare(target = 'fieldwork') {
  if (!Object.hasOwn(offers, target)) throw new RangeError('Unknown merchant')
  const other = target === 'fieldwork' ? 'folio' : 'fieldwork'
  let now = Date.UTC(2026, 10, 28, 12)
  const merchants = {}
  const checkpoints = {}
  const outcomes = {}

  async function enroll(name) {
    const offer = offers[name]
    const fixture = await openLabMerchant(offer, () => now, resources[name])
    const { origin } = fixture
    const merchant = {
      ...fixture,
      sku: offer.sku,
      first: client(origin),
      wallet: client(origin, { wallet: true }),
      key: newHolder(),
    }
    merchants[name] = merchant
    const checkout = ok(await merchant.first.post('checkout', { sku: merchant.sku })).challenge
    merchant.orderId = checkout.orderId
    ok(await merchant.wallet.post('enroll', {
      proof: merchant.key.prove(checkout, { publicKey: merchant.key.publicKey }),
    }))
    ok(await merchant.first.post('simulate', { requestId: checkout.requestId }))
    outcomes[name] = {}
  }

  async function request(merchant, browser) {
    const { wallet, sku, origin } = merchant
    const offered = ok(await browser.post('requests', { sku })).challenge
    const challenge = ok(await wallet.post('challenge', { requestId: offered.requestId })).challenge
    if (challenge.origin !== origin || challenge.sku !== sku || challenge.matchCode !== offered.matchCode)
      throw new Error('Challenge mismatch')
    return challenge
  }

  async function restore(merchant, browser) {
    const { wallet, key, orderId } = merchant
    const challenge = await request(merchant, browser)
    const { requestId } = challenge
    const approved = ok(await wallet.post('approve', { proof: key.prove(challenge, { orderId }) }))
    const waiting = ok(await browser.post('exchange', { requestId }))
    const beforeFinish = (await browser.send('/resource')).status
    if (waiting.status !== 'finishRequired' || beforeFinish !== 403)
      throw new Error('Finish code was bypassed')
    const result = ok(await browser.post('finish', { requestId, finishCode: approved.finishCode }))
    if (result.status !== 'granted') throw new Error('Access was not granted')
    return { session: result.session, beforeFinish }
  }

  async function readPair(stage, browser = 'fresh') {
    const pair = {}
    const responses = {}
    for (const [name, merchant] of Object.entries(merchants)) {
      const resource = await merchant[browser].send('/resource')
      pair[name] = resource.status
      responses[name] = resource
    }
    checkpoints[stage] = pair
    return responses
  }

  try {
    for (const name of Object.keys(offers)) await enroll(name)
    const a = merchants.fieldwork, b = merchants.folio
    const keysDistinct = a.key.publicKey.x !== b.key.publicKey.x || a.key.publicKey.y !== b.key.publicKey.y
    if (!keysDistinct || a.orderId === b.orderId || a.origin === b.origin)
      throw new Error('Purchase boundaries overlap')
    for (const merchant of Object.values(merchants)) {
      const initial = await restore(merchant, merchant.first)
      merchant.originalEnd = initial.session.entitlementEndsAt
    }
    const originals = await readPair('purchase', 'first')
    // The new browser profile has independent empty cookie jars for the two origins.
    now += 22 * DAY
    for (const merchant of Object.values(merchants)) {
      merchant.fresh = client(merchant.origin)
      denied(await merchant.fresh.post('session', { sku: merchant.sku }), 'locked')
    }
    await readPair('newBrowser')

    // Restore the unaffected store first. It must remain open throughout the
    // refusal, retry, sign-out and subsequent merchant revocation at the other.
    const survivor = merchants[other], chosen = merchants[target]
    const returned = {}
    returned[other] = await restore(survivor, survivor.fresh)
    const refused = await request(chosen, chosen.fresh)
    ok(await chosen.wallet.post('decline', { requestId: refused.requestId }))
    denied(await chosen.fresh.post('exchange', { requestId: refused.requestId }), 'declined')
    await readPair('declined')

    // Use the other test key on a local challenge. The foreign merchant's
    // order identifier never leaves its own fixture.
    const trial = await request(chosen, chosen.fresh)
    denied(await chosen.wallet.post('approve', {
      proof: survivor.key.prove(trial, { orderId: chosen.orderId }),
    }), 'denied')
    await readPair('wrongKey')

    returned[target] = await restore(chosen, chosen.fresh)
    const deliveries = await readPair('restored')
    for (const [name, merchant] of Object.entries(merchants)) {
      const end = returned[name].session.entitlementEndsAt
      outcomes[name] = {
        beforeFinish: returned[name].beforeFinish,
        sameResource: checkpoints.purchase[name] === 200 &&
          checkpoints.restored[name] === 200 &&
          originals[name].bytes.equals(deliveries[name].bytes) &&
          originals[name].headers['content-type'] === deliveries[name].headers['content-type'] &&
          originals[name].headers['content-disposition'] === deliveries[name].headers['content-disposition'] &&
          (!resources[name].filename ||
            deliveries[name].headers['content-disposition'] === 'attachment; filename="' + resources[name].filename + '"'),
        deadlinePreserved: end === merchant.originalEnd,
        durationDays: offers[name].durationDays,
        daysLeft: end === null ? null : (end - now) / DAY,
      }
    }

    ok(await chosen.fresh.post('logout', { sku: chosen.sku }))
    await readPair('signedOut')
    await restore(chosen, chosen.fresh)
    await readPair('signedIn')
    ok(chosen.issuer.setStatus(chosen.orderId, 'revoked'))
    await readPair('revoked')
    // The revoked order cannot acquire a new session even with its correct key.
    const after = await request(chosen, chosen.fresh)
    denied(await chosen.wallet.post('approve', {
      proof: chosen.key.prove(after, { orderId: chosen.orderId }),
    }), 'revoked')
    await readPair('revokedRetry')

    // Publish aggregate results only. The experiment never returns keys, signed
    // challenges, purchase identifiers, cookies, codes or receiver labels.
    return {
      ok: true,
      target,
      returnDay: 22,
      keysDistinct,
      wrongKeyRejected: true,
      revokedRetryRejected: true,
      outcomes,
      checkpoints,
    }
  } finally {
    for (const merchant of Object.values(merchants)) await merchant.close()
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  console.log(await compare(process.argv[2]))
}
