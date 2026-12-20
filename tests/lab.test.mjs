import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { startServers } from '../tools/server.mjs'
import { client } from './http-client.mjs'
import { handle as hostedLab } from '../hosting/lab.mjs'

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

    const compare = (body, headers = {}) =>
      c.send('/lab/compare', { method: 'POST', body, headers })
    const hostedCompare = (body, headers = {}) =>
      hostedLab(new Request('https://review.example/api/lab?task=compare', {
        method: 'POST',
        headers: { origin: 'https://review.example', 'content-type': 'application/json', ...headers },
        body: JSON.stringify(body),
      }))
    for (const [target, survivor] of [['fieldwork', 'folio'], ['folio', 'fieldwork']]) {
      const response = await compare({ target })
      assert.equal(response.status, 200)
      assert.equal(response.headers['set-cookie'], undefined)
      const result = JSON.parse(response.bytes)
      const open = { fieldwork: 200, folio: 200 }
      const affected = { [target]: 403, [survivor]: 200 }
      assert.deepEqual(result, {
        ok: true, target, returnDay: 22, keysDistinct: true, wrongKeyRejected: true,
        revokedRetryRejected: true,
        outcomes: {
          fieldwork: {
            beforeFinish: 403, sameResource: true, deadlinePreserved: true, durationDays: null, daysLeft: null,
          },
          folio: {
            beforeFinish: 403, sameResource: true, deadlinePreserved: true, durationDays: 30, daysLeft: 8,
          },
        },
        checkpoints: {
          purchase: open, newBrowser: { fieldwork: 403, folio: 403 },
          declined: affected, wrongKey: affected, restored: open,
          signedOut: affected, signedIn: open, revoked: affected, revokedRetry: affected,
        },
      })
      const hosted = await hostedCompare({ target })
      assert.equal(hosted.status, 200)
      assert.equal(hosted.headers.get('set-cookie'), null)
      assert.match(hosted.headers.get('cache-control'), /no-store/)
      assert.deepEqual(await hosted.json(), result)
    }
    for (const body of [{}, [], null, { target: 'other' }, { target: 'folio', key: 'unwanted' }]) {
      assert.equal((await compare(body)).status, 400)
      assert.equal((await hostedCompare(body)).status, 400)
    }
    assert.equal((await compare({ target: 'folio' }, { origin: servers.origins.fieldwork })).status, 403)
    assert.equal((await hostedCompare({ target: 'folio' }, { origin: 'https://other.example' })).status, 403)
  } finally {
    await servers.close()
    await rm(dataDir, { recursive: true, force: true })
  }
})
