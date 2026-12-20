import { readdirSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
const cwd = fileURLToPath(new URL('../', import.meta.url))
const specs = []
function walk(folder) {
  for (const e of readdirSync(join(cwd, folder), { withFileTypes: true })) {
    if (e.name.startsWith('.') || e.name === 'node_modules') continue
    const name = join(folder, e.name)
    if (e.isDirectory()) walk(name)
    if (e.isFile() && /\.test\.(mjs|js)$/.test(e.name)) specs.push(name)
  }
}
walk('packages')
walk('tests')
import { existsSync } from 'node:fs'
if (existsSync(join(cwd, 'observer/test'))) walk('observer/test')
if (!specs.length) throw Error('No tests discovered')
const run = spawnSync(process.execPath, ['--test', '--test-concurrency=1', ...specs], {
  stdio: 'inherit',
  cwd,
})
process.exitCode = run.status ?? 1
