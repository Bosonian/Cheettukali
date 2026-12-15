// Only inserted by an approved guide build. No tag until the certified
// consent integration explicitly supplies a grant, even outside the EEA.
const slot = document.querySelector('aside[data-guide-slot]');
if (slot && location.origin==='https://turup.app') {
  const grant = () => {
    try {
      if (window.turupPublisherConsent?.()!==true || slot.childElementCount) return;
      const ad = document.createElement('ins');
      ad.className = 'adsbygoogle';
      ad.style.display = 'block';
      ad.dataset.adClient = slot.dataset.client;
      ad.dataset.adSlot = slot.dataset.guideSlot;
      ad.dataset.adFormat = 'auto';
      slot.append(ad);
      const script = document.createElement('script');
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client='+slot.dataset.client;
      document.head.append(script);
      (window.adsbygoogle ||= []).push({});
    } catch { slot.replaceChildren(); }
  };
  addEventListener('turup-publisher-consent',grant);
  grant();
}
