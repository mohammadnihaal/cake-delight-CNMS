import { useEffect, useState } from 'react';

const money = (value) => '₹' + Number(value || 0).toFixed(2);
export default function BasketDrawer({ open, basket, onClose, onUpdate, onRemove, onCheckout, email: profileEmail, onlineEnabled }) {
  const [checkoutEmail, setCheckoutEmail] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('COD');
  const [busy, setBusy] = useState(false);
  const items = basket?.items || [];
  useEffect(() => {
    if (open) setCheckoutEmail(profileEmail || '');
  }, [open, profileEmail]);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    try { await onCheckout(checkoutEmail, paymentMethod); }
    finally { setBusy(false); }
  }

  return (
    <>
      {open && <div className="overlay" onClick={onClose} />}
      <aside className={'drawer ' + (open ? 'open' : '')}>
        <div className="drawer-head">
          <div><span className="eyebrow">A LITTLE JOY</span><h2>Your bag</h2></div>
          <button className="icon-btn" onClick={onClose} aria-label="Close bag">×</button>
        </div>
        {items.length === 0 ? (
          <div className="empty-state"><span>🧁</span><h3>Your bag is empty</h3><p>Find a cake to make someone’s day.</p></div>
        ) : <>
          <ul className="items">
            {items.map((item) => (
              <li key={item.cakeId}>
                <div><strong>{item.name}</strong><small>{money(item.price)} each</small></div>
                <div className="qty">
                  <button aria-label="Decrease quantity" onClick={() => item.quantity > 1 ? onUpdate(item.cakeId, item.quantity - 1) : onRemove(item.cakeId)}>−</button>
                  <span>{item.quantity}</span>
                  <button aria-label="Increase quantity" onClick={() => onUpdate(item.cakeId, item.quantity + 1)}>+</button>
                  <button className="remove" aria-label={'Remove ' + item.name} onClick={() => onRemove(item.cakeId)}>×</button>
                </div>
              </li>
            ))}
          </ul>
          <div className="total"><span>Order total</span><strong>{money(basket.total)}</strong></div>
          <form className="checkout-form" onSubmit={submit}>
            <label>Email for order updates<input type="email" required placeholder="you@example.com" value={checkoutEmail} onChange={(e) => setCheckoutEmail(e.target.value)} /></label>
            <div className="payment-options">
              <label><input type="radio" name="payment" value="COD" checked={paymentMethod === 'COD'} onChange={() => setPaymentMethod('COD')} /> Cash on delivery</label>
              <label className={!onlineEnabled ? 'disabled-option' : ''}>
                <input type="radio" name="payment" value="RAZORPAY" checked={paymentMethod === 'RAZORPAY'} disabled={!onlineEnabled} onChange={() => setPaymentMethod('RAZORPAY')} />
                Pay online with Razorpay {!onlineEnabled && <small>Payment keys not configured</small>}
              </label>
            </div>
            <button className="btn wide" disabled={busy}>{busy ? 'Placing your order…' : paymentMethod === 'COD' ? 'Place order' : 'Continue to payment'}</button>
          </form>
          <p className="secure-note">Handmade with care · Secure checkout</p>
        </>}
      </aside>
    </>
  );
}
