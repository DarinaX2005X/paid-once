// Run from the project root with node site/examples/license.mjs
import { createIssuer, createHolder } from './study.mjs'
import { restore } from './restore.mjs'

export const license = {
  origin: 'https://atlas.example',
  sku: 'pro-license',
  title: 'Atlas Pro',
  expiresAt: () => null,
  fulfill: () => ({ kind: 'license', resource: 'pro-license' })
}

export function checkout() {
  const issuer = createIssuer(license)
  const wallet = createHolder()
  const order = 'original-order'

  // Test doubles for enrollment and an independently confirmed payment.
  issuer.enroll(order, wallet.identity)
  issuer.observe(order, 'confirmed-test-output')
  return { issuer, wallet, order }
}

export function tryLicense(approve = true) {
  const { issuer, wallet, order } = checkout()
  const browser = {}
  const before = issuer.read(browser).code
  const result = restore(issuer, browser, request =>
    approve ? wallet.prove(request, order) : null
  )
  return { before, result: result.code, access: result.access?.resource ?? null }
}
