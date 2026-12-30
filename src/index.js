'use strict'

const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const { BotService } = require('./bot')
const { createHttpServer } = require('./http')

function loadDotEnv (file = path.join(__dirname, '..', '.env')) {
  if (!fs.existsSync(file)) return
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const index = trimmed.indexOf('=')
    if (index <= 0) continue
    const key = trimmed.slice(0, index).trim()
    let value = trimmed.slice(index + 1).trim()
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1)
    }
    if (process.env[key] === undefined) process.env[key] = value
  }
}

loadDotEnv()

const port = Number(process.env.PORT || process.env.BOT_HTTP_PORT || 8002)
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error('PORT/BOT_HTTP_PORT가 올바르지 않습니다.')
  process.exit(1)
}

let controlToken = process.env.CONTROL_TOKEN || ''
let generatedToken = false
if (controlToken.length < 16) {
  controlToken = crypto.randomBytes(24).toString('base64url')
  generatedToken = true
}

const profilesFolder = process.env.PROFILES_FOLDER
  ? path.resolve(process.env.PROFILES_FOLDER)
  : path.join(__dirname, '..', 'profiles')
fs.mkdirSync(profilesFolder, { recursive: true })

function envMs (name, fallback) {
  const value = Number(process.env[name])
  return Number.isFinite(value) && value >= 0 ? value : fallback
}

const service = new BotService({
  username: process.env.BOT_USERNAME || 'AnnounceBot',
  profilesFolder,
  prefix: process.env.ANNOUNCE_PREFIX ?? '[안내]',
  onceTimeoutMs: envMs('ANNOUNCE_ONCE_TIMEOUT_MS', 60_000),
  authWaitMs: envMs('ANNOUNCE_ONCE_AUTH_WAIT_MS', 20_000),
  leaveDelayMs: envMs('ANNOUNCE_ONCE_LEAVE_DELAY_MS', 750)
})

const server = createHttpServer({ service, controlToken })
server.listen(port, '0.0.0.0', () => {
  console.log(`bedrock-announce-bot HTTP API: http://0.0.0.0:${port}`)
  console.log('iPhone 공간에는 이 호스트의 외부 주소와 조작 토큰을 입력하세요.')
  if (generatedToken) {
    console.log(`CONTROL_TOKEN (이번 실행용, 콘솔에만 표시): ${controlToken}`)
    console.log('재시작 후에도 같은 토큰을 쓰려면 .env에 CONTROL_TOKEN을 설정하세요.')
  }
})

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    try { service.leave() } catch {}
    server.close(() => process.exit(0))
    setTimeout(() => process.exit(0), 3000).unref()
  })
}
