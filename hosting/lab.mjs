// The hosted developer playground only runs deterministic examples. No merchant vault,
// real wallet, chain scanner, request to a user-provided URL or long-lived credentials.
import { runLabTask } from '../lab/tasks.mjs'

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
    const task = u.searchParams.get('task') || u.pathname.split('/').at(-1)
    const { status, data } = await runLabTask(task, b)
    return reply(status, data)
  } catch { return reply(500) } finally { running-- }
}
export default {fetch:handle}
