// Compressed synchronous example. The interactive kit pauses at each boundary.
// The automatic test holder models the buyer typing the wallet-only code.
export function restore(issuer, browser, askWallet, enterCode = (walletCode) => walletCode) {
  const request = issuer.request(browser)
  const proof = askWallet(request)
  if (!proof) return issuer.cancel(request.requestId, browser)
  const result = issuer.accept(proof)
  if (!result.ok) return result
  return issuer.claim(request.requestId, browser, enterCode(result.finishCode))
}
