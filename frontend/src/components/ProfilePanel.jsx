import { useEffect, useState } from 'react';
import { api } from '../api.js';

export default function ProfilePanel({ user, notify, onSignOut, onSaved }) {
  const [profile, setProfile] = useState({ name: user?.name || '', email: user?.email || '', phone: '', address: '' });
  const [busy, setBusy] = useState(true);
  useEffect(() => {
    api.getProfile().then(setProfile).catch((error) => notify(error.message, 'err')).finally(() => setBusy(false));
  }, []);
  async function save(event) {
    event.preventDefault();
    try {
      const saved = await api.updateProfile(profile);
      setProfile(saved);
      onSaved?.(saved);
      notify('Profile saved');
    }
    catch (error) { notify(error.message, 'err'); }
  }
  if (busy) return <section className="panel"><p>Loading your profile…</p></section>;
  return (
    <section className="panel profile-panel">
      <span className="eyebrow">YOUR ACCOUNT</span>
      <h1>Profile details</h1>
      <p className="muted">Use these details for order updates and checkout.</p>
      <form className="stack-form profile-form" onSubmit={save}>
        <label>Name<input required minLength="2" value={profile.name || ''} onChange={(e) => setProfile({ ...profile, name: e.target.value })} /></label>
        <label>Email<input value={profile.email || ''} readOnly /></label>
        <label>Phone<input type="tel" value={profile.phone || ''} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} /></label>
        <label>Delivery address<textarea rows="3" value={profile.address || ''} onChange={(e) => setProfile({ ...profile, address: e.target.value })} /></label>
        <div className="profile-actions"><button className="btn">Save changes</button><button className="btn btn-light" type="button" onClick={onSignOut}>Sign out</button></div>
      </form>
    </section>
  );
}
