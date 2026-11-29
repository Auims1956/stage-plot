import { useState } from 'react'
import type { Account } from '../api'

export function AccountDialog({
  account,
  onClose,
  onRegister,
  onLogin,
  onLogout,
  onUpload,
}: {
  account: Account | null
  onClose: () => void
  onRegister: (email: string, password: string) => Promise<void>
  onLogin: (email: string, password: string) => Promise<void>
  onLogout: () => Promise<void>
  onUpload: () => Promise<void>
}) {
  const [email, setEmail] = useState(account?.email ?? '')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reach the account server.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <dialog className="sheet narrow account" open>
      <header>
        <h2>{account ? 'Your account' : 'Sign in'}</h2>
        <button type="button" onClick={onClose}>Close</button>
      </header>
      {account ? (
        <>
          <p>Signed in as {account.email}. Plots, templates, and My defaults save to this account.</p>
          <p className="fine">The plan is {account.plan}. Selling a subscription can use this same account later.</p>
          <div className="row-actions">
            <button type="button" disabled={busy} onClick={() => run(onUpload)}>Upload this browser’s plots</button>
            <button type="button" disabled={busy} onClick={() => run(onLogout)}>Sign out</button>
          </div>
        </>
      ) : (
        <>
          <p>Use the same email on a computer, tablet, or phone. The plots on this browser stay here until you upload them.</p>
          <label>
            Email
            <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label>
            Password
            <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          {error && <p className="fine">{error}</p>}
          <div className="row-actions">
            <button type="button" disabled={busy} onClick={() => run(() => onLogin(email, password))}>Sign in</button>
            <button type="button" disabled={busy} onClick={() => run(() => onRegister(email, password))}>Create account</button>
          </div>
          <p className="fine">Password is at least 8 characters. It is stored as a hash, not as text.</p>
        </>
      )}
    </dialog>
  )
}

export function ImportDialog({
  onUpload,
  onSkip,
}: {
  onUpload: () => Promise<void>
  onSkip: () => void
}) {
  const [busy, setBusy] = useState(false)
  return (
    <dialog className="sheet narrow account" open>
      <header>
        <h2>Upload this browser’s plots?</h2>
      </header>
      <p>This browser already has stage plots or templates. They can be copied into the account you just signed in to. JSON backups from Open… still work either way.</p>
      <div className="row-actions">
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setBusy(true)
            void onUpload().finally(() => setBusy(false))
          }}
        >
          Upload them
        </button>
        <button type="button" onClick={onSkip}>Not now</button>
      </div>
    </dialog>
  )
}
