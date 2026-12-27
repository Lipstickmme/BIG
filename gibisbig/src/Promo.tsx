import { naira } from '../shared/pricing.ts';
import { useApp } from './ui.tsx';

/** The launch price stamp on the small business package. It goes when the price goes up, see `onDay`. */
export function Stamp() {
  const { promo } = useApp().settings;
  return promo.on && <span className="stamp">{promo.text}</span>;
}

/** Says what the price becomes, and when. */
export function Offer() {
  const { promo } = useApp().settings;
  return promo.on && <span className="offer">Goes up to {naira(promo.price)} on {new Date(`${promo.date}T12:00:00`).toLocaleDateString('en-NG', { day: 'numeric', month: 'long' })}</span>;
}
