// Build only from the explicit source manifest. No runtime data enters the example project.
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { zipSync } from 'fflate'

const root = fileURLToPath(new URL('../', import.meta.url))
const manifest = JSON.parse(await readFile(join(root, 'tools', 'web-files.json'), 'utf8'))
const entries = {}
for (const path of manifest) {
  if (!/^[a-zA-Z0-9_./-]+$/.test(path) || path.startsWith('/') || path.includes('..'))
    throw Error('Unexpected path')
  const source = path === 'docs/android.md' ? 'android/README-paid-once.md' : path
  const data = await readFile(join(root, source)).catch(async (error) => {
    if (source === path) throw error
    return readFile(join(root, path))
  })
  entries[path] = [data, { level: /\.(zip|woff2|webp|wav)$/.test(path) ? 0 : 5 }]
}
entries['START.md'] = Buffer.from(
  '# Paid Once web kit\n\nUse Node 22.15 or newer. Run npm ci, npm test and npm start. Open http://127.0.0.3:4210/. The full repository is required for Android and the testnet observer.\n',
)
const bytes = zipSync(entries)
await mkdir(join(root, 'dist'), { recursive: true })
await writeFile(join(root, 'dist', 'paid-once.zip'), bytes)
console.log('Prepared web example archive')
