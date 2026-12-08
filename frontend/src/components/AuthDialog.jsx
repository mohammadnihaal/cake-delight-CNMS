import { useState } from 'react';
import { api } from '../api.js';

export default function AuthDialog({ mode, onMode, onClose, onAuthenticated, resetToken, notify }) {
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '' });
  const [busy, setBusy] = useState(false);
  const change = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));
  const titles = {
    signin: ['Welcome back', 'Sign in to continue your order.'],
    signup: ['Create your account', 'A little sweetness starts here.'],
    forgot: ['Reset your password', 'We’ll send a secure reset link to your email.'],
    reset: ['Choose a new password', 'Your reset link is valid for 30 minutes.'],
  };

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    try {
      if (mode === 'signin' || mode === 'signup') {
        const result = mode === 'signin'
          ? await api.signin({ email: form.email, password: form.password })
          : await api.signup({ name: form.name, email: form.email, password: form.password });
        sessionStorage.setItem('cake-delight-token', result.token);
        onAuthenticated(result.user);
        notify(mode === 'signup' ? 'Your account is ready' : 'Welcome back');
      } else if (mode === 'forgot') {
        await api.forgotPassword(form.email);
        notify('If the account exists, a reset email is on its way');
        onMode('signin');
      } else {
        if (form.password !== form.confirm) throw new Error('Passwords do not match');
        await api.resetPassword(resetToken, form.password);
        notify('Password updated. Sign in with your new password.');
        onMode('signin');
      }
    } catch (error) { notify(error.message, 'err'); }
    finally { setBusy(false); }
  }

  return (
    <div className="overlay center auth-overlay" onClick={onClose}>
      <section className="modal auth-modal" onClick={(event) => event.stopPropagation()}>
        <button className="modal-close" onClick={onClose} aria-label="Close">×</button>
        <span className="eyebrow">CAKE DELIGHT ACCOUNT</span>
        <h2>{titles[mode][0]}</h2>
        <p className="muted">{titles[mode][1]}</p>
        <form className="stack-form" onSubmit={submit}>
          {mode === 'signup' && <label>Your name<input autoComplete="name" required minLength="2" value={form.name} onChange={change('name')} /></label>}
          {mode !== 'reset' && <label>Email address<input type="email" autoComplete="email" required value={form.email} onChange={change('email')} /></label>}
          {(mode === 'signin' || mode === 'signup' || mode === 'reset') && (
            <label>{mode === 'reset' ? 'New password' : 'Password'}
              <input type="password" autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} required minLength="8" value={form.password} onChange={change('password')} />
            </label>
          )}
          {mode === 'reset' && <label>Confirm password<input type="password" autoComplete="new-password" required minLength="8" value={form.confirm} onChange={change('confirm')} /></label>}
          <button className="btn wide" disabled={busy}>{busy ? 'Please wait…' : mode === 'signin' ? 'Sign in' : mode === 'signup' ? 'Create account' : mode === 'forgot' ? 'Send reset link' : 'Update password'}</button>
        </form>
        {mode === 'signin' && <div className="auth-links"><button onClick={() => onMode('forgot')}>Forgot password?</button><button onClick={() => onMode('signup')}>Create an account</button></div>}
        {mode === 'signup' && <p className="switch-auth">Already have an account? <button onClick={() => onMode('signin')}>Sign in</button></p>}
        {(mode === 'forgot' || mode === 'reset') && <p className="switch-auth"><button onClick={() => onMode('signin')}>Back to sign in</button></p>}
      </section>
    </div>
  );
}
