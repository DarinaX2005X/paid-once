// Deliberately local to the wallet origin. No secret material in URLs or localStorage.
let db
const openDB = () => db ??= new Promise((resolve, reject) => {
  const open = indexedDB.open('paid-once-test-wallet', 1)
  open.onupgradeneeded = () => open.result.createObjectStore('orders', {
    keyPath: ['origin', 'orderId']
  })
  open.onerror = () => reject(open.error)
  open.onsuccess = () => resolve(open.result)
})

async function store(mode, op) {
  const database = await openDB()
  return new Promise((resolve, reject) => {
    const tx = database.transaction('orders', mode)
    const event = op(tx.objectStore('orders'))
    tx.oncomplete = () => resolve(event.result)
    tx.onabort = () => reject(tx.error)
  })
}

export const orders = () => store('readonly', table => table.getAll())
export const find = (origin, id) => store('readonly', table => table.get([origin, id]))
// Multiple merchant tabs can open the wallet at once. Merge under the same
// IndexedDB transaction rather than writing a stale copy of the session list.
export async function update(row, change) {
  let merged
  await store('readwrite', table => {
    const lookup = table.get([row.origin, row.orderId])
    lookup.onsuccess = () => {
      if (!lookup.result) return
      merged = change(lookup.result)
      table.put(merged)
    }
    return lookup
  })
  if (!merged) throw new Error('missingKey')
  return merged
}

// Write the key before the enrollment request leaves this window. Never overwrite
// a surviving key if another tab acts first or a reply gets lost.
export async function reserve(row) {
  const current = await find(row.origin, row.orderId)
  if (current) return current
  const { privateKey, publicKey } = await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']
  )
  const { kty, crv, x, y } = await crypto.subtle.exportKey('jwk', publicKey)
  try {
    await store('readwrite', table => table.add({
      ...row, key: privateKey, publicKey: { kty, crv, x, y }
    }))
  } catch (error) {
    if (error.name !== 'ConstraintError') throw error
  }
  const stored = await find(row.origin, row.orderId)
  if (stored?.key?.extractable !== false) throw new Error('missingKey')
  return stored
}

const bytes = s => new TextEncoder().encode(s)
const encode = data => btoa(String.fromCharCode(...new Uint8Array(data)))
  .replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')

export async function sign(key, payload) {
  if (!key || key.extractable || key.type !== 'private') throw new Error('missingKey')
  const header = { alg: 'ES256', typ: 'paid-once-' + payload.purpose + '+jws' }
  const input = [header, payload].map(obj => encode(bytes(JSON.stringify(obj)))).join('.')
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, bytes(input))
  return input + '.' + encode(sig)
}
