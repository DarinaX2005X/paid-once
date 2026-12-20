// Offline model for the 30-day access policy.
export const folio = Object.freeze({
  origin: 'https://timed-access.example',
  sku: 'timed-access',
  title: '30-day access',
  expiresAt: paidAt => paidAt + 30 * 86_400_000,
  fulfill: () => ({ kind: 'access', resource: 'timed-access' })
})
