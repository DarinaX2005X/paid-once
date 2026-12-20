import { pathToFileURL } from 'node:url'
import { exercise } from './run.mjs'

export const offer = {
  sku: 'permanent-license',
  title: 'Permanent license',
  amountZat: '200000',
  durationDays: null,
}

export default function run(decision = 'approve') {
  return exercise('fieldwork', offer, decision)
}

// Run from the web project root with node lab/fieldwork.mjs
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  console.log(await run(process.argv[2]))
}
