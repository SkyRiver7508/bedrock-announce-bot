'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { EventEmitter } = require('node:events')
const { BotService } = require('../src/bot')
const { createHttpServer } = require('../src/http')
const { pickFriendSession } = require('../src/session')

class MockClient extends EventEmitter {
  constructor (options) {
    super()
    this.options = options
    this.username = 'AnnounceBot'
    this.sent = []
    this.closed = false
  }

  queue (name, params) { this.sent.push({ name, params }) }
  disconnect () { this.closed = true; this.emit('close') }
  close () { this.closed = true; this.emit('close') }
}

async function withServer (service, fn) {
  const server = createHttpServer({ service, controlToken: 'test-token-123456' })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${server.address().port}`
  try { await fn(base) } finally { await new Promise((resolve) => server.close(resolve)) }
}

function post (base, path, body, token = 'test-token-123456') {
  return fetch(base + path, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify(body || {})
  })
}

test('pickFriendSession matches only the named host', () => {
  const sessions = [
    { customProperties: { hostName: 'OtherFriend', worldName: 'A' } },
    { customProperties: { hostName: 'Target Friend', worldName: 'B' } }
  ]
  assert.equal(pickFriendSession(sessions, 'target friend').customProperties.worldName, 'B')
  assert.equal(pickFriendSession(sessions, 'Missing'), null)
})

test('health, auth, join validation, announce flow, and leave', async () => {
  let mock
  const service = new BotService({
    username: 'AnnounceBot',
    profilesFolder: '/tmp/bedrock-announce-bot-test-profiles',
    createClient: (options) => {
      mock = new MockClient(options)
      return mock
    }
  })

  await withServer(service, async (base) => {
    let res = await fetch(base + '/health')
    assert.equal(res.status, 200)
    assert.deepEqual(await res.json(), { ok: true, minecraftConnected: false, state: 'idle' })

    res = await post(base, '/announce', { message: 'hello' }, 'wrong-token')
    assert.equal(res.status, 401)

    res = await post(base, '/join', { friendName: '' })
    assert.equal(res.status, 400)

    res = await post(base, '/announce', { message: 'hello' })
    assert.equal(res.status, 409)

    res = await post(base, '/join', { friendName: 'Target Friend' })
    assert.equal(res.status, 202)
    assert.equal((await res.json()).state, 'authenticating')

    mock.options.onMsaCode({
      verification_uri: 'https://www.microsoft.com/link',
      user_code: 'ABCD1234',
      message: 'login'
    })
    res = await fetch(base + '/health')
    let health = await res.json()
    assert.equal(health.auth.userCode, 'ABCD1234')
    assert.equal(health.auth.verificationUri, 'https://www.microsoft.com/link')

    const selected = await mock.options.world.pickSession([
      { customProperties: { hostName: 'Other', worldName: 'No' } },
      { customProperties: { hostName: 'Target Friend', worldName: 'Yes' } }
    ])
    assert.equal(selected.customProperties.worldName, 'Yes')

    mock.emit('join')
    res = await post(base, '/announce', { message: 'too early' })
    assert.equal(res.status, 409)

    mock.emit('spawn')
    res = await fetch(base + '/health')
    health = await res.json()
    assert.equal(health.minecraftConnected, true)
    assert.equal(health.state, 'connected')
    assert.equal(health.auth, undefined)

    res = await post(base, '/announce', { message: '서버 점검 안내' })
    assert.equal(res.status, 200)
    assert.deepEqual(await res.json(), { ok: true, delivered: 1 })
    assert.equal(mock.sent[0].name, 'text')
    assert.equal(mock.sent[0].params.message, '[안내] 서버 점검 안내')
    assert.equal(mock.sent[0].params.type, 'chat')

    res = await post(base, '/announce', { message: 'bad\nmessage' })
    assert.equal(res.status, 400)

    res = await post(base, '/leave', {})
    assert.equal(res.status, 200)
    assert.equal((await res.json()).state, 'disconnected')
    assert.equal(mock.closed, true)
  })
})

test('missing friend session leaves a clear error and does not join another world', async () => {
  let mock
  const service = new BotService({
    createClient: (options) => {
      mock = new MockClient(options)
      return mock
    }
  })
  service.join('Missing Friend')
  await assert.rejects(
    () => mock.options.world.pickSession([{ customProperties: { hostName: 'Someone Else' } }]),
    /친구 월드 세션을 찾지 못했습니다/
  )
  assert.equal(service.health().state, 'error')
  assert.match(service.health().error, /Missing Friend/)
})

test('announce rate limit returns 429', async () => {
  let mock
  const service = new BotService({
    rateLimitPerMinute: 2,
    createClient: (options) => {
      mock = new MockClient(options)
      return mock
    }
  })

  await withServer(service, async (base) => {
    await post(base, '/join', { friendName: 'Target' })
    mock.emit('spawn')
    assert.equal((await post(base, '/announce', { message: 'one' })).status, 200)
    assert.equal((await post(base, '/announce', { message: 'two' })).status, 200)
    assert.equal((await post(base, '/announce', { message: 'three' })).status, 429)
  })
})

test('OPTIONS and unknown command-like paths are handled safely', async () => {
  const service = new BotService({ createClient: () => new MockClient({}) })
  await withServer(service, async (base) => {
    const options = await fetch(base + '/announce', { method: 'OPTIONS' })
    assert.equal(options.status, 204)
    const command = await post(base, '/command', { command: '/op me' })
    assert.equal(command.status, 404)
  })
})

test('announce-once joins, sends, and leaves', async () => {
  let mock
  const service = new BotService({
    leaveDelayMs: 0,
    createClient: (options) => {
      mock = new MockClient(options)
      setTimeout(async () => {
        await options.world.pickSession([
          { customProperties: { hostName: 'Target Friend', worldName: 'Yes' } }
        ])
        mock.emit('spawn')
      }, 0)
      return mock
    }
  })

  await withServer(service, async (base) => {
    const res = await post(base, '/announce-once', { friendName: 'Target Friend', message: '점검 안내' })
    assert.equal(res.status, 200)
    assert.deepEqual(await res.json(), { ok: true, delivered: 1, mode: 'once', keptConnected: false })
    assert.equal(mock.sent[0].params.message, '[안내] 점검 안내')
    assert.equal(mock.closed, true)
    assert.equal(service.health().state, 'disconnected')
  })
})

test('announce-once reports missing session, token, and validation errors', async () => {
  let mock
  const service = new BotService({
    leaveDelayMs: 0,
    createClient: (options) => {
      mock = new MockClient(options)
      setTimeout(async () => {
        try {
          await options.world.pickSession([{ customProperties: { hostName: 'Someone Else' } }])
        } catch {}
      }, 0)
      return mock
    }
  })

  await withServer(service, async (base) => {
    let res = await post(base, '/announce-once', { friendName: 'Target', message: 'hi' }, 'wrong-token')
    assert.equal(res.status, 401)
    assert.equal((await res.json()).code, 'unauthorized')

    res = await post(base, '/announce-once', { friendName: '', message: 'hi' })
    assert.equal(res.status, 400)

    res = await post(base, '/announce-once', { friendName: 'Target', message: 'bad\nmessage' })
    assert.equal(res.status, 400)

    res = await post(base, '/announce-once', { friendName: 'Target', message: 'hi' })
    assert.equal(res.status, 404)
    const body = await res.json()
    assert.equal(body.code, 'session_not_found')
    assert.match(body.error, /세션을 찾지 못했습니다/)
    assert.equal(mock.sent.length, 0)
  })
})

test('announce-once returns auth info instead of hanging, then resumes after login', async () => {
  let mock
  const service = new BotService({
    leaveDelayMs: 0,
    authWaitMs: 30,
    onceTimeoutMs: 5000,
    createClient: (options) => {
      mock = new MockClient(options)
      setTimeout(() => options.onMsaCode({
        verification_uri: 'https://www.microsoft.com/link',
        user_code: 'WXYZ9876',
        message: 'login'
      }), 0)
      return mock
    }
  })

  await withServer(service, async (base) => {
    let res = await post(base, '/announce-once', { friendName: 'Target', message: 'hi' })
    assert.equal(res.status, 401)
    let body = await res.json()
    assert.equal(body.code, 'auth_required')
    assert.equal(body.auth.userCode, 'WXYZ9876')

    res = await fetch(base + '/health')
    assert.equal((await res.json()).auth.userCode, 'WXYZ9876')

    // Simulate the user finishing device-code login on the iPhone.
    setTimeout(() => mock.emit('spawn'), 10)
    res = await post(base, '/announce-once', { friendName: 'Target', message: 'hi' })
    assert.equal(res.status, 200)
    body = await res.json()
    assert.equal(body.mode, 'once')
    assert.equal(mock.closed, true)
  })
})

test('announce-once while already connected sends and keeps the connection', async () => {
  let mock
  const service = new BotService({
    createClient: (options) => {
      mock = new MockClient(options)
      return mock
    }
  })

  await withServer(service, async (base) => {
    await post(base, '/join', { friendName: 'Target' })
    mock.emit('spawn')
    const res = await post(base, '/announce-once', { friendName: 'target', message: 'hi' })
    assert.equal(res.status, 200)
    assert.deepEqual(await res.json(), { ok: true, delivered: 1, mode: 'already-connected', keptConnected: true })
    assert.equal(mock.closed, false)
    assert.equal(service.health().state, 'connected')
  })
})
