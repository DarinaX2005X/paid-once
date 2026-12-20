import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { startServers } from '../tools/server.mjs'
import { client } from './http-client.mjs'

test('Inline developer examples exercise real issuer decisions and discard the fixture', async () => {
  const dataDir = await mkdtemp(join(tmpdir(), 'po-lab-'))
  const ports = { site: 14310, fieldwork: 14311, folio: 14312, wallet: 14313 }
  const servers = await startServers({ dataDir, ports })
  try {
    const c = client(servers.origins.site)
    const run = (service, decision, headers = {}) =>
      c.send('/lab/run', { method: 'POST', body: { service, decision }, headers })
    for (const service of ['fieldwork', 'folio']) {
      for (const decision of ['approve', 'decline']) {
        const response = await run(service, decision)
        assert.equal(response.status, 200)
        const data = JSON.parse(response.bytes)
        assert.equal(data.before, 'locked')
        assert.equal(data.status, decision === 'approve' ? 'granted' : 'declined')
        assert.equal(data.resourceStatus, decision === 'approve' ? 200 : 403)
        assert.equal(data.daysLeft, service === 'folio' && decision === 'approve' ? 8 : null)
        assert.equal(data.deadlinePreserved, true)
        assert.equal(response.headers['set-cookie'], undefined)
      }
    }
    const pair = await Promise.all([run('fieldwork', 'decline'), run('folio', 'approve')])
    assert.deepEqual(pair.map(r => r.status), [200, 200])
    assert.deepEqual(pair.map(r => JSON.parse(r.bytes).resourceStatus), [403, 200])
    assert.equal((await run('folio', 'approve', { origin: servers.origins.folio })).status, 403)
    assert.equal((await run('unknown', 'approve')).status, 400)
    assert.equal((await run('fieldwork', 'unrecognized')).status, 400)
  } finally {
    await servers.close()
    await rm(dataDir, { recursive: true, force: true })
  }
})
