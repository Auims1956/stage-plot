import { createServer } from 'node:http'
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { openDatabase } from './db.mjs'

const scryptAsync = promisify(scrypt)
const PORT = Number(process.env.PORT || 8787)
const SESSION_DAYS = 30
const db = await openDatabase()
const hits = new Map()

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', 'http://localhost')
    if (req.method === 'OPTIONS') return send(res, 204, null)
    if (req.method === 'GET' && url.pathname === '/healthz') {
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' })
      res.end('ok')
      return
    }
    if (url.pathname.startsWith('/v1/')) return await route(req, res, url)
    if (process.env.NODE_ENV === 'production') return await staticFile(req, res, url.pathname)
    send(res, 404, { error: 'Not found' })
  } catch (error) {
    console.error(error)
    send(res, 500, { error: 'Something went wrong.' })
  }
})

server.listen(PORT, '0.0.0.0', () => {
  console.log(`stage plot api on ${PORT}`)
})

async function route(req, res, url) {
  if (req.method === 'POST' && url.pathname === '/v1/auth/register') return register(req, res)
  if (req.method === 'POST' && url.pathname === '/v1/auth/login') return login(req, res)
  if (req.method === 'POST' && url.pathname === '/v1/auth/logout') return logout(req, res)
  if (req.method === 'GET' && url.pathname === '/v1/auth/me') return me(req, res)
  if (req.method === 'GET' && url.pathname === '/v1/library') return getLibrary(req, res)
  if (req.method === 'PUT' && url.pathname === '/v1/library') return putLibrary(req, res)
  send(res, 404, { error: 'Not found' })
}

async function register(req, res) {
  if (!allow(req)) return send(res, 429, { error: 'Too many attempts. Wait a few minutes.' })
  const body = await readJson(req)
  const email = cleanEmail(body.email)
  const password = String(body.password || '')
  if (!email) return send(res, 400, { error: 'Enter a valid email address.' })
  if (password.length < 8) return send(res, 400, { error: 'Use at least 8 characters.' })
  if (password.length > 200) return send(res, 400, { error: 'That password is too long.' })
  const existing = await db.get('SELECT id FROM users WHERE email = ?', [email])
  if (existing) return send(res, 409, { error: 'An account with that email already exists. Sign in instead.' })
  const id = randomBytes(16).toString('hex')
  await db.run('INSERT INTO users (id, email, password_hash, plan, created_at) VALUES (?, ?, ?, ?, ?)', [
    id,
    email,
    await hashPassword(password),
    'free',
    new Date().toISOString(),
  ])
  await startSession(res, id)
  send(res, 201, { id, email, plan: 'free' })
}

async function login(req, res) {
  if (!allow(req)) return send(res, 429, { error: 'Too many attempts. Wait a few minutes.' })
  const body = await readJson(req)
  const email = cleanEmail(body.email)
  const password = String(body.password || '')
  const user = email ? await db.get('SELECT id, email, plan, password_hash FROM users WHERE email = ?', [email]) : null
  if (!user || !(await checkPassword(password, user.password_hash))) {
    return send(res, 401, { error: 'Email or password does not match.' })
  }
  await startSession(res, user.id)
  send(res, 200, { id: user.id, email: user.email, plan: user.plan })
}

async function logout(req, res) {
  const token = readCookie(req, 'nms_session')
  if (token) await db.run('DELETE FROM sessions WHERE id = ?', [token])
  res.setHeader('Set-Cookie', cookie('', 0))
  send(res, 200, { ok: true })
}

async function me(req, res) {
  const user = await userFrom(req)
  if (!user) return send(res, 401, { error: 'Sign in required.' })
  send(res, 200, { id: user.id, email: user.email, plan: user.plan })
}

async function getLibrary(req, res) {
  const user = await userFrom(req)
  if (!user) return send(res, 401, { error: 'Sign in required.' })
  const row = await db.get('SELECT data, updated_at FROM libraries WHERE user_id = ?', [user.id])
  if (!row) return send(res, 200, { empty: true })
  send(res, 200, { empty: false, updatedAt: row.updated_at, data: JSON.parse(row.data) })
}

async function putLibrary(req, res) {
  const user = await userFrom(req)
  if (!user) return send(res, 401, { error: 'Sign in required.' })
  const data = await readJson(req)
  if (!data || !Array.isArray(data.plots)) return send(res, 400, { error: 'Library is missing its plots.' })
  const now = new Date().toISOString()
  const json = JSON.stringify(data)
  const existing = await db.get('SELECT user_id FROM libraries WHERE user_id = ?', [user.id])
  if (existing) await db.run('UPDATE libraries SET data = ?, updated_at = ? WHERE user_id = ?', [json, now, user.id])
  else await db.run('INSERT INTO libraries (user_id, data, updated_at) VALUES (?, ?, ?)', [user.id, json, now])
  send(res, 200, { ok: true, updatedAt: now })
}

async function userFrom(req) {
  const token = readCookie(req, 'nms_session')
  if (!token) return null
  const session = await db.get('SELECT user_id, expires_at FROM sessions WHERE id = ?', [token])
  if (!session || session.expires_at < new Date().toISOString()) return null
  return db.get('SELECT id, email, plan FROM users WHERE id = ?', [session.user_id])
}

async function startSession(res, userId) {
  const token = randomBytes(32).toString('hex')
  const expires = new Date(Date.now() + SESSION_DAYS * 86400000).toISOString()
  await db.run('INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)', [token, userId, expires])
  res.setHeader('Set-Cookie', cookie(token, SESSION_DAYS * 86400))
}

function cookie(value, maxAge) {
  const secure = process.env.COOKIE_SECURE === 'true' || process.env.NODE_ENV === 'production'
  return [
    `nms_session=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAge}`,
    secure ? 'Secure' : '',
  ].filter(Boolean).join('; ')
}

function readCookie(req, name) {
  const raw = req.headers.cookie || ''
  for (const part of raw.split(';')) {
    const [key, ...rest] = part.trim().split('=')
    if (key === name) return decodeURIComponent(rest.join('='))
  }
  return ''
}

function cleanEmail(value) {
  const email = String(value || '').trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return ''
  return email
}

async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex')
  const hash = (await scryptAsync(password, salt, 32)).toString('hex')
  return `${salt}:${hash}`
}

async function checkPassword(password, stored) {
  const [salt, hash] = String(stored || '').split(':')
  if (!salt || !hash) return false
  const next = await scryptAsync(password, salt, 32)
  const left = Buffer.from(hash, 'hex')
  if (left.length !== next.length) return false
  return timingSafeEqual(left, next)
}

function allow(req) {
  const ip = req.socket.remoteAddress || 'local'
  const now = Date.now()
  const hit = hits.get(ip) || { count: 0, reset: now + 10 * 60 * 1000 }
  if (now > hit.reset) {
    hit.count = 0
    hit.reset = now + 10 * 60 * 1000
  }
  hit.count += 1
  hits.set(ip, hit)
  return hit.count <= 30
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    req.on('data', (chunk) => chunks.push(chunk))
    req.on('end', () => {
      if (!chunks.length) return resolve({})
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')))
      } catch (error) {
        reject(error)
      }
    })
    req.on('error', reject)
  })
}

function send(res, status, body) {
  const payload = body == null ? '' : JSON.stringify(body)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  })
  res.end(payload)
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' }

async function staticFile(req, res, pathname) {
  const root = join(process.cwd(), 'release')
  const requested = pathname === '/' ? '/stage-plot.html' : pathname
  const file = normalize(join(root, requested))
  if (!file.startsWith(root)) return send(res, 403, { error: 'Forbidden' })
  try {
    const bytes = await readFile(file)
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' })
    res.end(bytes)
  } catch {
    const html = await readFile(join(root, 'stage-plot.html'))
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
    res.end(html)
  }
}
