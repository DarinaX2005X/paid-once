// The hosted developer playground only runs deterministic examples. No merchant vault,
// real wallet, chain scanner, request to a user-provided URL or long-lived credentials.
import runLicense from '../lab/fieldwork.mjs'
import runMembership from '../lab/folio.mjs'
import { validateProfile } from '../lab/profile.mjs'
import { exercise } from '../lab/run.mjs'

let running = 0
function reply(status, result = {ok: false}) {
  return Response.json(result, {status, headers: {'Cache-Control':'private, no-store', 'X-Content-Type-Options':'nosniff'}})
}
export async function handle(request) {
  const u = new URL(request.url)
  if (request.method !== 'POST' || request.headers.get('origin') !== u.origin ||
      !/^application\/json(?:;|$)/i.test(request.headers.get('content-type') || '')) return reply(403)
  if (Number(request.headers.get('content-length')) > 2048) return reply(413)
  if (running >= 6) return reply(429)
  let b
  try {
    const bytes = await request.arrayBuffer()
    if (bytes.byteLength > 2048) return reply(413)
    b = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))
    if (!b || Array.isArray(b) || typeof b !== 'object') return reply(400)
  } catch { return reply(400) }
  if (running >= 6) return reply(429)
  running++
  try {
    if (u.pathname.endsWith('/verify') || u.searchParams.get('task') === 'verify') {
      if (Object.keys(b).length !== 4 || !['active','pending','revoked','refund','legacy'].includes(b.state) ||
          !['approve','decline','timeout'].includes(b.decision) || !Number.isSafeInteger(b.returnDay) ||
          b.returnDay < 0 || b.returnDay > 36500) return reply(400)
      let profile
      try { profile = validateProfile(b.profile) } catch { return reply(400) }
      return reply(200, await exercise('custom', profile.offer, b.decision, b))
    }
    if (Object.keys(b).length !== 2 || !['approve','decline'].includes(b.decision) ||
        !['fieldwork','folio'].includes(b.service)) return reply(400)
    return reply(200, await (b.service === 'fieldwork' ? runLicense : runMembership)(b.decision))
  } catch { return reply(500) } finally { running-- }
}
export default {fetch:handle}
