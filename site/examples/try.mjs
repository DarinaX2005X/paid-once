import { createHolder, createIssuer } from './study.mjs'
import { fieldwork } from './fieldwork.mjs'
import { folio } from './folio.mjs'
import { restore } from './restore.mjs'

for (const adapter of [fieldwork, folio]) {
  let now = Date.UTC(2026, 10, 28, 12)
  const issuer = createIssuer(adapter, () => now)
  const wallet = createHolder()
  const order = adapter.sku + '-example'
  issuer.enroll(order, wallet.identity)
  issuer.observe(order, 'simulated-confirmed-output')

  // The buyer approves the original browser after confirmation.
  const approve = request => wallet.prove(request, order)
  const purchase = restore(issuer, {}, approve)
  now += 22 * 86_400_000

  const freshBrowser = {}
  const before = issuer.read(freshBrowser)
  const returned = restore(issuer, freshBrowser, approve)
  const daysLeft = returned.expiresAt === null ? null : (returned.expiresAt - now) / 86_400_000
  console.log(adapter.origin, {
    purchase: purchase.code,
    before: before.code,
    returned: returned.access,
    daysLeft,
    originalEndPreserved: purchase.expiresAt === returned.expiresAt
  })
}
