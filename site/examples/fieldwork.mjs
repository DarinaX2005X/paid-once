// Fieldwork serves one file whenever a valid session requests the pack.
export const fieldwork = Object.freeze({
  origin: 'https://fieldwork.example',
  sku: 'alpine-echoes',
  title: 'Alpine Echoes',
  expiresAt: () => null,
  fulfill: () => ({ kind: 'download', resource: 'alpine-echoes.zip' })
})
