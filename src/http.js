'use strict'

const http = require('node:http')
const crypto = require('node:crypto')
const { BotError } = require('./bot')

const MAX_BODY_BYTES = 4096

function tokenMatches (provided, expected) {
  if (typeof provided !== 'string' || typeof expected !== 'string' || !expected) return false
  const providedHash = crypto.createHash('sha256').update(provided).digest()
  const expectedHash = crypto.createHash('sha256').update(expected).digest()
  return crypto.timingSafeEqual(providedHash, expectedHash)
}

function sendJson (res, statusCode, body) {
  const payload = JSON.stringify(body)
  res.writeHead(statusCode, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(payload),
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers': 'authorization, content-type'
  })
  res.end(payload)
}

function readJsonBody (req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        reject(new BotError('요청 본문이 너무 큽니다.', 413, 'body_too_large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (size === 0) return resolve({})
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')))
      } catch {
        reject(new BotError('JSON 형식이 올바르지 않습니다.', 400, 'invalid_json'))
      }
    })
    req.on('error', reject)
  })
}

function requireAuth (req, controlToken) {
  const header = req.headers.authorization || ''
  const match = /^Bearer\s+(.+)$/i.exec(header)
  if (!match || !tokenMatches(match[1], controlToken)) {
    throw new BotError('조작 토큰이 올바르지 않습니다.', 401, 'unauthorized')
  }
}

function createHttpServer ({ service, controlToken }) {
  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', 'http://localhost')

      if (req.method === 'OPTIONS') {
        res.writeHead(204, {
          'access-control-allow-origin': '*',
          'access-control-allow-methods': 'GET, POST, OPTIONS',
          'access-control-allow-headers': 'authorization, content-type',
          'access-control-max-age': '600'
        })
        return res.end()
      }

      if (req.method === 'GET' && url.pathname === '/health') {
        return sendJson(res, 200, service.health())
      }

      if (req.method === 'POST' && url.pathname === '/join') {
        requireAuth(req, controlToken)
        const body = await readJsonBody(req)
        return sendJson(res, 202, service.join(body.friendName))
      }

      if (req.method === 'POST' && url.pathname === '/leave') {
        requireAuth(req, controlToken)
        await readJsonBody(req)
        return sendJson(res, 200, service.leave())
      }

      if (req.method === 'POST' && url.pathname === '/announce') {
        requireAuth(req, controlToken)
        const body = await readJsonBody(req)
        return sendJson(res, 200, service.announce(body.message))
      }

      if (req.method === 'POST' && url.pathname === '/announce-once') {
        requireAuth(req, controlToken)
        const body = await readJsonBody(req)
        return sendJson(res, 200, await service.announceOnce(body.friendName, body.message))
      }

      return sendJson(res, 404, { ok: false, error: '없는 경로입니다.' })
    } catch (error) {
      const statusCode = error?.statusCode || 500
      const message = statusCode >= 500 && !(error instanceof BotError)
        ? '서버 오류가 발생했습니다.'
        : error.message
      if (!res.headersSent) {
        sendJson(res, statusCode, {
          ok: false,
          error: message,
          ...(error?.code ? { code: error.code } : {}),
          ...(error?.details || {})
        })
      }
      else res.end()
    }
  })
}

module.exports = { createHttpServer, tokenMatches }
