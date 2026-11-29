import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  plan TEXT NOT NULL DEFAULT 'free',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS libraries (
  user_id TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
`

export async function openDatabase() {
  const url = process.env.DATABASE_URL || ''
  if (url.startsWith('postgres')) return openPostgres(url)
  return openSqlite(process.env.SQLITE_PATH || 'data/stageplots.sqlite')
}

function openSqlite(file) {
  mkdirSync(dirname(file), { recursive: true })
  const db = new DatabaseSync(file)
  db.exec(SCHEMA)
  return {
    async get(sql, params = []) {
      return db.prepare(sql).get(...params) ?? null
    },
    async all(sql, params = []) {
      return db.prepare(sql).all(...params)
    },
    async run(sql, params = []) {
      db.prepare(sql).run(...params)
    },
  }
}

async function openPostgres(url) {
  const pg = await import('pg')
  const pool = new pg.default.Pool({
    connectionString: url,
    ssl: /render\.com|sslmode=require/i.test(url) ? { rejectUnauthorized: false } : undefined,
  })
  const client = await pool.connect()
  try {
    for (const statement of SCHEMA.split(';').map((part) => part.trim()).filter(Boolean)) {
      await client.query(statement)
    }
  } finally {
    client.release()
  }
  return {
    async get(sql, params = []) {
      const result = await pool.query(toPg(sql), params)
      return result.rows[0] ?? null
    },
    async all(sql, params = []) {
      const result = await pool.query(toPg(sql), params)
      return result.rows
    },
    async run(sql, params = []) {
      await pool.query(toPg(sql), params)
    },
  }
}

function toPg(sql) {
  let i = 0
  return sql.replace(/\?/g, () => `$${++i}`)
}
