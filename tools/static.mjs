import { readFile, stat } from 'node:fs/promises'
import { createReadStream } from 'node:fs'
import { pipeline } from 'node:stream/promises'
import { extname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
export const root = fileURLToPath(new URL('../', import.meta.url))
const types = {
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.html': 'text/html',
  '.css': 'text/css',
  '.json': 'application/json',
  '.md': 'text/plain',
  '.txt': 'text/plain',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.zip': 'application/zip',
  '.wav': 'audio/wav',
  '.ico': 'image/x-icon',
}
export function headers(res, connect = []) {
  res.setHeader('Cache-Control', 'private, no-store')
  res.setHeader(
    'Content-Security-Policy',
    `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; media-src 'self'; img-src 'self' data: blob:; connect-src 'self' ${connect.join(' ')}; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'`,
  )
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
}
export function reply(res, status, body, type = 'text/plain; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type })
  res.end(body)
}
export function json(res, status, payload) {
  return reply(res, status, JSON.stringify(payload), 'application/json; charset=utf-8')
}
export async function asset(req, res, dir, file, rangeAllowed = false) {
  if (!/^(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9_-]+)+$/.test(file))
    return reply(res, 404, 'Not found')
  const type = types[extname(file)]
  if (!type) return reply(res, 404, 'Not found')
  const path = join(root, dir, file)
  const info = await stat(path).catch(() => null)
  if (!info?.isFile()) return reply(res, 404, 'Not found')
  let start = 0,
    end = info.size - 1,
    status = 200
  if (rangeAllowed) res.setHeader('Accept-Ranges', 'bytes')
  if (rangeAllowed && req.headers.range) {
    const r = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range)
    if (r && (r[1] || r[2])) {
      start = r[1] ? Number(r[1]) : Math.max(0, info.size - Number(r[2]))
      if (r[1] && r[2]) end = Math.min(end, Number(r[2]))
    } else start = -1
    if (start < 0 || start > end || !Number.isSafeInteger(start)) {
      res.setHeader('Content-Range', 'bytes */' + info.size)
      return reply(res, 416, 'Range not available')
    }
    status = 206
    res.setHeader('Content-Range', `bytes ${start}-${end}/${info.size}`)
  }
  res.writeHead(status, {
    'Content-Type': type + (type.startsWith('text/') ? '; charset=utf-8' : ''),
    'Content-Length': info.size ? end - start + 1 : 0,
  })
  if (req.method === 'HEAD' || !info.size) return res.end()
  await pipeline(createReadStream(path, { start, end }), res)
}
export async function qrBundle() {
  const result = await build({
    absWorkingDir: root,
    entryPoints: ['node_modules/qrcode/lib/browser.js'],
    write: false,
    format: 'esm',
    platform: 'browser',
    bundle: true,
    minify: true,
    legalComments: 'inline',
  })
  return result.outputFiles[0].contents
}
export async function androidNotes(res) {
  const note = await readFile(join(root, 'android/README-paid-once.md')).catch(() =>
    readFile(join(root, 'docs/android.md')),
  )
  return reply(res, 200, note)
}
