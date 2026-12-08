import RatingStars from './RatingStars.jsx';

const LOOKS = {
  Chocolate: { emoji: '🍫', bg: 'linear-gradient(135deg,#f3d9c9,#e7b9a0)' },
  Classic: { emoji: '🎂', bg: 'linear-gradient(135deg,#ffe0e9,#ffc2d4)' },
  Fruit: { emoji: '🍓', bg: 'linear-gradient(135deg,#ffe3d6,#ffc9b3)' },
  Cheesecake: { emoji: '🧁', bg: 'linear-gradient(135deg,#fdf0d2,#f7dca0)' },
  Loaf: { emoji: '🍋', bg: 'linear-gradient(135deg,#fbf6c9,#f1e78f)' },
};
const DEFAULT_LOOK = { emoji: '🍰', bg: 'linear-gradient(135deg,#ffe8ef,#ffd1de)' };
const money = (value) => '₹' + Number(value || 0).toFixed(2);

export default function CakeCard({ cake, rating, onAdd, onDetails }) {
  const look = LOOKS[cake.category] || DEFAULT_LOOK;
  return (
    <article className="card">
      <button className="card-img" style={{ background: look.bg }} onClick={() => onDetails(cake._id)} aria-label={'View ' + cake.name}>
        {cake.imageUrl ? <img src={cake.imageUrl} alt={cake.name} loading="lazy" /> : <span>{look.emoji}</span>}
        <span className="chip">{cake.category}</span>
        <span className="view-pill">View details</span>
      </button>
      <div className="card-body">
        <div className="card-title-row"><h3>{cake.name}</h3><span className="price">{money(cake.price)}</span></div>
        <p className="desc">{cake.description}</p>
        <div className="rating-row">
          <RatingStars value={rating?.average || 0} />
          <small>{rating?.count ? rating.average + ' · ' + rating.count + ' reviews' : 'New favourite'}</small>
        </div>
        <div className="card-foot">
          <button className="details-link" onClick={() => onDetails(cake._id)}>Read reviews</button>
          <button className="btn" disabled={!cake.available} onClick={() => onAdd(cake)}>
            {cake.available ? 'Add to bag' : 'Sold out'}
          </button>
        </div>
      </div>
    </article>
  );
}
