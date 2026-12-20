import runLicense from './fieldwork.mjs'
import runMembership from './folio.mjs'
import { validateProfile } from './profile.mjs'
import { exercise } from './run.mjs'
import { compare } from './compare.mjs'

// Shared dispatch for the local developer server and hosted API.
const invalid = { status: 400, data: { ok: false } }
const exact = (body, keys) => body && typeof body === 'object' && !Array.isArray(body) &&
  Object.keys(body).length === keys.length && keys.every(key => Object.hasOwn(body, key))

export async function runLabTask(task, body) {
  if (task === 'compare') {
    if (!exact(body, ['target']) || !['fieldwork', 'folio'].includes(body.target)) return invalid
    return { status: 200, data: await compare(body.target) }
  }
  if (task === 'verify') {
    if (!exact(body, ['state', 'decision', 'returnDay', 'profile']) ||
        !['active', 'pending', 'revoked', 'refund', 'legacy'].includes(body.state) ||
        !['approve', 'decline', 'timeout'].includes(body.decision) ||
        !Number.isSafeInteger(body.returnDay) || body.returnDay < 0 || body.returnDay > 36500)
      return invalid
    let profile
    try { profile = validateProfile(body.profile) } catch { return invalid }
    return { status: 200, data: await exercise('custom', profile.offer, body.decision, body) }
  }
  if (task !== 'run' || !exact(body, ['service', 'decision']) ||
      !['approve', 'decline'].includes(body.decision) || !['fieldwork', 'folio'].includes(body.service))
    return invalid
  const run = body.service === 'fieldwork' ? runLicense : runMembership
  return { status: 200, data: await run(body.decision) }
}
