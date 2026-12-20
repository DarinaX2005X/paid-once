import { randomBytes } from 'node:crypto'

const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)
const natural = n => Number.isSafeInteger(n) && n >= 0
export const ok = fields => ({ ok: true, ...fields })
export const fail = code => ({ ok: false, code })
export const validAmount = v => typeof v === 'string' && /^[1-9][0-9]{0,15}$/.test(v) &&
  BigInt(v) <= 2100000000000000n

export function state(order, now) {
  if (order.state !== 'active') return order.state
  return order.ends !== null && order.ends <= now ? 'ended' : 'active'
}

export function sandboxReceipt(order) {
  return {
    orderId: order.id, receiver: order.receiver, amountZat: order.amount,
    network: 'sandbox', pool: 'orchard', txid: randomBytes(32).toString('hex'),
    outputIndex: 0, blockHeight: 1, blockHash: randomBytes(32).toString('hex'),
    tipHeight: 3, synced: true, removed: false
  }
}

// Accept only evidence from the merchant-owned observer. There is deliberately
// no HTTP route taking a receipt from a browser or wallet.
export function processReceipt(db, network, e, now) {
  if (!e || e.network !== network || !['orchard', 'ironwood'].includes(e.pool) || !digest(e.txid) ||
      !digest(e.blockHash) || !natural(e.outputIndex) || !natural(e.tipHeight) ||
      !natural(e.blockHeight) || e.blockHeight === 0 || !validAmount(e.amountZat) ||
      typeof e.orderId !== 'string' || typeof e.receiver !== 'string' ||
      (e.removed !== undefined && typeof e.removed !== 'boolean')) return fail('invalidObservation')
  if (e.synced !== true) return fail('unsynced')
  const order = db.get('SELECT * FROM orders WHERE id=?', e.orderId)
  if (!order || order.receiver !== e.receiver) return fail('unmatched')
  const output = `${network}:${e.pool}:${e.txid}:${e.outputIndex}`
  const old = db.get('SELECT * FROM receipts WHERE output=?', output)
  if (old && (old.orderId !== order.id || old.amount !== e.amountZat)) return fail('receiptUsed')
  const sameBlock = old && old.blockHash === e.blockHash && old.height === e.blockHeight
  const selected = order.output === output

  function suspend() {
    // Never undo refunds or revocation, even if a reorg event arrives later.
    if (selected && order.state === 'active') {
      db.run("UPDATE orders SET state='suspended' WHERE id=?", order.id)
      db.run('DELETE FROM sessions WHERE orderId=?', order.id)
    }
  }

  if (e.removed) {
    if (!sameBlock) return fail('unknownBlock')
    if (old.removed) return ok({ status: 'duplicate' })
    db.run("UPDATE receipts SET removed=1,decision='removed' WHERE output=?", output)
    suspend()
    return ok({ status: selected ? 'suspended' : 'pending' })
  }
  if (e.tipHeight < e.blockHeight) return fail('invalidObservation')
  if (old && !old.removed && !sameBlock) {
    suspend()
    return fail('blockConflict')
  }

  const firstSeen = old?.firstSeen ?? now
  const record = decision => db.run(`INSERT INTO receipts
      (output,orderId,amount,blockHash,height,firstSeen,removed,decision)
      VALUES(?,?,?,?,?,?,0,?)
      ON CONFLICT(output) DO UPDATE SET removed=0,decision=excluded.decision,
       blockHash=excluded.blockHash,height=excluded.height`,
      output, order.id, e.amountZat, e.blockHash, e.blockHeight, firstSeen, decision)

  const exception = e.amountZat !== order.amount ? 'wrongAmount'
    : firstSeen >= order.invoiceUntil ? 'latePayment'
    : order.output && !selected ? 'alreadySettled' : null
  if (exception) {
    record(exception)
    return fail(exception)
  }
  if (e.tipHeight - e.blockHeight + 1 < 3) {
    record('confirming')
    suspend()
    return ok({ status: selected ? 'suspended' : 'pending' })
  }
  if (selected && order.state !== 'suspended') return ok({ status: 'duplicate' })
  if (!['pending', 'suspended'].includes(order.state)) return fail('invalidChange')
  record('confirmed')
  const activated = order.activated ?? now
  const ends = order.days === null ? null : activated + order.days * 86_400_000
  db.run("UPDATE orders SET state='active',activated=?,ends=?,output=? WHERE id=?",
    activated, ends, output, order.id)
  return ok({ status: 'confirmed' })
}
