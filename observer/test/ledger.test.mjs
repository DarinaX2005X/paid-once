import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createLedger } from '../ledger.mjs'

// No network, credentials or real receiver material are involved in ledger tests.
const receiver = (n) => 'utest1' + String(n).padStart(104, 'q')
const digest = (n) => n.toString(16).padStart(64, '0')
function setup(t) {
  const dir = mkdtempSync(join(tmpdir(), 'paid-once-observer-'))
  const dbPath = join(dir, 'receipts.sqlite')
  let count = 0
  const state = { tip: 13, fork: 1000, payments: [], events: [] }
  const hash = (h) => digest(h + (h >= state.fork ? 100000 : 0))
  const worker = {
    allocate() {
      return receiver(++count)
    },
    async fetch(start) {
      const blocks = []
      for (let h = Math.max(start, 10); h <= state.tip; h++) {
        blocks.push({ height: h, hash: hash(h), prev: hash(h - 1) })
      }
      const notes = state.payments
        .filter((n) => n.blockHeight >= start && n.blockHeight <= state.tip)
        .map((n) => ({
          receiver: receiver(1),
          amountZat: '125000',
          txid: digest(300),
          pool: 'orchard',
          outputIndex: 2,
          ...n,
          blockHash: hash(n.blockHeight),
        }))
      const snapshot = { network: 'testnet', tipHeight: state.tip, birthday: 10, blocks, notes }
      state.tamper?.(snapshot)
      return snapshot
    },
  }
  state.start = () => {
    state.observer = createLedger(new DatabaseSync(dbPath), 'issuer', worker)
    state.reserve = (orderId) => state.observer.reserveReceiver({ orderId })
    state.scan = () =>
      state.observer.scan((event) => {
        state.events.push(event)
        return state.callback?.(event) ?? { ok: true }
      })
  }
  state.start()
  t.after(() => {
    state.observer.close()
    rmSync(dir, { recursive: true, force: true })
  })
  return state
}

test('the issuer retains its order assignment after restart and receives only assigned outputs', async (t) => {
  const s = setup(t)
  const a = s.reserve('first')
  assert.notEqual(a, s.reserve('second'))
  s.observer.close()
  s.start()
  assert.equal(a, s.reserve('first'))
  s.payments = [
    { blockHeight: 11 },
    { blockHeight: 11, receiver: receiver(2), outputIndex: 3, pool: 'ironwood' },
    { blockHeight: 11, outputIndex: 4, receiver: receiver(3) },
  ]
  await s.scan()
  await s.scan()
  assert.deepEqual(
    s.events.map((n) => [n.orderId, n.outputIndex, n.pool]),
    [
      ['first', 2, 'orchard'],
      ['second', 3, 'ironwood'],
    ],
  )
})

test('confirmation depth advances once per block and rolls back before reconfirmation', async (t) => {
  const s = setup(t)
  s.reserve('first')
  s.payments = [{ blockHeight: 13 }]
  await s.scan()
  s.tip = 14
  await s.scan()
  s.tip = 15
  await s.scan()
  s.tip = 16
  await s.scan()
  assert.deepEqual(
    s.events.map((e) => e.tipHeight),
    [13, 14, 15],
  )
  s.fork = 13
  s.payments = [{ blockHeight: 14 }]
  await s.scan()
  assert.deepEqual(
    s.events.slice(-2).map((e) => [e.removed, e.blockHeight]),
    [
      [true, 13],
      [false, 14],
    ],
  )
})

test('a deep fork forces a birthday rescan and withdraws an old receipt', async (t) => {
  const s = setup(t)
  s.reserve('first')
  s.payments = [{ blockHeight: 11 }]
  s.tip = 40
  await s.scan()
  s.payments = []
  s.fork = 11
  const reply = await s.scan()
  assert.equal(reply.scanned, 31)
  assert.equal(reply.removed, 1)
  assert.equal(s.events.at(-1).removed, true)
})

test('a failed delivery is replayed after restart, but a fork supersedes an unacknowledged grant', async (t) => {
  const s = setup(t)
  s.reserve('first')
  s.payments = [{ blockHeight: 11 }]
  s.callback = () => {
    throw Error('connection lost')
  }
  await assert.rejects(s.scan(), /connection lost/)
  s.observer.close()
  s.start()
  s.callback = () => ({ ok: false, code: 'unsynced' })
  await assert.rejects(s.scan(), /acknowledged/)
  assert.deepEqual(s.events[1], s.events[0])
  s.fork = 11
  s.payments = []
  s.callback = () => ({ ok: false, code: 'unknownBlock' })
  await s.scan()
  assert.equal(s.events.length, 3)
  assert.equal(s.events[2].removed, true)
  await s.scan()
  assert.equal(s.events.length, 3)
})

test('wrong chain, discontinuity, duplicated or malformed output all fail before delivery', async (t) => {
  const s = setup(t)
  s.reserve('first')
  s.payments = [{ blockHeight: 11 }]
  for (s.tamper of [
    (batch) => {
      batch.network = 'main'
    },
    (batch) => {
      batch.blocks[2].prev = digest(777)
    },
    (batch) => {
      batch.notes.push(batch.notes[0])
    },
    (batch) => {
      batch.notes[0].blockHash = digest(7)
    },
    (batch) => {
      batch.notes[0].outputIndex = -1
    },
    (batch) => {
      batch.notes[0].amountZat = '1.25'
    },
  ])
    await assert.rejects(s.scan(), /Inconsistent/)
  assert.equal(s.events.length, 0)
  s.tamper = null
  await s.scan()
  assert.equal(s.events.length, 1)
})
