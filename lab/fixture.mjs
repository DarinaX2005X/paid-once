import { createServer } from 'node:http'
import { once } from 'node:events'
import { randomBytes } from 'node:crypto'
import { createIssuer } from '../packages/issuer/index.mjs'

// Each lab merchant is a separate loopback origin and owns its own in-memory store.
// No requests reach a user-supplied domain or an external wallet.
export async function openLabMerchant(offer, now, resource = { body: 'Access granted' }) {
  let issuer
  const server = createServer(async (req, res) => {
    try {
      if (!issuer) {
        res.writeHead(503)
        return res.end()
      }
      if (await issuer.handle(req, res)) return
      if (req.url !== '/resource' || req.method !== 'GET') {
        res.writeHead(404)
        return res.end()
      }
      const session = issuer.read(req, offer.sku)
      const headers = {
        'Cache-Control': 'no-store',
        'Content-Type': session && resource.type ? resource.type : 'text/plain; charset=utf-8',
      }
      if (session && resource.filename)
        headers['Content-Disposition'] = 'attachment; filename="' + resource.filename + '"'
      res.writeHead(session ? 200 : 403, headers)
      res.end(session ? resource.body : 'Locked')
    } catch {
      res.destroy()
    }
  })
  async function close() {
    if (server.listening) {
      const done = new Promise((resolve) => server.close(resolve))
      server.closeAllConnections()
      await done
    }
    issuer?.close()
  }
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const origin = 'http://127.0.0.1:' + server.address().port
  try {
    issuer = createIssuer({
      origin,
      network: 'sandbox',
      dbPath: ':memory:',
      now,
      offers: [offer],
      reserveReceiver: () => 'sim_' + randomBytes(16).toString('hex'),
    })
    return { origin, issuer, close }
  } catch (error) {
    await close()
    throw error
  }
}
