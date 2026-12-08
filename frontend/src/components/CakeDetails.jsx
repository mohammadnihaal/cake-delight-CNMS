import { useEffect, useState } from 'react';
import { api } from '../api.js';
import RatingStars from './RatingStars.jsx';

const money = (value) => '₹' + Number(value || 0).toFixed(2);
export default function CakeDetails({ cakeId, onClose, onAdd, onRate, rating }) {
  const [cake, setCake] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [score, setScore] = useState(0);
  const [comment, setComment] = useState('');
  useEffect(() => {
    Promise.all([api.getCake(cakeId), api.getReviews(cakeId)])
      .then(([item, rows]) => { setCake(item); setReviews(rows); })
      .catch(() => {});
  }, [cakeId]);
  async function submit(event) {
    event.preventDefault();
    const saved = await onRate(cakeId, score, comment);
    if (!saved) return;
    setComment('');
    setScore(0);
    api.getReviews(cakeId).then(setReviews).catch(() => {});
  }
  return (
    <div className="overlay center" onClick={onClose}>
      <section className="modal cake-modal" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose} aria-label="Close">×</button>
        {!cake ? <p>Loading cake details…</p> : <>
          <span className="eyebrow">{cake.category}</span>
          <h2>{cake.name}</h2>
          <div className="detail-rating"><RatingStars value={rating?.average || 0} /><span>{rating?.count || 0} reviews</span></div>
          <p className="cake-detail-description">{cake.description}</p>
          <div className="detail-price">{money(cake.price)}</div>
          <button className="btn wide" disabled={!cake.available} onClick={() => onAdd(cake)}>{cake.available ? 'Add to basket' : 'Currently unavailable'}</button>
          <div className="reviews-block">
            <h3>Customer reviews</h3>
            {reviews.length ? reviews.map((review) => (
              <article className="review" key={review._id}>
                <div><RatingStars value={review.score} /><small>{new Date(review.createdAt).toLocaleDateString()}</small></div>
                {review.comment && <p>{review.comment}</p>}
              </article>
            )) : <p className="muted">Be the first to share a review.</p>}
          </div>
          <form className="review-form" onSubmit={submit}>
            <label>Your rating <RatingStars onRate={setScore} value={score} /></label>
            <textarea rows="2" maxLength="500" placeholder="What did you think of this cake?" value={comment} onChange={(e) => setComment(e.target.value)} />
            <button className="btn" disabled={!score}>Submit review</button>
          </form>
        </>}
      </section>
    </div>
  );
}
