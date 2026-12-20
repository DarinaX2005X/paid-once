// Parse data only. A domain in a sample offer never grants network trust.
export function validateProfile(profile) {
  function exact(value, fields) {
    return (
      value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      Object.keys(value).length === fields.length &&
      fields.every((f) => Object.hasOwn(value, f))
    )
  }
  if (
    !exact(profile, ['origin', 'offer']) ||
    !exact(profile.offer, ['sku', 'title', 'amountZat', 'durationDays'])
  )
    throw new TypeError('Expected an exported offer.json profile')
  const { origin, offer } = profile
  if (
    typeof origin !== 'string' ||
    origin.length > 104 ||
    !/^https:\/\/(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(origin) ||
    new URL(origin).origin !== origin
  )
    throw new TypeError('Use a canonical HTTPS site name without a port or path')
  const { sku, title, amountZat, durationDays } = offer
  if (typeof sku !== 'string' || !/^[a-zA-Z0-9_-]{1,48}$/.test(sku)) throw new TypeError('Invalid SKU')
  if (
    typeof title !== 'string' ||
    !title.trim() ||
    title.length > 60 ||
    /[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/u.test(title)
  )
    throw new TypeError('Invalid title')
  if (
    typeof amountZat !== 'string' ||
    !/^[1-9]\d{0,15}$/.test(amountZat) ||
    BigInt(amountZat) > 2100000000000000n
  )
    throw new TypeError('Invalid price')
  if (
    durationDays !== null &&
    (!Number.isSafeInteger(durationDays) || durationDays < 1 || durationDays > 36500)
  )
    throw new TypeError('Invalid term')
  return { origin, offer: { sku, title, amountZat, durationDays } }
}
