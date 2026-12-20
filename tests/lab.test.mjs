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
    assert.deepEqual(
      pair.map((r) => r.status),
      [200, 200],
    )
    assert.deepEqual(
      pair.map((r) => JSON.parse(r.bytes).resourceStatus),
      [403, 200],
    )
    assert.equal((await run('folio', 'approve', { origin: servers.origins.folio })).status, 403)
    assert.equal((await run('unknown', 'approve')).status, 400)
    assert.equal((await run('fieldwork', 'unrecognized')).status, 400)
    const profile = {
      origin: 'https://example.invalid',
      offer: { sku: 'custom', title: 'Custom product', durationDays: 19, amountZat: '91000' },
    }
    const verify = async (overrides = {}) => {
      const body = { profile, state: 'active', decision: 'approve', returnDay: 22, ...overrides }
      const response = await c.send('/lab/verify', { method: 'POST', body })
      return [response.status, JSON.parse(response.bytes)]
    }
    for (const [choice, expected] of [
      [{}, 'ended'],
      [{ returnDay: 19 }, 'ended'],
      [{ returnDay: 18 }, 'granted'],
      [{ state: 'legacy' }, 'notEnrolled'],
      [{ state: 'pending' }, 'pending'],
      [{ state: 'refund' }, 'refund'],
      [{ state: 'revoked' }, 'revoked'],
      [{ decision: 'decline' }, 'declined'],
      [{ decision: 'timeout' }, 'expired'],
    ]) {
      const [code, outcome] = await verify(choice)
      assert.equal(code, 200)
      assert.equal(outcome.status, expected)
      assert.equal(outcome.resourceStatus, expected === 'granted' ? 200 : 403)
      assert.ok(outcome.deadlinePreserved)
      if (expected === 'granted') assert.equal(outcome.daysLeft, 1)
    }
    for (const extras of [
      { returnDay: -1 },
      { returnDay: 1.5 },
      { state: 'other' },
      { profile: { ...profile, origin: 'http://localhost:4444' } },
      { profile: { ...profile, offer: { ...profile.offer, amountZat: '0' } } },
      { profile: { ...profile, offer: { ...profile.offer, extra: 'x' } } },
    ]) {
      assert.equal((await verify(extras))[0], 400)
    }
  } finally {
    await servers.close()
    await rm(dataDir, { recursive: true, force: true })
  }
})
