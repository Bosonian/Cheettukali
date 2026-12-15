import { features } from '../../shared/features.js';
import { trackEvent } from '../utils/analytics.js';

const labels = ['A chaya', 'Chaya and pazhampori', 'A round of chaya'];
const links = [import.meta.env.VITE_CHAYA_1, import.meta.env.VITE_CHAYA_3, import.meta.env.VITE_CHAYA_5];
export function approvedCheckout(url?: string) {
  try {
    const u = new URL(url ?? '');
    return (
      u.protocol === 'https:' &&
      !u.username &&
      !u.password &&
      ['buy.stripe.com', 'www.paypal.com'].includes(u.hostname)
    );
  } catch {
    return false;
  }
}
export function Support() {
  if (!features.support || !links.every(approvedCheckout)) return null;
  return (
    <details className="support">
      <summary>☕ Buy me a chaya</summary>
      <p>
        Turup started as a little side project by a Malayali living away from home. If it brought your friends
        together for a game, you can help keep the tables running.
      </p>
      <p>Optional one-time support. No game benefits. Check the currency at checkout.</p>
      {links.map((url, i) => (
        <a
          key={url}
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => trackEvent('support_button_clicked')}
        >
          €{1 + 2 * i} · {labels[i]}
        </a>
      ))}
    </details>
  );
}
