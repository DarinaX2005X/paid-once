// Private append/reconcile boundary. Both the observation and its later
// withdrawal must survive a crash between the worker and the issuer.
const invariant = (ok) => {
  if (!ok) throw new Error('Inconsistent testnet observation')
}
const natural = (n) => Number.isSafeInteger(n) && n >= 0
const digest = (s) => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s)
const address = (s) => typeof s === 'string' && /^utest1[a-z0-9]{80,200}$/.test(s)
const key = (note) => [note.pool, note.txid, note.outputIndex].join(':')
const depth = (event) => Math.min(3, event.tipHeight - event.blockHeight + 1)

function validate({ network, birthday, tipHeight, blocks, notes }, start) {
  invariant(network === 'testnet' && natural(birthday) && birthday > 0 && natural(tipHeight))
  invariant(blocks.length > 0 && blocks.length <= 10001 && blocks.at(-1).height === tipHeight)
  invariant(blocks[0].height === Math.max(birthday, start))
  for (const [i, block] of blocks.entries()) {
    invariant(digest(block.hash) && digest(block.prev) && block.height === blocks[0].height + i)
    if (i) invariant(block.prev === blocks[i - 1].hash)
  }
  const seen = new Set()
  for (const n of notes) {
    invariant(digest(n.txid) && ['orchard', 'ironwood'].includes(n.pool) && natural(n.outputIndex))
    invariant(
      address(n.receiver) && typeof n.amountZat === 'string' && /^[0-9]{1,16}$/.test(n.amountZat),
    )
    invariant(
      natural(n.blockHeight) &&
        digest(n.blockHash) &&
        blocks[n.blockHeight - blocks[0].height]?.hash === n.blockHash,
    )
    invariant(!seen.has(key(n)))
    seen.add(key(n))
  }
}

export function createLedger(db, merchant, worker) {
  db.exec(`PRAGMA journal_mode=WAL;
    PRAGMA synchronous=FULL;
    PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS account (merchant TEXT PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS assignments (orderId TEXT PRIMARY KEY, receiver TEXT UNIQUE NOT NULL);
    CREATE TABLE IF NOT EXISTS blocks (height INTEGER PRIMARY KEY, hash TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS payments (id TEXT PRIMARY KEY, height INTEGER NOT NULL, event TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS outbox (seq INTEGER PRIMARY KEY, id TEXT NOT NULL, event TEXT NOT NULL);`)
  const one = (q, ...args) => db.prepare(q).get(...args)
  const all = (q, ...args) => db.prepare(q).all(...args)
  const run = (q, ...args) => db.prepare(q).run(...args)
  function transaction(fn) {
    db.exec('BEGIN IMMEDIATE')
    try {
      const result = fn()
      db.exec('COMMIT')
      return result
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }
  transaction(() => {
    const existing = one('SELECT merchant FROM account')
    if (!existing) run('INSERT INTO account VALUES (?)', merchant)
    else invariant(existing.merchant === merchant)
  })
  function reserveReceiver({ orderId }) {
    invariant(typeof orderId === 'string' && orderId.length > 0)
    const saved = one('SELECT receiver FROM assignments WHERE orderId=?', orderId)
    if (saved) return saved.receiver
    const receiver = worker.allocate()
    invariant(address(receiver))
    run('INSERT INTO assignments VALUES (?,?)', orderId, receiver)
    return receiver
  }

  async function sync(deliver) {
    const cursor = one('SELECT max(height) AS tip FROM blocks').tip
    let start = cursor ? Math.max(0, cursor - 8) : 0
    let batch = await worker.fetch(start)
    validate(batch, start)
    const first = batch.blocks[0]
    if (
      first.height !== batch.birthday &&
      one('SELECT hash FROM blocks WHERE height=?', first.height - 1)?.hash !== first.prev
    ) {
      // Unexpectedly deep fork. Rebuild from the independent wallet birthday.
      batch = await worker.fetch(0)
      validate(batch, 0)
    }
    const { network, tipHeight, birthday, blocks, notes } = batch
    let removed = 0,
      matched = 0
    transaction(() => {
      const range = one('SELECT min(height) AS birth, max(height) AS tip FROM blocks')
      invariant(range.tip === cursor && (cursor === null || range.birth === birthday))
      const from = blocks[0].height
      invariant(
        from === birthday ||
          one('SELECT hash FROM blocks WHERE height=?', from - 1)?.hash === blocks[0].prev,
      )
      const pending = new Map()
      for (const n of notes) {
        const order = one('SELECT orderId FROM assignments WHERE receiver=?', n.receiver)
        if (!order || n.amountZat === '0') continue
        matched++
        const { receiver, pool, txid, outputIndex, amountZat, blockHeight, blockHash } = n
        pending.set(key(n), {
          network,
          receiver,
          pool,
          txid,
          outputIndex,
          amountZat,
          blockHeight,
          blockHash,
          orderId: order.orderId,
          tipHeight,
          synced: true,
          removed: false,
        })
      }
      // Do not issue a stale pending grant after a crash followed by a rollback.
      // Refresh unacknowledged grants against this scan, always withdrawing first.
      for (const row of all('SELECT id,event FROM payments WHERE height>=?', from)) {
        const old = JSON.parse(row.event),
          current = pending.get(row.id)
        if (current && current.blockHash === old.blockHash) {
          invariant(current.orderId === old.orderId && current.amountZat === old.amountZat)
          if (depth(old) === depth(current)) pending.delete(row.id)
          continue
        }
        run("DELETE FROM outbox WHERE id=? AND json_extract(event,'$.removed')=0", row.id)
        run(
          'INSERT INTO outbox(id,event) VALUES (?,?)',
          row.id,
          JSON.stringify({ ...old, removed: true, tipHeight }),
        )
        run('DELETE FROM payments WHERE id=?', row.id)
        removed++
      }
      for (const [id, event] of pending) {
        const data = JSON.stringify(event)
        run('INSERT OR REPLACE INTO payments VALUES (?,?,?)', id, event.blockHeight, data)
        run("DELETE FROM outbox WHERE id=? AND json_extract(event,'$.removed')=0", id)
        run('INSERT INTO outbox(id,event) VALUES (?,?)', id, data)
      }
      run('DELETE FROM blocks WHERE height>=?', from)
      const add = db.prepare('INSERT INTO blocks VALUES (?,?)')
      for (const block of blocks) add.run(block.height, block.hash)
    })

    for (const entry of all('SELECT seq,event FROM outbox ORDER BY seq')) {
      const event = JSON.parse(entry.event)
      const result = await deliver(event)
      // The issuer persists evidence of these rejected payments for reconciliation.
      const acknowledged =
        result?.ok === true ||
        ['wrongAmount', 'latePayment', 'alreadySettled', 'invalidChange'].includes(result?.code) ||
        (event.removed && result?.code === 'unknownBlock')
      if (!acknowledged) throw Error('Issuer has not acknowledged an observation')
      run('DELETE FROM outbox WHERE seq=?', entry.seq)
    }
    return { tipHeight, scanned: blocks.length, matched, removed }
  }
  let inFlight
  return {
    reserveReceiver,
    scan(deliver) {
      if (typeof deliver !== 'function') throw TypeError('Pass an issuer observation callback')
      if (!inFlight)
        inFlight = sync(deliver).finally(() => {
          inFlight = null
        })
      return inFlight
    },
    close() {
      if (inFlight) throw Error('Wait for the scan before closing')
      db.close()
    },
  }
}
