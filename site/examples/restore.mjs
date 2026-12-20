// Compressed synchronous example. The interactive kit pauses at each boundary.
export function restore(issuer, browser, askWallet) {
  const request = issuer.request(browser)
  const proof = askWallet(request)
  if (!proof) return issuer.cancel(request.requestId, browser)
  const result = issuer.accept(proof)
  if (!result.ok) return result
  return issuer.claim(request.requestId, browser)
}
