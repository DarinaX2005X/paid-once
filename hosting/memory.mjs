import { DatabaseSync } from 'node:sqlite'

// This adapter is bundled only into the public lab. Each exercise has a
// brand-new, memory-only database. The real vault stays with each issuer.
export function openVault(path) {
  if (path !== ':memory:') throw new Error('Only transient lab data is permitted')
  return new DatabaseSync(':memory:')
}
