import { features } from '../../shared/features.js';
import { trackEvent } from '../utils/analytics.js';

const tiers = [
  { amount: 3, label: 'A chaya', url: import.meta.env.VITE_CHAYA_3 },
  { amount: 5, label: 'Chaya and pazhampori', url: import.meta.env.VITE_CHAYA_5 },
  { amount: 10, label: 'A round of chaya', url: import.meta.env.VITE_CHAYA_10 },
];
export function approvedCheckout(url?: string) {
  try {
    const u = new URL(url ?? '');
    return (
      u.protocol === 'https:' &&
      !u.username &&
      !u.password &&
      !u.port &&
      u.pathname.length > 1 &&
      ['buy.stripe.com', 'www.paypal.com'].includes(u.hostname)
    );
  } catch {
    return false;
  }
}
export function Support() {
  if (!features.support || !tiers.every((tier) => approvedCheckout(tier.url))) return null;
  return (
    <details className="support">
      <summary>☕ Buy me a chaya</summary>
      <p>
        Turup started as a little side project by a Malayali living away from home. If it brought your friends
        together for a game, you can help keep the tables running.
      </p>
      <p>Optional one-time support. No game benefits. Check the currency at checkout.</p>
      {tiers.map(({ amount, label, url }) => (
        <a
          key={amount}
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => trackEvent('support_button_clicked')}
        >
          €{amount} · {label}
        </a>
      ))}
    </details>
  );
}
