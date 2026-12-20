import { useState } from 'react';
import type { FormEvent } from 'react';
import { BRAND } from '../config';
import { signIn } from '../lib/auth';
import { navigate } from '../lib/router';

export default function Login() {
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || !pw) return;
    setBusy(true);
    setErr('');
    const m = await signIn(pw);
    setBusy(false);
    if (m) {
      setErr(m);
      return;
    }
    setPw('');
    navigate('/pos', true);
  };

  return (
    <main className="login">
      <form className="login-card" onSubmit={submit}>
        <h1>{BRAND.name}</h1>
        <span className="micro">STAFF SIGN-IN</span>
        <input
          className="field"
          type="password"
          autoComplete="current-password"
          placeholder="Password"
          aria-label="Staff password"
          value={pw}
          onChange={(e) => setPw(e.target.value)}
        />
        {err && <p className="warn" role="alert">{err}</p>}
        <button type="submit" className="btn btn-primary btn-lg" disabled={busy || !pw}>
          {busy ? 'SIGNING IN…' : 'SIGN IN'}
        </button>
      </form>
    </main>
  );
}
