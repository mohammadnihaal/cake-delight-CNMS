import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';

const blankCake = { name: '', description: '', category: 'Classic', price: '', available: true, imageUrl: '' };
const statuses = ['PLACED', 'PROCESSING', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED'];
const money = (value) => '₹' + Number(value || 0).toFixed(2);

export default function AdminPanel({ notify }) {
  const [cakes, setCakes] = useState([]);
  const [orders, setOrders] = useState([]);
  const [users, setUsers] = useState([]);
  const [profiles, setProfiles] = useState([]);
  const [cakeForm, setCakeForm] = useState(blankCake);
  const [editingId, setEditingId] = useState('');
  const [busy, setBusy] = useState(true);

  const reload = useCallback(async () => {
    setBusy(true);
    const results = await Promise.allSettled([
      api.adminCakes(), api.adminOrders(), api.adminUsers(), api.adminProfiles(),
    ]);
    const setters = [setCakes, setOrders, setUsers, setProfiles];
    const labels = ['cakes', 'orders', 'users', 'profiles'];
    const failures = [];
    results.forEach((result, index) => {
      if (result.status === 'fulfilled') setters[index](result.value);
      else failures.push(`${labels[index]}: ${result.reason?.message || 'could not load'}`);
    });
    if (failures.length) notify('Some admin data did not load — ' + failures.join('; '), 'err');
    setBusy(false);
  }, []);
  useEffect(() => { reload(); }, [reload]);

  async function saveCake(event) {
    event.preventDefault();
    const body = { ...cakeForm, price: Number(cakeForm.price) };
    try {
      if (editingId) await api.updateCake(editingId, body);
      else await api.createCake(body);
      notify(editingId ? 'Cake updated' : 'Cake added');
      setEditingId(''); setCakeForm(blankCake); await reload();
    } catch (error) { notify(error.message, 'err'); }
  }
  function editCake(cake) {
    setEditingId(cake._id);
    setCakeForm({ name: cake.name, description: cake.description || '', category: cake.category, price: cake.price, available: cake.available, imageUrl: cake.imageUrl || '' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  async function deleteCake(id) {
    if (!window.confirm('Delete this cake from the catalogue?')) return;
    try { await api.deleteCake(id); notify('Cake deleted'); await reload(); }
    catch (error) { notify(error.message, 'err'); }
  }
  async function updateStatus(orderId, status) {
    try { await api.updateOrderStatus(orderId, status); notify('Order status updated'); await reload(); }
    catch (error) { notify(error.message, 'err'); }
  }
  async function toggleUser(user) {
    try { await api.updateUser(user.id, { disabled: !user.disabled }); notify(user.disabled ? 'Account enabled' : 'Account disabled'); await reload(); }
    catch (error) { notify(error.message, 'err'); }
  }
  async function changeRole(user, role) {
    try { await api.updateUser(user.id, { role }); notify('User role updated'); await reload(); }
    catch (error) { notify(error.message, 'err'); }
  }
  async function deleteUser(user) {
    if (!window.confirm(`Permanently delete ${user.email}'s account and profile? Their order history will be retained.`)) return;
    try { await api.deleteUser(user.id); notify('User account deleted'); await reload(); }
    catch (error) { notify(error.message, 'err'); }
  }

  return (
    <section className="panel admin-panel">
      <div className="section-heading">
        <div><span className="eyebrow">STORE OPERATIONS</span><h1>Admin dashboard</h1></div>
        <button className="btn btn-light" onClick={reload}>Refresh</button>
      </div>
      {busy ? <p className="muted">Loading store data…</p> : <>
        <div className="admin-stats">
          <div><strong>{cakes.length}</strong><span>Cakes</span></div>
          <div><strong>{orders.length}</strong><span>Orders</span></div>
          <div><strong>{users.length}</strong><span>Accounts</span></div>
        </div>
        <section className="admin-section">
          <div className="section-heading"><div><span className="eyebrow">CATALOGUE</span><h2>{editingId ? 'Edit cake' : 'Add a cake'}</h2></div></div>
          <form className="admin-cake-form" onSubmit={saveCake}>
            <label>Name<input required minLength="2" value={cakeForm.name} onChange={(e) => setCakeForm({ ...cakeForm, name: e.target.value })} /></label>
            <label>Category<input required value={cakeForm.category} onChange={(e) => setCakeForm({ ...cakeForm, category: e.target.value })} /></label>
            <label>Price (₹)<input type="number" min="0" step="0.01" required value={cakeForm.price} onChange={(e) => setCakeForm({ ...cakeForm, price: e.target.value })} /></label>
            <label>Image URL<input type="url" value={cakeForm.imageUrl} onChange={(e) => setCakeForm({ ...cakeForm, imageUrl: e.target.value })} /></label>
            <label className="wide-field">Description<textarea rows="2" value={cakeForm.description} onChange={(e) => setCakeForm({ ...cakeForm, description: e.target.value })} /></label>
            <label className="check-label"><input type="checkbox" checked={cakeForm.available} onChange={(e) => setCakeForm({ ...cakeForm, available: e.target.checked })} /> Available to order</label>
            <div className="form-buttons"><button className="btn">{editingId ? 'Save cake' : 'Add cake'}</button>{editingId && <button className="btn btn-light" type="button" onClick={() => { setEditingId(''); setCakeForm(blankCake); }}>Cancel edit</button>}</div>
          </form>
          <div className="admin-table-wrap"><table><thead><tr><th>Cake</th><th>Category</th><th>Price</th><th>Availability</th><th>Actions</th></tr></thead><tbody>
            {cakes.map((cake) => <tr key={cake._id}><td><strong>{cake.name}</strong><small>{cake.description}</small></td><td>{cake.category}</td><td>{money(cake.price)}</td><td>{cake.available ? 'Available' : 'Sold out'}</td><td><div className="table-actions"><button onClick={() => editCake(cake)}>Edit</button><button className="danger-link" onClick={() => deleteCake(cake._id)}>Delete</button></div></td></tr>)}
          </tbody></table></div>
        </section>
        <section className="admin-section">
          <div className="section-heading"><div><span className="eyebrow">FULFILLMENT</span><h2>Manage orders</h2></div></div>
          <div className="admin-table-wrap"><table><thead><tr><th>Order</th><th>Customer</th><th>Items</th><th>Total</th><th>Payment</th><th>Status</th></tr></thead><tbody>
            {orders.map((order) => <tr key={order._id}><td>#{order._id.slice(-8)}</td><td>{order.email}<small>{order.userId}</small></td><td>{order.items.map((item) => item.name + ' ×' + item.quantity).join(', ')}</td><td>{money(order.total)}</td><td>{order.paymentMethod}<small>{order.paymentStatus}</small></td><td><select value={order.status} onChange={(e) => updateStatus(order._id, e.target.value)}>{!statuses.includes(order.status) && <option value={order.status}>{order.status.replaceAll('_', ' ')}</option>}{statuses.map((s) => <option key={s} value={s}>{s.replaceAll('_', ' ')}</option>)}</select></td></tr>)}
            {orders.length === 0 && <tr><td colSpan="6">No orders found.</td></tr>}
          </tbody></table></div>
        </section>
        <section className="admin-section">
          <div className="section-heading"><div><span className="eyebrow">CUSTOMERS</span><h2>Manage users</h2></div></div>
          <div className="admin-table-wrap"><table><thead><tr><th>Customer</th><th>Profile</th><th>Role</th><th>Access</th><th>Action</th></tr></thead><tbody>
            {users.map((user) => {
              const profile = profiles.find((p) => p.userId === user.id);
              return <tr key={user.id}><td><strong>{user.name}</strong><small>{user.email}</small></td><td>{profile?.phone || '—'}<small>{profile?.address || ''}</small></td><td><select value={user.role} onChange={(e) => changeRole(user, e.target.value)}><option value="customer">Customer</option><option value="admin">Admin</option></select></td><td>{user.disabled ? 'Disabled' : 'Active'}</td><td><div className="table-actions"><button className={user.disabled ? '' : 'danger-link'} onClick={() => toggleUser(user)}>{user.disabled ? 'Enable' : 'Disable'}</button><button className="danger-link" onClick={() => deleteUser(user)}>Delete</button></div></td></tr>;
            })}
          </tbody></table></div>
        </section>
      </>}
    </section>
  );
}
