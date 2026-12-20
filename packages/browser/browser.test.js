import test from 'node:test'
import assert from 'node:assert/strict'
import { createPaidOnce } from './index.js'

// Minimal browser harness for transport ordering. The issuer HTTP suite owns
// actual cookie binding and proof validation.
function harness(t, options = {}) {
  const origin = 'http://localhost:4232'
  const store = new Map()
  const queue = []
  const calls = []
  const grants = []
  const original = globalThis.fetch
  globalThis.location = { origin }
  globalThis.sessionStorage = {
    getItem: k => store.get(k) ?? null,
    setItem: (k,v) => store.set(k,v),
    removeItem: k => store.delete(k)
  }
  globalThis.fetch = async (url, opts) => {
    calls.push({ url, body: JSON.parse(opts.body), opts })
    const next = queue.shift()
    if (!next) throw new Error('No connection')
    const data = await next
    return { ok: data.ok, status: data.ok ? 200 : 403, json: async () => data }
  }
  const settings = { sku:'pass', onGranted: session => grants.push(session), ...options }
  const clients = []
  const create = () => {
    const client = createPaidOnce(settings)
    clients.push(client)
    return client
  }
  t.after(() => {
    clients.forEach(client => client.destroy())
    globalThis.fetch = original
    delete globalThis.location
    delete globalThis.sessionStorage
  })
  const challenge = (purpose = 'restore', network = 'sandbox') => ({ ok:true, challenge:{
    v:1, purpose, origin, network, requestId:'challenge_1', matchCode:'555 121', sku:'pass',
    title:'Reading pass', amountZat:'125000', durationDays:30, expiresAt:Date.now()+120000,
    ...(purpose === 'enroll' ? {orderId:'test-only-order'} : {})
  } })
  const granted = { ok:true, status:'granted', session:{
    sku:'pass', title:'Reading pass', sessionEndsAt:Date.now()+900000, entitlementEndsAt:Date.now()+86400000
  } }
  return { create, challenge, granted, queue, calls, grants, store }
}

test('same-tab reload reconciles a lost response without sharing the order or restarting checkout', async t => {
  const {create, challenge, granted, queue, calls, grants, store} = harness(t)
  const original = create()
  queue.push(challenge('enroll'))
  const { challenge: displayed } = await original.checkout()
  assert.equal(displayed.orderId, undefined)
  assert.equal(displayed.locator, 'paidonce:v1:http://localhost:4232/paid-once/v1/challenge_1')
  assert.ok(![...store.values()].join().includes('test-only-order'))
  original.destroy()
  const next = create()
  queue.push({ok:true,status:'pending'}, {ok:true,status:'paid'}, challenge())
  assert.equal((await next.resume()).phase, 'pending')
  assert.equal((await next.simulate()).challenge.purpose, 'restore')
  assert.equal(grants.length, 0)
  assert.equal((await next.resume()).code, 'offline')
  queue.push(granted, granted)
  await next.resume()
  await next.resume()
  assert.equal(grants.length, 1)
  assert.equal(store.size, 0)
  assert.equal(calls.filter(call => call.url.endsWith('/simulate')).length, 1)
  for (const {url,opts} of calls) {
    assert.match(url, /^\/paid-once\/v1\//)
    assert.equal(opts.credentials, 'same-origin')
    assert.equal(opts.redirect, 'error')
  }
})

test('late success after browser cancellation cannot trigger onGranted', async t => {
  const {create, challenge, granted, queue, grants} = harness(t)
  const client = create()
  let finish
  queue.push(challenge(), new Promise(resolve => { finish = resolve }), {ok:true})
  await client.restore()
  const earlier = client.resume()
  await client.cancel()
  finish(granted)
  await earlier
  assert.equal(grants.length,0)
  assert.equal(client.snapshot().phase,'idle')
})

test('disallow simulation on testnet and reject a different issuer or network', async t => {
  const { create, challenge, queue, calls } = harness(t,{mode:'testnet'})
  const client = create()
  const wrong = challenge('restore','testnet')
  wrong.challenge.origin = 'https://other.example'
  queue.push(wrong, challenge(), challenge('enroll','testnet'), {ok:true,status:'pending'})
  assert.equal((await client.restore()).code,'mismatch')
  assert.equal((await client.restore()).code,'mismatch')
  await client.checkout()
  await client.resume()
  assert.equal((await client.simulate()).phase, 'pending')
  assert.equal(calls.length,4)
})

test('expired requests lose their local retry handle and logout clears an existing session', async t => {
  const { create, challenge, granted, queue, store } = harness(t)
  const client = create()
  queue.push(challenge(), {ok:false,code:'expired'}, granted, {ok:true})
  await client.restore()
  assert.equal((await client.resume()).code, 'expired')
  assert.equal(store.size, 0)
  assert.equal((await client.resume()).phase,'granted')
  assert.equal((await client.signOut()).phase,'idle')
})

test('wallet approval stays locked, the finish field accepts a leading zero and a lost reply recovers without resending', async t => {
  const states = []
  const { create, challenge, granted, queue, calls, grants, store } = harness(t,{onChange:s => states.push(s)})
  const required = {ok:true,status:'finishRequired'}
  const client = create()
  queue.push(challenge(), required)
  await client.restore()
  assert.equal((await client.resume()).phase, 'finishRequired')
  assert.equal(grants.length, 0)
  assert.equal((await client.finish('555 121')).code, 'invalidFormat')
  assert.equal(calls.length, 2)
  queue.push({ok:false,code:'invalidCode'})
  assert.equal((await client.finish('9999-8888')).code, 'invalidCode')
  assert.equal(client.snapshot().phase, 'finishRequired')
  assert.equal(grants.length, 0)
  assert.equal((await client.finish('0123 4567')).code, 'offline')
  const sent = calls.at(-1)
  assert.equal(sent.url, '/paid-once/v1/finish')
  assert.deepEqual(sent.body, {requestId:'challenge_1',finishCode:'01234567'})
  for (const data of [JSON.stringify(states), ...store.values()]) {
    assert.doesNotMatch(data, /01234567|99998888|finishCode/)
  }
  client.destroy()
  const replacement = create()
  queue.push(granted)
  assert.equal((await replacement.resume()).phase,'granted')
  assert.equal(calls.at(-1).url, '/paid-once/v1/exchange')
  assert.equal(grants.length, 1)
  assert.equal(store.size,0)
})

test('attempt limits, expiration, cancellation and refusals clear the pending finish request', async t => {
  const {create, challenge, queue, calls, grants, store} = harness(t)
  for (const code of ['attemptsExceeded','expired','denied','cancel']) {
    const client = create()
    queue.push(challenge(), {ok:true,status:'finishRequired'})
    await client.restore()
    await client.resume()
    if (code === 'cancel') {
      queue.push({ok:true})
      assert.equal((await client.cancel()).phase, 'idle')
    } else {
      queue.push({ok:false,code})
      assert.equal((await client.finish('99998888')).code, code)
    }
    const count = calls.length
    await client.finish('01234567')
    assert.equal(calls.length, count)
    assert.equal(store.size, 0)
    assert.equal(grants.length, 0)
    client.destroy()
  }
})
