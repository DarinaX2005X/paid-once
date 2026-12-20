// Folio gates a reader route. The first confirmed receipt fixes its deadline.
export const folio = Object.freeze({
  origin: 'https://folio.example',
  sku: 'reading-pass',
  title: '30-day reading pass',
  expiresAt: paidAt => paidAt + 30 * 86_400_000,
  fulfill: ({ expiresAt }) => ({
    kind: 'read',
    resource: 'current-issue',
    validUntil: new Date(expiresAt).toISOString()
  })
})
