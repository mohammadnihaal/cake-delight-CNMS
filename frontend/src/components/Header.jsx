export default function Header({ count, onOpenBasket, user, tab, onTab, onSignIn }) {
  const links = [
    ['shop', 'The cakes'],
    ...(user ? [['orders', 'My orders'], ['profile', 'My profile']] : []),
    ...(user?.role === 'admin' ? [['admin', 'Admin']] : []),
  ];
  return (
    <header className="header">
      <button className="brand" onClick={() => onTab('shop')}>
        <span className="brand-icon">✿</span>
        <span className="brand-name">Cake Delight</span>
      </button>
      <nav className="main-nav">
        {links.map(([key, text]) => <button key={key} className={tab === key ? 'active' : ''} onClick={() => onTab(key)}>{text}</button>)}
      </nav>
      <div className="header-actions">
        <button className="account-btn" onClick={user ? () => onTab('profile') : onSignIn}>
          <span className="avatar">{user ? (user.name || 'C').slice(0, 1).toUpperCase() : '♡'}</span>
          <span>{user ? (user.name || 'Account').split(' ')[0] : 'Sign in'}</span>
        </button>
        <button className="basket-btn" onClick={onOpenBasket} aria-label={'Open basket with ' + count + ' items'}>
          <span>Bag</span><span className="basket-count">{count}</span>
        </button>
      </div>
    </header>
  );
}
