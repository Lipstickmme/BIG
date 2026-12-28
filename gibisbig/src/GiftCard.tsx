import { useState } from 'react';
import type { Gift } from '../shared/pricing.ts';
import { gifting, type GiftDraft } from './gifts.ts';
import { Icon } from './icons.tsx';

/** The card itself, the same for the buyer and for the person who opens it. */
export function GiftCard({ to, from, message, thumb, title }: Pick<Gift, 'to' | 'from' | 'message'> & { thumb?: string | null; title?: string }) {
  return (
    <article className="gift-card">
      <header><Icon name="gift" size={64} /><h2>For {to || 'someone you love'}</h2></header>
      {thumb && <img src={thumb} alt={title ? `A crew on the street for ${title}` : 'A crew on the street'} />}
      <p className="gift-words">{message || 'Your message goes here.'}</p>
      <p className="gift-from">With love, {from || 'you'}</p>
    </article>
  );
}

/** The gift being built, if there is one, and a way to turn it back into an ordinary campaign. */
export function useGift(stopped?: () => void) {
  const [gift, setGift] = useState<GiftDraft | null>(() => gifting.get());
  return [gift, () => { gifting.stop(); setGift(null); stopped?.(); }] as const;
}
/** Shown at the top of the builder, so nobody books their own campaign as a gift without noticing. */
export const GiftBar = ({ gift, stop }: { gift: GiftDraft; stop: () => void }) => (
  <div className="gift-bar"><Icon name="gift" size={36} /><p><strong>A gift for {gift.to}</strong><br />{gift.how === 'theirs' ? 'They pick the day, the spot and the final words.' : 'A full surprise. You pick everything.'}</p>
    <span><a href="#gift">Change</a><button type="button" className="text" onClick={stop}>Not a gift</button></span></div>
);
