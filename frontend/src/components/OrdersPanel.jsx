import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';

const money = (value) => '₹' + Number(value || 0).toFixed(2);
const label = (value) => (value || '').replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
const steps = ['PLACED', 'PROCESSING', 'OUT_FOR_DELIVERY', 'DELIVERED'];

export default function OrdersPanel({ notify, onPayAgain }) {
  const [orders, setOrders] = useState([]);
  const [busy, setBusy] = useState(true);
  const reload = useCallback(async () => {
    try { setOrders(await api.getOrders()); }
    catch (error) { notify(error.message, 'err'); }
    finally { setBusy(false); }
  }, []);
  useEffect(() => { reload(); }, [reload]);

  async function cancel(order) {
    try {
      if (order.paymentStatus === 'PAID') await api.refundPayment(order._id);
      else await api.cancelOrder(order._id);
      notify(order.paymentStatus === 'PAID' ? 'Refund submitted and order cancelled' : 'Order cancelled');
      await reload();
    } catch (error) { notify(error.message, 'err'); }
  }

  return (
    <section className="panel">
      <div className="section-heading">
        <div><span className="eyebrow">YOUR BAKERY HISTORY</span><h1>My orders</h1></div>
        <button className="btn btn-light" onClick={reload}>Refresh</button>
      </div>
      {busy ? <p className="muted">Loading your orders…</p> : orders.length === 0 ? (
        <div className="empty-state"><span>🍰</span><h2>No orders yet</h2><p>Your next favourite cake is waiting in the catalogue.</p></div>
      ) : (
        <div className="order-list">
          {orders.map((order) => {
            const stepIndex = steps.indexOf(order.status);
            const canCancel = ['PENDING_PAYMENT', 'PLACED', 'PROCESSING', 'OUT_FOR_DELIVERY'].includes(order.status);
            return (
              <article className="order-card" key={order._id}>
                <div className="order-top">
                  <div><span className="eyebrow">ORDER {order._id.slice(-8).toUpperCase()}</span><h3>{new Date(order.createdAt).toLocaleDateString()}</h3></div>
                  <span className={'status-pill status-' + (order.status || '').toLowerCase()}>{label(order.status)}</span>
                </div>
                <div className="order-items">
                  {(order.items || []).map((item) => <div key={item.cakeId}><span>{item.name} <small>× {item.quantity}</small></span><strong>{money(item.price * item.quantity)}</strong></div>)}
                </div>
                <div className="order-meta"><span>{order.paymentMethod === 'RAZORPAY' ? 'Online payment' : 'Cash on delivery'} · {label(order.paymentStatus)}</span><strong>{money(order.total)}</strong></div>
                {order.status !== 'CANCELLED' && order.status !== 'PENDING_PAYMENT' && (
                  <div className="tracking">
                    {steps.map((step, i) => <div key={step} className={'track-step ' + (stepIndex >= i ? 'done' : '')}><i /><span>{label(step)}</span></div>)}
                  </div>
                )}
                <div className="order-actions">
                  {order.status === 'PENDING_PAYMENT' && <button className="btn" onClick={() => onPayAgain(order)}>Complete payment</button>}
                  {canCancel && <button className="btn btn-light" onClick={() => cancel(order)}>{order.paymentStatus === 'PAID' ? 'Cancel & refund' : 'Cancel order'}</button>}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
