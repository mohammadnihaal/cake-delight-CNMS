import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from './api.js';
import Header from './components/Header.jsx';
import FilterBar from './components/FilterBar.jsx';
import CakeCard from './components/CakeCard.jsx';
import BasketDrawer from './components/BasketDrawer.jsx';
import AuthDialog from './components/AuthDialog.jsx';
import ProfilePanel from './components/ProfilePanel.jsx';
import OrdersPanel from './components/OrdersPanel.jsx';
import AdminPanel from './components/AdminPanel.jsx';
import CakeDetails from './components/CakeDetails.jsx';
import Toast from './components/Toast.jsx';

const EMPTY_FILTERS = { name: '', category: '', minPrice: '', maxPrice: '' };
const readSession = () => {
  const token = sessionStorage.getItem('cake-delight-token');
  if (!token) return null;
  try {
    const encoded = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = encoded + '='.repeat((4 - encoded.length % 4) % 4);
    const bytes = Uint8Array.from(atob(padded), (character) => character.charCodeAt(0));
    const claims = JSON.parse(new TextDecoder().decode(bytes));
    if (claims.exp * 1000 <= Date.now()) throw new Error('expired');
    return { id: claims.sub, name: claims.name, email: claims.email, role: claims.role };
  } catch {
    sessionStorage.removeItem('cake-delight-token');
    return null;
  }
};

export default function App() {
  const [user, setUser] = useState(readSession);
  const [profile, setProfile] = useState(null);
  const [tab, setTab] = useState('shop');
  const [pendingTab, setPendingTab] = useState('shop');
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState('signin');
  const [resetToken, setResetToken] = useState(() => new URLSearchParams(window.location.search).get('resetToken') || '');
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [cakes, setCakes] = useState([]);
  const [categories, setCategories] = useState([]);
  const [averages, setAverages] = useState({});
  const [basket, setBasket] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [onlineEnabled, setOnlineEnabled] = useState(false);
  const [detailsId, setDetailsId] = useState('');
  const [receipt, setReceipt] = useState(null);
  const [toast, setToast] = useState(null);

  const notify = useCallback((text, type = 'ok') => {
    setToast({ text, type });
    window.setTimeout(() => setToast(null), 3200);
  }, []);

  const loadAverages = useCallback(async () => {
    try {
      const rows = await api.getAverages();
      setAverages(Object.fromEntries(rows.map((row) => [row.cakeId, row])));
    } catch { /* ratings can be temporarily unavailable */ }
  }, []);

  useEffect(() => {
    api.getCategories().then(setCategories).catch(() => {});
    api.getPaymentConfig().then((config) => setOnlineEnabled(config.onlinePaymentsEnabled)).catch(() => {});
    loadAverages();
  }, [loadAverages]);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      api.getCakes(filters).then(setCakes).catch((error) => notify(error.message, 'err'));
    }, 220);
    return () => window.clearTimeout(timeout);
  }, [filters, notify]);

  useEffect(() => {
    if (!user) {
      setBasket(null);
      setProfile(null);
      return;
    }
    api.getBasket().then(setBasket).catch((error) => notify(error.message, 'err'));
    api.getProfile().then((value) => {
      setProfile(value);
      setUser((current) => current && current.name !== value.name ? { ...current, name: value.name } : current);
    }).catch(() => {});
  }, [user, notify]);

  useEffect(() => {
    if (resetToken) {
      setAuthMode('reset');
      setAuthOpen(true);
    }
  }, [resetToken]);

  const count = useMemo(() => basket?.items?.reduce((total, item) => total + item.quantity, 0) || 0, [basket]);
  const openSignIn = (nextTab = 'shop') => {
    setPendingTab(nextTab);
    setAuthMode('signin');
    setAuthOpen(true);
  };
  const navigate = (nextTab) => {
    if (['orders', 'profile', 'admin'].includes(nextTab) && !user) return openSignIn(nextTab);
    setTab(nextTab);
  };
  const onAuthenticated = (signedInUser) => {
    setUser(signedInUser);
    setTab(pendingTab);
    setAuthOpen(false);
  };
  const signOut = () => {
    sessionStorage.removeItem('cake-delight-token');
    setUser(null);
    setTab('shop');
    notify('You have signed out');
  };
  const clearResetToken = () => {
    setResetToken('');
    window.history.replaceState({}, '', window.location.pathname);
  };

  const addToBasket = async (cake) => {
    if (!user) {
      notify('Sign in to add cakes to your bag', 'err');
      return openSignIn('shop');
    }
    try {
      setBasket(await api.addToBasket(cake._id));
      notify('Added to your bag');
    } catch (error) { notify(error.message, 'err'); }
  };
  const updateItem = async (id, quantity) => {
    try { setBasket(await api.updateItem(id, quantity)); }
    catch (error) { notify(error.message, 'err'); }
  };
  const removeItem = async (id) => {
    try { setBasket(await api.removeItem(id)); }
    catch (error) { notify(error.message, 'err'); }
  };
  const rate = async (cakeId, score, comment = '') => {
    if (!user) {
      notify('Sign in to write a review', 'err');
      openSignIn('shop');
      return;
    }
    try {
      await api.rate(cakeId, score, comment);
      await loadAverages();
      notify('Thank you for your review');
      return true;
    } catch (error) { notify(error.message, 'err'); return false; }
    return false;
  };

  const loadRazorpay = () => new Promise((resolve) => {
    if (window.Razorpay) return resolve(true);
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
  const payOrder = async (order) => {
    try {
      const intent = await api.createPayment(order._id);
      const loaded = await loadRazorpay();
      if (!loaded) throw new Error('Payment checkout could not be loaded. Try again.');
      const widget = new window.Razorpay({
        key: intent.keyId,
        amount: intent.amount,
        currency: intent.currency,
        name: 'Cake Delight',
        description: 'Order ' + order._id.slice(-8),
        order_id: intent.providerOrderId,
        prefill: { name: user?.name || '', email: order.email || user?.email || '' },
        theme: { color: '#8d4435' },
        handler: async (response) => {
          try {
            const result = await api.verifyPayment({ orderId: order._id, ...response });
            setReceipt(result.order);
            setTab('orders');
            notify('Payment confirmed. Your order is placed.');
          } catch (error) { notify(error.message, 'err'); }
        },
        modal: { ondismiss: () => notify('Payment was not completed. You can try again from My orders.', 'err') },
      });
      widget.open();
    } catch (error) { notify(error.message, 'err'); }
  };
  const checkout = async (email, paymentMethod) => {
    if (!user) return openSignIn('shop');
    try {
      const order = await api.checkout(email || user.email, paymentMethod);
      setBasket(await api.getBasket());
      setDrawerOpen(false);
      if (paymentMethod === 'RAZORPAY') {
        await payOrder(order);
      } else {
        setReceipt(order);
        setTab('orders');
        notify('Your order has been placed');
      }
    } catch (error) { notify(error.message, 'err'); }
  };

  return (
    <>
      <Header count={count} onOpenBasket={() => user ? setDrawerOpen(true) : openSignIn('shop')} user={user} tab={tab} onTab={navigate} onSignIn={() => openSignIn('shop')} />
      <main className="container">
        {tab === 'shop' && <>
          <section className="hero">
            <div className="hero-copy">
              <span className="eyebrow">BAKED FRESH, SHARED WITH LOVE</span>
              <h1>A little joy,<br /><em>in every slice.</em></h1>
              <p>Small-batch cakes for slow mornings, big celebrations, and everything in between.</p>
              <button className="btn hero-cta" onClick={() => document.getElementById('catalogue')?.scrollIntoView({ behavior: 'smooth' })}>Explore the collection <span>↓</span></button>
            </div>
            <div className="hero-art" aria-hidden="true"><div className="hero-orbit orbit-one" /><div className="hero-orbit orbit-two" /><span className="hero-cake">🎂</span><span className="hero-flower flower-one">✿</span><span className="hero-flower flower-two">✿</span><span className="hero-sticker">BAKED<br />TODAY</span></div>
            <div className="hero-note"><span>✦</span> Made by hand, meant to be shared</div>
          </section>
          <section id="catalogue" className="catalogue-section">
            <div className="section-heading">
              <div><span className="eyebrow">OUR LITTLE COLLECTION</span><h2>Find your happy place</h2></div>
              <span className="result-count">{cakes.length} cakes</span>
            </div>
            <FilterBar filters={filters} categories={categories} onChange={setFilters} />
            {cakes.length === 0 ? <div className="empty-state"><span>🍓</span><h3>No cakes found</h3><p>Try adjusting your search or filters.</p></div> : (
              <div className="grid">
                {cakes.map((cake) => <CakeCard key={cake._id} cake={cake} rating={averages[cake._id]} onAdd={addToBasket} onDetails={setDetailsId} />)}
              </div>
            )}
          </section>
        </>}
        {tab === 'orders' && <OrdersPanel notify={notify} onPayAgain={payOrder} />}
        {tab === 'profile' && <ProfilePanel user={user} notify={notify} onSignOut={signOut} onSaved={(value) => {
          setProfile(value);
          setUser((current) => current ? { ...current, name: value.name } : current);
        }} />}
        {tab === 'admin' && user?.role === 'admin' && <AdminPanel notify={notify} />}
        <footer className="site-footer"><span>✿ Cake Delight</span><span>Made fresh, made for you.</span></footer>
      </main>

      <BasketDrawer open={drawerOpen} basket={basket} onClose={() => setDrawerOpen(false)} onUpdate={updateItem} onRemove={removeItem} onCheckout={checkout} email={profile?.email || user?.email} onlineEnabled={onlineEnabled} />
      {authOpen && <AuthDialog mode={authMode} onMode={setAuthMode} onClose={() => { setAuthOpen(false); if (resetToken) clearResetToken(); }} onAuthenticated={onAuthenticated} resetToken={resetToken} notify={(text, type) => { notify(text, type); if (text.startsWith('Password updated')) clearResetToken(); }} />}
      {detailsId && <CakeDetails cakeId={detailsId} onClose={() => setDetailsId('')} onAdd={addToBasket} onRate={rate} rating={averages[detailsId]} />}
      {receipt && <div className="overlay center" onClick={() => setReceipt(null)}><section className="modal receipt-modal" onClick={(e) => e.stopPropagation()}><span className="receipt-mark">✓</span><span className="eyebrow">THANK YOU FOR CHOOSING US</span><h2>{receipt.paymentMethod === 'RAZORPAY' ? 'Payment received!' : 'Order placed!'}</h2><p>Your order <strong>#{receipt._id?.slice(-8).toUpperCase()}</strong> is in good hands. Order updates will go to <strong>{receipt.email}</strong>.</p><div className="receipt-total"><span>Order total</span><strong>₹{Number(receipt.total || 0).toFixed(2)}</strong></div><button className="btn wide" onClick={() => { setReceipt(null); setTab('orders'); }}>Track my order</button></section></div>}
      <Toast toast={toast} />
    </>
  );
}
