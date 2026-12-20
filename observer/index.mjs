import { openVault } from '../packages/issuer/vault.mjs'
import { execFile, execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { promisify } from 'node:util'
import { createLedger } from './ledger.mjs'

const run = promisify(execFile)
const execution = {
  windowsHide: true,
  timeout: 115000,
  encoding: 'utf8',
  maxBuffer: 16 * 1024 * 1024,
  stdio: ['ignore', 'pipe', 'pipe'],
}

function worker({ merchant, binary, directory, wsl = process.platform === 'win32' }) {
  if (!/^[a-z][a-z0-9_-]{0,40}$/.test(merchant ?? '')) throw Error('Expected merchant slug')
  const ubuntu = ['-d', 'Ubuntu', '--']
  const base =
    (wsl ? execFileSync('wsl.exe', [...ubuntu, 'printenv', 'HOME'], execution).trim() : homedir()) +
    '/.local/share/paid-once'
  const executable =
    binary ?? process.env.PAID_ONCE_OBSERVER_BIN ?? base + '/target/debug/paid-once-observer'
  const store = directory ?? base + '/receivers/' + merchant
  const command = wsl ? 'wsl.exe' : executable
  const args = (verb, ...extra) => [...(wsl ? [...ubuntu, executable] : []), verb, store, ...extra]
  return {
    init: () => JSON.parse(execFileSync(command, args('init'), execution)),
    allocate: () => {
      // The observer, not a remote requester, chooses each diversifier.
      const index = randomBytes(11).toString('hex')
      return JSON.parse(execFileSync(command, args('reserve', index), execution)).receiver
    },
    fetch: async (start) => {
      const result = await run(command, args('scan', String(start)), execution)
      return JSON.parse(result.stdout)
    },
  }
}

export function createObserver(options) {
  const { merchant, dbPath = join(homedir(), '.paid-once', 'vault', merchant, 'observer.sqlite') } = options
  const client = worker(options)
  mkdirSync(dirname(dbPath), { recursive: true, mode: 0o700 })
  return createLedger(openVault(dbPath), merchant, client)
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [, , command, merchant] = process.argv
  try {
    const client = worker({ merchant })
    if (command === 'init') {
      console.log(client.init())
    } else if (command === 'check') {
      // Read-only diagnostics. Never advance the merchant's scan cursor.
      const { network, tipHeight, birthday, blocks, notes } = await client.fetch(0)
      console.log({ network, tipHeight, birthday, blocks: blocks.length, notes: notes.length })
    } else {
      throw Error('Expected init or check')
    }
  } catch {
    console.error(
      'Observer failed. Check worker build, testnet connectivity and private storage. Usage: node observer/index.mjs init|check <merchant>',
    )
    process.exitCode = 1
  }
}
