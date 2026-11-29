import type { Persisted } from './storage'

export interface Account {
  id: string
  email: string
  /** free until a subscription is added. paid is reserved for selling. */
  plan: 'free' | 'paid'
}

let sync = false

export function cloudSyncEnabled(): boolean {
  return sync
}

export function setCloudSync(next: boolean) {
  sync = next
}

async function send(path: string, init?: RequestInit): Promise<Response> {
  return fetch(path, {
    ...init,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
  })
}

export async function authMe(): Promise<Account | null> {
  const res = await send('/v1/auth/me')
  if (!res.ok) return null
  return res.json()
}

export async function authRegister(email: string, password: string): Promise<Account> {
  const res = await send('/v1/auth/register', { method: 'POST', body: JSON.stringify({ email, password }) })
  const body = await res.json()
  if (!res.ok) throw new Error(body.error || 'Could not create the account.')
  return body
}

export async function authLogin(email: string, password: string): Promise<Account> {
  const res = await send('/v1/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) })
  const body = await res.json()
  if (!res.ok) throw new Error(body.error || 'Could not sign in.')
  return body
}

export async function authLogout(): Promise<void> {
  await send('/v1/auth/logout', { method: 'POST' })
  sync = false
}

export async function getLibrary(): Promise<{ empty: boolean; data?: Persisted }> {
  const res = await send('/v1/library')
  if (res.status === 401) return { empty: true }
  if (!res.ok) throw new Error('Could not load the account library.')
  return res.json()
}

export async function putLibrary(data: Persisted): Promise<void> {
  const res = await send('/v1/library', { method: 'PUT', body: JSON.stringify(data) })
  if (res.status === 401) return
  if (!res.ok) throw new Error('Could not save to the account.')
}
