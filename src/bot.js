'use strict'

const { pickFriendSession, candidateHostNames } = require('./session')

const ACTIVE_STATES = new Set(['authenticating', 'joining', 'connected'])
const CONTROL_RE = /[\u0000-\u001f\u007f]/

class BotError extends Error {
  constructor (message, statusCode = 400, code = 'bad_request', details = undefined) {
    super(message)
    this.statusCode = statusCode
    this.code = code
    this.details = details
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function cleanError (error) {
  const message = error?.message || String(error || '알 수 없는 오류')
  return message.replace(CONTROL_RE, ' ').slice(0, 300)
}

function validateFriendName (friendName) {
  if (typeof friendName !== 'string') throw new BotError('friendName이 필요합니다.')
  const value = friendName.trim()
  if (!value || value.length > 32 || CONTROL_RE.test(value)) {
    throw new BotError('friendName은 1~32자의 게이머태그여야 합니다.')
  }
  return value
}

function validateMessage (message) {
  if (typeof message !== 'string') throw new BotError('message가 필요합니다.')
  const value = message.trim()
  if (!value) throw new BotError('메시지가 비어 있습니다.')
  if (value.length > 200) throw new BotError('메시지는 최대 200자까지 보낼 수 있습니다.')
  if (CONTROL_RE.test(value)) throw new BotError('메시지에 개행이나 제어문자를 넣을 수 없습니다.')
  return value
}

class BotService {
  constructor (options = {}) {
    this.createClient = options.createClient || ((clientOptions) => require('bedrock-protocol').createClient(clientOptions))
    // Xbox 세션 조회는 15초 deadline 안에 인증까지 포함하므로, device-code 로그인을
    // 먼저 끝낸 authflow를 클라이언트에 넘겨야 첫 로그인이 시간 초과로 죽지 않는다.
    this.createAuthflow = options.createAuthflow || (options.createClient ? null : (onMsaCode) => {
      const { Authflow, Titles } = require('prismarine-auth')
      return new Authflow(this.username, this.profilesFolder, {
        authTitle: Titles.MinecraftNintendoSwitch,
        deviceType: 'Nintendo',
        flow: 'live'
      }, onMsaCode)
    })
    this.joinGeneration = 0
    this.username = options.username || 'AnnounceBot'
    this.profilesFolder = options.profilesFolder
    this.prefix = options.prefix ?? '[안내]'
    this.rateLimitPerMinute = options.rateLimitPerMinute ?? 30
    this.now = options.now || (() => Date.now())
    this.sleep = options.sleep || sleep
    // announce-once 정책: 전체 대기 상한, 인증 코드가 뜬 뒤 로그인 완료를 기다리는 시간,
    // 전송 후 퇴장 전 짧은 대기. 인증 대기가 끝나면 요청은 401로 반환하되
    // 로그인 시도 자체는 살려 두어, 사용자가 로그인을 마친 뒤 다시 누르면 이어서 전송한다.
    this.onceTimeoutMs = options.onceTimeoutMs ?? 60_000
    this.authWaitMs = options.authWaitMs ?? 40_000
    this.leaveDelayMs = options.leaveDelayMs ?? 750
    this.onceOwned = false
    this.onceInProgress = false
    this.lastErrorCode = undefined

    this.state = 'idle'
    this.friendName = undefined
    this.auth = undefined
    this.error = undefined
    this.client = null
    this.intentionalLeave = false
    this.sentAt = []
  }

  health () {
    const result = {
      ok: true,
      minecraftConnected: this.state === 'connected',
      state: this.state
    }
    if (this.friendName) result.friendName = this.friendName
    if (this.auth) result.auth = this.auth
    if (this.error) result.error = this.error
    return result
  }

  join (friendNameInput) {
    const friendName = validateFriendName(friendNameInput)
    if (ACTIVE_STATES.has(this.state)) {
      throw new BotError(`이미 ${this.state} 상태입니다. 먼저 나가기를 눌러주세요.`, 409, 'already_active')
    }

    this.friendName = friendName
    this.auth = undefined
    this.error = undefined
    this.lastErrorCode = undefined
    this.intentionalLeave = false
    this.state = 'authenticating'
    const generation = ++this.joinGeneration

    const onMsaCode = (data) => {
      if (generation !== this.joinGeneration) return
      this.state = 'authenticating'
      this.auth = {
        verificationUri: data?.verification_uri || data?.verificationUri,
        userCode: data?.user_code || data?.userCode,
        message: data?.message
      }
      for (const key of Object.keys(this.auth)) {
        if (this.auth[key] === undefined) delete this.auth[key]
      }
      console.log('[bot] Microsoft device-code login required')
    }

    const startClient = (authflow) => {
      if (generation !== this.joinGeneration) return
      let client
      try {
        client = this.createClient({
          username: this.username,
          profilesFolder: this.profilesFolder,
          offline: false,
          raknetBackend: 'jsp-raknet',
          conLog: null,
          ...(authflow ? { authflow } : {}),
          world: {
            pickSession: async (sessions) => {
              this.state = 'joining'
              this.auth = undefined
              console.log(`[bot] ${sessions.length} session(s) available, picking friend world`)
              for (const s of sessions) {
                const props = s?.customProperties || {}
                console.log('[bot] session hosts=', JSON.stringify(candidateHostNames(s)),
                  'customKeys=', JSON.stringify(Object.keys(props)),
                  'hostName=', props.hostName, 'worldName=', props.worldName,
                  'relatedKeys=', JSON.stringify(Object.keys(s?.relatedInfo || {})))
              }
              const session = pickFriendSession(sessions, friendName)
              if (!session) {
                const message = `친구 월드 세션을 찾지 못했습니다: ${friendName}. 친구가 월드를 열고 봇 계정과 Xbox 친구이며 참여가 열려 있는지 확인해주세요.`
                this.state = 'error'
                this.error = message
                this.lastErrorCode = 'session_not_found'
                throw new Error(message)
              }
              return session
            }
          },
          onMsaCode
        })
      } catch (error) {
        this.state = 'error'
        this.error = cleanError(error)
        console.error('[bot] createClient failed:', this.error)
        return
      }
      this.client = client
      this.bindClient(client)
    }

    if (this.createAuthflow) {
      ;(async () => {
        try {
          const authflow = this.createAuthflow(onMsaCode)
          await authflow.getXboxToken()
          console.log('[bot] Xbox token ready, starting client')
          this.auth = undefined
          startClient(authflow)
        } catch (error) {
          if (generation !== this.joinGeneration) return
          this.state = 'error'
          this.error = cleanError(error)
          this.lastErrorCode = 'auth_failed'
          this.auth = undefined
          console.error('[bot] pre-auth failed:', this.error)
        }
      })()
      return this.health()
    }

    startClient(null)
    if (this.state === 'error') throw new BotError(this.error, 502, 'join_failed')
    return this.health()
  }

  bindClient (client) {
    client.on('join', () => {
      if (this.client !== client) return
      this.state = 'joining'
      this.auth = undefined
      this.error = undefined
    })

    client.on('spawn', () => {
      if (this.client !== client) return
      this.state = 'connected'
      this.auth = undefined
      this.error = undefined
    })

    client.on('kick', (packet) => {
      if (this.client !== client) return
      this.state = 'error'
      this.lastErrorCode = 'kicked'
      this.error = `월드에서 내보내졌습니다${packet?.message ? `: ${cleanError(packet.message)}` : ''}`
      this.auth = undefined
    })

    client.on('error', (error) => {
      if (this.client !== client) return
      if (this.intentionalLeave) return
      this.state = 'error'
      this.error = cleanError(error)
      console.error('[bot] client error:', this.error)
      if (!this.lastErrorCode) this.lastErrorCode = 'join_failed'
      this.auth = undefined
    })

    client.on('close', () => {
      if (this.client !== client) return
      this.client = null
      this.auth = undefined
      if (this.intentionalLeave) {
        this.state = 'disconnected'
        this.error = undefined
        this.intentionalLeave = false
      } else if (this.state !== 'error') {
        this.state = 'disconnected'
      }
    })
  }

  leave () {
    this.joinGeneration++
    this.onceOwned = false
    const client = this.client
    this.intentionalLeave = true
    this.auth = undefined
    this.error = undefined

    if (client) {
      try {
        if (typeof client.disconnect === 'function') client.disconnect()
        else if (typeof client.close === 'function') client.close()
      } catch {
        try { client.close?.() } catch {}
      }
      // Some clients do not emit close synchronously; do not keep a stale handle.
      if (this.client === client) this.client = null
    }

    this.state = 'disconnected'
    this.intentionalLeave = false
    return this.health()
  }

  announce (messageInput) {
    const message = validateMessage(messageInput)
    if (this.state !== 'connected' || !this.client) {
      throw new BotError('봇이 아직 친구 월드에 접속하지 않았습니다.', 409, 'not_connected')
    }

    const now = this.now()
    this.checkRateLimit(now)

    const text = this.prefix ? `${this.prefix} ${message}` : message
    const sourceName = this.client.username || this.client.profile?.name || this.username

    // Bedrock 1.26 text packets include category/has_filtered_message.
    // Older protocol shapes omit them, so fall back if serialization rejects the new shape.
    try {
      this.client.queue('text', {
        needs_translation: false,
        category: 'authored',
        type: 'chat',
        source_name: sourceName,
        message: text,
        xuid: '',
        platform_chat_id: '',
        has_filtered_message: false
      })
    } catch {
      this.client.queue('text', {
        type: 'chat',
        needs_translation: false,
        source_name: sourceName,
        xuid: '',
        platform_chat_id: '',
        filtered_message: '',
        message: text
      })
    }

    this.sentAt.push(now)
    return { ok: true, delivered: 1 }
  }

  checkRateLimit (now = this.now()) {
    this.sentAt = this.sentAt.filter((at) => now - at < 60_000)
    if (this.sentAt.length >= this.rateLimitPerMinute) {
      throw new BotError('안내 메시지 전송 한도를 초과했습니다. 잠시 후 다시 시도해주세요.', 429, 'rate_limited')
    }
  }

  sameFriend (friendName) {
    return typeof this.friendName === 'string' &&
      this.friendName.trim().toLowerCase() === friendName.trim().toLowerCase()
  }

  async waitForConnected () {
    const deadline = this.now() + this.onceTimeoutMs
    let authDeadline = null
    while (true) {
      if (this.state === 'connected' && this.client) return
      if (this.state === 'error') {
        if (this.lastErrorCode === 'session_not_found') {
          throw new BotError(this.error || '친구 월드 세션을 찾지 못했습니다.', 404, 'session_not_found')
        }
        throw new BotError(this.error || '친구 월드에 입장하지 못했습니다.', 502, this.lastErrorCode || 'join_failed')
      }
      if (this.state === 'disconnected' || this.state === 'idle') {
        throw new BotError('친구 월드에 입장하지 못하고 연결이 종료됐습니다.', 502, 'join_failed')
      }
      const now = this.now()
      if (this.auth && authDeadline === null) authDeadline = now + this.authWaitMs
      if (authDeadline !== null && now >= authDeadline && this.state === 'authenticating') {
        throw new BotError(
          'Microsoft 로그인이 필요합니다. 상태 확인에 표시된 인증 주소와 코드로 iPhone에서 로그인한 뒤 다시 눌러주세요.',
          401,
          'auth_required',
          { auth: this.auth, state: this.state }
        )
      }
      if (now >= deadline) {
        // 인증 대기 중이면 로그인 시도를 살려 두고, 그 외에는 stale 접속을 정리한다.
        if (!(this.state === 'authenticating' && this.auth)) this.leave()
        throw new BotError('친구 월드 입장이 시간 안에 끝나지 않았습니다. 친구가 월드를 열고 있는지 확인한 뒤 다시 시도해주세요.', 504, 'timeout', { state: this.state })
      }
      await this.sleep(25)
    }
  }

  async announceOnce (friendNameInput, messageInput) {
    const friendName = validateFriendName(friendNameInput)
    const message = validateMessage(messageInput)
    this.checkRateLimit()
    if (this.onceInProgress) {
      throw new BotError('이미 안내 메시지 전송이 진행 중입니다. 잠시 후 다시 시도해주세요.', 409, 'once_in_progress')
    }
    this.onceInProgress = true
    try {
      if (this.state === 'connected' && this.client) {
        if (!this.sameFriend(friendName)) {
          throw new BotError(`이미 다른 친구(${this.friendName}) 월드에 접속 중입니다. 먼저 나가기를 눌러주세요.`, 409, 'already_connected_other')
        }
        // 이미 접속 중이면 메시지만 보내고 접속을 유지한다.
        const result = this.announce(message)
        return { ...result, mode: 'already-connected', keptConnected: true }
      }

      if (ACTIVE_STATES.has(this.state)) {
        if (!this.sameFriend(friendName)) {
          throw new BotError(`이미 다른 친구(${this.friendName}) 월드에 접속 중입니다. 먼저 나가기를 눌러주세요.`, 409, 'already_connected_other')
        }
        // 이전 announce-once가 시작한 입장/로그인을 이어서 기다린다.
      } else {
        this.join(friendName)
        this.onceOwned = true
      }

      await this.waitForConnected()
      const result = this.announce(message)
      const owned = this.onceOwned
      if (owned) {
        if (this.leaveDelayMs > 0) await this.sleep(this.leaveDelayMs)
        this.leave()
      }
      return { ...result, mode: owned ? 'once' : 'already-connected', keptConnected: !owned }
    } finally {
      this.onceInProgress = false
    }
  }
}

module.exports = { BotError, BotService, validateFriendName, validateMessage }
