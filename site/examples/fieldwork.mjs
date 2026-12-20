// Offline model for the permanent license policy.
export const fieldwork = Object.freeze({
  origin: 'https://permanent-license.example',
  sku: 'permanent-license',
  title: 'Permanent license',
  expiresAt: () => null,
  fulfill: () => ({ kind: 'access', resource: 'permanent-license' })
})
