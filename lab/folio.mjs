import { pathToFileURL } from 'node:url'
import { exercise } from './run.mjs'

export const offer = {
  sku: 'timed-access',
  title: '30-day access',
  amountZat: '125000',
  durationDays: 30,
}

export default function run(decision = 'approve') {
  return exercise('folio', offer, decision)
}

// Run from the web project root with node lab/folio.mjs
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  console.log(await run(process.argv[2]))
}
